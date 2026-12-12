package be.alexanderclaes.workboard.ticket;

import java.util.UUID;

public record TicketTimeTotalResponse(UUID ticketId, long durationMilliseconds) {
}
