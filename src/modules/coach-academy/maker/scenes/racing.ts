/**
 * Playable racing game prototype.
 *
 * A small canvas arcade racer drawn and run from the generated page: steer
 * with the arrow keys or the on-screen buttons, dodge traffic, chase the
 * distance and restart after a crash. It uses the `racing-telemetry` design
 * system from the original UIX Maker templates.
 */
import type { CreationPlan } from '../classify';
import type { DesignSystem, Palette, SceneOutput } from '../core';
import { esc, icon, pick } from '../core';

export interface SceneResult {
  palette: Palette;
  output: SceneOutput;
}

const PALETTE: Palette = {
  bg: '#06070b',
  surface: '#0f1118',
  surface2: '#171a24',
  ink: '#f5f7fb',
  muted: '#969eb0',
  accent: '#ff3b30',
  accent2: '#ffb020',
  line: 'rgba(255,255,255,.1)',
};

export function renderRacingGame(plan: CreationPlan, _design: DesignSystem): SceneResult {
  const { isFa, request, topic } = plan;
  const copy = {
    title: pick(isFa, 'NIGHT RUNNER', 'دوندهٔ شب'),
    subtitle: topic && topic.length > 1 ? topic : pick(isFa, 'A playable racing prototype', 'یک نمونهٔ بازی مسابقه‌ای'),
    start: pick(isFa, 'Start race', 'شروع مسابقه'),
    restart: pick(isFa, 'Race again', 'مسابقهٔ دوباره'),
    paused: pick(isFa, 'Paused', 'توقف'),
    resume: pick(isFa, 'Resume', 'ادامه'),
    pause: pick(isFa, 'Pause', 'توقف'),
    speed: pick(isFa, 'Speed', 'سرعت'),
    score: pick(isFa, 'Distance', 'مسافت'),
    best: pick(isFa, 'Best', 'بهترین'),
    over: pick(isFa, 'Crashed!', 'تصادف کردی!'),
    hint: pick(isFa, 'Steer with ← → or the buttons', 'با ← → یا دکمه‌ها فرمان بده'),
    kmh: pick(isFa, 'km/h', 'km/h'),
    m: pick(isFa, 'm', 'متر'),
  };

  const body = `<div class="app">
  <h1 class="sr-only">${esc(request)}</h1>
  <header class="topbar">
    <div class="brand"><span class="mark">${icon('car')}</span><div><strong>${esc(copy.title)}</strong><small>${esc(copy.subtitle)}</small></div></div>
    <div class="hud">
      <div class="hud-cell"><span>${esc(copy.speed)}</span><strong><span data-speed>0</span> ${esc(copy.kmh)}</strong></div>
      <div class="hud-cell"><span>${esc(copy.score)}</span><strong><span data-score>0</span> ${esc(copy.m)}</strong></div>
      <div class="hud-cell"><span>${esc(copy.best)}</span><strong><span data-best>0</span> ${esc(copy.m)}</strong></div>
      <button type="button" class="btn btn--sm" data-pause aria-pressed="false">${icon('pause')}<span>${esc(copy.pause)}</span></button>
    </div>
  </header>

  <main class="stage" data-testid="racing-game">
    <canvas data-canvas width="480" height="640" aria-label="${esc(copy.title)}"></canvas>
    <div class="start-overlay" data-start hidden>
      <span class="eyebrow">${esc(pick(isFa, 'RACING PROTOTYPE', 'نمونهٔ مسابقه‌ای'))}</span>
      <h2>${esc(copy.title)}</h2>
      <p>${esc(copy.hint)}</p>
      <button type="button" class="btn btn--primary" data-start-btn>${icon('play')}<span>${esc(copy.start)}</span></button>
    </div>
    <div class="pause-overlay" data-paused-overlay hidden>
      <span class="eyebrow">${esc(copy.paused)}</span>
      <button type="button" class="btn btn--primary" data-resume>${icon('play')}<span>${esc(copy.resume)}</span></button>
    </div>
    <div class="over-overlay" data-over hidden>
      <span class="eyebrow">${esc(copy.over)}</span>
      <h2><span data-final>0</span> ${esc(copy.m)}</h2>
      <button type="button" class="btn btn--primary" data-restart>${icon('play')}<span>${esc(copy.restart)}</span></button>
    </div>
  </main>

  <div class="controls">
    <button type="button" class="steer" data-left aria-label="${esc(pick(isFa, 'Steer left', 'فرمان به چپ'))}">${icon('left')}</button>
    <span class="hint">${esc(copy.hint)}</span>
    <button type="button" class="steer" data-right aria-label="${esc(pick(isFa, 'Steer right', 'فرمان به راست'))}">${icon('right')}</button>
  </div>
</div>`;

  const css = `
.app{display:flex;flex-direction:column;min-height:100dvh;background:radial-gradient(100% 60% at 50% 0%,#1a0c0e 0%,var(--bg) 58%);overflow:hidden}
.topbar{display:flex;align-items:center;flex-wrap:wrap;gap:10px;padding:10px 16px;border-bottom:1px solid var(--line);background:rgba(6,7,11,.8);backdrop-filter:blur(14px)}
.brand{display:flex;align-items:center;gap:10px;min-width:0}
.brand strong{display:block;font-family:var(--display);font-size:17px;letter-spacing:.16em}
.brand small{display:block;color:var(--muted);font-size:9.5px;letter-spacing:.12em;text-transform:uppercase}
.hud{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin-inline-start:auto}
.hud-cell{display:flex;flex-direction:column;gap:1px;padding:6px 10px;border-radius:11px;border:1px solid var(--line);background:rgba(255,255,255,.03);min-width:78px}
.hud-cell span{font-size:8.5px;letter-spacing:.14em;text-transform:uppercase;color:var(--muted)}
.hud-cell strong{font-family:var(--mono);font-size:12px;color:var(--ink)}
.hud-cell:first-child strong{color:var(--accent2)}
.stage{position:relative;flex:1;display:flex;align-items:center;justify-content:center;padding:10px;min-height:0}
canvas{display:block;width:min(100%,520px,calc((100dvh - 190px) * 0.75));height:auto;aspect-ratio:3/4;border-radius:20px;border:1px solid color-mix(in srgb,var(--accent) 34%,transparent);background:#06090f;box-shadow:0 28px 70px rgba(0,0,0,.55),0 0 50px color-mix(in srgb,var(--accent) 12%,transparent)}
.start-overlay,.pause-overlay,.over-overlay{position:absolute;inset:10px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;text-align:center;border-radius:20px;background:rgba(5,7,12,.72);backdrop-filter:blur(8px);padding:18px;z-index:3}
.start-overlay[hidden],.pause-overlay[hidden],.over-overlay[hidden]{display:none}
.start-overlay h2,.over-overlay h2{font-family:var(--display);font-size:clamp(30px,5vw,52px);line-height:1;letter-spacing:.04em}
.start-overlay p{color:var(--muted);font-size:12px}
.eyebrow{display:block;font-size:9.5px;font-weight:700;letter-spacing:.24em;text-transform:uppercase;color:var(--accent2)}
.controls{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 18px 14px;max-width:620px;margin:0 auto;width:100%}
.steer{display:inline-flex;align-items:center;justify-content:center;width:58px;height:58px;border-radius:18px;border:1px solid color-mix(in srgb,var(--accent) 38%,transparent);background:linear-gradient(160deg,var(--surface2),rgba(8,10,16,.96));color:var(--ink);touch-action:manipulation;user-select:none;transition:transform .12s,background .2s}
.steer:active,.steer.is-down{transform:scale(.94);background:color-mix(in srgb,var(--accent) 22%,transparent)}
.steer .ic{width:24px;height:24px}
.hint{font-size:10.5px;color:var(--muted);letter-spacing:.04em;text-align:center}
@media (max-width:640px){
  .topbar{padding:8px 12px}
  .brand strong{font-size:15px}
  .hud{gap:5px}
  .hud-cell{min-width:64px;padding:5px 8px}
  .hud-cell:nth-child(3){display:none}
  .controls{padding:6px 14px 12px}
  .steer{width:64px;height:64px}
}
@media (min-width:900px){
  .stage{padding:14px}
}
`;

  const script = `
(function(){
  var COPY = ${JSON.stringify(copy)};
  var canvas = document.querySelector('[data-canvas]');
  var ctx = canvas.getContext('2d');
  var W = canvas.width;
  var H = canvas.height;
  var startOverlay = document.querySelector('[data-start]');
  var pauseOverlay = document.querySelector('[data-paused-overlay]');
  var overOverlay = document.querySelector('[data-over]');
  var speedNode = document.querySelector('[data-speed]');
  var scoreNode = document.querySelector('[data-score]');
  var bestNode = document.querySelector('[data-best]');
  var finalNode = document.querySelector('[data-final]');
  var pauseButton = document.querySelector('[data-pause]');
  var state = {
    mode: 'ready',
    playerX: W / 2,
    targetX: W / 2,
    speed: 220,
    distance: 0,
    best: 0,
    dash: 0,
    spawn: 0,
    enemies: [],
    keys: { left: false, right: false },
    last: 0,
    raf: 0
  };
  var ROAD = { x: 86, w: W - 172 };

  function reset() {
    state.mode = 'running';
    state.playerX = W / 2;
    state.targetX = W / 2;
    state.speed = 220;
    state.distance = 0;
    state.dash = 0;
    state.spawn = 0.6;
    state.enemies = [];
    state.last = 0;
    if (startOverlay) startOverlay.hidden = true;
    if (overOverlay) overOverlay.hidden = true;
    if (pauseOverlay) pauseOverlay.hidden = true;
    if (pauseButton) {
      pauseButton.setAttribute('aria-pressed', 'false');
      var label = pauseButton.querySelector('span');
      if (label) label.textContent = COPY.pause;
    }
    if (speedNode) speedNode.textContent = '0';
    if (scoreNode) scoreNode.textContent = '0';
  }
  function crash() {
    state.mode = 'over';
    state.best = Math.max(state.best, Math.floor(state.distance));
    if (bestNode) bestNode.textContent = String(Math.floor(state.best));
    if (finalNode) finalNode.textContent = String(Math.floor(state.distance));
    if (overOverlay) overOverlay.hidden = false;
  }
  function setPaused(paused) {
    if (state.mode === 'over') return;
    if (paused) {
      state.mode = 'paused';
      if (pauseOverlay) pauseOverlay.hidden = false;
      if (pauseButton) {
        pauseButton.setAttribute('aria-pressed', 'true');
        var label = pauseButton.querySelector('span');
        if (label) label.textContent = COPY.resume;
      }
    } else {
      state.mode = 'running';
      state.last = 0;
      if (pauseOverlay) pauseOverlay.hidden = true;
      if (pauseButton) {
        pauseButton.setAttribute('aria-pressed', 'false');
        var label2 = pauseButton.querySelector('span');
        if (label2) label2.textContent = COPY.pause;
      }
    }
  }

  function spawnEnemy() {
    var lanes = 4;
    var lane = Math.floor(Math.random() * lanes);
    var width = 46;
    var gap = (ROAD.w - width) / lanes;
    var x = ROAD.x + gap * lane + (gap - width) / 2 + 8;
    var colors = ['#38bdf8', '#a78bfa', '#22c55e', '#f472b6'];
    state.enemies.push({ x: x, y: -120, w: width, h: 84, speed: 120 + Math.random() * 80, color: colors[lane % colors.length] });
  }

  function rrect(x, y, w, h, r) {
    var radius = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }
  function fillRound(x, y, w, h, r) {
    rrect(x, y, w, h, r);
    ctx.fill();
  }

  function drawCar(cx, cy, color, isPlayer) {
    ctx.save();
    ctx.translate(cx, cy);
    if (isPlayer) {
      ctx.shadowColor = 'rgba(255,59,48,.55)';
      ctx.shadowBlur = 22;
    }
    ctx.fillStyle = isPlayer ? 'rgba(255,59,48,.18)' : 'rgba(0,0,0,0)';
    ctx.beginPath();
    ctx.ellipse(0, 34, 34, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#0a0d13';
    fillRound(-24, -44, 12, 22, 4);
    fillRound(12, -44, 12, 22, 4);
    fillRound(-24, 22, 12, 22, 4);
    fillRound(12, 22, 12, 22, 4);
    ctx.fillStyle = color;
    fillRound(-22, -48, 44, 96, 14);
    ctx.fillStyle = 'rgba(8,12,20,.85)';
    fillRound(-15, -30, 30, 26, 8);
    fillRound(-15, 8, 30, 20, 8);
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    fillRound(-16, -47, 10, 5, 2);
    fillRound(6, -47, 10, 5, 2);
    ctx.restore();
  }

  function draw() {
    var roadX = ROAD.x;
    var roadW = ROAD.w;
    var sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#0a1220');
    sky.addColorStop(1, '#05070c');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    // distant skyline
    ctx.fillStyle = '#0d1930';
    for (var i = 0; i < 12; i++) {
      var bw = 26 + (i % 3) * 14;
      var bh = 60 + ((i * 53) % 90);
      ctx.fillRect((i * 47) % W, 180 - bh, bw, bh);
      ctx.fillStyle = 'rgba(56,189,248,.14)';
      ctx.fillRect((i * 47) % W + 6, 180 - bh + 12, 6, 8);
      ctx.fillStyle = '#0d1930';
    }
    // road
    var roadGrad = ctx.createLinearGradient(roadX, 0, roadX + roadW, 0);
    roadGrad.addColorStop(0, '#171a22');
    roadGrad.addColorStop(.5, '#242934');
    roadGrad.addColorStop(1, '#171a22');
    ctx.fillStyle = roadGrad;
    ctx.fillRect(roadX, 0, roadW, H);
    ctx.strokeStyle = '#ffb020';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(roadX, 0); ctx.lineTo(roadX, H);
    ctx.moveTo(roadX + roadW, 0); ctx.lineTo(roadX + roadW, H);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    for (var y = -60 + (state.dash % 70); y < H; y += 70) {
      for (var lane = 1; lane < 4; lane++) {
        ctx.fillRect(roadX + (roadW / 4) * lane - 2, y, 4, 34);
      }
    }
    // side lights
    ctx.fillStyle = 'rgba(56,189,248,.16)';
    for (var s = -40 + (state.dash % 90); s < H; s += 90) {
      ctx.fillRect(24, s, 34, 4);
      ctx.fillRect(W - 58, s, 34, 4);
    }
    // enemies
    state.enemies.forEach(function(enemy) {
      drawCar(enemy.x + enemy.w / 2, enemy.y, enemy.color, false);
    });
    drawCar(state.playerX, H - 110, '#ff3b30', true);
  }

  function step(time) {
    if (state.mode !== 'running') { state.raf = requestAnimationFrame(step); return; }
    if (!state.last) state.last = time;
    var dt = Math.min(0.05, (time - state.last) / 1000);
    state.last = time;
    state.speed = Math.min(520, state.speed + dt * 9);
    state.distance += state.speed * dt * 0.18;
    state.dash += (state.speed * 2.4) * dt;
    var steer = 520 * dt;
    if (state.keys.left) state.targetX -= steer;
    if (state.keys.right) state.targetX += steer;
    state.targetX = Math.max(ROAD.x + 26, Math.min(ROAD.x + ROAD.w - 26, state.targetX));
    state.playerX += (state.targetX - state.playerX) * Math.min(1, dt * 12);
    state.spawn -= dt;
    if (state.spawn <= 0) {
      state.spawn = Math.max(0.34, 0.95 - state.speed * 0.0011);
      spawnEnemy();
    }
    for (var i = state.enemies.length - 1; i >= 0; i--) {
      var enemy = state.enemies[i];
      enemy.y += (state.speed + enemy.speed) * dt;
      if (enemy.y > H + 130) { state.enemies.splice(i, 1); continue; }
      var pX = state.playerX;
      var pY = H - 110;
      if (Math.abs(enemy.x + enemy.w / 2 - pX) < 40 && Math.abs(enemy.y - pY) < 72) {
        state.enemies.splice(i, 1);
        crash();
        break;
      }
    }
    if (speedNode) speedNode.textContent = String(Math.round(state.speed * 0.6));
    if (scoreNode) scoreNode.textContent = String(Math.floor(state.distance));
    draw();
    state.raf = requestAnimationFrame(step);
  }

  function steer(direction, down) {
    state.keys[direction] = down;
  }
  var leftBtn = document.querySelector('[data-left]');
  var rightBtn = document.querySelector('[data-right]');
  if (leftBtn) {
    leftBtn.addEventListener('pointerdown', function(event) { event.preventDefault(); leftBtn.classList.add('is-down'); steer('left', true); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function(type) {
      leftBtn.addEventListener(type, function() { leftBtn.classList.remove('is-down'); steer('left', false); });
    });
  }
  if (rightBtn) {
    rightBtn.addEventListener('pointerdown', function(event) { event.preventDefault(); rightBtn.classList.add('is-down'); steer('right', true); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function(type) {
      rightBtn.addEventListener(type, function() { rightBtn.classList.remove('is-down'); steer('right', false); });
    });
  }
  document.addEventListener('keydown', function(event) {
    if (event.key === 'ArrowLeft' || event.key === 'a' || event.key === 'A') { steer('left', true); event.preventDefault(); }
    if (event.key === 'ArrowRight' || event.key === 'd' || event.key === 'D') { steer('right', true); event.preventDefault(); }
    if (event.key === 'p' || event.key === 'P' || event.key === 'Escape') {
      if (state.mode === 'running') setPaused(true);
      else if (state.mode === 'paused') setPaused(false);
    }
    if (event.key === 'Enter' && (state.mode === 'ready' || state.mode === 'over')) reset();
  });
  document.addEventListener('keyup', function(event) {
    if (event.key === 'ArrowLeft' || event.key === 'a' || event.key === 'A') steer('left', false);
    if (event.key === 'ArrowRight' || event.key === 'd' || event.key === 'D') steer('right', false);
  });

  var startBtn = document.querySelector('[data-start-btn]');
  if (startBtn) startBtn.addEventListener('click', reset);
  var restartBtn = document.querySelector('[data-restart]');
  if (restartBtn) restartBtn.addEventListener('click', reset);
  var resumeBtn = document.querySelector('[data-resume]');
  if (resumeBtn) resumeBtn.addEventListener('click', function() { setPaused(false); });
  if (pauseButton) pauseButton.addEventListener('click', function() {
    if (state.mode === 'running') setPaused(true);
    else if (state.mode === 'paused') setPaused(false);
  });

  if (startOverlay) startOverlay.hidden = false;
  draw();
  state.raf = requestAnimationFrame(step);
})();
`;

  return { palette: PALETTE, output: { body, css, script } };
}
