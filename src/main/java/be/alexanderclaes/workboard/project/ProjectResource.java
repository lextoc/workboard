package be.alexanderclaes.workboard.project;

import be.alexanderclaes.workboard.auth.AppUser;
import be.alexanderclaes.workboard.auth.CurrentUser;
import io.quarkus.security.Authenticated;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import jakarta.persistence.LockModeType;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Path("/api/projects")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
@Authenticated
public class ProjectResource {
    @Inject
    EntityManager entityManager;

    @Inject
    CurrentUser currentUser;

    public record SearchRequest(List<UUID> ids, String q, Integer page, Integer pageSize) {}

    public record SearchResponse(List<ProjectResponse> items, long total, int page, int pageSize) {}

    @POST
    @Path("/search")
    public SearchResponse search(SearchRequest request) {
        if (request == null) throw new BadRequestException("Request body is required.");
        boolean paginated = request.page() != null || request.pageSize() != null;
        int page = request.page() == null ? 1 : request.page();
        int size = request.pageSize() == null ? 25 : request.pageSize();
        if (size < 1 || size > 100 || page < 1 || page > Integer.MAX_VALUE / size) {
            throw new BadRequestException("Invalid page or page size.");
        }
        if (request.ids() != null && request.ids().isEmpty()) {
            return new SearchResponse(List.of(), 0, 1, paginated ? size : 0);
        }

        var jpql = new StringBuilder(" FROM Project p WHERE p.owner.id = :userId");
        var parameters = new LinkedHashMap<String, Object>();
        parameters.put("userId", currentUser.id());
        if (request.ids() != null) {
            jpql.append(" AND p.id IN :ids");
            parameters.put("ids", request.ids());
        }
        if (request.q() != null && !request.q().isBlank()) {
            jpql.append(" AND LOCATE(LOWER(:q), LOWER(p.name)) > 0");
            parameters.put("q", request.q().strip());
        }
        var query = entityManager.createQuery("SELECT p" + jpql + " ORDER BY p.id ASC", Project.class);
        parameters.forEach(query::setParameter);
        long total = -1;
        if (paginated) {
            var count = entityManager.createQuery("SELECT COUNT(p)" + jpql, Long.class);
            parameters.forEach(count::setParameter);
            total = count.getSingleResult();
            page = (int) Math.min(page, Math.max(1, (total + size - 1) / size));
            query.setFirstResult((page - 1) * size).setMaxResults(size);
        }
        var items = query.getResultList().stream().map(ProjectResponse::from).toList();
        return new SearchResponse(items, paginated ? total : items.size(), page, paginated ? size : items.size());
    }

    @POST
    @Transactional
    public Response create(CreateProjectRequest request) {
        if (request == null) {
            throw new BadRequestException(
                    Response.status(Response.Status.BAD_REQUEST)
                            .type(MediaType.APPLICATION_JSON_TYPE)
                            .entity(Map.of("message", "Request body is required."))
                            .build()
            );
        }

        Project project = new Project();
        project.setName(request.name());
        project.assignOwner(
                entityManager.getReference(AppUser.class, currentUser.id())
        );

        entityManager.persist(project);

        return Response.status(Response.Status.CREATED)
                .entity(ProjectResponse.from(project))
                .build();
    }

    @PUT
    @Path("/{id}")
    @Transactional
    public ProjectResponse update(
            @PathParam("id") UUID id,
            UpdateProjectRequest request
    ) {
        if (request == null) {
            throw new BadRequestException(
                    Response.status(Response.Status.BAD_REQUEST)
                            .type(MediaType.APPLICATION_JSON_TYPE)
                            .entity(Map.of("message", "Request body is required."))
                            .build()
            );
        }

        Project project = requireOwnedProject(id);

        project.setName(request.name());

        return ProjectResponse.from(project);
    }

    @Transactional
    @DELETE
    @Path("/{id}")
    public Response delete(@PathParam("id") UUID id) {
        Project project = requireOwnedProject(id, LockModeType.PESSIMISTIC_WRITE);

        if (!entityManager.createQuery("SELECT t.id FROM ActiveTimer t WHERE t.project.id = :id", UUID.class)
                .setParameter("id", id).setMaxResults(1).getResultList().isEmpty()) {
            return Response.status(Response.Status.CONFLICT)
                    .entity(Map.of("message", "Stop or discard the active timer before deleting this project."))
                    .build();
        }

        boolean hasLoggedTime = !entityManager.createQuery("""
            SELECT e.id FROM TimeEntry e
            WHERE e.project.id = :projectId
            """, UUID.class)
                .setParameter("projectId", id)
                .setMaxResults(1)
                .getResultList()
                .isEmpty();

        if (hasLoggedTime) {
            return Response.status(Response.Status.CONFLICT)
                    .type(MediaType.APPLICATION_JSON)
                    .entity(Map.of("message", "A project with logged time cannot be deleted."))
                    .build();
        }

        long assignedTickets = entityManager.createQuery(
                "SELECT COUNT(t) FROM Ticket t WHERE t.project.id = :projectId",
                Long.class
        )
                .setParameter("projectId", id)
                .getSingleResult();

        if (assignedTickets > 0) {
            return Response.status(Response.Status.CONFLICT)
                    .type(MediaType.APPLICATION_JSON_TYPE)
                    .entity(Map.of("message", "Unassign this project's tickets before deleting it."))
                    .build();
        }

        entityManager.remove(project);

        return Response.noContent().build();
    }

    private Project requireOwnedProject(UUID projectId) {
        return requireOwnedProject(projectId, LockModeType.NONE);
    }

    private Project requireOwnedProject(UUID projectId, LockModeType lockMode) {
        return entityManager.createQuery("""
            SELECT p FROM Project p
            WHERE p.id = :projectId
              AND p.owner.id = :userId
            """, Project.class)
                .setParameter("projectId", projectId)
                .setParameter("userId", currentUser.id())
                .setLockMode(lockMode)
                .getResultList()
                .stream()
                .findFirst()
                .orElseThrow(() -> new NotFoundException("Project not found."));
    }
}
