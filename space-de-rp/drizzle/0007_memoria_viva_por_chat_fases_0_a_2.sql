ALTER TABLE characters ADD COLUMN reply_style TEXT;
--> statement-breakpoint
ALTER TABLE chats ADD COLUMN reply_style TEXT;
--> statement-breakpoint
ALTER TABLE chats ADD COLUMN memory_extracted_up_to TEXT;
--> statement-breakpoint
ALTER TABLE chats ADD COLUMN memory_stale INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE TABLE chat_memories (
  id TEXT PRIMARY KEY,
  chat_id TEXT NOT NULL,
  character_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  label TEXT NOT NULL,
  value TEXT NOT NULL,
  aliases TEXT NOT NULL DEFAULT '[]',
  scope TEXT NOT NULL DEFAULT 'chat',
  audience TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'active',
  origin TEXT NOT NULL DEFAULT 'learned',
  confidence INTEGER NOT NULL DEFAULT 100,
  locked INTEGER NOT NULL DEFAULT 0,
  evidence TEXT,
  source_message_id TEXT,
  anchor_message_id TEXT,
  said_by TEXT,
  story_date TEXT,
  valid_from TEXT,
  valid_to TEXT,
  supersedes_id TEXT,
  value_hash TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX chat_memories_chat_idx ON chat_memories (chat_id, status, kind);
--> statement-breakpoint
CREATE TABLE memory_events (
  id TEXT PRIMARY KEY,
  chat_id TEXT NOT NULL,
  memory_id TEXT,
  op TEXT NOT NULL,
  before TEXT,
  after TEXT,
  origin TEXT NOT NULL DEFAULT 'director',
  source_message_id TEXT,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE chat_summaries (
  id TEXT PRIMARY KEY,
  chat_id TEXT NOT NULL,
  level TEXT NOT NULL DEFAULT 'chapter',
  from_message_id TEXT,
  to_message_id TEXT,
  text TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE packet_logs (
  id TEXT PRIMARY KEY,
  chat_id TEXT NOT NULL,
  reply_message_id TEXT,
  job_id TEXT,
  engine TEXT NOT NULL DEFAULT 'bridge',
  metrics TEXT NOT NULL DEFAULT '{}',
  consulted TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
UPDATE settings SET value = '160' WHERE key = 'historyLimit' AND CAST(value AS INTEGER) <= 40;
