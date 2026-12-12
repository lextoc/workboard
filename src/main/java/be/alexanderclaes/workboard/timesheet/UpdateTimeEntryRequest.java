package be.alexanderclaes.workboard.timesheet;

import java.time.Instant;
import java.util.UUID;

public record UpdateTimeEntryRequest(
        Long version,
        UUID projectId,
        UUID ticketId,
        String activityTitle,
        String description,
        Instant startTime,
        Instant endTime
) {
    public UpdateTimeEntryRequest {
        if (version == null || version < 0) {
            throw new IllegalArgumentException("Version must be a nonnegative integer.");
        }
        TimeEntryRequestValidation.validate(projectId, activityTitle, description, startTime, endTime);
    }
}
