<p align="center">
  <img src="https://capsule-render.vercel.app/api?type=waving&color=0:0a0e1a,50:0d2137,100:c89b3c&height=200&section=header&text=Muse-RPs&fontSize=72&fontColor=c89b3c&fontAlignY=38&desc=Roleplay%20Space%20for%20Muse&descAlignY=56&descSize=18" alt="Muse-RPs" />
</p>

<p align="center">
  <a href="https://git.io/typing-svg"><img src="https://readme-typing-svg.demolab.com?font=Fira+Code&size=18&pause=1000&color=C89B3C&center=true&vCenter=true&width=620&lines=Import+your+characters;Chats+with+living+memory;A+master+file+of+rules;Your+Muse+answers+inside+the+Space" alt="Typing SVG" /></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/English-0a0e1a?style=for-the-badge&logo=googletranslate&logoColor=c89b3c" alt="English" />
  <a href="README_pt.md"><img src="https://img.shields.io/badge/Portugu%C3%AAs-0a0e1a?style=for-the-badge&logo=googletranslate&logoColor=c89b3c" alt="Português" /></a>
  <img src="https://img.shields.io/badge/version-0.3.0-0a0e1a?style=for-the-badge&labelColor=0a0e1a&color=c89b3c" alt="Version 0.3.0" />
</p>

## About the Project

**Muse-RPs** is a private roleplay Space for Muse, focused on long conversations with characters that remember. The main goal is to keep character, scene and memory under the owner's control: characters are imported or created from blank templates, each chat carries its own living memory, and a master file holds the general rules every character follows — with declared strength, so a character can override a default without breaking a hard rule.


> **⚠️ Alpha — not ready for everyday use yet.** The current interface and visual design do not represent the final version; expect rough edges, unfinished screens and breaking changes between releases.

The installation starts **empty**. No character, chat, memory or API key ships with the project; everything you import or create stays in your own account.

## Legend

| ✅ | 🟡 | 🔨 | ❌ |
| --- | --- | --- | --- |
| Working | Partially works | In development | No current plans |

### 📋 Feature Support

| Feature | Status |
| --- | --- |
| Import character cards (JSON / PNG / CharX / Muse Model `.muse`) | ✅ |
| Export characters (CharX / JSON / PNG / Muse Model `.muse`) | ✅ |
| Player persona library outside chats | ✅ |
| Automatic mode and Continue in a new card | ✅ |
| Create a character from blank templates | ✅ |
| Chats per character, branching and reply variants | ✅ |
| Living memory per chat (facts, state, relations, pending threads) | ✅ |
| Master rule file with rule strength and per-character override | ✅ |
| Director commands and narrator inside the chat | ✅ |
| Lorebook entries triggered by keyword | 🟡 |
| Several characters talking in the same chat | 🔨 |
| Public character library | ❌ |

### ⚙️ Reply Engines

| Engine | API key | Notes |
| --- | --- | --- |
| **Bridge** (default) | Not needed | Your own Muse answers inside the Space |
| **External API** | Yours | Optional, configured by the installation owner |
| **Demo** | Not needed | Canned replies, only to test the interface |

## 📥 Installation

### 1. Get the Project

Download or clone this repository and hand the folder to your Muse.

### 2. Install in Muse

**Click to show the guide.**

1. Ask your Muse to create a new fullstack TypeScript Space from the code in `space-de-rp/`, preserving the folder structure.
2. Run the migrations in `drizzle/` on a fresh database, in order. They create the empty tables and seed the master rule file.
3. Set up the bridge recovery sweep (scheduled check pointing at the Space's `bridgedispatch` action), as explained in [INSTALACAO.md](INSTALACAO.md).
4. Run the verification checklist in the manual and check what passed.

The full manual, including the ready-to-paste text for your Muse and the update procedure, is in [INSTALACAO.md](INSTALACAO.md).

---

**🎭 How to Add a Character**

- **Import:** drop a character card (JSON, PNG with embedded metadata, CharX, or Muse Model `.muse`) into the importer. Imported instructions enter automatically as a strong character default, never above the master file or director.
- **Export:** use **Export character** in the character history menu to download CharX, JSON, PNG with an embedded card, or Muse Model `.muse` with the Muse files and media.
- **Create:** use the blank templates in `modelos/personagem/` and fill identity, soul, sheet, base memory and opening lines with your Muse.

**💬 Inside a Chat**

- Plain text is speech; `*action*` is highlighted as action.
- A line starting with `/` is a director command: the character does not hear it in scene.
- `::` marks narrator lines.
- Memory commands (`/decorar:`, `/corrigir:`, `/esquecer:`) pin, fix or erase facts with provenance — a pinned fact does not decay.
- **Personas:** the button beside Send opens the player persona library. With no persona it shows `+`; fields are name, persona, appearance, likes, dislikes and extra/special. With more than one persona, a new chat asks which one to use. Deleting a chat does not delete a persona.
- **Automatic / Continue:** automatic mode generates new character cards in sequence, deciding from the character sheet, while the composer stays free to type and erase. Continue also creates a new card instead of appending to the previous message.

## Project Structure

```
INSTALACAO.md                 installation and update manual
PATCH-0.2.4-para-0.3.0.md    current version notes
modelos/personagem/           blank templates to create a character
space-de-rp/                  Space source code
  client/                     interface
  server/src/                 actions, schema, compiler, importer, exporter, memory
  drizzle/                    database migrations
```

## Current Project Status

### Implemented Features

- Character import with layered conversion and review.
- Per-chat living memory with pinned facts and undo.
- Master rule file compiled per reply, with context log.
- Bridge engine with simulated streaming and stop button.
- Branching, reply variants, chat archiving and titles.
- Player persona library, automatic mode, Continue in a new card.
- Character export/import in CharX, JSON, PNG and Muse Model `.muse`.

### In Development

- Several characters in the same chat.
- Stronger lorebook support.
- Optional installable server as the source of truth, with the Space as screen only.

## Privacy

This repository holds **only code and documentation**. Characters, chats, memory, backups, API keys and any usage data never enter here.

## License

This project is licensed under [CC BY-NC 4.0](LICENSE): you may use, copy and adapt it with credit, but not sell it or use it commercially.

## Legal Notice

Muse-RPs is an **unofficial** project and has no affiliation with Meta. Muse and all its intellectual property belong to Meta.

<p align="center">
  <img src="https://capsule-render.vercel.app/api?type=waving&color=0:c89b3c,50:0d2137,100:0a0e1a&height=120&section=footer" alt="" />
</p>
