/**
 * Yodla — SM-2 Spaced Repetition Module
 * Tracks ease factor, interval (days), repetition count, lapses, and dueDate.
 *
 * Rating quality scale (q):
 *   1 = Again  (forgot completely -> reset reps, interval 1 day)
 *   3 = Hard   (recalled with difficulty -> shorter interval, slight ease drop)
 *   4 = Good   (recalled smoothly -> standard SM-2: 1 -> 6 -> round(interval * ease))
 *   5 = Easy   (instant recall -> boosted interval, slight ease increase)
 */

export const MIN_EASE = 1.3;
export const DEFAULT_EASE = 2.5;

/**
 * Returns a local date string in YYYY-MM-DD format (no UTC shift bugs).
 * @param {Date} [date]
 * @returns {string}
 */
export function getLocalDateString(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Adds a number of calendar days to a YYYY-MM-DD string (or today).
 * @param {number} days
 * @param {string} [fromDateStr]
 * @returns {string}
 */
export function addDays(days, fromDateStr) {
  let base;
  if (fromDateStr && /^\d{4}-\d{2}-\d{2}$/.test(fromDateStr)) {
    const [y, m, d] = fromDateStr.split('-').map(Number);
    base = new Date(y, m - 1, d);
  } else {
    base = new Date();
  }
  base.setDate(base.getDate() + Math.max(0, Math.round(days)));
  return getLocalDateString(base);
}

/**
 * Creates a fresh default SRS state for a newly added card.
 * @returns {{ ease: number, interval: number, reps: number, lapses: number, dueDate: string, lastReviewed: string | null }}
 */
export function createDefaultSrs() {
  return {
    ease: DEFAULT_EASE,
    interval: 0,
    reps: 0,
    lapses: 0,
    dueDate: getLocalDateString(),
    lastReviewed: null,
  };
}

/**
 * Normalizes an arbitrary SRS object so missing or corrupted fields stay safe.
 * @param {object | undefined} raw
 */
export function normalizeSrs(raw) {
  if (!raw || typeof raw !== 'object') {
    return createDefaultSrs();
  }
  const ease = typeof raw.ease === 'number' && Number.isFinite(raw.ease)
    ? Math.max(MIN_EASE, Number(raw.ease.toFixed(2)))
    : DEFAULT_EASE;
  const interval = typeof raw.interval === 'number' && Number.isFinite(raw.interval) && raw.interval >= 0
    ? Math.round(raw.interval)
    : 0;
  const reps = typeof raw.reps === 'number' && Number.isFinite(raw.reps) && raw.reps >= 0
    ? Math.floor(raw.reps)
    : 0;
  const lapses = typeof raw.lapses === 'number' && Number.isFinite(raw.lapses) && raw.lapses >= 0
    ? Math.floor(raw.lapses)
    : 0;
  const dueDate = typeof raw.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.dueDate)
    ? raw.dueDate
    : getLocalDateString();
  const lastReviewed = typeof raw.lastReviewed === 'string' ? raw.lastReviewed : null;

  return { ease, interval, reps, lapses, dueDate, lastReviewed };
}

/**
 * Calculates the next SM-2 state given current SRS state and quality rating.
 * Does NOT mutate the input object.
 *
 * @param {object} currentSrs
 * @param {1 | 3 | 4 | 5} quality
 * @param {Date} [now]
 * @returns {{ ease: number, interval: number, reps: number, lapses: number, dueDate: string, lastReviewed: string }}
 */
export function reviewCard(currentSrs, quality, now = new Date()) {
  const srs = normalizeSrs(currentSrs);
  const q = Number(quality);
  let { ease, interval, reps, lapses } = srs;

  if (q < 3) {
    // Again (q=1): reset repetition streak and bring card back tomorrow
    reps = 0;
    lapses += 1;
    interval = 1;
    ease = Math.max(MIN_EASE, ease - 0.2);
  } else {
    // Update ease factor using classic SM-2 formula:
    // EF' = EF + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))
    // For q=4, delta is 0.00 -> ease stays 2.5 -> intervals follow 1 -> 6 -> 15!
    const efDelta = 0.1 - (5 - q) * (0.08 + (5 - q) * 0.02);
    ease = Math.max(MIN_EASE, ease + efDelta);

    if (q === 3) {
      // Hard: gentle progression
      if (reps === 0) {
        interval = 1;
      } else if (reps === 1) {
        interval = 4;
      } else {
        interval = Math.max(interval + 1, Math.round(interval * 1.2));
      }
      reps += 1;
    } else if (q === 4) {
      // Good: standard SM-2 progression (1 -> 6 -> Math.round(interval * ease))
      if (reps === 0) {
        interval = 1;
      } else if (reps === 1) {
        interval = 6;
      } else {
        interval = Math.max(interval + 1, Math.round(interval * ease));
      }
      reps += 1;
    } else {
      // Easy (q=5): accelerated progression
      if (reps === 0) {
        interval = 4;
      } else if (reps === 1) {
        interval = 10;
      } else {
        interval = Math.max(interval + 2, Math.round(interval * ease * 1.3));
      }
      reps += 1;
    }
  }

  ease = Number(ease.toFixed(2));
  const todayStr = getLocalDateString(now);
  const dueDate = addDays(interval, todayStr);

  return {
    ease,
    interval,
    reps,
    lapses,
    dueDate,
    lastReviewed: todayStr,
  };
}

/**
 * Formats an interval in days into a compact button label (e.g. "1d", "6d", "1mo").
 * @param {number} days
 * @returns {string}
 */
export function formatInterval(days) {
  if (days <= 0) return 'now';
  if (days === 1) return '1d';
  if (days < 30) return `${days}d`;
  if (days < 365) {
    const months = Math.round((days / 30) * 10) / 10;
    return `${months % 1 === 0 ? months.toFixed(0) : months}mo`;
  }
  const years = Math.round((days / 365) * 10) / 10;
  return `${years % 1 === 0 ? years.toFixed(0) : years}y`;
}

/**
 * Returns preview labels for all 4 SM-2 rating buttons without mutating the card.
 * @param {object} currentSrs
 * @returns {{ again: string, hard: string, good: string, easy: string, intervals: { 1: number, 3: number, 4: number, 5: number } }}
 */
export function getIntervalPreviews(currentSrs) {
  const again = reviewCard(currentSrs, 1).interval;
  const hard = reviewCard(currentSrs, 3).interval;
  const good = reviewCard(currentSrs, 4).interval;
  const easy = reviewCard(currentSrs, 5).interval;
  return {
    again: formatInterval(again),
    hard: formatInterval(hard),
    good: formatInterval(good),
    easy: formatInterval(easy),
    intervals: { 1: again, 3: hard, 4: good, 5: easy },
  };
}

/**
 * Returns true if a card is due today (or overdue / never reviewed).
 * @param {object} card
 * @param {string} [todayStr]
 * @returns {boolean}
 */
export function isCardDue(card, todayStr = getLocalDateString()) {
  const srs = normalizeSrs(card?.srs);
  return srs.dueDate <= todayStr;
}

/**
 * Counts how many cards in a set are due today.
 * @param {Array<object>} cards
 * @param {string} [todayStr]
 * @returns {number}
 */
export function countDueCards(cards, todayStr = getLocalDateString()) {
  if (!Array.isArray(cards)) return 0;
  return cards.reduce((sum, card) => sum + (isCardDue(card, todayStr) ? 1 : 0), 0);
}

/**
 * Computes a simple mastery percentage for a set based on SM-2 repetitions.
 * A card counts as "mastered" once it has >= 2 successful reps or interval >= 6 days.
 * @param {Array<object>} cards
 * @returns {number} integer 0..100
 */
export function calculateMasteryPercent(cards) {
  if (!Array.isArray(cards) || cards.length === 0) return 0;
  const score = cards.reduce((sum, card) => {
    const srs = normalizeSrs(card?.srs);
    if (srs.reps >= 2 || srs.interval >= 6) return sum + 1;
    if (srs.reps === 1) return sum + 0.5;
    return sum;
  }, 0);
  return Math.round((score / cards.length) * 100);
}
