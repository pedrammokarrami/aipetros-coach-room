/**
 * Interactive Gaming Tutorial — a step-by-step gaming lesson.
 *
 * A visual tutorial with illustrated steps, a drill cue and progress that the
 * player marks. It is a gaming tutorial surface, not a page.
 */
import type { CreationPlan } from '../classify';
import type { DesignSystem, Palette, SceneOutput } from '../core';
import { esc, icon, pick } from '../core';

export interface SceneResult {
  palette: Palette;
  output: SceneOutput;
}

const PALETTE: Palette = {
  bg: '#0a0710',
  surface: '#151020',
  surface2: '#211830',
  ink: '#f6f1ff',
  muted: '#b0a2c8',
  accent: '#f472b6',
  accent2: '#38bdf8',
  line: 'rgba(255,255,255,.1)',
};

const STEPS = [
  {
    id: 'basics',
    en: 'Read the basics',
    fa: 'اصول را بخوان',
    detailEn: 'Learn the goal of the round, the safe spots on the map and what the first move is meant to open.',
    detailFa: 'هدف راند، نقاط امن نقشه و اینکه حرکت اول چه چیزی را باز می‌کند یاد بگیر.',
    tipEn: 'Watch one full round before you touch the controls.',
    tipFa: 'قبل از دست‌زدن به کنترل‌ها، یک راند کامل را تماشا کن.',
    glyph: 'eye',
    art: 'map',
  },
  {
    id: 'controls',
    en: 'Set your controls',
    fa: 'کنترل‌ها را تنظیم کن',
    detailEn: 'Open the settings, set sensitivity once and learn the three inputs you use in every fight.',
    detailFa: 'تنظیمات را باز کن، حساسیت را یک‌بار تنظیم کن و سه ورودی اصلی هر نبرد را یاد بگیر.',
    tipEn: 'Leave sensitivity alone for one full week after setting it.',
    tipFa: 'بعد از تنظیم حساسیت، یک هفتهٔ کامل دستش نزن.',
    glyph: 'gear',
    art: 'controls',
  },
  {
    id: 'drill',
    en: 'Practise the core move',
    fa: 'حرکت اصلی را تمرین کن',
    detailEn: 'Repeat one drill slowly: stop, aim, then fire. Add speed only when the line stays clean.',
    detailFa: 'یک تمرین را آرام تکرار کن: بایست، نشانه بگیر، بعد شلیک کن. فقط وقتی خط تمیز ماند سرعت را اضافه کن.',
    tipEn: 'Fifteen focused minutes beat an hour of tired practice.',
    tipFa: 'پانزده دقیقهٔ متمرکز از یک ساعت تمرین خسته بهتر است.',
    glyph: 'target',
    art: 'drill',
  },
  {
    id: 'match',
    en: 'Test it in a match',
    fa: 'در یک مسابقه تست کن',
    detailEn: 'Play one real match with one clear goal. Note the move that worked and the one that still breaks.',
    detailFa: 'یک مسابقهٔ واقعی با یک هدف روشن بازی کن. حرکت موفق و حرکتی که هنوز خراب می‌شود را یادداشت کن.',
    tipEn: 'Review one lost round and write the single fix.',
    tipFa: 'یک راند باخته را مرور کن و تنها راه‌حل را بنویس.',
    glyph: 'flag',
    art: 'match',
  },
];

function stepArt(kind: string, index: number): string {
  if (kind === 'controls') {
    return `<g fill="none" stroke="rgba(255,255,255,.4)" stroke-width="2"><rect x="70" y="70" width="180" height="110" rx="16"/><path d="M70 130h180" opacity=".35"/><rect x="110" y="100" width="70" height="18" rx="6"/><rect x="196" y="100" width="30" height="18" rx="6"/></g><g fill="#38bdf8"><rect x="164" y="122" width="72" height="16" rx="6"/><rect x="188" y="146" width="48" height="16" rx="6"/></g><g fill="#f472b6"><rect x="96" y="122" width="48" height="16" rx="6"/></g><g fill="none" stroke="rgba(255,255,255,.24)" stroke-width="2"><circle cx="470" cy="120" r="70"/><circle cx="470" cy="120" r="28"/><path d="M470 20v60m0 82v58M370 120h60m82 0h58" stroke="#38bdf8"/></g><circle cx="470" cy="120" r="6" fill="#f472b6"/>`;
  }
  if (kind === 'drill') {
    const dots = Array.from({ length: 7 }, (_, i) => `<circle cx="${130 + i * 44}" cy="${140 - (i % 2) * 24}" r="9" fill="none" stroke="#38bdf8" stroke-width="2"/><circle cx="${130 + i * 44}" cy="${140 - (i % 2) * 24}" r="2.5" fill="#f472b6"/>`).join('');
    return `<rect x="70" y="56" width="420" height="140" rx="16" fill="rgba(255,255,255,.025)" stroke="rgba(255,255,255,.12)" stroke-width="2"/>${dots}<g fill="none" stroke="#f472b6" stroke-width="3" stroke-linecap="round"><path d="M180 200l38-32 38 12" stroke-dasharray="7 6"/></g>`;
  }
  if (kind === 'match') {
    return `<path d="M80 200V80c0-26 18-44 44-44s44 18 44 44v120" fill="rgba(56,189,248,.08)" stroke="#38bdf8" stroke-width="2.5"/><path d="M168 80h44v120h-44z" fill="rgba(255,255,255,.03)" stroke="rgba(255,255,255,.2)" stroke-width="2"/><path d="M80 200V80c0-26 18-44 44-44s44 18 44 44v120" fill="none"/><circle cx="124" cy="92" r="12" fill="#f472b6"/><circle cx="322" cy="130" r="12" fill="#38bdf8"/><path d="M136 96c54 10 90 22 174 30" fill="none" stroke="#f472b6" stroke-width="2.5" stroke-dasharray="7 6"/>`;
  }
  return `<g fill="#0d2233" stroke="rgba(56,189,248,.28)" stroke-width="2"><rect x="70" y="60" width="140" height="120" rx="10"/><rect x="260" y="90" width="150" height="110" rx="10"/><rect x="470" y="50" width="140" height="130" rx="10"/></g><path d="M80 170C130 130 190 110 270 130S430 120 550 70" fill="none" stroke="#38bdf8" stroke-width="3.2" stroke-dasharray="9 8" stroke-linecap="round"/><g fill="#f472b6"><circle cx="86" cy="164" r="8"/><circle cx="330" cy="126" r="8"/><circle cx="540" cy="76" r="8"/></g><text x="88" y="206" fill="#9fc9e0" font-family="IBM Plex Mono, monospace" font-size="12">START</text><text x="486" y="206" fill="#9fc9e0" font-family="IBM Plex Mono, monospace" font-size="12">GOAL</text>`;
}

export function renderGamingTutorial(plan: CreationPlan, _design: DesignSystem): SceneResult {
  const { isFa, request, topic } = plan;
  const t = (en: string, fa: string) => (isFa ? fa : en);
  const initial = STEPS[0];

  const stepTabs = STEPS.map(
    (step, i) =>
      `<button type="button" class="step-tab${i === 0 ? ' is-active' : ''}" data-step="${step.id}" aria-pressed="${i === 0}"><span class="step-index">${String(i + 1).padStart(2, '0')}</span><span>${esc(t(step.en, step.fa))}</span></button>`,
  ).join('');
  const done = STEPS.map(() => false);

  const body = `<div class="app">
  <h1 class="sr-only">${esc(request)}</h1>
  <header class="topbar">
    <div class="brand"><span class="mark">${icon('spark')}</span><div><strong>INTERACTIVE TUTORIAL</strong><small>${esc(isFa ? 'آموزش تعاملی گیمینگ — مراحل تصویری' : 'Interactive gaming tutorial — visual steps')}</small></div></div>
    <span class="topic-chip">${esc(topic || t('Gaming tutorial', 'آموزش بازی'))}</span>
  </header>

  <main class="tutorial" data-testid="gaming-tutorial">
    <section class="art-stage">
      <div class="step-head"><span class="eyebrow">${esc(t('Step', 'گام'))}</span><span class="step-count" data-step-count>01 / 04</span></div>
      <h2 data-step-title>${esc(t(initial.en, initial.fa))}</h2>
      <div class="art-box" data-testid="tutorial-stage">
        <svg class="tutorial-art" viewBox="0 0 640 240" role="img" aria-label="${esc(t(initial.en, initial.fa))}">
          <rect width="640" height="240" fill="#0a0812"/>
          <g data-step-art>${stepArt(initial.art, 0)}</g>
        </svg>
      </div>
      <div class="progress-row"><div class="meter"><span data-progress style="width:0%"></span></div><strong data-progress-label>${esc(isFa ? '۰ از ۴' : '0 of 4')}</strong></div>
    </section>

    <aside class="side">
      <section class="panel">
        <div class="panel-head"><span class="eyebrow">${esc(t('Steps', 'مراحل'))}</span><h2>${esc(t('Guided route', 'مسیر راهنما'))}</h2></div>
        <div class="step-tabs" role="group" aria-label="${esc(t('Tutorial steps', 'مراحل آموزش'))}">${stepTabs}</div>
      </section>
      <section class="panel">
        <div class="panel-head"><span class="eyebrow">${esc(t('Step detail', 'جزئیات گام'))}</span><h2 data-detail-title>${esc(t(initial.en, initial.fa))}</h2></div>
        <p class="detail-text" data-detail-text>${esc(t(initial.detailEn, initial.detailFa))}</p>
        <div class="tip"><span class="tip-icon">${icon('bolt')}</span><p data-tip-text>${esc(t(initial.tipEn, initial.tipFa))}</p></div>
        <div class="actions">
          <button type="button" class="btn btn--sm" data-prev>${icon('back')}<span>${esc(t('Back', 'قبلی'))}</span></button>
          <button type="button" class="btn btn--sm btn--primary" data-next>${icon('arrow')}<span>${esc(t('Next', 'بعدی'))}</span></button>
        </div>
        <button type="button" class="btn done-btn" data-done aria-pressed="false">${icon('check')}<span data-done-label>${esc(t('Mark step done', 'این گام را انجام‌شده علامت بزن'))}</span></button>
      </section>
    </aside>
  </main>
</div>`;

  const css = `
.app{display:flex;flex-direction:column;min-height:100dvh;background:radial-gradient(100% 70% at 50% 0%,#2a1236 0%,var(--bg) 58%)}
.topbar{display:flex;align-items:center;flex-wrap:wrap;gap:12px;padding:12px 16px;border-bottom:1px solid var(--line);background:rgba(10,7,16,.8);backdrop-filter:blur(14px);position:sticky;top:0;z-index:20}
.brand{display:flex;align-items:center;gap:10px;min-width:0}
.brand strong{display:block;font-family:var(--display);font-size:17px;letter-spacing:.14em}
.brand small{display:block;color:var(--muted);font-size:9.5px;letter-spacing:.13em;text-transform:uppercase}
.topic-chip{margin-inline-start:auto;padding:6px 11px;border-radius:999px;border:1px solid var(--line);background:rgba(255,255,255,.03);color:var(--muted);font-size:11px;max-width:40%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tutorial{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;padding:14px;max-width:1280px;margin:0 auto;flex:1;width:100%;align-items:start}
.art-stage{min-width:0}
.step-head{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:4px}
.eyebrow{display:block;font-size:9px;font-weight:700;letter-spacing:.22em;text-transform:uppercase;color:var(--accent);margin-bottom:3px}
.step-count{font-family:var(--mono);font-size:11px;color:var(--muted)}
h2{font-family:var(--display);font-size:26px;line-height:1.08}
.art-box{margin-top:10px;border-radius:20px;overflow:hidden;border:1px solid color-mix(in srgb,var(--accent) 30%,transparent);box-shadow:0 24px 60px rgba(0,0,0,.5);background:#0a0812}
.tutorial-art{display:block;width:100%;height:auto}
.progress-row{display:grid;grid-template-columns:minmax(0,1fr) 74px;gap:10px;align-items:center;margin-top:10px}
.progress-row strong{font-family:var(--mono);font-size:10.5px;color:var(--muted);text-align:end}
.side{display:flex;flex-direction:column;gap:12px;min-width:0}
.panel{padding:14px;border-radius:20px;border:1px solid var(--line);background:linear-gradient(160deg,rgba(21,16,32,.92),rgba(10,7,16,.96));box-shadow:0 18px 44px rgba(0,0,0,.3)}
.panel-head{margin-bottom:10px}
.step-tabs{display:grid;gap:6px}
.step-tab{display:flex;align-items:center;gap:9px;padding:9px 10px;border-radius:12px;border:1px solid var(--line);background:rgba(255,255,255,.03);color:var(--muted);font-size:11.5px;font-weight:700;text-align:start}
.step-tab.is-active{border-color:var(--accent);color:var(--ink);background:color-mix(in srgb,var(--accent) 12%,transparent)}
.step-tab.is-done{border-color:color-mix(in srgb,var(--accent2) 45%,transparent)}
.step-index{font-family:var(--mono);font-size:10px;color:var(--accent)}
.detail-text{color:var(--muted);font-size:12px;line-height:1.6;margin-bottom:10px}
.tip{display:flex;align-items:flex-start;gap:8px;padding:10px 11px;border-radius:12px;border:1px solid color-mix(in srgb,var(--accent2) 30%,transparent);background:color-mix(in srgb,var(--accent2) 8%,transparent);margin-bottom:12px}
.tip-icon{display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:8px;color:var(--accent2);flex:none}
.tip p{font-size:11px;line-height:1.5;color:var(--ink)}
.actions{display:flex;gap:8px;margin-bottom:8px}
.actions .btn{flex:1}
.done-btn{width:100%}
.done-btn[aria-pressed="true"]{background:linear-gradient(135deg,var(--accent2),var(--accent));color:#0a0812;border-color:transparent}
@media (min-width:960px){
  .tutorial{grid-template-columns:minmax(0,1.25fr) minmax(330px,.8fr);gap:16px;padding:16px}
  .side{position:sticky;top:76px;max-height:calc(100dvh - 92px);overflow:auto}
}
@media (max-width:640px){
  .topbar{padding:10px 12px}
  .topic-chip{display:none}
  .tutorial{padding:10px;gap:12px}
  .art-stage h2{font-size:23px}
  .panel{padding:12px}
}
`;

  const script = `
(function(){
  var STEPS = ${JSON.stringify(
    STEPS.map((step) => ({
      id: step.id,
      title: isFa ? step.fa : step.en,
      detail: isFa ? step.detailFa : step.detailEn,
      tip: isFa ? step.tipFa : step.tipEn,
      art: stepArt(step.art, 0),
    })),
  )};
  var COPY = ${JSON.stringify({
    done: pick(isFa, 'Mark step done', 'این گام را انجام‌شده علامت بزن'),
    undone: pick(isFa, 'Step done', 'گام انجام شد'),
    of: pick(isFa, ' of 4', ' از ۴'),
    total: 4,
  })};
  var tabs = Array.prototype.slice.call(document.querySelectorAll('.step-tab'));
  var doneState = [false, false, false, false];
  var current = 0;

  function render() {
    var step = STEPS[current];
    var title = document.querySelector('[data-step-title]');
    var detailTitle = document.querySelector('[data-detail-title]');
    var detail = document.querySelector('[data-detail-text]');
    var tip = document.querySelector('[data-tip-text]');
    var art = document.querySelector('[data-step-art]');
    var count = document.querySelector('[data-step-count]');
    var progress = document.querySelector('[data-progress]');
    var progressLabel = document.querySelector('[data-progress-label]');
    var doneButton = document.querySelector('[data-done]');
    var doneLabel = document.querySelector('[data-done-label]');
    if (title) title.textContent = step.title;
    if (detailTitle) detailTitle.textContent = step.title;
    if (detail) detail.textContent = step.detail;
    if (tip) tip.textContent = step.tip;
    if (art) art.innerHTML = step.art;
    if (count) count.textContent = '0' + (current + 1) + ' / 04';
    var doneCount = doneState.filter(Boolean).length;
    if (progress) progress.style.width = Math.round((doneCount / COPY.total) * 100) + '%';
    if (progressLabel) progressLabel.textContent = doneCount + COPY.of;
    if (doneButton) doneButton.setAttribute('aria-pressed', String(doneState[current]));
    if (doneLabel) doneLabel.textContent = doneState[current] ? COPY.undone : COPY.done;
    tabs.forEach(function(tab, index) {
      var on = index === current;
      tab.classList.toggle('is-active', on);
      tab.classList.toggle('is-done', doneState[index]);
      tab.setAttribute('aria-pressed', String(on));
    });
  }

  tabs.forEach(function(tab, index) {
    tab.addEventListener('click', function() { current = index; render(); });
  });
  var prev = document.querySelector('[data-prev]');
  var next = document.querySelector('[data-next]');
  if (prev) prev.addEventListener('click', function() { current = Math.max(0, current - 1); render(); });
  if (next) next.addEventListener('click', function() { current = Math.min(COPY.total - 1, current + 1); render(); });
  var doneButton = document.querySelector('[data-done]');
  if (doneButton) doneButton.addEventListener('click', function() {
    doneState[current] = !doneState[current];
    render();
  });
  render();
})();
`;

  return { palette: PALETTE, output: { body, css, script } };
}
