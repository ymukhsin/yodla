/**
 * Yodla — Text-to-Speech (Web Speech API) Module
 * Automatically discovers Korean (ko-KR) and Uzbek (uz / uz-UZ) voices.
 * Never silently reads Uzbek with a broken English voice — only exposes
 * Uzbek audio controls when an actual Uzbek voice is installed in the browser/OS.
 */

let koVoice = null;
let uzVoice = null;
let initialized = false;
const listeners = new Set();

/**
 * Checks whether the current browser supports Web Speech synthesis.
 * @returns {boolean}
 */
export function isTtsSupported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

/**
 * Refreshes discovered Korean and Uzbek voices.
 */
function discoverVoices() {
  if (!isTtsSupported()) return;
  const voices = window.speechSynthesis.getVoices() || [];

  // Prefer ko-KR exact match, then any ko* voice, favoring non-compact/Google/Microsoft natural voices
  const koVoices = voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith('ko'));
  koVoice =
    koVoices.find((v) => v.lang.toLowerCase() === 'ko-kr' && /google|microsoft|natural|yuna|sora|heami/i.test(v.name)) ||
    koVoices.find((v) => v.lang.toLowerCase() === 'ko-kr') ||
    koVoices[0] ||
    null;

  // Strictly check for actual Uzbek voice (uz / uz-UZ / uz-Latn)
  const uzVoices = voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith('uz'));
  uzVoice =
    uzVoices.find((v) => v.lang.toLowerCase() === 'uz-uz') ||
    uzVoices[0] ||
    null;

  for (const cb of listeners) {
    try {
      cb(getVoiceStatus());
    } catch {
      // Ignore listener errors
    }
  }
}

/**
 * Initializes voice discovery and attaches `voiceschanged` listener once.
 * @param {(status: object) => void} [onChange]
 */
export function initTts(onChange) {
  if (typeof onChange === 'function') {
    listeners.add(onChange);
  }
  if (!isTtsSupported()) return;

  if (!initialized) {
    initialized = true;
    discoverVoices();
    if (typeof window.speechSynthesis.addEventListener === 'function') {
      window.speechSynthesis.addEventListener('voiceschanged', discoverVoices);
    } else {
      window.speechSynthesis.onvoiceschanged = discoverVoices;
    }
  } else {
    discoverVoices();
  }
}

/**
 * Returns the availability and names of Korean & Uzbek voices.
 */
export function getVoiceStatus() {
  return {
    supported: isTtsSupported(),
    hasKoreanVoice: Boolean(koVoice),
    koreanVoiceName: koVoice ? `${koVoice.name} (${koVoice.lang})` : 'Browser default (ko-KR)',
    hasUzbekVoice: Boolean(uzVoice),
    uzbekVoiceName: uzVoice ? `${uzVoice.name} (${uzVoice.lang})` : null,
  };
}

/**
 * Cancels any currently playing speech.
 */
export function stopSpeech() {
  if (!isTtsSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore errors in restricted browsers
  }
}

/**
 * Speaks Korean text using the best detected `ko-KR` voice.
 * @param {string} text
 * @param {number} [rate=1.0] - Use 0.75 for slow shadowing
 * @returns {boolean} true if speech started
 */
export function speakKorean(text, rate = 1.0) {
  if (!isTtsSupported() || !text) return false;
  stopSpeech();

  const utterance = new SpeechSynthesisUtterance(String(text).trim());
  utterance.lang = koVoice?.lang || 'ko-KR';
  if (koVoice) utterance.voice = koVoice;
  utterance.rate = Math.max(0.5, Math.min(1.5, Number(rate) || 1.0));
  utterance.pitch = 1.0;

  try {
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

/**
 * Speaks Uzbek text ONLY if a real Uzbek voice exists in the browser/OS.
 * @param {string} text
 * @param {number} [rate=1.0]
 * @returns {boolean} true if speech started, false if no Uzbek voice available
 */
export function speakUzbek(text, rate = 1.0) {
  if (!isTtsSupported() || !uzVoice || !text) return false;
  stopSpeech();

  const utterance = new SpeechSynthesisUtterance(String(text).trim());
  utterance.lang = uzVoice.lang;
  utterance.voice = uzVoice;
  utterance.rate = Math.max(0.5, Math.min(1.5, Number(rate) || 1.0));
  utterance.pitch = 1.0;

  try {
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}
