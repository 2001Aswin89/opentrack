-- Comments on tasks (LLD-backend 4.10). The author is a plain text id until sign-in brings a
-- user table, like task.assignee_id. A deleted comment keeps its row (the timeline shows it was
-- deleted); comments go with their task when the task is purged.
create table comment (
  id           uuid not null,
  workspace_id uuid not null,
  task_id      uuid not null,
  author_id    text,
  body         text not null check (char_length(body) between 1 and 10000),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  deleted_at   timestamptz,
  primary key (workspace_id, id),
  foreign key (workspace_id, task_id) references task (workspace_id, id) on delete cascade
);
create index comment_task_idx on comment (workspace_id, task_id, created_at, id);
