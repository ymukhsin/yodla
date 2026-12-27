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
import { initTts, getVoiceStatus, speakKorean, stopSpeech } from './tts.js';
import {
  createFlashcardsController,
  createLearnController,
  createTestController,
  esc,
} from './study.js';

const PREVIEW_CAP = 50;

/** "1 card" / "2 cards" */
const cardCountLabel = (n) => `${n} card${n === 1 ? '' : 's'}`;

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
            ${due > 0 ? `<span class="badge badge-amber">${due} due</span>` : '<span class="badge badge-emerald">All caught up</span>'}
            ${starred > 0 ? `<span class="badge badge-primary">★ ${starred}</span>` : ''}
            <span class="badge">${mastery}% mastery</span>
          </div>
          <div class="mini-progress" aria-label="Mastery ${mastery}%">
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

  const due = countDueCards(activeSet.cards);
  const starred = activeSet.cards.filter((c) => c.starred).length;
  const mastery = calculateMasteryPercent(activeSet.cards);

  document.getElementById('set-stats-row').innerHTML = `
    <span class="badge">${cardCountLabel(activeSet.cards.length)}</span>
    <span class="badge ${due > 0 ? 'badge-amber' : 'badge-emerald'}">${due} due today</span>
    <span class="badge badge-primary">★ ${starred} starred</span>
    <span class="badge">${mastery}% mastered</span>
  `;

  const starredOnly = document.getElementById('editor-starred-only').checked;
  const cardsToShow = starredOnly ? activeSet.cards.filter((c) => c.starred) : activeSet.cards;
  const listEl = document.getElementById('card-editor-list');

  if (cardsToShow.length === 0) {
    listEl.innerHTML = `<div class="card empty-state"><p class="muted">${starredOnly ? 'No starred cards yet.' : 'Add your first card above or use Bulk Import.'}</p></div>`;
    return;
  }

  const hasTts = getVoiceStatus().supported;
  listEl.innerHTML = cardsToShow
    .map(
      (c) => `
      <div class="editor-row" data-card-id="${esc(c.id)}">
        <input type="text" class="input hangul edit-ko" value="${esc(c.ko)}" aria-label="Korean term" />
        <input type="text" class="input edit-uz" value="${esc(c.uz)}" aria-label="Uzbek meaning" />
        <div class="editor-row-actions">
          ${hasTts ? '<button type="button" class="icon-pill btn-speak-ko" title="Listen Korean">🔊</button>' : ''}
          <button type="button" class="icon-pill star-btn ${c.starred ? 'starred' : ''}" title="Star card">${c.starred ? '★' : '☆'}</button>
          <button type="button" class="icon-pill text-danger btn-del-card" title="Delete card">✕</button>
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
      speakKorean(card.ko, state.store.settings.slowTTS ? 0.75 : 1.0);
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
      showToast('Card deleted');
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

  targetSelect.innerHTML = `<option value="__new__">+ Create new set</option>${optionsHtml}`;
  if (state.activeSetId && state.store.sets.some((s) => s.id === state.activeSetId)) {
    targetSelect.value = state.activeSetId;
  }
  document.getElementById('import-new-title').style.display =
    targetSelect.value === '__new__' ? '' : 'none';

  exportSelect.innerHTML = optionsHtml || '<option value="">No sets</option>';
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

  document.getElementById('import-summary-text').textContent =
    `Detected: ${res.detectedDelimiter} · Parsed: ${cardCountLabel(res.cards.length)} · Duplicates: ${res.duplicateCount} · Skipped lines: ${res.skipped.length} · Ready to import: ${willImport}`;

  document.getElementById('btn-commit-import').textContent = `Import ${cardCountLabel(willImport)}`;
  document.getElementById('btn-commit-import').disabled = willImport === 0;

  const skippedBox = document.getElementById('import-skipped-box');
  if (res.skipped.length > 0) {
    skippedBox.classList.remove('hidden');
    skippedBox.innerHTML =
      `<strong>Malformed / Skipped (${res.skipped.length}):</strong><br/>` +
      res.skipped
        .slice(0, 20)
        .map((s) => `Line ${s.lineNum}: <code>${esc(s.raw)}</code> — ${esc(s.reason)}`)
        .join('<br/>') +
      (res.skipped.length > 20 ? `<br/>…and ${res.skipped.length - 20} more` : '');
  } else {
    skippedBox.classList.add('hidden');
  }

  const tbody = document.getElementById('import-preview-tbody');
  const rows = state.importShowAll ? res.cards : res.cards.slice(0, PREVIEW_CAP);

  tbody.innerHTML = rows
    .map(
      (c, i) => `
      <tr data-idx="${i}">
        <td class="muted">${i + 1}</td>
        <td><input type="text" class="inline-cell-input hangul prev-ko" value="${esc(c.ko)}" /></td>
        <td><input type="text" class="inline-cell-input prev-uz" value="${esc(c.uz)}" /></td>
        <td>${c.isDuplicate ? `<span class="badge badge-amber">${skipDupes ? 'Skip dupe' : 'Duplicate'}</span>` : '<span class="badge badge-emerald">Ready</span>'}</td>
        <td><button type="button" class="icon-pill text-danger prev-del" title="Remove row">✕</button></td>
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
    showAllBtn.textContent = `Show all ${res.cards.length} rows`;
  } else {
    showAllBtn.classList.add('hidden');
  }
}

/* ============================================================================
   VIEW 7: SETTINGS & BACKUP
   ========================================================================== */

function renderSettings() {
  const s = state.store.settings;
  document.getElementById('setting-theme').value = s.theme;
  document.getElementById('setting-smart-grading').checked = s.smartGrading;
  document.getElementById('setting-autoplay-tts').checked = s.autoPlayTTS;
  document.getElementById('setting-slow-tts').checked = s.slowTTS;

  const voice = getVoiceStatus();
  const statusEl = document.getElementById('tts-status-text');
  if (!voice.supported) {
    statusEl.textContent = 'Web Speech API is not supported in this browser.';
  } else {
    statusEl.textContent = `Korean: ${voice.koreanVoiceName} · Uzbek: ${voice.hasUzbekVoice ? voice.uzbekVoiceName : 'No Uzbek voice installed (hidden safely)'}`;
  }

  const usage = getStorageUsage();
  document.getElementById('storage-usage-text').textContent =
    `Storage used: ${usage.usedKB} KB (~${usage.percentOf5MB}% of typical 5 MB browser quota)`;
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
    showToast(`Created "${title}"`);
  });

  // Set detail events
  document.getElementById('set-title-input').addEventListener('change', (e) => {
    const s = getActiveSet();
    if (!s) return;
    s.title = e.target.value.trim() || 'Untitled Set';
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
    showToast('Card added');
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
    showToast(`Deleted "${s.title}"`, 'Undo', () => {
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
    showToast('Swapped KO ↔ UZ columns');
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
        title: document.getElementById('import-new-title').value.trim() || `Imported Set (${toAdd.length})`,
        description: 'Imported via Yodla Bulk Importer',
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
    showToast(`Imported ${cardCountLabel(toAdd.length)} into "${targetSet.title}"`);
    navigate('set', targetSet.id);
  });

  // Export actions
  document.getElementById('export-set-select').addEventListener('change', updateExportPreview);

  const getExportSet = () =>
    state.store.sets.find((s) => s.id === document.getElementById('export-set-select').value) || null;

  const copyText = async (text, label) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(`Copied ${label}`);
    } catch {
      showToast('Copy failed — use Download instead');
    }
  };

  document.getElementById('btn-copy-quizlet').addEventListener('click', () => {
    const s = getExportSet();
    if (s) copyText(exportToQuizletTab(s.cards), 'Quizlet format');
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

  // Settings events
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
    speakKorean('안녕하세요, 반갑습니다!', state.store.settings.slowTTS ? 0.75 : 1.0);
  });
  document.getElementById('btn-backup-download').addEventListener('click', () => {
    triggerDownload(serializeBackup(state.store), `yodla_backup.json`, 'application/json');
    showToast('Backup downloaded');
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
      showToast(`Restored ${state.store.sets.length} sets from backup`);
    } catch {
      showToast('Failed to read backup file');
    } finally {
      e.target.value = '';
    }
  });

  // Global keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeNewSetModal();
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
}

document.addEventListener('DOMContentLoaded', init);
