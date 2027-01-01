# Patch 0.2.4 → 0.3.0

## What's changed

- Player persona library.
- Automatic mode and Continue in a new card.
- Character export and import in CharX, JSON, PNG and Muse Model (`.muse`) formats.

## Migrations

Updating from 0.2.4 runs, forward only and without recreating the database:

- `0013_ficha_do_jogador_por_chat.sql`
- `0014_biblioteca_de_personas_do_jogador.sql`

## Installation

The installation starts empty: no characters, chats, personas, photos, backups, database, personal settings or API keys are included.

> **Alpha — not ready for everyday use yet.** The current interface and visual design do not represent the final version; expect rough edges, unfinished screens and breaking changes between releases.
