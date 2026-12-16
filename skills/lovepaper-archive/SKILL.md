---
name: lovepaper-archive
description: Offline local analysis and Annual Memory Poster SVG generation for single-conversation chat exports (Moect JSON/JSONL/CSV/ZIP, Telegram JSON, DiscordChatExporter JSON). Use when the user asks to analyze a local chat export, compute communication rhythm/habits, find offline milestone stories, or generate a commemorative annual chat poster without sending raw chat logs to external models.
---

# LovePaper Archive Skill

Analyze single-conversation chat archives **100% locally** using LovePaper's pure-JS analyzers and generate sanitized JSON summaries plus print-ready Annual Memory Poster SVGs.

## Privacy & Safety Rules

1. **Never send raw chat files or message bodies to external LLMs or APIs.** Always execute `scripts/analyze-archive.js` locally first and inspect only the aggregated output JSON.
2. **Default redaction**: Without `--include-authors`, the CLI omits raw `sender_wxid` / author keys and raw message text. Avoid passing `--include-authors` unless the user explicitly needs per-sender identifiers.
3. **Never commit outputs**: Save generated JSON reports or `.svg` posters into ignored local folders (`output/` or user-specified paths outside tracked source directories).

## Supported Input Formats

- **Moect** single-conversation `.json`, `.jsonl`, `.csv`, or single-entry `.zip` (up to 64 MiB).
- **Telegram** single-chat `result.json` export.
- **DiscordChatExporter** single-channel `.json` export.

## Primary Commands

### 1. Generate Sanitized Annual Summary + SVG Poster

```bash
node scripts/analyze-archive.js "<path-to-chat-export>" \
  --year 2025 \
  --theme warm \
  --palette retro \
  --out output/report-2025.json \
  --poster output/LovePaper-2025.svg
```

### 2. Summarize a Specific Date Range & Session Gap

```bash
node scripts/analyze-archive.js "<path-to-chat-export>" \
  --from 2025-01-01 \
  --until 2025-12-31 \
  --gap 60 \
  --stories \
  --out output/summary.json
```

### 3. Privacy-Strict Mode (No Words / Emojis Extracted)

```bash
node scripts/analyze-archive.js "<path-to-chat-export>" \
  --no-words \
  --poster output/LovePaper-minimal.svg
```

## CLI Options Reference

| Flag | Default | Description |
| :--- | :--- | :--- |
| `--from <YYYY-MM-DD>` | Earliest date | Start date filter in UTC+8 |
| `--until <YYYY-MM-DD>` | Latest date | Inclusive end date filter in UTC+8 |
| `--gap <30\|60\|120>` | `60` | Silence gap (minutes) to split conversation sessions |
| `--year <YYYY>` | Peak active year | Target year for annual breakdown and poster |
| `--poster <path.svg>` | _(none)_ | Write Annual Memory Poster SVG to file |
| `--out <path.json>` | stdout | Write sanitized JSON summary to file |
| `--theme` | `warm` | `warm`, `gallery`, `celadon`, or `midnight` |
| `--palette` | `sync` | `sync`, `retro`, `forest`, or `twilight` |
| `--frame` | `hairline` | `hairline`, `double`, or `minimal` |
| `--font` | `editorial` | `editorial`, `serif`, or `sans` |
| `--headline <text>` | Default Chinese subtitle | Custom poster headline |
| `--signature <text>` | _(empty)_ | Custom poster signature |
| `--dedication <text>` | Default dedication | Custom poster footer dedication |
| `--stories` | `false` | Include up to 25 offline rule-based milestone story cards (no raw text) |
| `--no-words` | `false` | Disable top words and emoji extraction |

## Launching the Full Interactive Web Studio Locally

If the user wants interactive charts, story slideshow presentation, `.lovepaper` project saving, or Word/PDF/PNG export:

```bash
npm run launch
```

Or build the pure-static web bundle (for GitHub Pages or static file hosting):

```bash
npm run build:static
```
