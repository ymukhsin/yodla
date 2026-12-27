/**
 * Yodla — Smart Grading Module
 * Forgiving typed-answer checker tailored for Korean (Hangul) and Uzbek Latin.
 *
 * Rules:
 * - Unicode NFC normalization, lowercase, trim & collapse spaces
 * - Normalizes ALL Uzbek apostrophe variants (' ‘ ’ ` ʻ ʼ) -> standard '
 * - Strips punctuation (. , ! ? ; : ( ) ")
 * - Accepts any synonym split by /, ;, or , in a multi-meaning answer
 * - Levenshtein typo tolerance (when smartGrading is ON):
 *     * length 1-4: exact match required
 *     * length 5-8: allow 1 typo ("almost")
 *     * length >= 9: allow up to 2 typos ("almost")
 *     * Hangul-only answers: ALWAYS strict (exact match) to avoid confusing 가다 vs 자다
 */

import { t } from './i18n.js';

const APOSTROPHE_REGEX = /[\u2018\u2019\u02BB\u02BC\u0060\u00B4\u2032\uFF07']/g;
const STRIP_PUNCT_REGEX = /[.,!?;:()"“”«»[\]{}—–-]/g;
const HANGUL_REGEX = /[\uAC00-\uD7A3\u3130-\u318F\u1100-\u11FF]/;

/**
 * Returns true if the text contains Hangul characters.
 * @param {string} str
 * @returns {boolean}
 */
export function containsHangul(str) {
  return HANGUL_REGEX.test(str || '');
}

/**
 * Returns true if the text is predominantly Hangul (ignoring spaces/punctuation).
 * @param {string} str
 * @returns {boolean}
 */
export function isHangulOnly(str) {
  const cleaned = String(str || '').replace(/[\s.,!?;:()"'‘’`ʻʼ/-]/g, '');
  if (!cleaned) return false;
  for (const ch of cleaned) {
    if (!HANGUL_REGEX.test(ch)) return false;
  }
  return true;
}

/**
 * Normalizes a single answer or user input for comparison.
 * @param {string} text
 * @returns {string}
 */
export function normalizeText(text) {
  return String(text ?? '')
    .normalize('NFC')
    .toLowerCase()
    .replace(APOSTROPHE_REGEX, "'")
    .replace(STRIP_PUNCT_REGEX, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Splits a multi-meaning target string into individual synonym candidates.
 * Handles `/`, `;`, and `,` separators while keeping parenthetical notes flexible.
 * @param {string} target
 * @returns {string[]}
 */
export function splitSynonyms(target) {
  const raw = String(target ?? '').normalize('NFC').trim();
  if (!raw) return [];

  // Split by /, ;, or ,
  const parts = raw
    .split(/[\/;,]/)
    .map((part) => part.trim())
    .filter(Boolean);

  const candidates = new Set();
  for (const part of parts) {
    const norm = normalizeText(part);
    if (norm) candidates.add(norm);

    // Also allow the version with parenthetical hints removed, e.g. "bormoq (transport)" -> "bormoq"
    const withoutParens = part.replace(/\([^)]*\)/g, ' ');
    const normNoParens = normalizeText(withoutParens);
    if (normNoParens) candidates.add(normNoParens);
  }

  // Always include the full normalized phrase too (in case user typed the whole thing)
  const fullNorm = normalizeText(raw);
  if (fullNorm) candidates.add(fullNorm);

  return Array.from(candidates);
}

/**
 * Computes Levenshtein edit distance between two strings (memory-efficient O(min(m,n))).
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
export function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  let s1 = a;
  let s2 = b;
  if (s1.length > s2.length) {
    s1 = b;
    s2 = a;
  }

  const prev = new Array(s1.length + 1);
  const curr = new Array(s1.length + 1);
  for (let i = 0; i <= s1.length; i++) prev[i] = i;

  for (let j = 1; j <= s2.length; j++) {
    curr[0] = j;
    for (let i = 1; i <= s1.length; i++) {
      const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
      curr[i] = Math.min(
        curr[i - 1] + 1,      // insertion
        prev[i] + 1,          // deletion
        prev[i - 1] + cost    // substitution
      );
    }
    for (let i = 0; i <= s1.length; i++) prev[i] = curr[i];
  }

  return prev[s1.length];
}

/**
 * Maximum allowed Levenshtein distance for a given normalized answer.
 * Strict for short words (1-4 chars) and Hangul-only answers.
 * @param {string} normalizedCandidate
 * @returns {number}
 */
export function getTypoTolerance(normalizedCandidate) {
  if (!normalizedCandidate) return 0;
  if (isHangulOnly(normalizedCandidate)) return 0;
  const len = normalizedCandidate.length;
  if (len <= 4) return 0;
  if (len <= 8) return 1;
  return 2;
}

/**
 * Grades a typed user answer against the expected target text.
 *
 * @param {string} userInput
 * @param {string} expected
 * @param {{ smartGrading?: boolean }} [options]
 * @returns {{
 *   isCorrect: boolean,
 *   status: 'exact' | 'almost' | 'wrong',
 *   distance: number,
 *   matchedCandidate: string,
 *   message: string
 * }}
 */
export function gradeAnswer(userInput, expected, options = {}) {
  const smartGrading = options.smartGrading !== false;
  const normInput = normalizeText(userInput);

  if (!normInput) {
    return {
      isCorrect: false,
      status: 'wrong',
      distance: expected ? expected.length : 0,
      matchedCandidate: expected,
      message: t('No answer entered.'),
    };
  }

  const candidates = splitSynonyms(expected);
  if (candidates.length === 0) {
    return {
      isCorrect: false,
      status: 'wrong',
      distance: 0,
      matchedCandidate: expected,
      message: t('Expected answer is empty.'),
    };
  }

  // 1. Check exact match against any normalized synonym
  for (const candidate of candidates) {
    if (normInput === candidate) {
      return {
        isCorrect: true,
        status: 'exact',
        distance: 0,
        matchedCandidate: candidate,
        message: t('Correct!'),
      };
    }
  }

  // 2. If smart grading is off, stop here (strict exact match only)
  if (!smartGrading) {
    return {
      isCorrect: false,
      status: 'wrong',
      distance: levenshtein(normInput, candidates[0]),
      matchedCandidate: expected,
      message: t('Incorrect (strict mode). Expected: {e}', { e: expected }),
    };
  }

  // 3. Check Levenshtein fuzzy match against each synonym
  let bestDistance = Infinity;
  let bestCandidate = candidates[0];
  let bestAllowed = 0;

  for (const candidate of candidates) {
    const allowed = getTypoTolerance(candidate);
    const dist = levenshtein(normInput, candidate);
    if (dist < bestDistance) {
      bestDistance = dist;
      bestCandidate = candidate;
      bestAllowed = allowed;
    }
    if (allowed > 0 && dist <= allowed) {
      return {
        isCorrect: true,
        status: 'almost',
        distance: dist,
        matchedCandidate: candidate,
        message: t('Almost right (typo accepted). Exact spelling: {e}', { e: expected }),
      };
    }
  }

  return {
    isCorrect: false,
    status: 'wrong',
    distance: bestDistance === Infinity ? 0 : bestDistance,
    matchedCandidate: bestCandidate,
    message: bestAllowed === 0 && isHangulOnly(expected)
      ? t('Incorrect (Hangul requires an exact match). Expected: {e}', { e: expected })
      : t('Incorrect. Expected: {e}', { e: expected }),
  };
}
