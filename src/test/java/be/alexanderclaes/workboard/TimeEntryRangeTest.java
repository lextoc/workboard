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
    private static final String PATH = "/api/time-entries";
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

        given().queryParam("start", "2026-09-15T02:00:00+02:00")
                .queryParam("end", "2026-09-16T02:00:00+02:00")
                .get(PATH).then().statusCode(200)
                .body("id", equalTo(List.of(overnight, linked, late)))
                .body("[0].ticketId", nullValue())
                .body("[0].externalTicketNumber", nullValue())
                .body("[0].startTime", equalTo("2026-09-14T23:00:00Z"))
                .body("[1].ticketId", equalTo(ticketId))
                .body("[1].externalTicketNumber", nullValue())
                .body("[1].projectId", equalTo(projectId))
                .body("[1].description", equalTo("Reviewed the change"))
                .body("[1].version", equalTo(0))
                .body("[2].endTime", equalTo("2026-09-16T02:00:00Z"));
    }

    @Test
    void rejectsMissingMalformedAndNonIncreasingRanges() {
        given().queryParam("start", START).get(PATH)
                .then().statusCode(400).body("message", equalTo("Start and end are required."));
        given().queryParam("start", "2026-09-15").queryParam("end", END).get(PATH)
                .then().statusCode(400)
                .body("message", equalTo("Start and end must be ISO 8601 timestamps with an offset."));
        list(given(), START, START).then().statusCode(400)
                .body("message", equalTo("End must be after start."));
        list(given(), END, START).then().statusCode(400)
                .body("message", equalTo("End must be after start."));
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
                    .then().statusCode(200).body("size()", equalTo(0));
            list(given(), START, END).then().statusCode(200)
                    .body("id", equalTo(List.of(entryId)));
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
        return given().body(body).post(PATH).then().statusCode(201).extract().path("id");
    }

    private Response list(RequestSpecification request, String start, String end) {
        return request.queryParam("start", start).queryParam("end", end).get(PATH);
    }
}
