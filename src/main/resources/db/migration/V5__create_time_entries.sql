ALTER TABLE ticket
    ADD COLUMN external_ticket_number VARCHAR(100),
    ADD CONSTRAINT ticket_external_number_requires_project
        CHECK (external_ticket_number IS NULL OR project_id IS NOT NULL),
    ADD CONSTRAINT ticket_owner_project_external_number_unique
        UNIQUE (owner_id, project_id, external_ticket_number),
    ADD CONSTRAINT ticket_id_owner_project_unique
        UNIQUE (id, owner_id, project_id);

ALTER TABLE project
    ADD CONSTRAINT project_id_owner_unique
        UNIQUE (id, owner_id);

CREATE TABLE time_entry (
    id UUID PRIMARY KEY,
    owner_id UUID NOT NULL REFERENCES app_user (id),
    project_id UUID NOT NULL,
    ticket_id UUID,
    activity_title VARCHAR(200) NOT NULL,
    description VARCHAR(10000),
    start_time TIMESTAMP WITH TIME ZONE NOT NULL,
    end_time TIMESTAMP WITH TIME ZONE NOT NULL,
    version BIGINT NOT NULL,

    CONSTRAINT time_entry_valid_range
        CHECK (end_time > start_time),
    CONSTRAINT time_entry_project_owner_fkey
        FOREIGN KEY (project_id, owner_id)
        REFERENCES project (id, owner_id),
    CONSTRAINT time_entry_ticket_owner_project_fkey
        FOREIGN KEY (ticket_id, owner_id, project_id)
        REFERENCES ticket (id, owner_id, project_id)
);

CREATE INDEX time_entry_owner_start_idx
    ON time_entry (owner_id, start_time);

CREATE INDEX time_entry_ticket_idx
    ON time_entry (ticket_id);
