'use strict';

// ─── CANVAS ─────────────────────────────────────────────────────
const canvas = document.getElementById('gameCanvas');
const ctx    = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;
const W = 800, H = 400, GROUND = 330, CHAR_X = 130;

// ─── SPRITE LOADER ──────────────────────────────────────────────
function loadImg(src) {
  const img = new Image();
  img.src = src;
  return img;
}
const SPRITES = {
  run1:    loadImg('character/sheruns1.png'),
  run2:    loadImg('character/sheruns2.png'),
  run3:    loadImg('character/sheruns3.png'),
  falls:   loadImg('character/shefalls.png'),
  escapes: loadImg('character/sheescapes.png'),
  ghost:   loadImg('ghost/ghost.png'),
  scary:   loadImg('ghost/scaryghost.png'),
};

// ─── STATE ──────────────────────────────────────────────────────
let gameState     = 'idle';
let playerWorldX  = 0;
let ghostWorldX   = -520;
let playerSpeed   = 2.5;
let ghostSpeed    = 1.6;
let wrongAnswers  = 0;
let obstaclesDone = 0;
let questions     = [];
let currentQ      = null;
let answerLocked  = false;
let jumpActive    = false, jumpY = 0, jumpVY = 0;
let tripActive    = false, tripTimer = 0;
let charFrame     = 0, frameTimer = 0;
let ghostBob      = 0;
let scroll        = 0;
let victoryRun    = false;
let ghostCaught   = false;
let audioCtx      = null;
let rainAudio     = null;
let windAudio     = null;
let windTimeout   = null;

// ─── OBSTACLES ──────────────────────────────────────────────────
const OBSTACLES = Array.from({length: 10}, (_, i) => ({
  worldX: 600 + i * 680,
  triggered: false,
  type: i % 3
}));
const DOOR_X = OBSTACLES[9].worldX + 600;

// ─── RAIN PARTICLES ─────────────────────────────────────────────
const RAIN = Array.from({length: 110}, () => ({
  x: Math.random() * W,
  y: Math.random() * H,
  vy: 5 + Math.random() * 5,
  vx: 1.5
}));

// ─── AUDIO ──────────────────────────────────────────────────────
function initAudio() {
  try {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();

    // Rain sound — loop at low volume
    rainAudio = new Audio('yagmursesi.mp3');
    rainAudio.loop   = true;
    rainAudio.volume = 0.3;
    rainAudio.play().catch(() => {});

    // Wind/howl — schedule random intervals
    function scheduleWind() {
      const delay = 15000 + Math.random() * 15000;
      windTimeout = setTimeout(() => {
        windAudio = new Audio('ugultuluses.mp3');
        windAudio.volume = 0.55;
        windAudio.play().catch(() => {});
        scheduleWind();
      }, delay);
    }
    scheduleWind();
  } catch(e) {}
}

function stopAudio() {
  if (rainAudio) { rainAudio.pause(); rainAudio.currentTime = 0; }
  if (windAudio) { windAudio.pause(); windAudio.currentTime = 0; }
  if (windTimeout) clearTimeout(windTimeout);
}

// ─── DRAW HELPERS ───────────────────────────────────────────────
const P = 4;
function drawSprite(img, cx, cy, w, h) {
  if (!img.complete || img.naturalWidth === 0) return;
  ctx.drawImage(img, cx - w / 2, cy - h, w, h);
}

// ─── BACKGROUND ─────────────────────────────────────────────────
function drawBG(sc) {
  // Sky
  ctx.fillStyle = '#050810'; ctx.fillRect(0, 0, W, H);
  // Ceiling
  ctx.fillStyle = '#0c1020'; ctx.fillRect(0, 0, W, 38);
  for (let i = 0; i < 10; i++) {
    const bx = ((i * 90 - sc * 0.12) % 900 + 900) % 900 - 90;
    ctx.fillStyle = i % 2 ? '#0e1228' : '#0b0f20';
    ctx.fillRect(bx, 2, 88, 34);
  }
  // Far wall stones
  for (let col = 0; col < 10; col++) for (let row = 0; row < 4; row++) {
    const bx = ((col * 110 - sc * 0.18) % 1100 + 1100) % 1100 - 110;
    ctx.fillStyle = (col + row) % 2 ? '#090c18' : '#0b0f22';
    ctx.fillRect(bx, 40 + row * 60, 108, 58);
  }
  // Gothic arches
  for (let i = 0; i < 5; i++) {
    const ax = ((i * 210 - sc * 0.32) % 1050 + 1050) % 1050 - 210 + 50;
    ctx.fillStyle = '#06090f'; ctx.fillRect(ax, 55, 95, 230);
    ctx.fillStyle = '#141830';
    ctx.fillRect(ax - 8, 50, 8, 235); ctx.fillRect(ax + 95, 50, 8, 235);
    ctx.fillRect(ax - 8, 46, 111, 8);
    ctx.fillStyle = 'rgba(100,140,220,0.07)'; ctx.fillRect(ax, 55, 95, 230);
  }
  // Torches
  for (let i = 0; i < 4; i++) {
    const tx = ((i * 250 - sc * 0.38) % 1000 + 1000) % 1000 - 250 + 80;
    const fl = 0.6 + 0.4 * Math.sin(Date.now() / 190 + i * 1.8);
    ctx.fillStyle = '#2a1a08'; ctx.fillRect(tx, 148, 14, 28);
    ctx.fillStyle = `rgba(255,130,0,${0.12 * fl})`;
    ctx.beginPath(); ctx.arc(tx + 7, 145, 18, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = `rgba(255,${90 + Math.random() * 60},0,${0.85 * fl})`;
    ctx.fillRect(tx + 3, 136, 8, 14);
    ctx.fillStyle = `rgba(255,255,0,${0.7 * fl})`;
    ctx.fillRect(tx + 4, 138, 6, 9);
  }
  // Floor
  ctx.fillStyle = '#090c14'; ctx.fillRect(0, GROUND, W, H - GROUND);
  for (let i = 0; i < 12; i++) {
    const fx = ((i * 78 - sc * 0.75) % 936 + 936) % 936 - 78;
    ctx.fillStyle = i % 2 ? '#0b0e18' : '#0d1020';
    ctx.fillRect(fx, GROUND, 76, H - GROUND);
    ctx.fillStyle = '#06070f'; ctx.fillRect(fx + 76, GROUND, 2, H - GROUND);
  }
  // Vignette shadows
  let g = ctx.createLinearGradient(0, 0, 0, 70);
  g.addColorStop(0, 'rgba(0,0,0,0.85)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, 70);
  g = ctx.createLinearGradient(0, GROUND - 15, 0, GROUND + 15);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.7)');
  ctx.fillStyle = g; ctx.fillRect(0, GROUND - 15, W, 30);
}

// ─── RAIN ───────────────────────────────────────────────────────
function drawRain() {
  ctx.strokeStyle = 'rgba(120,165,230,0.3)'; ctx.lineWidth = 1;
  for (const d of RAIN) {
    ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + d.vx * 2, d.y + 9); ctx.stroke();
    d.x += d.vx; d.y += d.vy;
    if (d.y > H) { d.y = -8; d.x = Math.random() * W; }
    if (d.x > W) d.x = 0;
  }
}

// ─── CHARACTER (sprite-based) ────────────────────────────────────
const CHAR_W = 72, CHAR_H = 96;

function drawChar(cx, cy, frame, tripping, jy) {
  const groundY = cy - jy;
  ctx.save();
  if (tripping) {
    // Draw fall sprite
    ctx.translate(cx, groundY);
    ctx.rotate(0.5);
    drawSprite(SPRITES.falls, 0, 0, CHAR_W, CHAR_H);
  } else if (gameState === 'victory') {
    drawSprite(SPRITES.escapes, cx, groundY, CHAR_W, CHAR_H);
  } else {
    const runFrames = [SPRITES.run1, SPRITES.run2, SPRITES.run3, SPRITES.run2];
    const img = runFrames[frame % 4];
    drawSprite(img, cx, groundY, CHAR_W, CHAR_H);
  }
  ctx.restore();
}

// ─── GHOST (sprite-based) ────────────────────────────────────────
const GHOST_W = 80, GHOST_H = 100;

function drawGhost(cx, cy, bob) {
  const img = ghostCaught ? SPRITES.scary : SPRITES.ghost;
  // Glow halo
  const grd = ctx.createRadialGradient(cx, cy + bob - GHOST_H / 2, 5, cx, cy + bob - GHOST_H / 2, GHOST_W);
  grd.addColorStop(0, 'rgba(160,185,255,0.25)');
  grd.addColorStop(1, 'rgba(100,130,255,0)');
  ctx.fillStyle = grd;
  ctx.fillRect(cx - GHOST_W, cy + bob - GHOST_H - 20, GHOST_W * 2, GHOST_H + 40);
  drawSprite(img, cx, cy + bob, GHOST_W, GHOST_H);
}

// ─── OBSTACLES ──────────────────────────────────────────────────
function drawObstacle(cx, cy, type) {
  ctx.save(); ctx.translate(cx, cy);
  if (type === 0) { // Broken chair
    ctx.fillStyle = '#3d2b1f';
    ctx.fillRect(-5*P, -8*P, P, 8*P); ctx.fillRect(4*P, -8*P, P, 8*P);
    ctx.fillRect(-5*P, -8*P, 10*P, 2*P);
    ctx.fillRect(-4*P, -14*P, P, 6*P); ctx.fillRect(3*P, -14*P, P, 6*P);
    ctx.fillStyle = '#5c3d28'; ctx.fillRect(-5*P, -14*P, 10*P, 2*P);
    ctx.fillStyle = '#8b5e3c'; ctx.fillRect(-P, -10*P, 3*P, 2*P);
  } else if (type === 1) { // Candelabra
    ctx.fillStyle = '#8b7020';
    ctx.fillRect(-3*P, 0, 6*P, P); ctx.fillRect(-P, -12*P, 2*P, 12*P);
    ctx.fillRect(-5*P, -13*P, 10*P, P);
    ctx.fillRect(-5*P, -15*P, 2*P, P); ctx.fillRect(-P, -15*P, 2*P, P); ctx.fillRect(3*P, -15*P, 2*P, P);
    ctx.fillStyle = '#ff8c00';
    ctx.fillRect(-5*P, -18*P, 2*P, 3*P); ctx.fillRect(-P, -18*P, 2*P, 3*P); ctx.fillRect(3*P, -18*P, 2*P, 3*P);
    ctx.fillStyle = 'rgba(255,200,0,0.6)';
    ctx.fillRect(-4*P, -19*P, P, 2*P); ctx.fillRect(0, -19*P, P, 2*P); ctx.fillRect(4*P, -19*P, P, 2*P);
  } else { // Gargoyle
    ctx.fillStyle = '#4a4a5a';
    ctx.fillRect(-4*P, -14*P, 8*P, 14*P); ctx.fillRect(-3*P, -18*P, 6*P, 4*P);
    ctx.fillStyle = '#ff3300';
    ctx.fillRect(-2*P, -16*P, P, P); ctx.fillRect(P, -16*P, P, P);
    ctx.fillStyle = '#383848';
    ctx.fillRect(-7*P, -12*P, 3*P, 8*P); ctx.fillRect(4*P, -12*P, 3*P, 8*P);
  }
  ctx.restore();
}

// ─── EXIT DOOR ──────────────────────────────────────────────────
function drawDoor(cx, cy) {
  ctx.save(); ctx.translate(cx, cy);
  // Glow
  const gr = ctx.createRadialGradient(0, -15*P, 0, 0, -15*P, 26*P);
  gr.addColorStop(0, 'rgba(255,215,0,0.22)'); gr.addColorStop(1, 'rgba(255,215,0,0)');
  ctx.fillStyle = gr; ctx.fillRect(-28*P, -44*P, 56*P, 58*P);
  // Frame
  ctx.fillStyle = '#4a2e0a'; ctx.fillRect(-8*P, -30*P, 16*P, 30*P);
  ctx.fillStyle = '#2a1505'; ctx.fillRect(-7*P, -29*P, 14*P, 28*P);
  ctx.fillStyle = '#3d2508';
  ctx.fillRect(-6*P, -28*P, 5*P, 12*P); ctx.fillRect(P, -28*P, 5*P, 12*P);
  ctx.fillRect(-6*P, -14*P, 5*P, 12*P); ctx.fillRect(P, -14*P, 5*P, 12*P);
  ctx.fillStyle = '#c8a820'; ctx.fillRect(3*P, -17*P, 2*P, 3*P);
  ctx.restore();
}

// ─── HUD ────────────────────────────────────────────────────────
function updateHUD() {
  document.getElementById('obstacleCount').textContent = `OBSTACLES: ${obstaclesDone}/10`;
  const dist = playerWorldX - ghostWorldX;
  const prox = 1 - Math.max(0, Math.min(1, dist / 520));
  document.getElementById('ghostBarFill').style.width = `${prox * 100}%`;
  ['h1', 'h2', 'h3'].forEach((id, i) => {
    document.getElementById(id).classList.toggle('lost', i >= (3 - wrongAnswers));
  });
}

// ─── QUESTION SYSTEM ────────────────────────────────────────────
function showQuestion() {
  gameState = 'question'; answerLocked = false;
  currentQ  = questions[obstaclesDone] || questions[0];
  document.getElementById('qNum').textContent      = `QUESTION ${obstaclesDone + 1} / 10`;
  document.getElementById('qVerb').textContent     = currentQ.verb;
  document.getElementById('qText').textContent     = currentQ.question;
  document.getElementById('qFeedback').textContent = '';
  document.getElementById('qFeedback').className   = 'q-feedback';
  const grid = document.getElementById('qOptions');
  grid.innerHTML = '';
  [...currentQ.options].sort(() => Math.random() - 0.5).forEach(opt => {
    const btn = document.createElement('button');
    btn.className = 'q-option'; btn.textContent = opt;
    btn.id = 'opt_' + opt.replace(/\W/g, '_');
    btn.addEventListener('click', () => handleAnswer(opt, btn, grid));
    grid.appendChild(btn);
  });
  document.getElementById('qModal').style.display = 'flex';
}

function handleAnswer(chosen, btn, grid) {
  if (answerLocked) return; answerLocked = true;
  const correct = chosen === currentQ.answer;
  grid.querySelectorAll('.q-option').forEach(b => {
    b.disabled = true;
    if (b.textContent === currentQ.answer) b.classList.add('correct');
  });
  const fb = document.getElementById('qFeedback');
  if (correct) {
    btn.classList.add('correct');
    fb.textContent = '✓ CORRECT! Speed boost!'; fb.className = 'q-feedback ok';
    setTimeout(applyCorrect, 900);
  } else {
    btn.classList.add('wrong'); wrongAnswers++;
    fb.textContent = wrongAnswers >= 3
      ? '✗ WRONG! The ghost gets you!'
      : `✗ WRONG! Ghost closer! (${wrongAnswers}/3)`;
    fb.className = 'q-feedback bad';
    canvas.classList.add('shake');
    setTimeout(() => canvas.classList.remove('shake'), 420);
    setTimeout(applyWrong, 1100);
  }
}

function applyCorrect() {
  document.getElementById('qModal').style.display = 'none';
  obstaclesDone++;
  playerSpeed   = Math.min(5.5, playerSpeed * 1.2);
  ghostSpeed    = Math.max(0.6, ghostSpeed - 0.1);
  ghostWorldX  -= 180;
  jumpActive    = true; jumpY = 0; jumpVY = -15;
  gameState     = 'playing';
  if (obstaclesDone >= 10) victoryRun = true;
  updateHUD();
}

function applyWrong() {
  document.getElementById('qModal').style.display = 'none';
  if (wrongAnswers >= 3) { doGameOver(); return; }
  playerSpeed  = Math.max(1.2, playerSpeed * 0.8);
  ghostWorldX += 220;
  tripActive   = true; tripTimer = 50;
  gameState    = 'playing'; updateHUD();
}

function doGameOver() {
  gameState    = 'gameover';
  ghostCaught  = true;
  document.getElementById('qModal').style.display         = 'none';
  document.getElementById('goScore').textContent          = `You passed ${obstaclesDone} / 10 obstacles`;
  document.getElementById('gameOverScreen').style.display = 'flex';
}

function doVictory() {
  gameState = 'victory';
  document.getElementById('vicScore').textContent        = wrongAnswers === 0
    ? 'Perfect run — no mistakes!'
    : `Mistakes: ${wrongAnswers}/3`;
  document.getElementById('victoryScreen').style.display = 'flex';
}

function resetGame() {
  playerWorldX = 0; ghostWorldX = -520; playerSpeed = 2.5; ghostSpeed = 1.6;
  wrongAnswers = 0; obstaclesDone = 0;
  jumpActive = false; jumpY = 0; jumpVY = 0;
  tripActive = false; tripTimer = 0;
  charFrame = 0; frameTimer = 0;
  ghostBob = 0; scroll = 0;
  victoryRun = false; ghostCaught = false;
  OBSTACLES.forEach(o => o.triggered = false);
  document.getElementById('gameOverScreen').style.display  = 'none';
  document.getElementById('victoryScreen').style.display   = 'none';
  document.getElementById('qModal').style.display          = 'none';
  updateHUD(); gameState = 'playing';
}

// ─── UPDATE ─────────────────────────────────────────────────────
function update() {
  if (gameState !== 'playing') return;
  playerWorldX += playerSpeed; scroll = playerWorldX;
  ghostWorldX  += ghostSpeed + obstaclesDone * 0.04;
  ghostBob      = Math.sin(Date.now() / 350) * 8;

  if (jumpActive) {
    jumpY += jumpVY; jumpVY += 1.1;
    if (jumpY <= 0 && jumpVY > 0) { jumpY = 0; jumpActive = false; }
  }
  if (tripActive) { tripTimer--; if (tripTimer <= 0) tripActive = false; }
  frameTimer++; if (frameTimer >= 6) { charFrame = (charFrame + 1) % 4; frameTimer = 0; }

  for (const obs of OBSTACLES) {
    if (obs.triggered) continue;
    const sx = CHAR_X + (obs.worldX - playerWorldX);
    if (sx > 0 && sx < CHAR_X + 32 && !jumpActive) {
      obs.triggered = true; showQuestion(); return;
    }
  }
  if (victoryRun && CHAR_X + (DOOR_X - playerWorldX) < CHAR_X + 60) { doVictory(); return; }
  if (ghostWorldX >= playerWorldX - 30) { ghostCaught = true; doGameOver(); return; }
  updateHUD();
}

// ─── DRAW ───────────────────────────────────────────────────────
function draw() {
  ctx.clearRect(0, 0, W, H);
  drawBG(scroll); drawRain();

  for (const obs of OBSTACLES) {
    if (obs.triggered && obstaclesDone > OBSTACLES.indexOf(obs)) continue;
    const sx = CHAR_X + (obs.worldX - playerWorldX);
    if (sx > -80 && sx < W + 80) drawObstacle(sx, GROUND, obs.type);
  }
  if (victoryRun) {
    const dsx = CHAR_X + (DOOR_X - playerWorldX);
    if (dsx < W + 100) drawDoor(dsx, GROUND);
  }

  const gsx = CHAR_X - (playerWorldX - ghostWorldX);
  if (gsx > -80 && gsx < W + 40) drawGhost(gsx, GROUND, ghostBob);

  drawChar(CHAR_X, GROUND, charFrame, tripActive, Math.max(0, jumpY));

  // Danger vignette
  const prox = 1 - Math.max(0, Math.min(1, (playerWorldX - ghostWorldX) / 520));
  if (prox > 0.4) {
    const v = ctx.createRadialGradient(W/2, H/2, H*0.3, W/2, H/2, H*0.9);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, `rgba(80,0,0,${(prox - 0.4) * 0.7})`);
    ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  }

  // Obstacle warning
  if (gameState === 'playing') {
    for (const obs of OBSTACLES) {
      if (obs.triggered) continue;
      const d = obs.worldX - playerWorldX;
      if (d > 0 && d < 260) {
        const a = 1 - d / 260;
        ctx.fillStyle = `rgba(255,80,0,${a * 0.1})`; ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = `rgba(255,160,0,${a})`;
        ctx.font = '7px "Press Start 2P",monospace';
        ctx.textAlign = 'center'; ctx.fillText('⚠ OBSTACLE AHEAD', W / 2, 26);
      }
      break;
    }
  }
}

// ─── GAME LOOP ──────────────────────────────────────────────────
function gameLoop() {
  update();
  if (gameState !== 'gameover' && gameState !== 'victory') draw();
  requestAnimationFrame(gameLoop);
}

// ─── FALLBACK QUESTIONS ─────────────────────────────────────────
const FALLBACK_Q = [
  {verb:'CATCH', question:"Past tense of 'CATCH'?", options:['Catched','Caught','Cought','Cot'], answer:'Caught'},
  {verb:'GO',    question:"Past tense of 'GO'?",    options:['Goed','Goes','Went','Gone'],       answer:'Went'},
  {verb:'RUN',   question:"Past tense of 'RUN'?",   options:['Runned','Ran','Run','Ranned'],     answer:'Ran'},
  {verb:'SEE',   question:"Past tense of 'SEE'?",   options:['Seen','Seed','Saw','Sawed'],       answer:'Saw'},
  {verb:'THINK', question:"Past tense of 'THINK'?", options:['Thinked','Thunk','Think','Thought'],answer:'Thought'},
  {verb:'WRITE', question:"Past tense of 'WRITE'?", options:['Writed','Wrote','Written','Writ'], answer:'Wrote'},
  {verb:'BRING', question:"Past tense of 'BRING'?", options:['Bringed','Brung','Brought','Brang'],answer:'Brought'},
  {verb:'SPEAK', question:"Past tense of 'SPEAK'?", options:['Speaked','Spoken','Spoked','Spoke'],answer:'Spoke'},
  {verb:'FIND',  question:"Past tense of 'FIND'?",  options:['Finded','Foud','Find','Found'],    answer:'Found'},
  {verb:'KNOW',  question:"Past tense of 'KNOW'?",  options:['Knowed','Known','Knew','Knewed'],  answer:'Knew'},
];

// ─── BOOTSTRAP ──────────────────────────────────────────────────
fetch('questions.json')
  .then(r => r.json())
  .then(d => { questions = d; })
  .catch(() => { questions = FALLBACK_Q; });

document.getElementById('btnStart').addEventListener('click', () => {
  if (!questions.length) questions = FALLBACK_Q;
  initAudio();
  document.getElementById('startScreen').style.display   = 'none';
  document.getElementById('gameContainer').style.display = 'flex';
  updateHUD(); gameState = 'playing';
  requestAnimationFrame(gameLoop);
});

document.getElementById('btnRestart').addEventListener('click', () => {
  document.getElementById('gameOverScreen').style.display = 'none';
  resetGame();
});

document.getElementById('btnPlayAgain').addEventListener('click', () => {
  document.getElementById('victoryScreen').style.display = 'none';
  resetGame();
});

document.addEventListener('keydown', e => {
  if ((e.code === 'Space' || e.code === 'ArrowUp') && gameState === 'playing' && !jumpActive) {
    jumpActive = true; jumpY = 0; jumpVY = -15;
  }
});

// Mobile jump button
document.getElementById('btnJump').addEventListener('touchstart', e => {
  e.preventDefault();
  if (gameState === 'playing' && !jumpActive) {
    jumpActive = true; jumpY = 0; jumpVY = -15;
  }
}, { passive: false });

// Tap canvas to jump on mobile
canvas.addEventListener('touchstart', e => {
  e.preventDefault();
  if (gameState === 'playing' && !jumpActive) {
    jumpActive = true; jumpY = 0; jumpVY = -15;
  }
}, { passive: false });
