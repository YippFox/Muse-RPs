CREATE TABLE bridge_jobs (
  id TEXT PRIMARY KEY,
  chat_id TEXT NOT NULL,
  reply_message_id TEXT NOT NULL,
  user_message_id TEXT,
  kind TEXT NOT NULL DEFAULT 'scene',
  action TEXT NOT NULL DEFAULT 'send',
  status TEXT NOT NULL DEFAULT 'pending',
  base_text TEXT NOT NULL DEFAULT '',
  claim_token TEXT,
  claimed_at INTEGER,
  claim_expires_at INTEGER,
  attempt INTEGER NOT NULL DEFAULT 1,
  error TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  completed_at INTEGER
);
--> statement-breakpoint
CREATE INDEX bridge_jobs_chat_status ON bridge_jobs(chat_id, status);
--> statement-breakpoint
CREATE TABLE bridge_chunks (
  job_id TEXT NOT NULL,
  seq INTEGER NOT NULL,
  text TEXT NOT NULL,
  PRIMARY KEY (job_id, seq)
);
--> statement-breakpoint
INSERT INTO settings (key, value) VALUES ('preset', 'bridge')
  ON CONFLICT(key) DO UPDATE SET value = 'bridge';
