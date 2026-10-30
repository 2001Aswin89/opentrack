-- A task's labels keep the order they were chosen in (the order of the list sent to
-- PUT /tasks/{id}/labels), as the browser store does.
alter table task_label add column ordinal integer not null default 0;
