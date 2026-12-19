/**
 * Strategy Blueprint — a strategy map with phases, strengths and weaknesses.
 *
 * A tactical flow map with switchable scenarios, execution phases and a
 * strength/weakness readout. A gaming strategy surface, not a page.
 */
import type { CreationPlan } from '../classify';
import type { DesignSystem, Palette, SceneOutput } from '../core';
import { esc, icon, pick } from '../core';

export interface SceneResult {
  palette: Palette;
  output: SceneOutput;
}

const PALETTE: Palette = {
  bg: '#07101a',
  surface: '#0d1926',
  surface2: '#152638',
  ink: '#eef5ff',
  muted: '#8fa7c0',
  accent: '#38bdf8',
  accent2: '#f0a24a',
  line: 'rgba(255,255,255,.1)',
};

const SCENARIOS = [
  {
    id: 'aggressive',
    en: 'Aggressive push',
    fa: 'فشار تهاجمی',
    briefEn: 'Open early, take the middle zone and force the enemy to react before their setup is ready.',
    briefFa: 'زود شروع کن، منطقهٔ میانی را بگیر و قبل از آماده‌شدن حریف او را مجبور به واکنش کن.',
    steps: [['Open with early pressure', 'شروع با فشار زودهنگام'], ['Force the enemy out of position', 'مجبور کردن حریف به ترک موقعیت'], ['Close the round before they reset', 'بستن راند قبل از بازسازی حریف']],
    strengths: [['Fast tempo', 'ریتم سریع'], ['Forces mistakes', 'حریف را به اشتباه وادار می‌کند'], ['Controls the middle first', 'اول مید را کنترل می‌کند']],
    weaknesses: [['Open to counters', 'در برابر ضدحمله آسیب‌پذیر'], ['Needs map control', 'به کنترل نقشه نیاز دارد'], ['Tight on utility', 'مصرف ابزار بالاست']],
    route: 'M90 320 C180 240 300 230 400 170 S540 130 610 90',
  },
  {
    id: 'balanced',
    en: 'Balanced control',
    fa: 'کنترل متعادل',
    briefEn: 'Take space slowly, trade one zone at a time and keep a safe exit behind every push.',
    briefFa: 'آرام‌آرام فضا بگیر، هر بار یک منطقه را معاوضه کن و پشت هر فشار راه خروج امن نگه دار.',
    steps: [['Secure one zone at a time', 'ایمن‌سازی هر بار یک منطقه'], ['Trade space for information', 'معاوضهٔ فضا با اطلاعات'], ['Keep the exit open', 'باز نگه‌داشتن مسیر خروج']],
    strengths: [['Low risk', 'ریسک پایین'], ['Strong retakes', 'بازپس‌گیری قوی'], ['Works with any squad', 'با هر گروهی جواب می‌دهد']],
    weaknesses: [['Slow to close', 'بستن بازی کند'], ['Gives the enemy time', 'به حریف زمان می‌دهد'], ['Needs patience', 'به صبر نیاز دارد']],
    route: 'M90 320 C190 300 280 250 370 210 S500 160 610 120',
  },
  {
    id: 'defensive',
    en: 'Defensive hold',
    fa: 'نگه‌داری دفاعی',
    briefEn: 'Give up the outer lane, hold the choke and punish any enemy that steps into the site alone.',
    briefFa: 'مسیر بیرونی را واگذار کن، گلوگاه را نگه دار و هر حریفی را که تنها وارد سایت شد تنبیه کن.',
    steps: [['Give up the outer lane', 'واگذاری مسیر بیرونی'], ['Hold the choke with two players', 'نگه‌داشتن گلوگاه با دو بازیکن'], ['Punish the first entry', 'تنبیه اولین ورودی']],
    strengths: [['Very safe', 'بسیار امن'], ['Strong crossfire', 'آتش متقابل قوی'], ['Punishes solo pushes', 'فشار تک‌نفره را تنبیه می‌کند']],
    weaknesses: [['Gives up map control', 'کنترل نقشه را واگذار می‌کند'], ['Slow retakes', 'بازپس‌گیری کند'], ['Needs full utility', 'به ابزار کامل نیاز دارد']],
    route: 'M90 320 C150 350 240 330 330 280 S470 240 610 210',
  },
];

export function renderStrategyMap(plan: CreationPlan, _design: DesignSystem): SceneResult {
  const { isFa, request, topic } = plan;
  const t = (en: string, fa: string) => (isFa ? fa : en);
  const initial = SCENARIOS[1];

  const tabs = SCENARIOS.map(
    (scenario, i) =>
      `<button type="button" class="scenario-tab${i === 1 ? ' is-active' : ''}" data-scenario="${scenario.id}" aria-pressed="${i === 1}">${icon(i === 0 ? 'flame' : i === 1 ? 'layers' : 'shield')}<span>${esc(t(scenario.en, scenario.fa))}</span></button>`,
  ).join('');
  const stepRows = initial.steps.map(([en, fa], i) => `<li><span class="step-index">${String(i + 1).padStart(2, '0')}</span><span>${esc(t(en, fa))}</span></li>`).join('');
  const strengthRows = initial.strengths.map(([en, fa]) => `<li>${icon('check')}<span>${esc(t(en, fa))}</span></li>`).join('');
  const weaknessRows = initial.weaknesses.map(([en, fa]) => `<li>${icon('close')}<span>${esc(t(en, fa))}</span></li>`).join('');

  const body = `<div class="app">
  <h1 class="sr-only">${esc(request)}</h1>
  <header class="topbar">
    <div class="brand"><span class="mark">${icon('layers')}</span><div><strong>STRATEGY BLUEPRINT</strong><small>${esc(isFa ? 'نقشهٔ استراتژی — فازها و سناریوها' : 'Strategy map — phases and scenarios')}</small></div></div>
    <div class="scenario-tabs" role="group" aria-label="${esc(t('Scenarios', 'سناریوها'))}">${tabs}</div>
    <span class="topic-chip">${esc(topic || t('Game strategy', 'استراتژی بازی'))}</span>
  </header>

  <div class="blueprint">
    <main class="map-stage">
      <div class="map-head"><span class="eyebrow">${esc(t('Strategy map', 'نقشهٔ استراتژی'))}</span><h2>${esc(t('Execution flow', 'جریان اجرا'))}</h2></div>
      <div class="map-wrap" data-testid="strategy-map">
        <svg class="strategy-art" viewBox="0 0 700 420" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <pattern id="sgrid" width="28" height="28" patternUnits="userSpaceOnUse"><path d="M28 0H0V28" fill="none" stroke="rgba(56,189,248,.07)" stroke-width="1"/></pattern>
            <marker id="sarrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0 0L8 4L0 8Z" fill="#38bdf8"/></marker>
            <radialGradient id="sglow"><stop offset="0" stop-color="#38bdf8" stop-opacity=".32"/><stop offset="1" stop-color="#38bdf8" stop-opacity="0"/></radialGradient>
          </defs>
          <rect width="700" height="420" fill="#08121e"/>
          <rect width="700" height="420" fill="url(#sgrid)"/>
          <circle cx="610" cy="90" r="130" fill="url(#sglow)"/>
          <g fill="#0d1e30" stroke="rgba(56,189,248,.22)" stroke-width="2">
            <rect x="70" y="250" width="120" height="110" rx="12"/>
            <rect x="270" y="170" width="130" height="120" rx="12"/>
            <rect x="490" y="80" width="140" height="130" rx="12"/>
            <rect x="280" y="310" width="130" height="80" rx="12"/>
          </g>
          <g font-family="IBM Plex Mono, monospace" font-size="11" font-weight="700" fill="#9ec5e0">
            <text x="90" y="318">${esc(t('BUILD', 'ساخت'))}</text>
            <text x="300" y="240">${esc(t('CONTROL', 'کنترل'))}</text>
            <text x="520" y="154">${esc(t('CLOSE', 'بستن'))}</text>
          </g>
          <path class="strategy-route" data-strategy-route d="${initial.route}" fill="none" stroke="#38bdf8" stroke-width="3.4" stroke-linecap="round" stroke-dasharray="10 8" marker-end="url(#sarrow)"/>
          <g fill="none" stroke="rgba(255,255,255,.1)" stroke-width="1.5">
            <path d="M120 270C170 230 220 200 290 190"/><path d="M390 190C440 170 470 160 510 140"/>
          </g>
        </svg>
        <div class="map-markers" aria-hidden="true"><span style="left:21%;top:74%">01</span><span style="left:48%;top:55%">02</span><span style="left:80%;top:34%">03</span></div>
      </div>
      <div class="legend"><span><i class="lg lg--route"></i>${esc(t('Execution route', 'مسیر اجرا'))}</span><span><i class="lg lg--phase"></i>${esc(t('Decision point', 'نقطهٔ تصمیم'))}</span><span>${esc(t('Locally composed strategy blueprint', 'نقشهٔ استراتژی ساخت محلی'))}</span></div>
    </main>

    <aside class="side">
      <section class="panel">
        <div class="panel-head"><span class="eyebrow">${esc(t('Scenario', 'سناریو'))}</span><h2 data-scenario-title>${esc(t(initial.en, initial.fa))}</h2></div>
        <p class="scenario-brief" data-scenario-brief>${esc(t(initial.briefEn, initial.briefFa))}</p>
        <span class="eyebrow">${esc(t('Execution phases', 'فازهای اجرا'))}</span>
        <ol class="steps" data-strategy-steps>${stepRows}</ol>
      </section>

      <section class="panel">
        <div class="panel-head"><span class="eyebrow">${esc(t('Readout', 'برآیند'))}</span><h2>${esc(t('Strengths & weaknesses', 'نقاط قوت و ضعف'))}</h2></div>
        <ul class="strengths" data-strengths>${strengthRows}</ul>
        <ul class="weaknesses" data-weaknesses>${weaknessRows}</ul>
      </section>
    </aside>
  </div>
</div>`;

  const css = `
.app{display:flex;flex-direction:column;min-height:100dvh;background:radial-gradient(100% 70% at 50% 0%,#0d2136 0%,var(--bg) 58%)}
.topbar{display:flex;align-items:center;flex-wrap:wrap;gap:12px;padding:12px 16px;border-bottom:1px solid var(--line);background:rgba(7,16,26,.8);backdrop-filter:blur(14px);position:sticky;top:0;z-index:20}
.brand{display:flex;align-items:center;gap:10px;min-width:0}
.brand strong{display:block;font-family:var(--display);font-size:17px;letter-spacing:.14em}
.brand small{display:block;color:var(--muted);font-size:9.5px;letter-spacing:.13em;text-transform:uppercase}
.scenario-tabs{display:flex;gap:5px;margin-inline:auto;padding:4px;border-radius:999px;border:1px solid var(--line);background:rgba(255,255,255,.03)}
.scenario-tab{display:inline-flex;align-items:center;gap:6px;padding:7px 11px;border-radius:999px;border:1px solid transparent;background:transparent;color:var(--muted);font-size:11px;font-weight:700}
.scenario-tab .ic{width:14px;height:14px}
.scenario-tab.is-active{border-color:color-mix(in srgb,var(--accent) 45%,transparent);background:color-mix(in srgb,var(--accent) 14%,transparent);color:var(--accent)}
.topic-chip{margin-inline-start:auto;padding:6px 11px;border-radius:999px;border:1px solid var(--line);background:rgba(255,255,255,.03);color:var(--muted);font-size:11px;max-width:34%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.blueprint{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;padding:14px;max-width:1380px;margin:0 auto;flex:1;width:100%;align-items:start}
.map-stage{display:flex;flex-direction:column;gap:10px;min-width:0}
.map-head{margin-bottom:2px}
.eyebrow{display:block;font-size:9px;font-weight:700;letter-spacing:.22em;text-transform:uppercase;color:var(--accent);margin-bottom:3px}
h2{font-family:var(--display);font-size:23px;line-height:1.1}
.map-wrap{position:relative;width:100%;aspect-ratio:700/420;border-radius:20px;overflow:hidden;border:1px solid color-mix(in srgb,var(--accent) 28%,transparent);box-shadow:0 28px 70px rgba(0,0,0,.5);background:#08121e}
.strategy-art{position:absolute;inset:0;width:100%;height:100%;display:block}
.strategy-route{transition:d .5s var(--ease),opacity .3s}
.map-markers span{position:absolute;transform:translate(-50%,-50%);display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:50%;border:1px solid color-mix(in srgb,var(--accent) 55%,transparent);background:rgba(6,14,24,.86);color:var(--accent);font-family:var(--mono);font-size:10px;font-weight:800}
.legend{display:flex;flex-wrap:wrap;justify-content:space-between;gap:10px;color:var(--muted);font-size:10.5px}
.legend span{display:inline-flex;align-items:center;gap:6px}
.lg{width:18px;height:3px;border-radius:2px;display:inline-block}
.lg--route{background:var(--accent)}
.lg--phase{width:9px;height:9px;border-radius:50%;background:var(--accent2)}
.side{display:flex;flex-direction:column;gap:12px;min-width:0}
.panel{padding:14px;border-radius:20px;border:1px solid var(--line);background:linear-gradient(160deg,rgba(13,25,38,.92),rgba(7,16,26,.96));box-shadow:0 18px 44px rgba(0,0,0,.3)}
.panel-head{margin-bottom:10px}
.scenario-brief{margin:6px 0 13px;color:var(--muted);font-size:11.5px;line-height:1.55}
.steps{list-style:none;margin:0;padding:0;display:grid;gap:7px}
.steps li{display:flex;align-items:flex-start;gap:8px;padding:8px 10px;border-radius:11px;border:1px solid var(--line);background:rgba(255,255,255,.025);font-size:11.5px;color:var(--ink);line-height:1.45}
.step-index{font-family:var(--mono);font-size:10px;color:var(--accent2)}
.strengths,.weaknesses{list-style:none;margin:0;padding:0;display:grid;gap:7px}
.strengths{margin-bottom:10px}
.strengths li,.weaknesses li{display:flex;align-items:flex-start;gap:8px;padding:8px 10px;border-radius:11px;border:1px solid var(--line);background:rgba(255,255,255,.025);font-size:11.5px;color:var(--ink);line-height:1.45}
.strengths li .ic{width:15px;height:15px;color:var(--accent2);margin-top:1px}
.weaknesses li .ic{width:15px;height:15px;color:#ff6b6b;margin-top:1px}
@media (min-width:1000px){
  .blueprint{grid-template-columns:minmax(0,1.3fr) minmax(340px,.85fr);gap:16px;padding:16px}
  .side{position:sticky;top:76px;max-height:calc(100dvh - 92px);overflow:auto}
}
@media (max-width:640px){
  .topbar{padding:10px 12px}
  .scenario-tabs{order:3;width:100%;justify-content:center;margin-inline:0}
  .topic-chip{display:none}
  .blueprint{padding:10px;gap:12px}
  .panel{padding:12px}
}
`;

  const script = `
(function(){
  var SCENARIOS = ${JSON.stringify(
    SCENARIOS.map((scenario) => ({
      id: scenario.id,
      title: isFa ? scenario.fa : scenario.en,
      brief: isFa ? scenario.briefFa : scenario.briefEn,
      steps: scenario.steps.map(([en, fa]) => (isFa ? fa : en)),
      strengths: scenario.strengths.map(([en, fa]) => (isFa ? fa : en)),
      weaknesses: scenario.weaknesses.map(([en, fa]) => (isFa ? fa : en)),
      route: scenario.route,
    })),
  )};
  var ICONS = ${JSON.stringify({ check: icon('check'), close: icon('close') })};
  var tabs = Array.prototype.slice.call(document.querySelectorAll('.scenario-tab'));
  var route = document.querySelector('[data-strategy-route]');

  function render(id) {
    var scenario = SCENARIOS[0];
    SCENARIOS.forEach(function(entry) { if (entry.id === id) scenario = entry; });
    var title = document.querySelector('[data-scenario-title]');
    var brief = document.querySelector('[data-scenario-brief]');
    var steps = document.querySelector('[data-strategy-steps]');
    var strengths = document.querySelector('[data-strengths]');
    var weaknesses = document.querySelector('[data-weaknesses]');
    if (title) title.textContent = scenario.title;
    if (brief) brief.textContent = scenario.brief;
    if (route) route.setAttribute('d', scenario.route);
    if (steps) {
      steps.innerHTML = '';
      scenario.steps.forEach(function(text, i) {
        var li = document.createElement('li');
        li.innerHTML = '<span class="step-index">0' + (i + 1) + '</span><span>' + text + '</span>';
        steps.appendChild(li);
      });
    }
    if (strengths) {
      strengths.innerHTML = '';
      scenario.strengths.forEach(function(text) {
        var li = document.createElement('li');
        li.innerHTML = ICONS.check + '<span>' + text + '</span>';
        strengths.appendChild(li);
      });
    }
    if (weaknesses) {
      weaknesses.innerHTML = '';
      scenario.weaknesses.forEach(function(text) {
        var li = document.createElement('li');
        li.innerHTML = ICONS.close + '<span>' + text + '</span>';
        weaknesses.appendChild(li);
      });
    }
    tabs.forEach(function(tab) {
      var on = tab.getAttribute('data-scenario') === id;
      tab.classList.toggle('is-active', on);
      tab.setAttribute('aria-pressed', String(on));
    });
  }

  tabs.forEach(function(tab) {
    tab.addEventListener('click', function() { render(tab.getAttribute('data-scenario')); });
  });
  render('balanced');
})();
`;

  return { palette: PALETTE, output: { body, css, script } };
}
