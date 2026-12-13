package be.alexanderclaes.workboard.auth;

import be.alexanderclaes.workboard.ticket.BoardTicketPosition;
import be.alexanderclaes.workboard.ticket.TicketStatus;
import jakarta.persistence.*;

import java.time.Instant;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

@Entity
@Table(
        name = "app_user",
        uniqueConstraints = @UniqueConstraint(
                name = "app_user_email_unique",
                columnNames = "email"
        )
)
public class AppUser {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false, length = 254, updatable = false)
    private String email;

    @Column(name = "password_hash", nullable = false, length = 512)
    private String passwordHash;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "board_order_initialized", nullable = false)
    private boolean boardOrderInitialized;

    @ElementCollection
    @CollectionTable(name = "ticket_board_order", joinColumns = @JoinColumn(name = "owner_id"))
    @OrderColumn(name = "order_index")
    private List<BoardTicketPosition> boardPositions = new ArrayList<>();

    public boolean hasBoardOrder() {
        return boardOrderInitialized;
    }

    public Map<TicketStatus, List<UUID>> boardOrder() {
        var order = new EnumMap<TicketStatus, List<UUID>>(TicketStatus.class);
        for (BoardTicketPosition position : boardPositions) {
            order.computeIfAbsent(position.lane(), lane -> new ArrayList<>()).add(position.ticketId());
        }
        return order;
    }

    public void orderBoardLane(TicketStatus lane, List<UUID> ids) {
        var placed = new HashSet<>(ids);
        boardPositions.removeIf(position -> position.lane() == lane || placed.contains(position.ticketId()));
        ids.forEach(ticketId -> boardPositions.add(new BoardTicketPosition(lane, ticketId)));
        boardOrderInitialized = true;
    }

    protected AppUser() {
    }

    public AppUser(String email, String passwordHash, Instant createdAt) {
        String normalized = normalizeEmail(email);

        if (normalized.isBlank() || normalized.length() > 254) {
            throw new IllegalArgumentException("Invalid email.");
        }

        if (passwordHash == null || passwordHash.isBlank()) {
            throw new IllegalArgumentException("Password hash is required.");
        }

        this.email = normalized;
        this.passwordHash = passwordHash;
        this.createdAt = Objects.requireNonNull(createdAt);
    }

    public static String normalizeEmail(String email) {
        return Objects.requireNonNull(email).trim().toLowerCase(Locale.ROOT);
    }

    public UUID getId() {
        return id;
    }

    public String getEmail() {
        return email;
    }

    String passwordHash() {
        return passwordHash;
    }
}
