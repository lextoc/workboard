ALTER TABLE app_user ADD COLUMN board_order_initialized BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE ticket_board_order (
    owner_id UUID NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    order_index INTEGER NOT NULL,
    lane VARCHAR(16) NOT NULL,
    ticket_id UUID NOT NULL,
    PRIMARY KEY (owner_id, order_index)
);
