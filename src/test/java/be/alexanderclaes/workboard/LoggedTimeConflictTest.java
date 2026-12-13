package be.alexanderclaes.workboard;

import java.util.List;
import io.quarkus.test.junit.QuarkusTest;
import org.junit.jupiter.api.Test;

import java.util.HashMap;
import java.util.Map;

import static org.hamcrest.Matchers.equalTo;

@QuarkusTest
class LoggedTimeConflictTest extends AuthenticatedApiTest {
    @Test
    void preventsDeletingMovingOrUnassigningATicketWithLoggedTime() {
        String projectId = createProject("Original project");
        String destinationId = createProject("Destination project");
        String ticketId = given()
                .body(Map.of("title", "Original title", "status", "TODO", "projectId", projectId))
                .post("/api/tickets")
                .then().statusCode(201).extract().path("id");
        String updatedAt = given().body(Map.of("ids", List.of(ticketId), "includeOlderDone", true)).post("/api/tickets/search")
                .then().statusCode(200).extract().path("items[0].updatedAt");
        logTime(projectId, ticketId);

        given().delete("/api/tickets/{id}", ticketId)
                .then().statusCode(409)
                .body("message", equalTo("A ticket with logged time cannot be deleted."));

        var edit = new HashMap<String, Object>(Map.of(
                "title", "Revised title", "status", "TODO", "blocked", false,
                "projectId", destinationId
        ));
        given().body(edit).put("/api/tickets/{id}", ticketId)
                .then().statusCode(409)
                .body("message", equalTo("A ticket with logged time cannot change projects."));

        edit.put("projectId", null);
        given().body(edit).put("/api/tickets/{id}", ticketId)
                .then().statusCode(409)
                .body("message", equalTo("A ticket with logged time cannot change projects."));

        given().body(Map.of("ids", List.of(ticketId), "includeOlderDone", true)).post("/api/tickets/search")
                .then().statusCode(200)
                .body("items[0].title", equalTo("Original title"))
                .body("items[0].projectId", equalTo(projectId))
                .body("items[0].updatedAt", equalTo(updatedAt));

        edit.put("projectId", projectId);
        given().body(edit).put("/api/tickets/{id}", ticketId)
                .then().statusCode(200)
                .body("title", equalTo("Revised title"))
                .body("projectId", equalTo(projectId));
    }

    @Test
    void preventsDeletingAProjectWithAnUnticketedTimeEntry() {
        String projectId = createProject("Project without tickets");
        logTime(projectId, null);

        given().delete("/api/projects/{id}", projectId)
                .then().statusCode(409)
                .body("message", equalTo("A project with logged time cannot be deleted."));
    }

    private String createProject(String name) {
        return given().body(Map.of("name", name)).post("/api/projects")
                .then().statusCode(201).extract().path("id");
    }

    private void logTime(String projectId, String ticketId) {
        var entry = new HashMap<String, Object>(Map.of(
                "projectId", projectId,
                "activityTitle", "Investigated validation failure",
                "startTime", "2026-09-15T07:00:00Z",
                "endTime", "2026-09-15T08:30:00Z"
        ));
        if (ticketId != null) {
            entry.put("ticketId", ticketId);
        }
        given().body(entry).post("/api/time-entries").then().statusCode(201);
    }
}
