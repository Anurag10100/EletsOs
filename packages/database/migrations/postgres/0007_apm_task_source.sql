-- Track auto-generated tasks from activated event plans.
ALTER TABLE tasks
  ADD COLUMN IF NOT EXISTS generated_by_system boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS tasks_generated_by_system_idx ON tasks(event_id, generated_by_system);
