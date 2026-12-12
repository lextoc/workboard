package be.alexanderclaes.workboard.ticket;

import java.time.Instant;
import java.util.UUID;

public record TicketResponse(
        UUID id,
        String title,
        String externalTicketNumber,
        TicketStatus status,
        boolean blocked,
        String blockedNote,
        Instant completedAt,
        Instant updatedAt,
        UUID projectId,
        String projectName
) {
    public static TicketResponse from(Ticket ticket) {
        var project = ticket.getProject();

        return new TicketResponse(
                ticket.getId(),
                ticket.getTitle(),
                ticket.getExternalTicketNumber(),
                ticket.getStatus(),
                ticket.isBlocked(),
                ticket.getBlockedNote(),
                ticket.getCompletedAt(),
                ticket.getUpdatedAt(),
                project == null ? null : project.getId(),
                project == null ? null : project.getName()
        );
    }
}
