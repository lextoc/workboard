package be.alexanderclaes.workboard.timesheet;

import be.alexanderclaes.workboard.auth.CurrentUser;
import io.quarkus.security.Authenticated;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import jakarta.ws.rs.BadRequestException;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.PUT;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;

import java.time.Instant;
import java.time.format.DateTimeParseException;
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

    @GET
    public Response list(@QueryParam("start") String start, @QueryParam("end") String end) {
        if (start == null || end == null) {
            return error(Response.Status.BAD_REQUEST, "Start and end are required.");
        }

        Instant rangeStart;
        Instant rangeEnd;
        try {
            rangeStart = Instant.parse(start);
            rangeEnd = Instant.parse(end);
        } catch (DateTimeParseException failure) {
            return error(Response.Status.BAD_REQUEST, "Start and end must be ISO 8601 timestamps with an offset.");
        }

        if (!rangeEnd.isAfter(rangeStart)) {
            return error(Response.Status.BAD_REQUEST, "End must be after start.");
        }

        var entries = entityManager.createQuery("""
            SELECT new be.alexanderclaes.workboard.timesheet.TimeEntryResponse(
                e.id, e.project.id, t.id, t.externalTicketNumber, e.activityTitle, e.description,
                e.startTime, e.endTime, e.version
            )
            FROM TimeEntry e
            LEFT JOIN e.ticket t
            WHERE e.owner.id = :ownerId AND e.startTime < :end AND e.endTime > :start
            ORDER BY e.startTime ASC, e.id ASC
            """, TimeEntryResponse.class)
                .setParameter("ownerId", currentUser.id())
                .setParameter("start", rangeStart)
                .setParameter("end", rangeEnd)
                .getResultList();

        return Response.ok(entries).build();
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
