CREATE TABLE bridge_jobs (
  user_id TEXT NOT NULL,
  request_id TEXT NOT NULL,
  workspace_id TEXT NOT NULL,
  credential_id TEXT NOT NULL,
  task_hash TEXT NOT NULL,
  title TEXT NOT NULL,
  job_id TEXT NOT NULL,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL,
  checked_at TEXT,
  PRIMARY KEY (user_id, request_id)
);
--> statement-breakpoint
CREATE INDEX bridge_history ON bridge_jobs (user_id, workspace_id, credential_id, created_at DESC);
