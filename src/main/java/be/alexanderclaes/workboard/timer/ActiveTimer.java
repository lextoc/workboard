package be.alexanderclaes.workboard.timer;

import be.alexanderclaes.workboard.auth.AppUser;
import be.alexanderclaes.workboard.project.Project;
import be.alexanderclaes.workboard.ticket.Ticket;
import be.alexanderclaes.workboard.timesheet.TimeEntry;
import jakarta.persistence.*;

import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

@Entity
@Table(name = "active_timer")
public class ActiveTimer {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @OneToOne(optional = false, fetch = FetchType.LAZY)
    @JoinColumn(
            name = "owner_id",
            nullable = false,
            updatable = false,
            unique = true
    )
    private AppUser owner;

    @ManyToOne(optional = false, fetch = FetchType.LAZY)
    @JoinColumn(name = "project_id", nullable = false)
    private Project project;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "ticket_id")
    private Ticket ticket;

    @Column(name = "activity_title", nullable = false, length = 200)
    private String activityTitle;

    @Column(length = 10000)
    private String description;

    @Column(name = "started_at", nullable = false, updatable = false)
    private Instant startedAt;

    protected ActiveTimer() {
    }

    public ActiveTimer(
            AppUser owner,
            Project project,
            Ticket ticket,
            String activityTitle,
            String description,
            Instant startedAt
    ) {
        this.owner = Objects.requireNonNull(owner, "Owner is required.");
        this.project = Objects.requireNonNull(project, "Project is required.");
        this.startedAt = Objects.requireNonNull(
                startedAt, "Start time is required."
        );

        UUID ownerId = owner.getId();

        if (ownerId == null || !ownerId.equals(project.getOwnerId())) {
            throw new IllegalArgumentException(
                    "Project must belong to the timer owner."
            );
        }

        if (ticket != null) {
            Project ticketProject = ticket.getProject();

            if (!ownerId.equals(ticket.getOwnerId())
                    || project.getId() == null
                    || ticketProject == null
                    || !project.getId().equals(ticketProject.getId())) {
                throw new IllegalArgumentException(
                        "Ticket must belong to the timer owner and project."
                );
            }
        }

        if (activityTitle == null
                || activityTitle.isBlank()
                || activityTitle.length() > 200) {
            throw new IllegalArgumentException(
                    "Activity title is required and must be at most 200 characters."
            );
        }

        if (description != null && description.length() > 10000) {
            throw new IllegalArgumentException(
                    "Description must be at most 10000 characters."
            );
        }

        this.ticket = ticket;
        this.activityTitle = activityTitle.strip();
        this.description = description;
    }

    public TimeEntry stop(Instant stoppedAt) {
        return new TimeEntry(
                owner,
                project,
                ticket,
                activityTitle,
                description,
                startedAt,
                stoppedAt
        );
    }

    public UUID getId() {
        return id;
    }

    public UUID getProjectId() {
        return project.getId();
    }

    public UUID getTicketId() {
        return ticket == null ? null : ticket.getId();
    }

    public String getActivityTitle() {
        return activityTitle;
    }

    public String getDescription() {
        return description;
    }

    public Instant getStartedAt() {
        return startedAt;
    }
}