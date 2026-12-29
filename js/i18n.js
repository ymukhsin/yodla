/**
 * Yodla — Lightweight i18n (English + Uzbek)
 *
 * Keys are the English source strings, so English always works and a missing
 * translation simply falls back to English. Uzbek uses ' (U+0027) apostrophes
 * to match the seed vocabulary content.
 *
 * Static HTML is translated in place by applyI18n(): it remembers each text
 * node's original English so switching languages back and forth is lossless.
 * Dynamic (JS-generated) strings go through t().
 */

const DICT = {
  uz: {
    /* Shell / navigation */
    'Yodla — Korean ↔ Uzbek Flashcards & Quiz': 'Yodla — Koreyscha ↔ o‘zbekcha kartochkalar va testlar',
    'Go to Yodla Home': 'Yodla bosh sahifasiga o‘tish',
    'Primary navigation': 'Asosiy navigatsiya',
    'Bulk Import / Export': 'Ommaviy import / eksport',
    'Import': 'Import',
    'Settings': 'Sozlamalar',
    'Toggle dark or light theme': 'Mavzuni almashtirish',
    'Toggle theme': 'Mavzuni almashtirish',
    'Close modal': 'Oynani yopish',

    /* Home */
    'Your Sets': 'To‘plamlaringiz',
    'Flashcards, SM-2 review, adaptive Learn & quizzes — 100% offline.': 'Kartochkalar, SM-2 takrorlash, moslashuvchan o‘rganish va testlar — 100% oflayn.',
    '+ New Set': '+ Yangi to‘plam',
    'Bulk Import': 'Ommaviy import',
    'Search sets or vocabulary…': 'To‘plam yoki so‘zlarni qidirish…',
    'Search sets or vocabulary': 'To‘plam yoki so‘zlarni qidirish',
    'Study direction': 'O‘rganish yo‘nalishi',
    'Mixed': 'Aralash',
    'No sets found': 'To‘plamlar topilmadi',
    'Create your first vocabulary set or paste hundreds of words with Bulk Import.': 'Birinchi so‘zlar to‘plamini yarating yoki yuzlab so‘zni ommaviy import orqali joylang.',
    '+ Create Set': '+ To‘plam yaratish',
    'Open Bulk Importer': 'Ommaviy importni ochish',

    /* Set detail */
    '← Back': '← Orqaga',
    'Export': 'Eksport',
    'Delete': 'O‘chirish',
    'Set title (e.g. TOPIK I Chapter 3)': 'To‘plam nomi (masalan: TOPIK I 3-bob)',
    'Set title': 'To‘plam nomi',
    'Optional description…': 'Izoh (majburiy emas)…',
    'Set description': 'To‘plam izohi',
    'Flashcards': 'Kartochkalar',
    '3D flip, SM-2 & audio': '3D aylantirish, SM-2 va ovoz',
    'Learn': 'O‘rganish',
    'Adaptive MCQ + typed': 'Moslashuvchan test + yozish',
    'Test': 'Test',
    'Mixed quiz & review': 'Aralash test va tahlil',
    'Cards': 'Kartochkalar',
    '★ Starred only': '★ Faqat sevimlilar',
    '+ Add Card': '+ Karta qo‘shish',
    'Korean term': 'Koreyscha so‘z',
    'Uzbek meaning': 'O‘zbekcha ma’nosi',
    'Listen Korean': 'Koreyscha eshitish',
    'Star card': 'Sevimliga qo‘shish',
    'Delete card': 'Kartani o‘chirish',
    'No starred cards yet.': 'Sevimli kartalar hali yo‘q.',
    'Add your first card above or use Bulk Import.': 'Yuqorida birinchi kartani qo‘shing yoki ommaviy importdan foydalaning.',

    /* Import / export */
    'Smart Bulk Import / Export': 'Aqlli ommaviy import / eksport',
    'Import into': 'Qaysi to‘plamga',
    '+ Create new set': '+ Yangi to‘plam',
    'New set title (e.g. TOPIK Vocabulary)': 'Yangi to‘plam nomi (masalan: TOPIK lug‘ati)',
    'Term / Definition separator': 'So‘z / tarjima ajratgichi',
    'Auto-detect (recommended)': 'Avtomatik aniqlash (tavsiya)',
    'Tab (\\t — Excel / Sheets / Quizlet)': 'Tab (\\t — Excel / Sheets / Quizlet)',
    'Dash ( - , — , – )': 'Chiziqcha ( - , — , – )',
    'Comma ( , )': 'Vergul ( , )',
    'Colon / Equals ( : or = )': 'Ikki nuqta / teng ( : yoki = )',
    'Multiple spaces (2+)': 'Bir nechta probel (2+)',
    'Smart Space (Korean ↔ Uzbek script switch)': 'Aqlli probel (koreys ↔ o‘zbek alifbosi almashinuvi)',
    'Custom separator…': 'Maxsus ajratgich…',
    'Custom separator': 'Maxsus ajratgich',
    'e.g. :: or |': 'masalan: :: yoki |',
    'Row separator': 'Qator ajratgichi',
    'Auto': 'Avto',
    'New line': 'Yangi qator',
    'Semicolon ( ; )': 'Nuqtali vergul ( ; )',
    'Strip leading numbers (1., 2), -)': 'Boshidagi raqamlarni olib tashlash (1., 2), -)',
    'Skip duplicates': 'Takrorlarni o‘tkazib yuborish',
    'Paste your word list (supports 500+ words, HTML tags auto-stripped)': 'So‘zlar ro‘yxatini joylang (500+ so‘z, HTML teglar avtomatik tozalanadi)',
    'Quick fill:': 'Tez to‘ldirish:',
    'Tab': 'Tab',
    'Dash + HTML': 'Chiziqcha + HTML',
    'Space stream (KO↔UZ)': 'Probel oqimi (KO↔UZ)',
    'Live Preview': 'Jonli ko‘rinish',
    'Status': 'Holat',
    'Show all rows': 'Barcha qatorlarni ko‘rsatish',
    'Select set to export': 'Eksport uchun to‘plamni tanlang',
    'Quizlet Format (Tab + New line)': 'Quizlet formati (Tab + yangi qator)',
    "Paste directly into Quizlet's Import box.": 'To‘g‘ridan-to‘g‘ri Quizlet import maydoniga joylang.',
    'Copy': 'Nusxalash',
    'Download .txt': 'Yuklab olish .txt',
    'Spreadsheet CSV': 'Jadval CSV',
    'Opens cleanly in Excel & Google Sheets.': 'Excel va Google Sheets’da to‘g‘ri ochiladi.',
    'Download .csv': 'Yuklab olish .csv',
    'Full JSON Backup': 'To‘liq JSON zaxira',
    'All sets, stars, settings & SM-2 progress.': 'Barcha to‘plamlar, yulduzchalar, sozlamalar va SM-2 natijalari.',
    'Download Backup .json': 'Zaxirani yuklab olish .json',
    'Preview (Quizlet Tab format)': 'Ko‘rinish (Quizlet Tab formati)',

    /* Flashcards */
    '← Set': '← To‘plam',
    'Shuffle': 'Aralashtirish',
    'Shuffle deck': 'To‘plamni aralashtirish',
    '★ Starred': '★ Sevimlilar',
    'Due': 'Navbatda',
    'Flashcard — press Space or click to flip': 'Kartochka — aylantirish uchun Space yoki bosing',
    'Play audio': 'Tinglash',
    'Play slow (0.75x)': 'Sekin ijro (0.75x)',
    'Star card (S)': 'Sevimliga qo‘shish (S)',
    'Star (S)': 'Sevimli (S)',
    'Tap or press Space to flip': 'Aylantirish uchun bosing yoki Space',
    'Previous card': 'Oldingi karta',
    'Next card': 'Keyingi karta',
    '← Prev': '← Oldingi',
    'Next →': 'Keyingi →',
    'Still learning': 'Hali o‘rganyapman',
    'Got it': 'Tushundim',
    'Again': 'Qayta',
    'Hard': 'Qiyin',
    'Good': 'Yaxshi',
    'Easy': 'Oson',
    'Shortcuts: Space flip · ←/→ move · S star · 1–4 SM-2': 'Klavishalar: Space — aylantirish · ←/→ — harakat · S — sevimli · 1–4 — SM-2',
    'SM-2 Spaced Repetition rating': 'SM-2 takrorlash bahosi',

    /* Learn */
    'Flashcards study mode': 'Kartochkalar rejimi',
    'Learn adaptive study mode': 'Moslashuvchan o‘rganish rejimi',
    'Stage 1 · MCQ': '1-bosqich · Test',
    'Stage 1 · Multiple Choice': '1-bosqich · Bir nechta variant',
    'Stage 2 · Written Recall': '2-bosqich · Yozib javob',
    'Type your answer…': 'Javobingizni yozing…',
    'Check': 'Tekshirish',
    'Continue →': 'Davom etish →',
    'Star': 'Sevimli',
    'Type Korean (Hangul)…': 'Koreyscha yozing (hangul)…',
    'Type Uzbek meaning…': 'O‘zbekcha javobni yozing…',
    'Type English…': 'Inglizcha yozing…',
    'Interval: {i} · Ease: {e} · Reps: {r}': 'Interval: {i} · Osonlik: {e} · Takror: {r}',
    'now': 'hozir',
    'Starred card ★': 'Sevimliga qo‘shildi ★',
    'Removed star': 'Sevimlilardan olindi',
    'Scheduled next review in {i}': 'Keyingi takrorlash: {i} dan keyin',
    'Deck shuffled': 'To‘plam aralashtirildi',
    'No sets': 'To‘plam yo‘q',
    'Term': 'So‘z',
    'Meaning': 'Ma’nosi',
    'Listen': 'Tinglash',
    '⇄ Swap {a} ↔ {b}': '⇄ {a} ↔ {b} almashtirish',
    'Quizlet format': 'Quizlet formati',
    'Share': 'Ulashish',
    'Share this set': 'Bu to‘plamni ulashish',
    'Send this link to a friend. When they open it and tap Import, the cards are added to their library.': 'Havolani do‘stingizga yuboring. U havolani ochib «Import» tugmasini bossa, kartalar uning to‘plamiga qo‘shiladi.',
    'Share link': 'Ulashish havolasi',
    'Copy link': 'Havolani nusxalash',
    'Close': 'Yopish',
    'This share link is invalid or damaged.': 'Bu ulashish havolasi noto‘g‘ri yoki buzilgan.',
    'Import shared set: {title}?': '«{title}» to‘plami qo‘shilsinmi?',
    'Add to my sets': 'To‘plamlarimga qo‘shish',
    'Shared set added: {title}': 'To‘plam qo‘shildi: {title}',
    'No cards match this filter': 'Bu filtrga mos karta yo‘q',
    'Try turning off "Starred" or "Due" filters, or add cards to this set.': '«Sevimlilar» yoki «Navbatda» filtrini o‘chirib ko‘ring yoki to‘plamga karta qo‘shing.',
    'Show All Cards': 'Barcha kartalarni ko‘rsatish',
    'Session Complete!': 'Sessiya tugadi!',
    'Got it: {g} · Still learning: {l}': 'Tushundim: {g} · Hali o‘rganyapman: {l}',
    'Study Still Learning Only': 'Faqat o‘rganilayotganlarni takrorlash',
    'Restart Deck': 'To‘plamni qaytadan boshlash',
    ' · Learning': ' · O‘rganilmoqda',
    'No cards to study': 'O‘rganish uchun karta yo‘q',
    'Turn off "Starred" filter or add cards to this set.': '«Sevimlilar» filtrini o‘chiring yoki to‘plamga karta qo‘shing.',
    '100% Mastered!': '100% o‘zlashtirildi!',
    'You completed both MCQ and typed recall for all {n} cards.': 'Barcha {n} karta uchun test va yozma javobni bajardingiz.',
    'Practice Again': 'Yana mashq qilish',
    'Correct! Moving to typed recall next.': 'To‘g‘ri! Endi yozib javob berish.',
    'Not quite. Correct answer: {a}': 'Xato. To‘g‘ri javob: {a}',
    '{i} / {n} mastered': '{i} / {n} o‘zlashtirildi',

    /* Test / quiz */
    'Test and practice quiz': 'Test va mashq',
    'Practice Test': 'Mashq testi',
    'Configure your test': 'Testni sozlash',
    'Question count (max': 'Savollar soni (maks',
    'Direction': 'Yo‘nalish',
    'Question types': 'Savol turlari',
    'Multiple Choice': 'Bir nechta variant',
    'True / False': 'To‘g‘ri / noto‘g‘ri',
    'Matching Pairs': 'Juftlarni moslashtirish',
    'Written Recall': 'Yozib javob berish',
    '★ Starred cards only': '★ Faqat sevimli kartalar',
    'Start Test': 'Testni boshlash',
    'Check Answers': 'Javoblarni tekshirish',
    'Matching Pairs (#{a}–{b})': 'Juftlarni moslashtirish (#{a}–{b})',
    'Choose match…': 'Mosini tanlang…',
    'Question {n} · Multiple Choice': '{n}-savol · Bir nechta variant',
    'Question {n} · True / False': '{n}-savol · To‘g‘ri / noto‘g‘ri',
    'Question {n} · Written Recall': '{n}-savol · Yozib javob',
    'True': 'To‘g‘ri',
    'False': 'Noto‘g‘ri',
    '{c} of {t} correct': '{t} ta savoldan {c} tasi to‘g‘ri',
    'Retry Missed Only ({n})': 'Faqat xatolarni takrorlash ({n})',
    'New Random Test': 'Yangi tasodifiy test',
    'Change Settings': 'Sozlamalarni o‘zgartirish',
    'Answer Review': 'Javoblar tahlili',
    'Type': 'Tur',
    'Prompt': 'Savol',
    'Your Answer': 'Javobingiz',
    'Correct Answer': 'To‘g‘ri javob',
    'Result': 'Natija',
    '✓ Correct': '✓ To‘g‘ri',
    '~ Almost': '~ Deyarli',
    '✗ Wrong': '✗ Xato',
    '(blank)': '(bo‘sh)',
    'Match': 'Juftlash',
    'MCQ': 'Test',
    'T/F': 'T/N',
    'Written': 'Yozma',

    /* Settings */
    '← Home': '← Bosh sahifa',
    'Settings & Backup': 'Sozlamalar va zaxira',
    'Appearance & Study': 'Ko‘rinish va o‘qish',
    'Language': 'Til',
    'Interface language': 'Interfeys tili',
    'Languages': 'Tillar',
    'Auto (browser)': 'Avtomatik (brauzer)',
    'English': 'English',
    'O‘zbekcha': 'O‘zbekcha',
    'Theme': 'Mavzu',
    'Match device or pick manually': 'Qurilmaga moslash yoki qo‘lda tanlash',
    'System': 'Tizim',
    'Light': 'Yorug‘',
    'Dark': 'Qorong‘i',
    'Smart Grading': 'Aqlli tekshirish',
    'Accept Uzbek apostrophe variants, synonyms & minor typos (Hangul stays strict)': 'O‘zbekcha apostrof turlari, sinonimlar va kichik xatolarni qabul qiladi (koreyscha qat’iy qoladi)',
    'Auto-play audio': 'Ovozni avtomatik ijro etish',
    'Speak card automatically when flipping in Flashcards': 'Kartochkalarda aylantirganda javob ovozi avtomatik chiqadi',
    'Slow Shadowing (0.75×)': 'Sekin takrorlash (0.75×)',
    'Default playback speed for pronunciation': 'Talaffuz uchun standart ijro tezligi',
    'Voice Status': 'Ovoz holati',
    'Checking browser voices…': 'Brauzer ovozlari tekshirilmoqda…',
    'Test {lang} 🔊': '{lang} sinash 🔊',
    'Backup & Restore': 'Zaxira va tiklash',
    'Storage used: 0 KB': 'Xotira band: 0 KB',
    'Download JSON Backup': 'JSON zaxirani yuklab olish',
    'Restore JSON Backup': 'JSON zaxiradan tiklash',

    /* Modal / toast */
    'Create New Set': 'Yangi to‘plam yaratish',
    'Title': 'Nomi',
    'e.g. TOPIK I Verbs': 'masalan: TOPIK I fe’llari',
    'Description (optional)': 'Izoh (majburiy emas)',
    'Short note about this deck': 'To‘plam haqida qisqa izoh',
    'Cancel': 'Bekor qilish',
    'Create Set': 'To‘plam yaratish',
    'Undo': 'Qaytarish',

    /* Dynamic / toasts */
    '{n} cards': '{n} karta',
    '{n} due': '{n} navbatda',
    'All caught up': 'Hammasi bajarilgan',
    '{n}% mastery': '{n}% o‘zlashtirilgan',
    'Mastery {n}%': 'O‘zlashtirish {n}%',
    '{n} due today': 'Bugun {n} ta navbatda',
    '★ {n} starred': '★ {n} sevimli',
    '{n}% mastered': '{n}% o‘zlashtirildi',
    'Card added': 'Karta qo‘shildi',
    'Card deleted': 'Karta o‘chirildi',
    'Created "{title}"': '«{title}» yaratildi',
    'Deleted "{title}"': '«{title}» o‘chirildi',
    'Swapped {a} ↔ {b} columns': '{a} ↔ {b} ustunlari almashtirildi',
    'Imported {n} into "{title}"': '«{title}» to‘plamiga {n} import qilindi',
    'Copied {label}': '{label} nusxalandi',
    'Copy failed — use Download instead': 'Nusxalash muvaffaqiyatsiz — yuklab olishdan foydalaning',
    'Backup downloaded': 'Zaxira yuklab olindi',
    'Restored {n} sets from backup': 'Zaxiradan {n} ta to‘plam tiklandi',
    'Failed to read backup file': 'Zaxira faylini o‘qib bo‘lmadi',
    'Untitled Set': 'Nomsiz to‘plam',
    'Imported Set ({n})': 'Import qilingan to‘plam ({n})',
    'Imported via Yodla Bulk Importer': 'Yodla ommaviy import orqali qo‘shilgan',
    'Detected: {d} · Parsed: {n} · Duplicates: {x} · Skipped lines: {y} · Ready to import: {z}': 'Aniqlandi: {d} · Tahlil: {n} · Takrorlar: {x} · O‘tkazilgan qatorlar: {y} · Importga tayyor: {z}',
    'Import {n}': 'Import qilish: {n}',
    'Malformed / Skipped ({n}):': 'Buzuq / o‘tkazib yuborilgan ({n}):',
    'Line {n}:': '{n}-qator:',
    '…and {n} more': '…yana {n} ta',
    'Skip dupe': 'Takror — o‘tkaziladi',
    'Duplicate': 'Takror',
    'Ready': 'Tayyor',
    'Remove row': 'Qatorni olib tashlash',
    'Show all {n} rows': 'Barcha {n} qatorni ko‘rsatish',
    'Web Speech API is not supported in this browser.': 'Bu brauzerda ovozli o‘qish (Web Speech API) qo‘llab-quvvatlanmaydi.',
    'Storage used: {kb} KB (~{p}% of typical 5 MB browser quota)': 'Xotira band: {kb} KB (brauzerning odatiy 5 MB kvotasining ~{p}%)',
    'No voice': 'ovoz yo‘q',
    'Browser default': 'brauzer standarti',
    'Storage is full! Please export a JSON backup and delete unused sets.': 'Xotira to‘ldi! JSON zaxira yuklab oling va keraksiz to‘plamlarni o‘chiring.',
    'Could not save changes to browser storage.': 'O‘zgarishlarni brauzer xotirasiga saqlab bo‘lmadi.',
    'Invalid backup file: missing "sets" array.': 'Zaxira fayli noto‘g‘ri: «sets» ro‘yxati yo‘q.',
    'Invalid JSON: {msg}': 'Noto‘g‘ri JSON: {msg}',

    /* Smart grading */
    'No answer entered.': 'Javob yozilmadi.',
    'Expected answer is empty.': 'Kutilgan javob bo‘sh.',
    'Correct!': 'To‘g‘ri!',
    'Incorrect (strict mode). Expected: {e}': 'Xato (qat’iy rejim). Kutilgan: {e}',
    'Almost right (typo accepted). Exact spelling: {e}': 'Deyarli to‘g‘ri (xato qabul qilindi). To‘g‘ri yozilishi: {e}',
    'Incorrect (Hangul requires an exact match). Expected: {e}': 'Xato (hangul aniq yozilishi kerak). Kutilgan: {e}',
    'Incorrect. Expected: {e}': 'Xato. Kutilgan: {e}',
    'No cards available for test.': 'Test uchun kartalar yo‘q.',
    'Select at least one question type.': 'Kamida bitta savol turini tanlang.',

  },
};

let lang = 'en';

/** Languages the UI can render. */
export const SUPPORTED = ['en', 'uz'];

/** Base language codes used by language pairs. */
export const LANGS = {
  ko: { code: 'KO', en: 'Korean', uz: 'Koreyscha' },
  uz: { code: 'UZ', en: 'Uzbek', uz: 'O‘zbekcha' },
  en: { code: 'EN', en: 'English', uz: 'Inglizcha' },
};

export function getLang() {
  return lang;
}

export function setLang(next) {
  lang = SUPPORTED.includes(next) ? next : 'en';
  return lang;
}

/** True when `key` has an Uzbek translation. */
export function hasTranslation(key) {
  return Boolean(DICT.uz[key]);
}

/**
 * Translates `key` into the active language, then fills {placeholders}.
 * Unknown keys return the key itself (English fallback).
 */
export function t(key, vars) {
  const table = lang !== 'en' ? DICT[lang] : null;
  let out = (table && table[key]) || key;
  if (vars) {
    out = out.replace(/\{(\w+)\}/g, (m, name) => (name in vars ? String(vars[name]) : m));
  }
  return out;
}

/** Display name of a base language code in the active UI language. */
export function langName(code) {
  const meta = LANGS[code];
  if (!meta) return String(code || '').toUpperCase();
  return lang === 'uz' ? meta.uz : meta.en;
}

/** Short code ("KO", "UZ", "EN") for a base language code. */
export function langCode(code) {
  return (LANGS[code]?.code || String(code || '').toUpperCase());
}

/* ----------------------------------------------------------------------------
   Static DOM pass: translate the HTML shell in place, remembering originals.
   -------------------------------------------------------------------------- */

const textOriginals = new WeakMap(); // Text node -> original English value
const attrOriginals = new WeakMap(); // Element -> { attr: original English }
const ATTRS = ['placeholder', 'title', 'aria-label'];

function translateString(source) {
  if (lang === 'en') return source;
  const core = source.trim();
  if (!core) return source;
  const hit = DICT[lang] && DICT[lang][core];
  if (!hit) return source;
  const lead = source.slice(0, source.indexOf(core));
  const trail = source.slice(source.indexOf(core) + core.length);
  return lead + hit + trail;
}

/**
 * Applies the active language to static markup under `root`.
 * Safe to call repeatedly and when switching languages both ways.
 */
export function applyI18n(root = document.body) {
  if (!root) return;

  // 1) Elements with an explicit data-i18n="English source" key.
  root.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n;
    if (!key) return;
    el.textContent = t(key);
  });

  // 2) Bare text nodes.
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (!node.parentElement) return NodeFilter.FILTER_REJECT;
      if (node.parentElement.closest('[data-i18n]')) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  let node = walker.nextNode();
  while (node) {
    if (!textOriginals.has(node)) textOriginals.set(node, node.nodeValue);
    const original = textOriginals.get(node);
    const next = translateString(original);
    if (node.nodeValue !== next) node.nodeValue = next;
    node = walker.nextNode();
  }

  // 3) Translatable attributes.
  root.querySelectorAll('[placeholder], [title], [aria-label]').forEach((el) => {
    if (!attrOriginals.has(el)) attrOriginals.set(el, {});
    const store = attrOriginals.get(el);
    ATTRS.forEach((attr) => {
      if (!el.hasAttribute(attr)) return;
      const current = el.getAttribute(attr);
      if (!(attr in store)) {
        store[attr] = current;
      } else if (current !== store.__applied?.[attr] && current !== store[attr]) {
        // JS rewrote this attribute since our last pass -> treat it as the new source
        store[attr] = current;
      }
      const next = translateString(store[attr]);
      if (!store.__applied) store.__applied = {};
      store.__applied[attr] = next;
      el.setAttribute(attr, next);
    });
  });
}
