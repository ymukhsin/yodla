/**
 * Yodla — Flagship Smart Bulk Importer & Exporter
 * Built to handle 500+ pasted vocabulary entries cleanly with:
 * - Auto-detect, Tab, Dash, Comma, Colon/Equals, Multi-space, Smart Space (KO↔UZ), Custom
 * - Row separators: Auto, New line, Semicolon (;)
 * - HTML tag stripping & optional leading numbering removal
 * - Duplicate detection against batch and optional existing set
 * - One-tap KO ↔ UZ swap
 * - Export: Quizlet (Tab + New line) & RFC-4180 CSV
 */

import { normalizeText, containsHangul } from './grading.js';

const HTML_BLOCK_BREAK_REGEX = /<\s*(?:br|\/p|\/div|\/li|\/tr)\s*\/?>/gi;
const HTML_TAG_REGEX = /<[^>]*>/g;
const HTML_ENTITIES = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&nbsp;': ' ',
};

const LEADING_NUMBER_REGEX = /^\s*(?:\d+[.)]\s+|[-•*]\s+)/;
const HANGUL_CHAR_CLASS = '\\uAC00-\\uD7A3\\u3130-\\u318F\\u1100-\\u11FF';

/**
 * Strips stray HTML tags and decodes common HTML entities.
 * @param {string} raw
 * @returns {string}
 */
export function stripHtml(raw) {
  let text = String(raw ?? '');
  // Convert block-closing / <br> tags into newlines so pasted HTML tables/lists stay separated
  text = text.replace(HTML_BLOCK_BREAK_REGEX, '\n');
  text = text.replace(HTML_TAG_REGEX, '');
  text = text.replace(/&(amp|lt|gt|quot|#39|apos|nbsp);/gi, (m) => HTML_ENTITIES[m.toLowerCase()] || m);
  return text;
}

/**
 * Removes optional leading textbook/PDF numbering (e.g. "1. ", "2) ", "- ", "• ").
 * @param {string} line
 * @returns {string}
 */
export function stripLeadingNumbering(line) {
  return String(line ?? '').replace(LEADING_NUMBER_REGEX, '').trim();
}

/**
 * Parses a continuous space-separated stream alternating between Hangul and non-Hangul/Uzbek.
 * Example: "사과 olma 행복하다 baxtli bo'lmoq 학교 maktab"
 *       -> [{ ko: "사과", uz: "olma" }, { ko: "행복하다", uz: "baxtli bo'lmoq" }, { ko: "학교", uz: "maktab" }]
 *
 * @param {string} text
 * @returns {{ pairs: Array<{ ko: string, uz: string, raw: string }>, skipped: Array<{ lineNum: number, raw: string, reason: string }> }}
 */
export function parseSmartSpaceStream(text) {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return { pairs: [], skipped: [] };

  // Split into alternating runs of Hangul (allowing spaces between Hangul words) and non-Hangul
  const segRegex = new RegExp(
    `([${HANGUL_CHAR_CLASS}]+(?:\\s+[${HANGUL_CHAR_CLASS}]+)*)|([^${HANGUL_CHAR_CLASS}]+)`,
    'g'
  );

  const segments = [];
  let match;
  while ((match = segRegex.exec(cleaned)) !== null) {
    const val = match[0].trim();
    if (!val) continue;
    const isKo = Boolean(match[1]);
    segments.push({ text: val, isKo });
  }

  const pairs = [];
  const skipped = [];

  // Check if stream starts with Hangul or Uzbek
  if (segments.length < 2) {
    skipped.push({
      lineNum: 1,
      raw: cleaned,
      reason: 'Need alternating Korean and Uzbek text.',
    });
    return { pairs, skipped };
  }

  for (let i = 0; i < segments.length; i += 2) {
    const first = segments[i];
    const second = segments[i + 1];
    if (!second) {
      skipped.push({
        lineNum: pairs.length + skipped.length + 1,
        raw: first.text,
        reason: 'Unpaired trailing segment.',
      });
      break;
    }

    // Strip stray wrapping punctuation on the Uzbek/Latin chunk boundaries
    const cleanA = first.text.replace(/^[\s,;:|/—–-]+|[\s,;:|/—–-]+$/g, '').trim();
    const cleanB = second.text.replace(/^[\s,;:|/—–-]+|[\s,;:|/—–-]+$/g, '').trim();

    if (!cleanA || !cleanB) {
      skipped.push({
        lineNum: pairs.length + skipped.length + 1,
        raw: `${first.text} ${second.text}`,
        reason: 'Empty term or definition after cleanup.',
      });
      continue;
    }

    if (first.isKo && !second.isKo) {
      pairs.push({ ko: cleanA, uz: cleanB, raw: `${cleanA} ${cleanB}` });
    } else if (!first.isKo && second.isKo) {
      pairs.push({ ko: cleanB, uz: cleanA, raw: `${cleanA} ${cleanB}` });
    } else {
      pairs.push({ ko: cleanA, uz: cleanB, raw: `${cleanA} ${cleanB}` });
    }
  }

  return { pairs, skipped };
}

/**
 * Splits a single line using the chosen delimiter mode.
 * @param {string} line
 * @param {string} delimiter
 * @param {string} customDelimiter
 * @returns {[string, string] | null}
 */
function splitLine(line, delimiter, customDelimiter) {
  let idx = -1;
  let sepLen = 1;

  switch (delimiter) {
    case 'tab': {
      idx = line.indexOf('\t');
      break;
    }
    case 'dash': {
      const m = line.match(/\s+[—–-]\s+|\s*[—–]\s*/);
      if (m) {
        idx = m.index;
        sepLen = m[0].length;
      } else {
        idx = line.indexOf('-');
        sepLen = 1;
      }
      break;
    }
    case 'comma': {
      idx = line.indexOf(',');
      break;
    }
    case 'colon': {
      const m = line.match(/[:=]/);
      if (m) {
        idx = m.index;
        sepLen = 1;
      }
      break;
    }
    case 'multi-space': {
      const m = line.match(/\s{2,}/);
      if (m) {
        idx = m.index;
        sepLen = m[0].length;
      }
      break;
    }
    case 'custom': {
      if (!customDelimiter) return null;
      idx = line.indexOf(customDelimiter);
      sepLen = customDelimiter.length;
      break;
    }
    default:
      return null;
  }

  if (idx === -1) return null;
  const left = line.slice(0, idx).trim();
  const right = line.slice(idx + sepLen).trim();
  if (!left || !right) return null;
  return [left, right];
}

/**
 * Auto-detects the most likely term/definition delimiter from raw text.
 * @param {string[]} lines
 * @returns {string}
 */
export function detectDelimiter(lines) {
  const sample = lines.slice(0, 40).filter((l) => l.trim().length > 0);
  if (sample.length === 0) return 'tab';

  const count = (fn) => sample.reduce((acc, line) => acc + (fn(line) ? 1 : 0), 0);

  const tabCount = count((l) => l.includes('\t'));
  const spacedDashCount = count((l) => /\s+[—–-]\s+|\s*[—–]\s*/.test(l));
  const colonCount = count((l) => /[:=]/.test(l));
  const multiSpaceCount = count((l) => /\s{2,}/.test(l));
  const commaCount = count((l) => l.includes(','));
  const plainDashCount = count((l) => l.includes('-'));

  const threshold = Math.max(1, Math.floor(sample.length * 0.4));

  if (tabCount >= threshold) return 'tab';
  if (spacedDashCount >= threshold) return 'dash';
  if (colonCount >= threshold) return 'colon';
  if (multiSpaceCount >= threshold) return 'multi-space';
  if (commaCount >= threshold) return 'comma';
  if (plainDashCount >= threshold) return 'dash';

  // If no explicit delimiter found, check if input contains alternating Hangul and Latin text
  const joined = sample.join(' ');
  const hasHangul = containsHangul(joined);
  const hasLatin = /[a-zA-Z]/.test(joined);
  if (hasHangul && hasLatin) {
    return 'smart-space';
  }

  // Fallback to strongest count if any
  const ranked = [
    ['tab', tabCount],
    ['dash', spacedDashCount + plainDashCount],
    ['colon', colonCount],
    ['multi-space', multiSpaceCount],
    ['comma', commaCount],
  ].sort((a, b) => b[1] - a[1]);

  return ranked[0][1] > 0 ? ranked[0][0] : 'tab';
}

/**
 * Splits raw text into rows based on rowSeparator mode.
 * @param {string} cleanedText
 * @param {'auto' | 'newline' | 'semicolon'} rowSeparator
 * @returns {string[]}
 */
function splitRows(cleanedText, rowSeparator) {
  if (rowSeparator === 'semicolon') {
    return cleanedText
      .split(';')
      .map((r) => r.trim())
      .filter(Boolean);
  }
  if (rowSeparator === 'newline') {
    return cleanedText
      .split(/\r?\n/)
      .map((r) => r.trim())
      .filter(Boolean);
  }

  // Auto: use newline when multiple lines exist; otherwise use semicolon if present
  const byNewline = cleanedText
    .split(/\r?\n/)
    .map((r) => r.trim())
    .filter(Boolean);

  if (byNewline.length === 1 && byNewline[0].includes(';')) {
    return byNewline[0]
      .split(';')
      .map((r) => r.trim())
      .filter(Boolean);
  }
  return byNewline;
}

/**
 * Main Bulk Import parser.
 *
 * @param {string} rawText
 * @param {{
 *   delimiter?: string,
 *   customDelimiter?: string,
 *   rowSeparator?: 'auto' | 'newline' | 'semicolon',
 *   stripNumbering?: boolean,
 *   swapColumns?: boolean,
 *   existingCards?: Array<{ ko: string, uz: string }>
 * }} [options]
 */
export function parseBulkInput(rawText, options = {}) {
  const {
    delimiter = 'auto',
    customDelimiter = '',
    rowSeparator = 'auto',
    stripNumbering = true,
    swapColumns = false,
    existingCards = [],
  } = options;

  const htmlCleaned = stripHtml(rawText);
  if (!htmlCleaned.trim()) {
    return {
      detectedDelimiter: delimiter === 'auto' ? 'tab' : delimiter,
      cards: [],
      skipped: [],
      duplicateCount: 0,
      totalLines: 0,
    };
  }

  const rawRows = splitRows(htmlCleaned, rowSeparator);
  const effectiveDelimiter = delimiter === 'auto' ? detectDelimiter(rawRows) : delimiter;

  const existingKeys = new Set(
    existingCards.map((c) => `${normalizeText(c.ko)}|${normalizeText(c.uz)}`)
  );
  const seenKeys = new Set();

  const cards = [];
  const skipped = [];
  let duplicateCount = 0;

  const pushCard = (ko, uz, lineNum, raw) => {
    const key = `${normalizeText(ko)}|${normalizeText(uz)}`;
    const isDuplicate = existingKeys.has(key) || seenKeys.has(key);
    if (isDuplicate) duplicateCount += 1;
    seenKeys.add(key);
    cards.push({ ko, uz, isDuplicate, lineNum, raw });
  };

  // Auto mode only: separators tried per line when the detected one fails,
  // so mixed pastes (e.g. Excel tabs + typed dashes) don't lose rows.
  const FALLBACK_DELIMITERS = ['tab', 'dash', 'colon', 'multi-space', 'comma'];

  if (effectiveDelimiter === 'smart-space') {
    // Parse each row separately if multi-line smart-space, or as one stream
    const lineGroups = rawRows.length > 0 ? rawRows : [htmlCleaned];
    lineGroups.forEach((rawLine, lineIdx) => {
      const prepped = stripNumbering ? stripLeadingNumbering(rawLine) : rawLine.trim();
      if (!prepped) return;
      const { pairs, skipped: streamSkipped } = parseSmartSpaceStream(prepped);
      for (const pair of pairs) {
        pushCard(
          swapColumns ? pair.uz : pair.ko,
          swapColumns ? pair.ko : pair.uz,
          lineIdx + 1,
          pair.raw
        );
      }
      for (const s of streamSkipped) {
        skipped.push({ ...s, lineNum: lineIdx + 1 });
      }
    });
  } else {
    rawRows.forEach((rawLine, idx) => {
      const prepped = stripNumbering ? stripLeadingNumbering(rawLine) : rawLine.trim();
      if (!prepped) return;

      let split = splitLine(prepped, effectiveDelimiter, customDelimiter);

      if (!split && delimiter === 'auto') {
        // 1) try any other known separator on this line
        const altDelimiter = FALLBACK_DELIMITERS.filter((d) => d !== effectiveDelimiter);
        for (const d of altDelimiter) {
          split = splitLine(prepped, d, customDelimiter);
          if (split) break;
        }

        // 2) last resort: exactly two tokens that switch script (e.g. "강아지 kuchuk")
        if (!split) {
          const tokens = prepped.split(/\s+/);
          if (tokens.length === 2 && containsHangul(tokens[0]) !== containsHangul(tokens[1])) {
            split = [tokens[0], tokens[1]];
          }
        }
      }

      if (!split) {
        skipped.push({
          lineNum: idx + 1,
          raw: rawLine,
          reason:
            delimiter === 'auto'
              ? 'Could not split this line with the detected separator or any fallback.'
              : `Could not split using "${effectiveDelimiter}".`,
        });
        return;
      }

      let [first, second] = split;
      let ko = swapColumns ? second : first;
      let uz = swapColumns ? first : second;

      // Auto-orient only when delimiter is auto-detected? Keep user order explicit
      // so Swap button stays predictable, and only strip stray wrapping spaces.
      ko = ko.trim();
      uz = uz.trim();

      if (!ko || !uz) {
        skipped.push({
          lineNum: idx + 1,
          raw: rawLine,
          reason: 'Term or definition is empty.',
        });
        return;
      }

      pushCard(ko, uz, idx + 1, rawLine);
    });
  }

  return {
    detectedDelimiter: effectiveDelimiter,
    cards,
    skipped,
    duplicateCount,
    totalLines: rawRows.length,
  };
}

/**
 * Exports a set's cards in Quizlet format (Tab + New line).
 * @param {Array<{ ko: string, uz: string }>} cards
 * @returns {string}
 */
export function exportToQuizletTab(cards) {
  if (!Array.isArray(cards)) return '';
  return cards
    .map((c) => `${String(c.ko ?? '').replace(/\t|\r?\n/g, ' ').trim()}\t${String(c.uz ?? '').replace(/\t|\r?\n/g, ' ').trim()}`)
    .join('\n');
}

/**
 * Escapes a single CSV field (RFC 4180).
 * @param {string} val
 * @returns {string}
 */
function csvEscape(val) {
  const s = String(val ?? '');
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/**
 * Exports a set's cards to RFC-4180 CSV with UTF-8 BOM compatibility.
 * @param {Array<{ ko: string, uz: string, starred?: boolean }>} cards
 * @returns {string}
 */
export function exportToCsv(cards) {
  const header = 'Korean,Uzbek,Starred';
  if (!Array.isArray(cards)) return header;
  const rows = cards.map((c) => [csvEscape(c.ko), csvEscape(c.uz), c.starred ? 'true' : 'false'].join(','));
  return [header, ...rows].join('\n');
}

/**
 * Triggers a client-side file download with zero server round-trips.
 * @param {string} content
 * @param {string} filename
 * @param {string} [mimeType]
 */
export function triggerDownload(content, filename, mimeType = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
