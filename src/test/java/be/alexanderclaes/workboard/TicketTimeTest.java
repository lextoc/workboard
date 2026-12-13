package be.alexanderclaes.workboard;

import be.alexanderclaes.workboard.auth.AppUser;
import io.quarkus.narayana.jta.QuarkusTransaction;
import io.quarkus.test.junit.QuarkusTest;
import jakarta.inject.Inject;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.hamcrest.Matchers.equalTo;

@QuarkusTest
class TicketTimeTest extends AuthenticatedApiTest {

    @Inject
    MutableClock clock;

    @Test
    void showsOnlyLinkedEntriesAndRecalculatesTotalsAfterDeletion() {
        String project = createProject();
        String ticket = createTicket(project, "TODO");
        String emptyTicket = createTicket(project, "TODO");

        var later = logTime(project, ticket, "2026-10-25T01:00:00Z", "2026-10-25T01:45:00Z");
        var acrossClockChange = logTime(project, ticket, "2026-10-25T02:30:00+02:00", "2026-10-25T02:30:00+01:00");
        logTime(project, null, "2026-10-25T03:00:00Z", "2026-10-25T04:00:00Z");

        given().body(Map.of("ticketIds", List.of(ticket), "newestFirst", true, "includeDuration", true)).post("/api/time-entries/search").then().statusCode(200)
                .body("items[0].ticketId", equalTo(ticket))
                .body("durationMilliseconds", equalTo(6_300_000))
                .body("items.id", equalTo(List.of(later.id(), acrossClockChange.id())))
                .body("items[0].version", equalTo(later.version()));
        given().body(Map.of("ticketIds", List.of(emptyTicket), "newestFirst", true, "includeDuration", true)).post("/api/time-entries/search").then().statusCode(200)
                .body("durationMilliseconds", equalTo(0)).body("items.size()", equalTo(0));
        given().body(Map.of("includeTimeTotals", true)).post("/api/tickets/search").then().statusCode(200)
                .body("timeTotals.ticketId", equalTo(List.of(ticket)))
                .body("timeTotals.durationMilliseconds", equalTo(List.of(6_300_000)));

        given().queryParam("version", later.version()).delete("/api/time-entries/{id}", later.id())
                .then().statusCode(204);
        given().body(Map.of("ticketIds", List.of(ticket), "newestFirst", true, "includeDuration", true)).post("/api/time-entries/search").then().statusCode(200)
                .body("durationMilliseconds", equalTo(3_600_000))
                .body("items.id", equalTo(List.of(acrossClockChange.id())));
        given().body(Map.of("includeTimeTotals", true)).post("/api/tickets/search").then().statusCode(200)
                .body("timeTotals.durationMilliseconds", equalTo(List.of(3_600_000)));
    }

    @Test
    void searchesMultipleTicketIdsAndTotalsAllMatchesAcrossPages() {
        String project = createProject();
        String first = createTicket(project, "TODO");
        String second = createTicket(project, "DOING");
        logTime(project, first, "2026-09-15T07:00:00Z", "2026-09-15T08:00:00Z");
        var newest = logTime(project, second, "2026-09-15T08:00:00Z", "2026-09-15T10:00:00Z");
        logTime(project, null, "2026-09-15T10:00:00Z", "2026-09-15T12:00:00Z");

        given().body(Map.of("ticketIds", List.of(first, second), "pageSize", 1,
                        "newestFirst", true, "includeDuration", true))
                .post("/api/time-entries/search").then().statusCode(200)
                .body("items.id", equalTo(List.of(newest.id())))
                .body("total", equalTo(2))
                .body("durationMilliseconds", equalTo(10_800_000));

        given().body(Map.of("ticketIds", List.of())).post("/api/time-entries/search")
                .then().statusCode(200).body("total", equalTo(0));
    }

    @Test
    void excludesOlderDoneTicketsFromBoardTotalsButKeepsTheirHistory() {
        String project = createProject();
        var now = clock.instant();

        try {
            clock.set(now);
            String finished = createTicket(project, "DONE");
            logTime(project, finished, "2026-09-15T07:00:00Z", "2026-09-15T08:30:00Z");
            given().body(Map.of("includeTimeTotals", true)).post("/api/tickets/search").then().statusCode(200)
                    .body("timeTotals.ticketId", equalTo(List.of(finished)));

            clock.set(now.plus(Duration.ofHours(25)));
            given().body(Map.of("includeTimeTotals", true)).post("/api/tickets/search").then().statusCode(200).body("timeTotals.size()", equalTo(0));
            given().body(Map.of("ticketIds", List.of(finished), "newestFirst", true, "includeDuration", true)).post("/api/time-entries/search").then().statusCode(200)
                    .body("durationMilliseconds", equalTo(5_400_000))
                    .body("items.size()", equalTo(1));
        } finally {
            clock.set(null);
        }
    }

    @Test
    void doesNotExposeTicketTimeFromAnotherAccount() {
        String project = createProject();
        String ticket = createTicket(project, "TODO");
        logTime(project, ticket, "2026-09-15T07:00:00Z", "2026-09-15T08:30:00Z");
        var credentials = Map.of(
                "email", UUID.randomUUID() + "@example.com", "password", "a-long-test-password");
        UUID otherId = UUID.fromString(anonymous().body(credentials).post("/api/auth/register")
                .then().statusCode(201).extract().path("id"));

        try {
            String session = anonymous().body(credentials).post("/api/auth/login")
                    .then().statusCode(200).extract().cookie("workboard-session");
            anonymous().cookie("workboard-session", session).body(Map.of("includeTimeTotals", true)).post("/api/tickets/search")
                    .then().statusCode(200).body("timeTotals.size()", equalTo(0));
            anonymous().cookie("workboard-session", session).body(Map.of("ticketIds", List.of(ticket), "newestFirst", true, "includeDuration", true)).post("/api/time-entries/search")
                    .then().statusCode(200).body("total", equalTo(0));
            given().body(Map.of("ticketIds", List.of(UUID.randomUUID()), "newestFirst", true, "includeDuration", true)).post("/api/time-entries/search").then().statusCode(200).body("total", equalTo(0));
            anonymous().body(Map.of("includeTimeTotals", true)).post("/api/tickets/search").then().statusCode(401);
            anonymous().body(Map.of("ticketIds", List.of(ticket), "newestFirst", true, "includeDuration", true)).post("/api/time-entries/search").then().statusCode(401);
        } finally {
            QuarkusTransaction.requiringNew().run(() -> {
                authEntityManager.createQuery("DELETE FROM UserSession s WHERE s.user.id = :id")
                        .setParameter("id", otherId).executeUpdate();
                authEntityManager.remove(authEntityManager.find(AppUser.class, otherId));
            });
        }
    }

    private String createProject() {
        return given().body(Map.of("name", "Project")).post("/api/projects")
                .then().statusCode(201).extract().path("id");
    }

    private String createTicket(String project, String status) {
        return given().body(Map.of("title", "Ticket", "status", status, "projectId", project))
                .post("/api/tickets").then().statusCode(201).extract().path("id");
    }

    private Entry logTime(String project, String ticket, String start, String end) {
        var body = new HashMap<>(Map.of(
                "projectId", project, "activityTitle", "Worked on Workboard",
                "startTime", start, "endTime", end
        ));
        if (ticket != null) {
            body.put("ticketId", ticket);
        }
        var created = given().body(body).post("/api/time-entries")
                .then().statusCode(201).extract();
        return new Entry(created.path("id"), created.path("version"));
    }

    private record Entry(String id, int version) {
    }
}
