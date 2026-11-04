-- Repeating tasks (TEST-PLAN S53): how often a task comes back. Null means it does not repeat;
-- completing a repeating task adds the next one, which takes the repeat over.
alter table task add column repeat text
  check (repeat in ('daily', 'weekly', 'monthly', 'yearly'));
