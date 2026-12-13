package be.alexanderclaes.workboard.ticket;

import be.alexanderclaes.workboard.auth.AppUser;
import be.alexanderclaes.workboard.auth.CurrentUser;
import be.alexanderclaes.workboard.project.Project;
import be.alexanderclaes.workboard.timesheet.TimeEntryResponse;

import io.quarkus.security.Authenticated;
import jakarta.persistence.EntityManager;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import jakarta.persistence.LockModeType;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

@Path("/api/tickets")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
@Authenticated
public class TicketResource {
    private static final int LOOKUP_LIMIT = 50;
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

    @GET
    public Response getTickets(
            @QueryParam("projectId") String projectFilter,
            @QueryParam("q") String query,
            @QueryParam("status") String status,
            @QueryParam("includeOlderDone") boolean includeOlderDone,
            @QueryParam("page") String page,
            @QueryParam("pageSize") String pageSize
    ) {
        UUID ownerId = currentUser.id();
        UUID projectId = projectFilter == null ? null : requireOwnedProjectId(projectFilter, ownerId);
        TicketStatus selectedStatus = parseStatus(status);
        boolean paginated = page != null || pageSize != null;
        int size = pageSize == null ? DEFAULT_PAGE_SIZE : positiveInt(pageSize, MAX_PAGE_SIZE, "Page size");
        int requestedPage = page == null ? 1 : positiveInt(page, Integer.MAX_VALUE / size, "Page");
        String search = query == null ? "" : query.strip();

        var where = new StringBuilder(" FROM Ticket t WHERE t.owner.id = :ownerId");
        Map<String, Object> parameters = new LinkedHashMap<>();
        parameters.put("ownerId", ownerId);
        if (!includeOlderDone) {
            where.append(" AND (t.status <> :done OR t.updatedAt >= :cutoff)");
            parameters.put("done", TicketStatus.DONE);
            parameters.put("cutoff", boardCutoff());
        }
        if (projectId != null) {
            where.append(" AND t.project.id = :projectId");
            parameters.put("projectId", projectId);
        }
        if (selectedStatus != null) {
            where.append(" AND t.status = :status");
            parameters.put("status", selectedStatus);
        }
        if (!search.isEmpty()) {
            where.append(" AND (LOCATE(LOWER(:search), LOWER(t.title)) > 0 OR LOCATE(:number, t.externalTicketNumber) > 0)");
            parameters.put("search", search);
            parameters.put("number", ExternalTicketNumber.normalize(search));
        }

        String order = paginated ? " ORDER BY t.updatedAt DESC, t.id ASC" : " ORDER BY t.id ASC";
        var tickets = entityManager.createQuery("SELECT t" + where + order, Ticket.class);
        parameters.forEach(tickets::setParameter);
        if (!paginated) return Response.ok(tickets.getResultList().stream().map(TicketResponse::from).toList()).build();

        var count = entityManager.createQuery("SELECT COUNT(t)" + where, Long.class);
        parameters.forEach(count::setParameter);
        long total = count.getSingleResult();
        long lastPage = Math.max(1, (total + size - 1) / size);
        int currentPage = (int) Math.min(requestedPage, lastPage);
        var results = tickets.setFirstResult((currentPage - 1) * size)
                .setMaxResults(size).getResultList().stream().map(TicketResponse::from).toList();
        return Response.ok(results)
                .header("X-Total-Count", total)
                .header("X-Page", currentPage)
                .header("X-Page-Size", size)
                .build();
    }

    private int positiveInt(String value, int max, String label) {
        try {
            int parsed = Integer.parseInt(value);
            if (parsed >= 1 && parsed <= max) return parsed;
        } catch (NumberFormatException ignored) {
        }
        throw badRequest(label + " must be an integer between 1 and " + max + ".");
    }

    private TicketStatus parseStatus(String value) {
        if (value == null) return null;
        try {
            return TicketStatus.valueOf(value);
        } catch (IllegalArgumentException failure) {
            throw badRequest("Status must be TODO, DOING, or DONE.");
        }
    }

    @GET
    @Path("/time-totals")
    public List<TicketTimeTotalResponse> getBoardTimeTotals() {
        UUID userId = currentUser.id();
        var intervals = entityManager.createQuery("""
            SELECT t.id, e.startTime, e.endTime
            FROM TimeEntry e JOIN e.ticket t
            WHERE e.owner.id = :userId AND t.owner.id = :userId
              AND (t.status <> :done OR t.updatedAt >= :cutoff)
            ORDER BY t.id ASC
            """, Object[].class)
                .setParameter("userId", userId)
                .setParameter("done", TicketStatus.DONE)
                .setParameter("cutoff", boardCutoff())
                .getResultList();

        var totals = new LinkedHashMap<UUID, Duration>();
        for (Object[] interval : intervals) {
            UUID ticketId = (UUID) interval[0];
            Duration elapsed = Duration.between((Instant) interval[1], (Instant) interval[2]);
            totals.merge(ticketId, elapsed, Duration::plus);
        }

        return totals.entrySet().stream()
                .map(total -> new TicketTimeTotalResponse(total.getKey(), total.getValue().toMillis()))
                .toList();
    }

    @GET
    @Path("/{id}/time-entries")
    public TicketTimeHistoryResponse getTicketTimeHistory(@PathParam("id") UUID id) {
        requireOwnedTicket(id);
        var entries = entityManager.createQuery("""
            SELECT new be.alexanderclaes.workboard.timesheet.TimeEntryResponse(
                e.id, e.project.id, t.id, t.externalTicketNumber, e.activityTitle, e.description,
                e.startTime, e.endTime, e.version
            )
            FROM TimeEntry e
            JOIN e.ticket t
            WHERE e.owner.id = :userId AND t.id = :ticketId
            ORDER BY e.startTime DESC, e.id ASC
            """, TimeEntryResponse.class)
                .setParameter("userId", currentUser.id())
                .setParameter("ticketId", id)
                .getResultList();

        Duration total = entries.stream()
                .map(entry -> Duration.between(entry.startTime(), entry.endTime()))
                .reduce(Duration.ZERO, Duration::plus);
        return new TicketTimeHistoryResponse(id, total.toMillis(), entries);
    }

    private Instant boardCutoff() {
        return clock.instant().minus(Duration.ofDays(1));
    }

    @GET
    @Path("/lookup")
    public List<TicketLookupResponse> lookupTickets(
            @QueryParam("projectId") String projectId,
            @QueryParam("q") String query
    ) {
        UUID ownerId = currentUser.id();
        UUID selectedProject = requireOwnedProjectId(projectId, ownerId);
        String search = query == null ? "" : query.strip();
        return entityManager.createQuery("""
            SELECT new be.alexanderclaes.workboard.ticket.TicketLookupResponse(
                t.id, t.title, t.externalTicketNumber, t.status
            )
            FROM Ticket t
            WHERE t.owner.id = :ownerId AND t.project.id = :projectId
              AND (:search = '' OR LOCATE(LOWER(:search), LOWER(t.title)) > 0
                   OR LOCATE(:number, t.externalTicketNumber) > 0)
            ORDER BY CASE WHEN t.externalTicketNumber = :number THEN 0 ELSE 1 END,
                     t.updatedAt DESC, t.id ASC
            """, TicketLookupResponse.class)
                .setParameter("ownerId", ownerId)
                .setParameter("projectId", selectedProject)
                .setParameter("search", search)
                .setParameter("number", ExternalTicketNumber.normalize(search))
                .setMaxResults(LOOKUP_LIMIT)
                .getResultList();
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

    @GET
    @Path("/{id}")
    public TicketResponse getTicket(@PathParam("id") UUID id) {
        Ticket ticket = requireOwnedTicket(id);

        return TicketResponse.from(ticket);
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

    private Ticket requireOwnedTicket(UUID ticketId) {
        return requireOwnedTicket(ticketId, LockModeType.NONE);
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
