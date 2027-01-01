package be.alexanderclaes.workboard.timer;

import be.alexanderclaes.workboard.auth.AppUser;
import be.alexanderclaes.workboard.project.Project;
import be.alexanderclaes.workboard.ticket.Ticket;
import be.alexanderclaes.workboard.timesheet.TimeEntry;
import be.alexanderclaes.workboard.timesheet.TimeEntryResponse;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.NotFoundException;

import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

@ApplicationScoped
public class TimerService {

    @Inject
    EntityManager entityManager;

    @Inject
    Clock clock;

    @Transactional
    public TimerResponse start(
            StartTimerRequest request,
            UUID ownerId
    ) {
        Ticket ticket = resolveTicket(
                request.ticketId(),
                ownerId
        );

        Project project = requireOwnedProject(
                request.projectId(),
                ownerId
        );

        AppUser owner = entityManager.find(
                AppUser.class,
                ownerId,
                LockModeType.PESSIMISTIC_WRITE
        );

        if (owner == null) {
            throw new NotFoundException("User not found.");
        }

        if (findCurrent(ownerId) != null) {
            throw new TimerAlreadyRunning();
        }

        ActiveTimer timer = new ActiveTimer(
                owner,
                project,
                ticket,
                request.activityTitle(),
                request.description(),
                now()
        );

        entityManager.persist(timer);
        entityManager.flush();

        return TimerResponse.from(timer, clock.instant());
    }

    @Transactional
    public TimerResponse current(UUID ownerId) {
        ActiveTimer timer = findCurrent(ownerId);

        if (timer == null) {
            return null;
        }

        return TimerResponse.from(timer, clock.instant());
    }

    @Transactional
    public TimeEntryResponse stop(
            UUID timerId,
            UUID ownerId
    ) {
        lockLinkedTicket(timerId, ownerId);

        ActiveTimer timer = requireOwnedTimer(
                timerId,
                ownerId
        );

        Instant stoppedAt = now();

        if (!stoppedAt.isAfter(timer.getStartedAt())) {
            throw new TimerNotReady();
        }

        TimeEntry entry = timer.stop(stoppedAt);

        entityManager.persist(entry);
        entityManager.remove(timer);
        entityManager.flush();

        return TimeEntryResponse.from(entry);
    }

    @Transactional
    public void discard(UUID timerId, UUID ownerId) {
        ActiveTimer timer = requireOwnedTimer(
                timerId,
                ownerId
        );

        entityManager.remove(timer);
    }

    private Instant now() {
        return clock.instant()
                .truncatedTo(ChronoUnit.MICROS);
    }

    private ActiveTimer findCurrent(UUID ownerId) {
        return entityManager.createQuery("""
                SELECT t FROM ActiveTimer t
                WHERE t.owner.id = :ownerId
                """, ActiveTimer.class)
                .setParameter("ownerId", ownerId)
                .getSingleResultOrNull();
    }

    private ActiveTimer requireOwnedTimer(
            UUID timerId,
            UUID ownerId
    ) {
        ActiveTimer timer = entityManager.createQuery("""
                SELECT t FROM ActiveTimer t
                WHERE t.id = :timerId
                AND t.owner.id = :ownerId
                """, ActiveTimer.class)
                .setParameter("timerId", timerId)
                .setParameter("ownerId", ownerId)
                .setLockMode(LockModeType.PESSIMISTIC_WRITE)
                .getSingleResultOrNull();

        if (timer == null) {
            throw new NotFoundException("Timer not found.");
        }

        return timer;
    }

    private Project requireOwnedProject(
            UUID projectId,
            UUID ownerId
    ) {
        Project project = entityManager.createQuery("""
                SELECT p FROM Project p
                WHERE p.id = :projectId
                AND p.owner.id = :ownerId
                """, Project.class)
                .setParameter("projectId", projectId)
                .setParameter("ownerId", ownerId)
                .setLockMode(LockModeType.PESSIMISTIC_WRITE)
                .getSingleResultOrNull();

        if (project == null) {
            throw new NotFoundException("Project not found.");
        }

        return project;
    }

    private Ticket resolveTicket(
            UUID ticketId,
            UUID ownerId
    ) {
        if (ticketId == null) {
            return null;
        }

        Ticket ticket = entityManager.createQuery("""
                SELECT t FROM Ticket t
                WHERE t.id = :ticketId
                AND t.owner.id = :ownerId
                """, Ticket.class)
                .setParameter("ticketId", ticketId)
                .setParameter("ownerId", ownerId)
                .setLockMode(LockModeType.PESSIMISTIC_WRITE)
                .getSingleResultOrNull();

        if (ticket == null) {
            throw new NotFoundException("Ticket not found.");
        }

        return ticket;
    }

    private void lockLinkedTicket(
            UUID timerId,
            UUID ownerId
    ) {
        UUID ticketId = entityManager.createQuery("""
                SELECT t.ticket.id FROM ActiveTimer t
                WHERE t.id = :timerId
                AND t.owner.id = :ownerId
                AND t.ticket IS NOT NULL
                """, UUID.class)
                .setParameter("timerId", timerId)
                .setParameter("ownerId", ownerId)
                .getSingleResultOrNull();

        if (ticketId != null) {
            entityManager.find(
                    Ticket.class,
                    ticketId,
                    LockModeType.PESSIMISTIC_WRITE
            );
        }
    }

    static final class TimerAlreadyRunning extends RuntimeException {
    }

    static final class TimerNotReady extends RuntimeException {
    }
}
