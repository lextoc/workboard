package be.alexanderclaes.workboard;

import io.quarkus.test.junit.QuarkusTest;
import org.junit.jupiter.api.Test;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.notNullValue;

@QuarkusTest
class NumberedTimeEntryTest extends AuthenticatedApiTest {
    @Test
    void createsAndReusesANumberedTicketWithoutChangingIt() {
        String projectId = createProject("Workboard");
        var firstRequest = entry(projectId, " ABC-123 ", "Investigated validation failure");
        firstRequest.put("newTicketTitle", "Fix validation failure");

        var first = given().body(firstRequest).post("/api/time-entries")
                .then().statusCode(201)
                .body("activityTitle", equalTo("Investigated validation failure"))
                .body("id", notNullValue())
                .body("ticketId", notNullValue())
                .body("externalTicketNumber", equalTo("ABC-123"))
                .extract();
        String entryId = first.path("id");
        String ticketId = first.path("ticketId");

        given().get("/api/tickets/{id}", ticketId).then().statusCode(200)
                .body("title", equalTo("Fix validation failure"))
                .body("externalTicketNumber", equalTo("ABC-123"))
                .body("status", equalTo("TODO"));

        given().body(Map.of(
                "title", "Fix validation failure", "status", "DOING", "blocked", false,
                "projectId", projectId
        )).put("/api/tickets/{id}", ticketId).then().statusCode(200);
        String updatedAt = given().get("/api/tickets/{id}", ticketId)
                .then().statusCode(200).extract().path("updatedAt");

        var secondRequest = entry(projectId, "abc-123", "Verified the fix");
        secondRequest.put("newTicketTitle", "A different proposed title");
        given().body(secondRequest).post("/api/time-entries")
                .then().statusCode(201)
                .body("id", notNullValue())
                .body("id", not(equalTo(entryId)))
                .body("ticketId", equalTo(ticketId))
                .body("externalTicketNumber", equalTo("ABC-123"))
                .body("activityTitle", equalTo("Verified the fix"));

        given().queryParam("start", "2026-09-15T00:00:00Z").queryParam("end", "2026-09-16T00:00:00Z")
                .get("/api/time-entries").then().statusCode(200)
                .body("externalTicketNumber", equalTo(List.of("ABC-123", "ABC-123")));
        given().get("/api/tickets/{id}/time-entries", ticketId).then().statusCode(200)
                .body("entries.externalTicketNumber", equalTo(List.of("ABC-123", "ABC-123")));

        given().get("/api/tickets/{id}", ticketId).then().statusCode(200)
                .body("title", equalTo("Fix validation failure"))
                .body("status", equalTo("DOING"))
                .body("updatedAt", equalTo(updatedAt));
    }

    @Test
    void reusesNumbersOnlyWithinAProjectAndDefaultsTheTicketTitle() {
        String firstProject = createProject("First project");
        String secondProject = createProject("Second project");
        String firstTicket = given().body(entry(firstProject, "ABC-123", "First activity"))
                .post("/api/time-entries").then().statusCode(201)
                .body("ticketId", notNullValue()).extract().path("ticketId");
        String secondTicket = given().body(entry(secondProject, "ABC-123", "Second activity"))
                .post("/api/time-entries").then().statusCode(201)
                .body("ticketId", notNullValue()).body("ticketId", not(equalTo(firstTicket)))
                .extract().path("ticketId");

        given().get("/api/tickets/{id}", secondTicket).then().statusCode(200)
                .body("projectId", equalTo(secondProject))
                .body("title", equalTo("Second activity"))
                .body("externalTicketNumber", equalTo("ABC-123"));
    }

    @Test
    void rejectsBothTicketIdentifiersInOneRequest() {
        String projectId = createProject("Workboard");
        String ticketId = given().body(Map.of(
                "title", "Existing ticket", "status", "TODO", "projectId", projectId
        )).post("/api/tickets").then().statusCode(201).extract().path("id");

        var request = entry(projectId, "ABC-123", "Investigated validation failure");
        request.put("ticketId", ticketId);

        given().body(request).post("/api/time-entries").then().statusCode(400)
                .body("message", equalTo("Send either a ticket ID or an external ticket number."));
        given().get("/api/tickets").then().statusCode(200)
                .body("id", equalTo(List.of(ticketId)));
    }

    private String createProject(String name) {
        return given().body(Map.of("name", name)).post("/api/projects")
                .then().statusCode(201).extract().path("id");
    }

    private Map<String, Object> entry(String projectId, String number, String activityTitle) {
        return new HashMap<>(Map.of(
                "projectId", projectId,
                "externalTicketNumber", number,
                "activityTitle", activityTitle,
                "startTime", "2026-09-15T07:00:00Z",
                "endTime", "2026-09-15T08:30:00Z"
        ));
    }
}
