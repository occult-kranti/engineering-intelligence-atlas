CREATE TABLE office_runs (
  workspace_id TEXT NOT NULL,
  run_id TEXT NOT NULL,
  floor_revision INTEGER NOT NULL,
  board_revision INTEGER NOT NULL,
  revision INTEGER NOT NULL,
  data TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (workspace_id, run_id)
);
