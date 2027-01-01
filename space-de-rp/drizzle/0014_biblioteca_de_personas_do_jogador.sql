CREATE TABLE personas (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  persona TEXT NOT NULL DEFAULT '',
  appearance TEXT NOT NULL DEFAULT '',
  likes TEXT NOT NULL DEFAULT '',
  dislikes TEXT NOT NULL DEFAULT '',
  extra TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
ALTER TABLE chats ADD COLUMN persona_id TEXT;
--> statement-breakpoint
INSERT INTO personas (id, name, persona, appearance, likes, dislikes, extra, created_at, updated_at)
SELECT
  'persona-migrada-' || MIN(rowid),
  user_name,
  persona_who,
  '',
  '',
  '',
  CASE
    WHEN trim(persona_limits) <> '' AND trim(persona_relation) <> ''
      THEN 'Limites e gostos importantes: ' || persona_limits || char(10) || char(10) || persona_relation
    WHEN trim(persona_limits) <> ''
      THEN 'Limites e gostos importantes: ' || persona_limits
    ELSE persona_relation
  END,
  MIN(created_at),
  MAX(updated_at)
FROM chats
WHERE trim(persona_who) <> '' OR trim(persona_relation) <> '' OR trim(persona_limits) <> ''
GROUP BY user_name, persona_who, persona_relation, persona_limits;
--> statement-breakpoint
UPDATE chats
SET persona_id = (
  SELECT p.id FROM personas p
  WHERE p.name = chats.user_name
    AND p.persona = chats.persona_who
    AND p.extra = CASE
      WHEN trim(chats.persona_limits) <> '' AND trim(chats.persona_relation) <> ''
        THEN 'Limites e gostos importantes: ' || chats.persona_limits || char(10) || char(10) || chats.persona_relation
      WHEN trim(chats.persona_limits) <> ''
        THEN 'Limites e gostos importantes: ' || chats.persona_limits
      ELSE chats.persona_relation
    END
  LIMIT 1
)
WHERE trim(persona_who) <> '' OR trim(persona_relation) <> '' OR trim(persona_limits) <> '';
