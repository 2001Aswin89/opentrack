-- Invite links (TEST-PLAN S61; ADR 0022; LLD-backend 4.9). Single use and expiring; only the
-- SHA-256 of the link's token is kept, so a copy of the database cannot be used to join.

create table invitation (
  id           uuid not null,
  workspace_id uuid not null references workspace (id) on delete cascade,
  token_hash   text not null unique check (char_length(token_hash) = 64),
  role         text not null check (role in ('admin', 'member')),
  created_by   uuid references app_user (id) on delete set null,
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null,
  accepted_at  timestamptz,
  accepted_by  uuid references app_user (id) on delete set null,
  revoked_at   timestamptz,
  primary key (workspace_id, id)
);
-- Pending links of a workspace, newest first.
create index invitation_workspace_idx on invitation (workspace_id, created_at desc);
