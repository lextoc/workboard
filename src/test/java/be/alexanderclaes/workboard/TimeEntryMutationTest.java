package be.alexanderclaes.workboard;

import java.util.List;
import be.alexanderclaes.workboard.auth.AppUser;
import io.quarkus.narayana.jta.QuarkusTransaction;
import io.quarkus.test.junit.QuarkusTest;
import org.junit.jupiter.api.Test;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.nullValue;

@QuarkusTest
class TimeEntryMutationTest extends AuthenticatedApiTest {
    private static final String ENTRY_PATH = "/api/time-entries/{id}";
    private static final String START = "2026-09-15T07:00:00Z";
    private static final String END = "2026-09-15T08:30:00Z";

    @Test
    void editsAndDeletesWithTheCurrentVersionAndRejectsStaleRequests() {
        String project = createProject("Project");
        Entry entry = createEntry(project, null);
        var update = edit(project, entry.version());
        update.put("activityTitle", "First edit");
        update.put("startTime", "2026-09-15T07:30:00Z");
        int nextVersion = given().body(update).put(ENTRY_PATH, entry.id())
                .then().statusCode(200)
                .body("activityTitle", equalTo("First edit"))
                .body("startTime", equalTo("2026-09-15T07:30:00Z"))
                .body("version", equalTo(entry.version() + 1))
                .extract().path("version");

        update.put("activityTitle", "Stale edit");
        given().body(update).put(ENTRY_PATH, entry.id()).then().statusCode(409);
        given().queryParam("version", entry.version()).delete(ENTRY_PATH, entry.id())
                .then().statusCode(409);
        given().body(Map.of("start", START, "end", END)).post("/api/time-entries/search")
                .then().statusCode(200)
                .body("items.size()", equalTo(1))
                .body("items[0].activityTitle", equalTo("First edit"))
                .body("items[0].version", equalTo(nextVersion));

        given().queryParam("version", nextVersion).delete(ENTRY_PATH, entry.id())
                .then().statusCode(204);
        given().body(Map.of("start", START, "end", END)).post("/api/time-entries/search")
                .then().statusCode(200).body("items.size()", equalTo(0));
        given().queryParam("version", nextVersion).delete(ENTRY_PATH, entry.id())
                .then().statusCode(404);
    }

    @Test
    void preservesNumberedTicketsAfterUnlinkingOrDeletingTheirLastEntry() {
        String original = createProject("Original");
        String occupied = createProject("Occupied");
        String destination = createProject("Destination");
        Entry entry = createEntry(original, "ABC-123");
        Entry other = createEntry(occupied, "ABC-123");

        var update = edit(destination, entry.version());
        update.put("ticketId", entry.ticketId());
        given().body(update).put(ENTRY_PATH, entry.id()).then().statusCode(400);
        update.remove("ticketId");
        int unlinkedVersion = given().body(update).put(ENTRY_PATH, entry.id()).then().statusCode(200)
                .body("projectId", equalTo(destination)).body("ticketId", nullValue())
                .body("externalTicketNumber", nullValue())
                .extract().path("version");

        given().queryParam("version", other.version()).delete(ENTRY_PATH, other.id())
                .then().statusCode(204);
        given().body(Map.of("ids", List.of(other.ticketId()), "includeOlderDone", true)).post("/api/tickets/search").then().statusCode(200)
                .body("items[0].externalTicketNumber", equalTo("ABC-123"));
        given().body(Map.of("ids", List.of(entry.ticketId()), "includeOlderDone", true)).post("/api/tickets/search").then().statusCode(200)
                .body("items[0].projectId", equalTo(original)).body("items[0].externalTicketNumber", equalTo("ABC-123"));
        given().body(ticketEdit(null)).put("/api/tickets/{id}", entry.ticketId())
                .then().statusCode(409).body("message", equalTo("A numbered ticket must have a project."));
        given().body(ticketEdit(occupied)).put("/api/tickets/{id}", entry.ticketId())
                .then().statusCode(409)
                .body("message", equalTo("The destination project already has a ticket with this number."));
        given().body(ticketEdit(destination)).put("/api/tickets/{id}", entry.ticketId())
                .then().statusCode(200).body("projectId", equalTo(destination));

        var relink = edit(destination, unlinkedVersion);
        relink.put("ticketId", entry.ticketId());
        given().body(relink).put(ENTRY_PATH, entry.id()).then().statusCode(200)
                .body("ticketId", equalTo(entry.ticketId()))
                .body("externalTicketNumber", equalTo("ABC-123"));
    }

    @Test
    void rejectsMissingOrInvalidVersions() {
        String project = createProject("Project");
        Entry entry = createEntry(project, null);
        given().body(entryFields(project)).put(ENTRY_PATH, entry.id()).then().statusCode(400)
                .body("message", equalTo("Version must be a nonnegative integer."));
        given().body(edit(project, -1)).put(ENTRY_PATH, entry.id()).then().statusCode(400)
                .body("message", equalTo("Version must be a nonnegative integer."));
        given().delete(ENTRY_PATH, entry.id()).then().statusCode(400);
        given().queryParam("version", "invalid").delete(ENTRY_PATH, entry.id())
                .then().statusCode(400);
        given().queryParam("version", -1).delete(ENTRY_PATH, entry.id()).then().statusCode(400);
    }

    @Test
    void reportsMissingBodiesAndInvalidTimeRangesAsBadRequests() {
        String project = createProject("Project");
        Entry entry = createEntry(project, null);

        given().post("/api/time-entries").then().statusCode(400)
                .body("message", equalTo("Request body is required."));
        given().body("null").put(ENTRY_PATH, entry.id()).then().statusCode(400)
                .body("message", equalTo("Request body is required."));

        var invalidRange = edit(project, entry.version());
        invalidRange.put("endTime", START);
        given().body(invalidRange).post("/api/time-entries").then().statusCode(400)
                .body("message", equalTo("End time must be after start time."));
        given().body(invalidRange).put(ENTRY_PATH, entry.id()).then().statusCode(400)
                .body("message", equalTo("End time must be after start time."));
    }

    @Test
    void onlyAllowsTheEntryOwnerToEditOrDeleteIt() {
        String project = createProject("Project");
        Entry entry = createEntry(project, null);
        var credentials = Map.of(
                "email", UUID.randomUUID() + "@example.com", "password", "a-long-test-password");
        UUID otherId = UUID.fromString(anonymous().body(credentials).post("/api/auth/register")
                .then().statusCode(201).extract().path("id"));

        try {
            String session = anonymous().body(credentials).post("/api/auth/login")
                    .then().statusCode(200).extract().cookie("workboard-session");
            anonymous().cookie("workboard-session", session).body(edit(project, entry.version()))
                    .put(ENTRY_PATH, entry.id()).then().statusCode(404);
            anonymous().cookie("workboard-session", session).queryParam("version", entry.version())
                    .delete(ENTRY_PATH, entry.id()).then().statusCode(404);
            given().body(Map.of("start", START, "end", END)).post("/api/time-entries/search")
                    .then().statusCode(200).body("items[0].id", equalTo(entry.id()))
                    .body("items[0].version", equalTo(entry.version()));
        } finally {
            QuarkusTransaction.requiringNew().run(() -> {
                authEntityManager.createQuery("DELETE FROM UserSession s WHERE s.user.id = :id")
                        .setParameter("id", otherId).executeUpdate();
                authEntityManager.remove(authEntityManager.find(AppUser.class, otherId));
            });
        }
    }

    private String createProject(String name) {
        return given().body(Map.of("name", name)).post("/api/projects")
                .then().statusCode(201).extract().path("id");
    }

    private Entry createEntry(String project, String number) {
        var body = entryFields(project);
        if (number != null) {
            body.put("externalTicketNumber", number);
        }
        var created = given().body(body).post("/api/time-entries").then().statusCode(201).extract();
        return new Entry(created.path("id"), created.path("ticketId"), created.path("version"));
    }

    private Map<String, Object> edit(String project, int version) {
        var body = entryFields(project);
        body.put("version", version);
        return body;
    }

    private Map<String, Object> entryFields(String project) {
        return new HashMap<>(Map.of(
                "projectId", project, "activityTitle", "Worked on Workboard",
                "startTime", START, "endTime", END
        ));
    }

    private Map<String, Object> ticketEdit(String projectId) {
        var body = new HashMap<String, Object>(Map.of(
                "title", "Worked on Workboard", "status", "TODO", "blocked", false
        ));
        body.put("projectId", projectId);
        return body;
    }

    private record Entry(String id, String ticketId, int version) {
    }
}
