<div align="center">

<img src="icons/icon-192.png" width="96" alt="Yodla icon" />

# Yodla

**Flashcards, spaced repetition and quizzes for language learners.**
Korean ↔ Uzbek · English ↔ Uzbek — fast, free, and 100% offline.

<a href="https://yodlapro.uz"><img alt="Live" src="https://img.shields.io/badge/live-yodlapro.uz-4f46e5?style=for-the-badge" /></a>
<img alt="PWA" src="https://img.shields.io/badge/PWA-offline--first-059669?style=for-the-badge" />
<img alt="No dependencies" src="https://img.shields.io/badge/dependencies-0-111827?style=for-the-badge" />
<img alt="UI language" src="https://img.shields.io/badge/UI-English%20%2F%20O'zbekcha-0284c7?style=for-the-badge" />

[**Open Yodla →**](https://yodlapro.uz) · [Report a bug](https://github.com/ymukhsin/yodla/issues) · [Import formats](#bulk-import-formats)

</div>

---

## Screenshots

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/home.png" width="215" alt="Home: your sets"><br /><sub><b>Your sets</b></sub></td>
    <td align="center"><img src="docs/screenshots/flashcards.png" width="215" alt="Flashcards with SM-2"><br /><sub><b>Flashcards + SM-2</b></sub></td>
    <td align="center"><img src="docs/screenshots/learn.png" width="215" alt="Learn: multiple choice"><br /><sub><b>Learn — stage 1</b></sub></td>
    <td align="center"><img src="docs/screenshots/quiz.png" width="215" alt="Practice test"><br /><sub><b>Practice test</b></sub></td>
  </tr>
</table>

## Why Yodla

- **Free forever, no account, no server.** Your vocabulary lives in your browser (`localStorage`). Nothing is uploaded, nothing is tracked.
- **Works offline.** Installable PWA: open it once, then study on a plane with no signal.
- **Built for Uzbek learners.** Korean ↔ Uzbek and English ↔ Uzbek decks, Uzbek interface (`O‘zbekcha`), and grading that understands Uzbek apostrophes (`o'`, `o‘`, `oʻ`, `oʼ`).
- **Fast bulk import.** Paste 500+ words in any messy format — tabs, dashes, commas, textbook numbering, HTML from a website — and get a clean preview before importing.
- **No build step.** Pure HTML + CSS + ES modules. Deploy with `git push`.

## Features

| | |
|---|---|
| **Flashcards** | 3D flip (`Space`), prev/next (`←`/`→`), swipe, shuffle, *Got it / Still learning*, star (`S`), starred-only & due-only filters |
| **Spaced repetition (SM-2)** | `ease` (2.5 → min 1.3), `interval` (1 → 6 → `round(interval × ease)` days), `reps`, `lapses`, local `dueDate`; rate with `1–4` and see the next interval on each button |
| **Learn** | Two-stage mastery loop: 4-option multiple choice → typed recall. Missed words come back until the set is 100% mastered |
| **Test** | Configurable length, direction (A→B, B→A, mixed) and question types: multiple choice, true/false, matching pairs, written recall. Instant score, answer review table, **Retry missed only** |
| **Smart grading** | Unicode normalization, punctuation stripping, all Uzbek apostrophe variants, synonyms (`/`, `;`, `,`), Levenshtein typo tolerance (1 typo for 5–8 letters, 2 for 9+) — Hangul answers always need an exact match |
| **Text-to-speech** | Web Speech API with per-language voice detection (Korean / English / Uzbek). `0.75×` slow shadowing, optional auto-play. Audio buttons appear only when the device really has that voice |
| **Sets** | Create, rename, describe, search, star, delete with **Undo**, starter deck on first launch |
| **Bulk import / export** | 500+ rows in milliseconds, capped preview, duplicates, inline edit, KO↔UZ swap; export as Quizlet (tab), CSV, or full JSON backup |
| **PWA** | Installable (PNG 192/512, maskable, apple-touch-icon), service-worker cache, `_headers` CSP |
| **Bilingual UI** | English / O‘zbekcha, auto-detected from the browser or picked in Settings |
| **Share links** | **Short links** (`yodlapro.uz/#p=qmrzpv`, stored in a Durable Object) or a fully offline `#s=…` link if the API is unreachable. The friend opens it, taps *Add to my sets*, done |
| **Language pairs** | Per set: `KO → UZ`, `UZ → KO`, `EN → UZ`, `UZ → EN`, `KO → EN`, `EN → KO` — direction pills, badges, hints and TTS follow the pair |

## Quick start

**Just use it:** <https://yodlapro.uz> — on your phone, “Add to Home Screen”.

**Run it locally:**

```bash
git clone https://github.com/ymukhsin/yodla.git
cd yodla
python3 -m http.server 8000
# open http://localhost:8000  (must be http://, not file:// — ES modules + service worker)
```

## How to use

1. **Your sets** — tap a deck, or **+ New Set**. The library starts with a 12-word *TOPIK Core Starter*.
2. **Set → language pair** — choose what the two columns are (e.g. `English → Uzbek`).
3. **Add cards** one by one, or use **Bulk Import** for a whole list.
4. **Study** — Flashcards (SM-2), Learn (adaptive), or Test (quiz with review).
5. **Settings** — interface language, theme, smart grading, slow shadowing, JSON backup & restore.

### Keyboard shortcuts (Flashcards)

| Key | Action |
|---|---|
| `Space` / click | Flip the card |
| `←` / `→` | Previous / next card |
| `S` | Star / unstar |
| `1` `2` `3` `4` | Rate Again / Hard / Good / Easy (SM-2) |

### Language pairs

Every set stores its own pair (`langA` → `langB`). Change it in the set header at any time — direction pills, `KO/UZ/EN` badges, typed-answer hints, add-card placeholders, import column headers and TTS voices all follow it.

<img src="docs/screenshots/set.png" width="230" align="right" alt="Set detail with language picker" />

Cards are stored in the same `{ko, uz}` fields whatever the pair is, so **existing JSON backups, CSV exports and Quizlet files keep working** when you add English decks.

<br clear="right" />

## Bulk import formats

Yodla auto-detects the separator, or you can pick one:

| Format | Example |
|---|---|
| Tab (Excel / Sheets / Quizlet) | `사과	olma` |
| Dash | `행복하다 - baxtli bo'lmoq` |
| Comma | `학교, maktab` |
| Colon / equals | `물: suv` or `집 = uy` |
| Multiple spaces (2+) | `친구   do'st` |
| Smart Space (Korean ↔ Uzbek script switch) | `사과 olma 행복하다 baxtli bo'lmoq 학교 maktab` |
| Custom separator | `사과 :: olma` |

Automatic cleanup: leading `1.`, `2)`, `- ` numbering, `<b>`, `<i>`, `<br>` HTML tags, extra whitespace. Duplicates against the set and the pasted batch are flagged. In **Auto** mode, a line that doesn't match the main separator falls back to the other separators line by line (e.g. mixed Excel tabs + typed dashes).

> **Have a file or a photo?** Copy the two columns from Excel/Sheets/CSV → paste. For a photo, use Gboard Lens / Live Text to copy the text, then paste. A file picker and OCR are on the [roadmap](#roadmap).

## Architecture

```text
index.html            Single-page shell (7 views + modals + toasts)
style.css             Mobile-first CSS, light/dark theme, 3D flip, reduced motion
manifest.webmanifest  Installable PWA manifest
sw.js                 Cache-first service worker (versioned cache)
_headers              Cloudflare security headers + CSP
wrangler.jsonc        Cloudflare Worker config (static assets + custom domain + share store)
worker.js             Tiny Worker API: POST /api/share, GET /api/share/<id> (Durable Object)
.assetsignore         Files never uploaded as static assets
icons/                icon.svg + PNG 192/512, maskable 512, apple-touch-icon 180
js/
  app.js              View router, set library, editor, import/export UI, settings
  i18n.js             English source-keyed dictionary (Uzbek), t(), static DOM translation
  storage.js          Safe localStorage wrapper, CRUD, JSON backup/restore, quota warnings
  srs.js              SM-2 algorithm, due-date helpers, interval formatting
  grading.js          Smart grading (apostrophes, synonyms, Levenshtein, Hangul rules)
  importer.js         Bulk parser (7 delimiter modes) + Quizlet/CSV exporters
  study.js            Flashcards, Learn and Test engines
  tts.js              Voice discovery and playback per language
docs/screenshots/     README images
```

- **State:** one `localStorage` key (`yodla_data_v1`) — sets, settings, SRS state per card.
- **No build, no framework, no dependencies** — plain ES modules, loaded natively by the browser.
- **Offline-first:** the service worker caches the app shell; data never leaves the device.

## Deploy (Cloudflare, $0/month)

The repository is wired to **Cloudflare Workers Builds**: every push to `main` runs `npx wrangler deploy` and is live in about a minute.

- `wrangler.jsonc` points at the repo root as static assets and binds the custom domain `yodlapro.uz`; `workers_dev: true` keeps the `*.workers.dev` URL as a fallback.
- `_headers` adds CSP, `X-Frame-Options`, `nosniff`, `Referrer-Policy` and `Permissions-Policy`; `_headers` itself is never served.
- **Before pushing asset changes:** bump `CACHE_VERSION` in `sw.js` (`yodla-v1.0.2` → `yodla-v1.0.3`). The cache is cache-first, so returning visitors keep the old copy until the name changes.

Prefer Cloudflare Pages? Connect the repo, build command empty, output directory `/` — `_headers` works there too.

## Roadmap

- [ ] **File upload** — `.csv` / `.tsv` / `.txt` picker (with proper quoted-CSV parsing) and drag & drop
- [ ] **Photo import** — in-app OCR, or route photos through the Telegram bot
- [ ] **Progress dashboard** — streak, reviews per day, “review everything due” hub
- [ ] **Repo test suite** — grading, SM-2, importer, i18n dictionary coverage in CI
- [ ] **Recorded audio** for core words (Uzbek voices are rare in browsers)

## Credits

Built by **Mukhsinjon Yigitaliev** — [github.com/ymukhsin](https://github.com/ymukhsin) · [yodlapro.uz](https://yodlapro.uz)

Yodla means *“memorize!”* in Uzbek. `yodla` + `pro` = `yodlapro.uz`.
