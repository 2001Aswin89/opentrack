-- Sign-in (TEST-PLAN S58; ADR 0009, the in-house design; LLD-backend 4.2, 5.1).
--
-- Users are instance-wide; a membership puts one in a workspace with a role. Until members exist
-- (M2.5) the only user is the owner made by first-run setup. User ids are uuid, like every other
-- id; the existing text columns that hold user ids (assignee_id, created_by, actor_id, author_id)
-- keep their type and get no foreign key, so history survives a user leaving.

-- ===== identity (no RLS: not tenant data) =====
create table app_user (
  id             uuid primary key,
  email          citext not null unique check (char_length(email) between 3 and 254),
  name           text not null check (char_length(name) between 1 and 100),
  -- "scrypt$N$r$p$salt$hash" (src/server/auth/password.ts): the cost travels with the hash.
  password_hash  text not null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table membership (
  workspace_id  uuid not null references workspace (id) on delete cascade,
  user_id       uuid not null references app_user (id) on delete cascade,
  role          text not null check (role in ('owner', 'admin', 'member', 'guest')),
  created_at    timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
create index membership_user_idx on membership (user_id);

-- A signed-in browser. Only the SHA-256 of the cookie's token is kept, so a copy of the database
-- cannot be used to sign in.
create table session (
  token_hash    text primary key check (char_length(token_hash) = 64),
  user_id       uuid not null references app_user (id) on delete cascade,
  created_at    timestamptz not null default now(),
  last_used_at  timestamptz not null default now(),
  expires_at    timestamptz not null
);
create index session_user_idx on session (user_id);
-- Maintenance removes ended sessions through this index.
create index session_expires_idx on session (expires_at);

-- Instance-wide values: today only the first-run setup token's hash ('setup_token_hash').
create table instance_setting (
  key         text primary key check (char_length(key) between 1 and 100),
  value       text not null,
  updated_at  timestamptz not null default now()
);
