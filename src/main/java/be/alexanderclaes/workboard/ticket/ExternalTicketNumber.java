package be.alexanderclaes.workboard.ticket;

import java.util.Locale;

public record ExternalTicketNumber(String value) {
    public static final int MAX_LENGTH = 100;

    public ExternalTicketNumber {
        if (value == null) {
            throw new IllegalArgumentException("External ticket number is required.");
        }

        value = normalize(value);
        if (value.isBlank() || value.length() > MAX_LENGTH) {
            throw new IllegalArgumentException("External ticket number must contain 1 to " + MAX_LENGTH + " characters.");
        }
    }

    public static String normalize(String value) {
        return value.strip().toUpperCase(Locale.ROOT);
    }
}
