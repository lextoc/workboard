package be.alexanderclaes.workboard.timer;

import be.alexanderclaes.workboard.auth.CurrentUser;
import io.quarkus.security.Authenticated;
import jakarta.inject.Inject;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;

import java.util.Map;
import java.util.UUID;

@Path("/api/timers")
@Produces(MediaType.APPLICATION_JSON)
@Authenticated
public class TimerResource {
    @Inject
    CurrentUser currentUser;

    @Inject
    TimerService timers;

    @POST
    @Consumes(MediaType.APPLICATION_JSON)
    public Response start(@NotNull(message = "Request body is required.") @Valid StartTimerRequest request) {
        try {
            TimerResponse timer = timers.start(request, currentUser.id());
            return Response.status(Response.Status.CREATED).entity(timer).build();
        } catch (TimerService.TimerAlreadyRunning failure) {
            return error(Response.Status.CONFLICT, "A timer is already running.");
        } catch (IllegalArgumentException failure) {
            return error(Response.Status.BAD_REQUEST, failure.getMessage());
        }
    }

    @GET
    @Path("/current")
    public Response current() {
        TimerResponse timer = timers.current(currentUser.id());
        return (timer == null ? Response.noContent() : Response.ok(timer))
                .header("Cache-Control", "no-store").build();
    }

    @POST
    @Path("/{id}/stop")
    public Response stop(@PathParam("id") UUID id) {
        try {
            return Response.ok(timers.stop(id, currentUser.id())).build();
        } catch (TimerService.TimerNotReady failure) {
            return error(Response.Status.CONFLICT, "The timer has no positive elapsed time yet.");
        }
    }

    @DELETE
    @Path("/{id}")
    public Response discard(@PathParam("id") UUID id) {
        timers.discard(id, currentUser.id());
        return Response.noContent().build();
    }

    private Response error(Response.Status status, String message) {
        return Response.status(status).entity(Map.of("message", message)).build();
    }
}
