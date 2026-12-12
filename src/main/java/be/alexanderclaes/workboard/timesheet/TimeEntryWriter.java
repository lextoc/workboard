package be.alexanderclaes.workboard.timesheet;

import be.alexanderclaes.workboard.auth.AppUser;
import be.alexanderclaes.workboard.project.Project;
import be.alexanderclaes.workboard.ticket.ExternalTicketNumber;
import be.alexanderclaes.workboard.ticket.Ticket;
import be.alexanderclaes.workboard.ticket.TicketTitle;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.NotFoundException;

import java.time.Clock;
import java.util.UUID;

@ApplicationScoped
public class TimeEntryWriter {
    @Inject
    EntityManager entityManager;

    @Inject
    Clock clock;

    @Transactional(Transactional.TxType.REQUIRES_NEW)
    public TimeEntryResponse save(CreateTimeEntryRequest request, UUID ownerId) {
        ExternalTicketNumber number = request.externalTicketNumber() == null
                ? null
                : new ExternalTicketNumber(request.externalTicketNumber());

        Ticket ticket = number == null
                ? resolveTicket(request.ticketId(), ownerId)
                : findNumberedTicket(ownerId, request.projectId(), number);

        Project project = requireOwnedProject(request.projectId(), ownerId);
        AppUser owner = entityManager.getReference(AppUser.class, ownerId);

        if (number != null && ticket == null) {
            if (numberedTicketExists(ownerId, project.getId(), number)) {
                throw new TicketAppeared();
            }

            String title = request.newTicketTitle() == null
                    ? request.activityTitle()
                    : request.newTicketTitle();

            ticket = Ticket.fromTimeEntry(
                    new TicketTitle(title.strip()), number, project, owner, clock.instant());
            entityManager.persist(ticket);
        }

        TimeEntry entry = new TimeEntry(
                owner, project, ticket, request.activityTitle(),
                request.description(), request.startTime(), request.endTime());
        entityManager.persist(entry);
        return TimeEntryResponse.from(entry);
    }

    @Transactional
    public TimeEntryResponse update(UUID entryId, UUID ownerId, UpdateTimeEntryRequest request) {
        TimeEntry entry = requireCurrentEntry(entryId, ownerId, request.version());
        Ticket ticket = resolveTicket(request.ticketId(), ownerId);
        Project project = requireOwnedProject(request.projectId(), ownerId);

        entry.revise(project, ticket, request.activityTitle(), request.description(),
                request.startTime(), request.endTime());
        entityManager.flush();
        return TimeEntryResponse.from(entry);
    }

    @Transactional
    public void delete(UUID entryId, UUID ownerId, long version) {
        entityManager.remove(requireCurrentEntry(entryId, ownerId, version));
    }

    private TimeEntry requireCurrentEntry(UUID entryId, UUID ownerId, long version) {
        TimeEntry entry = entityManager.createQuery("""
            SELECT e FROM TimeEntry e
            WHERE e.id = :id AND e.owner.id = :ownerId
            """, TimeEntry.class)
                .setParameter("id", entryId)
                .setParameter("ownerId", ownerId)
                .setLockMode(LockModeType.PESSIMISTIC_WRITE)
                .getSingleResultOrNull();

        if (entry == null) {
            throw new NotFoundException("Time entry not found.");
        }
        if (entry.getVersion() != version) {
            throw new StaleEntry();
        }
        return entry;
    }

    private Ticket findNumberedTicket(UUID ownerId, UUID projectId, ExternalTicketNumber number) {
        return entityManager.createQuery("""
            SELECT t FROM Ticket t
            WHERE t.owner.id = :ownerId
              AND t.project.id = :projectId
              AND t.externalTicketNumber = :number
            """, Ticket.class)
                .setParameter("ownerId", ownerId)
                .setParameter("projectId", projectId)
                .setParameter("number", number.value())
                .setLockMode(LockModeType.PESSIMISTIC_WRITE)
                .getSingleResultOrNull();
    }

    private boolean numberedTicketExists(UUID ownerId, UUID projectId, ExternalTicketNumber number) {
        return entityManager.createQuery("""
            SELECT t.id FROM Ticket t
            WHERE t.owner.id = :ownerId
              AND t.project.id = :projectId
              AND t.externalTicketNumber = :number
            """, UUID.class)
                .setParameter("ownerId", ownerId)
                .setParameter("projectId", projectId)
                .setParameter("number", number.value())
                .getSingleResultOrNull() != null;
    }

    private Project requireOwnedProject(UUID projectId, UUID ownerId) {
        Project project = entityManager.createQuery("""
            SELECT p FROM Project p
            WHERE p.id = :id AND p.owner.id = :ownerId
            """, Project.class)
                .setParameter("id", projectId)
                .setParameter("ownerId", ownerId)
                .setLockMode(LockModeType.PESSIMISTIC_WRITE)
                .getSingleResultOrNull();

        if (project == null) {
            throw new NotFoundException("Project not found.");
        }
        return project;
    }

    private Ticket resolveTicket(UUID ticketId, UUID ownerId) {
        if (ticketId == null) {
            return null;
        }

        Ticket ticket = entityManager.createQuery("""
            SELECT t FROM Ticket t
            WHERE t.id = :id AND t.owner.id = :ownerId
            """, Ticket.class)
                .setParameter("id", ticketId)
                .setParameter("ownerId", ownerId)
                .setLockMode(LockModeType.PESSIMISTIC_WRITE)
                .getSingleResultOrNull();

        if (ticket == null) {
            throw new NotFoundException("Ticket not found.");
        }
        return ticket;
    }

    static final class TicketAppeared extends RuntimeException {
    }

    static final class StaleEntry extends RuntimeException {
    }
}
