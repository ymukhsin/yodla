/**
 * Yodla — Text-to-Speech (Web Speech API) Module
 * Discovers Korean (ko-KR), English (en-*) and Uzbek (uz / uz-UZ) voices.
 * Never silently reads Uzbek with a wrong-language voice — Uzbek audio controls
 * only appear when an actual Uzbek voice is installed in the browser/OS.
 */

const voiceByLang = { ko: null, uz: null, en: null };
let initialized = false;
const listeners = new Set();

/**
 * Checks whether the current browser supports Web Speech synthesis.
 * @returns {boolean}
 */
export function isTtsSupported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

function pickVoice(voices, lang) {
  const list = voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith(lang));
  if (list.length === 0) return null;
  if (lang === 'ko') {
    return (
      list.find((v) => v.lang.toLowerCase() === 'ko-kr' && /google|microsoft|natural|yuna|sora|heami/i.test(v.name)) ||
      list.find((v) => v.lang.toLowerCase() === 'ko-kr') ||
      list[0]
    );
  }
  if (lang === 'en') {
    return (
      list.find((v) => v.lang.toLowerCase() === 'en-gb' && /google|microsoft|natural|ryan|sonia|libby/i.test(v.name)) ||
      list.find((v) => v.lang.toLowerCase() === 'en-us' && /google|microsoft|natural|aria|guy|jenny/i.test(v.name)) ||
      list.find((v) => v.lang.toLowerCase().startsWith('en')) ||
      list[0]
    );
  }
  // uz: strict, exact uz-UZ first
  return list.find((v) => v.lang.toLowerCase() === 'uz-uz') || list[0];
}

/**
 * Refreshes discovered voices.
 */
function discoverVoices() {
  if (!isTtsSupported()) return;
  const voices = window.speechSynthesis.getVoices() || [];
  for (const lang of Object.keys(voiceByLang)) {
    voiceByLang[lang] = pickVoice(voices, lang);
  }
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
 * Voice availability per base language code.
 * ko / en fall back to the browser's default voice for that language tag,
 * uz requires a real installed Uzbek voice.
 */
export function getVoiceStatus() {
  const supported = isTtsSupported();
  return {
    supported,
    voices: {
      ko: {
        has: supported,
        name: voiceByLang.ko ? `${voiceByLang.ko.name} (${voiceByLang.ko.lang})` : null,
        installed: Boolean(voiceByLang.ko),
      },
      en: {
        has: supported && Boolean(voiceByLang.en),
        name: voiceByLang.en ? `${voiceByLang.en.name} (${voiceByLang.en.lang})` : null,
        installed: Boolean(voiceByLang.en),
      },
      uz: {
        has: supported && Boolean(voiceByLang.uz),
        name: voiceByLang.uz ? `${voiceByLang.uz.name} (${voiceByLang.uz.lang})` : null,
        installed: Boolean(voiceByLang.uz),
      },
    },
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
 * Speaks `text` in a base language code ('ko' | 'en' | 'uz').
 * @param {string} text
 * @param {'ko'|'en'|'uz'} lang
 * @param {number} [rate=1.0] - Use 0.75 for slow shadowing
 * @returns {boolean} true if speech started
 */
export function speak(text, lang, rate = 1.0) {
  if (!isTtsSupported() || !text) return false;
  const voice = voiceByLang[lang];
  if (lang === 'uz' && !voice) return false;
  if (lang !== 'ko' && lang !== 'en' && lang !== 'uz') return false;

  stopSpeech();
  const utterance = new SpeechSynthesisUtterance(String(text).trim());
  utterance.lang = voice?.lang || (lang === 'en' ? 'en-US' : 'ko-KR');
  if (voice) utterance.voice = voice;
  utterance.rate = Math.max(0.5, Math.min(1.5, Number(rate) || 1.0));
  utterance.pitch = 1.0;

  try {
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

/** Speaks Korean text using the best detected `ko-KR` voice. */
export function speakKorean(text, rate = 1.0) {
  return speak(text, 'ko', rate);
}

/** Speaks Uzbek text ONLY if a real Uzbek voice exists in the browser/OS. */
export function speakUzbek(text, rate = 1.0) {
  return speak(text, 'uz', rate);
}
