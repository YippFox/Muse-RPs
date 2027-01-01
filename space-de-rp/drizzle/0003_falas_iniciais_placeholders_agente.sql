ALTER TABLE versions ADD COLUMN openings text DEFAULT '[]' NOT NULL;
--> statement-breakpoint
ALTER TABLE chats ADD COLUMN user_name text DEFAULT 'Jogador' NOT NULL;
--> statement-breakpoint
ALTER TABLE chats ADD COLUMN participants text DEFAULT '[]' NOT NULL;
--> statement-breakpoint
ALTER TABLE messages ADD COLUMN kind text DEFAULT 'scene' NOT NULL;
