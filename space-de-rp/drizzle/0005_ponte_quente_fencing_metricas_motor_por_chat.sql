ALTER TABLE chats ADD COLUMN engine TEXT;
--> statement-breakpoint
ALTER TABLE chats ADD COLUMN summary TEXT;
--> statement-breakpoint
ALTER TABLE chats ADD COLUMN summary_up_to TEXT;
--> statement-breakpoint
ALTER TABLE messages ADD COLUMN client_msg_id TEXT;
--> statement-breakpoint
CREATE UNIQUE INDEX messages_client_msg_id ON messages(chat_id, client_msg_id) WHERE client_msg_id IS NOT NULL;
--> statement-breakpoint
ALTER TABLE bridge_jobs ADD COLUMN version_id TEXT;
--> statement-breakpoint
ALTER TABLE bridge_jobs ADD COLUMN path_ids TEXT NOT NULL DEFAULT '[]';
--> statement-breakpoint
ALTER TABLE bridge_jobs ADD COLUMN first_chunk_at INTEGER;
--> statement-breakpoint
CREATE TABLE bridge_chunks_new (
  job_id TEXT NOT NULL,
  attempt INTEGER NOT NULL DEFAULT 1,
  seq INTEGER NOT NULL,
  text TEXT NOT NULL,
  PRIMARY KEY (job_id, attempt, seq)
);
--> statement-breakpoint
INSERT INTO bridge_chunks_new (job_id, attempt, seq, text)
  SELECT job_id, 1, seq, text FROM bridge_chunks;
--> statement-breakpoint
DROP TABLE bridge_chunks;
--> statement-breakpoint
ALTER TABLE bridge_chunks_new RENAME TO bridge_chunks;
