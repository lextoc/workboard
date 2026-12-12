package be.alexanderclaes.workboard.timesheet;

import be.alexanderclaes.workboard.ticket.ExternalTicketNumber;

import java.time.Instant;
import java.util.UUID;

public record CreateTimeEntryRequest(
        UUID projectId,
        UUID ticketId,
        String externalTicketNumber,
        String newTicketTitle,
        String activityTitle,
        String description,
        Instant startTime,
        Instant endTime
) {
    public CreateTimeEntryRequest {
        TimeEntryRequestValidation.validate(projectId, activityTitle, description, startTime, endTime);
        if (ticketId != null && externalTicketNumber != null) {
            throw new IllegalArgumentException("Send either a ticket ID or an external ticket number.");
        }
        if (externalTicketNumber != null) {
            externalTicketNumber = new ExternalTicketNumber(externalTicketNumber).value();
        }
        if (newTicketTitle != null && (externalTicketNumber == null || newTicketTitle.isBlank())) {
            throw new IllegalArgumentException("A new ticket title must be nonblank and requires an external ticket number.");
        }
        if (newTicketTitle != null && newTicketTitle.length() > 200) {
            throw new IllegalArgumentException("New ticket title must be at most 200 characters.");
        }
    }
}
