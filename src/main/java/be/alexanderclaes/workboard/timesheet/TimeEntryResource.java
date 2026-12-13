package be.alexanderclaes.workboard.timesheet;

import be.alexanderclaes.workboard.auth.CurrentUser;
import io.quarkus.security.Authenticated;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import jakarta.ws.rs.BadRequestException;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.PUT;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;

import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Path("/api/time-entries")
@Consumes(MediaType.APPLICATION_JSON)
@Produces(MediaType.APPLICATION_JSON)
@Authenticated
public class TimeEntryResource {
    @Inject
    CurrentUser currentUser;

    @Inject
    TimeEntryWriter writer;

    @Inject
    EntityManager entityManager;

    public record SearchRequest(
            List<UUID> ids, List<UUID> ticketIds, List<UUID> projectIds,
            Instant start, Instant end, String q, Integer page, Integer pageSize,
            boolean newestFirst, boolean includeDuration
    ) {}

    public record SearchResponse(
            List<TimeEntryResponse> items, long total, int page, int pageSize,
            Long durationMilliseconds
    ) {}

    @POST
    @Path("/search")
    public Response search(SearchRequest request) {
        if (request == null) return error(Response.Status.BAD_REQUEST, "Request body is required.");
        if ((request.start() == null) != (request.end() == null)
                || request.start() != null && !request.end().isAfter(request.start())) {
            return error(Response.Status.BAD_REQUEST, "Provide both dates, with end after start.");
        }
        int size = request.pageSize() == null ? 25 : request.pageSize();
        int page = request.page() == null ? 1 : request.page();
        if (size < 1 || size > 100 || page < 1 || page > Integer.MAX_VALUE / size) {
            return error(Response.Status.BAD_REQUEST, "Invalid page or page size.");
        }

        boolean paginated = request.page() != null || request.pageSize() != null;
        var where = new StringBuilder(" FROM TimeEntry e LEFT JOIN e.ticket t WHERE e.owner.id = :ownerId");
        var parameters = new LinkedHashMap<String, Object>();
        parameters.put("ownerId", currentUser.id());
        if (!addIds(where, parameters, "e.id", "ids", request.ids())
                || !addIds(where, parameters, "t.id", "ticketIds", request.ticketIds())
                || !addIds(where, parameters, "e.project.id", "projectIds", request.projectIds())) {
            return Response.ok(new SearchResponse(List.of(), 0, 1, paginated ? size : 0,
                    request.includeDuration() ? 0L : null)).build();
        }
        if (request.start() != null) {
            where.append(" AND e.startTime < :end AND e.endTime > :start");
            parameters.put("start", request.start());
            parameters.put("end", request.end());
        }

        if (request.q() != null && !request.q().isBlank()) {
            where.append(" AND (LOCATE(LOWER(:q), LOWER(e.activityTitle)) > 0"
                    + " OR LOCATE(LOWER(:q), LOWER(e.description)) > 0)");
            parameters.put("q", request.q().strip());
        }

        var query = entityManager.createQuery("""
            SELECT new be.alexanderclaes.workboard.timesheet.TimeEntryResponse(
                e.id, e.project.id, t.id, t.externalTicketNumber, e.activityTitle, e.description,
                e.startTime, e.endTime, e.version
            )
            """ + where + (request.newestFirst()
                    ? " ORDER BY e.startTime DESC, e.id ASC" : " ORDER BY e.startTime ASC, e.id ASC"),
                TimeEntryResponse.class);
        parameters.forEach(query::setParameter);
        long total = -1;
        if (paginated) {
            var count = entityManager.createQuery("SELECT COUNT(e)" + where, Long.class);
            parameters.forEach(count::setParameter);
            total = count.getSingleResult();
            page = (int) Math.min(page, Math.max(1, (total + size - 1) / size));
            query.setFirstResult((page - 1) * size).setMaxResults(size);
        }
        var items = query.getResultList();
        Long duration = null;
        if (request.includeDuration()) {
            if (paginated) {
                var intervals = entityManager.createQuery("SELECT e.startTime, e.endTime" + where, Object[].class);
                parameters.forEach(intervals::setParameter);
                try (var rows = intervals.getResultStream()) {
                    duration = rows.map(row -> Duration.between((Instant) row[0], (Instant) row[1]))
                            .reduce(Duration.ZERO, Duration::plus).toMillis();
                }
            } else {
                duration = items.stream().map(entry -> Duration.between(entry.startTime(), entry.endTime()))
                        .reduce(Duration.ZERO, Duration::plus).toMillis();
            }
        }
        return Response.ok(new SearchResponse(items, paginated ? total : items.size(), page,
                paginated ? size : items.size(), duration)).build();
    }

    private boolean addIds(StringBuilder where, Map<String, Object> parameters,
            String field, String parameter, List<UUID> ids) {
        if (ids == null) return true;
        if (ids.isEmpty()) return false;
        where.append(" AND ").append(field).append(" IN :").append(parameter);
        parameters.put(parameter, ids);
        return true;
    }

    @POST
    public Response create(CreateTimeEntryRequest request) {
        if (request == null) {
            throw badRequest("Request body is required.");
        }
        UUID ownerId = currentUser.id();

        for (int attempt = 0; attempt < 2; attempt++) {
            try {
                return Response.status(Response.Status.CREATED)
                        .entity(writer.save(request, ownerId))
                        .build();
            } catch (TimeEntryWriter.TicketAppeared conflict) {
                if (attempt == 1) {
                    return error(Response.Status.CONFLICT, "The ticket changed while saving. Try again.");
                }
            } catch (IllegalArgumentException failure) {
                throw badRequest(failure.getMessage());
            }
        }

        throw new IllegalStateException("Time entry save attempts exhausted.");
    }

    @PUT
    @Path("/{id}")
    public Response update(@PathParam("id") UUID id, UpdateTimeEntryRequest request) {
        if (request == null) {
            throw badRequest("Request body is required.");
        }
        try {
            return Response.ok(writer.update(id, currentUser.id(), request)).build();
        } catch (TimeEntryWriter.StaleEntry failure) {
            return staleEntry();
        } catch (IllegalArgumentException failure) {
            throw badRequest(failure.getMessage());
        }
    }

    @DELETE
    @Path("/{id}")
    public Response delete(@PathParam("id") UUID id, @QueryParam("version") String version) {
        long expectedVersion;
        try {
            expectedVersion = Long.parseLong(version);
        } catch (NumberFormatException failure) {
            return error(Response.Status.BAD_REQUEST, "Version must be a nonnegative integer.");
        }
        if (expectedVersion < 0) {
            return error(Response.Status.BAD_REQUEST, "Version must be a nonnegative integer.");
        }

        try {
            writer.delete(id, currentUser.id(), expectedVersion);
            return Response.noContent().build();
        } catch (TimeEntryWriter.StaleEntry failure) {
            return staleEntry();
        }
    }

    private Response staleEntry() {
        return error(Response.Status.CONFLICT, "The time entry has changed. Reload it and try again.");
    }

    private BadRequestException badRequest(String message) {
        return new BadRequestException(error(Response.Status.BAD_REQUEST, message));
    }

    private Response error(Response.Status status, String message) {
        return Response.status(status)
                .type(MediaType.APPLICATION_JSON)
                .entity(Map.of("message", message))
                .build();
    }
}
