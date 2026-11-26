// State
let currentMode = 'part1';
let sessionQuestions = [];
let currentIndex = 0;
let score = 0;
let streak = 0;
let maxStreak = 0;
let correctCount = 0;
let answered = false;
let sessionHistory = [];
let timerInterval = null;
let timeLeft = 30;
const TIME_LIMIT = 30;
let studyPart = 'part1';

const STORAGE_BEST = 'diffeq_quiz_101_200_best_v1';
const STORAGE_MISTAKES = 'diffeq_quiz_101_200_mistakes_v1';

// Web Audio API synth sounds (no external files needed)
let audioCtx = null;
function playTone(type) {
  if (!document.getElementById('opt-sound').checked) return;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);

    if (type === 'correct') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.exponentialRampToValueAtTime(783.99, now + 0.14);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.start(now);
      osc.stop(now + 0.28);
    } else {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.22);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.start(now);
      osc.stop(now + 0.25);
    }
  } catch (e) {}
}

function renderMath(el) {
  if (typeof renderMathInElement === 'function') {
    renderMathInElement(el, {
      delimiters: [
        { left: '$$', right: '$$', display: true },
        { left: '$', right: '$', display: false }
      ],
      throwOnError: false
    });
  }
}

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getMistakes() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_MISTAKES) || '[]');
  } catch {
    return [];
  }
}

function saveMistakes(ids) {
  localStorage.setItem(STORAGE_MISTAKES, JSON.stringify([...new Set(ids)]));
}

function addMistake(id) {
  const list = getMistakes();
  if (!list.includes(id)) {
    list.push(id);
    saveMistakes(list);
  }
}

function removeMistake(id) {
  const list = getMistakes().filter(x => x !== id);
  saveMistakes(list);
}

function getBestScores() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_BEST) || '{}');
  } catch {
    return {};
  }
}

function saveBestScore(mode, pct) {
  const best = getBestScores();
  if (!best[mode] || pct > best[mode]) {
    best[mode] = pct;
    localStorage.setItem(STORAGE_BEST, JSON.stringify(best));
  }
}

function updateLobbyStats() {
  const best = getBestScores();
  document.getElementById('best-part1').textContent = best.part1 != null ? `Үздік: ${best.part1}%` : 'Нәтиже жоқ';
  document.getElementById('best-part2').textContent = best.part2 != null ? `Үздік: ${best.part2}%` : 'Нәтиже жоқ';
  document.getElementById('best-all').textContent = best.all != null ? `Үздік нәтиже: ${best.all}%` : '101 – 200 сұрақ бірге';

  const mistakes = getMistakes();
  document.getElementById('mistakes-count').textContent = `Қате сұрақтар: ${mistakes.length}`;
  document.getElementById('btn-mistakes').disabled = mistakes.length === 0;
}

function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(id).classList.add('active');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function startQuiz(mode, customList = null) {
  currentMode = mode;
  let pool = [];

  if (customList) {
    pool = customList;
  } else if (mode === 'part1') {
    pool = QUESTIONS.filter(q => q.part === 1);
  } else if (mode === 'part2') {
    pool = QUESTIONS.filter(q => q.part === 2);
  } else if (mode === 'all') {
    pool = [...QUESTIONS];
  } else if (mode === 'mistakes') {
    const ids = getMistakes();
    pool = QUESTIONS.filter(q => ids.includes(q.id));
    if (pool.length === 0) return;
  }

  const shouldShuffleQ = document.getElementById('opt-shuffle-q').checked;
  sessionQuestions = shouldShuffleQ ? shuffleArray(pool) : [...pool];

  currentIndex = 0;
  score = 0;
  streak = 0;
  maxStreak = 0;
  correctCount = 0;
  sessionHistory = [];

  showScreen('screen-quiz');
  renderQuestion();
}

function clearTimer() {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
}

function startTimer() {
  clearTimer();
  const useTimer = document.getElementById('opt-timer').checked;
  const track = document.getElementById('timer-track');
  const fill = document.getElementById('timer-fill');
  const text = document.getElementById('q-timer-text');

  if (!useTimer) {
    track.classList.add('hidden');
    text.classList.add('hidden');
    return;
  }

  track.classList.remove('hidden');
  text.classList.remove('hidden');
  timeLeft = TIME_LIMIT;
  fill.style.width = '100%';
  fill.style.backgroundColor = '#22c55e';
  text.textContent = `${TIME_LIMIT}s`;

  const start = Date.now();
  timerInterval = setInterval(() => {
    const elapsed = (Date.now() - start) / 1000;
    timeLeft = Math.max(0, TIME_LIMIT - elapsed);
    const pct = (timeLeft / TIME_LIMIT) * 100;
    fill.style.width = `${pct}%`;
    text.textContent = `${Math.ceil(timeLeft)}s`;

    if (pct < 30) fill.style.backgroundColor = '#ef4444';
    else if (pct < 60) fill.style.backgroundColor = '#f59e0b';

    if (timeLeft <= 0) {
      clearTimer();
      handleTimeout();
    }
  }, 100);
}

let currentRenderedOptions = [];

function renderQuestion() {
  answered = false;
  clearTimer();

  const q = sessionQuestions[currentIndex];
  const total = sessionQuestions.length;

  document.getElementById('hud-counter').textContent = `${currentIndex + 1} / ${total}`;
  document.getElementById('hud-orig-id').textContent = `№ ${q.id}`;
  document.getElementById('hud-streak').textContent = `🔥 ${streak}`;
  document.getElementById('hud-score').textContent = `${score} ұпай`;
  document.getElementById('progress-fill').style.width = `${(currentIndex / total) * 100}%`;
  document.getElementById('q-part-label').textContent = q.part === 1 ? '1-БӨЛІМ (101–150)' : '2-БӨЛІМ (151–200)';

  const qTextEl = document.getElementById('question-text');
  qTextEl.textContent = q.q;
  renderMath(qTextEl);

  const shouldShuffleA = document.getElementById('opt-shuffle-a').checked;
  const indexedOpts = q.options.map((text, idx) => ({
    text,
    isCorrect: idx === q.correct
  }));
  currentRenderedOptions = shouldShuffleA ? shuffleArray(indexedOpts) : indexedOpts;

  const grid = document.getElementById('options-grid');
  grid.innerHTML = '';

  const letters = ['A', 'B', 'C', 'D', 'E'];
  currentRenderedOptions.forEach((opt, i) => {
    const btn = document.createElement('button');
    btn.className = `option-btn opt-color-${i}`;
    btn.innerHTML = `<span class="opt-key">${letters[i]}</span><span class="opt-content"></span>`;
    btn.querySelector('.opt-content').textContent = opt.text;
    btn.onclick = () => selectOption(i);
    grid.appendChild(btn);
  });

  renderMath(grid);

  const fb = document.getElementById('feedback-bar');
  fb.className = 'feedback-bar hidden';
  document.getElementById('btn-next').textContent =
    currentIndex === total - 1 ? 'Нәтижені көру →' : 'Келесі сұрақ →';

  startTimer();
}

function selectOption(chosenIdx) {
  if (answered) return;
  answered = true;
  clearTimer();

  const q = sessionQuestions[currentIndex];
  const buttons = document.querySelectorAll('#options-grid .option-btn');
  const chosen = currentRenderedOptions[chosenIdx];
  const correctIdx = currentRenderedOptions.findIndex(o => o.isCorrect);

  buttons.forEach((btn, idx) => {
    btn.disabled = true;
    if (idx === correctIdx) {
      btn.classList.add('is-correct');
    } else if (idx === chosenIdx && !chosen.isCorrect) {
      btn.classList.add('is-wrong');
    } else {
      btn.classList.add('is-dimmed');
    }
  });

  const fb = document.getElementById('feedback-bar');
  const fbMsg = document.getElementById('feedback-msg');

  if (chosen.isCorrect) {
    streak++;
    if (streak > maxStreak) maxStreak = streak;
    correctCount++;
    const bonus = Math.min(streak * 50, 400);
    const pts = 600 + bonus;
    score += pts;
    removeMistake(q.id);
    playTone('correct');
    fb.className = 'feedback-bar fb-correct';
    fbMsg.textContent = `✅ Дұрыс! +${pts} ұпай` + (streak >= 3 ? ` (🔥 ${streak} қатарынан!)` : '');
  } else {
    streak = 0;
    addMistake(q.id);
    playTone('wrong');
    fb.className = 'feedback-bar fb-wrong';
    fbMsg.textContent = '❌ Қате! Дұрыс жауап жасыл түспен белгіленді.';
  }

  document.getElementById('hud-streak').textContent = `🔥 ${streak}`;
  document.getElementById('hud-score').textContent = `${score} ұпай`;

  sessionHistory.push({
    question: q,
    chosenText: chosen.text,
    correctText: currentRenderedOptions[correctIdx].text,
    isCorrect: chosen.isCorrect
  });

  if (document.getElementById('opt-autonext').checked) {
    setTimeout(() => {
      if (answered && document.getElementById('screen-quiz').classList.contains('active')) {
        nextQuestion();
      }
    }, 1150);
  }
}

function handleTimeout() {
  if (answered) return;
  answered = true;
  const q = sessionQuestions[currentIndex];
  const buttons = document.querySelectorAll('#options-grid .option-btn');
  const correctIdx = currentRenderedOptions.findIndex(o => o.isCorrect);

  buttons.forEach((btn, idx) => {
    btn.disabled = true;
    if (idx === correctIdx) btn.classList.add('is-correct');
    else btn.classList.add('is-dimmed');
  });

  streak = 0;
  addMistake(q.id);
  playTone('wrong');
  document.getElementById('hud-streak').textContent = `🔥 0`;

  const fb = document.getElementById('feedback-bar');
  fb.className = 'feedback-bar fb-wrong';
  document.getElementById('feedback-msg').textContent = '⏱️ Уақыт бітті! Дұрыс жауап көрсетілді.';

  sessionHistory.push({
    question: q,
    chosenText: 'Уақыт бітті (жауап берілмеді)',
    correctText: currentRenderedOptions[correctIdx].text,
    isCorrect: false
  });
}

function nextQuestion() {
  if (currentIndex < sessionQuestions.length - 1) {
    currentIndex++;
    renderQuestion();
  } else {
    finishQuiz();
  }
}

function finishQuiz() {
  clearTimer();
  const total = sessionQuestions.length;
  const wrongCount = total - correctCount;
  const pct = Math.round((correctCount / total) * 100);

  if (['part1', 'part2', 'all'].includes(currentMode)) {
    saveBestScore(currentMode, pct);
  }

  let emoji = '💪', title = 'Жақсы талпыныс!';
  if (pct >= 90) { emoji = '🏆'; title = 'Керемет нәтиже!'; }
  else if (pct >= 75) { emoji = '🎉'; title = 'Өте жақсы!'; }
  else if (pct >= 50) { emoji = '👍'; title = 'Жақсы нәтиже!'; }

  const modeLabels = {
    part1: '1-бөлім (101–150 сұрақтар)',
    part2: '2-бөлім (151–200 сұрақтар)',
    all: 'Барлық 100 сұрақ (101–200)',
    mistakes: 'Қателермен жұмыс'
  };

  document.getElementById('result-emoji').textContent = emoji;
  document.getElementById('result-title').textContent = title;
  document.getElementById('result-sub').textContent = modeLabels[currentMode] || '';
  document.getElementById('res-accuracy').textContent = `${pct}%`;
  document.getElementById('res-correct').textContent = correctCount;
  document.getElementById('res-wrong').textContent = wrongCount;
  document.getElementById('res-score').textContent = score;
  document.getElementById('res-streak').textContent = maxStreak;

  const retryWrongBtn = document.getElementById('btn-retry-wrong');
  if (wrongCount > 0) retryWrongBtn.classList.remove('hidden');
  else retryWrongBtn.classList.add('hidden');

  document.querySelectorAll('.filter-chip').forEach((c, idx) => c.classList.toggle('active', idx === 0));
  renderReviewList('all');
  showScreen('screen-result');
}

function renderReviewList(filter) {
  const container = document.getElementById('review-list');
  container.innerHTML = '';

  const filtered = sessionHistory.filter(item => {
    if (filter === 'wrong') return !item.isCorrect;
    if (filter === 'correct') return item.isCorrect;
    return true;
  });

  if (filtered.length === 0) {
    container.innerHTML = '<div class="review-item">Бұл санатта сұрақ жоқ.</div>';
    return;
  }

  filtered.forEach(item => {
    const div = document.createElement('div');
    div.className = `review-item ${item.isCorrect ? 'rev-correct' : 'rev-wrong'}`;

    const head = document.createElement('div');
    head.className = 'rev-head';
    head.innerHTML = `<span>Сұрақ № ${item.question.id}</span><span>${item.isCorrect ? '✅ Дұрыс' : '❌ Қате'}</span>`;

    const qDiv = document.createElement('div');
    qDiv.className = 'rev-q';
    qDiv.textContent = item.question.q;

    const ansDiv = document.createElement('div');
    ansDiv.className = 'rev-ans';

    if (!item.isCorrect) {
      const bad = document.createElement('div');
      bad.className = 'ans-pill bad';
      bad.textContent = `Сіздің жауабыңыз: ${item.chosenText}`;
      ansDiv.appendChild(bad);
    }

    const good = document.createElement('div');
    good.className = 'ans-pill good';
    good.textContent = `Дұрыс жауап: ${item.correctText}`;
    ansDiv.appendChild(good);

    div.appendChild(head);
    div.appendChild(qDiv);
    div.appendChild(ansDiv);
    container.appendChild(div);
  });

  renderMath(container);
}

function filterReview(type, btn) {
  document.querySelectorAll('.filter-chip').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  renderReviewList(type);
}

function retrySessionMistakes() {
  const wrongQs = sessionHistory.filter(i => !i.isCorrect).map(i => i.question);
  if (wrongQs.length > 0) startQuiz('mistakes', wrongQs);
}

function restartCurrentMode() {
  startQuiz(currentMode);
}

function confirmExit() {
  if (confirm('Тесттен шығып, басты бетке оралу керек пе?')) {
    clearTimer();
    goHome();
  }
}

function goHome() {
  clearTimer();
  updateLobbyStats();
  showScreen('screen-lobby');
}

// STUDY MODE
function openStudyMode() {
  showScreen('screen-study');
  renderStudyList();
}

function setStudyPart(part, btn) {
  studyPart = part;
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  renderStudyList();
}

function renderStudyList() {
  const query = (document.getElementById('study-search').value || '').trim().toLowerCase();
  const container = document.getElementById('study-list');
  container.innerHTML = '';

  let list = QUESTIONS;
  if (studyPart === 'part1') list = QUESTIONS.filter(q => q.part === 1);
  else if (studyPart === 'part2') list = QUESTIONS.filter(q => q.part === 2);

  if (query) {
    list = list.filter(q =>
      String(q.id).includes(query) ||
      q.q.toLowerCase().includes(query) ||
      q.options[0].toLowerCase().includes(query)
    );
  }

  list.forEach(q => {
    const div = document.createElement('div');
    div.className = 'study-item';

    const head = document.createElement('div');
    head.className = 'rev-head';
    head.innerHTML = `<span>№ ${q.id}</span><span>${q.part === 1 ? '1-бөлім (101–150)' : '2-бөлім (151–200)'}</span>`;

    const qDiv = document.createElement('div');
    qDiv.className = 'rev-q';
    qDiv.textContent = q.q;

    const good = document.createElement('div');
    good.className = 'ans-pill good';
    good.textContent = `✅ ${q.options[q.correct]}`;

    div.appendChild(head);
    div.appendChild(qDiv);
    div.appendChild(good);
    container.appendChild(div);
  });

  renderMath(container);
}

// Keyboard shortcuts during quiz (1-5 or A-E to answer, Enter/Space for Next)
document.addEventListener('keydown', e => {
  if (!document.getElementById('screen-quiz').classList.contains('active')) return;
  if (!answered) {
    const keyMap = { '1': 0, '2': 1, '3': 2, '4': 3, '5': 4, 'a': 0, 'b': 1, 'c': 2, 'd': 3, 'e': 4 };
    const k = e.key.toLowerCase();
    if (k in keyMap && keyMap[k] < currentRenderedOptions.length) {
      selectOption(keyMap[k]);
    }
  } else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    nextQuestion();
  }
});

// Init
document.addEventListener('DOMContentLoaded', () => {
  updateLobbyStats();
});
