ALTER TABLE chats ADD COLUMN persona_who TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE chats ADD COLUMN persona_relation TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE chats ADD COLUMN persona_limits TEXT NOT NULL DEFAULT '';
