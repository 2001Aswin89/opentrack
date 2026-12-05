-- The maintenance runner (LLD-backend 8) reads the oldest deleted tasks and the oldest history
-- first, across every workspace; these indexes let it do so without reading the whole table.
create index task_deleted_idx on task (deleted_at, id) where deleted_at is not null;
create index activity_created_idx on activity (created_at, id);
