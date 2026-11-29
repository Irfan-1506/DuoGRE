// DuoGRE — Duolingo-style Navy Blue GRE 333 App (v2 with 3 registers per word & mobile fixes)
const WORDS = window.GRE_WORDS_333 || [];
const WORDS_PER_LESSON = 5;
const LESSONS_PER_UNIT = 5;

const STORAGE_KEY = 'duogre_navy_state_v1';

const DEFAULT_STATE = {
  xp: 0,
  streak: 1,
  hearts: 5,
  completedLessons: [],
  masteredWordIds: [],
  missedWordIds: [],
  lessonsToday: 0,
  perfectLessonsToday: 0,
  unlockAll: false,
};

let state = loadState();
let currentTab = 'learn';
let wordBankFilter = 'all';
let wordBankQuery = '';
let session = null;
let confirmActionCallback = null;

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_STATE };
    return { ...DEFAULT_STATE, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_STATE };
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  updateSidebarStats();
}

function getLessons() {
  const lessons = [];
  for (let i = 0; i < WORDS.length; i += WORDS_PER_LESSON) {
    const chunk = WORDS.slice(i, i + WORDS_PER_LESSON);
    const num = Math.floor(i / WORDS_PER_LESSON) + 1;
    const first = chunk[0].baseWord;
    const last = chunk[chunk.length - 1].baseWord;
    lessons.push({
      id: num,
      title: `${first} – ${last}`,
      words: chunk,
    });
  }
  return lessons;
}

function getUnits() {
  const lessons = getLessons();
  const units = [];
  for (let i = 0; i < lessons.length; i += LESSONS_PER_UNIT) {
    const slice = lessons.slice(i, i + LESSONS_PER_UNIT);
    const num = Math.floor(i / LESSONS_PER_UNIT) + 1;
    const firstWord = slice[0].words[0].baseWord;
    const lastLesson = slice[slice.length - 1];
    const lastWord = lastLesson.words[lastLesson.words.length - 1].baseWord;
    units.push({
      id: num,
      title: `${firstWord} to ${lastWord}`,
      lessons: slice,
    });
  }
  return units;
}

function isLessonUnlocked(lessonId) {
  if (state.unlockAll) return true;
  if (lessonId === 1) return true;
  return state.completedLessons.includes(lessonId - 1) || state.completedLessons.includes(lessonId);
}

function getNextLessonId() {
  const lessons = getLessons();
  for (const l of lessons) {
    if (!state.completedLessons.includes(l.id)) return l.id;
  }
  return 1;
}

// Helper to get the 3 contextual sentences for any word
function getWordSentences(w) {
  if (Array.isArray(w.sentences) && w.sentences.length > 0) {
    return w.sentences;
  }
  return [{
    style: 'Generic',
    text: w.sentence,
    before: w.sentenceBefore,
    answer: w.answerWord,
    after: w.sentenceAfter,
  }];
}

function styleTagClass(style) {
  const s = style.toLowerCase();
  if (s.includes('royal') || s.includes('formal')) return 'royal';
  if (s.includes('alternate')) return 'alternate';
  return 'generic';
}

function styleTagLabel(style) {
  if (style.toLowerCase().includes('royal')) return '👑 Formal (British Royal)';
  return style;
}

function renderSentencesBlock(w) {
  const sents = getWordSentences(w);
  return `
    <div class="sentences-stack">
      ${sents.map((s) => `
        <div class="sentence-item">
          <div class="sentence-item-head">
            <span class="style-tag ${styleTagClass(s.style)}">${escapeHtml(styleTagLabel(s.style))}</span>
            <button class="mini-tts-btn" onclick="speakWord('${escapeAttr(s.text)}')" title="Listen to sentence">🔊</button>
          </div>
          <div class="sentence-item-text">
            ${escapeHtml(s.before)}<strong>${escapeHtml(s.answer)}</strong>${escapeHtml(s.after)}
          </div>
        </div>
      `).join('')}
    </div>
  `;
}

// ===== Navigation & Rendering =====
function switchTab(tab) {
  currentTab = tab;
  document.querySelectorAll('.nav-item, .mobile-nav-item').forEach((el) => {
    el.classList.toggle('active', el.dataset.tab === tab);
  });
  window.scrollTo({ top: 0, behavior: 'instant' });
  renderMain();
}

function updateSidebarStats() {
  const setTxt = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };
  setTxt('stat-streak', state.streak);
  setTxt('stat-xp', state.xp);
  setTxt('stat-hearts', state.hearts);
  setTxt('m-stat-streak', state.streak);
  setTxt('m-stat-xp', state.xp);
  setTxt('m-stat-hearts', state.hearts);

  const mastered = state.masteredWordIds.length;
  const pct = WORDS.length ? Math.round((mastered / WORDS.length) * 100) : 0;
  setTxt('mastery-pct', `${pct}%`);
  setTxt('mastery-summary', `${mastered} / ${WORDS.length} words mastered • ${state.completedLessons.length} / ${getLessons().length} lessons`);
  const bar = document.getElementById('mastery-bar');
  if (bar) bar.style.width = `${pct}%`;

  const toggle = document.getElementById('unlock-all-toggle');
  if (toggle) toggle.checked = !!state.unlockAll;

  const missedCount = state.missedWordIds.length;
  setTxt('weak-words-copy', missedCount > 0
    ? `You have ${missedCount} missed word${missedCount > 1 ? 's' : ''} ready for review.`
    : 'Drill a custom 5-word mix of meanings, gaps, and sentences.');

  renderSidebarQuests();
}

function getQuestsData() {
  return [
    { title: 'Complete 1 GRE Lesson', progress: Math.min(state.lessonsToday, 1), target: 1, reward: '+20 XP' },
    { title: 'Earn 50 XP Today', progress: Math.min(state.xp, 50), target: 50, reward: '💎' },
    { title: 'Master 10 High-Freq Words', progress: Math.min(state.masteredWordIds.length, 10), target: 10, reward: '🏅' },
  ];
}

function renderSidebarQuests() {
  const container = document.getElementById('sidebar-quests');
  if (!container) return;
  const quests = getQuestsData();
  container.innerHTML = quests.map((q) => {
    const pct = Math.round((q.progress / q.target) * 100);
    return `
      <div class="quest-row">
        <div class="quest-top">
          <span>${q.title}</span>
          <span>${q.progress}/${q.target} ${q.reward}</span>
        </div>
        <div class="mini-progress-track">
          <div class="mini-progress-fill" style="width:${pct}%"></div>
        </div>
      </div>
    `;
  }).join('');
}

function renderMain() {
  const root = document.getElementById('main-content');
  if (!root) return;
  if (currentTab === 'learn') renderLearnPath(root);
  else if (currentTab === 'practice') renderPracticeTab(root);
  else if (currentTab === 'quests') renderQuestsTab(root);
  else if (currentTab === 'wordbank') renderWordBankTab(root);
  else if (currentTab === 'profile') renderProfileTab(root);
}

function renderLearnPath(root) {
  const units = getUnits();
  const nextId = getNextLessonId();
  const isNarrow = window.innerWidth <= 480;
  const offsets = isNarrow ? [0, -32, -48, -32, 0] : [0, -46, -70, -46, 0];

  root.innerHTML = units.map((unit) => {
    const allDone = unit.lessons.every((l) => state.completedLessons.includes(l.id));
    const nodesHtml = unit.lessons.map((lesson, idx) => {
      const done = state.completedLessons.includes(lesson.id);
      const unlocked = isLessonUnlocked(lesson.id);
      const isCurrent = lesson.id === nextId;
      const offset = offsets[idx % offsets.length];
      const cls = done ? 'completed' : unlocked ? 'unlocked' : 'locked';
      const icon = done ? '✓' : unlocked ? '★' : '🔒';
      return `
        <div class="path-node-wrap ${isCurrent ? 'has-start' : ''}" style="transform: translateX(${offset}px);">
          ${isCurrent ? '<div class="start-bubble">START</div>' : ''}
          <button
            class="path-node ${cls}"
            ${unlocked ? `onclick="startLesson(${lesson.id})"` : 'disabled'}
            title="Lesson ${lesson.id}: ${lesson.title}"
          >${icon}</button>
          <div class="path-node-label">L${lesson.id}: ${lesson.title}</div>
        </div>
      `;
    }).join('');

    return `
      <section class="unit-section">
        <div class="unit-banner ${allDone ? 'completed-unit' : ''}">
          <div>
            <div class="unit-kicker">SECTION 1, UNIT ${unit.id}</div>
            <div class="unit-title">${unit.title}</div>
            <div class="unit-subtitle">${unit.lessons.length} lessons • ${unit.lessons.reduce((a, b) => a + b.words.length, 0)} words</div>
          </div>
          <button class="guidebook-btn" onclick="openGuidebook(${unit.id})">📖 GUIDEBOOK</button>
        </div>
        <div class="path-column">
          ${nodesHtml}
        </div>
      </section>
    `;
  }).join('');
}

function renderPracticeTab(root) {
  const missedWords = WORDS.filter((w) => state.missedWordIds.includes(w.id));
  root.innerHTML = `
    <h1 class="page-title">Practice Hub</h1>
    <p class="page-subtitle">Sharpen your GRE vocabulary across Generic, Alternate, and Formal British Royal contexts.</p>

    <div class="sidebar-card" style="margin-bottom: 18px;">
      <h3>Mistakes Review (${missedWords.length})</h3>
      <p class="muted-text">${missedWords.length > 0
        ? 'Practice the exact words you missed in previous lessons.'
        : 'No missed words yet! Run a mixed 5-word review drill below.'}</p>
      <button class="btn-3d btn-primary" onclick="startPracticeSession()">START 5-WORD DRILL</button>
    </div>

    ${missedWords.length > 0 ? missedWords.map((w) => `
      <div class="word-card">
        <div class="word-card-top">
          <span class="word-card-title">${escapeHtml(w.word)}</span>
          <button class="tts-btn" onclick="speakWord('${escapeAttr(w.baseWord)}')">🔊 Pronounce</button>
        </div>
        <div class="word-card-meaning">${escapeHtml(w.meaning)}</div>
        ${renderSentencesBlock(w)}
      </div>
    `).join('') : ''}
  `;
}

function renderQuestsTab(root) {
  const quests = getQuestsData();
  root.innerHTML = `
    <h1 class="page-title">Daily Quests</h1>
    <p class="page-subtitle">Complete daily milestones to build your GRE streak.</p>
    <div class="sidebar-card">
      ${quests.map((q) => {
        const pct = Math.round((q.progress / q.target) * 100);
        return `
          <div class="quest-row">
            <div class="quest-top">
              <span>${q.title}</span>
              <span>${q.progress} / ${q.target} (${q.reward})</span>
            </div>
            <div class="mini-progress-track">
              <div class="mini-progress-fill" style="width:${pct}%"></div>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

function renderWordBankTab(root) {
  const filtered = filterWords();
  root.innerHTML = `
    <h1 class="page-title">GRE 333 Word Bank</h1>
    <p class="page-subtitle">All ${WORDS.length} Barron's high-frequency words with Generic, Alternate & Royal sentences.</p>

    <div class="search-bar-row">
      <input
        type="text"
        class="navy-input"
        placeholder="Search word, meaning, or sentence..."
        value="${escapeAttr(wordBankQuery)}"
        oninput="wordBankQuery=this.value; renderWordBankList()"
      />
    </div>

    <div class="filter-pills">
      <button class="filter-pill ${wordBankFilter === 'all' ? 'active' : ''}" onclick="setWordFilter('all')">All (${WORDS.length})</button>
      <button class="filter-pill ${wordBankFilter === 'mastered' ? 'active' : ''}" onclick="setWordFilter('mastered')">Mastered (${state.masteredWordIds.length})</button>
      <button class="filter-pill ${wordBankFilter === 'unlearned' ? 'active' : ''}" onclick="setWordFilter('unlearned')">Unlearned (${WORDS.length - state.masteredWordIds.length})</button>
    </div>

    <div id="word-bank-list"></div>
  `;
  renderWordBankList(filtered);
}

function filterWords() {
  return WORDS.filter((w) => {
    const mastered = state.masteredWordIds.includes(w.id);
    if (wordBankFilter === 'mastered' && !mastered) return false;
    if (wordBankFilter === 'unlearned' && mastered) return false;
    if (wordBankQuery) {
      const q = wordBankQuery.toLowerCase();
      const inSents = getWordSentences(w).some((s) => s.text.toLowerCase().includes(q));
      return w.word.toLowerCase().includes(q) || w.meaning.toLowerCase().includes(q) || inSents;
    }
    return true;
  });
}

function setWordFilter(f) {
  wordBankFilter = f;
  renderMain();
}

function renderWordBankList(preFiltered) {
  const listEl = document.getElementById('word-bank-list');
  if (!listEl) return;
  const items = preFiltered || filterWords();

  listEl.innerHTML = items.slice(0, 80).map((w) => {
    const lessonNum = Math.ceil(w.id / WORDS_PER_LESSON);
    const mastered = state.masteredWordIds.includes(w.id);
    return `
      <div class="word-card">
        <div class="word-card-top">
          <span class="word-card-title">${escapeHtml(w.word)} ${mastered ? '✅' : ''}</span>
          <div style="display:flex;gap:8px;align-items:center;">
            <button class="mini-tts-btn" onclick="speakWord('${escapeAttr(w.baseWord)}')">🔊</button>
            <span class="badge-navy">Lesson ${lessonNum}</span>
          </div>
        </div>
        <div class="word-card-meaning">${escapeHtml(w.meaning)}</div>
        ${renderSentencesBlock(w)}
      </div>
    `;
  }).join('') + (items.length > 80 ? `<p class="muted-text" style="text-align:center;margin-top:12px;">Showing first 80 of ${items.length} matches. Search above to jump to any word.</p>` : '');
}

function renderProfileTab(root) {
  const mastered = state.masteredWordIds.length;
  const pct = WORDS.length ? Math.round((mastered / WORDS.length) * 100) : 0;
  root.innerHTML = `
    <h1 class="page-title">Your GRE Profile</h1>
    <p class="page-subtitle">Barron's 333 High-Frequency Vocabulary Progress</p>

    <div class="summary-stats" style="justify-content:flex-start;margin-bottom:20px;">
      <div class="summary-stat-box">
        <div class="summary-stat-label">Total XP</div>
        <div class="summary-stat-val">💎 ${state.xp}</div>
      </div>
      <div class="summary-stat-box">
        <div class="summary-stat-label">Streak</div>
        <div class="summary-stat-val">🔥 ${state.streak}</div>
      </div>
      <div class="summary-stat-box">
        <div class="summary-stat-label">Mastered</div>
        <div class="summary-stat-val">${mastered}/333</div>
      </div>
      <div class="summary-stat-box">
        <div class="summary-stat-label">Completion</div>
        <div class="summary-stat-val">${pct}%</div>
      </div>
    </div>

    <div class="sidebar-card">
      <h3>Settings</h3>
      <label class="toggle-label">
        <input type="checkbox" ${state.unlockAll ? 'checked' : ''} onchange="toggleUnlockAll(this.checked)" />
        <span>Unlock all 67 lessons on the path</span>
      </label>
      <div style="padding-top:8px;">
        <button class="btn-3d btn-danger" onclick="resetProgress()">RESET ALL PROGRESS</button>
      </div>
    </div>
  `;
}

function toggleUnlockAll(val) {
  state.unlockAll = val;
  saveState();
  renderMain();
}

// ===== Custom In-App Confirmation Modal =====
function openConfirmModal({ title, desc, cancelText, okText, onConfirm }) {
  document.getElementById('confirm-title').textContent = title;
  document.getElementById('confirm-desc').textContent = desc;
  document.getElementById('confirm-cancel-btn').textContent = cancelText;
  const okBtn = document.getElementById('confirm-ok-btn');
  okBtn.textContent = okText;
  confirmActionCallback = onConfirm;
  okBtn.onclick = () => {
    const fn = confirmActionCallback;
    closeConfirmModal();
    if (fn) fn();
  };
  document.getElementById('confirm-modal').classList.remove('hidden');
}

function closeConfirmModal() {
  confirmActionCallback = null;
  document.getElementById('confirm-modal').classList.add('hidden');
}

function resetProgress() {
  openConfirmModal({
    title: 'Reset all progress?',
    desc: 'This will clear your XP, completed lessons, and mastered GRE words.',
    cancelText: 'CANCEL',
    okText: 'YES, RESET',
    onConfirm: () => {
      state = { ...DEFAULT_STATE };
      saveState();
      renderMain();
    },
  });
}

// ===== Guidebook Modal =====
function openGuidebook(unitId) {
  const unit = getUnits().find((u) => u.id === unitId);
  if (!unit) return;
  document.getElementById('guidebook-kicker').textContent = `SECTION 1, UNIT ${unit.id} GUIDEBOOK`;
  document.getElementById('guidebook-title').textContent = unit.title;
  const words = unit.lessons.flatMap((l) => l.words);
  document.getElementById('guidebook-body').innerHTML = words.map((w) => `
    <div class="word-card">
      <div class="word-card-top">
        <span class="word-card-title">${escapeHtml(w.word)}</span>
        <button class="tts-btn" onclick="speakWord('${escapeAttr(w.baseWord)}')">🔊 Pronounce</button>
      </div>
      <div class="word-card-meaning">${escapeHtml(w.meaning)}</div>
      ${renderSentencesBlock(w)}
    </div>
  `).join('');
  document.getElementById('guidebook-modal').classList.remove('hidden');
}

function closeGuidebook() {
  document.getElementById('guidebook-modal').classList.add('hidden');
}

// ===== Lesson Generator (5 words -> Learn (3 registers) + MCQ + Fill-in-Gap + Build Sentence) =====
function startLesson(lessonId) {
  const lesson = getLessons().find((l) => l.id === lessonId);
  if (!lesson) return;
  launchSession(lesson.id, `Lesson ${lesson.id}: ${lesson.title}`, lesson.words, false);
}

function startPracticeSession() {
  let pool = WORDS.filter((w) => state.missedWordIds.includes(w.id));
  if (pool.length < 5) {
    const others = shuffle(WORDS.filter((w) => !pool.some((p) => p.id === w.id)));
    pool = pool.concat(others.slice(0, 5 - pool.length));
  } else {
    pool = shuffle(pool).slice(0, 5);
  }
  launchSession(null, 'Practice Drill', pool, true);
}

function matchInflection(distractorBase, targetAnswer) {
  const isCap = targetAnswer[0] === targetAnswer[0].toUpperCase();
  let form = distractorBase.toLowerCase();
  const lowTarget = targetAnswer.toLowerCase();
  if (lowTarget.endsWith('ed') && !form.endsWith('ed')) {
    form = form.endsWith('e') ? form + 'd' : form + 'ed';
  } else if (lowTarget.endsWith('ing') && !form.endsWith('ing')) {
    form = form.endsWith('e') ? form.slice(0, -1) + 'ing' : form + 'ing';
  }
  return isCap ? form.charAt(0).toUpperCase() + form.slice(1) : form;
}

function buildStepsForWords(words) {
  const steps = [];

  // 1. Meaning + 3-register sentence intro cards for each of the 5 words
  words.forEach((w) => {
    steps.push({ type: 'learn', word: w });
  });

  // 2. MCQ for meaning of each word
  shuffle(words).forEach((w) => {
    const distractors = shuffle(WORDS.filter((x) => x.id !== w.id)).slice(0, 3).map((x) => x.meaning);
    const options = shuffle([w.meaning, ...distractors]);
    steps.push({
      type: 'mcq',
      word: w,
      options,
      correctIndex: options.indexOf(w.meaning),
    });
  });

  // 3. Fill in the gap using rotated sentence styles (Generic / Alternate / Formal British Royal)
  shuffle(words).forEach((w, idx) => {
    const sents = getWordSentences(w);
    const chosenSent = sents[idx % sents.length];
    const distractors = shuffle(WORDS.filter((x) => x.id !== w.id))
      .slice(0, 3)
      .map((x) => matchInflection(x.baseWord, chosenSent.answer));
    const options = shuffle([chosenSent.answer, ...distractors]);
    steps.push({
      type: 'gap',
      word: w,
      sentObj: chosenSent,
      options,
      correctValue: chosenSent.answer,
    });
  });

  // 4. Make a sentence (Word Bank) across registers for 3 words in the lesson
  shuffle(words).slice(0, Math.min(3, words.length)).forEach((w, idx) => {
    const sents = getWordSentences(w);
    // Pick a different style from gap if available
    const chosenSent = sents[(idx + 1) % sents.length];
    const tokens = tokenizeSentence(chosenSent.text);
    const shuffledTokens = shuffle(tokens.map((t, i) => ({ id: i, text: t })));
    steps.push({
      type: 'sentence',
      word: w,
      sentObj: chosenSent,
      targetTokens: tokens,
      pool: shuffledTokens,
    });
  });

  return steps;
}

function tokenizeSentence(sentence) {
  const rawWords = sentence.trim().split(/\s+/);
  if (rawWords.length <= 8) return rawWords;
  const chunkSize = rawWords.length > 16 ? 3 : 2;
  const chunks = [];
  for (let i = 0; i < rawWords.length; i += chunkSize) {
    chunks.push(rawWords.slice(i, i + chunkSize).join(' '));
  }
  return chunks;
}

function launchSession(lessonId, title, words, isPractice) {
  const steps = buildStepsForWords(words);
  session = {
    lessonId,
    title,
    words,
    isPractice,
    steps,
    index: 0,
    totalInitial: steps.length,
    hearts: 5,
    correctCount: 0,
    attemptCount: 0,
    phase: 'answering',
    selectedOption: null,
    selectedTokens: [],
    lastCorrect: false,
  };
  document.getElementById('lesson-overlay').classList.remove('hidden');
  renderLessonStep();
}

function confirmExitLesson() {
  if (session && session.phase !== 'summary' && session.index > 0) {
    openConfirmModal({
      title: "Wait, don't go!",
      desc: "You'll lose the progress you made in this lesson if you quit now.",
      cancelText: 'KEEP LEARNING',
      okText: 'END SESSION',
      onConfirm: () => closeLessonOverlay(),
    });
    return;
  }
  closeLessonOverlay();
}

function closeLessonOverlay() {
  session = null;
  document.getElementById('lesson-overlay').classList.add('hidden');
  renderMain();
}

function renderLessonStep() {
  if (!session) return;
  const body = document.getElementById('lesson-body');
  const footer = document.getElementById('lesson-footer');
  const heartsEl = document.getElementById('lesson-hearts-count');
  const progressEl = document.getElementById('lesson-progress-fill');

  body.scrollTop = 0;
  heartsEl.textContent = session.hearts;
  const pct = session.phase === 'summary'
    ? 100
    : Math.round((session.index / session.steps.length) * 100);
  progressEl.style.width = `${pct}%`;

  footer.className = 'lesson-footer';

  if (session.index >= session.steps.length || session.phase === 'summary') {
    renderLessonSummary();
    return;
  }

  const step = session.steps[session.index];
  session.phase = 'answering';
  session.selectedOption = null;
  session.selectedTokens = [];

  if (step.type === 'learn') {
    body.innerHTML = `
      <div class="exercise-stage">
        <div class="exercise-type-label">NEW HIGH-FREQUENCY WORD (${session.index + 1}/${session.words.length})</div>
        <div class="learn-word-card">
          <div class="learn-word-head">
            <div class="learn-word-main">${escapeHtml(step.word.word)}</div>
            <button class="tts-btn" onclick="speakWord('${escapeAttr(step.word.baseWord)}')">🔊 Pronounce</button>
          </div>
          <div class="learn-meaning">${escapeHtml(step.word.meaning)}</div>
          ${renderSentencesBlock(step.word)}
        </div>
      </div>
    `;
    setFooterIdle(true, 'CONTINUE');
  } else if (step.type === 'mcq') {
    body.innerHTML = `
      <div class="exercise-stage">
        <div class="exercise-type-label">MEANING CHECK • MCQ</div>
        <div class="exercise-prompt">What does "${escapeHtml(step.word.word)}" mean?</div>
        <div class="mascot-bubble-row">
          <div class="speech-bubble">
            <span>${escapeHtml(step.word.baseWord)}</span>
            <button class="tts-btn" onclick="speakWord('${escapeAttr(step.word.baseWord)}')">🔊 Listen</button>
          </div>
        </div>
        <div class="mcq-grid">
          ${step.options.map((opt, idx) => `
            <button class="option-card" data-idx="${idx}" onclick="selectMcqOption(${idx})">
              <span class="option-key">${idx + 1}</span>
              <span>${escapeHtml(opt)}</span>
            </button>
          `).join('')}
        </div>
      </div>
    `;
    setFooterIdle(false, 'CHECK');
  } else if (step.type === 'gap') {
    const s = step.sentObj;
    body.innerHTML = `
      <div class="exercise-stage">
        <div class="exercise-top-row">
          <div class="exercise-type-label">FILL IN THE GAP</div>
          <span class="style-tag ${styleTagClass(s.style)}">${escapeHtml(styleTagLabel(s.style))}</span>
        </div>
        <div class="exercise-prompt">Complete the sentence with the right word</div>
        <div class="gap-sentence">
          ${escapeHtml(s.before)}<span class="gap-slot" id="gap-slot">_____</span>${escapeHtml(s.after)}
        </div>
        <div class="gap-choices">
          ${step.options.map((opt, idx) => `
            <button class="option-card" data-idx="${idx}" onclick="selectGapOption(${idx})">
              <span>${escapeHtml(opt)}</span>
            </button>
          `).join('')}
        </div>
      </div>
    `;
    setFooterIdle(false, 'CHECK');
  } else if (step.type === 'sentence') {
    const s = step.sentObj;
    body.innerHTML = `
      <div class="exercise-stage">
        <div class="exercise-top-row">
          <div class="exercise-type-label">MAKE A SENTENCE • "${escapeHtml(step.word.word.toUpperCase())}"</div>
          <span class="style-tag ${styleTagClass(s.style)}">${escapeHtml(styleTagLabel(s.style))}</span>
        </div>
        <div class="exercise-prompt">Arrange the tiles to form the sentence</div>
        <div class="muted-text">Meaning: <strong>${escapeHtml(step.word.baseWord)}</strong> — ${escapeHtml(step.word.meaning)}</div>
        <div class="sentence-tray" id="sentence-tray">
          <span class="muted-text">Tap tiles below to build the sentence...</span>
        </div>
        <div class="word-bank-pool" id="word-bank-pool">
          ${step.pool.map((tok) => `
            <button class="word-tile" data-tok-id="${tok.id}" onclick="togglePoolToken(${tok.id})">${escapeHtml(tok.text)}</button>
          `).join('')}
        </div>
      </div>
    `;
    setFooterIdle(false, 'CHECK');
  }
}

function setFooterIdle(canCheck, checkLabel) {
  const left = document.getElementById('feedback-left');
  left.innerHTML = `<button class="btn-3d btn-ghost" id="skip-btn" onclick="skipStep()">SKIP</button>`;
  const right = document.querySelector('.feedback-right');
  right.innerHTML = `<button class="btn-3d btn-success" id="check-btn" onclick="handlePrimaryAction()" ${canCheck ? '' : 'disabled'}>${checkLabel}</button>`;
}

function selectMcqOption(idx) {
  if (!session || session.phase !== 'answering') return;
  session.selectedOption = idx;
  document.querySelectorAll('.mcq-grid .option-card').forEach((el, i) => {
    el.classList.toggle('selected', i === idx);
  });
  document.getElementById('check-btn').disabled = false;
}

function selectGapOption(idx) {
  if (!session || session.phase !== 'answering') return;
  const step = session.steps[session.index];
  session.selectedOption = idx;
  document.querySelectorAll('.gap-choices .option-card').forEach((el, i) => {
    el.classList.toggle('selected', i === idx);
  });
  document.getElementById('gap-slot').textContent = step.options[idx];
  document.getElementById('check-btn').disabled = false;
}

function togglePoolToken(tokId) {
  if (!session || session.phase !== 'answering') return;
  const step = session.steps[session.index];
  const exists = session.selectedTokens.indexOf(tokId);
  if (exists !== -1) {
    session.selectedTokens.splice(exists, 1);
  } else {
    session.selectedTokens.push(tokId);
  }
  renderSentenceTray(step);
}

function renderSentenceTray(step) {
  const tray = document.getElementById('sentence-tray');
  const poolBtns = document.querySelectorAll('#word-bank-pool .word-tile');
  poolBtns.forEach((btn) => {
    const id = Number(btn.dataset.tokId);
    const used = session.selectedTokens.includes(id);
    btn.classList.toggle('used', used);
    btn.disabled = used;
  });

  if (session.selectedTokens.length === 0) {
    tray.innerHTML = `<span class="muted-text">Tap tiles below to build the sentence...</span>`;
    document.getElementById('check-btn').disabled = true;
  } else {
    tray.innerHTML = session.selectedTokens.map((id) => {
      const tok = step.pool.find((t) => t.id === id);
      return `<button class="word-tile" onclick="togglePoolToken(${id})">${escapeHtml(tok.text)}</button>`;
    }).join('');
    document.getElementById('check-btn').disabled = false;
  }
}

function handlePrimaryAction() {
  if (!session) return;
  if (session.phase === 'answering') {
    const step = session.steps[session.index];
    if (step.type === 'learn') {
      session.index += 1;
      renderLessonStep();
      return;
    }
    gradeStep(step);
  } else if (session.phase === 'feedback') {
    session.index += 1;
    renderLessonStep();
  } else if (session.phase === 'summary') {
    closeLessonOverlay();
  }
}

function skipStep() {
  if (!session || session.phase !== 'answering') return;
  session.index += 1;
  renderLessonStep();
}

function gradeStep(step) {
  let isCorrect = false;
  let correctSolution = '';

  if (step.type === 'mcq') {
    isCorrect = session.selectedOption === step.correctIndex;
    correctSolution = step.options[step.correctIndex];
    document.querySelectorAll('.mcq-grid .option-card').forEach((el, i) => {
      if (i === step.correctIndex) el.classList.add('correct');
      else if (i === session.selectedOption && !isCorrect) el.classList.add('wrong');
    });
  } else if (step.type === 'gap') {
    const chosen = step.options[session.selectedOption];
    isCorrect = chosen === step.correctValue;
    correctSolution = step.correctValue;
    document.querySelectorAll('.gap-choices .option-card').forEach((el, i) => {
      if (step.options[i] === step.correctValue) el.classList.add('correct');
      else if (i === session.selectedOption && !isCorrect) el.classList.add('wrong');
    });
  } else if (step.type === 'sentence') {
    const built = session.selectedTokens
      .map((id) => step.pool.find((t) => t.id === id).text)
      .join(' ');
    isCorrect = built === step.sentObj.text;
    correctSolution = step.sentObj.text;
  }

  session.attemptCount += 1;
  session.phase = 'feedback';
  session.lastCorrect = isCorrect;

  if (isCorrect) {
    session.correctCount += 1;
    playTone(true);
    state.missedWordIds = state.missedWordIds.filter((id) => id !== step.word.id);
  } else {
    playTone(false);
    session.hearts = Math.max(0, session.hearts - 1);
    document.getElementById('lesson-hearts-count').textContent = session.hearts;
    if (!state.missedWordIds.includes(step.word.id)) {
      state.missedWordIds.push(step.word.id);
    }
    session.steps.push({ ...step });
  }
  saveState();

  const footer = document.getElementById('lesson-footer');
  footer.classList.add(isCorrect ? 'correct' : 'wrong');

  const left = document.getElementById('feedback-left');
  left.innerHTML = `
    <div class="feedback-banner">
      <div class="feedback-badge ${isCorrect ? 'correct' : 'wrong'}">${isCorrect ? '✓' : '✕'}</div>
      <div>
        <div class="feedback-title ${isCorrect ? 'correct' : 'wrong'}">${isCorrect ? 'Nicely done!' : 'Correct solution:'}</div>
        ${!isCorrect ? `<div class="feedback-detail">${escapeHtml(correctSolution)}</div>` : ''}
      </div>
    </div>
  `;

  const right = document.querySelector('.feedback-right');
  right.innerHTML = `<button class="btn-3d ${isCorrect ? 'btn-success' : 'btn-danger'}" id="check-btn" onclick="handlePrimaryAction()">${isCorrect ? 'CONTINUE' : 'GOT IT'}</button>`;
}

function renderLessonSummary() {
  session.phase = 'summary';
  const accuracy = session.attemptCount > 0 ? Math.round((session.correctCount / session.attemptCount) * 100) : 100;
  const xpEarned = 20 + (accuracy >= 90 ? 5 : 0);

  state.xp += xpEarned;
  state.lessonsToday += 1;
  if (session.lessonId && !state.completedLessons.includes(session.lessonId)) {
    state.completedLessons.push(session.lessonId);
  }
  session.words.forEach((w) => {
    if (!state.masteredWordIds.includes(w.id)) {
      state.masteredWordIds.push(w.id);
    }
  });
  saveState();
  playTone(true);

  const body = document.getElementById('lesson-body');
  body.innerHTML = `
    <div class="exercise-stage summary-stage">
      <div><img src="logo.png" alt="duogre owl" width="84" height="84" style="border-radius:20px;" /></div>
      <h1 class="page-title" style="font-size:30px;color:var(--gold);">Lesson Complete!</h1>
      <p class="page-subtitle">You practiced ${session.words.length} high-frequency GRE words across 3 registers.</p>
      <div class="summary-stats">
        <div class="summary-stat-box">
          <div class="summary-stat-label">Total XP</div>
          <div class="summary-stat-val">+${xpEarned}</div>
        </div>
        <div class="summary-stat-box">
          <div class="summary-stat-label">Accuracy</div>
          <div class="summary-stat-val" style="color:var(--success);">${accuracy}%</div>
        </div>
        <div class="summary-stat-box">
          <div class="summary-stat-label">Words</div>
          <div class="summary-stat-val" style="color:var(--accent-blue);">${session.words.length}</div>
        </div>
      </div>
    </div>
  `;

  const left = document.getElementById('feedback-left');
  left.innerHTML = '';
  const right = document.querySelector('.feedback-right');
  right.innerHTML = `<button class="btn-3d btn-primary" id="check-btn" onclick="handlePrimaryAction()">CONTINUE</button>`;
}

// ===== Hardware Back Button Handler (Called from Android MainActivity) =====
window.handleAndroidBack = function () {
  const confirmEl = document.getElementById('confirm-modal');
  if (confirmEl && !confirmEl.classList.contains('hidden')) {
    closeConfirmModal();
    return true;
  }
  const guideEl = document.getElementById('guidebook-modal');
  if (guideEl && !guideEl.classList.contains('hidden')) {
    closeGuidebook();
    return true;
  }
  if (session) {
    confirmExitLesson();
    return true;
  }
  if (currentTab !== 'learn') {
    switchTab('learn');
    return true;
  }
  return false;
};

// ===== Helpers: Native Android TTS + Web Speech Fallback, Audio, Keyboard =====
function speakWord(text) {
  try {
    if (window.AndroidBridge && typeof window.AndroidBridge.speak === 'function') {
      window.AndroidBridge.speak(String(text));
      return;
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-GB';
      u.rate = 0.94;
      window.speechSynthesis.speak(u);
    }
  } catch {
    // Ignore speech errors
  }
}

function playTone(success) {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = 'sine';
    osc.frequency.setValueAtTime(success ? 523.25 : 220, ctx.currentTime);
    if (success) osc.frequency.exponentialRampToValueAtTime(783.99, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
    osc.start();
    osc.stop(ctx.currentTime + 0.23);
  } catch {
    // Ignore audio context restrictions
  }
}

document.addEventListener('keydown', (e) => {
  if (!session) return;
  const confirmOpen = !document.getElementById('confirm-modal').classList.contains('hidden');
  if (confirmOpen) return;
  if (e.key === 'Enter') {
    const btn = document.getElementById('check-btn');
    if (btn && !btn.disabled) btn.click();
  } else if (['1', '2', '3', '4'].includes(e.key) && session.phase === 'answering') {
    const step = session.steps[session.index];
    const idx = Number(e.key) - 1;
    if (step.type === 'mcq' && idx < step.options.length) selectMcqOption(idx);
    if (step.type === 'gap' && idx < step.options.length) selectGapOption(idx);
  }
});

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeAttr(str) {
  return String(str)
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/"/g, '&quot;')
    .replace(/\n/g, ' ');
}

// Init
updateSidebarStats();
renderMain();
