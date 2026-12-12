package be.alexanderclaes.workboard.ticket;

import be.alexanderclaes.workboard.timesheet.TimeEntryResponse;

import java.util.List;
import java.util.UUID;

public record TicketTimeHistoryResponse(
        UUID ticketId,
        long durationMilliseconds,
        List<TimeEntryResponse> entries
) {
}
