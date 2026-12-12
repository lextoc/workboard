package be.alexanderclaes.workboard.timesheet;

import java.time.Instant;
import java.util.UUID;

public record TimeEntryResponse(
        UUID id,
        UUID projectId,
        UUID ticketId,
        String externalTicketNumber,
        String activityTitle,
        String description,
        Instant startTime,
        Instant endTime,
        long version
) {
    public static TimeEntryResponse from(TimeEntry entry) {
        return new TimeEntryResponse(
                entry.getId(),
                entry.getProjectId(),
                entry.getTicketId(),
                entry.getExternalTicketNumber(),
                entry.getActivityTitle(),
                entry.getDescription(),
                entry.getStartTime(),
                entry.getEndTime(),
                entry.getVersion()
        );
    }
}
