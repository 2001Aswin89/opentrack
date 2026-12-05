-- Initial schema (docs/LLD-backend.md 3.2). SQL is the source of truth.
--
-- Every tenant table has a composite primary key (workspace_id, id); other unique constraints
-- include workspace_id too, so tables can later be partitioned by workspace.
--
-- User ids (assignee_id, created_by, actor_id) are plain text with no foreign key yet: the user
-- table arrives with sign-in (M2 step 3), which also decides the id type. Members, invitations,
-- comments and the audit log arrive with their features.

create extension if not exists pg_trgm;
create extension if not exists citext;

-- ===== tenancy (no RLS) =====
create table workspace (
  id          uuid primary key,
  name        text not null check (char_length(name) between 1 and 100),
  slug        citext not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'),
  status      text not null default 'active' check (status in ('active', 'suspended')),
  timezone    text not null default 'UTC',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ===== tenant data (RLS policies are in migrations/rls, applied at M5) =====
create table project (
  id               uuid not null,
  workspace_id     uuid not null references workspace (id) on delete cascade,
  key              text not null check (key ~ '^[A-Z][A-Z0-9]{1,9}$'),
  name             text not null check (char_length(name) between 1 and 100),
  description      text not null default '' check (char_length(description) <= 5000),
  color            text not null default 'blue',
  next_task_number integer not null default 1,
  archived_at      timestamptz,
  version          integer not null default 1,
  created_by       text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  primary key (workspace_id, id),
  unique (workspace_id, key)
);

create table status (
  id           uuid not null,
  workspace_id uuid not null,
  project_id   uuid not null,
  name         text not null check (char_length(name) between 1 and 50),
  category     text not null check (category in ('todo', 'active', 'done')),
  position     text not null collate "C",
  version      integer not null default 1,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  primary key (workspace_id, id),
  unique (workspace_id, project_id, id),
  unique (workspace_id, project_id, name),
  foreign key (workspace_id, project_id) references project (workspace_id, id) on delete cascade
);
create index status_position_idx on status (workspace_id, project_id, position);

create table task (
  id            uuid not null,
  workspace_id  uuid not null,
  project_id    uuid not null,
  number        integer not null,
  title         text not null check (char_length(title) between 1 and 500),
  description   text not null default '' check (char_length(description) <= 50000),
  status_id     uuid not null,
  priority      smallint not null default 0 check (priority between 0 and 4),
  assignee_id   text,
  parent_id     uuid,
  due_date      date,
  position      text not null collate "C",
  text_version  integer not null default 1,
  created_by    text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  completed_at  timestamptz,
  deleted_at    timestamptz,
  search        tsvector generated always as (
                  to_tsvector('simple', coalesce(title, '') || ' ' || left(coalesce(description, ''), 10000))
                ) stored,
  primary key (workspace_id, id),
  unique (workspace_id, project_id, number),
  foreign key (workspace_id, project_id) references project (workspace_id, id) on delete cascade,
  -- No ON DELETE: a status with tasks cannot be deleted, soft-deleted tasks included (R24).
  foreign key (workspace_id, project_id, status_id) references status (workspace_id, project_id, id),
  foreign key (workspace_id, parent_id) references task (workspace_id, id) on delete cascade,
  check (parent_id is null or parent_id <> id)
);
-- Not partial: it also backs the task -> status foreign-key check, which must see soft-deleted rows.
create index task_board_idx on task (workspace_id, project_id, status_id, position, id);
create index task_updated_idx on task (workspace_id, project_id, updated_at desc, id)
  where deleted_at is null;
create index task_due_idx on task (workspace_id, due_date, id)
  where deleted_at is null and due_date is not null;
create index task_assignee_idx on task (workspace_id, assignee_id) where deleted_at is null;
create index task_parent_idx on task (workspace_id, parent_id) where parent_id is not null;
create index task_search_idx on task using gin (search);
create index task_title_trgm on task using gin (title gin_trgm_ops);

create table label (
  id           uuid not null,
  workspace_id uuid not null references workspace (id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 50),
  color        text not null default 'gray',
  version      integer not null default 1,
  created_at   timestamptz not null default now(),
  primary key (workspace_id, id)
);
create unique index label_name_uq on label (workspace_id, lower(name));

create table task_label (
  workspace_id uuid not null,
  task_id      uuid not null,
  label_id     uuid not null,
  primary key (workspace_id, task_id, label_id),
  foreign key (workspace_id, task_id) references task (workspace_id, id) on delete cascade,
  foreign key (workspace_id, label_id) references label (workspace_id, id) on delete cascade
);
create index task_label_label_idx on task_label (workspace_id, label_id);

create table activity (
  id           uuid not null,
  workspace_id uuid not null,
  task_id      uuid not null,
  actor_id     text,
  type         text not null,
  payload      jsonb not null default '{}',
  created_at   timestamptz not null default now(),
  primary key (workspace_id, id),
  foreign key (workspace_id, task_id) references task (workspace_id, id) on delete cascade
);
create index activity_task_idx on activity (workspace_id, task_id, created_at desc, id);
