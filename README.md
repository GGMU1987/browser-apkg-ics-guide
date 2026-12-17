# Browser-Side Anki `.apkg` & RFC 5545 `.ics` Reference Guide

Technical notes, edge-case fixtures, and a zero-dependency validator CLI compiled from building **[SyllaDeck](https://sylladeck.com)**—a browser-side study and calendar converter that compiles native SQLite `.apkg` flashcard packages and standards-compliant `.ics` calendars locally in memory without server-side file retention.

> Live browser tools: **[Free ICS Validator & Repair Tool](https://sylladeck.com/ics-validator)** · **[Free APKG Viewer & CSV Exporter](https://sylladeck.com/apkg-viewer)** · **[Syllabus PDF to Google Calendar](https://sylladeck.com/syllabus-to-calendar)** · **[PDF & Textbook Slicer to Anki (.apkg)](https://sylladeck.com/pdf-to-anki)**

---

## 1. Why Client-Side SQLite (`sql.js`) Beats Raw CSV Exports for Anki

Generating CSV text from AI prompts routinely fails during Anki Desktop import due to:
1. Unescaped commas, quotes, or multi-line HTML `<br>` sequences breaking row columns.
2. Cloze deletions (`{{c1::...}}`) imported into a default `Basic` note type rendering literal curly braces on study cards.
3. Missing `.apkg` `deckId` hashes causing sequential imports to overwrite a previous deck (`Default` deck collision).

### Native `.apkg` Archive Anatomy
An `.apkg` file is a standard ZIP archive containing:
- `collection.anki2`: An Anki-compatible SQLite database hydrated in browser memory via `sql.js` (`sql-wasm.wasm`), seeded with explicit `col.models` (`Basic`, `Cloze`, and optional `Image Occlusion`) and `col.decks` keyed by a deterministic FNV-1a hash of the normalized deck name.
- `media`: A JSON map (`{"0": "diagram_0.png", ...}`) mapping integer ZIP entry names to media filenames referenced by `<img src="...">` in `flds`.
- Embedded `.nightMode` CSS on note models so cards remain legible in Anki Desktop, AnkiMobile (iOS), and AnkiDroid dark mode.

---

## 2. RFC 5545 `.ics` Pitfalls Fixed in Production

Strict calendar parsers (Google Calendar, Apple Calendar, Outlook) break silently or reject `.ics` files when generators overlook these rules:

| Edge Case | Common Failure Mode | Deterministic Fix |
|---|---|---|
| **Long `SUMMARY` / `DESCRIPTION` lines** | Truncated or rejected past 75 bytes | UTF-8 octet-aware line folding (`\r\n ` continuation lines) |
| **Overnight shifts (`19:00` -> `07:30`)** | `DTEND < DTSTART` on same date | Automatically increment `DTEND` to the following calendar day |
| **All-day multi-day breaks** | Exclusive `DTEND` off by 1 day | Set `DTEND;VALUE=DATE` to `lastDay + 1` per RFC 5545 Section 3.6.1 |
| **Line endings & metadata** | LF (`\n`) breaks strict Outlook/iCloud parsers | Enforce `\r\n` (`CRLF`) and deterministic `UID` + `DTSTAMP` per `VEVENT` |
| **Timezones & Alerts** | Floating times shift across DST | Emit `X-WR-TIMEZONE` + `DTSTART;TZID=...` and optional `VALARM` triggers |

---

## 3. Try the CLI (`npx @ggmu1987/ics-check`) & Fixtures

Run directly via `npx` or inspect the two RFC 5545 sample fixtures in this repository with our zero-dependency Node CLI (`scripts/check-ics.mjs`):

```bash
# Quick run via npx on any local .ics export
npx @ggmu1987/ics-check path/to/calendar.ics

# Or run locally from this repo: passes cleanly (exit 0)
node scripts/check-ics.mjs examples/valid-syllabus.ics

# Flags unfolded >75-byte line, LF line endings, missing UID/DTSTAMP, and inverted overnight DTEND (exit 1)
node scripts/check-ics.mjs examples/broken-sample.ics
```

Prefer visual browser tools with one-click auto-repair or `.apkg` inspection? Use the **[Free SyllaDeck ICS Validator](https://sylladeck.com/ics-validator)** and **[Free SyllaDeck APKG Viewer & CSV Exporter](https://sylladeck.com/apkg-viewer)** (100% client-side, zero signup).

---

## 4. Production Extraction Benchmark (2026-12-16)

Measured across 10 live requests on `sylladeck.com` (`gcp:us-central1`, structured schema extraction):

| Workload | Runs | HTTP 200 | Median Latency | Accuracy Check |
|---|---|---|---|---|
| Schedule / Syllabus -> `.ics` | 6 | 6 / 6 | `2.04s` (`1.66s–2.46s`) | `2/2` weekly `RRULE` detected; `3/3` TBD/yearless dates flagged |
| Lecture Notes / PDF -> `.apkg` | 4 | 4 / 4 | `2.80s` (`2.11s–3.52s`) | `48` cards built; `100%` strict Cloze model compliance in Cloze mode |

## License

[MIT](./LICENSE)
