package be.alexanderclaes.workboard.ticket;

import be.alexanderclaes.workboard.auth.AppUser;
import be.alexanderclaes.workboard.project.Project;
import jakarta.persistence.*;

import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

@Entity
@Table(
        name = "ticket",
        uniqueConstraints = @UniqueConstraint(
                name = "ticket_owner_project_external_number_unique",
                columnNames = {"owner_id", "project_id", "external_ticket_number"}
        )
)
public class Ticket {
    protected Ticket() {
    }

    public Ticket(TicketTitle title, TicketStatus status, Instant now) {
        setTitle(title);
        changeState(status, false, null, now);
    }

    public static Ticket fromTimeEntry(
            TicketTitle title,
            ExternalTicketNumber number,
            Project project,
            AppUser owner,
            Instant now
    ) {
        Objects.requireNonNull(project, "Project is required.");
        Objects.requireNonNull(owner, "Owner is required.");

        UUID ownerId = owner.getId();
        if (ownerId == null || !ownerId.equals(project.getOwnerId())) {
            throw new IllegalArgumentException("Project must belong to the ticket owner.");
        }

        Ticket ticket = new Ticket(title, TicketStatus.TODO, now);
        ticket.setProject(project);
        ticket.assignOwner(owner);
        ticket.externalTicketNumber = Objects.requireNonNull(number, "Ticket number is required.").value();
        return ticket;
    }

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    public UUID getId() {
        return id;
    }

    @Column(nullable = false, length = 200)
    private String title;

    public String getTitle() {
        return title;
    }

    public void setTitle(TicketTitle title) {
        this.title = Objects.requireNonNull(title, "Title is required.").value();
    }

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private TicketStatus status;

    public TicketStatus getStatus() {
        return status;
    }

    private boolean blocked;

    public boolean isBlocked() {
        return blocked;
    }

    @Column(length = 1000)
    private String blockedNote;

    public String getBlockedNote() {
        return blockedNote;
    }

    private Instant completedAt;

    public Instant getCompletedAt() {
        return completedAt;
    }

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    @ManyToOne(optional = true)
    @JoinColumn(name = "project_id", nullable = true)
    private Project project;

    public Project getProject() {
        return project;
    }

    public void setProject(Project project) {
        if (project == null && externalTicketNumber != null) {
            throw new IllegalArgumentException("A numbered ticket must have a project.");
        }

        this.project = project;
    }

    @ManyToOne(optional = false, fetch = FetchType.LAZY)
    @JoinColumn(name = "owner_id", nullable = false, updatable = false)
    private AppUser owner;

    public void assignOwner(AppUser owner) {
        if (this.owner != null) {
            throw new IllegalStateException("Owner is already assigned.");
        }

        this.owner = Objects.requireNonNull(owner);
    }

    @Column(name = "external_ticket_number", length = 100)
    private String externalTicketNumber;

    public String getExternalTicketNumber() {
        return externalTicketNumber;
    }

    public UUID getOwnerId() {
        return owner == null ? null : owner.getId();
    }

    public void changeState(
            TicketStatus status,
            boolean blocked,
            BlockedNote blockedNote,
            Instant now
    ) {
        if (status == null) {
            throw new IllegalArgumentException("Status is required.");
        }

        if (blocked && status == TicketStatus.DONE) {
            throw new IllegalArgumentException(
                    "Unblock this ticket before moving it to DONE.");
        }

        if (blocked && blockedNote == null) {
            throw new IllegalArgumentException(
                    "Please provide a reason for blocking this ticket.");
        }

        Objects.requireNonNull(now, "Current time is required.");

        Instant nextCompletedAt = null;

        if (status == TicketStatus.DONE) {
            nextCompletedAt = this.status == TicketStatus.DONE
                    ? this.completedAt
                    : now;
        }

        this.status = status;
        this.blocked = blocked;
        this.blockedNote = blocked ? blockedNote.value() : null;
        this.completedAt = nextCompletedAt;
        this.updatedAt = now;
    }
}
