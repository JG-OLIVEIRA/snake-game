'use strict';

// ---- Configuração ----
const GRID_SIZE = 20;            // células por lado
const CELL = 20;                 // pixels por célula
const POINTS_PER_LEVEL = 5;      // comidas para subir de nível
const TICK_STEP_MS = 12;         // redução por nível
const MIN_TICK_MS = 60;          // limite de velocidade
const OBSTACLES_PER_LEVEL = 3;   // blocos novos a cada nível (modo obstáculos)
const OBSTACLE_SAFE_DIST = 4;    // distância mínima (Manhattan) entre a cabeça e um bloco novo
const SWIPE_MIN_PX = 24;         // deslocamento mínimo para contar como swipe
const HIGH_SCORE_KEY = 'snakeHighScore';
const MUTED_KEY = 'snakeMuted';
const SETTINGS_KEY = 'snakeSettings';

const MODES = {
  classic: 'Clássico',
  wrap: 'Sem paredes',
  obstacles: 'Obstáculos',
};

// Intervalo entre passos no nível 1, por dificuldade.
const DIFFICULTIES = {
  easy: { label: 'Fácil', baseTickMs: 180 },
  normal: { label: 'Normal', baseTickMs: 150 },
  hard: { label: 'Difícil', baseTickMs: 120 },
};

const DEFAULT_SETTINGS = { mode: 'classic', difficulty: 'normal' };

// Efeitos sonoros: cada nota é [frequência Hz, duração ms, atraso ms].
const SOUNDS = {
  eat: [[880, 70, 0]],
  levelUp: [[523, 90, 0], [659, 90, 90], [784, 160, 180]],
  gameOver: [[392, 160, 0], [262, 280, 160]],
  win: [[523, 120, 0], [659, 120, 120], [784, 120, 240], [1047, 320, 360]],
};

// Cores do tabuleiro; as da página ficam em style.css (mesmos nomes).
const COLORS = {
  grid: '#cdd6c4',     // pontos nas interseções
  coral: '#d8432f',    // anel vermelho
  tinta: '#23352b',    // anel preto e cabeça
  anel: '#f2df9b',     // anel claro
  food: '#4c9c93',     // ovo
  foodSpot: '#e4f1ee',
  obstacle: '#8e9784', // seixo
};

// Anéis da cobra-coral, contados a partir do pescoço: o padrão anda junto com o corpo.
const BANDS = [COLORS.coral, COLORS.coral, COLORS.coral, COLORS.tinta, COLORS.anel, COLORS.tinta];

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
const settingsEl = document.getElementById('settings');
const modeLabelEl = document.getElementById('mode-label');

// ---- Estado ----
let snake;
let direction;
let nextDirections;
let food;
let obstacles = [];
let score;
let level;
let settings = loadSettings();
let highScore = loadHighScore();
let state = 'ready'; // 'ready' | 'running' | 'paused' | 'over'
let timerId = null;
let muted = loadMuted();
let audioCtx = null;

// Cada combinação de modo e dificuldade tem o seu recorde. Clássico + normal
// usa a chave antiga, para não perder o recorde de antes dos modos existirem.
function highScoreKey() {
  const { mode, difficulty } = settings;
  if (mode === DEFAULT_SETTINGS.mode && difficulty === DEFAULT_SETTINGS.difficulty) return HIGH_SCORE_KEY;
  return `${HIGH_SCORE_KEY}:${mode}:${difficulty}`;
}

function loadHighScore() {
  try {
    return Number(localStorage.getItem(highScoreKey())) || 0;
  } catch {
    return 0;
  }
}

function saveHighScore() {
  try {
    localStorage.setItem(highScoreKey(), String(highScore));
  } catch {
    // localStorage indisponível: o recorde vale só para esta sessão.
  }
}

function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {};
    return {
      mode: Object.hasOwn(MODES, saved.mode) ? saved.mode : DEFAULT_SETTINGS.mode,
      difficulty: Object.hasOwn(DIFFICULTIES, saved.difficulty) ? saved.difficulty : DEFAULT_SETTINGS.difficulty,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // localStorage indisponível: a configuração vale só para esta sessão.
  }
}

// Só muda entre partidas; o recorde exibido passa a ser o da nova combinação.
function changeSetting(key, value) {
  if (state !== 'ready' && state !== 'over') return;
  settings[key] = value;
  saveSettings();
  highScore = loadHighScore();
  updateScoreboard();
  updateSettingsUI();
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
  const baseTickMs = DIFFICULTIES[settings.difficulty].baseTickMs;
  return Math.max(MIN_TICK_MS, baseTickMs - (level - 1) * TICK_STEP_MS);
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
  obstacles = [];
  food = null;
  food = randomFreeCell();
  updateScoreboard();
  draw();
}

const samePos = (a, b) => a.x === b.x && a.y === b.y;

// Célula aleatória sem cobra, obstáculo ou comida que passe no filtro, ou null se não houver.
function randomFreeCell(filter = () => true) {
  const taken = food ? [...snake, ...obstacles, food] : [...snake, ...obstacles];
  const occupied = new Set(taken.map((p) => `${p.x},${p.y}`));
  const free = [];
  for (let y = 0; y < GRID_SIZE; y++) {
    for (let x = 0; x < GRID_SIZE; x++) {
      if (!occupied.has(`${x},${y}`) && filter({ x, y })) free.push({ x, y });
    }
  }
  return free.length ? free[Math.floor(Math.random() * free.length)] : null;
}

// Coloca blocos novos longe da cabeça, para não surgirem bem na frente da cobra.
function addObstacles(count) {
  const head = snake[0];
  const farFromHead = (c) => Math.abs(c.x - head.x) + Math.abs(c.y - head.y) >= OBSTACLE_SAFE_DIST;
  for (let i = 0; i < count; i++) {
    const cell = randomFreeCell(farFromHead);
    if (!cell) break;
    obstacles.push(cell);
  }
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
  if (settings.mode === 'wrap') {
    // Sem paredes: sai de um lado e entra pelo outro.
    newHead.x = (newHead.x + GRID_SIZE) % GRID_SIZE;
    newHead.y = (newHead.y + GRID_SIZE) % GRID_SIZE;
  }
  const eating = food && samePos(newHead, food);

  // A cauda sai do lugar neste tick, a menos que a cobra coma.
  const body = eating ? snake : snake.slice(0, -1);
  const hitWall = newHead.x < 0 || newHead.y < 0 || newHead.x >= GRID_SIZE || newHead.y >= GRID_SIZE;
  const hitSelf = body.some((p) => samePos(p, newHead));
  const hitObstacle = obstacles.some((p) => samePos(p, newHead));

  if (hitWall || hitSelf || hitObstacle) {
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
      if (settings.mode === 'obstacles') addObstacles(OBSTACLES_PER_LEVEL);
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
  showOverlay(
    title,
    `${score} pontos, recorde ${highScore}\nToque ou pressione Espaço ou Enter para jogar de novo`,
    { showSettings: true },
  );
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
    // Com o foco num botão de configuração, Espaço/Enter escolhem a opção.
    if (event.target.closest?.('#settings button')) return;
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

settingsEl.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-setting]');
  if (!button) return;
  changeSetting(button.dataset.setting, button.dataset.value);
  // Depois de um clique (detail > 0), tira o foco para o Espaço voltar ao jogo.
  if (event.detail) button.blur();
});

// Pausa automaticamente se a aba perder o foco.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state === 'running') togglePause();
});

// Toque no tabuleiro: swipe muda a direção, toque simples é a ação principal.
let swipeStart = null;

boardEl.addEventListener('pointerdown', (event) => {
  // A área de configurações cuida do próprio clique; capturar o ponteiro aqui
  // desviaria o clique dos botões para o tabuleiro.
  if (!event.isPrimary || event.target.closest('#settings')) return;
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
  // Botão de alternância: "pressionado" quer dizer som ligado.
  muteBtn.setAttribute('aria-pressed', String(!muted));
}

function updateSettingsUI() {
  for (const button of settingsEl.querySelectorAll('button[data-setting]')) {
    const selected = settings[button.dataset.setting] === button.dataset.value;
    button.setAttribute('aria-pressed', String(selected));
  }
  modeLabelEl.textContent = `${MODES[settings.mode]}, dificuldade ${DIFFICULTIES[settings.difficulty].label.toLowerCase()}`;
}

// Reinicia uma animação CSS mesmo que a classe já esteja aplicada.
function flash(el, className) {
  el.classList.remove(className);
  void el.offsetWidth; // força o reflow
  el.classList.add(className);
}

function showOverlay(title, text, { showSettings = false } = {}) {
  overlayTitleEl.textContent = title;
  overlayTextEl.textContent = text;
  settingsEl.classList.toggle('hidden', !showSettings);
  overlayEl.classList.remove('hidden');
}

function hideOverlay() {
  overlayEl.classList.add('hidden');
}

function roundCell(x, y, w, h, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

// Passo de `from` até `to` (−1, 0 ou 1 por eixo), considerando a volta da borda no modo sem paredes.
function stepBetween(from, to) {
  const norm = (d) => (Math.abs(d) > 1 ? -Math.sign(d) : d);
  return { x: norm(to.x - from.x), y: norm(to.y - from.y) };
}

function drawSnake() {
  const last = snake.length - 1;
  // Da cauda para a cabeça, para a cabeça ficar por cima.
  for (let i = last; i >= 0; i--) {
    const p = snake[i];
    const color = i === 0 ? COLORS.tinta : i === 1 ? COLORS.anel : BANDS[(i - 2) % BANDS.length];
    // A cauda afina nos três últimos segmentos.
    const taper = Math.max(0, 3 - (last - i));
    const inset = 2 + (i > 0 ? taper * 1.5 : 0);
    const x = p.x * CELL;
    const y = p.y * CELL;
    roundCell(x + inset, y + inset, CELL - inset * 2, CELL - inset * 2, i === 0 ? 8 : 6, color);

    // Liga o segmento ao da frente, para o corpo ser contínuo.
    if (i > 0) {
      const d = stepBetween(p, snake[i - 1]);
      const half = CELL / 2;
      const w = d.x ? half + inset : CELL - inset * 2;
      const h = d.y ? half + inset : CELL - inset * 2;
      const cx = d.x > 0 ? x + half : d.x < 0 ? x - inset : x + inset;
      const cy = d.y > 0 ? y + half : d.y < 0 ? y - inset : y + inset;
      roundCell(cx, cy, w, h, 0, color);
    }
  }

  // Olhos, virados para onde a cabeça aponta.
  const head = snake[0];
  const facing = snake.length > 1 ? stepBetween(snake[1], head) : direction;
  const cx = head.x * CELL + CELL / 2;
  const cy = head.y * CELL + CELL / 2;
  ctx.fillStyle = COLORS.anel;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(cx + facing.x * 3 + facing.y * side * 4, cy + facing.y * 3 + facing.x * side * 4, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFood() {
  const cx = food.x * CELL + CELL / 2;
  const cy = food.y * CELL + CELL / 2 + 1;
  ctx.fillStyle = COLORS.food;
  ctx.beginPath();
  ctx.ellipse(cx, cy, 6, 7.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.foodSpot;
  for (const [sx, sy, r] of [[-2, -2, 1.2], [2.5, 1.5, 0.9]]) {
    ctx.beginPath();
    ctx.arc(cx + sx, cy + sy, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Grade como pontos nas interseções, feito o papel de uma prancha.
  ctx.fillStyle = COLORS.grid;
  for (let gx = 1; gx < GRID_SIZE; gx++) {
    for (let gy = 1; gy < GRID_SIZE; gy++) {
      ctx.fillRect(gx * CELL - 1, gy * CELL - 1, 2, 2);
    }
  }

  obstacles.forEach((p) => roundCell(p.x * CELL + 2, p.y * CELL + 3, CELL - 4, CELL - 5, [7, 5, 8, 4], COLORS.obstacle));
  if (food) drawFood();
  drawSnake();
}

updateMuteButton();
updateSettingsUI();
reset();
