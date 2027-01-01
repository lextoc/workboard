package be.alexanderclaes.workboard;

import io.quarkus.test.junit.QuarkusTest;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.function.IntSupplier;
import java.util.stream.Stream;

import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.*;

@QuarkusTest
class TimerResourceTest extends AuthenticatedApiTest {
    private static final String API = "/api/timers";

    private String project() {
        return given().body(Map.of("name", "Timer " + UUID.randomUUID())).post("/api/projects")
                .then().statusCode(201).extract().path("id");
    }

    private String ticket(String project) {
        return given().body(Map.of("title", "Test", "status", "TODO", "projectId", project))
                .post("/api/tickets").then().statusCode(201).extract().path("id");
    }

    private String start(String project) {
        return given().body(Map.of("projectId", project, "activityTitle", "Testing"))
                .post(API).then().statusCode(201).extract().path("id");
    }

    private void entries(int count) {
        given().body(Map.of()).post("/api/time-entries/search").then().statusCode(200)
                .body("total", equalTo(count));
    }

    @Test
    void stopPersistsOneIntervalAndPreservesDetails() {
        given().get(API + "/current").then().statusCode(204);
        String project = project();
        String ticket = ticket(project);
        var started = given().body(Map.of("projectId", project, "ticketId", ticket,
                        "activityTitle", " Testing ", "description", "Details"))
                .post(API).then().statusCode(201).extract().jsonPath();
        String id = started.getString("id");
        Instant start = Instant.parse(started.getString("startedAt"));
        String serverTime = given().get(API + "/current").then().statusCode(200)
                .header("Cache-Control", containsString("no-store"))
                .body("id", equalTo(id), "startedAt", equalTo(started.getString("startedAt")))
                .extract().path("serverTime");
        assertFalse(Instant.parse(serverTime).isBefore(Instant.parse(started.getString("serverTime"))));
        entries(0);
        var entry = given().post(API + "/{id}/stop", id).then().statusCode(200)
                .body("projectId", equalTo(project), "ticketId", equalTo(ticket),
                        "activityTitle", equalTo("Testing"), "description", equalTo("Details"))
                .extract().jsonPath();
        assertEquals(start, Instant.parse(entry.getString("startTime")));
        assertTrue(Instant.parse(entry.getString("endTime")).isAfter(start));
        given().get(API + "/current").then().statusCode(204);
        given().post(API + "/{id}/stop", id).then().statusCode(404);
        entries(1);
    }

    @Test
    void validatesRequestAndTicketProject() {
        String project = project();
        given().body(Map.of("activityTitle", "Test")).post(API).then().statusCode(400);
        for (String title : List.of("   ", "a".repeat(201))) {
            given().body(Map.of("projectId", project, "activityTitle", title))
                    .post(API).then().statusCode(400);
        }
        given().body(Map.of("projectId", project, "activityTitle", "Test", "description", "x".repeat(10001)))
                .post(API).then().statusCode(400);
        given().body(Map.of("projectId", project, "ticketId", ticket(project()), "activityTitle", "Test"))
                .post(API).then().statusCode(400);
        given().get(API + "/current").then().statusCode(204);
    }

    @Test
    void detachDeletedTicketButPreventProjectChanges() {
        String project = project();
        String ticket = ticket(project);
        String id = given().body(Map.of("projectId", project, "ticketId", ticket, "activityTitle", "Test"))
                .post(API).then().statusCode(201).extract().path("id");
        given().body(Map.of("title", "Test", "status", "TODO", "blocked", false, "projectId", project()))
                .put("/api/tickets/{id}", ticket).then().statusCode(409);
        given().delete("/api/tickets/{id}", ticket).then().statusCode(204);
        given().delete("/api/projects/{id}", project).then().statusCode(409);
        given().post(API + "/{id}/stop", id).then().statusCode(200)
                .body("ticketId", nullValue(), "projectId", equalTo(project));
    }

    @Test
    void discardDoesNotLogTimeOrAffectReplacement() {
        String project = project();
        String old = start(project);
        given().delete(API + "/{id}", old).then().statusCode(204);
        String replacement = start(project);
        given().post(API + "/{id}/stop", old).then().statusCode(404);
        given().get(API + "/current").then().body("id", equalTo(replacement));
        entries(0);
    }

    @Test
    void accountsAreIsolatedAndDeletionClearsActiveTimer() {
        anonymous().get(API + "/current").then().statusCode(401);
        String project = project();
        String id = start(project);
        var credentials = Map.of("email", UUID.randomUUID() + "@example.com", "password", "another-long-password");
        anonymous().body(credentials).post("/api/auth/register").then().statusCode(201);
        String session = anonymous().body(credentials).post("/api/auth/login").then().statusCode(200)
                .extract().cookie("workboard-session");
        try {
            anonymous().cookie("workboard-session", session).get(API + "/current").then().statusCode(204);
            anonymous().cookie("workboard-session", session).post(API + "/{id}/stop", id).then().statusCode(404);
            anonymous().cookie("workboard-session", session).delete(API + "/{id}", id).then().statusCode(404);
            anonymous().cookie("workboard-session", session).body(Map.of("projectId", project, "activityTitle", "Test"))
                    .post(API).then().statusCode(404);
            String other = anonymous().cookie("workboard-session", session).body(Map.of("name", "Other"))
                    .post("/api/projects").then().statusCode(201).extract().path("id");
            anonymous().cookie("workboard-session", session).body(Map.of("projectId", other, "activityTitle", "Test"))
                    .post(API).then().statusCode(201);
        } finally {
            anonymous().cookie("workboard-session", session).delete("/api/auth/me").then().statusCode(204);
        }
        given().get(API + "/current").then().body("id", equalTo(id));
    }

    private List<Integer> race(IntSupplier first, IntSupplier second) throws Exception {
        var barrier = new CyclicBarrier(2);
        var pool = Executors.newFixedThreadPool(2);
        try {
            var a = pool.submit(() -> { barrier.await(10, TimeUnit.SECONDS); return first.getAsInt(); });
            var b = pool.submit(() -> { barrier.await(10, TimeUnit.SECONDS); return second.getAsInt(); });
            return Stream.of(a.get(30, TimeUnit.SECONDS), b.get(30, TimeUnit.SECONDS)).sorted().toList();
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    void competingStartsAndStopsHaveOneWinner() throws Exception {
        String a = project();
        String b = project();
        assertEquals(List.of(201, 409), race(
                () -> given().body(Map.of("projectId", a, "activityTitle", "A")).post(API).statusCode(),
                () -> given().body(Map.of("projectId", b, "activityTitle", "B")).post(API).statusCode()));
        String id = given().get(API + "/current").then().statusCode(200).extract().path("id");
        IntSupplier stop = () -> given().post(API + "/{id}/stop", id).statusCode();
        assertEquals(List.of(200, 404), race(stop, stop));
        entries(1);
    }

    @Test
    void stopAndDiscardCannotBothSucceed() throws Exception {
        String id = start(project());
        var statuses = race(() -> given().post(API + "/{id}/stop", id).statusCode(),
                () -> given().delete(API + "/{id}", id).statusCode());
        assertTrue(statuses.equals(List.of(200, 404)) || statuses.equals(List.of(204, 404)), statuses.toString());
        entries(statuses.contains(200) ? 1 : 0);
    }
}
