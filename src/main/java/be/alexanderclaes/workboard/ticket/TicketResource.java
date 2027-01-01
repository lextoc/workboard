package be.alexanderclaes.workboard.ticket;

import be.alexanderclaes.workboard.auth.AppUser;
import be.alexanderclaes.workboard.auth.CurrentUser;
import be.alexanderclaes.workboard.project.Project;

import io.quarkus.security.Authenticated;
import jakarta.persistence.EntityManager;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import jakarta.persistence.LockModeType;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

@Path("/api/tickets")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
@Authenticated
public class TicketResource {
    private static final int DEFAULT_PAGE_SIZE = 25;
    private static final int MAX_PAGE_SIZE = 100;

    @Inject
    EntityManager entityManager;

    @Inject
    CurrentUser currentUser;

    @Inject
    Clock clock;

    private BadRequestException badRequest(String message) {
        return new BadRequestException(
                Response.status(Response.Status.BAD_REQUEST)
                        .type(MediaType.APPLICATION_JSON_TYPE)
                        .entity(Map.of("message", message))
                        .build()
        );
    }

    public record SearchRequest(
            List<UUID> ids, UUID projectId, String q, TicketStatus status,
            boolean includeOlderDone, Integer page, Integer pageSize,
            boolean includeTimeTotals, boolean newestFirst, boolean includeBoardOrder
    ) {}

    public record SearchResponse(
            List<TicketResponse> items, long total, int page, int pageSize,
            List<TicketTimeTotalResponse> timeTotals, Map<TicketStatus, List<UUID>> boardOrder
    ) {}

    @POST
    @Path("/search")
    public SearchResponse search(SearchRequest request) {
        if (request == null) throw badRequest("Request body is required.");
        int size = request.pageSize() == null ? DEFAULT_PAGE_SIZE : request.pageSize();
        int page = request.page() == null ? 1 : request.page();
        if (size < 1 || size > MAX_PAGE_SIZE || page < 1 || page > Integer.MAX_VALUE / size) {
            throw badRequest("Invalid page or page size.");
        }
        UUID ownerId = currentUser.id();
        UUID projectId = request.projectId() == null ? null
                : requireOwnedProjectId(request.projectId().toString(), ownerId);
        if (request.ids() != null && request.ids().isEmpty()) {
            return new SearchResponse(List.of(), 0, 1, request.page() != null || request.pageSize() != null ? size : 0,
                    List.of(), requestedBoardOrder(request, ownerId));
        }

        var where = new StringBuilder(" FROM Ticket t WHERE t.owner.id = :ownerId");
        Map<String, Object> parameters = new LinkedHashMap<>();
        parameters.put("ownerId", ownerId);
        if (!request.includeOlderDone()) {
            where.append(" AND (t.status <> :done OR t.updatedAt >= :cutoff)");
            parameters.put("done", TicketStatus.DONE);
            parameters.put("cutoff", clock.instant().minus(Duration.ofDays(1)));
        }
        if (request.ids() != null) {
            where.append(" AND t.id IN :ids");
            parameters.put("ids", request.ids());
        }
        if (projectId != null) {
            where.append(" AND t.project.id = :projectId");
            parameters.put("projectId", projectId);
        }
        if (request.status() != null) {
            where.append(" AND t.status = :status");
            parameters.put("status", request.status());
        }
        String query = request.q() == null ? "" : request.q().strip();
        if (!query.isEmpty()) {
            where.append(" AND (LOCATE(LOWER(:search), LOWER(t.title)) > 0 OR LOCATE(:number, t.externalTicketNumber) > 0)");
            parameters.put("search", query);
            parameters.put("number", ExternalTicketNumber.normalize(query));
        }
        boolean paginated = request.page() != null || request.pageSize() != null;
        String order = paginated || request.newestFirst()
                ? " ORDER BY t.updatedAt DESC, t.id ASC" : " ORDER BY t.id ASC";
        if (!query.isEmpty() && request.newestFirst()) {
            order = " ORDER BY CASE WHEN t.externalTicketNumber = :number THEN 0 ELSE 1 END, t.updatedAt DESC, t.id ASC";
        }
        var tickets = entityManager.createQuery("SELECT t" + where + order, Ticket.class);
        parameters.forEach(tickets::setParameter);
        long total;
        if (paginated) {
            var count = entityManager.createQuery("SELECT COUNT(t)" + where, Long.class);
            parameters.forEach(count::setParameter);
            total = count.getSingleResult();
            long lastPage = Math.max(1, (total + size - 1) / size);
            page = (int) Math.min(page, lastPage);
            tickets.setFirstResult((page - 1) * size).setMaxResults(size);
        } else {
            total = -1;
        }
        var items = tickets.getResultList().stream().map(TicketResponse::from).toList();
        return new SearchResponse(items, paginated ? total : items.size(), page,
                paginated ? size : items.size(), request.includeTimeTotals() ? timeTotals(items) : List.of(),
                requestedBoardOrder(request, ownerId));
    }

    private Map<TicketStatus, List<UUID>> requestedBoardOrder(SearchRequest request, UUID ownerId) {
        return request.includeBoardOrder() ? entityManager.find(AppUser.class, ownerId).boardOrder() : Map.of();
    }

    public record BoardPositionRequest(@NotNull TicketStatus status, UUID beforeId) {}

    public record BoardPositionResponse(TicketResponse ticket, Map<TicketStatus, List<UUID>> boardOrder) {}

    public record BoardOrderImport(@NotNull Map<TicketStatus, List<@NotNull UUID>> lanes) {}

    @Transactional
    @PUT
    @Path("/{id}/board-position")
    public BoardPositionResponse positionTicket(
            @PathParam("id") UUID id, @NotNull @Valid BoardPositionRequest request
    ) {
        if (id.equals(request.beforeId())) throw badRequest("Choose a different ticket as the drop target.");
        Ticket ticket = requireOwnedTicket(id, LockModeType.PESSIMISTIC_WRITE);
        AppUser owner = entityManager.find(AppUser.class, currentUser.id(), LockModeType.PESSIMISTIC_WRITE);
        TicketStatus lane = request.status();
        var ordered = new ArrayList<>(orderedLaneIds(owner, lane, owner.boardOrder().getOrDefault(lane, List.of())));
        ordered.remove(id);
        int destination = request.beforeId() == null ? ordered.size() : ordered.indexOf(request.beforeId());
        if (destination < 0) throw conflict("That drop target is no longer in the destination column. Refresh the board and try again.");

        if (ticket.getStatus() != lane) {
            try {
                ticket.changeState(lane, ticket.isBlocked(),
                        ticket.getBlockedNote() == null ? null : new BlockedNote(ticket.getBlockedNote()), clock.instant());
            } catch (IllegalArgumentException ex) {
                throw badRequest(ex.getMessage());
            }
        }
        ordered.add(destination, id);
        owner.orderBoardLane(lane, ordered);
        return new BoardPositionResponse(TicketResponse.from(ticket), owner.boardOrder());
    }

    @Transactional
    @PUT
    @Path("/board-order")
    public Map<TicketStatus, List<UUID>> importBoardOrder(@NotNull @Valid BoardOrderImport request) {
        AppUser owner = entityManager.find(AppUser.class, currentUser.id(), LockModeType.PESSIMISTIC_WRITE);
        if (!owner.hasBoardOrder()) {
            request.lanes().forEach((lane, ids) -> {
                if (ids != null && !ids.isEmpty()) {
                    var existing = orderedLaneIds(owner, lane, ids);
                    if (ids.stream().anyMatch(existing::contains)) owner.orderBoardLane(lane, existing);
                }
            });
        }
        return owner.boardOrder();
    }

    private List<UUID> orderedLaneIds(AppUser owner, TicketStatus lane, List<UUID> preferred) {
        var remaining = new LinkedHashSet<>(entityManager.createQuery("""
            SELECT t.id FROM Ticket t WHERE t.owner.id = :owner AND t.status = :lane ORDER BY t.id
            """, UUID.class)
                .setParameter("owner", owner.getId())
                .setParameter("lane", lane)
                .getResultList());
        var ordered = new ArrayList<UUID>();
        preferred.forEach(id -> {
            if (remaining.remove(id)) ordered.add(id);
        });
        ordered.addAll(remaining);
        return ordered;
    }

    private List<TicketTimeTotalResponse> timeTotals(List<TicketResponse> tickets) {
        if (tickets.isEmpty()) return List.of();
        var intervals = entityManager.createQuery("""
            SELECT e.ticket.id, e.startTime, e.endTime
            FROM TimeEntry e
            WHERE e.owner.id = :ownerId AND e.ticket.id IN :ids
            ORDER BY e.ticket.id ASC
            """, Object[].class)
                .setParameter("ownerId", currentUser.id())
                .setParameter("ids", tickets.stream().map(TicketResponse::id).toList())
                .getResultList();
        var totals = new LinkedHashMap<UUID, Duration>();
        for (Object[] interval : intervals) {
            var elapsed = Duration.between((Instant) interval[1], (Instant) interval[2]);
            totals.merge((UUID) interval[0], elapsed, Duration::plus);
        }
        return totals.entrySet().stream()
                .map(total -> new TicketTimeTotalResponse(total.getKey(), total.getValue().toMillis()))
                .toList();
    }

    private UUID requireOwnedProjectId(String projectId, UUID ownerId) {
        UUID selectedProject;
        try {
            selectedProject = UUID.fromString(projectId == null ? "" : projectId);
        } catch (IllegalArgumentException failure) {
            throw badRequest("Project ID must be a UUID.");
        }
        if (!selectedProject.toString().equalsIgnoreCase(projectId)) {
            throw badRequest("Project ID must be a UUID.");
        }

        UUID ownedProject = entityManager.createQuery("""
            SELECT p.id FROM Project p
            WHERE p.id = :projectId AND p.owner.id = :ownerId
            """, UUID.class)
                .setParameter("projectId", selectedProject)
                .setParameter("ownerId", ownerId)
                .getSingleResultOrNull();
        if (ownedProject == null) {
            throw new NotFoundException("Project not found.");
        }

        return ownedProject;
    }

    @Transactional
    @POST
    public Response create(CreateTicketRequest request) {
        if (request == null) {
            throw new BadRequestException(
                    Response.status(Response.Status.BAD_REQUEST)
                            .type(MediaType.APPLICATION_JSON_TYPE)
                            .entity(Map.of("message", "Request body is required."))
                            .build()
            );
        }

        Project project = resolveProject(request.projectId());
        Ticket ticket;

        try {
            ticket = new Ticket(
                    request.title(),
                    request.status(),
                    clock.instant()
            );
        } catch (IllegalArgumentException failure) {
            throw badRequest(failure.getMessage());
        }

        ticket.setProject(project);
        ticket.assignOwner(entityManager.getReference(AppUser.class, currentUser.id()));
        entityManager.persist(ticket);

        return Response.status(Response.Status.CREATED)
                .entity(TicketResponse.from(ticket))
                .build();
    }

    @Transactional
    @PUT
    @Path("/{id}")
    public TicketResponse update(
            @PathParam("id") UUID id,
            UpdateTicketRequest request
    ) {
        if (request == null) {
            throw new BadRequestException(
                    Response.status(Response.Status.BAD_REQUEST)
                            .type(MediaType.APPLICATION_JSON_TYPE)
                            .entity(Map.of("message", "Request body is required."))
                            .build()
            );
        }

        Ticket ticket = requireOwnedTicket(id, LockModeType.PESSIMISTIC_WRITE);
        Project project = resolveProject(request.projectId());

        UUID currentProjectId = ticket.getProject() == null
                ? null
                : ticket.getProject().getId();

        if (!Objects.equals(currentProjectId, request.projectId())) {
            if (!entityManager.createQuery("SELECT t.id FROM ActiveTimer t WHERE t.ticket.id = :id", UUID.class)
                    .setParameter("id", id).setMaxResults(1).getResultList().isEmpty()) {
                throw conflict("Stop or discard the active timer before changing projects.");
            }
            requireNoLoggedTime(id, "A ticket with logged time cannot change projects.");
            requireAvailableExternalNumber(ticket, project);
        }

        try {
            ticket.changeState(
                    request.status(),
                    request.blocked(),
                    request.blockedNote(),
                    clock.instant()
            );
        } catch (IllegalArgumentException failure) {
            throw badRequest(failure.getMessage());
        }

        ticket.setTitle(request.title());
        ticket.setProject(project);

        return TicketResponse.from(ticket);
    }

    @Transactional
    @DELETE
    @Path("/{id}")
    public Response delete(@PathParam("id") UUID id) {
        Ticket ticket = requireOwnedTicket(id, LockModeType.PESSIMISTIC_WRITE);
        requireNoLoggedTime(id, "A ticket with logged time cannot be deleted.");

        entityManager.createQuery("""
                UPDATE ActiveTimer t SET t.ticket = NULL
                WHERE t.ticket.id = :id AND t.owner.id = :ownerId
                """)
                .setParameter("id", id)
                .setParameter("ownerId", currentUser.id())
                .executeUpdate();

        entityManager.remove(ticket);
        return Response.noContent().build();
    }

    private void requireNoLoggedTime(UUID ticketId, String message) {
        boolean hasLoggedTime = !entityManager.createQuery("""
            SELECT e.id FROM TimeEntry e
            WHERE e.ticket.id = :ticketId
            """, UUID.class)
                .setParameter("ticketId", ticketId)
                .setMaxResults(1)
                .getResultList()
                .isEmpty();

        if (hasLoggedTime) {
            throw conflict(message);
        }
    }

    private void requireAvailableExternalNumber(Ticket ticket, Project project) {
        String number = ticket.getExternalTicketNumber();
        if (number == null) {
            return;
        }
        if (project == null) {
            throw conflict("A numbered ticket must have a project.");
        }

        UUID existingTicket = entityManager.createQuery("""
            SELECT t.id FROM Ticket t
            WHERE t.owner.id = :ownerId AND t.project.id = :projectId
              AND t.externalTicketNumber = :number
            """, UUID.class)
                .setParameter("ownerId", currentUser.id())
                .setParameter("projectId", project.getId())
                .setParameter("number", number)
                .getSingleResultOrNull();

        if (existingTicket != null) {
            throw conflict("The destination project already has a ticket with this number.");
        }
    }

    private ClientErrorException conflict(String message) {
        return new ClientErrorException(Response.status(Response.Status.CONFLICT)
                .type(MediaType.APPLICATION_JSON)
                .entity(Map.of("message", message))
                .build());
    }

    private Project resolveProject(UUID projectId) {
        if (projectId == null) {
            return null;
        }

        return entityManager.createQuery("""
            SELECT p FROM Project p
            WHERE p.id = :projectId
              AND p.owner.id = :userId
            """, Project.class)
                .setParameter("projectId", projectId)
                .setParameter("userId", currentUser.id())
                .setLockMode(LockModeType.PESSIMISTIC_WRITE)
                .getResultStream()
                .findFirst()
                .orElseThrow(() -> new NotFoundException("Project not found."));
    }

    private Ticket requireOwnedTicket(UUID ticketId, LockModeType lockMode) {
        return entityManager.createQuery("""
            SELECT t FROM Ticket t
            WHERE t.id = :ticketId
              AND t.owner.id = :userId
            """, Ticket.class)
                .setParameter("ticketId", ticketId)
                .setParameter("userId", currentUser.id())
                .setLockMode(lockMode)
                .getResultList()
                .stream()
                .findFirst()
                .orElseThrow(() -> new NotFoundException("Ticket not found."));
    }
}
