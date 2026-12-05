'use strict';

// ---- Configuração ----
const GRID_SIZE = 20;            // células por lado
const CELL = 20;                 // pixels por célula
const POINTS_PER_LEVEL = 5;      // comidas para subir de nível
const BASE_TICK_MS = 150;        // intervalo no nível 1
const TICK_STEP_MS = 12;         // redução por nível
const MIN_TICK_MS = 60;          // limite de velocidade
const HIGH_SCORE_KEY = 'snakeHighScore';
const SWIPE_MIN_PX = 24;         // deslocamento mínimo para contar como swipe
const MUTED_KEY = 'snakeMuted';

// Efeitos sonoros: cada nota é [frequência Hz, duração ms, atraso ms].
const SOUNDS = {
  eat: [[880, 70, 0]],
  levelUp: [[523, 90, 0], [659, 90, 90], [784, 160, 180]],
  gameOver: [[392, 160, 0], [262, 280, 160]],
  win: [[523, 120, 0], [659, 120, 120], [784, 120, 240], [1047, 320, 360]],
};

const COLORS = {
  grid: '#f1efe8',
  snakeBody: '#8fd3b6',
  snakeHead: '#4fae8a',
  food: '#ff8a7a',
};

const DIRECTIONS = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

const KEY_TO_DIRECTION = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
};

// ---- Elementos ----
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const scoreEl = document.getElementById('score');
const highScoreEl = document.getElementById('high-score');
const levelEl = document.getElementById('level');
const overlayEl = document.getElementById('overlay');
const overlayTitleEl = document.getElementById('overlay-title');
const overlayTextEl = document.getElementById('overlay-text');
const boardEl = document.querySelector('.board');
const touchControlsEl = document.querySelector('.touch-controls');
const muteBtn = document.getElementById('mute');

// ---- Estado ----
let snake;
let direction;
let nextDirections;
let food;
let score;
let level;
let highScore = loadHighScore();
let state = 'ready'; // 'ready' | 'running' | 'paused' | 'over'
let timerId = null;
let muted = loadMuted();
let audioCtx = null;

function loadHighScore() {
  try {
    return Number(localStorage.getItem(HIGH_SCORE_KEY)) || 0;
  } catch {
    return 0;
  }
}

function saveHighScore() {
  try {
    localStorage.setItem(HIGH_SCORE_KEY, String(highScore));
  } catch {
    // localStorage indisponível: o recorde vale só para esta sessão.
  }
}

function loadMuted() {
  try {
    return localStorage.getItem(MUTED_KEY) === '1';
  } catch {
    return false;
  }
}

function saveMuted() {
  try {
    localStorage.setItem(MUTED_KEY, muted ? '1' : '0');
  } catch {
    // localStorage indisponível: a preferência vale só para esta sessão.
  }
}

// ---- Áudio ----
// O AudioContext só pode nascer depois de uma ação do usuário (política de autoplay).
function ensureAudio() {
  try {
    if (!audioCtx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) audioCtx = new AudioCtx();
    }
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  } catch {
    audioCtx = null; // Sem áudio: o jogo segue mudo.
  }
}

function playTone(freq, durationMs, type = 'square', when = 0) {
  const start = audioCtx.currentTime + when;
  const end = start + durationMs / 1000;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.08, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, end);
  osc.connect(gain).connect(audioCtx.destination);
  osc.start(start);
  osc.stop(end);
}

function sfx(name) {
  if (muted || !audioCtx) return;
  try {
    for (const [freq, durationMs, delayMs] of SOUNDS[name]) {
      playTone(freq, durationMs, 'square', delayMs / 1000);
    }
  } catch {
    // Falha de áudio não pode interromper o jogo.
  }
}

function toggleMute() {
  muted = !muted;
  saveMuted();
  updateMuteButton();
}

function tickDelay() {
  return Math.max(MIN_TICK_MS, BASE_TICK_MS - (level - 1) * TICK_STEP_MS);
}

function reset() {
  const mid = Math.floor(GRID_SIZE / 2);
  snake = [
    { x: mid, y: mid },
    { x: mid - 1, y: mid },
    { x: mid - 2, y: mid },
  ];
  direction = DIRECTIONS.right;
  nextDirections = [];
  score = 0;
  level = 1;
  boardEl.classList.remove('level-up', 'shake');
  food = randomFreeCell();
  updateScoreboard();
  draw();
}

function randomFreeCell() {
  const occupied = new Set(snake.map((p) => `${p.x},${p.y}`));
  const free = [];
  for (let y = 0; y < GRID_SIZE; y++) {
    for (let x = 0; x < GRID_SIZE; x++) {
      if (!occupied.has(`${x},${y}`)) free.push({ x, y });
    }
  }
  return free.length ? free[Math.floor(Math.random() * free.length)] : null;
}

// ---- Loop ----
function scheduleTick() {
  clearTimeout(timerId);
  timerId = setTimeout(tick, tickDelay());
}

function tick() {
  if (state !== 'running') return;

  if (nextDirections.length) direction = nextDirections.shift();

  const head = snake[0];
  const newHead = { x: head.x + direction.x, y: head.y + direction.y };
  const eating = food && newHead.x === food.x && newHead.y === food.y;

  // A cauda sai do lugar neste tick, a menos que a cobra coma.
  const body = eating ? snake : snake.slice(0, -1);
  const hitWall = newHead.x < 0 || newHead.y < 0 || newHead.x >= GRID_SIZE || newHead.y >= GRID_SIZE;
  const hitSelf = body.some((p) => p.x === newHead.x && p.y === newHead.y);

  if (hitWall || hitSelf) {
    gameOver();
    return;
  }

  snake.unshift(newHead);
  if (eating) {
    const previousLevel = level;
    score++;
    level = 1 + Math.floor(score / POINTS_PER_LEVEL);
    if (score > highScore) highScore = score;
    food = randomFreeCell();
    updateScoreboard();
    if (!food) {
      // Tabuleiro cheio: vitória.
      draw();
      sfx('win');
      endGame('Você venceu! 🎉');
      return;
    }
    flash(scoreEl, 'bump');
    if (level > previousLevel) {
      sfx('levelUp');
      flash(boardEl, 'level-up');
    } else {
      sfx('eat');
    }
  } else {
    snake.pop();
  }

  draw();
  scheduleTick();
}

// ---- Estados ----
function start() {
  ensureAudio();
  reset();
  state = 'running';
  hideOverlay();
  scheduleTick();
}

function togglePause() {
  if (state === 'running') {
    state = 'paused';
    clearTimeout(timerId);
    showOverlay('Pausado', 'Toque ou pressione Espaço ou P para continuar');
  } else if (state === 'paused') {
    ensureAudio();
    state = 'running';
    hideOverlay();
    scheduleTick();
  }
}

function gameOver() {
  sfx('gameOver');
  flash(boardEl, 'shake');
  endGame('Fim de jogo');
}

function endGame(title) {
  state = 'over';
  clearTimeout(timerId);
  saveHighScore();
  showOverlay(title, `Pontos: ${score}  ·  Recorde: ${highScore}\nToque ou pressione Espaço ou Enter para jogar de novo`);
}

// ---- Entrada ----
// Ação principal (Espaço ou toque): começa, pausa ou continua.
function primaryAction() {
  if (state === 'ready' || state === 'over') start();
  else togglePause();
}

function queueDirection(name) {
  const dir = DIRECTIONS[name];
  const last = nextDirections.length ? nextDirections[nextDirections.length - 1] : direction;
  const isSameOrOpposite = (dir.x === last.x && dir.y === last.y) || (dir.x === -last.x && dir.y === -last.y);
  if (!isSameOrOpposite && nextDirections.length < 3) nextDirections.push(dir);
}

document.addEventListener('keydown', (event) => {
  const dirName = KEY_TO_DIRECTION[event.code];

  if (dirName) {
    event.preventDefault();
    if (state === 'running') queueDirection(dirName);
    return;
  }

  if (event.code === 'Space' || event.code === 'Enter' || event.code === 'NumpadEnter') {
    event.preventDefault();
    if (event.code === 'Space') primaryAction();
    else if (state === 'ready' || state === 'over') start();
    return;
  }

  if (event.code === 'KeyP') togglePause();
  if (event.code === 'KeyM') toggleMute();
});

muteBtn.addEventListener('click', () => {
  toggleMute();
  muteBtn.blur(); // Evita que o Espaço acione o botão em vez do jogo.
});

// Pausa automaticamente se a aba perder o foco.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state === 'running') togglePause();
});

// Toque no tabuleiro: swipe muda a direção, toque simples é a ação principal.
let swipeStart = null;

boardEl.addEventListener('pointerdown', (event) => {
  if (!event.isPrimary) return;
  swipeStart = { x: event.clientX, y: event.clientY };
  boardEl.setPointerCapture(event.pointerId);
});

boardEl.addEventListener('pointerup', (event) => {
  if (!swipeStart || !event.isPrimary) return;
  const dx = event.clientX - swipeStart.x;
  const dy = event.clientY - swipeStart.y;
  swipeStart = null;

  if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_MIN_PX) {
    primaryAction();
    return;
  }
  if (state !== 'running') return;
  if (Math.abs(dx) > Math.abs(dy)) queueDirection(dx > 0 ? 'right' : 'left');
  else queueDirection(dy > 0 ? 'down' : 'up');
});

boardEl.addEventListener('pointercancel', () => {
  swipeStart = null;
});

// Botões na tela (só aparecem em telas de toque).
touchControlsEl.addEventListener('pointerdown', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  event.preventDefault();
  if (button.dataset.action === 'pause') primaryAction();
  else if (state === 'running') queueDirection(button.dataset.dir);
});

// ---- Desenho ----
function updateScoreboard() {
  scoreEl.textContent = score;
  highScoreEl.textContent = highScore;
  levelEl.textContent = level;
}

function updateMuteButton() {
  muteBtn.textContent = muted ? '🔇' : '🔊';
  muteBtn.setAttribute('aria-pressed', String(muted));
  muteBtn.setAttribute('aria-label', muted ? 'Ligar som' : 'Desligar som');
}

// Reinicia uma animação CSS mesmo que a classe já esteja aplicada.
function flash(el, className) {
  el.classList.remove(className);
  void el.offsetWidth; // força o reflow
  el.classList.add(className);
}

function showOverlay(title, text) {
  overlayTitleEl.textContent = title;
  overlayTextEl.textContent = text;
  overlayEl.classList.remove('hidden');
}

function hideOverlay() {
  overlayEl.classList.add('hidden');
}

function drawCell(p, color, inset) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(p.x * CELL + inset, p.y * CELL + inset, CELL - inset * 2, CELL - inset * 2, 5);
  ctx.fill();
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = COLORS.grid;
  ctx.lineWidth = 1;
  for (let i = 1; i < GRID_SIZE; i++) {
    ctx.beginPath();
    ctx.moveTo(i * CELL + 0.5, 0);
    ctx.lineTo(i * CELL + 0.5, canvas.height);
    ctx.moveTo(0, i * CELL + 0.5);
    ctx.lineTo(canvas.width, i * CELL + 0.5);
    ctx.stroke();
  }

  if (food) drawCell(food, COLORS.food, 3);
  snake.forEach((p, i) => drawCell(p, i === 0 ? COLORS.snakeHead : COLORS.snakeBody, 1));
}

updateMuteButton();
reset();
