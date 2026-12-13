package be.alexanderclaes.workboard;

import be.alexanderclaes.workboard.auth.AppUser;
import io.quarkus.narayana.jta.QuarkusTransaction;
import io.quarkus.test.junit.QuarkusTest;
import jakarta.inject.Inject;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;

@QuarkusTest
class TicketLookupTest extends AuthenticatedApiTest {

    @Inject
    MutableClock clock;

    @Test
    void findsOlderDoneTicketsByNumberAndSearchesTitlesLiterallyWithinTheProject() {
        String projectId = createProject("Timesheets");
        String otherProject = createProject("Other project");
        Instant now = clock.instant();

        try {
            clock.set(now);
            String finished = given().body(Map.of(
                    "projectId", projectId, "externalTicketNumber", "ABC-123",
                    "activityTitle", "Prepared 100% allocation",
                    "startTime", "2026-09-15T07:00:00Z", "endTime", "2026-09-15T08:30:00Z"
            )).post("/api/time-entries").then().statusCode(201).extract().path("ticketId");
            given().body(Map.of("title", "Prepared 100% allocation", "status", "DONE",
                    "blocked", false, "projectId", projectId))
                    .put("/api/tickets/{id}", finished).then().statusCode(200);

            clock.set(now.plus(Duration.ofHours(25)));
            String newer = createTicket(projectId, "Followed up on ABC-123 for 100 hours allocation");
            createTicket(otherProject, "Prepared 100% allocation for ABC-123");

            given().body(Map.of()).post("/api/tickets/search").then().statusCode(200)
                    .body("items.id", not(hasItem(finished)));
            given()
                    .body(Map.of("projectId", projectId, "q", " abc-123 ", "includeOlderDone", true, "newestFirst", true, "pageSize", 50)).post("/api/tickets/search").then().statusCode(200)
                    .body("items.id", equalTo(List.of(finished, newer)))
                    .body("items[0].externalTicketNumber", equalTo("ABC-123"))
                    .body("items[0].status", equalTo("DONE"));
            given()
                    .body(Map.of("projectId", projectId, "q", "100% ALLOCATION", "includeOlderDone", true, "newestFirst", true, "pageSize", 50)).post("/api/tickets/search").then().statusCode(200)
                    .body("items.id", equalTo(List.of(finished)))
                    .body("items[0].title", equalTo("Prepared 100% allocation"));
            given().body(Map.of("projectId", projectId, "includeOlderDone", true, "newestFirst", true, "pageSize", 50)).post("/api/tickets/search").then().statusCode(200)
                    .body("items.id", equalTo(List.of(newer, finished)));
        } finally {
            clock.set(null);
        }
    }

    @Test
    void filtersAndPaginatesProjectTicketsWithoutTheBoardCutoffWhenRequested() {
        String projectId = createProject("Project ticket directory");
        String otherProject = createProject("Outside the directory");
        Instant now = clock.instant();

        try {
            clock.set(now);
            String older = given().body(Map.of("title", "Reviewed 100% allocation", "status", "DONE", "projectId", projectId))
                    .post("/api/tickets").then().statusCode(201).extract().path("id");
            clock.set(now.plus(Duration.ofHours(25)));
            String newer = given().body(Map.of("title", "Approved 100% allocation", "status", "DONE", "projectId", projectId))
                    .post("/api/tickets").then().statusCode(201).extract().path("id");
            createTicket(projectId, "Drafted 100% allocation");
            given().body(Map.of("title", "Outside 100% allocation", "status", "DONE", "projectId", otherProject))
                    .post("/api/tickets").then().statusCode(201);

            given().body(Map.of("projectId", projectId, "status", "DONE")).post("/api/tickets/search")
                    .then().statusCode(200).body("items.id", equalTo(List.of(newer)));

            for (int page = 1; page <= 2; page++) {
                given()
                        .body(Map.of("projectId", projectId, "status", "DONE", "q", " 100% ALLOCATION ", "includeOlderDone", true, "page", page, "pageSize", 1)).post("/api/tickets/search").then().statusCode(200)
                        .body("total", equalTo(2)).body("page", equalTo(page)).body("pageSize", equalTo(1))
                        .body("items.id", equalTo(List.of(page == 1 ? newer : older)));
            }
            given().body(Map.of("page", 0)).post("/api/tickets/search").then().statusCode(400);
            given().body(Map.of("pageSize", 101)).post("/api/tickets/search").then().statusCode(400);
            given().body(Map.of("status", "UNKNOWN")).post("/api/tickets/search").then().statusCode(400);
        } finally {
            clock.set(null);
        }
    }

    @Test
    void rejectsInvalidProjectAndReturnsNotFoundForAnUnknownProject() {
        given().body(Map.of("projectId", "not-a-uuid", "includeOlderDone", true, "newestFirst", true, "pageSize", 50)).post("/api/tickets/search").then().statusCode(400);
        given().body(Map.of("projectId", UUID.randomUUID()))
                .post("/api/tickets/search").then().statusCode(404);
    }

    @Test
    void hidesProjectsFromOtherAccountsAndRequiresSignIn() {
        String projectId = createProject("Private project");
        createTicket(projectId, "Private ticket");
        var credentials = Map.of(
                "email", UUID.randomUUID() + "@example.com", "password", "a-long-test-password");
        UUID otherId = UUID.fromString(anonymous().body(credentials).post("/api/auth/register")
                .then().statusCode(201).extract().path("id"));

        try {
            String session = anonymous().body(credentials).post("/api/auth/login")
                    .then().statusCode(200).extract().cookie("workboard-session");
            anonymous().cookie("workboard-session", session)
                    .body(Map.of("projectId", projectId, "includeOlderDone", true, "newestFirst", true, "pageSize", 50)).post("/api/tickets/search").then().statusCode(404);
            anonymous().cookie("workboard-session", session).body(Map.of("projectId", projectId, "includeOlderDone", true)).post("/api/tickets/search").then().statusCode(404);
            anonymous().body(Map.of("projectId", projectId, "includeOlderDone", true, "newestFirst", true, "pageSize", 50)).post("/api/tickets/search").then().statusCode(401);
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

    private String createTicket(String projectId, String title) {
        return given().body(Map.of("title", title, "status", "TODO", "projectId", projectId))
                .post("/api/tickets").then().statusCode(201).extract().path("id");
    }
}
