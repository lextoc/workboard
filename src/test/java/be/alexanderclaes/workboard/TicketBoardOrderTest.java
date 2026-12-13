package be.alexanderclaes.workboard;

import be.alexanderclaes.workboard.auth.AppUser;
import io.quarkus.narayana.jta.QuarkusTransaction;
import io.quarkus.test.junit.QuarkusTest;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.nullValue;

@QuarkusTest
class TicketBoardOrderTest extends AuthenticatedApiTest {
    @Test
    void persistsSameLaneOrderWithoutTouchingCompletionAndMovesAcrossLanesAtomically() {
        String existing = create("Existing", "DONE");
        String id = create("Move me", "DONE");
        var persisted = given().body(Map.of("ids", List.of(id), "includeOlderDone", true))
                .post("/api/tickets/search").then().statusCode(200).extract();
        String updated = persisted.path("items[0].updatedAt");
        String completed = persisted.path("items[0].completedAt");
        String target = create("Target", "TODO");

        given().body(Map.of("status", "DONE", "beforeId", existing))
                .put("/api/tickets/{id}/board-position", id).then().statusCode(200)
                .body("ticket.updatedAt", equalTo(updated))
                .body("ticket.completedAt", equalTo(completed))
                .body("boardOrder.DONE", equalTo(List.of(id, existing)));
        given().body(Map.of("includeBoardOrder", true)).post("/api/tickets/search").then().statusCode(200)
                .body("boardOrder.DONE", equalTo(List.of(id, existing)));

        given().body(Map.of("status", "TODO", "beforeId", existing))
                .put("/api/tickets/{id}/board-position", id).then().statusCode(409);
        given().body(Map.of("status", "TODO", "beforeId", target))
                .put("/api/tickets/{id}/board-position", id).then().statusCode(200)
                .body("ticket.status", equalTo("TODO"))
                .body("ticket.completedAt", nullValue())
                .body("boardOrder.TODO", equalTo(List.of(id, target)))
                .body("boardOrder.DONE", equalTo(List.of(existing)));
    }

    @Test
    void importsOnlyOwnedTicketsOnceAndDoesNotExposeOrderToAnotherAccount() {
        String first = create("First", "TODO");
        String second = create("Second", "TODO");
        var credentials = Map.of("email", UUID.randomUUID() + "@example.com", "password", "a-long-test-password");
        UUID other = UUID.fromString(anonymous().body(credentials).post("/api/auth/register")
                .then().statusCode(201).extract().path("id"));
        try {
            String session = anonymous().body(credentials).post("/api/auth/login")
                    .then().statusCode(200).extract().cookie("workboard-session");
            given().body(Map.of("lanes", Map.of("TODO", List.of(second, UUID.randomUUID().toString(), first))))
                    .put("/api/tickets/board-order").then().statusCode(200)
                    .body("TODO", equalTo(List.of(second, first)));
            given().body(Map.of("lanes", Map.of("TODO", List.of(first, second))))
                    .put("/api/tickets/board-order").then().statusCode(200)
                    .body("TODO", equalTo(List.of(second, first)));
            anonymous().cookie("workboard-session", session).body(Map.of("includeBoardOrder", true))
                    .post("/api/tickets/search").then().statusCode(200).body("boardOrder.size()", equalTo(0));
            anonymous().cookie("workboard-session", session).body(Map.of("status", "TODO"))
                    .put("/api/tickets/{id}/board-position", first).then().statusCode(404);
        } finally {
            QuarkusTransaction.requiringNew().run(() -> {
                authEntityManager.createQuery("DELETE FROM UserSession s WHERE s.user.id = :id")
                        .setParameter("id", other).executeUpdate();
                authEntityManager.remove(authEntityManager.find(AppUser.class, other));
            });
        }
    }

    private String create(String title, String status) {
        return given().body(Map.of("title", title, "status", status))
                .post("/api/tickets").then().statusCode(201).extract().path("id");
    }
}
