package be.alexanderclaes.workboard.timesheet;

import java.time.Instant;
import java.util.UUID;

final class TimeEntryRequestValidation {
    private TimeEntryRequestValidation() {
    }

    static void validate(UUID projectId, String activityTitle, String description, Instant startTime, Instant endTime) {
        if (projectId == null) {
            throw new IllegalArgumentException("Project is required.");
        }
        if (activityTitle == null || activityTitle.isBlank() || activityTitle.length() > 200) {
            throw new IllegalArgumentException("Activity title is required and must be at most 200 characters.");
        }
        if (description != null && description.length() > 10000) {
            throw new IllegalArgumentException("Description must be at most 10000 characters.");
        }
        if (startTime == null || endTime == null) {
            throw new IllegalArgumentException("Start and end times are required.");
        }
        if (!endTime.isAfter(startTime)) {
            throw new IllegalArgumentException("End time must be after start time.");
        }
    }
}
