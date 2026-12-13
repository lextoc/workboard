package be.alexanderclaes.workboard;

import be.alexanderclaes.workboard.auth.AppUser;
import io.quarkus.narayana.jta.QuarkusTransaction;
import io.quarkus.test.junit.QuarkusTest;
import io.restassured.response.Response;
import io.restassured.specification.RequestSpecification;
import org.junit.jupiter.api.Test;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.nullValue;

@QuarkusTest
class TimeEntryRangeTest extends AuthenticatedApiTest {
    private static final String START = "2026-09-15T00:00:00Z";
    private static final String END = "2026-09-16T00:00:00Z";

    @Test
    void listsOverlappingEntriesInOrderAndExcludesTheBoundaryOnlyEntries() {
        String projectId = createProject();
        String ticketId = given().body(Map.of(
                "title", "Existing ticket", "status", "TODO", "projectId", projectId
        )).post("/api/tickets").then().statusCode(201).extract().path("id");

        String late = createEntry(projectId, Map.of(
                "startTime", "2026-09-15T22:00:00Z", "endTime", "2026-09-16T02:00:00Z"));
        createEntry(projectId, Map.of("startTime", END, "endTime", "2026-09-16T03:00:00Z"));
        String overnight = createEntry(projectId, Map.of(
                "startTime", "2026-09-14T23:00:00Z", "endTime", "2026-09-15T01:00:00Z"));
        createEntry(projectId, Map.of("startTime", "2026-09-14T21:00:00Z", "endTime", START));
        String linked = createEntry(projectId, Map.of(
                "ticketId", ticketId, "description", "Reviewed the change",
                "startTime", "2026-09-15T09:00:00Z", "endTime", "2026-09-15T10:00:00Z"));

        given()
                .body(Map.of("start", "2026-09-15T02:00:00+02:00", "end", "2026-09-16T02:00:00+02:00")).post("/api/time-entries/search").then().statusCode(200)
                .body("items.id", equalTo(List.of(overnight, linked, late)))
                .body("items[0].ticketId", nullValue())
                .body("items[0].externalTicketNumber", nullValue())
                .body("items[0].startTime", equalTo("2026-09-14T23:00:00Z"))
                .body("items[1].ticketId", equalTo(ticketId))
                .body("items[1].externalTicketNumber", nullValue())
                .body("items[1].projectId", equalTo(projectId))
                .body("items[1].description", equalTo("Reviewed the change"))
                .body("items[1].version", equalTo(0))
                .body("items[2].endTime", equalTo("2026-09-16T02:00:00Z"));
    }

    @Test
    void rejectsMissingMalformedAndNonIncreasingRanges() {
        given().body(Map.of("start", START)).post("/api/time-entries/search")
                .then().statusCode(400).body("message", equalTo("Provide both dates, with end after start."));
        given().body(Map.of("start", "2026-09-15", "end", END)).post("/api/time-entries/search")
                .then().statusCode(400);
        list(given(), START, START).then().statusCode(400)
                .body("message", equalTo("Provide both dates, with end after start."));
        list(given(), END, START).then().statusCode(400)
                .body("message", equalTo("Provide both dates, with end after start."));
    }

    @Test
    void onlyListsEntriesForTheSignedInAccount() {
        String entryId = createEntry(createProject(), Map.of("startTime", START, "endTime", END));
        var credentials = Map.of(
                "email", UUID.randomUUID() + "@example.com",
                "password", "a-long-test-password"
        );
        UUID otherId = UUID.fromString(anonymous().body(credentials).post("/api/auth/register")
                .then().statusCode(201).extract().path("id"));

        try {
            String session = anonymous().body(credentials).post("/api/auth/login")
                    .then().statusCode(200).extract().cookie("workboard-session");
            list(anonymous().cookie("workboard-session", session), START, END)
                    .then().statusCode(200).body("items.size()", equalTo(0));
            list(given(), START, END).then().statusCode(200)
                    .body("items.id", equalTo(List.of(entryId)));
            list(anonymous(), START, END).then().statusCode(401);
        } finally {
            QuarkusTransaction.requiringNew().run(() -> {
                authEntityManager.createQuery("DELETE FROM UserSession s WHERE s.user.id = :id")
                        .setParameter("id", otherId).executeUpdate();
                authEntityManager.remove(authEntityManager.find(AppUser.class, otherId));
            });
        }
    }

    private String createProject() {
        return given().body(Map.of("name", "Workboard")).post("/api/projects")
                .then().statusCode(201).extract().path("id");
    }

    private String createEntry(String projectId, Map<String, String> fields) {
        var body = new HashMap<>(fields);
        body.put("projectId", projectId);
        body.put("activityTitle", "Worked on Workboard");
        return given().body(body).post("/api/time-entries").then().statusCode(201).extract().path("id");
    }

    private Response list(RequestSpecification request, String start, String end) {
        return request.body(Map.of("start", start, "end", end)).post("/api/time-entries/search");
    }
}
