/**
 * Yodla — Main Application Entry & View Router
 * Ties together Storage, SRS, Smart Grading, TTS, Bulk Importer/Exporter,
 * and the 3 study engines (Flashcards, Learn, Test).
 */

import {
  loadStore,
  saveStore,
  generateId,
  onStorageWarning,
  getStorageUsage,
  serializeBackup,
  parseBackup,
} from './storage.js';
import { createDefaultSrs, countDueCards, calculateMasteryPercent } from './srs.js';
import {
  parseBulkInput,
  exportToQuizletTab,
  exportToCsv,
  triggerDownload,
} from './importer.js';
import { initTts, getVoiceStatus, speak, stopSpeech } from './tts.js';
import { t, getLang, setLang, applyI18n, langName, langCode } from './i18n.js';
import { encodeShare, decodeShare } from './share.js';
import {
  createFlashcardsController,
  createLearnController,
  createTestController,
  esc,
} from './study.js';

const PREVIEW_CAP = 50;

/** "1 card" / "2 cards" — Uzbek has no plural suffix after numbers: "1 karta" / "12 karta". */
const cardCountLabel = (n) => {
  const en = `${n} card${n === 1 ? '' : 's'}`;
  return getLang() === 'uz' ? t('{n} cards', { n }) : en;
};

/** Language pairs offered in the set editor: [side A (term), side B (definition)] */
const LANG_PAIRS = [
  ['ko', 'uz'],
  ['uz', 'ko'],
  ['en', 'uz'],
  ['uz', 'en'],
  ['ko', 'en'],
  ['en', 'ko'],
];

/** Placeholder text for the add-card inputs, per base language. */
const LANG_PLACEHOLDER = { ko: '한국어 (Korean)', uz: "O'zbekcha (Uzbek)", en: 'English' };

/** Languages of the active set (falls back to the first set, then KO/UZ). */
function activeLangs() {
  const s = getActiveSet() || state.store.sets[0];
  return { a: s?.langA || 'ko', b: s?.langB || 'uz' };
}

/** Rewrites every direction pill from the current set's language pair. */
function updateDirectionLabels() {
  const { a, b } = activeLangs();
  document.querySelectorAll('.dir-pill').forEach((btn) => {
    if (btn.dataset.dir === 'ko-uz') btn.textContent = `${langCode(a)} → ${langCode(b)}`;
    else if (btn.dataset.dir === 'uz-ko') btn.textContent = `${langCode(b)} → ${langCode(a)}`;
    else btn.textContent = t('Mixed');
  });
}

/** Resolves the stored language preference (auto → browser language). */
function resolveLanguage() {
  const pref = state.store.settings.language;
  if (pref === 'en' || pref === 'uz') return pref;
  const nav = (typeof navigator !== 'undefined' && navigator.language ? navigator.language : 'en').toLowerCase();
  return nav.startsWith('uz') ? 'uz' : 'en';
}

/** Applies the active UI language to <html lang>, title and static markup. */
function applyLanguage() {
  const lang = setLang(resolveLanguage());
  document.documentElement.lang = lang;
  document.title = t('Yodla — Korean ↔ Uzbek Flashcards & Quiz');
  applyI18n();
  updateDirectionLabels();
}

const state = {
  store: loadStore(),
  currentView: 'home',
  activeSetId: null,
  lastDeletedSet: null,
  importPreview: null,
  importSwap: false,
  importShowAll: false,
};

// Controllers initialized after DOM is ready
let flashcardsCtrl;
let learnCtrl;
let testCtrl;
let toastTimer = null;

function persist() {
  saveStore(state.store);
}

function getActiveSet() {
  return state.store.sets.find((s) => s.id === state.activeSetId) || null;
}

/* ============================================================================
   UI HELPERS (Theme, Toast, View Router, Direction Sync)
   ========================================================================== */

function applyTheme(theme) {
  const root = document.documentElement;
  if (theme === 'light' || theme === 'dark') {
    root.setAttribute('data-theme', theme);
  } else {
    root.removeAttribute('data-theme');
  }
  const icon = document.getElementById('theme-toggle-icon');
  if (icon) {
    icon.textContent = theme === 'dark' ? '☾' : theme === 'light' ? '☀' : '◐';
  }
}

function showToast(message, actionLabel = null, onAction = null) {
  const toast = document.getElementById('toast');
  const textEl = document.getElementById('toast-text');
  const actionBtn = document.getElementById('toast-action-btn');

  textEl.textContent = message;
  toast.classList.remove('hidden');

  if (actionLabel && typeof onAction === 'function') {
    actionBtn.textContent = actionLabel;
    actionBtn.classList.remove('hidden');
    actionBtn.onclick = () => {
      onAction();
      toast.classList.add('hidden');
    };
  } else {
    actionBtn.classList.add('hidden');
    actionBtn.onclick = null;
  }

  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.add('hidden');
  }, actionLabel ? 5500 : 2800);
}

function syncDirectionPills() {
  updateDirectionLabels();
  const dir = state.store.settings.direction;
  document.querySelectorAll('.dir-pill').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.dir === dir);
    btn.setAttribute('aria-pressed', btn.dataset.dir === dir ? 'true' : 'false');
  });
}

function navigate(viewName, setId = state.activeSetId) {
  stopSpeech();
  state.currentView = viewName;
  if (setId !== undefined) state.activeSetId = setId;

  document.querySelectorAll('.view').forEach((el) => el.classList.add('hidden'));
  const target = document.getElementById(`view-${viewName}`);
  if (target) target.classList.remove('hidden');

  syncDirectionPills();

  switch (viewName) {
    case 'home':
      renderHome();
      break;
    case 'set':
      if (!getActiveSet()) {
        navigate('home');
        return;
      }
      renderSetDetail();
      break;
    case 'import':
      renderImportView();
      break;
    case 'flashcards':
      if (!getActiveSet()) return navigate('home');
      flashcardsCtrl.open();
      break;
    case 'learn':
      if (!getActiveSet()) return navigate('home');
      learnCtrl.open();
      break;
    case 'test':
      if (!getActiveSet()) return navigate('home');
      testCtrl.open();
      break;
    case 'settings':
      renderSettings();
      break;
    default:
      renderHome();
  }

  window.scrollTo({ top: 0, behavior: 'instant' });
}

/* ============================================================================
   VIEW 1: HOME / SET LIBRARY
   ========================================================================== */

function renderHome() {
  const query = (document.getElementById('set-search-input').value || '').trim().toLowerCase();
  const listEl = document.getElementById('set-list');
  const emptyEl = document.getElementById('empty-library');

  const filtered = state.store.sets.filter((s) => {
    if (!query) return true;
    if (s.title.toLowerCase().includes(query) || s.description.toLowerCase().includes(query)) {
      return true;
    }
    return s.cards.some(
      (c) => c.ko.toLowerCase().includes(query) || c.uz.toLowerCase().includes(query)
    );
  });

  if (filtered.length === 0) {
    listEl.innerHTML = '';
    emptyEl.classList.remove('hidden');
    return;
  }

  emptyEl.classList.add('hidden');
  listEl.innerHTML = filtered
    .map((s) => {
      const total = s.cards.length;
      const starred = s.cards.filter((c) => c.starred).length;
      const due = countDueCards(s.cards);
      const mastery = calculateMasteryPercent(s.cards);

      return `
        <button type="button" class="set-card" data-open-set="${esc(s.id)}">
          <h2 class="set-card-title">${esc(s.title)}</h2>
          ${s.description ? `<p class="set-card-desc">${esc(s.description)}</p>` : ''}
          <div class="badge-row">
            <span class="badge">${cardCountLabel(total)}</span>
            ${due > 0 ? `<span class="badge badge-amber">${t('{n} due', { n: due })}</span>` : `<span class="badge badge-emerald">${t('All caught up')}</span>`}
            ${starred > 0 ? `<span class="badge badge-primary">★ ${starred}</span>` : ''}
            <span class="badge">${t('{n}% mastery', { n: mastery })}</span>
          </div>
          <div class="mini-progress" aria-label="${t('Mastery {n}%', { n: mastery })}">
            <div class="mini-progress-bar" style="width:${mastery}%"></div>
          </div>
        </button>
      `;
    })
    .join('');

  listEl.querySelectorAll('[data-open-set]').forEach((btn) => {
    btn.addEventListener('click', () => navigate('set', btn.dataset.openSet));
  });
}

/* ============================================================================
   VIEW 2: SET DETAIL & CARD EDITOR
   ========================================================================== */

function renderSetDetail() {
  const activeSet = getActiveSet();
  if (!activeSet) return;

  document.getElementById('set-title-input').value = activeSet.title;
  document.getElementById('set-desc-input').value = activeSet.description;
  document.getElementById('set-card-count').textContent = String(activeSet.cards.length);

  // Language pair selector
  const langSel = document.getElementById('set-lang-select');
  if (langSel) {
    langSel.innerHTML = LANG_PAIRS.map(
      ([a, b]) => `<option value="${a}:${b}">${langName(a)} → ${langName(b)}</option>`
    ).join('');
    langSel.value = `${activeSet.langA || 'ko'}:${activeSet.langB || 'uz'}`;
  }

  // Add-card placeholders follow the set's languages
  const addKo = document.getElementById('new-card-ko');
  const addUz = document.getElementById('new-card-uz');
  if (addKo && addUz) {
    addKo.placeholder = LANG_PLACEHOLDER[activeSet.langA] || LANG_PLACEHOLDER.ko;
    addUz.placeholder = LANG_PLACEHOLDER[activeSet.langB] || LANG_PLACEHOLDER.uz;
    addKo.classList.toggle('hangul', activeSet.langA === 'ko');
    addUz.classList.toggle('hangul', activeSet.langB === 'ko');
  }

  const due = countDueCards(activeSet.cards);
  const starred = activeSet.cards.filter((c) => c.starred).length;
  const mastery = calculateMasteryPercent(activeSet.cards);

  document.getElementById('set-stats-row').innerHTML = `
    <span class="badge">${cardCountLabel(activeSet.cards.length)}</span>
    <span class="badge ${due > 0 ? 'badge-amber' : 'badge-emerald'}">${t('{n} due today', { n: due })}</span>
    <span class="badge badge-primary">${t('★ {n} starred', { n: starred })}</span>
    <span class="badge">${t('{n}% mastered', { n: mastery })}</span>
  `;

  const starredOnly = document.getElementById('editor-starred-only').checked;
  const cardsToShow = starredOnly ? activeSet.cards.filter((c) => c.starred) : activeSet.cards;
  const listEl = document.getElementById('card-editor-list');

  if (cardsToShow.length === 0) {
    listEl.innerHTML = `<div class="card empty-state"><p class="muted">${starredOnly ? t('No starred cards yet.') : t('Add your first card above or use Bulk Import.')}</p></div>`;
    return;
  }

  const hasTts = getVoiceStatus().supported;
  listEl.innerHTML = cardsToShow
    .map(
      (c) => `
      <div class="editor-row" data-card-id="${esc(c.id)}">
        <input type="text" class="input ${activeSet.langA === 'ko' ? 'hangul' : ''} edit-ko" value="${esc(c.ko)}" aria-label="${t('Term')}" />
        <input type="text" class="input ${activeSet.langB === 'ko' ? 'hangul' : ''} edit-uz" value="${esc(c.uz)}" aria-label="${t('Meaning')}" />
        <div class="editor-row-actions">
          ${hasTts ? `<button type="button" class="icon-pill btn-speak-ko" title="${t('Listen')}">🔊</button>` : ''}
          <button type="button" class="icon-pill star-btn ${c.starred ? 'starred' : ''}" title="${t('Star card')}">${c.starred ? '★' : '☆'}</button>
          <button type="button" class="icon-pill text-danger btn-del-card" title="${t('Delete card')}">✕</button>
        </div>
      </div>`
    )
    .join('');

  listEl.querySelectorAll('.editor-row').forEach((row) => {
    const cardId = row.dataset.cardId;
    const card = activeSet.cards.find((c) => c.id === cardId);
    if (!card) return;

    row.querySelector('.edit-ko').addEventListener('change', (e) => {
      card.ko = e.target.value.trim();
      activeSet.updatedAt = new Date().toISOString();
      persist();
    });
    row.querySelector('.edit-uz').addEventListener('change', (e) => {
      card.uz = e.target.value.trim();
      activeSet.updatedAt = new Date().toISOString();
      persist();
    });
    row.querySelector('.btn-speak-ko')?.addEventListener('click', () => {
      speak(card.ko, activeSet.langA || 'ko', state.store.settings.slowTTS ? 0.75 : 1.0);
    });
    row.querySelector('.star-btn').addEventListener('click', () => {
      card.starred = !card.starred;
      persist();
      renderSetDetail();
    });
    row.querySelector('.btn-del-card').addEventListener('click', () => {
      activeSet.cards = activeSet.cards.filter((c) => c.id !== cardId);
      activeSet.updatedAt = new Date().toISOString();
      persist();
      renderSetDetail();
      showToast(t('Card deleted'));
    });
  });
}

/* ============================================================================
   VIEW 3: SMART BULK IMPORT & EXPORT
   ========================================================================== */

function populateSetDropdowns() {
  const targetSelect = document.getElementById('import-target-select');
  const exportSelect = document.getElementById('export-set-select');

  const optionsHtml = state.store.sets
    .map((s) => `<option value="${esc(s.id)}">${esc(s.title)} (${s.cards.length})</option>`)
    .join('');

  targetSelect.innerHTML = `<option value="__new__">${t('+ Create new set')}</option>${optionsHtml}`;
  if (state.activeSetId && state.store.sets.some((s) => s.id === state.activeSetId)) {
    targetSelect.value = state.activeSetId;
  }
  document.getElementById('import-new-title').style.display =
    targetSelect.value === '__new__' ? '' : 'none';

  exportSelect.innerHTML = optionsHtml || `<option value="">${t('No sets')}</option>`;
  if (state.activeSetId && state.store.sets.some((s) => s.id === state.activeSetId)) {
    exportSelect.value = state.activeSetId;
  }
  updateExportPreview();
}

function updateExportPreview() {
  const id = document.getElementById('export-set-select').value;
  const set = state.store.sets.find((s) => s.id === id);
  const preview = document.getElementById('export-preview-text');
  preview.value = set ? exportToQuizletTab(set.cards) : '';
}

function renderImportView() {
  populateSetDropdowns();
  recomputeImportPreview();
}

function recomputeImportPreview() {
  const raw = document.getElementById('import-textarea').value;
  const delimiter = document.getElementById('import-delimiter').value;
  const customDelimiter = document.getElementById('import-custom-delimiter').value;
  const rowSeparator = document.getElementById('import-row-sep').value;
  const stripNumbering = document.getElementById('import-strip-num').checked;
  const targetId = document.getElementById('import-target-select').value;
  const existingSet = targetId !== '__new__' ? state.store.sets.find((s) => s.id === targetId) : null;

  document.getElementById('custom-delim-wrap').style.display =
    delimiter === 'custom' ? '' : 'none';

  const result = parseBulkInput(raw, {
    delimiter,
    customDelimiter,
    rowSeparator,
    stripNumbering,
    swapColumns: state.importSwap,
    existingCards: existingSet ? existingSet.cards : [],
  });

  state.importPreview = result;
  state.importShowAll = false;
  renderImportPreviewTable();
}

function renderImportPreviewTable() {
  const cardEl = document.getElementById('import-preview-card');
  const res = state.importPreview;
  if (!res || (res.cards.length === 0 && res.skipped.length === 0)) {
    cardEl.classList.add('hidden');
    return;
  }
  cardEl.classList.remove('hidden');

  const skipDupes = document.getElementById('import-skip-dupes').checked;
  const willImport = res.cards.filter((c) => !(skipDupes && c.isDuplicate)).length;

  document.getElementById('import-summary-text').textContent = t(
    'Detected: {d} · Parsed: {n} · Duplicates: {x} · Skipped lines: {y} · Ready to import: {z}',
    {
      d: res.detectedDelimiter,
      n: cardCountLabel(res.cards.length),
      x: res.duplicateCount,
      y: res.skipped.length,
      z: willImport,
    }
  );

  document.getElementById('btn-commit-import').textContent = t('Import {n}', {
    n: cardCountLabel(willImport),
  });
  document.getElementById('btn-commit-import').disabled = willImport === 0;

  const skippedBox = document.getElementById('import-skipped-box');
  if (res.skipped.length > 0) {
    skippedBox.classList.remove('hidden');
    skippedBox.innerHTML =
      `<strong>${esc(t('Malformed / Skipped ({n}):', { n: res.skipped.length }))}</strong><br/>` +
      res.skipped
        .slice(0, 20)
        .map((s) => `${esc(t('Line {n}:', { n: s.lineNum }))} <code>${esc(s.raw)}</code> — ${esc(s.reason)}`)
        .join('<br/>') +
      (res.skipped.length > 20 ? `<br/>${esc(t('…and {n} more', { n: res.skipped.length - 20 }))}` : '');
  } else {
    skippedBox.classList.add('hidden');
  }

  // Column headers + swap button follow the target set's language pair
  const targetId = document.getElementById('import-target-select').value;
  const targetSet = state.store.sets.find((s) => s.id === targetId);
  const pair = targetSet
    ? { a: targetSet.langA || 'ko', b: targetSet.langB || 'uz' }
    : { a: 'ko', b: 'uz' };
  const thA = document.getElementById('import-th-a');
  const thB = document.getElementById('import-th-b');
  if (thA) thA.textContent = `${langName(pair.a)} (${langCode(pair.a)})`;
  if (thB) thB.textContent = `${langName(pair.b)} (${langCode(pair.b)})`;
  const swapBtn = document.getElementById('btn-swap-columns');
  if (swapBtn) swapBtn.textContent = t('⇄ Swap {a} ↔ {b}', { a: langCode(pair.a), b: langCode(pair.b) });

  const tbody = document.getElementById('import-preview-tbody');
  const rows = state.importShowAll ? res.cards : res.cards.slice(0, PREVIEW_CAP);

  tbody.innerHTML = rows
    .map(
      (c, i) => `
      <tr data-idx="${i}">
        <td class="muted">${i + 1}</td>
        <td><input type="text" class="inline-cell-input hangul prev-ko" value="${esc(c.ko)}" /></td>
        <td><input type="text" class="inline-cell-input prev-uz" value="${esc(c.uz)}" /></td>
        <td>${c.isDuplicate ? `<span class="badge badge-amber">${skipDupes ? t('Skip dupe') : t('Duplicate')}</span>` : `<span class="badge badge-emerald">${t('Ready')}</span>`}</td>
        <td><button type="button" class="icon-pill text-danger prev-del" title="${t('Remove row')}">✕</button></td>
      </tr>`
    )
    .join('');

  tbody.querySelectorAll('tr').forEach((tr) => {
    const idx = Number(tr.dataset.idx);
    tr.querySelector('.prev-ko').addEventListener('change', (e) => {
      state.importPreview.cards[idx].ko = e.target.value.trim();
    });
    tr.querySelector('.prev-uz').addEventListener('change', (e) => {
      state.importPreview.cards[idx].uz = e.target.value.trim();
    });
    tr.querySelector('.prev-del').addEventListener('click', () => {
      state.importPreview.cards.splice(idx, 1);
      renderImportPreviewTable();
    });
  });

  const showAllBtn = document.getElementById('btn-show-all-preview');
  if (res.cards.length > PREVIEW_CAP && !state.importShowAll) {
    showAllBtn.classList.remove('hidden');
    showAllBtn.textContent = t('Show all {n} rows', { n: res.cards.length });
  } else {
    showAllBtn.classList.add('hidden');
  }
}

/* ============================================================================
   VIEW 7: SETTINGS & BACKUP
   ========================================================================== */

function renderSettings() {
  const s = state.store.settings;
  document.getElementById('setting-language').value = s.language;
  document.getElementById('setting-theme').value = s.theme;
  document.getElementById('setting-smart-grading').checked = s.smartGrading;
  document.getElementById('setting-autoplay-tts').checked = s.autoPlayTTS;
  document.getElementById('setting-slow-tts').checked = s.slowTTS;

  const voice = getVoiceStatus();
  const statusEl = document.getElementById('tts-status-text');
  if (!voice.supported) {
    statusEl.textContent = t('Web Speech API is not supported in this browser.');
  } else {
    statusEl.textContent = ['ko', 'en', 'uz']
      .map((code) => {
        const entry = voice.voices[code];
        return `${langName(code)}: ${entry.has ? entry.name || t('Browser default') : t('No voice')}`;
      })
      .join(' · ');
  }

  const testBtn = document.getElementById('btn-test-ko-voice');
  if (testBtn) testBtn.textContent = t('Test {lang} 🔊', { lang: langCode(activeLangs().a) });

  const usage = getStorageUsage();
  document.getElementById('storage-usage-text').textContent = t(
    'Storage used: {kb} KB (~{p}% of typical 5 MB browser quota)',
    { kb: usage.usedKB, p: usage.percentOf5MB }
  );
}

/* ============================================================================
   MODALS
   ========================================================================== */

function openNewSetModal() {
  const modal = document.getElementById('modal-new-set');
  modal.classList.remove('hidden');
  const titleInput = document.getElementById('modal-set-title');
  titleInput.value = '';
  document.getElementById('modal-set-desc').value = '';
  setTimeout(() => titleInput.focus(), 20);
}

function closeNewSetModal() {
  document.getElementById('modal-new-set').classList.add('hidden');
}

/* ============================================================================
   BOOTSTRAP & EVENT WIRING
   ========================================================================== */

function init() {
  applyTheme(state.store.settings.theme);
  applyLanguage();

  onStorageWarning((msg) => {
    const warn = document.getElementById('storage-warning');
    warn.textContent = msg;
    warn.classList.remove('hidden');
  });

  initTts(() => {
    if (state.currentView === 'settings') renderSettings();
    if (state.currentView === 'flashcards') flashcardsCtrl.refresh();
  });

  flashcardsCtrl = createFlashcardsController({
    getActiveSet,
    getSettings: () => state.store.settings,
    onSave: persist,
    onToast: showToast,
  });

  learnCtrl = createLearnController({
    getActiveSet,
    getSettings: () => state.store.settings,
    onSave: persist,
  });

  testCtrl = createTestController({
    getActiveSet,
    getSettings: () => state.store.settings,
    onToast: showToast,
  });

  // Top nav
  document.getElementById('nav-home-brand').addEventListener('click', () => navigate('home'));
  document.getElementById('nav-import-btn').addEventListener('click', () => navigate('import'));
  document.getElementById('nav-settings-btn').addEventListener('click', () => navigate('settings'));

  document.getElementById('theme-toggle-btn').addEventListener('click', () => {
    const curr = state.store.settings.theme;
    const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
    let next;
    if (curr === 'system') next = prefersDark ? 'light' : 'dark';
    else next = curr === 'dark' ? 'light' : 'dark';
    state.store.settings.theme = next;
    applyTheme(next);
    persist();
  });

  // Declarative back navigation
  document.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.nav));
  });

  // Global direction pills
  document.querySelectorAll('.dir-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.store.settings.direction = btn.dataset.dir;
      persist();
      syncDirectionPills();
      if (state.currentView === 'flashcards') flashcardsCtrl.refresh();
      if (state.currentView === 'learn') learnCtrl.open();
    });
  });

  // Home events
  document.getElementById('set-search-input').addEventListener('input', renderHome);
  document.getElementById('btn-new-set').addEventListener('click', openNewSetModal);
  document.getElementById('btn-empty-new').addEventListener('click', openNewSetModal);
  document.getElementById('btn-home-import').addEventListener('click', () => navigate('import'));
  document.getElementById('btn-empty-import').addEventListener('click', () => navigate('import'));

  // Modal events
  document.getElementById('modal-close-btn').addEventListener('click', closeNewSetModal);
  document.getElementById('modal-cancel-btn').addEventListener('click', closeNewSetModal);
  document.getElementById('new-set-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const title = document.getElementById('modal-set-title').value.trim();
    const description = document.getElementById('modal-set-desc').value.trim();
    if (!title) return;
    const now = new Date().toISOString();
    const newSet = {
      id: generateId('set'),
      title,
      description,
      createdAt: now,
      updatedAt: now,
      cards: [],
    };
    state.store.sets.unshift(newSet);
    persist();
    closeNewSetModal();
    navigate('set', newSet.id);
    showToast(t('Created "{title}"', { title }));
  });

  // Set detail events
  document.getElementById('set-title-input').addEventListener('change', (e) => {
    const s = getActiveSet();
    if (!s) return;
    s.title = e.target.value.trim() || t('Untitled Set');
    s.updatedAt = new Date().toISOString();
    persist();
  });
  document.getElementById('set-desc-input').addEventListener('change', (e) => {
    const s = getActiveSet();
    if (!s) return;
    s.description = e.target.value.trim();
    s.updatedAt = new Date().toISOString();
    persist();
  });
  document.getElementById('editor-starred-only').addEventListener('change', renderSetDetail);

  document.getElementById('add-card-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const s = getActiveSet();
    if (!s) return;
    const koEl = document.getElementById('new-card-ko');
    const uzEl = document.getElementById('new-card-uz');
    const ko = koEl.value.trim();
    const uz = uzEl.value.trim();
    if (!ko || !uz) return;
    s.cards.push({ id: generateId('card'), ko, uz, starred: false, srs: createDefaultSrs() });
    s.updatedAt = new Date().toISOString();
    koEl.value = '';
    uzEl.value = '';
    koEl.focus();
    persist();
    renderSetDetail();
    showToast(t('Card added'));
  });

  document.getElementById('launch-flashcards').addEventListener('click', () => navigate('flashcards'));
  document.getElementById('launch-learn').addEventListener('click', () => navigate('learn'));
  document.getElementById('launch-test').addEventListener('click', () => navigate('test'));

  document.getElementById('btn-set-import').addEventListener('click', () => {
    navigate('import');
    document.querySelector('[data-import-tab="import"]').click();
  });
  document.getElementById('btn-set-export').addEventListener('click', () => {
    navigate('import');
    document.querySelector('[data-import-tab="export"]').click();
  });

  document.getElementById('btn-set-delete').addEventListener('click', () => {
    const s = getActiveSet();
    if (!s) return;
    const idx = state.store.sets.findIndex((item) => item.id === s.id);
    if (idx === -1) return;
    state.lastDeletedSet = { set: s, idx };
    state.store.sets.splice(idx, 1);
    persist();
    navigate('home');
    showToast(t('Deleted "{title}"', { title: s.title }), t('Undo'), () => {
      if (!state.lastDeletedSet) return;
      state.store.sets.splice(state.lastDeletedSet.idx, 0, state.lastDeletedSet.set);
      state.lastDeletedSet = null;
      persist();
      renderHome();
    });
  });

  // Import / Export tabs
  document.getElementById('btn-import-back').addEventListener('click', () => {
    navigate(getActiveSet() ? 'set' : 'home');
  });

  document.querySelectorAll('[data-import-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.importTab;
      document.querySelectorAll('[data-import-tab]').forEach((t) => {
        t.classList.toggle('active', t === btn);
        t.setAttribute('aria-selected', t === btn ? 'true' : 'false');
      });
      document.getElementById('panel-import').classList.toggle('hidden', tab !== 'import');
      document.getElementById('panel-export').classList.toggle('hidden', tab !== 'export');
      if (tab === 'export') updateExportPreview();
    });
  });

  [
    'import-textarea',
    'import-delimiter',
    'import-custom-delimiter',
    'import-row-sep',
    'import-strip-num',
    'import-target-select',
  ].forEach((id) => {
    const el = document.getElementById(id);
    el.addEventListener(id === 'import-textarea' || id === 'import-custom-delimiter' ? 'input' : 'change', () => {
      document.getElementById('import-new-title').style.display =
        document.getElementById('import-target-select').value === '__new__' ? '' : 'none';
      recomputeImportPreview();
    });
  });

  document.getElementById('import-skip-dupes').addEventListener('change', renderImportPreviewTable);

  document.getElementById('btn-swap-columns').addEventListener('click', () => {
    state.importSwap = !state.importSwap;
    recomputeImportPreview();
    const pair = activeLangs();
    showToast(t('Swapped {a} ↔ {b} columns', { a: langCode(pair.a), b: langCode(pair.b) }));
  });

  document.getElementById('btn-show-all-preview').addEventListener('click', () => {
    state.importShowAll = true;
    renderImportPreviewTable();
  });

  // Sample quick-fill buttons
  document.querySelectorAll('[data-sample]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ta = document.getElementById('import-textarea');
      if (btn.dataset.sample === 'tab') {
        ta.value = "사과\tolma\n학교\tmaktab\n친구\tdo'st\n행복하다\tbaxtli bo'lmoq";
      } else if (btn.dataset.sample === 'dash-html') {
        ta.value = "1. <b>사과</b> - olma\n2) <i>물</i> — suv\n3. <b>공부하다</b> – o'qimoq / o'rganmoq";
      } else {
        ta.value = "사과 olma 행복하다 baxtli bo'lmoq 학교 maktab";
      }
      document.getElementById('import-delimiter').value = 'auto';
      state.importSwap = false;
      recomputeImportPreview();
    });
  });

  document.getElementById('btn-commit-import').addEventListener('click', () => {
    const res = state.importPreview;
    if (!res) return;
    const skipDupes = document.getElementById('import-skip-dupes').checked;
    const toAdd = res.cards.filter((c) => c.ko && c.uz && !(skipDupes && c.isDuplicate));
    if (toAdd.length === 0) return;

    const targetId = document.getElementById('import-target-select').value;
    let targetSet;
    if (targetId === '__new__') {
      const now = new Date().toISOString();
      targetSet = {
        id: generateId('set'),
        title:
          document.getElementById('import-new-title').value.trim() ||
          t('Imported Set ({n})', { n: toAdd.length }),
        description: t('Imported via Yodla Bulk Importer'),
        langA: activeLangs().a,
        langB: activeLangs().b,
        createdAt: now,
        updatedAt: now,
        cards: [],
      };
      state.store.sets.unshift(targetSet);
    } else {
      targetSet = state.store.sets.find((s) => s.id === targetId);
    }
    if (!targetSet) return;

    for (const item of toAdd) {
      targetSet.cards.push({
        id: generateId('card'),
        ko: item.ko,
        uz: item.uz,
        starred: false,
        srs: createDefaultSrs(),
      });
    }
    targetSet.updatedAt = new Date().toISOString();
    persist();

    document.getElementById('import-textarea').value = '';
    state.importPreview = null;
    showToast(
      t('Imported {n} into "{title}"', {
        n: cardCountLabel(toAdd.length),
        title: targetSet.title,
      })
    );
    navigate('set', targetSet.id);
  });

  // Export actions
  document.getElementById('export-set-select').addEventListener('change', updateExportPreview);

  const getExportSet = () =>
    state.store.sets.find((s) => s.id === document.getElementById('export-set-select').value) || null;

  const copyText = async (text, label) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(t('Copied {label}', { label: label }));
    } catch {
      showToast(t('Copy failed — use Download instead'));
    }
  };

  // ---- Share links (no backend): the set is packed into #s=... in the URL ----
  const shareModal = document.getElementById('modal-share');
  const closeShareModal = () => shareModal.classList.add('hidden');
  const showShareModal = (html) => {
    shareModal.innerHTML = html;
    shareModal.classList.remove('hidden');
    shareModal.querySelectorAll('[data-share-close]').forEach((b) => b.addEventListener('click', closeShareModal));
  };
  shareModal.addEventListener('click', (e) => {
    if (e.target === shareModal) closeShareModal();
  });

  document.getElementById('btn-share-set').addEventListener('click', async () => {
    const s = getActiveSet();
    if (!s) return;
    const code = await encodeShare(s);
    let link = `${location.origin}${location.pathname}#s=${code}`;
    try {
      const res = await fetch('/api/share', { method: 'POST', body: code });
      if (res.ok) {
        const data = await res.json();
        if (data && data.id) link = `${location.origin}${location.pathname}#p=${data.id}`;
      }
    } catch {
      /* offline or API down: the long #s= link still works */
    }
    showShareModal(`
      <div class="modal card">
        <div class="modal-header">
          <h2>${esc(t('Share this set'))}</h2>
          <button type="button" class="btn btn-ghost btn-sm" data-share-close aria-label="${esc(t('Close modal'))}">✕</button>
        </div>
        <p class="small muted">${esc(t('Send this link to a friend. When they open it and tap Import, the cards are added to their library.'))}</p>
        <label class="field">
          <span class="field-label">${esc(t('Share link'))} · ${esc(cardCountLabel(s.cards.length))} · ${Math.max(1, Math.round(code.length / 1024))} KB</span>
          <input type="text" id="share-link-input" class="input share-link-input" readonly value="${esc(link)}" />
        </label>
        <div class="btn-row modal-footer">
          <button type="button" class="btn btn-ghost" data-share-close>${esc(t('Close'))}</button>
          <button type="button" class="btn btn-primary" id="share-copy-btn">${esc(t('Copy link'))}</button>
        </div>
      </div>`);
    const inp = document.getElementById('share-link-input');
    if (inp) {
      inp.focus();
      inp.select();
    }
    document.getElementById('share-copy-btn').addEventListener('click', () => copyText(link, t('Share link')));
  });

  // Incoming share link: #s=...
  async function handleIncomingShare() {
    const longMatch = location.hash.match(/^#s=(.+)$/);
    const shortMatch = location.hash.match(/^#p=([a-z0-9]{4,12})$/);
    if (!longMatch && !shortMatch) return;
    let code = longMatch ? longMatch[1] : null;
    if (!code) {
      try {
        const res = await fetch(`/api/share/${shortMatch[1]}`);
        if (res.ok) code = await res.text();
      } catch {
        /* offline */
      }
    }
    const shared = await decodeShare(code || '');
    history.replaceState(null, '', location.pathname + location.search);
    if (!shared) {
      showToast(t('This share link is invalid or damaged.'));
      return;
    }
    showShareModal(`
      <div class="modal card">
        <div class="modal-header">
          <h2>${esc(t('Import shared set: {title}?', { title: shared.title }))}</h2>
          <button type="button" class="btn btn-ghost btn-sm" data-share-close aria-label="${esc(t('Close modal'))}">✕</button>
        </div>
        <p class="small muted">${esc(cardCountLabel(shared.cards.length))} · ${esc(langName(shared.langA))} → ${esc(langName(shared.langB))}${shared.description ? ' · ' + esc(shared.description) : ''}</p>
        <div class="btn-row modal-footer">
          <button type="button" class="btn btn-ghost" data-share-close>${esc(t('Cancel'))}</button>
          <button type="button" class="btn btn-primary" id="share-import-btn">${esc(t('Add to my sets'))}</button>
        </div>
      </div>`);
    document.getElementById('share-import-btn').addEventListener('click', () => {
      const now = new Date().toISOString();
      const newSet = {
        id: generateId('set'),
        title: shared.title,
        description: shared.description,
        langA: shared.langA,
        langB: shared.langB,
        createdAt: now,
        updatedAt: now,
        cards: shared.cards.map((c) => ({
          id: generateId('card'),
          ko: c.ko,
          uz: c.uz,
          starred: c.starred,
          srs: createDefaultSrs(),
        })),
      };
      state.store.sets.unshift(newSet);
      persist();
      closeShareModal();
      showToast(t('Shared set added: {title}', { title: newSet.title }));
      navigate('set', newSet.id);
    });
  }

  document.getElementById('btn-copy-quizlet').addEventListener('click', () => {
    const s = getExportSet();
    if (s) copyText(exportToQuizletTab(s.cards), t('Quizlet format'));
  });
  document.getElementById('btn-dl-quizlet').addEventListener('click', () => {
    const s = getExportSet();
    if (s) triggerDownload(exportToQuizletTab(s.cards), `${s.title.replace(/\W+/g, '_')}_quizlet.txt`);
  });
  document.getElementById('btn-copy-csv').addEventListener('click', () => {
    const s = getExportSet();
    if (s) copyText(exportToCsv(s.cards), 'CSV');
  });
  document.getElementById('btn-dl-csv').addEventListener('click', () => {
    const s = getExportSet();
    if (s) triggerDownload('\uFEFF' + exportToCsv(s.cards), `${s.title.replace(/\W+/g, '_')}.csv`, 'text/csv;charset=utf-8');
  });
  document.getElementById('btn-export-json-tab').addEventListener('click', () => {
    triggerDownload(serializeBackup(state.store), `yodla_backup.json`, 'application/json');
  });

  // Set detail: language pair selector
  document.getElementById('set-lang-select').addEventListener('change', (e) => {
    const s = getActiveSet();
    if (!s) return;
    const [a, b] = e.target.value.split(':');
    s.langA = a;
    s.langB = b;
    s.updatedAt = new Date().toISOString();
    persist();
    syncDirectionPills();
    renderSetDetail();
  });

  // Settings events
  document.getElementById('setting-language').addEventListener('change', (e) => {
    state.store.settings.language = e.target.value;
    persist();
    applyLanguage();
    navigate(state.currentView, state.activeSetId);
  });
  document.getElementById('setting-theme').addEventListener('change', (e) => {
    state.store.settings.theme = e.target.value;
    applyTheme(e.target.value);
    persist();
  });
  document.getElementById('setting-smart-grading').addEventListener('change', (e) => {
    state.store.settings.smartGrading = e.target.checked;
    persist();
  });
  document.getElementById('setting-autoplay-tts').addEventListener('change', (e) => {
    state.store.settings.autoPlayTTS = e.target.checked;
    persist();
  });
  document.getElementById('setting-slow-tts').addEventListener('change', (e) => {
    state.store.settings.slowTTS = e.target.checked;
    persist();
  });
  document.getElementById('btn-test-ko-voice').addEventListener('click', () => {
    const lang = activeLangs().a;
    const sample =
      lang === 'en' ? 'Hello, nice to meet you!' : lang === 'uz' ? 'Salom, yaxshimisiz!' : '안녕하세요, 반갑습니다!';
    speak(sample, lang, state.store.settings.slowTTS ? 0.75 : 1.0);
  });
  document.getElementById('btn-backup-download').addEventListener('click', () => {
    triggerDownload(serializeBackup(state.store), `yodla_backup.json`, 'application/json');
    showToast(t('Backup downloaded'));
  });
  document.getElementById('input-backup-file').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseBackup(text);
      if (!parsed.ok) {
        showToast(parsed.error);
        return;
      }
      state.store = parsed.store;
      applyTheme(state.store.settings.theme);
      persist();
      renderSettings();
      showToast(t('Restored {n} sets from backup', { n: state.store.sets.length }));
    } catch {
      showToast(t('Failed to read backup file'));
    } finally {
      e.target.value = '';
    }
  });

  // Global keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeNewSetModal();
      closeShareModal();
      return;
    }
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (state.currentView === 'flashcards') {
      flashcardsCtrl.handleKeydown(e);
    }
  });

  // Service Worker registration for offline-first PWA
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch((err) => {
        console.warn('[Yodla SW] Registration skipped:', err);
      });
    });
  }

  navigate('home');
  handleIncomingShare();
}

document.addEventListener('DOMContentLoaded', init);
