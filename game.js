/* =========================================================
   PuzzioG — game logic
   Vanilla JS, no build step, no backend.

   To add a new word: append an object to WORD_BANK below.
   Nothing else in this file needs to change.
   ========================================================= */

const WORD_BANK = [
  {
    word: "CLOUD",
    category: "TECHNOLOGY",
    description: "A place where a lot of modern technology lives."
  },
  {
    word: "SIGNAL",
    category: "ADVISORY",
    description: "Finding the signal in the noise is part of good advisory thinking."
  },
  {
    word: "VALUE",
    category: "BUSINESS",
    description: "Technology matters when it creates something valuable."
  },
  {
    word: "AGENT",
    category: "TECHNOLOGY / AI",
    description: "A small word for a very big direction in modern technology.",
    easterEgg: "🤖 The agents are taking over."
  },
  {
    word: "FRIDAY",
    category: "CULTURE",
    description: "Because every team needs a word everyone actually wants to guess.",
    easterEgg: "🎉 Best day of the week, confirmed."
  }
  // Add new words here, e.g.:
  // {
  //   word: "OUTCOME",
  //   category: "BUSINESS",
  //   description: "The thing every good advisory engagement is judged on."
  // },
];

const MAX_ATTEMPTS = 6;

/* category → emoji, used only for the post-game reveal, never during play */
function categoryIcon(category){
  const c = (category || "").toUpperCase();
  if(c.includes("AI")) return "🤖";
  if(c.includes("TECHNOLOGY")) return "💻";
  if(c.includes("BUSINESS")) return "💼";
  if(c.includes("ADVISORY")) return "🧠";
  if(c.includes("CULTURE")) return "🎉";
  return "🔎";
}

const WIN_MESSAGES = {
  1: "Okay, show-off.",
  2: "That's suspiciously good.",
  3: "Nice.",
  4: "Solid work.",
  5: "That got a little uncomfortable.",
  6: "You like living dangerously."
};

const LOSE_QUIPS = [
  "Signal lost.",
  "The noise won this round.",
  "Better luck next signal.",
  "Your signal-to-noise ratio needs work."
];

/* light, occasional personality — shown after some guesses, never every guess */
const GENERAL_QUIPS = [
  "👀 Interesting choice...",
  "🤔 Are we sure about that?",
  "🧠 Big brain energy.",
  "😂 Okay, we didn't expect that."
];
const STRUGGLE_QUIPS = [
  "The noise is winning.",
  "🫠 This isn't going according to plan.",
  "Have you tried looking at the problem differently?"
];
const LAST_ATTEMPT_QUIP = "😬 Last chance.";
const FAST_SOLVE_EXTRA = "We may need to investigate this.";

const KEYBOARD_ROWS = [
  "QWERTYUIOP".split(""),
  "ASDFGHJKL".split(""),
  ["ENTER", ..."ZXCVBNM".split(""), "BACKSPACE"]
];

const STORAGE_KEYS = {
  stats: "puzziog-stats-v2",
  usedWords: "puzziog-used-words-v2",
  activeGame: "puzziog-active-game-v2"
};

/* =========================================================
   State
   ========================================================= */
let state = {
  answer: null,       // full word entry {word, category, description}
  guesses: [],         // array of {guess, result}
  currentGuess: "",
  gameOver: false,
  won: false
};

/* =========================================================
   Persistence helpers
   ========================================================= */
function loadStats(){
  try{
    const raw = localStorage.getItem(STORAGE_KEYS.stats);
    if(raw) return JSON.parse(raw);
  }catch(e){ /* ignore corrupted storage */ }
  return { played: 0, won: 0, currentStreak: 0, bestStreak: 0, totalGuessesOnWin: 0 };
}
function saveStats(stats){
  try{ localStorage.setItem(STORAGE_KEYS.stats, JSON.stringify(stats)); }catch(e){}
}

function loadUsedWords(){
  try{
    const raw = localStorage.getItem(STORAGE_KEYS.usedWords);
    if(raw) return JSON.parse(raw);
  }catch(e){}
  return [];
}
function saveUsedWords(list){
  try{ localStorage.setItem(STORAGE_KEYS.usedWords, JSON.stringify(list)); }catch(e){}
}

function saveActiveGame(){
  try{ localStorage.setItem(STORAGE_KEYS.activeGame, JSON.stringify(state)); }catch(e){}
}
function loadActiveGame(){
  try{
    const raw = localStorage.getItem(STORAGE_KEYS.activeGame);
    if(raw) return JSON.parse(raw);
  }catch(e){}
  return null;
}
function clearActiveGame(){
  try{ localStorage.removeItem(STORAGE_KEYS.activeGame); }catch(e){}
}

/* =========================================================
   Word selection
   Swapping this for a date-based getDailyWord(dateString)
   later is enough to enable a "PuzzioG of the Day" mode —
   the grid, keyboard, evaluation and reveal all stay as-is.
   ========================================================= */
function getNextWord(){
  const used = loadUsedWords();
  let available = WORD_BANK.filter(w => !used.includes(w.word));
  if(available.length === 0){
    saveUsedWords([]);
    available = WORD_BANK.slice();
  }
  const choice = available[Math.floor(Math.random() * available.length)];
  const stillValid = loadUsedWords().filter(w => WORD_BANK.some(x => x.word === w));
  saveUsedWords([...stillValid, choice.word]);
  return choice;
}

/* =========================================================
   Guess evaluation — proper duplicate-letter handling
   Pass 1: mark correct positions and remove them from the pool.
   Pass 2: mark remaining letters present if they exist elsewhere.
   Anything left over is absent.
   ========================================================= */
function evaluateGuess(guess, answer){
  const n = guess.length;
  const result = new Array(n).fill("absent");
  const answerChars = answer.split("");
  const guessChars = guess.split("");

  for(let i=0;i<n;i++){
    if(guessChars[i] === answerChars[i]){
      result[i] = "correct";
      answerChars[i] = null;
      guessChars[i] = null;
    }
  }
  for(let i=0;i<n;i++){
    if(guessChars[i] === null) continue;
    const idx = answerChars.indexOf(guessChars[i]);
    if(idx !== -1){
      result[i] = "present";
      answerChars[idx] = null;
    }
  }
  return result;
}

/* =========================================================
   DOM references
   ========================================================= */
const screenStart = document.getElementById("screen-start");
const screenGame = document.getElementById("screen-game");
const gridEl = document.getElementById("grid");
const keyboardEl = document.getElementById("keyboard");
const toastEl = document.getElementById("toast");
const progressTextEl = document.getElementById("progress-text");
const progressDotsEl = document.getElementById("progress-dots");
const streakBadgeEl = document.getElementById("streak-badge");

const modalHowto = document.getElementById("modal-howto");
const modalStats = document.getElementById("modal-stats");
const resultOverlay = document.getElementById("result-overlay");

let toastTimer = null;

/* =========================================================
   Screen / modal helpers
   ========================================================= */
function showScreen(el){
  [screenStart, screenGame].forEach(s => s.setAttribute("aria-hidden","true"));
  el.setAttribute("aria-hidden","false");
}
function openModal(el){ el.setAttribute("aria-hidden","false"); }
function closeModal(el){ el.setAttribute("aria-hidden","true"); }

function showToast(msg, duration=1600){
  if(!msg) return;
  toastEl.textContent = msg;
  toastEl.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(()=>{ toastEl.classList.remove("show"); }, duration);
}

function pickRandom(list){ return list[Math.floor(Math.random() * list.length)]; }

/* =========================================================
   Grid rendering
   ========================================================= */
function buildGrid(wordLength){
  gridEl.innerHTML = "";
  gridEl.style.setProperty("--cols", wordLength);
  for(let r=0;r<MAX_ATTEMPTS;r++){
    const row = document.createElement("div");
    row.className = "grid-row";
    row.dataset.row = r;
    for(let c=0;c<wordLength;c++){
      const tile = document.createElement("div");
      tile.className = "tile";
      tile.dataset.row = r;
      tile.dataset.col = c;
      row.appendChild(tile);
    }
    gridEl.appendChild(row);
  }
}

function getRow(r){ return gridEl.querySelector(`.grid-row[data-row="${r}"]`); }
function getTile(r,c){ return gridEl.querySelector(`.tile[data-row="${r}"][data-col="${c}"]`); }

function renderCurrentGuess(prevLength){
  const r = state.guesses.length;
  const row = getRow(r);
  if(!row) return;
  const wordLength = state.answer.word.length;
  for(let c=0;c<wordLength;c++){
    const tile = getTile(r,c);
    const letter = state.currentGuess[c];
    tile.textContent = letter || "";
    tile.classList.toggle("filled", !!letter);
    if(typeof prevLength === "number" && c === state.currentGuess.length - 1 && state.currentGuess.length > prevLength){
      tile.classList.remove("pop");
      void tile.offsetWidth;
      tile.classList.add("pop");
    }
  }
}

function renderSolvedRow(rowIndex, guess, result, animate){
  const wordLength = state.answer.word.length;
  for(let c=0;c<wordLength;c++){
    const tile = getTile(rowIndex, c);
    tile.textContent = guess[c];
    tile.classList.add("filled");
    const apply = () => {
      tile.classList.add(result[c]);
      if(result[c] === "correct" && animate){
        tile.classList.add("bounce");
      }
    };
    if(animate){
      tile.classList.add("flip");
      tile.style.animationDelay = `${c * 90}ms`;
      setTimeout(apply, c * 90 + 270);
    }else{
      apply();
    }
  }
}

/* =========================================================
   Progress row (Guess X / 6 + dots)
   ========================================================= */
function buildProgressDots(){
  progressDotsEl.innerHTML = "";
  for(let i=0;i<MAX_ATTEMPTS;i++){
    const dot = document.createElement("span");
    dot.className = "progress-dot";
    dot.dataset.index = i;
    progressDotsEl.appendChild(dot);
  }
  updateProgress();
}
function updateProgress(){
  const used = state.guesses.length;
  const current = Math.min(used + 1, MAX_ATTEMPTS);
  progressTextEl.textContent = state.gameOver ? `Guess ${used} / ${MAX_ATTEMPTS}` : `Guess ${current} / ${MAX_ATTEMPTS}`;
  const dots = progressDotsEl.querySelectorAll(".progress-dot");
  dots.forEach((dot, i) => {
    dot.classList.toggle("filled", i < used);
    dot.classList.toggle("current", !state.gameOver && i === used && i === MAX_ATTEMPTS - 1);
  });
}

/* =========================================================
   Streak badge (header)
   ========================================================= */
function updateStreakBadge(){
  const stats = loadStats();
  if(stats.currentStreak > 0){
    streakBadgeEl.textContent = `🔥 ${stats.currentStreak}`;
    streakBadgeEl.hidden = false;
  }else{
    streakBadgeEl.hidden = true;
  }
}

/* =========================================================
   Keyboard rendering
   ========================================================= */
const keyStateRank = { "": 0, "absent": 1, "present": 2, "correct": 3 };
let keyStates = {};

function buildKeyboard(){
  keyboardEl.innerHTML = "";
  keyStates = {};
  KEYBOARD_ROWS.forEach(row => {
    const rowEl = document.createElement("div");
    rowEl.className = "keyboard-row";
    row.forEach(key => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "key";
      btn.dataset.key = key;
      if(key === "ENTER" || key === "BACKSPACE"){
        btn.classList.add("wide");
        btn.textContent = key === "ENTER" ? "Enter" : "⌫";
      }else{
        btn.textContent = key;
      }
      btn.addEventListener("click", () => handleKeyInput(key));
      rowEl.appendChild(btn);
    });
    keyboardEl.appendChild(rowEl);
  });
}

function updateKeyboardState(guess, result){
  guess.split("").forEach((letter, i) => {
    const newState = result[i];
    const current = keyStates[letter] || "";
    if(keyStateRank[newState] > keyStateRank[current]){
      keyStates[letter] = newState;
      const btn = keyboardEl.querySelector(`.key[data-key="${letter}"]`);
      if(btn){
        btn.classList.remove("correct","present","absent");
        btn.classList.add(newState);
      }
    }
  });
}

/* =========================================================
   Input handling
   ========================================================= */
function handleKeyInput(key){
  if(state.gameOver) return;
  const wordLength = state.answer.word.length;

  if(key === "ENTER"){
    submitGuess();
  }else if(key === "BACKSPACE"){
    state.currentGuess = state.currentGuess.slice(0, -1);
    renderCurrentGuess();
  }else if(/^[A-Z]$/.test(key)){
    if(state.currentGuess.length < wordLength){
      const prevLength = state.currentGuess.length;
      state.currentGuess += key;
      renderCurrentGuess(prevLength);
    }
  }
}

document.addEventListener("keydown", (e) => {
  if(screenGame.getAttribute("aria-hidden") === "true") return;
  if(resultOverlay.getAttribute("aria-hidden") === "false") return;
  if(modalHowto.getAttribute("aria-hidden") === "false") return;
  if(modalStats.getAttribute("aria-hidden") === "false") return;

  const k = e.key;
  if(k === "Enter"){ handleKeyInput("ENTER"); }
  else if(k === "Backspace"){ handleKeyInput("BACKSPACE"); }
  else if(/^[a-zA-Z]$/.test(k)){ handleKeyInput(k.toUpperCase()); }
});

/* =========================================================
   Guess submission
   ========================================================= */
function submitGuess(){
  const wordLength = state.answer.word.length;
  const guess = state.currentGuess;

  if(guess.length < wordLength){
    showToast("Not enough letters. Nice try though. 😄");
    shakeRow(state.guesses.length);
    return;
  }

  // small, tasteful easter egg — doesn't consume an attempt
  if(guess === "PSIOG" && guess !== state.answer.word){
    showToast("🔍 Nice try. The real signal is bigger than one word.");
    shakeRow(state.guesses.length);
    return;
  }

  const result = evaluateGuess(guess, state.answer.word);
  const rowIndex = state.guesses.length;
  state.guesses.push({ guess, result });
  state.currentGuess = "";

  renderSolvedRow(rowIndex, guess, result, true);

  const revealDuration = wordLength * 90 + 350;

  setTimeout(() => {
    updateKeyboardState(guess, result);
    updateProgress();

    const won = guess === state.answer.word;
    const outOfAttempts = state.guesses.length >= MAX_ATTEMPTS;

    if(won){
      state.gameOver = true;
      state.won = true;
      saveActiveGame();
      finishGame();
    }else if(outOfAttempts){
      state.gameOver = true;
      state.won = false;
      saveActiveGame();
      finishGame();
    }else{
      saveActiveGame();
      maybeShowMidGameQuip();
    }
  }, revealDuration);
}

function maybeShowMidGameQuip(){
  const used = state.guesses.length;
  if(used === MAX_ATTEMPTS - 1){
    showToast(LAST_ATTEMPT_QUIP);
    return;
  }
  if(used >= 4 && Math.random() < 0.6){
    showToast(pickRandom(STRUGGLE_QUIPS));
  }else if(Math.random() < 0.3){
    showToast(pickRandom(GENERAL_QUIPS));
  }
}

function shakeRow(rowIndex){
  const row = getRow(rowIndex);
  if(!row) return;
  row.classList.remove("shake");
  void row.offsetWidth; // restart animation
  row.classList.add("shake");
}

/* =========================================================
   Confetti (lightweight, respects reduced motion)
   ========================================================= */
function launchConfetti(){
  const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if(prefersReduced) return;

  const layer = document.getElementById("confetti-layer");
  layer.innerHTML = "";
  const colors = ["var(--teal)", "var(--lime)", "var(--coral)", "var(--amber)", "var(--teal-deep)"];
  const pieceCount = 26;

  for(let i=0;i<pieceCount;i++){
    const piece = document.createElement("span");
    piece.className = "confetti-piece";
    const size = 5 + Math.random() * 5;
    piece.style.width = `${size}px`;
    piece.style.height = `${size * 0.4}px`;
    piece.style.left = `${Math.random() * 100}%`;
    piece.style.background = colors[Math.floor(Math.random() * colors.length)];
    piece.style.animationDuration = `${900 + Math.random() * 700}ms`;
    piece.style.animationDelay = `${Math.random() * 200}ms`;
    layer.appendChild(piece);
  }
  setTimeout(() => { layer.innerHTML = ""; }, 2000);
}

/* =========================================================
   Stats
   ========================================================= */
function recordResult(won, attempts){
  const stats = loadStats();
  stats.played += 1;
  if(won){
    stats.won += 1;
    stats.currentStreak += 1;
    stats.bestStreak = Math.max(stats.bestStreak, stats.currentStreak);
    stats.totalGuessesOnWin += attempts;
  }else{
    stats.currentStreak = 0;
  }
  saveStats(stats);
  return stats;
}

function renderStatsInto(prefix, stats){
  const winRate = stats.played ? Math.round((stats.won / stats.played) * 100) : 0;
  const played = document.getElementById(`${prefix}-played`);
  const winrate = document.getElementById(`${prefix}-winrate`);
  const streak = document.getElementById(`${prefix}-streak`);
  const best = document.getElementById(`${prefix}-best`);
  if(played) played.textContent = stats.played;
  if(winrate) winrate.textContent = `${winRate}%`;
  if(streak) streak.textContent = stats.currentStreak;
  if(best) best.textContent = stats.bestStreak;

  const avgLine = document.getElementById("stat-avg-line");
  if(avgLine){
    const avg = stats.won ? (stats.totalGuessesOnWin / stats.won).toFixed(1) : null;
    avgLine.textContent = avg ? `Average guesses to win: ${avg}` : "Average guesses to win: —";
  }
}

/* =========================================================
   End of game
   ========================================================= */
function finishGame(){
  const attempts = state.guesses.length;
  const stats = recordResult(state.won, attempts);
  // Keep the finished game saved (with gameOver: true) so a refresh on the
  // result screen re-shows the same result instead of resetting to start.
  // startNewGame() is what actually clears it, when the player moves on.
  saveActiveGame();
  updateStreakBadge();
  renderResultPanel(attempts, stats, true);
}

function renderResultPanel(attempts, stats, isFresh){
  const headline = document.getElementById("result-headline");
  const captionEl = document.getElementById("result-caption");
  const wordEl = document.getElementById("result-word");
  const sublineEl = document.getElementById("result-subline");
  const quipEl = document.getElementById("result-quip");
  const categoryEl = document.getElementById("connection-category");
  const descriptionEl = document.getElementById("connection-description");
  const streakLineEl = document.getElementById("result-streak-line");

  if(state.won){
    headline.textContent = "🎉 You found it!";
    captionEl.textContent = "";
    wordEl.textContent = state.answer.word;
    sublineEl.textContent = `Solved in ${attempts} / ${MAX_ATTEMPTS}`;
    let quip = WIN_MESSAGES[attempts] || "";
    if(attempts === 1) quip = `${quip} ${FAST_SOLVE_EXTRA}`;
    if(state.answer.easterEgg && Math.random() < 0.5) quip = `${quip} ${state.answer.easterEgg}`;
    quipEl.textContent = quip;
  }else{
    headline.textContent = "💨 The word escaped";
    captionEl.textContent = "The word was";
    wordEl.textContent = state.answer.word;
    sublineEl.textContent = "";
    quipEl.textContent = isFresh ? pickRandom(LOSE_QUIPS) : LOSE_QUIPS[0];
  }

  categoryEl.textContent = `${categoryIcon(state.answer.category)} ${state.answer.category}`;
  descriptionEl.textContent = state.answer.description;

  if(state.won && stats.currentStreak > 1){
    streakLineEl.textContent = `🔥 Streak: ${stats.currentStreak}`;
    streakLineEl.hidden = false;
  }else if(!state.won && isFresh){
    streakLineEl.textContent = "💔 Streak broken";
    streakLineEl.hidden = false;
  }else{
    streakLineEl.hidden = true;
  }

  renderStatsInto("rstat", stats);
  renderStatsInto("stat", stats);

  // restart the connection reveal + burst animation each time
  const reveal = document.getElementById("connection-reveal");
  reveal.style.animation = "none";
  void reveal.offsetWidth;
  reveal.style.animation = "";
  const burst = reveal.querySelector(".connection-burst");
  burst.style.animation = "none";
  void burst.offsetWidth;
  burst.style.animation = "";

  openModal(resultOverlay);

  if(state.won && isFresh){
    launchConfetti();
  }
}

/* =========================================================
   Game lifecycle
   ========================================================= */
function startNewGame(){
  clearActiveGame();
  state = {
    answer: getNextWord(),
    guesses: [],
    currentGuess: "",
    gameOver: false,
    won: false
  };
  buildGrid(state.answer.word.length);
  buildKeyboard();
  buildProgressDots();
  updateStreakBadge();
  saveActiveGame();
  showScreen(screenGame);
}

function resumeGame(saved){
  state = saved;
  buildGrid(state.answer.word.length);
  buildKeyboard();
  buildProgressDots();
  updateStreakBadge();
  // replay past guesses instantly (no animation) to rebuild board + keyboard
  state.guesses.forEach((g, i) => {
    renderSolvedRow(i, g.guess, g.result, false);
    updateKeyboardState(g.guess, g.result);
  });
  updateProgress();
  renderCurrentGuess();
  showScreen(screenGame);

  if(state.gameOver){
    const stats = loadStats();
    renderResultPanel(state.guesses.length, stats, false);
  }
}

/* =========================================================
   Event wiring
   ========================================================= */
document.getElementById("btn-play").addEventListener("click", startNewGame);
document.getElementById("btn-play-again").addEventListener("click", () => {
  closeModal(resultOverlay);
  startNewGame();
});

document.getElementById("btn-how-to-play").addEventListener("click", () => openModal(modalHowto));
document.getElementById("btn-how-to-play-2").addEventListener("click", () => openModal(modalHowto));

document.getElementById("btn-stats-open").addEventListener("click", () => {
  renderStatsInto("stat", loadStats());
  openModal(modalStats);
});
document.getElementById("btn-stats-open-2").addEventListener("click", () => {
  renderStatsInto("stat", loadStats());
  openModal(modalStats);
});

document.querySelectorAll("[data-close-modal]").forEach(btn => {
  btn.addEventListener("click", (e) => {
    const overlay = e.target.closest(".modal-overlay");
    if(overlay) closeModal(overlay);
  });
});

[modalHowto, modalStats].forEach(overlay => {
  overlay.addEventListener("click", (e) => {
    if(e.target === overlay) closeModal(overlay);
  });
});

/* small hidden interaction: click the header logo a few times */
let logoClickCount = 0;
let logoClickTimer = null;
document.getElementById("logo-header").addEventListener("click", () => {
  logoClickCount += 1;
  clearTimeout(logoClickTimer);
  logoClickTimer = setTimeout(() => { logoClickCount = 0; }, 1500);
  if(logoClickCount >= 5){
    showToast("📡 You found the actual signal.");
    logoClickCount = 0;
  }
});

/* =========================================================
   Boot
   ========================================================= */
(function boot(){
  const saved = loadActiveGame();
  if(saved && saved.answer){
    resumeGame(saved);
  }else{
    showScreen(screenStart);
  }
})();

