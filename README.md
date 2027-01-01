<p align="center">
  <img src="https://capsule-render.vercel.app/api?type=waving&color=0:0a0e1a,50:0d2137,100:c89b3c&height=200&section=header&text=Muse%20RP&fontSize=72&fontColor=c89b3c&fontAlignY=38&desc=Roleplay%20Space%20for%20Muse&descAlignY=56&descSize=18" alt="Muse RP" />
</p>

<p align="center">
  <a href="https://git.io/typing-svg"><img src="https://readme-typing-svg.demolab.com?font=Fira+Code&size=18&pause=1000&color=C89B3C&center=true&vCenter=true&width=620&lines=Import+your+characters;Chats+with+living+memory;A+master+file+of+rules;Your+Muse+answers+inside+the+Space" alt="Typing SVG" /></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/English-0a0e1a?style=for-the-badge&logo=googletranslate&logoColor=c89b3c" alt="English" />
  <a href="README_pt.md"><img src="https://img.shields.io/badge/Portugu%C3%AAs-0a0e1a?style=for-the-badge&logo=googletranslate&logoColor=c89b3c" alt="Português" /></a>
  <img src="https://img.shields.io/badge/version-0.2.4-0a0e1a?style=for-the-badge&labelColor=0a0e1a&color=c89b3c" alt="Version 0.2.4" />
</p>

## About the Project

**Muse RP** is a private roleplay Space for Muse, focused on long conversations with characters that remember. The main goal is to keep character, scene and memory under the owner's control: characters are imported or created from blank templates, each chat carries its own living memory, and a master file holds the general rules every character follows — with declared strength, so a character can override a default without breaking a hard rule.

The installation starts **empty**. No character, chat, memory or API key ships with the project; everything you import or create stays in your own account.

## Legend

| ✅ | 🟡 | 🔨 | ❌ |
| --- | --- | --- | --- |
| Working | Partially works | In development | No current plans |

### 📋 Feature Support

| Feature | Status |
| --- | --- |
| Import character cards (JSON / PNG / CharX) | ✅ |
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
4. Sync the narrator preview identity with your Muse's current name and avatar, and create the weekly verification routine. **Installation is not complete without this step.**
5. Run the verification checklist in the manual and check what passed.

The full manual, including the ready-to-paste text for your Muse and the update procedure, is in [INSTALACAO.md](INSTALACAO.md).

---

**🎭 How to Add a Character**

- **Import:** drop a character card (JSON, PNG with embedded metadata, or CharX) into the importer. Instructions found inside imported cards are shown for review before they can act as rules.
- **Create:** use the blank templates in `modelos/personagem/` and fill identity, soul, sheet, base memory and opening lines with your Muse.

**💬 Inside a Chat**

- Plain text is speech; `*action*` is highlighted as action.
- A line starting with `//` is a director command: the character does not hear it in scene.
- `::` marks narrator lines.
- Memory commands (`// decorar:`, `// corrigir:`, `// esquecer:`) pin, fix or erase facts with provenance — a pinned fact does not decay.

## Project Structure

```
INSTALACAO.md                 installation and update manual
RELATORIO-SANITIZACAO.md      what ships and what stays out
PATCH-0.2.3-para-0.2.4.md     current version notes
modelos/personagem/           blank templates to create a character
space-de-rp/                  Space source code
  client/                     interface
  server/src/                 actions, schema, compiler, importer, memory
  drizzle/                    database migrations
```

## Current Project Status

### Implemented Features

- Character import with layered conversion and review.
- Per-chat living memory with pinned facts and undo.
- Master rule file compiled per reply, with context log.
- Bridge engine with simulated streaming and stop button.
- Branching, reply variants, chat archiving and titles.

### In Development

- Several characters in the same chat.
- Stronger lorebook support.
- Optional installable server as the source of truth, with the Space as screen only.

## Privacy

This repository holds **only code and documentation**. Characters, chats, memory, backups, API keys and any usage data never enter here.

## License

No license has been defined yet.

## Legal Notice

Muse RP is an **unofficial** project and has no affiliation with Anthropic. Muse and all its intellectual property belong to Anthropic.

<p align="center">
  <img src="https://capsule-render.vercel.app/api?type=waving&color=0:c89b3c,50:0d2137,100:0a0e1a&height=120&section=footer" alt="" />
</p>
