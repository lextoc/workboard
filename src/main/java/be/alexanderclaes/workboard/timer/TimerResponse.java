package be.alexanderclaes.workboard.timer;

import java.time.Instant;
import java.util.UUID;

/**
 * Represents an active timer at the time the response is created.
 *
 * @param serverTime the server's current timestamp. Clients calculate
 *                   the initial elapsed duration as serverTime - startedAt
 *                   so that differences between the client and server
 *                   clocks do not affect the displayed duration.
 *                   Clients can then advance the display locally using
 *                   a monotonic clock. The server determines the final
 *                   duration when the timer is stopped.
 */
public record TimerResponse(
        UUID id,
        UUID projectId,
        UUID ticketId,
        String activityTitle,
        String description,
        Instant startedAt,
        Instant serverTime
) {

    public static TimerResponse from(
            ActiveTimer timer,
            Instant serverTime
    ) {
        return new TimerResponse(
                timer.getId(),
                timer.getProjectId(),
                timer.getTicketId(),
                timer.getActivityTitle(),
                timer.getDescription(),
                timer.getStartedAt(),
                serverTime
        );
    }
}
