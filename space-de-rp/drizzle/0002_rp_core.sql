DROP TABLE entry_details;
--> statement-breakpoint
DROP TABLE entries;
--> statement-breakpoint
CREATE TABLE characters (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  color TEXT NOT NULL,
  version_id TEXT NOT NULL,
  default_media_key TEXT,
  archived INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE versions (
  id TEXT PRIMARY KEY,
  character_id TEXT NOT NULL,
  context TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE chats (
  id TEXT PRIMARY KEY,
  character_id TEXT NOT NULL,
  version_id TEXT NOT NULL,
  title TEXT NOT NULL,
  pinned INTEGER NOT NULL DEFAULT 0,
  root_id TEXT,
  updated_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE messages (
  id TEXT PRIMARY KEY,
  chat_id TEXT NOT NULL,
  parent_id TEXT,
  role TEXT NOT NULL,
  text TEXT NOT NULL,
  status TEXT NOT NULL,
  child_id TEXT,
  summary TEXT,
  cancel_requested INTEGER NOT NULL DEFAULT 0,
  seq INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX msg_chat ON messages(chat_id, parent_id);
--> statement-breakpoint
CREATE TABLE media (
  character_id TEXT PRIMARY KEY,
  blob_key TEXT NOT NULL,
  kind TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
