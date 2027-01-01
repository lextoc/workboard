package be.alexanderclaes.workboard.timer;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.UUID;

public record StartTimerRequest(
        @NotNull(message = "Project is required.")
        UUID projectId,
        UUID ticketId,
        @NotBlank(message = "Activity title is required.")
        @Size(max = 200, message = "Activity title must be at most 200 characters.")
        String activityTitle,
        @Size(max = 10000, message = "Description must be at most 10000 characters.")
        String description
) {
}
