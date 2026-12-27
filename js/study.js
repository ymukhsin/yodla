/**
 * Yodla — Core Study Engines Module
 * Contains three shared study modes operating on the active set:
 *   1. Flashcards (3D flip, shuffle, Got it / Still learning, star, SM-2 rating, TTS, swipe)
 *   2. Learn (Adaptive 2-stage: MCQ -> Written, recycling missed words until 100% mastered)
 *   3. Test / Practice Quiz (MCQ, True/False, Static Matching Pairs, Written, Retry Missed Only)
 */

import { resolveDirection, getCardSidePair } from './storage.js';
import { reviewCard, getIntervalPreviews, isCardDue, countDueCards, formatInterval } from './srs.js';
import { gradeAnswer } from './grading.js';
import { speakKorean, speakUzbek, getVoiceStatus } from './tts.js';

/** Utility: Fisher-Yates shuffle returning a new array. */
export function shuffle(arr) {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** Utility: escapes HTML to avoid XSS when rendering user vocab in templates. */
export function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Builds up to 3 unique distractor answers from the same set. */
function pickDistractors(cards, targetCard, resolvedDir, maxDistractors = 3) {
  const correctText = getCardSidePair(targetCard, resolvedDir).answer;
  const seen = new Set([correctText.trim().toLowerCase()]);
  const pool = shuffle(cards);
  const distractors = [];

  for (const c of pool) {
    if (c.id === targetCard.id) continue;
    const candidate = getCardSidePair(c, resolvedDir).answer;
    const key = candidate.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    distractors.push(candidate);
    if (distractors.length >= maxDistractors) break;
  }

  return distractors;
}

/**
 * Helper to trigger TTS safely based on language and voice availability.
 */
function playCardAudio(text, lang, slow = false) {
  const rate = slow ? 0.75 : 1.0;
  if (lang === 'ko') {
    speakKorean(text, rate);
  } else if (lang === 'uz' && getVoiceStatus().hasUzbekVoice) {
    speakUzbek(text, rate);
  }
}

/**
 * Sets visibility on an audio button based on language (only show Uzbek if browser has an `uz` voice).
 */
function configureAudioButton(btn, lang) {
  if (!btn) return;
  const status = getVoiceStatus();
  if (lang === 'ko') {
    btn.classList.toggle('hidden', !status.supported);
  } else {
    btn.classList.toggle('hidden', !status.hasUzbekVoice);
  }
}

/* ============================================================================
   1. FLASHCARDS + SM-2 ENGINE
   ========================================================================== */

export function createFlashcardsController({ getActiveSet, getSettings, onSave, onToast }) {
  let deck = [];
  let index = 0;
  let flipped = false;
  let stillLearningIds = new Set();
  let gotItIds = new Set();
  let onlyLearningMode = false;

  const els = {
    progressLabel: document.getElementById('fc-progress-label'),
    progressFill: document.getElementById('fc-progress-fill'),
    dueCount: document.getElementById('fc-due-count'),
    starredOnly: document.getElementById('fc-starred-only'),
    dueOnly: document.getElementById('fc-due-only'),
    shuffleBtn: document.getElementById('fc-shuffle-btn'),
    stage: document.getElementById('fc-stage'),
    complete: document.getElementById('fc-complete'),
    card: document.getElementById('flashcard'),
    frontLang: document.getElementById('fc-front-lang'),
    backLang: document.getElementById('fc-back-lang'),
    frontText: document.getElementById('fc-front-text'),
    backText: document.getElementById('fc-back-text'),
    srsMeta: document.getElementById('fc-srs-meta'),
    frontAudio: document.getElementById('fc-front-audio'),
    frontAudioSlow: document.getElementById('fc-front-audio-slow'),
    backAudio: document.getElementById('fc-back-audio'),
    backAudioSlow: document.getElementById('fc-back-audio-slow'),
    starBtn: document.getElementById('fc-star-btn'),
    starBtnBack: document.getElementById('fc-star-btn-back'),
    prevBtn: document.getElementById('fc-prev-btn'),
    nextBtn: document.getElementById('fc-next-btn'),
    stillLearningBtn: document.getElementById('fc-still-learning-btn'),
    gotItBtn: document.getElementById('fc-got-it-btn'),
    srsPrev1: document.getElementById('srs-prev-1'),
    srsPrev3: document.getElementById('srs-prev-3'),
    srsPrev4: document.getElementById('srs-prev-4'),
    srsPrev5: document.getElementById('srs-prev-5'),
  };

  function getCurrentCard() {
    return deck[index] || null;
  }

  function buildDeck({ shuffleDeck = false, filterIds = null } = {}) {
    const activeSet = getActiveSet();
    if (!activeSet) {
      deck = [];
      return;
    }

    let cards = activeSet.cards.slice();
    if (filterIds) {
      cards = cards.filter((c) => filterIds.has(c.id));
    } else {
      if (els.starredOnly.checked) cards = cards.filter((c) => c.starred);
      if (els.dueOnly.checked) cards = cards.filter((c) => isCardDue(c));
    }

    deck = shuffleDeck ? shuffle(cards) : cards;
    index = 0;
    flipped = false;
    if (!filterIds) {
      onlyLearningMode = false;
      stillLearningIds = new Set();
      gotItIds = new Set();
    }
    els.dueCount.textContent = String(countDueCards(activeSet.cards));
    render();
  }

  function render() {
    const activeSet = getActiveSet();
    if (activeSet) {
      els.dueCount.textContent = String(countDueCards(activeSet.cards));
    }

    if (deck.length === 0) {
      els.stage.classList.add('hidden');
      els.complete.classList.remove('hidden');
      els.progressLabel.textContent = '0 / 0';
      els.progressFill.style.width = '0%';
      els.complete.innerHTML = `
        <h2>No cards match this filter</h2>
        <p class="muted">Try turning off "Starred" or "Due" filters, or add cards to this set.</p>
        <button type="button" class="btn btn-primary" id="fc-reset-filters-btn">Show All Cards</button>
      `;
      els.complete.querySelector('#fc-reset-filters-btn')?.addEventListener('click', () => {
        els.starredOnly.checked = false;
        els.dueOnly.checked = false;
        buildDeck();
      });
      return;
    }

    if (index >= deck.length) {
      els.stage.classList.add('hidden');
      els.complete.classList.remove('hidden');
      els.progressLabel.textContent = `${deck.length} / ${deck.length}`;
      els.progressFill.style.width = '100%';
      const learningCount = stillLearningIds.size;
      els.complete.innerHTML = `
        <h2>Session Complete!</h2>
        <p class="muted">Got it: <strong>${gotItIds.size}</strong> · Still learning: <strong>${learningCount}</strong></p>
        <div class="empty-actions">
          ${learningCount > 0 ? '<button type="button" class="btn btn-soft-amber" id="fc-retry-learning">Study Still Learning Only</button>' : ''}
          <button type="button" class="btn btn-primary" id="fc-restart-all">Restart Deck</button>
        </div>
      `;
      els.complete.querySelector('#fc-retry-learning')?.addEventListener('click', () => {
        const ids = new Set(stillLearningIds);
        stillLearningIds = new Set();
        gotItIds = new Set();
        onlyLearningMode = true;
        buildDeck({ shuffleDeck: true, filterIds: ids });
      });
      els.complete.querySelector('#fc-restart-all')?.addEventListener('click', () => {
        buildDeck({ shuffleDeck: false });
      });
      return;
    }

    els.stage.classList.remove('hidden');
    els.complete.classList.add('hidden');

    const card = getCurrentCard();
    const settings = getSettings();
    const resolvedDir = resolveDirection(settings.direction, index);
    const { prompt, answer, promptLang, answerLang } = getCardSidePair(card, resolvedDir);

    els.progressLabel.textContent = `${index + 1} / ${deck.length}${onlyLearningMode ? ' · Learning' : ''}`;
    els.progressFill.style.width = `${Math.round(((index + 1) / deck.length) * 100)}%`;

    els.card.classList.toggle('flipped', flipped);
    els.frontLang.textContent = promptLang.toUpperCase();
    els.backLang.textContent = answerLang.toUpperCase();

    els.frontText.textContent = prompt;
    els.frontText.classList.toggle('hangul', promptLang === 'ko');
    els.backText.textContent = answer;
    els.backText.classList.toggle('hangul', answerLang === 'ko');

    const srs = card.srs || { reps: 0, interval: 0, ease: 2.5, dueDate: '' };
    els.srsMeta.textContent = `Interval: ${formatInterval(srs.interval)} · Ease: ${srs.ease} · Reps: ${srs.reps}`;

    configureAudioButton(els.frontAudio, promptLang);
    configureAudioButton(els.frontAudioSlow, promptLang);
    configureAudioButton(els.backAudio, answerLang);
    configureAudioButton(els.backAudioSlow, answerLang);

    const starChar = card.starred ? '★' : '☆';
    [els.starBtn, els.starBtnBack].forEach((b) => {
      b.textContent = starChar;
      b.classList.toggle('starred', Boolean(card.starred));
    });

    const previews = getIntervalPreviews(card.srs);
    els.srsPrev1.textContent = previews.again;
    els.srsPrev3.textContent = previews.hard;
    els.srsPrev4.textContent = previews.good;
    els.srsPrev5.textContent = previews.easy;

    els.prevBtn.disabled = index === 0;
  }

  function flip() {
    if (!getCurrentCard()) return;
    flipped = !flipped;
    els.card.classList.toggle('flipped', flipped);
    const settings = getSettings();
    if (flipped && settings.autoPlayTTS) {
      const card = getCurrentCard();
      const resolvedDir = resolveDirection(settings.direction, index);
      const { answer, answerLang } = getCardSidePair(card, resolvedDir);
      if (answerLang === 'ko') playCardAudio(answer, 'ko', settings.slowTTS);
    }
  }

  function toggleStar() {
    const card = getCurrentCard();
    if (!card) return;
    card.starred = !card.starred;
    onSave();
    render();
    onToast(card.starred ? 'Starred card ★' : 'Removed star');
  }

  function rateSrs(quality) {
    const card = getCurrentCard();
    if (!card) return;
    card.srs = reviewCard(card.srs, quality);
    if (quality === 1) {
      stillLearningIds.add(card.id);
      gotItIds.delete(card.id);
    } else {
      gotItIds.add(card.id);
      stillLearningIds.delete(card.id);
    }
    onSave();
    onToast(`Scheduled next review in ${formatInterval(card.srs.interval)}`);
    flipped = false;
    index += 1;
    render();
  }

  function markDeckSort(status) {
    const card = getCurrentCard();
    if (!card) return;
    if (status === 'learning') {
      stillLearningIds.add(card.id);
      gotItIds.delete(card.id);
    } else {
      gotItIds.add(card.id);
      stillLearningIds.delete(card.id);
    }
    flipped = false;
    index += 1;
    render();
  }

  function move(delta) {
    if (deck.length === 0) return;
    const next = Math.max(0, Math.min(deck.length - 1, index + delta));
    if (next !== index) {
      index = next;
      flipped = false;
      render();
    }
  }

  function bindEvents() {
    els.card.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      flip();
    });

    // Touch swipe left/right
    let touchStartX = null;
    els.card.addEventListener('touchstart', (e) => {
      touchStartX = e.changedTouches[0]?.clientX ?? null;
    }, { passive: true });
    els.card.addEventListener('touchend', (e) => {
      if (touchStartX === null) return;
      const dx = (e.changedTouches[0]?.clientX ?? touchStartX) - touchStartX;
      touchStartX = null;
      if (Math.abs(dx) > 55) {
        if (dx < 0 && index < deck.length - 1) move(1);
        else if (dx > 0 && index > 0) move(-1);
      }
    }, { passive: true });

    const audioHandler = (isFront, slow) => (e) => {
      e.stopPropagation();
      const card = getCurrentCard();
      if (!card) return;
      const resolvedDir = resolveDirection(getSettings().direction, index);
      const pair = getCardSidePair(card, resolvedDir);
      playCardAudio(isFront ? pair.prompt : pair.answer, isFront ? pair.promptLang : pair.answerLang, slow);
    };

    els.frontAudio.addEventListener('click', audioHandler(true, false));
    els.frontAudioSlow.addEventListener('click', audioHandler(true, true));
    els.backAudio.addEventListener('click', audioHandler(false, false));
    els.backAudioSlow.addEventListener('click', audioHandler(false, true));

    [els.starBtn, els.starBtnBack].forEach((b) =>
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleStar();
      })
    );

    els.prevBtn.addEventListener('click', () => move(-1));
    els.nextBtn.addEventListener('click', () => {
      if (index < deck.length - 1) move(1);
      else {
        index = deck.length;
        render();
      }
    });
    els.stillLearningBtn.addEventListener('click', () => markDeckSort('learning'));
    els.gotItBtn.addEventListener('click', () => markDeckSort('got'));

    els.shuffleBtn.addEventListener('click', () => {
      deck = shuffle(deck);
      index = 0;
      flipped = false;
      render();
      onToast('Deck shuffled');
    });

    els.starredOnly.addEventListener('change', () => buildDeck());
    els.dueOnly.addEventListener('change', () => buildDeck());

    document.querySelectorAll('[data-srs-q]').forEach((btn) => {
      btn.addEventListener('click', () => rateSrs(Number(btn.dataset.srsQ)));
    });
  }

  function handleKeydown(e) {
    if (e.code === 'Space') {
      e.preventDefault();
      flip();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      move(1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      move(-1);
    } else if (e.key === 's' || e.key === 'S') {
      e.preventDefault();
      toggleStar();
    } else if (e.key === '1') {
      rateSrs(1);
    } else if (e.key === '2') {
      rateSrs(3);
    } else if (e.key === '3') {
      rateSrs(4);
    } else if (e.key === '4') {
      rateSrs(5);
    }
  }

  bindEvents();

  return {
    open: () => buildDeck(),
    refresh: () => render(),
    handleKeydown,
  };
}

/* ============================================================================
   2. LEARN (ADAPTIVE 2-STAGE) ENGINE
   Stage 1: 4-option MCQ   ->   Stage 2: Typed answer (Smart Grading)
   Missed cards are recycled back into the queue until 100% mastered.
   ========================================================================== */

export function createLearnController({ getActiveSet, getSettings, onSave }) {
  let queue = [];
  let stages = new Map(); // cardId -> 0 (needs MCQ), 1 (needs typed), 2 (mastered)
  let totalCards = 0;
  let current = null;
  let awaitingNext = false;

  const els = {
    masteryLabel: document.getElementById('learn-mastery-label'),
    progressFill: document.getElementById('learn-progress-fill'),
    stageBadge: document.getElementById('learn-stage-badge'),
    starredOnly: document.getElementById('learn-starred-only'),
    cardEl: document.getElementById('learn-card'),
    completeEl: document.getElementById('learn-complete'),
    promptLang: document.getElementById('learn-prompt-lang'),
    promptText: document.getElementById('learn-prompt-text'),
    audioBtn: document.getElementById('learn-audio-btn'),
    starBtn: document.getElementById('learn-star-btn'),
    mcqGrid: document.getElementById('learn-mcq-options'),
    typedForm: document.getElementById('learn-typed-form'),
    typedInput: document.getElementById('learn-typed-input'),
    feedback: document.getElementById('learn-feedback'),
    nextWrap: document.getElementById('learn-next-wrap'),
    nextBtn: document.getElementById('learn-next-btn'),
  };

  function getMasteredCount() {
    let count = 0;
    for (const v of stages.values()) if (v >= 2) count += 1;
    return count;
  }

  function startSession() {
    const activeSet = getActiveSet();
    if (!activeSet) return;
    let pool = activeSet.cards.slice();
    if (els.starredOnly.checked) pool = pool.filter((c) => c.starred);

    stages = new Map();
    pool.forEach((c) => stages.set(c.id, 0));
    queue = shuffle(pool);
    totalCards = pool.length;
    awaitingNext = false;
    nextQuestion();
  }

  function updateProgress() {
    const mastered = getMasteredCount();
    els.masteryLabel.textContent = `${mastered} / ${totalCards} mastered`;
    els.progressFill.style.width = totalCards > 0 ? `${Math.round((mastered / totalCards) * 100)}%` : '0%';
  }

  function nextQuestion() {
    awaitingNext = false;
    els.feedback.classList.add('hidden');
    els.nextWrap.classList.add('hidden');
    updateProgress();

    if (totalCards === 0) {
      els.cardEl.classList.add('hidden');
      els.completeEl.classList.remove('hidden');
      els.completeEl.innerHTML = `
        <h2>No cards to study</h2>
        <p class="muted">Turn off "Starred" filter or add cards to this set.</p>
        <button type="button" class="btn btn-primary" id="learn-reset-btn">Show All Cards</button>
      `;
      els.completeEl.querySelector('#learn-reset-btn')?.addEventListener('click', () => {
        els.starredOnly.checked = false;
        startSession();
      });
      return;
    }

    if (queue.length === 0) {
      els.cardEl.classList.add('hidden');
      els.completeEl.classList.remove('hidden');
      els.completeEl.innerHTML = `
        <h2>100% Mastered!</h2>
        <p class="muted">You completed both MCQ and typed recall for all ${totalCards} cards.</p>
        <button type="button" class="btn btn-primary" id="learn-restart-btn">Practice Again</button>
      `;
      els.completeEl.querySelector('#learn-restart-btn')?.addEventListener('click', startSession);
      return;
    }

    els.cardEl.classList.remove('hidden');
    els.completeEl.classList.add('hidden');

    const card = queue.shift();
    const stage = stages.get(card.id) || 0;
    const settings = getSettings();
    const resolvedDir = resolveDirection(settings.direction, getMasteredCount() + queue.length);
    const pair = getCardSidePair(card, resolvedDir);

    current = { card, stage, resolvedDir, pair };

    els.stageBadge.textContent = stage === 0 ? 'Stage 1 · Multiple Choice' : 'Stage 2 · Written Recall';
    els.promptLang.textContent = pair.promptLang.toUpperCase();
    els.promptText.textContent = pair.prompt;
    els.promptText.classList.toggle('hangul', pair.promptLang === 'ko');
    configureAudioButton(els.audioBtn, pair.promptLang);

    els.starBtn.textContent = card.starred ? '★' : '☆';
    els.starBtn.classList.toggle('starred', Boolean(card.starred));

    if (stage === 0) {
      els.mcqGrid.classList.remove('hidden');
      els.typedForm.classList.add('hidden');

      const distractors = pickDistractors(getActiveSet().cards, card, resolvedDir, 3);
      const options = shuffle([pair.answer, ...distractors]);
      els.mcqGrid.innerHTML = options
        .map(
          (opt) =>
            `<button type="button" class="mcq-option ${pair.answerLang === 'ko' ? 'hangul' : ''}" data-opt="${esc(opt)}">${esc(opt)}</button>`
        )
        .join('');

      els.mcqGrid.querySelectorAll('.mcq-option').forEach((btn) => {
        btn.addEventListener('click', () => handleMcqAnswer(btn));
      });
    } else {
      els.mcqGrid.classList.add('hidden');
      els.typedForm.classList.remove('hidden');
      els.typedInput.value = '';
      els.typedInput.placeholder = pair.answerLang === 'ko' ? 'Type Korean (Hangul)…' : 'Type Uzbek meaning…';
      els.typedInput.classList.toggle('hangul', pair.answerLang === 'ko');
      setTimeout(() => els.typedInput.focus(), 50);
    }
  }

  function showFeedback(status, message, isCorrect) {
    awaitingNext = true;
    els.feedback.className = `feedback-box ${status}`;
    els.feedback.textContent = message;
    els.feedback.classList.remove('hidden');
    els.nextWrap.classList.remove('hidden');

    if (isCorrect) {
      const nextStage = Math.min(2, current.stage + 1);
      stages.set(current.card.id, nextStage);
      if (nextStage < 2) {
        // Put card back a couple slots ahead for Stage 2 typed recall
        const insertAt = Math.min(queue.length, 2 + Math.floor(Math.random() * 2));
        queue.splice(insertAt, 0, current.card);
      } else {
        // Card mastered -> record a gentle SM-2 "Good" progress update
        current.card.srs = reviewCard(current.card.srs, 4);
        onSave();
      }
    } else {
      // Recycle missed card back into the queue soon
      const insertAt = Math.min(queue.length, 2);
      queue.splice(insertAt, 0, current.card);
    }
    updateProgress();
  }

  function handleMcqAnswer(btn) {
    if (awaitingNext || !current) return;
    const picked = btn.dataset.opt;
    const isCorrect = picked === current.pair.answer;

    els.mcqGrid.querySelectorAll('.mcq-option').forEach((optBtn) => {
      optBtn.disabled = true;
      if (optBtn.dataset.opt === current.pair.answer) optBtn.classList.add('correct');
      else if (optBtn === btn && !isCorrect) optBtn.classList.add('wrong');
    });

    showFeedback(
      isCorrect ? 'exact' : 'wrong',
      isCorrect ? 'Correct! Moving to typed recall next.' : `Not quite. Correct answer: ${current.pair.answer}`,
      isCorrect
    );
  }

  function handleTypedSubmit(e) {
    e.preventDefault();
    if (awaitingNext || !current) return;
    const res = gradeAnswer(els.typedInput.value, current.pair.answer, {
      smartGrading: getSettings().smartGrading,
    });
    showFeedback(res.status, res.message, res.isCorrect);
  }

  els.typedForm.addEventListener('submit', handleTypedSubmit);
  els.nextBtn.addEventListener('click', nextQuestion);
  els.starredOnly.addEventListener('change', startSession);
  els.audioBtn.addEventListener('click', () => {
    if (current) playCardAudio(current.pair.prompt, current.pair.promptLang, getSettings().slowTTS);
  });
  els.starBtn.addEventListener('click', () => {
    if (!current) return;
    current.card.starred = !current.card.starred;
    onSave();
    els.starBtn.textContent = current.card.starred ? '★' : '☆';
    els.starBtn.classList.toggle('starred', Boolean(current.card.starred));
  });

  return {
    open: startSession,
    refresh: () => {
      if (current && !awaitingNext) {
        updateProgress();
      }
    },
  };
}

/* ============================================================================
   3. TEST / PRACTICE QUIZ ENGINE
   Supports MCQ, True/False, Static Matching Pairs, Written Recall,
   instant grading with Smart Grading, and "Retry Missed Only".
   ========================================================================== */

export function createTestController({ getActiveSet, getSettings, onToast }) {
  let questions = [];
  let lastMissedCards = [];

  const els = {
    config: document.getElementById('test-config'),
    maxCount: document.getElementById('test-max-count'),
    countInput: document.getElementById('test-count-input'),
    typeMcq: document.getElementById('test-type-mcq'),
    typeTf: document.getElementById('test-type-tf'),
    typeMatch: document.getElementById('test-type-match'),
    typeWritten: document.getElementById('test-type-written'),
    starredOnly: document.getElementById('test-starred-only'),
    startBtn: document.getElementById('btn-start-test'),
    activeForm: document.getElementById('test-active'),
    qContainer: document.getElementById('test-questions-container'),
    results: document.getElementById('test-results'),
  };

  function getCandidatePool() {
    const activeSet = getActiveSet();
    if (!activeSet) return [];
    let pool = activeSet.cards.slice();
    if (els.starredOnly.checked) pool = pool.filter((c) => c.starred);
    return pool;
  }

  function updateConfigUI() {
    const pool = getCandidatePool();
    els.maxCount.textContent = String(pool.length);
    els.countInput.max = String(Math.max(1, pool.length));
    const currentVal = Number(els.countInput.value) || 10;
    els.countInput.value = String(Math.max(1, Math.min(pool.length || 1, currentVal)));
  }

  function generateTest(specificCards = null) {
    const allCards = getActiveSet()?.cards || [];
    const pool = specificCards ? specificCards.slice() : getCandidatePool();
    if (pool.length === 0) {
      onToast('No cards available for test.');
      return;
    }

    const enabledTypes = [];
    if (els.typeMcq.checked) enabledTypes.push('mcq');
    if (els.typeTf.checked) enabledTypes.push('tf');
    if (els.typeMatch.checked && pool.length >= 2) enabledTypes.push('match');
    if (els.typeWritten.checked) enabledTypes.push('written');

    if (enabledTypes.length === 0) {
      onToast('Select at least one question type.');
      return;
    }

    const requested = specificCards
      ? pool.length
      : Math.max(1, Math.min(pool.length, Number(els.countInput.value) || pool.length));
    const selected = shuffle(pool).slice(0, requested);
    const dirMode = getSettings().direction;

    questions = [];
    let idx = 0;

    // Static Matching section inside Test (takes up to 4 cards when enabled)
    if (enabledTypes.includes('match') && selected.length >= 2) {
      const matchCount = Math.min(4, selected.length);
      const matchSlice = selected.slice(0, matchCount);
      const matchDir = resolveDirection(dirMode, 0);
      const items = matchSlice.map((card) => ({
        card,
        ...getCardSidePair(card, matchDir),
      }));
      const answerOptions = shuffle(items.map((it) => it.answer));
      questions.push({
        type: 'match',
        id: 'q_match',
        items,
        answerOptions,
      });
      idx = matchCount;
    }

    const nonMatchTypes = enabledTypes.filter((t) => t !== 'match');
    // If user only checked Match, also add remaining cards as additional match blocks
    if (nonMatchTypes.length === 0) {
      while (idx < selected.length) {
        const chunk = selected.slice(idx, idx + 4);
        const matchDir = resolveDirection(dirMode, idx);
        const items = chunk.map((card) => ({ card, ...getCardSidePair(card, matchDir) }));
        questions.push({
          type: 'match',
          id: `q_match_${idx}`,
          items,
          answerOptions: shuffle(items.map((it) => it.answer)),
        });
        idx += chunk.length;
      }
    } else {
      for (; idx < selected.length; idx++) {
        const card = selected[idx];
        const type = nonMatchTypes[idx % nonMatchTypes.length];
        const resolvedDir = resolveDirection(dirMode, idx);
        const pair = getCardSidePair(card, resolvedDir);

        if (type === 'mcq') {
          const distractors = pickDistractors(allCards, card, resolvedDir, 3);
          questions.push({
            type: 'mcq',
            id: `q_${idx}`,
            card,
            pair,
            options: shuffle([pair.answer, ...distractors]),
          });
        } else if (type === 'tf') {
          const showTrue = Math.random() >= 0.5 || allCards.length < 2;
          let shownAnswer = pair.answer;
          if (!showTrue) {
            const dist = pickDistractors(allCards, card, resolvedDir, 1);
            if (dist.length > 0) shownAnswer = dist[0];
          }
          questions.push({
            type: 'tf',
            id: `q_${idx}`,
            card,
            pair,
            shownAnswer,
            isActuallyTrue: shownAnswer === pair.answer,
          });
        } else {
          questions.push({
            type: 'written',
            id: `q_${idx}`,
            card,
            pair,
          });
        }
      }
    }

    renderActiveTest();
  }

  function renderActiveTest() {
    els.config.classList.add('hidden');
    els.results.classList.add('hidden');
    els.activeForm.classList.remove('hidden');

    let qNum = 1;
    els.qContainer.innerHTML = questions
      .map((q) => {
        if (q.type === 'match') {
          const startNum = qNum;
          qNum += q.items.length;
          return `
            <div class="card test-q-card">
              <div class="test-q-header">
                <span class="badge badge-primary">Matching Pairs (#${startNum}–${qNum - 1})</span>
              </div>
              <div class="match-grid">
                ${q.items
                  .map(
                    (it, i) => `
                  <div class="match-row">
                    <div class="match-term ${it.promptLang === 'ko' ? 'hangul' : ''}">${esc(it.prompt)}</div>
                    <select class="select" name="${q.id}_${i}" required>
                      <option value="">Choose match…</option>
                      ${q.answerOptions.map((opt) => `<option value="${esc(opt)}">${esc(opt)}</option>`).join('')}
                    </select>
                  </div>`
                  )
                  .join('')}
              </div>
            </div>
          `;
        }

        const num = qNum++;
        if (q.type === 'mcq') {
          return `
            <div class="card test-q-card">
              <div class="test-q-header">
                <span class="badge">Question ${num} · Multiple Choice</span>
                <span class="lang-badge">${q.pair.promptLang.toUpperCase()} → ${q.pair.answerLang.toUpperCase()}</span>
              </div>
              <div class="test-q-prompt ${q.pair.promptLang === 'ko' ? 'hangul' : ''}">${esc(q.pair.prompt)}</div>
              <div class="mcq-grid">
                ${q.options
                  .map(
                    (opt) => `
                  <label class="mcq-option" style="display:flex;align-items:center;gap:0.5rem;">
                    <input type="radio" name="${q.id}" value="${esc(opt)}" />
                    <span class="${q.pair.answerLang === 'ko' ? 'hangul' : ''}">${esc(opt)}</span>
                  </label>`
                  )
                  .join('')}
              </div>
            </div>
          `;
        }

        if (q.type === 'tf') {
          return `
            <div class="card test-q-card">
              <div class="test-q-header">
                <span class="badge">Question ${num} · True / False</span>
                <span class="lang-badge">${q.pair.promptLang.toUpperCase()} → ${q.pair.answerLang.toUpperCase()}</span>
              </div>
              <div class="test-q-prompt">
                <span class="${q.pair.promptLang === 'ko' ? 'hangul' : ''}">${esc(q.pair.prompt)}</span>
                <span class="muted"> = </span>
                <span class="${q.pair.answerLang === 'ko' ? 'hangul' : ''}">${esc(q.shownAnswer)}</span>
              </div>
              <div class="mcq-grid">
                <label class="mcq-option" style="display:flex;align-items:center;gap:0.5rem;">
                  <input type="radio" name="${q.id}" value="true" /> True
                </label>
                <label class="mcq-option" style="display:flex;align-items:center;gap:0.5rem;">
                  <input type="radio" name="${q.id}" value="false" /> False
                </label>
              </div>
            </div>
          `;
        }

        // Written recall
        return `
          <div class="card test-q-card">
            <div class="test-q-header">
              <span class="badge">Question ${num} · Written Recall</span>
              <span class="lang-badge">${q.pair.promptLang.toUpperCase()} → ${q.pair.answerLang.toUpperCase()}</span>
            </div>
            <div class="test-q-prompt ${q.pair.promptLang === 'ko' ? 'hangul' : ''}">${esc(q.pair.prompt)}</div>
            <input type="text" class="input ${q.pair.answerLang === 'ko' ? 'hangul' : ''}" name="${q.id}" placeholder="Type your answer…" autocomplete="off" />
          </div>
        `;
      })
      .join('');
  }

  function gradeTest(e) {
    e.preventDefault();
    const formData = new FormData(els.activeForm);
    const smartGrading = getSettings().smartGrading;
    const reviewRows = [];
    const missedMap = new Map();
    let total = 0;
    let correct = 0;

    for (const q of questions) {
      if (q.type === 'match') {
        q.items.forEach((it, i) => {
          total += 1;
          const userVal = String(formData.get(`${q.id}_${i}`) ?? '');
          const ok = userVal === it.answer;
          if (ok) correct += 1;
          else missedMap.set(it.card.id, it.card);
          reviewRows.push({
            prompt: it.prompt,
            userAnswer: userVal || '(blank)',
            expected: it.answer,
            status: ok ? 'exact' : 'wrong',
            type: 'Match',
          });
        });
      } else if (q.type === 'mcq') {
        total += 1;
        const userVal = String(formData.get(q.id) ?? '');
        const ok = userVal === q.pair.answer;
        if (ok) correct += 1;
        else missedMap.set(q.card.id, q.card);
        reviewRows.push({
          prompt: q.pair.prompt,
          userAnswer: userVal || '(blank)',
          expected: q.pair.answer,
          status: ok ? 'exact' : 'wrong',
          type: 'MCQ',
        });
      } else if (q.type === 'tf') {
        total += 1;
        const userVal = String(formData.get(q.id) ?? '');
        const expectedStr = q.isActuallyTrue ? 'true' : 'false';
        const ok = userVal === expectedStr;
        if (ok) correct += 1;
        else missedMap.set(q.card.id, q.card);
        reviewRows.push({
          prompt: `${q.pair.prompt} = ${q.shownAnswer}`,
          userAnswer: userVal || '(blank)',
          expected: `${q.isActuallyTrue ? 'True' : 'False'} (${q.pair.answer})`,
          status: ok ? 'exact' : 'wrong',
          type: 'T/F',
        });
      } else {
        total += 1;
        const userVal = String(formData.get(q.id) ?? '');
        const res = gradeAnswer(userVal, q.pair.answer, { smartGrading });
        if (res.isCorrect) correct += 1;
        else missedMap.set(q.card.id, q.card);
        reviewRows.push({
          prompt: q.pair.prompt,
          userAnswer: userVal || '(blank)',
          expected: q.pair.answer,
          status: res.status,
          type: 'Written',
        });
      }
    }

    lastMissedCards = Array.from(missedMap.values());
    const pct = total > 0 ? Math.round((correct / total) * 100) : 0;

    els.activeForm.classList.add('hidden');
    els.results.classList.remove('hidden');
    els.results.innerHTML = `
      <div class="card score-hero">
        <div class="score-value">${pct}%</div>
        <p class="muted">${correct} of ${total} correct</p>
        <div class="empty-actions">
          ${lastMissedCards.length > 0 ? `<button type="button" class="btn btn-soft-amber" id="btn-retry-missed">Retry Missed Only (${lastMissedCards.length})</button>` : ''}
          <button type="button" class="btn btn-primary" id="btn-new-random-test">New Random Test</button>
          <button type="button" class="btn btn-secondary" id="btn-test-config-again">Change Settings</button>
        </div>
      </div>

      <div class="card" style="margin-top:0.9rem;">
        <h3 class="section-title" style="margin-bottom:0.75rem;">Answer Review</h3>
        <div class="table-wrap">
          <table class="preview-table review-table">
            <thead>
              <tr>
                <th>Type</th>
                <th>Prompt</th>
                <th>Your Answer</th>
                <th>Correct Answer</th>
                <th>Result</th>
              </tr>
            </thead>
            <tbody>
              ${reviewRows
                .map(
                  (r) => `
                <tr>
                  <td data-label="Type"><span class="badge">${r.type}</span></td>
                  <td data-label="Prompt">${esc(r.prompt)}</td>
                  <td data-label="Your Answer">${esc(r.userAnswer)}</td>
                  <td data-label="Correct Answer">${esc(r.expected)}</td>
                  <td data-label="Result">
                    <span class="badge ${r.status === 'exact' ? 'badge-emerald' : r.status === 'almost' ? 'badge-amber' : 'badge-rose'}">
                      ${r.status === 'exact' ? '✓ Correct' : r.status === 'almost' ? '~ Almost' : '✗ Wrong'}
                    </span>
                  </td>
                </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    els.results.querySelector('#btn-retry-missed')?.addEventListener('click', () => generateTest(lastMissedCards));
    els.results.querySelector('#btn-new-random-test')?.addEventListener('click', () => generateTest());
    els.results.querySelector('#btn-test-config-again')?.addEventListener('click', openConfig);
  }

  function openConfig() {
    els.config.classList.remove('hidden');
    els.activeForm.classList.add('hidden');
    els.results.classList.add('hidden');
    updateConfigUI();
  }

  els.startBtn.addEventListener('click', () => generateTest());
  els.starredOnly.addEventListener('change', updateConfigUI);
  els.activeForm.addEventListener('submit', gradeTest);

  return {
    open: openConfig,
  };
}
