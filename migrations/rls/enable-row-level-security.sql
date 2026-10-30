-- Row-level security policies (docs/LLD-backend.md 3.3). Authored in M2, NOT applied: the runner
-- reads only migrations/*.sql, not this folder. At M5 this file is copied into a numbered
-- migration, together with the tenant-isolation test matrix and the non-superuser role check.
--
-- The application already sets app.workspace_id on every transaction (src/server/data/tx.ts).
-- nullif(..., '') makes an unset variable yield NULL, so a policy then matches nothing.

create function pg_temp.enable_tenant_isolation(table_name regclass) returns void
language plpgsql as $$
begin
  execute format('alter table %s enable row level security', table_name);
  execute format('alter table %s force row level security', table_name);
  execute format(
    'create policy tenant_isolation on %s
       using (workspace_id = nullif(current_setting(''app.workspace_id'', true), '''')::uuid)
       with check (workspace_id = nullif(current_setting(''app.workspace_id'', true), '''')::uuid)',
    table_name
  );
end $$;

select pg_temp.enable_tenant_isolation(table_name)
from unnest(array[
  'project', 'status', 'task', 'label', 'task_label', 'activity'
]::regclass[]) as table_name;
