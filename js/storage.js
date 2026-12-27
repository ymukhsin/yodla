/**
 * Yodla — Safe LocalStorage Persistence Module
 * Handles CRUD for sets & cards, settings, JSON full backup/restore,
 * quota-full warnings, and a realistic preloaded sample set on first launch only.
 */

import { createDefaultSrs, normalizeSrs, getLocalDateString } from './srs.js';
import { t } from './i18n.js';

const STORAGE_KEY = 'yodla_data_v1';
const SCHEMA_VERSION = 1;

/**
 * Generates a compact unique ID using crypto.randomUUID when available.
 * @param {string} [prefix]
 * @returns {string}
 */
export function generateId(prefix = 'id') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Default user preferences.
 */
export function getDefaultSettings() {
  return {
    theme: 'system', // 'system' | 'light' | 'dark'
    direction: 'ko-uz', // 'ko-uz' | 'uz-ko' | 'mixed'
    smartGrading: true,
    autoPlayTTS: false,
    slowTTS: false,
    language: 'auto', // 'auto' | 'en' | 'uz'
  };
}

/**
 * Preloaded starter set — created ONCE on very first launch.
 */
function buildStarterSet() {
  const now = new Date().toISOString();
  const pairs = [
    ['안녕하세요', 'salom / assalomu alaykum'],
    ['감사합니다', 'rahmat'],
    ['사과', 'olma'],
    ['물', 'suv'],
    ['학교', 'maktab'],
    ['친구', "do'st"],
    ['집', 'uy'],
    ['책', 'kitob'],
    ['행복하다', "baxtli bo'lmoq"],
    ['먹다', 'yemoq'],
    ['가다', 'bormoq / ketmoq'],
    ['공부하다', "o'qimoq / o'rganmoq"],
  ];

  return {
    id: 'set_topik_starter',
    title: 'TOPIK Core Starter',
    description: "12 ta eng ko'p ishlatiladigan koreyscha-o'zbekcha so'z va iboralar",
    langA: 'ko',
    langB: 'uz',
    createdAt: now,
    updatedAt: now,
    cards: pairs.map(([ko, uz], idx) => ({
      id: `card_starter_${idx + 1}`,
      ko,
      uz,
      starred: idx === 8 || idx === 11,
      srs: createDefaultSrs(),
    })),
  };
}

/**
 * Validates and normalizes a single card object.
 * @param {object} raw
 * @returns {object | null}
 */
export function normalizeCard(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const ko = String(raw.ko ?? '').trim();
  const uz = String(raw.uz ?? '').trim();
  if (!ko && !uz) return null;
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : generateId('card'),
    ko,
    uz,
    starred: Boolean(raw.starred),
    srs: normalizeSrs(raw.srs),
  };
}

/**
 * Validates and normalizes a single set object.
 * @param {object} raw
 * @returns {object | null}
 */
export function normalizeSet(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const title = String(raw.title ?? '').trim() || 'Untitled Set';
  const description = String(raw.description ?? '').trim();
  const cards = Array.isArray(raw.cards)
    ? raw.cards.map(normalizeCard).filter(Boolean)
    : [];
  const now = new Date().toISOString();
  const LANGS = ['ko', 'uz', 'en'];
  const langA = LANGS.includes(raw.langA) ? raw.langA : 'ko';
  const langB = LANGS.includes(raw.langB) && raw.langB !== langA ? raw.langB : 'uz';
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : generateId('set'),
    title,
    description,
    langA,
    langB: langB === langA ? (langA === 'uz' ? 'ko' : 'uz') : langB,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : now,
    cards,
  };
}

/**
 * Validates full application data structure.
 * @param {object} raw
 * @returns {{ version: number, initialized: boolean, settings: object, sets: Array<object> }}
 */
export function validateStore(raw) {
  const defaults = getDefaultSettings();
  const rawSettings = raw && typeof raw.settings === 'object' && raw.settings ? raw.settings : {};
  const settings = {
    theme: ['system', 'light', 'dark'].includes(rawSettings.theme) ? rawSettings.theme : defaults.theme,
    direction: ['ko-uz', 'uz-ko', 'mixed'].includes(rawSettings.direction) ? rawSettings.direction : defaults.direction,
    smartGrading: typeof rawSettings.smartGrading === 'boolean' ? rawSettings.smartGrading : defaults.smartGrading,
    autoPlayTTS: typeof rawSettings.autoPlayTTS === 'boolean' ? rawSettings.autoPlayTTS : defaults.autoPlayTTS,
    slowTTS: typeof rawSettings.slowTTS === 'boolean' ? rawSettings.slowTTS : defaults.slowTTS,
    language: ['auto', 'en', 'uz'].includes(rawSettings.language) ? rawSettings.language : defaults.language,
  };

  const sets = Array.isArray(raw?.sets)
    ? raw.sets.map(normalizeSet).filter(Boolean)
    : [];

  return {
    version: SCHEMA_VERSION,
    initialized: true,
    settings,
    sets,
  };
}

let lastQuotaWarning = null;
let warningCallback = null;

export function onStorageWarning(cb) {
  warningCallback = typeof cb === 'function' ? cb : null;
}

export function getLastQuotaWarning() {
  return lastQuotaWarning;
}

/**
 * Persists store data safely to localStorage, emitting a quota warning if full.
 * @param {object} data
 * @returns {boolean}
 */
export function saveStore(data) {
  try {
    const payload = JSON.stringify(data);
    localStorage.setItem(STORAGE_KEY, payload);
    lastQuotaWarning = null;
    return true;
  } catch (err) {
    const isQuota =
      err?.name === 'QuotaExceededError' ||
      err?.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
      err?.code === 22 ||
      err?.code === 1014;
    const msg = isQuota
      ? t('Storage is full! Please export a JSON backup and delete unused sets.')
      : t('Could not save changes to browser storage.');
    lastQuotaWarning = msg;
    if (warningCallback) warningCallback(msg);
    console.error('[Yodla Storage]', err);
    return false;
  }
}

/**
 * Loads store from localStorage. Seeds starter set on first launch only.
 */
export function loadStore() {
  try {
    const rawStr = localStorage.getItem(STORAGE_KEY);
    if (!rawStr) {
      const fresh = {
        version: SCHEMA_VERSION,
        initialized: true,
        settings: getDefaultSettings(),
        sets: [buildStarterSet()],
      };
      saveStore(fresh);
      return fresh;
    }
    const parsed = JSON.parse(rawStr);
    if (!parsed || typeof parsed !== 'object') {
      throw new Error('Invalid JSON root');
    }
    return validateStore(parsed);
  } catch (err) {
    console.warn('[Yodla Storage] Recovering from unreadable storage:', err);
    const fallback = {
      version: SCHEMA_VERSION,
      initialized: true,
      settings: getDefaultSettings(),
      sets: [buildStarterSet()],
    };
    return fallback;
  }
}

/**
 * Resolves the study prompt/answer direction for a given card.
 * @param {'ko-uz' | 'uz-ko' | 'mixed'} mode
 * @param {number} [seedIndex]
 * @returns {'ko-uz' | 'uz-ko'}
 */
export function resolveDirection(mode, seedIndex = 0) {
  if (mode === 'uz-ko') return 'uz-ko';
  if (mode === 'mixed') return seedIndex % 2 === 0 ? 'ko-uz' : 'uz-ko';
  return 'ko-uz';
}

/**
 * Given a card and resolved direction, returns { prompt, answer, promptLang, answerLang }.
 */
export function getCardSidePair(card, resolvedDir) {
  if (resolvedDir === 'uz-ko') {
    return {
      prompt: card.uz,
      answer: card.ko,
      promptLang: 'uz',
      answerLang: 'ko',
    };
  }
  return {
    prompt: card.ko,
    answer: card.uz,
    promptLang: 'ko',
    answerLang: 'uz',
  };
}

/**
 * Estimates used localStorage bytes for the Settings storage indicator.
 * @returns {{ usedKB: number, percentOf5MB: number }}
 */
export function getStorageUsage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || '';
    const bytes = new Blob([raw]).size;
    const usedKB = Number((bytes / 1024).toFixed(1));
    const percentOf5MB = Math.min(100, Math.round((bytes / (5 * 1024 * 1024)) * 100));
    return { usedKB, percentOf5MB };
  } catch {
    return { usedKB: 0, percentOf5MB: 0 };
  }
}

/**
 * Creates a downloadable JSON backup string.
 * @param {object} store
 * @returns {string}
 */
export function serializeBackup(store) {
  return JSON.stringify(
    {
      app: 'Yodla',
      exportedAt: new Date().toISOString(),
      localDate: getLocalDateString(),
      version: SCHEMA_VERSION,
      settings: store.settings,
      sets: store.sets,
    },
    null,
    2
  );
}

/**
 * Validates and parses a JSON backup file text.
 * @param {string} jsonText
 * @returns {{ ok: true, store: object } | { ok: false, error: string }}
 */
export function parseBackup(jsonText) {
  try {
    const parsed = JSON.parse(jsonText);
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.sets)) {
      return { ok: false, error: t('Invalid backup file: missing "sets" array.') };
    }
    const store = validateStore(parsed);
    return { ok: true, store };
  } catch (err) {
    return { ok: false, error: t('Invalid JSON: {msg}', { msg: err.message }) };
  }
}
