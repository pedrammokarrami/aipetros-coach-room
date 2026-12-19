/**
 * Tactical Board — a shooter tactics / attack-route experience.
 *
 * A top-down site plan with attacker and defender positions, route arrows,
 * objectives and a callout panel. It is a gaming tactic surface, not a page.
 */
import type { CreationPlan } from '../classify';
import type { DesignSystem, Palette, SceneOutput } from '../core';
import { esc, icon, pick } from '../core';

export interface SceneResult {
  palette: Palette;
  output: SceneOutput;
}

const PALETTE: Palette = {
  bg: '#070b12',
  surface: '#0d141f',
  surface2: '#152033',
  ink: '#eef5ff',
  muted: '#8fa1bb',
  accent: '#38bdf8',
  accent2: '#ff8a2a',
  line: 'rgba(255,255,255,.1)',
};

const POINTS = [
  { id: 'spawn', en: 'Attacker Spawn', fa: 'اسپاون مهاجم', x: 80, y: 350, side: 'attack', roleEn: 'Entry start', roleFa: 'شروع ورود' },
  { id: 'a', en: 'Objective A', fa: 'هدف A', x: 570, y: 120, site: 'A', side: 'attack', roleEn: 'Primary plant', roleFa: 'کارگذاری اصلی' },
  { id: 'b', en: 'Objective B', fa: 'هدف B', x: 600, y: 320, site: 'B', side: 'attack', roleEn: 'Secondary plant', roleFa: 'کارگذاری دوم' },
  { id: 'mid', en: 'Mid Control', fa: 'کنترل مید', x: 340, y: 220, side: 'attack', roleEn: 'Map control', roleFa: 'کنترل نقشه' },
  { id: 'flank', en: 'East Flank', fa: 'جناح شرق', x: 180, y: 100, side: 'attack', roleEn: 'Lurk route', roleFa: 'مسیر کمین' },
  { id: 'choke', en: 'Choke Point', fa: 'نقطهٔ گلوگاه', x: 450, y: 160, side: 'attack', roleEn: 'Entry choke', roleFa: 'گلوگاه ورود' },
  { id: 'd1', en: 'Hold A', fa: 'دفاع A', x: 530, y: 170, side: 'defense', roleEn: 'Anchor A', roleFa: 'لنگر A' },
  { id: 'd2', en: 'Hold B', fa: 'دفاع B', x: 550, y: 290, side: 'defense', roleEn: 'Anchor B', roleFa: 'لنگر B' },
  { id: 'd3', en: 'Mid Guard', fa: 'نگهبان مید', x: 390, y: 240, side: 'defense', roleEn: 'Retake pivot', roleFa: 'محور بازپس‌گیری' },
];

const ROUTES = [
  { id: 'a', en: 'Route A · Quick A', fa: 'مسیر A · ورود سریع A', from: 'spawn', to: 'a', path: 'M80 350 C160 270 240 250 340 220 S470 150 570 120', noteEn: 'Two entry players, one flash over the choke, plant behind the box.', noteFa: 'دو بازیکن ورودی، یک فلش از روی گلوگاه، کارگذاری پشت جعبه.' },
  { id: 'b', en: 'Route B · B Split', fa: 'مسیر B · تقسیم B', from: 'spawn', to: 'b', path: 'M80 350 C190 390 310 350 430 320 S520 300 600 320', noteEn: 'Lurk east first, pressure mid, then collapse on B together.', noteFa: 'اول در شرق کمین کن، مید را فشار بده، بعد با هم روی B بریزید.' },
  { id: 'c', en: 'Route C · Mid Pinch', fa: 'مسیر C · فشار مید', from: 'spawn', to: 'a', path: 'M80 350 C90 210 180 100 300 140 S400 150 450 160 S530 130 570 120', noteEn: 'Take mid, pinch both sides and force the defenders to rotate.', noteFa: 'مید را بگیر، دو طرف را فشار بده و مدافعان را مجبور به چرخش کن.' },
];

function mapSvg(): string {
  return `<svg class="board-art" viewBox="0 0 700 420" preserveAspectRatio="none" aria-hidden="true">
  <defs>
    <pattern id="grid" width="28" height="28" patternUnits="userSpaceOnUse"><path d="M28 0H0V28" fill="none" stroke="rgba(56,189,248,.07)" stroke-width="1"/></pattern>
    <linearGradient id="siteA" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff8a2a" stop-opacity=".28"/><stop offset="1" stop-color="#ff8a2a" stop-opacity=".08"/></linearGradient>
    <linearGradient id="siteB" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffd166" stop-opacity=".24"/><stop offset="1" stop-color="#ffd166" stop-opacity=".06"/></linearGradient>
  </defs>
  <rect width="700" height="420" fill="#08101a"/>
  <rect width="700" height="420" fill="url(#grid)"/>
  <g fill="none" stroke="#162438" stroke-linecap="round">
    <path d="M100 340C180 280 230 250 340 220S460 170 540 150" stroke-width="56"/>
    <path d="M100 350C200 380 330 350 430 320S520 300 580 320" stroke-width="50"/>
    <path d="M340 220V90" stroke-width="40"/>
  </g>
  <g fill="#0f1b2c" stroke="rgba(56,189,248,.2)" stroke-width="2">
    <rect x="520" y="60" width="140" height="120" rx="10" fill="url(#siteA)"/>
    <rect x="520" y="260" width="140" height="120" rx="10" fill="url(#siteB)"/>
    <rect x="120" y="50" width="120" height="110" rx="10"/>
    <rect x="420" y="120" width="80" height="90" rx="10"/>
    <rect x="300" y="160" width="90" height="120" rx="10"/>
    <rect x="60" y="290" width="90" height="90" rx="10"/>
  </g>
  <g font-family="IBM Plex Mono, monospace" font-size="16" font-weight="700" fill="rgba(255,255,255,.55)" text-anchor="middle">
    <text x="590" y="225" fill="#ffb36b">A</text><text x="590" y="405" fill="#ffd166">B</text>
  </g>
  <g data-routes>
    ${ROUTES.map((route, index) => `<path data-route="${route.id}" class="route-path${index === 0 ? ' is-active' : ''}" d="${route.path}" fill="none" stroke="#38bdf8" stroke-width="3.5" stroke-linecap="round" stroke-dasharray="10 8"/>`).join('')}
  </g>
  <g data-defense>
    <path d="M530 170C500 200 470 220 390 240S430 400 550 290" fill="none" stroke="#ff8a2a" stroke-width="3" stroke-dasharray="4 7" stroke-linecap="round"/>
  </g>
</svg>`;
}

export function renderTacticalBoard(plan: CreationPlan, _design: DesignSystem): SceneResult {
  const { isFa, request, topic } = plan;
  const t = (en: string, fa: string) => (isFa ? fa : en);
  const initialPoint = POINTS[0];
  const initialRoute = ROUTES[0];

  const pointButtons = POINTS.map(
    (point, i) =>
      `<button type="button" class="point point--${point.side}${i === 0 ? ' is-active' : ''}" style="left:${(point.x / 700) * 100}%;top:${(point.y / 420) * 100}%" data-point="${point.id}" aria-pressed="${i === 0}" aria-label="${esc(t(point.en, point.fa))}"><span class="point-dot">${point.site ? esc(point.site) : ''}</span><span class="point-label">${esc(t(point.en, point.fa))}</span></button>`,
  ).join('');

  const routeCards = ROUTES.map(
    (route, i) =>
      `<button type="button" class="route-card${i === 0 ? ' is-active' : ''}" data-route="${route.id}" aria-pressed="${i === 0}"><span class="route-icon">${icon('arrow')}</span><span><strong>${esc(t(route.en, route.fa))}</strong><small>${esc(t(route.noteEn, route.noteFa))}</small></span></button>`,
  ).join('');

  const body = `<div class="app">
  <h1 class="sr-only">${esc(request)}</h1>
  <header class="topbar">
    <div class="brand"><span class="mark">${icon('target')}</span><div><strong>TACTICAL ANALYSIS</strong><small>${esc(isFa ? 'تحلیل تاکتیکی — مسیر و موقعیت' : 'Tactical analysis — routes and positions')}</small></div></div>
    <div class="mode-tabs" role="group" aria-label="${esc(t('Side', 'سمت'))}">
      <button type="button" class="mode is-active" data-mode="attack" aria-pressed="true">${icon('arrow')}<span>${esc(t('Attack', 'حمله'))}</span></button>
      <button type="button" class="mode" data-mode="defense" aria-pressed="false">${icon('shield')}<span>${esc(t('Defense', 'دفاع'))}</span></button>
    </div>
    <span class="sector-chip">${icon('map')}<span>${esc(isFa ? 'بخش ۷' : 'SECTOR 7')}</span></span>
  </header>

  <div class="board">
    <main class="map-stage">
      <div class="map-head"><span class="eyebrow">${esc(t('Tactical map', 'نقشهٔ تاکتیکی'))}</span><span class="map-topic">${esc(topic)}</span></div>
      <div class="map-wrap" data-testid="tactical-board">
        ${mapSvg()}
        ${pointButtons}
      </div>
      <div class="map-legend"><span><i class="lg lg--attack"></i>${esc(t('Attacker position', 'موقعیت مهاجم'))}</span><span><i class="lg lg--defense"></i>${esc(t('Defender position', 'موقعیت مدافع'))}</span><span><i class="lg lg--route"></i>${esc(t('Attack route', 'مسیر حمله'))}</span></div>
    </main>

    <aside class="side">
      <section class="panel">
        <div class="panel-head"><span class="eyebrow">${esc(t('Routes', 'مسیرها'))}</span><h2>${esc(t('Attack routes', 'مسیرهای حمله'))}</h2></div>
        <div class="route-list">${routeCards}</div>
        <div class="route-detail"><strong data-route-title>${esc(t(initialRoute.en, initialRoute.fa))}</strong><p data-route-note>${esc(t(initialRoute.noteEn, initialRoute.noteFa))}</p></div>
      </section>
      <section class="panel">
        <div class="panel-head"><span class="eyebrow">${esc(t('Selected', 'انتخاب‌شده'))}</span><h2 data-point-name>${esc(t(initialPoint.en, initialPoint.fa))}</h2></div>
        <div class="point-card"><span class="point-badge">${icon(initialPoint.side === 'defense' ? 'shield' : 'target')}</span><div><span class="role-line" data-point-role>${esc(t(initialPoint.roleEn, initialPoint.roleFa))}</span><span class="point-side">${esc(initialPoint.side === 'defense' ? t('Defensive hold', 'موقعیت دفاعی') : t('Attacking position', 'موقعیت هجومی'))}</span></div></div>
        <div class="metric-row"><span>${esc(t('Distance to objective', 'فاصله تا هدف'))}</span><strong data-point-distance>${esc(t('38 m', '۳۸ متر'))}</strong></div>
        <div class="metric-row"><span>${esc(t('Cover available', 'سنگر موجود'))}</span><strong>${esc(t('3 spots', '۳ نقطه'))}</strong></div>
        <div class="metric-row"><span>${esc(t('Recommended utility', 'ابزار پیشنهادی'))}</span><strong>${esc(t('Smoke + Flash', 'دود + فلش'))}</strong></div>
      </section>
    </aside>
  </div>
</div>`;

  const css = `
.app{display:flex;flex-direction:column;min-height:100dvh;background:radial-gradient(100% 70% at 50% 0%,#0d1d30 0%,var(--bg) 58%)}
.topbar{display:flex;align-items:center;flex-wrap:wrap;gap:12px;padding:12px 16px;border-bottom:1px solid var(--line);background:rgba(7,11,18,.8);backdrop-filter:blur(14px);position:sticky;top:0;z-index:20}
.brand{display:flex;align-items:center;gap:10px;min-width:0}
.brand strong{display:block;font-family:var(--display);font-size:17px;letter-spacing:.14em}
.brand small{display:block;color:var(--muted);font-size:9.5px;letter-spacing:.13em;text-transform:uppercase}
.mode-tabs{display:flex;gap:5px;margin-inline:auto;padding:4px;border-radius:999px;border:1px solid var(--line);background:rgba(255,255,255,.03)}
.mode{display:inline-flex;align-items:center;gap:6px;padding:7px 12px;border-radius:999px;border:1px solid transparent;background:transparent;color:var(--muted);font-size:11px;font-weight:700}
.mode .ic{width:14px;height:14px}
.mode.is-active{background:color-mix(in srgb,var(--accent) 16%,transparent);color:var(--accent);border-color:color-mix(in srgb,var(--accent) 42%,transparent)}
.sector-chip{display:inline-flex;align-items:center;gap:6px;margin-inline-start:auto;color:var(--muted);font-family:var(--mono);font-size:11px;font-weight:700}
.board{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;padding:14px;max-width:1380px;margin:0 auto;flex:1;width:100%;align-items:start}
.map-stage{display:flex;flex-direction:column;gap:10px;min-width:0}
.map-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.eyebrow{display:block;font-size:9px;font-weight:700;letter-spacing:.22em;text-transform:uppercase;color:var(--accent);margin-bottom:3px}
.map-topic{color:var(--muted);font-size:11px;max-width:60%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.map-wrap{position:relative;width:100%;aspect-ratio:700/420;border-radius:20px;overflow:hidden;border:1px solid color-mix(in srgb,var(--accent) 28%,transparent);box-shadow:0 28px 70px rgba(0,0,0,.5);background:#08101a}
.board-art{position:absolute;inset:0;width:100%;height:100%;display:block}
.route-path{opacity:.28;transition:opacity .25s,stroke .25s}
.route-path.is-active{opacity:1;stroke:#38bdf8;filter:drop-shadow(0 0 8px rgba(56,189,248,.6))}
.map-wrap[data-mode="defense"] [data-routes]{opacity:.18}
.map-wrap[data-mode="attack"] [data-defense]{opacity:.22}
.point{position:absolute;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;gap:2px;border:0;background:transparent;padding:0;z-index:3}
.point:hover{transform:translate(-50%,-50%) scale(1.08);z-index:5}
.point-dot{display:flex;align-items:center;justify-content:center;width:15px;height:15px;border-radius:50%;border:1.5px solid var(--accent);background:rgba(6,14,22,.86);color:var(--accent);font-family:var(--mono);font-size:8px;font-weight:800}
.point--defense .point-dot{border-color:var(--accent2);color:var(--accent2)}
.point-dot:empty{width:11px;height:11px}
.point-label{padding:1px 5px;border-radius:5px;background:rgba(4,9,15,.84);border:1px solid rgba(255,255,255,.1);color:#e2f2ff;font-family:var(--mono);font-size:8px;font-weight:600;white-space:nowrap}
.point.is-active .point-dot{background:var(--accent);color:#041018;box-shadow:0 0 0 4px color-mix(in srgb,var(--accent) 26%,transparent),0 0 20px color-mix(in srgb,var(--accent) 55%,transparent)}
.point--defense.is-active .point-dot{background:var(--accent2);color:#1a0a00}
.point[data-side="defense"]{display:none}
.map-wrap[data-mode="defense"] .point[data-side="defense"]{display:flex}
.map-wrap[data-mode="defense"] .point[data-side="attack"]{display:none}
.map-legend{display:flex;flex-wrap:wrap;gap:14px;color:var(--muted);font-size:10.5px}
.map-legend span{display:inline-flex;align-items:center;gap:5px}
.lg{width:8px;height:8px;border-radius:50%;display:inline-block}
.lg--attack{background:var(--accent)}
.lg--defense{background:var(--accent2)}
.lg--route{background:var(--accent);border-radius:2px}
.side{display:flex;flex-direction:column;gap:12px;min-width:0}
.panel{padding:14px;border-radius:20px;border:1px solid var(--line);background:linear-gradient(160deg,rgba(13,20,31,.92),rgba(5,9,15,.96));box-shadow:0 18px 44px rgba(0,0,0,.3)}
.panel-head{margin-bottom:10px}
h2{font-family:var(--display);font-size:21px;line-height:1.1}
.route-list{display:grid;gap:7px}
.route-card{display:flex;align-items:flex-start;gap:9px;padding:10px;border-radius:13px;border:1px solid var(--line);background:rgba(255,255,255,.03);text-align:start;color:var(--ink)}
.route-card.is-active{border-color:var(--accent);background:color-mix(in srgb,var(--accent) 10%,transparent)}
.route-icon{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:9px;border:1px solid color-mix(in srgb,var(--accent) 35%,transparent);background:color-mix(in srgb,var(--accent) 12%,transparent);color:var(--accent);flex:none}
.route-icon .ic{width:15px;height:15px}
.route-card strong{display:block;font-size:12px}
.route-card small{display:block;color:var(--muted);font-size:10.5px;line-height:1.45;margin-top:2px}
.route-detail{margin-top:10px;padding:10px 12px;border-radius:12px;border:1px solid color-mix(in srgb,var(--accent) 30%,transparent);background:rgba(56,189,248,.06)}
.route-detail strong{display:block;font-size:11.5px;color:var(--accent)}
.route-detail p{margin-top:3px;color:var(--muted);font-size:11px;line-height:1.5}
.point-card{display:flex;align-items:center;gap:10px;padding:10px;border-radius:14px;border:1px solid var(--line);background:rgba(255,255,255,.03);margin-bottom:8px}
.point-badge{display:inline-flex;align-items:center;justify-content:center;width:42px;height:42px;border-radius:13px;background:linear-gradient(140deg,var(--accent),#0a4e63);color:#04121a;flex:none}
.point-card>div{display:flex;flex-direction:column;gap:2px}
.role-line{font-size:11.5px;font-weight:700}
.point-side{color:var(--muted);font-size:10px;letter-spacing:.08em;text-transform:uppercase}
.metric-row{display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-top:1px solid var(--line);font-size:11px;color:var(--muted)}
.metric-row strong{font-family:var(--mono);font-size:10.5px;color:var(--ink)}
@media (min-width:1000px){
  .board{grid-template-columns:minmax(0,1.4fr) minmax(320px,.8fr);gap:16px;padding:16px}
  .side{position:sticky;top:76px;max-height:calc(100dvh - 92px);overflow:auto}
}
@media (max-width:640px){
  .topbar{padding:10px 12px}
  .mode-tabs{order:3;width:100%;justify-content:center;margin-inline:0}
  .sector-chip{margin-inline-start:0}
  .board{padding:10px;gap:12px}
  .point-label{font-size:7px;padding:1px 4px}
  .panel{padding:12px}
}
`;

  const script = `
(function(){
  var POINTS = ${JSON.stringify(POINTS.map((p) => ({ id: p.id, name: isFa ? p.fa : p.en, role: isFa ? p.roleFa : p.roleEn, side: p.side, x: p.x, y: p.y })))};
  var ROUTES = ${JSON.stringify(ROUTES.map((r) => ({ id: r.id, title: isFa ? r.fa : r.en, note: isFa ? r.noteFa : r.noteEn, to: r.to })))};
  var COPY = ${JSON.stringify({
    attack: pick(isFa, 'Attacking position', 'موقعیت هجومی'),
    defense: pick(isFa, 'Defensive hold', 'موقعیت دفاعی'),
    unit: pick(isFa, 'm', 'متر'),
  })};
  var state = { point: POINTS[0].id, route: ROUTES[0].id, mode: 'attack' };
  var buttons = Array.prototype.slice.call(document.querySelectorAll('.point'));
  var routeCards = Array.prototype.slice.call(document.querySelectorAll('.route-card'));
  var paths = Array.prototype.slice.call(document.querySelectorAll('.route-path'));
  var modes = Array.prototype.slice.call(document.querySelectorAll('.mode'));
  var map = document.querySelector('.map-wrap');

  function point(id) { for (var i = 0; i < POINTS.length; i++) if (POINTS[i].id === id) return POINTS[i]; return POINTS[0]; }
  function route(id) { for (var i = 0; i < ROUTES.length; i++) if (ROUTES[i].id === id) return ROUTES[i]; return ROUTES[0]; }
  function setText(sel, text) { var node = document.querySelector(sel); if (node) node.textContent = text; }

  function selectPoint(id) {
    state.point = id;
    var p = point(id);
    buttons.forEach(function(button) {
      var on = button.getAttribute('data-point') === id;
      button.classList.toggle('is-active', on);
      button.setAttribute('aria-pressed', String(on));
    });
    setText('[data-point-name]', p.name);
    setText('[data-point-role]', p.role);
    var side = document.querySelector('.point-side');
    if (side) side.textContent = p.side === 'defense' ? COPY.defense : COPY.attack;
    setText('[data-point-distance]', String(Math.round((Math.abs(p.x - 570) + Math.abs(p.y - 120)) / 18)) + ' ' + COPY.unit);
  }
  function selectRoute(id) {
    state.route = id;
    var r = route(id);
    routeCards.forEach(function(card) {
      var on = card.getAttribute('data-route') === id;
      card.classList.toggle('is-active', on);
      card.setAttribute('aria-pressed', String(on));
    });
    paths.forEach(function(path) { path.classList.toggle('is-active', path.getAttribute('data-route') === id); });
    setText('[data-route-title]', r.title);
    setText('[data-route-note]', r.note);
    selectPoint(r.to);
  }
  function setMode(mode) {
    state.mode = mode;
    if (map) map.setAttribute('data-mode', mode);
    modes.forEach(function(button) {
      var on = button.getAttribute('data-mode') === mode;
      button.classList.toggle('is-active', on);
      button.setAttribute('aria-pressed', String(on));
    });
    var first = null;
    for (var i = 0; i < POINTS.length; i++) if (POINTS[i].side === mode) { first = POINTS[i]; break; }
    selectPoint(first ? first.id : POINTS[0].id);
  }

  buttons.forEach(function(button) {
    button.setAttribute('data-side', point(button.getAttribute('data-point')).side);
    button.addEventListener('click', function() { selectPoint(button.getAttribute('data-point')); });
  });
  routeCards.forEach(function(card) {
    card.addEventListener('click', function() { selectRoute(card.getAttribute('data-route')); });
  });
  modes.forEach(function(button) {
    button.addEventListener('click', function() { setMode(button.getAttribute('data-mode')); });
  });
  setMode('attack');
  selectRoute('a');
})();
`;

  return { palette: PALETTE, output: { body, css, script } };
}
