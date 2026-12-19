/**
 * Need for Speed-inspired racing garage.
 *
 * A car in a neon garage with live performance upgrades, paint swatches and
 * rim finishes. The template tokens come from `racing-telemetry` in the
 * original UIX Maker templates; the telemetry stat bars follow the original
 * `StatBars` block shape.
 */
import type { CreationPlan } from '../classify';
import type { DesignSystem, Palette, SceneOutput } from '../core';
import { esc, icon, pick } from '../core';

export interface SceneResult {
  palette: Palette;
  output: SceneOutput;
}

const PALETTE: Palette = {
  bg: '#09090b',
  surface: '#131316',
  surface2: '#1c1c21',
  ink: '#f6f6f5',
  muted: '#9b9ba3',
  accent: '#ff3b30',
  accent2: '#ffb020',
  line: 'rgba(255,255,255,.1)',
};

const PAINTS: Array<[string, string, string]> = [
  ['#ff3b30', 'Rosso Corsa', 'قرمز مسابقه'],
  ['#ffb020', 'Solar Orange', 'نارنجی خورشیدی'],
  ['#f5f5f0', 'Apex White', 'سفید اپکس'],
  ['#1e6bff', 'Cobalt Blue', 'آبی کبالت'],
  ['#22c55e', 'Circuit Green', 'سبز پیست'],
  ['#8b5cf6', 'Ultra Violet', 'بنفش اولترا'],
  ['#111114', 'Midnight Black', 'مشکی نیمه‌شب'],
  ['#94a3b8', 'Titanium', 'تیتانیوم'],
];

const RIMS: Array<[string, string, string]> = [
  ['#cbd5e1', 'Silver forged', 'نقره‌ای فورج'],
  ['#0f1115', 'Black track', 'مشکی پیست'],
  ['#ffb020', 'Gold edition', 'طلایی ویژه'],
];

const UPGRADES: Array<{ id: string; en: string; fa: string; icon: string; cost: number }> = [
  { id: 'engine', en: 'Engine block', fa: 'بلوک موتور', icon: 'gear', cost: 2400 },
  { id: 'turbo', en: 'Turbocharger', fa: 'توربوشارژر', icon: 'bolt', cost: 3200 },
  { id: 'tires', en: 'Track tires', fa: 'تایر پیست', icon: 'target', cost: 1800 },
  { id: 'brakes', en: 'Ceramic brakes', fa: 'ترمز سرامیکی', icon: 'shield', cost: 1500 },
  { id: 'nitro', en: 'Nitro tank', fa: 'مخزن نیترو', icon: 'flame', cost: 2800 },
];

function carSvg(): string {
  return `<svg class="car" viewBox="0 0 900 420" role="img" aria-label="Sports car">
  <defs>
    <linearGradient id="carPaint" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="var(--car-1)"/>
      <stop offset=".5" stop-color="var(--car-2)"/>
      <stop offset="1" stop-color="var(--car-3)"/>
    </linearGradient>
    <linearGradient id="glass" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#26303a"/><stop offset="1" stop-color="#070b10"/>
    </linearGradient>
    <linearGradient id="rim" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="var(--rim)"/><stop offset=".5" stop-color="#20242b"/><stop offset="1" stop-color="var(--rim)"/>
    </linearGradient>
    <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="rgba(255,255,255,.08)"/><stop offset="1" stop-color="rgba(255,255,255,0)"/>
    </linearGradient>
    <radialGradient id="glow"><stop offset="0" stop-color="var(--car-2)" stop-opacity=".5"/><stop offset="1" stop-color="var(--car-2)" stop-opacity="0"/></radialGradient>
    <filter id="soft"><feGaussianBlur stdDeviation="14"/></filter>
  </defs>
  <ellipse cx="460" cy="372" rx="360" ry="26" fill="#000" opacity=".55" filter="url(#soft)"/>
  <ellipse cx="460" cy="352" rx="300" ry="30" fill="url(#glow)"/>
  <path d="M120 356h660l20 34H100z" fill="url(#floor)" opacity=".5"/>
  <g class="car-body">
    <path d="M76 304c14-46 86-66 158-72l72-54c44-30 152-38 232-16l72 54c70 10 128 34 148 74v24H76z" fill="url(#carPaint)" stroke="rgba(255,255,255,.35)" stroke-width="2"/>
    <path d="M342 178c44-24 134-30 202-12l54 44H316z" fill="url(#glass)" stroke="rgba(255,255,255,.28)" stroke-width="1.6"/>
    <path d="M436 160l-4 48M300 230h368" fill="none" stroke="rgba(255,255,255,.18)" stroke-width="2"/>
    <path d="M96 286c60-18 118-22 158-24M760 278c-26-16-64-24-100-28" fill="none" stroke="rgba(0,0,0,.3)" stroke-width="3"/>
    <path d="M120 306h682" stroke="rgba(0,0,0,.4)" stroke-width="3"/>
    <path d="M724 250l58 6-4 20-58-8z" fill="#fff8d8" opacity=".9"/>
    <path d="M84 286l36-4-2 18-36 2z" fill="#ff3b30"/>
    <path d="M760 224l52-12 8 12-54 12z" fill="url(#carPaint)" stroke="rgba(255,255,255,.3)" stroke-width="1.4"/>
    <path d="M646 304v-16h38v14" fill="none" stroke="rgba(255,255,255,.16)" stroke-width="2"/>
  </g>
  <g class="car-wheels">
    <circle cx="224" cy="310" r="62" fill="#07090c" stroke="#1a1d22" stroke-width="8"/>
    <circle cx="224" cy="310" r="42" fill="url(#rim)"/>
    <g stroke="#0b0d10" stroke-width="3" opacity=".7"><path d="M224 268v84M182 310h84M194 280l60 60M254 280l-60 60"/></g>
    <circle cx="224" cy="310" r="12" fill="#111418" stroke="var(--rim)" stroke-width="3"/>
    <circle cx="668" cy="310" r="62" fill="#07090c" stroke="#1a1d22" stroke-width="8"/>
    <circle cx="668" cy="310" r="42" fill="url(#rim)"/>
    <g stroke="#0b0d10" stroke-width="3" opacity=".7"><path d="M668 268v84M626 310h84M638 280l60 60M698 280l-60 60"/></g>
    <circle cx="668" cy="310" r="12" fill="#111418" stroke="var(--rim)" stroke-width="3"/>
  </g>
</svg>`;
}

export function renderGarage(plan: CreationPlan, _design: DesignSystem): SceneResult {
  const { isFa, request, seed } = plan;
  const initial = PAINTS[seed % PAINTS.length];

  const tabs = [
    ['performance', icon('gear'), pick(isFa, 'Performance', 'عملکرد')],
    ['paint', icon('palette'), pick(isFa, 'Paint', 'رنگ')],
    ['rims', icon('grid'), pick(isFa, 'Rims', 'رینگ')],
  ]
    .map(
      ([id, glyph, label], i) =>
        `<button type="button" class="tab-btn${i === 0 ? ' is-active' : ''}" role="tab" data-tab="${id}" aria-selected="${i === 0}">${glyph}<span>${esc(label as string)}</span></button>`,
    )
    .join('');

  const upgradesHtml = UPGRADES.map((upgrade) => {
    const label = isFa ? upgrade.fa : upgrade.en;
    const pips = Array.from({ length: 5 }, (_, i) => `<i class="${i === 0 ? 'on' : ''}"></i>`).join('');
    return `<article class="upgrade" data-upgrade="${upgrade.id}">
      <span class="upgrade-icon">${icon(upgrade.icon)}</span>
      <div class="upgrade-copy"><h3>${esc(label)}</h3><span class="pips" data-pips aria-label="${esc(pick(isFa, 'Level 1 of 5', 'سطح ۱ از ۵'))}">${pips}</span></div>
      <button type="button" class="btn btn--sm upgrade-btn" data-buy><span>${esc(pick(isFa, `Upgrade · $${upgrade.cost.toLocaleString('en-US')}`, `ارتقا · ${upgrade.cost.toLocaleString('en-US')}$`))}</span></button>
    </article>`;
  }).join('');

  const paintHtml = PAINTS.map(
    ([hex, en, fa], i) =>
      `<button type="button" class="swatch${i === seed % PAINTS.length ? ' is-active' : ''}" data-paint="${hex}" style="--swatch:${hex}" aria-label="${esc(isFa ? fa : en)}" aria-pressed="${i === seed % PAINTS.length}"><span></span></button>`,
  ).join('');

  const rimsHtml = RIMS.map(
    ([hex, en, fa], i) =>
      `<button type="button" class="rim-chip${i === 0 ? ' is-active' : ''}" data-rim="${hex}" aria-pressed="${i === 0}"><span class="rim-dot" style="--rim:${hex}"></span><span>${esc(isFa ? fa : en)}</span></button>`,
  ).join('');

  const statRow = (id: string, label: string, value: string, pct: number, unit = '') =>
    `<div class="stat-row"><div class="stat-head"><span>${esc(label)}</span><strong><span data-stat-value="${id}">${esc(value)}</span>${esc(unit)}</strong></div><div class="meter"><span data-stat-bar="${id}" style="width:${pct}%"></span></div></div>`;

  const body = `<div class="app">
  <h1 class="sr-only">${esc(request)}</h1>
  <header class="topbar">
    <div class="brand"><span class="mark">${icon('car')}</span><div><strong>APEX GARAGE</strong><small>${esc(pick(isFa, 'Need for Speed-inspired tuning', 'تونینگ الهام‌گرفته از Need for Speed'))}</small></div></div>
    <div class="cash-chip">${icon('trophy')}<span><span data-cash>28,400</span> CR</span></div>
  </header>

  <div class="garage">
    <main class="showcase">
      <div class="showcase-head"><span class="eyebrow">${esc(pick(isFa, 'Current car', 'خودروی فعلی'))}</span><h2>VORTEX GT</h2><p>${esc(pick(isFa, 'Twin-turbo track build · Class S', 'بیلد پیست دو توربو · کلاس S'))}</p></div>
      <div class="stage" data-testid="garage-stage">
        ${carSvg()}
        <span class="stage-glow" aria-hidden="true"></span>
      </div>
      <div class="car-meta"><span class="paint-name" data-paint-name>${esc(isFa ? initial[2] : initial[1])}</span><span class="car-class">${esc(pick(isFa, 'Top speed build', 'بیلد حداکثر سرعت'))}</span></div>
      <div class="stats" data-testid="garage-stats">
        ${statRow('speed', pick(isFa, 'Top speed', 'حداکثر سرعت'), '312', 78, ' km/h')}
        ${statRow('accel', pick(isFa, '0–100 km/h', '۰ تا ۱۰۰'), '3.9', 72, ' s')}
        ${statRow('handling', pick(isFa, 'Handling', 'فرمان‌پذیری'), '78', 78, '%')}
        ${statRow('nitro', pick(isFa, 'Nitro', 'نیترو'), '60', 60, '%')}
      </div>
      <button type="button" class="btn btn--primary test-btn" data-test-drive>${icon('play')}<span>${esc(pick(isFa, 'Test drive', 'تست رانندگی'))}</span></button>
    </main>

    <aside class="tuner">
      <div class="tuner-tabs" role="tablist" aria-label="${esc(pick(isFa, 'Tuning sections', 'بخش‌های تیونینگ'))}">${tabs}</div>

      <section class="tune-pane is-active" data-pane="performance" role="tabpanel">
        <div class="pane-head"><span class="eyebrow">${esc(pick(isFa, 'Parts', 'قطعات'))}</span><h3>${esc(pick(isFa, 'Upgrades', 'ارتقاها'))}</h3></div>
        <div class="upgrade-list">${upgradesHtml}</div>
      </section>

      <section class="tune-pane" data-pane="paint" role="tabpanel" hidden>
        <div class="pane-head"><span class="eyebrow">${esc(pick(isFa, 'Finish', 'جلوه'))}</span><h3>${esc(pick(isFa, 'Body paint', 'رنگ بدنه'))}</h3></div>
        <p class="pane-copy">${esc(pick(isFa, 'Choose a factory finish. The car updates live.', 'یک جلوهٔ کارخانه‌ای انتخاب کن. خودرو زنده به‌روز می‌شود.'))}</p>
        <div class="swatches" role="group" aria-label="${esc(pick(isFa, 'Paint colours', 'رنگ‌ها'))}">${paintHtml}</div>
      </section>

      <section class="tune-pane" data-pane="rims" role="tabpanel" hidden>
        <div class="pane-head"><span class="eyebrow">${esc(pick(isFa, 'Wheels', 'چرخ‌ها'))}</span><h3>${esc(pick(isFa, 'Rim finish', 'جلوهٔ رینگ'))}</h3></div>
        <p class="pane-copy">${esc(pick(isFa, 'Forged rims matched to the car. Pick a finish.', 'رینگ‌های فورج‌شده هماهنگ با خودرو. یک جلوه انتخاب کن.'))}</p>
        <div class="rim-list" role="group" aria-label="${esc(pick(isFa, 'Rim finishes', 'جلوه‌های رینگ'))}">${rimsHtml}</div>
      </section>
    </aside>
  </div>
  <div class="toast" data-toast hidden></div>
</div>`;

  const css = `
.app{position:relative;display:flex;flex-direction:column;min-height:100dvh;background:radial-gradient(100% 70% at 50% 0%,#1c0c0e 0%,var(--bg) 58%);overflow:hidden}
.topbar{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 16px;border-bottom:1px solid var(--line);background:rgba(9,9,11,.7);backdrop-filter:blur(14px);position:sticky;top:0;z-index:20}
.brand{display:flex;align-items:center;gap:10px;min-width:0}
.brand strong{display:block;font-family:var(--display);font-size:19px;letter-spacing:.14em}
.brand small{display:block;color:var(--muted);font-size:9.5px;letter-spacing:.14em;text-transform:uppercase}
.cash-chip{display:inline-flex;align-items:center;gap:6px;padding:6px 11px;border-radius:999px;border:1px solid color-mix(in srgb,var(--accent2) 45%,transparent);background:color-mix(in srgb,var(--accent2) 12%,transparent);color:var(--accent2);font-family:var(--mono);font-size:11px;font-weight:700}
.garage{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;padding:14px;max-width:1380px;margin:0 auto;flex:1;width:100%;align-items:start}
.showcase{position:relative;border:1px solid var(--line);border-radius:24px;background:linear-gradient(180deg,rgba(28,18,20,.78),rgba(9,9,11,.9));padding:16px;overflow:hidden;box-shadow:0 30px 80px rgba(0,0,0,.5)}
.showcase::before{content:"";position:absolute;inset:0;background-image:linear-gradient(rgba(255,255,255,.04) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.04) 1px,transparent 1px);background-size:46px 46px;mask-image:linear-gradient(to bottom,transparent,#000 30%,#000 70%,transparent);pointer-events:none}
.showcase-head{position:relative;z-index:2;margin-bottom:6px}
.eyebrow{display:block;font-size:9.5px;font-weight:700;letter-spacing:.22em;text-transform:uppercase;color:var(--accent);margin-bottom:3px}
h2{font-family:var(--display);font-size:30px;line-height:1;letter-spacing:.04em}
h3{font-size:14px;font-weight:700;font-family:var(--display);letter-spacing:.03em}
.showcase-head p{color:var(--muted);font-size:11.5px;margin-top:4px}
.stage{position:relative;margin:6px 0 2px;isolation:isolate}
.stage-glow{position:absolute;inset:18% 8% 8%;border-radius:50%;background:radial-gradient(closest-side,color-mix(in srgb,var(--accent) 34%,transparent),transparent);filter:blur(22px);z-index:-1;opacity:.8}
.car{display:block;width:100%;height:auto;transition:filter .4s var(--ease),transform .5s var(--ease);animation:carIn .9s var(--ease) both}
.car.rev{animation:carRev .65s var(--ease)}
.car-meta{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding-top:2px}
.paint-name{padding:4px 9px;border-radius:8px;border:1px solid var(--line);background:rgba(255,255,255,.03);font-family:var(--mono);font-size:10px;letter-spacing:.08em;text-transform:uppercase;color:var(--ink)}
.car-class{color:var(--muted);font-size:10.5px;font-weight:600;letter-spacing:.06em;text-transform:uppercase}
.stats{display:grid;gap:9px;margin-top:14px;padding-top:14px;border-top:1px solid var(--line)}
.stat-head{display:flex;justify-content:space-between;gap:8px;font-size:11px;color:var(--muted);font-weight:600;margin-bottom:4px}
.stat-head strong{color:var(--ink);font-family:var(--mono);font-size:10.5px}
.test-btn{margin-top:14px;width:100%;position:relative;z-index:2}
.tuner{border:1px solid var(--line);border-radius:24px;background:linear-gradient(180deg,rgba(20,20,23,.92),rgba(9,9,11,.96));padding:12px;display:flex;flex-direction:column;gap:12px}
.tuner-tabs{display:flex;gap:6px;padding:5px;border-radius:14px;border:1px solid var(--line);background:rgba(255,255,255,.025)}
.tab-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;flex:1;padding:9px 8px;border-radius:10px;border:1px solid transparent;background:transparent;color:var(--muted);font-size:11px;font-weight:700}
.tab-btn.is-active{background:linear-gradient(135deg,color-mix(in srgb,var(--accent) 22%,transparent),color-mix(in srgb,var(--accent2) 16%,transparent));border-color:color-mix(in srgb,var(--accent) 50%,transparent);color:var(--ink)}
.tune-pane[hidden]{display:none}
.pane-head{margin-bottom:8px}
.pane-copy{color:var(--muted);font-size:11.5px;line-height:1.55;margin-bottom:12px}
.upgrade-list{display:grid;gap:8px}
.upgrade{display:flex;align-items:center;gap:10px;padding:10px;border-radius:14px;border:1px solid var(--line);background:rgba(255,255,255,.03)}
.upgrade-icon{display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:11px;border:1px solid color-mix(in srgb,var(--accent) 34%,transparent);background:color-mix(in srgb,var(--accent) 12%,transparent);color:var(--accent);flex:none}
.upgrade-copy{flex:1;min-width:0}
.upgrade-copy h3{font-size:12px;font-family:var(--body);letter-spacing:0}
.pips{display:inline-flex;gap:3px;margin-top:5px}
.pips i{width:14px;height:4px;border-radius:999px;background:rgba(255,255,255,.12);transition:background .25s}
.pips i.on{background:linear-gradient(90deg,var(--accent2),var(--accent))}
.upgrade-btn{flex:none}
.upgrade-btn[disabled]{opacity:.45;cursor:not-allowed}
.swatches{display:grid;grid-template-columns:repeat(auto-fill,minmax(46px,1fr));gap:10px}
.swatch{position:relative;aspect-ratio:1;border-radius:14px;border:1px solid var(--line);background:transparent;padding:3px;transition:transform .2s,border-color .2s}
.swatch span{display:block;width:100%;height:100%;border-radius:10px;background:var(--swatch);box-shadow:inset 0 2px 4px rgba(255,255,255,.35),inset 0 -4px 8px rgba(0,0,0,.35)}
.swatch:hover{transform:translateY(-2px)}
.swatch.is-active{border-color:var(--accent);box-shadow:0 0 0 2px color-mix(in srgb,var(--accent) 38%,transparent)}
.rim-list{display:grid;gap:8px}
.rim-chip{display:flex;align-items:center;gap:10px;padding:11px 12px;border-radius:14px;border:1px solid var(--line);background:rgba(255,255,255,.03);font-size:12px;font-weight:600;text-align:start}
.rim-chip.is-active{border-color:var(--accent);background:color-mix(in srgb,var(--accent) 10%,transparent)}
.rim-dot{width:26px;height:26px;border-radius:50%;background:radial-gradient(circle at 34% 30%,#fff,var(--rim) 46%,#0a0a0c 78%);border:3px solid #0e1014;box-shadow:0 0 0 1px rgba(255,255,255,.16);flex:none}
.toast{position:fixed;inset-inline:0;bottom:22px;margin-inline:auto;width:max-content;max-width:90vw;padding:9px 16px;border-radius:999px;border:1px solid color-mix(in srgb,var(--accent) 45%,transparent);background:rgba(12,12,15,.94);color:var(--ink);font-size:12px;font-weight:700;z-index:30;animation:popIn .35s var(--ease)}
.toast[hidden]{display:none}
@keyframes carIn{from{opacity:0;transform:translateX(-26px) scale(.96)}to{opacity:1;transform:none}}
@keyframes carRev{0%,100%{transform:translateX(0)}25%{transform:translateX(-5px) rotate(-.6deg)}60%{transform:translateX(6px) rotate(.5deg)}}
@media (min-width:900px){
  .garage{grid-template-columns:minmax(0,1.35fr) minmax(320px,.85fr);gap:16px}
  .tuner{position:sticky;top:76px;max-height:calc(100dvh - 92px);overflow:auto}
}
@media (max-width:640px){
  .topbar{padding:10px 12px}
  .garage{padding:10px;gap:12px}
  .showcase{padding:12px;border-radius:20px}
  h2{font-size:25px}
  .upgrade{flex-wrap:wrap}
  .upgrade-btn{margin-inline-start:46px}
}
`;

  const script = `
(function(){
  var root = document.documentElement;
  var state = { tab: 'performance', levels: { engine: 1, turbo: 0, tires: 0, brakes: 0, nitro: 0 }, cash: 28400 };
  var tabs = Array.prototype.slice.call(document.querySelectorAll('.tab-btn'));
  var panes = Array.prototype.slice.call(document.querySelectorAll('.tune-pane'));
  var upgrades = Array.prototype.slice.call(document.querySelectorAll('[data-upgrade]'));
  var swatches = Array.prototype.slice.call(document.querySelectorAll('.swatch'));
  var rims = Array.prototype.slice.call(document.querySelectorAll('.rim-chip'));
  var car = document.querySelector('.car');
  var toast = document.querySelector('[data-toast]');
  var toastTimer = null;
  var paintNames = ${JSON.stringify(PAINTS.map((p) => (isFa ? p[2] : p[1])))};

  function showToast(message) {
    if (!toast) return;
    toast.textContent = message;
    toast.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function() { toast.hidden = true; }, 1700);
  }

  function stats() {
    var l = state.levels;
    var speed = 312 + l.engine * 6 + l.turbo * 4;
    var accel = Math.max(2.1, 3.9 - l.turbo * 0.12 - l.tires * 0.06);
    var handling = 78 + l.tires * 4 + l.brakes * 2;
    var nitro = 60 + l.nitro * 8;
    return { speed: speed, accel: accel, handling: Math.min(100, handling), nitro: Math.min(100, nitro) };
  }

  function renderStats() {
    var s = stats();
    function set(id, value, pct) {
      var el = document.querySelector('[data-stat-value="' + id + '"]');
      if (el) el.textContent = value;
      var bar = document.querySelector('[data-stat-bar="' + id + '"]');
      if (bar) bar.style.width = pct + '%';
    }
    set('speed', String(s.speed), Math.min(100, 60 + (s.speed - 312) * 1.1));
    set('accel', s.accel.toFixed(1), Math.min(100, 86 - (s.accel - 2.1) * 14));
    set('handling', String(Math.round(s.handling)), s.handling);
    set('nitro', String(Math.round(s.nitro)), s.nitro);
    var cash = document.querySelector('[data-cash]');
    if (cash) cash.textContent = state.cash.toLocaleString('en-US');
  }

  function renderUpgrades() {
    upgrades.forEach(function(card) {
      var id = card.getAttribute('data-upgrade');
      var level = state.levels[id] || 0;
      var pips = card.querySelectorAll('[data-pips] i');
      Array.prototype.forEach.call(pips, function(pip, i) { pip.classList.toggle('on', i < level); });
      var button = card.querySelector('[data-buy]');
      if (button) button.disabled = level >= 5;
    });
  }

  function switchTab(id) {
    state.tab = id;
    tabs.forEach(function(tab) {
      var on = tab.getAttribute('data-tab') === id;
      tab.classList.toggle('is-active', on);
      tab.setAttribute('aria-selected', String(on));
    });
    panes.forEach(function(pane) {
      var on = pane.getAttribute('data-pane') === id;
      pane.classList.toggle('is-active', on);
      pane.hidden = !on;
    });
  }

  function paint(hex, index) {
    root.style.setProperty('--car-1', hex);
    root.style.setProperty('--car-2', hex);
    root.style.setProperty('--car-3', hex);
    swatches.forEach(function(swatch) {
      var on = swatch.getAttribute('data-paint') === hex;
      swatch.classList.toggle('is-active', on);
      swatch.setAttribute('aria-pressed', String(on));
    });
    var name = document.querySelector('[data-paint-name]');
    if (name) name.textContent = paintNames[index] || '';
  }

  function rim(hex) {
    root.style.setProperty('--rim', hex);
    rims.forEach(function(chip) {
      var on = chip.getAttribute('data-rim') === hex;
      chip.classList.toggle('is-active', on);
      chip.setAttribute('aria-pressed', String(on));
    });
  }

  tabs.forEach(function(tab) {
    tab.addEventListener('click', function() { switchTab(tab.getAttribute('data-tab')); });
  });
  upgrades.forEach(function(card) {
    var button = card.querySelector('[data-buy]');
    if (!button) return;
    button.addEventListener('click', function() {
      var id = card.getAttribute('data-upgrade');
      var level = state.levels[id] || 0;
      if (level >= 5) return;
      var costs = { engine: 2400, turbo: 3200, tires: 1800, brakes: 1500, nitro: 2800 };
      var cost = costs[id] || 2000;
      if (state.cash < cost) { showToast(${JSON.stringify(pick(isFa, 'Not enough credits', 'اعتبار کافی نیست'))}); return; }
      state.cash -= cost;
      state.levels[id] = level + 1;
      renderUpgrades();
      renderStats();
      showToast(${JSON.stringify(pick(isFa, 'Upgrade installed', 'ارتقا نصب شد'))});
    });
  });
  swatches.forEach(function(swatch, index) {
    swatch.addEventListener('click', function() { paint(swatch.getAttribute('data-paint'), index); });
  });
  rims.forEach(function(chip) {
    chip.addEventListener('click', function() { rim(chip.getAttribute('data-rim')); });
  });
  document.querySelectorAll('[data-test-drive]').forEach(function(button) {
    button.addEventListener('click', function() {
      if (car) {
        car.classList.remove('rev');
        void car.offsetWidth;
        car.classList.add('rev');
      }
      showToast(${JSON.stringify(pick(isFa, 'Test drive started — hold on', 'تست رانندگی شروع شد — محکم بچسب'))});
    });
  });

  root.style.setProperty('--car-1', ${JSON.stringify(initial[0])});
  root.style.setProperty('--car-2', ${JSON.stringify(initial[0])});
  root.style.setProperty('--car-3', ${JSON.stringify(initial[0])});
  root.style.setProperty('--rim', ${JSON.stringify(RIMS[0][0])});
  renderUpgrades();
  renderStats();
})();
`;

  return { palette: PALETTE, output: { body, css, script } };
}
