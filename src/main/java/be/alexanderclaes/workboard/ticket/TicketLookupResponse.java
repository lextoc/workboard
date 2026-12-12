package be.alexanderclaes.workboard.ticket;

import java.util.UUID;

public record TicketLookupResponse(
        UUID id,
        String title,
        String externalTicketNumber,
        TicketStatus status
) {
}
