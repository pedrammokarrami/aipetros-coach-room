/**
 * Gaming Comparison — a visual side-by-side game comparison.
 *
 * Two game cards with cover art, switchable metric categories, strengths and
 * weaknesses and a live verdict. It is a gaming comparison surface, not a page.
 */
import type { CreationPlan } from '../classify';
import type { DesignSystem, Palette, SceneOutput } from '../core';
import { esc, icon, pick } from '../core';

export interface SceneResult {
  palette: Palette;
  output: SceneOutput;
}

const PALETTE: Palette = {
  bg: '#0a0812',
  surface: '#141020',
  surface2: '#1f1930',
  ink: '#f5f1ff',
  muted: '#a89dc4',
  accent: '#a78bfa',
  accent2: '#38bdf8',
  line: 'rgba(255,255,255,.1)',
};

const CATEGORIES: Array<{
  id: string;
  en: string;
  fa: string;
  rows: Array<[string, string, number, number]>;
}> = [
  {
    id: 'gameplay',
    en: 'Gameplay',
    fa: 'گیم‌پلی',
    rows: [
      ['Core loop', 'چرخهٔ اصلی', 82, 76],
      ['Controls', 'کنترل‌ها', 78, 88],
      ['Variety', 'تنوع', 85, 72],
      ['Pacing', 'ریتم', 74, 81],
    ],
  },
  {
    id: 'visuals',
    en: 'Visuals',
    fa: 'گرافیک',
    rows: [
      ['Art direction', 'جهت هنری', 86, 92],
      ['Performance', 'عملکرد', 80, 74],
      ['Interface', 'رابط', 89, 77],
      ['Effects', 'جلوه‌ها', 84, 90],
    ],
  },
  {
    id: 'story',
    en: 'Story',
    fa: 'داستان',
    rows: [
      ['Narrative', 'روایت', 90, 68],
      ['Characters', 'شخصیت‌ها', 84, 79],
      ['World', 'دنیا', 88, 83],
      ['Ending', 'پایان', 79, 72],
    ],
  },
  {
    id: 'performance',
    en: 'Performance',
    fa: 'پرفورمنس',
    rows: [
      ['Stability', 'پایداری', 77, 90],
      ['Load times', 'زمان بارگذاری', 73, 86],
      ['Online', 'آنلاین', 81, 88],
      ['Updates', 'به‌روزرسانی‌ها', 84, 79],
    ],
  },
];

const GAME_A = {
  id: 'a',
  en: 'Aether Front',
  fa: 'جبههٔ اثیر',
  genreEn: 'Tactical shooter',
  genreFa: 'شوتر تاکتیکی',
  noteEn: 'A slower tactical round with a strong hand-built world and a risky online layer.',
  noteFa: 'راند تاکتیکی آرام‌تر با دنیای دست‌ساز قوی و لایهٔ آنلاین پرریسک.',
  pros: [['Strongest world building', 'قوی‌ترین جهان‌سازی'], ['Deep tactical rounds', 'راندهای تاکتیکی عمیق'], ['Clear art direction', 'جهت هنری روشن']],
  cons: [['Slower online start', 'شروع آنلاین کندتر'], ['Harder controls to learn', 'کنترل‌ها سخت‌تر یاد گرفته می‌شوند']],
  colors: ['#7c3aed', '#22d3ee'],
};

const GAME_B = {
  id: 'b',
  en: 'Nightfall Legends',
  fa: 'افسانه‌های شب‌گرد',
  genreEn: 'Action adventure',
  genreFa: 'اکشن ماجراجویی',
  noteEn: 'A faster, smoother online game with snappy controls and a lighter story.',
  noteFa: 'بازی آنلاین سریع‌تر و روان‌تر با کنترل‌های چابک و داستان سبک‌تر.',
  pros: [['Snappy controls', 'کنترل‌های چابک'], ['Stable performance', 'عملکرد پایدار'], ['Fast online matches', 'مسابقه‌های آنلاین سریع']],
  cons: [['Lighter story', 'داستان سبک‌تر'], ['Less world detail', 'جزئیات دنیا کمتر']],
  colors: ['#f59e0b', '#ef4444'],
};

function cover(game: typeof GAME_A, seed: number): string {
  const s = (seed + game.id.charCodeAt(0) * 37) % 997;
  return `<svg class="compare-cover" viewBox="0 0 360 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <defs>
    <linearGradient id="cg-${game.id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${game.colors[0]}"/><stop offset="1" stop-color="${game.colors[1]}"/></linearGradient>
    <radialGradient id="cr-${game.id}"><stop offset="0" stop-color="#fff" stop-opacity=".5"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="360" height="200" fill="#0b0814"/>
  <rect width="360" height="200" fill="url(#cg-${game.id})" opacity=".8"/>
  <circle cx="${70 + (s % 200)}" cy="${40 + (s % 100)}" r="${80 + (s % 40)}" fill="url(#cr-${game.id})"/>
  <g fill="none" stroke="rgba(255,255,255,.36)" stroke-width="2" stroke-linecap="round">
    <path d="M${40 + (s % 60)} 160l${60 + (s % 30)}-${40 + (s % 20)} ${70 + (s % 30)} ${20 - (s % 12)} ${60 + (s % 30)}-${40 + (s % 20)}"/>
    <circle cx="${280 - (s % 50)}" cy="${60 + (s % 30)}" r="${20 + (s % 16)}"/>
  </g>
  <rect x="10" y="10" width="340" height="180" rx="12" fill="none" stroke="rgba(255,255,255,.18)"/>
</svg>`;
}

export function renderGameComparison(plan: CreationPlan, _design: DesignSystem): SceneResult {
  const { isFa, request, topic, seed } = plan;
  const t = (en: string, fa: string) => (isFa ? fa : en);
  const initial = CATEGORIES[0];

  const tabs = CATEGORIES.map(
    (category, i) =>
      `<button type="button" class="metric-tab${i === 0 ? ' is-active' : ''}" data-category="${category.id}" aria-pressed="${i === 0}">${esc(t(category.en, category.fa))}</button>`,
  ).join('');

  const rowsHtml = initial.rows
    .map(
      ([en, fa, a, b]) =>
        `<div class="metric-row"><span>${esc(t(en, fa))}</span><div class="metric-bars"><div class="meter"><span style="width:${a}%"></span></div><div class="meter meter--b"><span style="width:${b}%"></span></div></div><strong>${a}</strong><em>${b}</em></div>`,
    )
    .join('');

  const card = (game: typeof GAME_A) => `<article class="game-card" data-game="${game.id}">
      <div class="cover-wrap">${cover(game, seed)}<span class="genre-pill">${esc(t(game.genreEn, game.genreFa))}</span></div>
      <div class="card-body"><h2>${esc(t(game.en, game.fa))}</h2><p>${esc(t(game.noteEn, game.noteFa))}</p>
        <div class="mini-cols"><div><span class="col-label">${esc(t('Strengths', 'نقاط قوت'))}</span><ul class="pros">${game.pros.map(([en, fa]) => `<li>${icon('check')}<span>${esc(t(en, fa))}</span></li>`).join('')}</ul></div><div><span class="col-label">${esc(t('Weaknesses', 'نقاط ضعف'))}</span><ul class="cons">${game.cons.map(([en, fa]) => `<li>${icon('close')}<span>${esc(t(en, fa))}</span></li>`).join('')}</ul></div></div>
        <button type="button" class="btn btn--sm pick-btn" data-pick="${game.id}">${icon('star')}<span>${esc(t(`Choose ${isFa ? game.fa : game.en}`, `انتخاب ${game.fa}`))}</span></button>
      </div>
    </article>`;

  const body = `<div class="app">
  <h1 class="sr-only">${esc(request)}</h1>
  <header class="topbar">
    <div class="brand"><span class="mark">${icon('layers')}</span><div><strong>GAMING COMPARISON</strong><small>${esc(isFa ? 'مقایسهٔ تخصصی بازی‌ها' : 'Specialised game comparison')}</small></div></div>
    <span class="topic-chip">${esc(topic || t('Game comparison', 'مقایسهٔ بازی‌ها'))}</span>
  </header>

  <main class="compare" data-testid="game-comparison">
    <section class="compare-grid">${card(GAME_A)}${card(GAME_B)}</section>
    <section class="verdict" data-verdict><span class="eyebrow">${esc(t('Verdict', 'داوری'))}</span><p data-verdict-text>${esc(t('Pick the game that fits your style to set the verdict.', 'بازی‌ای را انتخاب کن که با سبک تو جور است تا داوری مشخص شود.'))}</p></section>
    <section class="metrics-panel">
      <div class="panel-head"><span class="eyebrow">${esc(t('Side by side', 'کنار هم'))}</span><h2>${esc(t('Metric comparison', 'مقایسهٔ معیارها'))}</h2></div>
      <div class="metric-tabs" role="group" aria-label="${esc(t('Metric category', 'دستهٔ معیار'))}">${tabs}</div>
      <div class="metric-head"><span></span><span class="head-a">${esc(t(GAME_A.en, GAME_A.fa))}</span><span class="head-b">${esc(t(GAME_B.en, GAME_B.fa))}</span></div>
      <div class="metric-rows" data-metric-rows>${rowsHtml}</div>
    </section>
  </main>
</div>`;

  const css = `
.app{display:flex;flex-direction:column;min-height:100dvh;background:radial-gradient(100% 70% at 50% 0%,#23153a 0%,var(--bg) 58%)}
.topbar{display:flex;align-items:center;flex-wrap:wrap;gap:12px;padding:12px 16px;border-bottom:1px solid var(--line);background:rgba(10,8,18,.8);backdrop-filter:blur(14px);position:sticky;top:0;z-index:20}
.brand{display:flex;align-items:center;gap:10px;min-width:0}
.brand strong{display:block;font-family:var(--display);font-size:17px;letter-spacing:.14em}
.brand small{display:block;color:var(--muted);font-size:9.5px;letter-spacing:.13em;text-transform:uppercase}
.topic-chip{margin-inline-start:auto;padding:6px 11px;border-radius:999px;border:1px solid var(--line);background:rgba(255,255,255,.03);color:var(--muted);font-size:11px;max-width:40%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.compare{display:flex;flex-direction:column;gap:14px;padding:14px;max-width:1240px;margin:0 auto;flex:1;width:100%}
.compare-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:12px}
.game-card{border:1px solid var(--line);border-radius:20px;overflow:hidden;background:linear-gradient(160deg,var(--surface),rgba(10,8,18,.95));transition:border-color .25s,transform .25s}
.game-card.is-winner{border-color:var(--accent2);box-shadow:0 0 0 2px color-mix(in srgb,var(--accent2) 25%,transparent)}
.cover-wrap{position:relative;background:#0b0814}
.compare-cover{display:block;width:100%;height:auto;aspect-ratio:360/200}
.genre-pill{position:absolute;inset-inline-start:10px;top:10px;padding:4px 8px;border-radius:8px;background:rgba(8,6,14,.76);border:1px solid rgba(255,255,255,.14);font-family:var(--mono);font-size:9px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--ink)}
.card-body{padding:14px;display:flex;flex-direction:column;gap:9px}
.card-body h2{font-family:var(--display);font-size:23px;line-height:1.05}
.card-body p{color:var(--muted);font-size:11.5px;line-height:1.55}
.mini-cols{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.col-label{display:block;font-size:9px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:var(--accent);margin-bottom:5px}
.pros,.cons{list-style:none;margin:0;padding:0;display:grid;gap:5px}
.pros li,.cons li{display:flex;align-items:flex-start;gap:5px;font-size:10.5px;line-height:1.35;color:var(--ink)}
.pros li .ic{width:12px;height:12px;color:var(--accent2);margin-top:1px;flex:none}
.cons li .ic{width:12px;height:12px;color:#ff6b6b;margin-top:1px;flex:none}
.pick-btn{margin-top:2px}
.game-card.is-winner .pick-btn{background:linear-gradient(135deg,var(--accent2),var(--accent));color:#0a0812;border-color:transparent}
.verdict{padding:12px 14px;border-radius:16px;border:1px solid color-mix(in srgb,var(--accent2) 35%,transparent);background:linear-gradient(140deg,color-mix(in srgb,var(--accent2) 12%,var(--surface)),rgba(10,8,18,.94))}
.verdict p{color:var(--ink);font-size:12px;font-weight:600;line-height:1.5}
.metrics-panel{padding:14px;border-radius:20px;border:1px solid var(--line);background:linear-gradient(160deg,var(--surface),rgba(10,8,18,.95))}
.panel-head{margin-bottom:10px}
.eyebrow{display:block;font-size:9px;font-weight:700;letter-spacing:.22em;text-transform:uppercase;color:var(--accent);margin-bottom:3px}
h2{font-family:var(--display);font-size:20px;line-height:1.1}
.metric-tabs{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px}
.metric-tab{padding:7px 12px;border-radius:999px;border:1px solid var(--line);background:rgba(255,255,255,.03);color:var(--muted);font-size:11px;font-weight:700}
.metric-tab.is-active{border-color:var(--accent);background:color-mix(in srgb,var(--accent) 14%,transparent);color:var(--accent)}
.metric-head{display:grid;grid-template-columns:110px minmax(0,1fr) 34px 34px;gap:8px;align-items:center;font-family:var(--mono);font-size:9px;letter-spacing:.06em;color:var(--muted);padding-bottom:6px;border-bottom:1px solid var(--line)}
.head-a{text-align:center;color:var(--accent)}
.head-b{text-align:center;color:var(--accent2)}
.metric-row{display:grid;grid-template-columns:110px minmax(0,1fr) 34px 34px;gap:8px;align-items:center;padding:8px 0;border-top:1px solid var(--line);font-size:11px;color:var(--muted)}
.metric-barss{display:grid;gap:4px}
.metric-row .meter{height:5px;margin:2px 0}
.meter--b > span{background:linear-gradient(90deg,var(--accent2),#fff2c2) !important}
.metric-row strong,.metric-row em{text-align:center;font-family:var(--mono);font-size:10px;font-style:normal;color:var(--accent)}
.metric-row em{color:var(--accent2)}
@media (min-width:860px){
  .compare{padding:16px;gap:16px}
  .compare-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
  .card-body{padding:16px}
  .card-body h2{font-size:26px}
}
@media (max-width:640px){
  .topbar{padding:10px 12px}
  .topic-chip{display:none}
  .compare{padding:10px;gap:12px}
  .metrics-panel{padding:12px}
  .metric-head,.metric-row{grid-template-columns:84px minmax(0,1fr) 28px 28px}
  .mini-cols{gap:8px}
}
`;

  const script = `
(function(){
  var CATEGORIES = ${JSON.stringify(
    CATEGORIES.map((category) => ({
      id: category.id,
      rows: category.rows.map(([en, fa, a, b]) => ({ label: isFa ? fa : en, a: a, b: b })),
    })),
  )};
  var GAMES = ${JSON.stringify({
    a: { name: isFa ? GAME_A.fa : GAME_A.en },
    b: { name: isFa ? GAME_B.fa : GAME_B.en },
  })};
  var COPY = ${JSON.stringify({
    verdict: (name: string) => name + pick(isFa, ' leads this comparison', ' در این مقایسه جلوتر است'),
  })};
  var tabs = Array.prototype.slice.call(document.querySelectorAll('.metric-tab'));
  var rows = document.querySelector('[data-metric-rows]');
  var cards = Array.prototype.slice.call(document.querySelectorAll('.game-card'));
  var verdict = document.querySelector('[data-verdict-text]');

  function showCategory(id) {
    var category = CATEGORIES[0];
    CATEGORIES.forEach(function(entry) { if (entry.id === id) category = entry; });
    if (rows) {
      rows.innerHTML = '';
      category.rows.forEach(function(row) {
        var node = document.createElement('div');
        node.className = 'metric-row';
        node.innerHTML = '<span>' + row.label + '</span><div class="metric-bars"><div class="meter"><span style="width:' + row.a + '%"></span></div><div class="meter meter--b"><span style="width:' + row.b + '%"></span></div></div><strong>' + row.a + '</strong><em>' + row.b + '</em></div>';
        rows.appendChild(node);
      });
    }
    tabs.forEach(function(tab) {
      var on = tab.getAttribute('data-category') === id;
      tab.classList.toggle('is-active', on);
      tab.setAttribute('aria-pressed', String(on));
    });
  }

  tabs.forEach(function(tab) {
    tab.addEventListener('click', function() { showCategory(tab.getAttribute('data-category')); });
  });
  cards.forEach(function(card) {
    var button = card.querySelector('[data-pick]');
    if (!button) return;
    button.addEventListener('click', function() {
      var id = card.getAttribute('data-game');
      cards.forEach(function(node) { node.classList.toggle('is-winner', node === card); });
      if (verdict) verdict.textContent = (id === 'a' ? GAMES.a.name : GAMES.b.name) + ${JSON.stringify(pick(isFa, ' leads this comparison', ' در این مقایسه جلوتر است'))};
    });
  });
  showCategory('gameplay');
})();
`;

  return { palette: PALETTE, output: { body, css, script } };
}
