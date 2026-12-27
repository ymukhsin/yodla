# Yodla — Flashcard & Quiz PWA (Korean ↔ Uzbek, English ↔ Uzbek)

**Yodla** is a fast, zero-cost, offline-first Quizlet-style vocabulary trainer built for **Korean ↔ Uzbek** and **English ↔ Uzbek** memorization. Every set carries its own language pair (`langA` → `langB`), so one library can mix Korean, Uzbek and English decks.

No frameworks, no build step, no backend, no API keys — pure HTML5, CSS3, and modular ES6 JavaScript hosted free on **Cloudflare Pages**.

## Features Included

1. **Flashcards**: Smooth 3D flip (`Space`), prev/next (`ArrowLeft`/`ArrowRight`), touch swipe, shuffle, *Got it / Still learning* sorting (with "Study Still Learning Only"), star/unstar (`S`), and starred-only / due-only filters.
2. **Spaced Repetition (SM-2)**: Tracks `ease` (start `2.5`, min `1.3`), `interval` (`1 → 6 → round(interval × ease)` days), `reps`, `lapses`, and local `dueDate` (`YYYY-MM-DD`). Keys `1`–`4` rate `Again` / `Hard` / `Good` / `Easy` with live next-interval previews.
3. **Learn (Adaptive Practice)**: 2-stage mastery loop (Stage 1: 4-option MCQ with unique distractors; Stage 2: typed answer with Smart Grading), recycling missed words until 100% mastered.
4. **Smart Grading**: Unicode NFC normalization, strips punctuation, normalizes all Uzbek apostrophe variants (`'`, `‘`, `’`, `` ` ``, `ʻ`, `ʼ`) to `'`, accepts `/`, `;`, or `,` separated synonyms, and applies Levenshtein typo tolerance (1 typo for length 5–8, 2 for length ≥ 9). Hangul-only answers always require an exact match (so `가다` vs `자다` is strictly rejected). Toggleable in Settings.
5. **Test / Practice Quiz**: Configurable question count, direction (`KO → UZ` / `UZ → KO` / `Mixed`), Multiple Choice, True/False, static Matching Pairs, and Written Recall — graded instantly with a detailed review table and **Retry Missed Only**.
6. **Text-to-Speech (TTS)**: Uses Web Speech API `speechSynthesis` to detect the best `ko-KR` voice (with `0.75×` slow shadowing toggle and optional auto-play). Only shows Uzbek audio buttons if the browser/OS actually exposes an `uz` / `uz-UZ` voice.
7. **Set CRUD**: Create, edit, search, star, delete (with Undo toast), and auto-seeded starter set (`TOPIK Core Starter`, 12 common pairs) on first launch.
8. **Flagship Bulk Import / Export**: Fast preview for 500+ words (capped DOM preview + "Show all"), duplicate detection, HTML tag & numbering stripping, **Swap KO ↔ UZ**, inline edit/delete, and exports for Quizlet (`Tab` + New line), CSV, and full JSON backup.
9. **Offline-First PWA**: Installable with `manifest.webmanifest` (PNG 192/512 + maskable + apple-touch-icon) and cache-first `sw.js`.
10. **Bilingual UI (English / O‘zbekcha)**: `js/i18n.js` — keys are the English source strings, static HTML is translated in place, dynamic strings go through `t(key, vars)`. Language follows the browser (`uz-*` → Uzbek) unless picked manually in Settings.
11. **Per-set language pair**: pick `KO → UZ`, `UZ → KO`, `EN → UZ`, `UZ → EN`, `KO → EN` or `EN → KO` in the set header; direction pills, language badges, typed-answer hints and TTS voices follow it.

## Architecture

```text
index.html            Single-page app shell (7 views + modal + toast)
style.css             Mobile-first responsive CSS, dark/light theme, 3D flip
manifest.webmanifest  Installable PWA manifest
sw.js                 Cache-first Service Worker for offline use
_headers              Cloudflare Pages security headers & CSP
icons/icon.svg        App icon
js/
  app.js              View router, set library, editor, importer UI, settings
  i18n.js             English → Uzbek dictionary, t(), static DOM translation
  storage.js          Safe localStorage wrapper, CRUD, JSON backup/restore
  srs.js              SM-2 algorithm & due-date helpers
  grading.js          Smart Grading (Uzbek apostrophes, synonyms, Levenshtein)
  importer.js         Smart Bulk Importer (Tab, Dash, Comma, Colon, Space-stream)
  tts.js              Web Speech API voice discovery & playback
  study.js            Flashcards, Learn, and Test/Quiz engines
```

## Smart Bulk Import Formats

Yodla auto-detects or lets you choose any of these delimiters:

| Format | Example |
|---|---|
| Tab (Excel / Quizlet) | `사과	olma` |
| Dash | `행복하다 - baxtli bo'lmoq` |
| Comma | `학교, maktab` |
| Colon / Equals | `물: suv` or `집 = uy` |
| Multiple spaces (2+) | `친구   do'st` |
| **Smart Space (KO ↔ UZ script switch)** | `사과 olma 행복하다 baxtli bo'lmoq 학교 maktab` |
| Custom separator | `사과 :: olma` |

HTML tags (`<b>`, `<i>`, `<br>`) and leading textbook numbering (`1.`, `2)`, `- `) are cleaned automatically.

## Before Every Deploy (important)

`sw.js` is **cache-first**, so returning visitors keep whatever is in their cache until the cache name changes. Whenever you edit any cached file (HTML, CSS, JS, icons), bump `CACHE_VERSION` in `sw.js` (e.g. `yodla-v1.0.1` → `yodla-v1.0.2`). If you forget, the new deploy is invisible to existing users.

## Deploy to Cloudflare Pages ($0/mo)

1. Push this repository to GitHub or GitLab.
2. Open **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**.
3. Configure:
   - **Framework preset**: `None`
   - **Build command**: *(leave empty)*
   - **Build output directory**: `/`
4. Deploy! Security headers from `_headers` are applied automatically.

## Local Development

```bash
python -m http.server 8000
# Open http://localhost:8000
```
