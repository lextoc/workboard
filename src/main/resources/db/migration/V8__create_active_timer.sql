CREATE TABLE active_timer (
    id UUID PRIMARY KEY,
    owner_id UUID NOT NULL REFERENCES app_user (id),
    project_id UUID NOT NULL,
    ticket_id UUID,
    activity_title VARCHAR(200) NOT NULL,
    description VARCHAR(10000),
    started_at TIMESTAMP WITH TIME ZONE NOT NULL,

    CONSTRAINT active_timer_owner_unique
        UNIQUE (owner_id),

    CONSTRAINT active_timer_project_owner_fkey
        FOREIGN KEY (project_id, owner_id)
        REFERENCES project (id, owner_id),

    CONSTRAINT active_timer_ticket_owner_project_fkey
        FOREIGN KEY (ticket_id, owner_id, project_id)
        REFERENCES ticket (id, owner_id, project_id)
);

CREATE INDEX active_timer_ticket_idx
    ON active_timer (ticket_id);

CREATE INDEX active_timer_project_idx
    ON active_timer (project_id);
