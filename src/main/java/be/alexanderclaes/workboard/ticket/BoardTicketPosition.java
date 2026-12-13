package be.alexanderclaes.workboard.ticket;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;

import java.util.UUID;

@Embeddable
public class BoardTicketPosition {
    @Enumerated(EnumType.STRING)
    @Column(name = "lane", nullable = false, length = 16)
    private TicketStatus lane;

    @Column(name = "ticket_id", nullable = false)
    private UUID ticketId;

    protected BoardTicketPosition() {
    }

    public BoardTicketPosition(TicketStatus lane, UUID ticketId) {
        this.lane = lane;
        this.ticketId = ticketId;
    }

    public TicketStatus lane() {
        return lane;
    }

    public UUID ticketId() {
        return ticketId;
    }
}
