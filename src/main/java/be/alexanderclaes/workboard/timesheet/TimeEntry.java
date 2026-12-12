package be.alexanderclaes.workboard.timesheet;

import be.alexanderclaes.workboard.auth.AppUser;
import be.alexanderclaes.workboard.project.Project;
import be.alexanderclaes.workboard.ticket.Ticket;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

@Entity
@Table(name = "time_entry")
public class TimeEntry {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    public UUID getId() {
        return id;
    }

    @ManyToOne(optional = false, fetch = FetchType.LAZY)
    @JoinColumn(name = "owner_id", nullable = false, updatable = false)
    private AppUser owner;

    @ManyToOne(optional = false, fetch = FetchType.LAZY)
    @JoinColumn(name = "project_id", nullable = false)
    private Project project;

    public UUID getProjectId() {
        return project.getId();
    }

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "ticket_id")
    private Ticket ticket;

    public UUID getTicketId() {
        return ticket == null ? null : ticket.getId();
    }

    public String getExternalTicketNumber() {
        return ticket == null ? null : ticket.getExternalTicketNumber();
    }

    @Column(name = "activity_title", nullable = false, length = 200)
    private String activityTitle;

    public String getActivityTitle() {
        return activityTitle;
    }

    @Column(length = 10000)
    private String description;

    public String getDescription() {
        return description;
    }

    @Column(name = "start_time", nullable = false)
    private Instant startTime;

    public Instant getStartTime() {
        return startTime;
    }

    @Column(name = "end_time", nullable = false)
    private Instant endTime;

    public Instant getEndTime() {
        return endTime;
    }

    @Version
    @Column(nullable = false)
    private long version;

    public long getVersion() {
        return version;
    }

    protected TimeEntry() {
    }

    public TimeEntry(
        AppUser owner,
        Project project,
        Ticket ticket,
        String activityTitle,
        String description,
        Instant startTime,
        Instant endTime
    ) {
        this.owner = Objects.requireNonNull(owner, "Owner is required.");
        revise(project, ticket, activityTitle, description, startTime, endTime);
    }

    public void revise(
        Project project,
        Ticket ticket,
        String activityTitle,
        String description,
        Instant startTime,
        Instant endTime
    ) {
        Objects.requireNonNull(project, "Project is required.");
        Objects.requireNonNull(startTime, "Start time is required.");
        Objects.requireNonNull(endTime, "End time is required.");

        UUID ownerId = owner.getId();
        if (ownerId == null || !ownerId.equals(project.getOwnerId())) {
            throw new IllegalArgumentException("Project must belong to the entry owner.");
        }


        if (ticket != null) {
            Project ticketProject = ticket.getProject();
            if (!ownerId.equals(ticket.getOwnerId())
                    || project.getId() == null
                    || ticketProject == null
                    || !project.getId().equals(ticketProject.getId())) {
                throw new IllegalArgumentException(
                        "Ticket must belong to the entry owner and project.");
            }
        }

        if (activityTitle == null || activityTitle.isBlank()
                || activityTitle.length() > 200) {
            throw new IllegalArgumentException(
                    "Activity title is required and must be at most 200 characters.");
        }

        if (description != null && description.length() > 10000) {
            throw new IllegalArgumentException("Description must be at most 10000 characters.");
        }

        if (!endTime.isAfter(startTime)) {
            throw new IllegalArgumentException("End time must be after start time.");
        }

        this.project = project;
        this.ticket = ticket;
        this.activityTitle = activityTitle.strip();
        this.description = description;
        this.startTime = startTime;
        this.endTime = endTime;
    }
}
