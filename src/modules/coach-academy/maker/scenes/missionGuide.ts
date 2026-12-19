/**
 * Mission Intelligence — a mission briefing experience.
 *
 * A briefing board: objectives, phases, route map, recommended loadout and
 * rewards. It is a gaming mission surface, not a page.
 */
import type { CreationPlan } from '../classify';
import type { DesignSystem, Palette, SceneOutput } from '../core';
import { esc, icon, pick } from '../core';

export interface SceneResult {
  palette: Palette;
  output: SceneOutput;
}

const PALETTE: Palette = {
  bg: '#07100e',
  surface: '#0c1a17',
  surface2: '#132824',
  ink: '#f4f1e6',
  muted: '#9cafaa',
  accent: '#3fb8a6',
  accent2: '#e0b45c',
  line: 'rgba(255,255,255,.1)',
};

interface Phase {
  id: string;
  en: string;
  fa: string;
  briefEn: string;
  briefFa: string;
  steps: Array<[string, string]>;
  x: number;
  y: number;
}

const PHASES: Phase[] = [
  {
    id: 'infil',
    en: 'Phase 1 · Infiltration',
    fa: 'فاز ۱ · نفوذ',
    briefEn: 'Enter from the south ridge, cut the camera line and reach the relay room without raising the alarm.',
    briefFa: 'از یال جنوبی وارد شو، خط دوربین را قطع کن و بدون به صدا درآوردن آژیر به اتاق رله برس.',
    steps: [['Enter through the drain', 'ورود از مجرای فاضلاب'], ['Disable the camera', 'از کار انداختن دوربین'], ['Hold at the relay door', 'توقف پشت در رله']],
    x: 120,
    y: 300,
  },
  {
    id: 'sabotage',
    en: 'Phase 2 · Sabotage',
    fa: 'فاز ۲ · خرابکاری',
    briefEn: 'Breach the relay, plant the charge on the main terminal and keep the escape lane open.',
    briefFa: 'در رله را بشکن، شارژ را روی ترمینال اصلی کار بگذار و مسیر فرار را باز نگه دار.',
    steps: [['Breach the relay door', 'شکستن در رله'], ['Plant the charge', 'کارگذاری شارژ'], ['Cover the east stair', 'پوشش پلهٔ شرق']],
    x: 340,
    y: 180,
  },
  {
    id: 'extract',
    en: 'Phase 3 · Extraction',
    fa: 'فاز ۳ · خروج',
    briefEn: 'Fall back to the north yard, call the transport and leave before the patrol closes the bridge.',
    briefFa: 'به حیاط شمالی برگرد، خودرو را خبر کن و قبل از بستن پل توسط گشت خارج شو.',
    steps: [['Cross the bridge', 'عبور از پل'], ['Signal the transport', 'علامت به خودرو'], ['Leave the zone', 'خروج از منطقه']],
    x: 540,
    y: 110,
  },
];

const OBJECTIVES: Array<[string, string, boolean]> = [
  ['Reach the relay room', 'رسیدن به اتاق رله', true],
  ['Disable the security camera', 'از کار انداختن دوربین امنیتی', true],
  ['Plant the charge on the relay', 'کارگذاری شارژ روی رله', false],
  ['Extract before the alarm ends', 'خروج قبل از پایان آژیر', false],
  ['Recover the data drive', 'بازیابی درایو داده', false],
];

const LOADOUT: Array<[string, string, string]> = [
  ['smg', 'Vector SMG', 'اسمی‌جی وکتور'],
  ['shield', 'Light armour', 'زره سبک'],
  ['layers', 'Two door charges', 'دو شارژ درب'],
  ['target', 'Breaching tool', 'ابزار شکستن در'],
  ['heart', 'Two med kits', 'دو جعبهٔ کمک‌های اولیه'],
];

const REWARDS: Array<[string, string, string]> = [
  ['star', 'Relay data drive', 'درایو داده رله'],
  ['bolt', 'Shield repair kit', 'کیت تعمیر سپر'],
  ['gem', 'Nightfall badge', 'نشان شب‌گرد'],
];

export function renderMissionGuide(plan: CreationPlan, _design: DesignSystem): SceneResult {
  const { isFa, request, topic } = plan;
  const t = (en: string, fa: string) => (isFa ? fa : en);
  const initial = PHASES[0];

  const phaseTabs = PHASES.map(
    (phase, i) =>
      `<button type="button" class="phase-tab${i === 0 ? ' is-active' : ''}" data-phase="${phase.id}" aria-pressed="${i === 0}"><span class="phase-index">${String(i + 1).padStart(2, '0')}</span><span>${esc(t(phase.en, phase.fa))}</span></button>`,
  ).join('');
  const steps = initial.steps.map(([en, fa], i) => `<li><span class="step-index">${String(i + 1).padStart(2, '0')}</span><span>${esc(t(en, fa))}</span></li>`).join('');
  const objectives = OBJECTIVES.map(
    ([en, fa, done], i) =>
      `<button type="button" class="objective${done ? ' is-done' : ''}" data-objective="${i}" aria-pressed="${done}"><span class="check">${done ? icon('check') : ''}</span><span>${esc(t(en, fa))}</span></button>`,
  ).join('');
  const loadout = LOADOUT.map(
    ([glyph, en, fa]) =>
      `<li><span class="slot-icon">${icon(glyph)}</span><span>${esc(t(en, fa))}</span></li>`,
  ).join('');
  const rewards = REWARDS.map(
    ([glyph, en, fa]) =>
      `<li><span class="reward-icon">${icon(glyph)}</span><span>${esc(t(en, fa))}</span></li>`,
  ).join('');

  const body = `<div class="app">
  <h1 class="sr-only">${esc(request)}</h1>
  <header class="topbar">
    <div class="brand"><span class="mark">${icon('flag')}</span><div><strong>MISSION INTELLIGENCE</strong><small>${esc(isFa ? 'شرح مأموریت — اهداف و مسیر' : 'Mission briefing · objectives and route')}</small></div></div>
    <div class="mission-chip">${icon('map')}<span data-mission-topic>${esc(topic || t('Operation Nightfall', 'عملیات شب‌گرد'))}</span></div>
  </header>

  <div class="briefing">
    <main class="map-stage">
      <div class="map-head"><span class="eyebrow">${esc(t('Mission map', 'نقشهٔ مأموریت'))}</span><h2>${esc(isFa ? 'مسیر عملیات شب‌گرد' : 'Operation Nightfall')}</h2></div>
      <div class="map-wrap" data-testid="mission-map">
        <svg class="mission-art" viewBox="0 0 700 420" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <pattern id="mgrid" width="28" height="28" patternUnits="userSpaceOnUse"><path d="M28 0H0V28" fill="none" stroke="rgba(63,184,166,.08)" stroke-width="1"/></pattern>
            <radialGradient id="mglow"><stop offset="0" stop-color="#3fb8a6" stop-opacity=".35"/><stop offset="1" stop-color="#3fb8a6" stop-opacity="0"/></radialGradient>
          </defs>
          <rect width="700" height="420" fill="#081310"/>
          <rect width="700" height="420" fill="url(#mgrid)"/>
          <circle cx="540" cy="110" r="150" fill="url(#mglow)"/>
          <g fill="#0d1e19" stroke="rgba(63,184,166,.2)" stroke-width="2">
            <rect x="60" y="250" width="130" height="110" rx="10"/>
            <rect x="280" y="130" width="130" height="110" rx="10"/>
            <rect x="470" y="60" width="150" height="120" rx="10"/>
            <rect x="200" y="290" width="130" height="90" rx="10"/>
            <rect x="430" y="250" width="120" height="90" rx="10"/>
          </g>
          <path d="M120 310C150 250 200 230 290 200S420 160 550 120" fill="none" stroke="#3fb8a6" stroke-width="3.4" stroke-linecap="round" stroke-dasharray="10 8"/>
          <g fill="none" stroke="rgba(255,255,255,.14)" stroke-width="2">
            <path d="M40 40h620v340H40z"/>
          </g>
          <g font-family="IBM Plex Mono, monospace" font-size="12" font-weight="700" fill="#9cafaa">
            <text x="100" y="390">${esc(t('SOUTH RIDGE', 'یال جنوبی'))}</text>
            <text x="500" y="46">${esc(t('NORTH YARD', 'حیاط شمالی'))}</text>
          </g>
        </svg>
        ${PHASES.map((phase, i) => `<button type="button" class="marker${i === 0 ? ' is-active' : ''}" style="left:${(phase.x / 700) * 100}%;top:${(phase.y / 420) * 100}%" data-marker="${phase.id}" aria-pressed="${i === 0}"><span>${i + 1}</span></button>`).join('')}
      </div>
      <div class="route-legend"><span><i class="lg"></i>${esc(t('Suggested route', 'مسیر پیشنهادی'))}</span><span>${esc(t('Locally composed mission plan', 'برنامهٔ مأموریت ساخت محلی'))}</span></div>
    </main>

    <aside class="side">
      <section class="panel">
        <div class="panel-head"><span class="eyebrow">${esc(t('Phases', 'فازها'))}</span><h2>${esc(t('Mission steps', 'گام‌های مأموریت'))}</h2></div>
        <div class="phase-tabs" role="group" aria-label="${esc(t('Mission phases', 'فازهای مأموریت'))}">${phaseTabs}</div>
        <p class="phase-brief" data-phase-brief>${esc(t(initial.briefEn, initial.briefFa))}</p>
        <ol class="steps" data-steps>${steps}</ol>
      </section>

      <section class="panel">
        <div class="panel-head"><span class="eyebrow">${esc(t('Objectives', 'اهداف'))}</span><h2>${esc(t('Briefing', 'شرح مأموریت'))}</h2></div>
        <div class="objectives" data-testid="mission-objectives">${objectives}</div>
      </section>
    </aside>

    <aside class="side side-right">
      <section class="panel"><div class="panel-head"><span class="eyebrow">${esc(t('Loadout', 'لوت‌اوت'))}</span><h2>${esc(t('Recommended gear', 'تجهیزات پیشنهادی'))}</h2></div><ul class="loadout">${loadout}</ul></section>
      <section class="panel"><div class="panel-head"><span class="eyebrow">${esc(t('Rewards', 'پاداش‌ها'))}</span><h2>${esc(t('Completion', 'تکمیل مأموریت'))}</h2></div><ul class="rewards">${rewards}</ul></section>
      <section class="panel"><span class="eyebrow">${esc(t('Note', 'یادداشت'))}</span><p class="note">${esc(t('The route and objectives are a locally composed mission plan. Adapt squad size and difficulty to your own game version.', 'مسیر و اهداف یک برنامهٔ مأموریت ساخت محلی است. تعداد گروه و سختی را با نسخهٔ بازی خودت هماهنگ کن.'))}</p></section>
    </aside>
  </div>
</div>`;

  const css = `
.app{display:flex;flex-direction:column;min-height:100dvh;background:radial-gradient(100% 70% at 50% 0%,#0c2a24 0%,var(--bg) 58%)}
.topbar{display:flex;align-items:center;flex-wrap:wrap;gap:12px;padding:12px 16px;border-bottom:1px solid var(--line);background:rgba(7,16,14,.8);backdrop-filter:blur(14px);position:sticky;top:0;z-index:20}
.brand{display:flex;align-items:center;gap:10px;min-width:0}
.brand strong{display:block;font-family:var(--display);font-size:17px;letter-spacing:.14em}
.brand small{display:block;color:var(--muted);font-size:9.5px;letter-spacing:.13em;text-transform:uppercase}
.mission-chip{display:inline-flex;align-items:center;gap:6px;margin-inline-start:auto;padding:6px 11px;border-radius:999px;border:1px solid color-mix(in srgb,var(--accent2) 40%,transparent);background:color-mix(in srgb,var(--accent2) 10%,transparent);color:var(--accent2);font-size:11px;font-weight:700;max-width:50%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.briefing{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;padding:14px;max-width:1440px;margin:0 auto;flex:1;width:100%;align-items:start}
.map-stage{display:flex;flex-direction:column;gap:10px;min-width:0}
.map-head{margin-bottom:2px}
.eyebrow{display:block;font-size:9px;font-weight:700;letter-spacing:.22em;text-transform:uppercase;color:var(--accent);margin-bottom:3px}
h2{font-family:var(--display);font-size:24px;line-height:1.08}
.map-wrap{position:relative;width:100%;aspect-ratio:700/420;border-radius:20px;overflow:hidden;border:1px solid color-mix(in srgb,var(--accent) 30%,transparent);box-shadow:0 26px 60px rgba(0,0,0,.5);background:#081310}
.mission-art{position:absolute;inset:0;width:100%;height:100%;display:block}
.marker{position:absolute;transform:translate(-50%,-50%);width:30px;height:30px;border-radius:50%;border:1.5px solid var(--accent);background:rgba(6,16,13,.9);color:var(--accent);font-family:var(--mono);font-size:12px;font-weight:800;padding:0;z-index:2}
.marker.is-active{background:var(--accent);color:#04120d;box-shadow:0 0 0 5px color-mix(in srgb,var(--accent) 24%,transparent),0 0 24px color-mix(in srgb,var(--accent) 60%,transparent)}
.route-legend{display:flex;flex-wrap:wrap;justify-content:space-between;gap:10px;color:var(--muted);font-size:10.5px}
.route-legend span{display:inline-flex;align-items:center;gap:6px}
.lg{width:18px;height:3px;border-radius:2px;background:var(--accent);display:inline-block}
.side{display:flex;flex-direction:column;gap:12px;min-width:0}
.panel{padding:14px;border-radius:20px;border:1px solid var(--line);background:linear-gradient(160deg,rgba(12,26,23,.92),rgba(7,16,14,.96));box-shadow:0 18px 44px rgba(0,0,0,.3)}
.panel-head{margin-bottom:10px}
.phase-tabs{display:flex;flex-direction:column;gap:6px}
.phase-tab{display:flex;align-items:center;gap:8px;padding:9px 10px;border-radius:12px;border:1px solid var(--line);background:rgba(255,255,255,.03);color:var(--muted);font-size:11.5px;font-weight:700;text-align:start}
.phase-tab.is-active{border-color:var(--accent);color:var(--ink);background:color-mix(in srgb,var(--accent) 11%,transparent)}
.phase-index{font-family:var(--mono);font-size:10px;color:var(--accent)}
.phase-brief{margin:11px 0;color:var(--muted);font-size:11.5px;line-height:1.55}
.steps{list-style:none;margin:0;padding:0;display:grid;gap:7px}
.steps li{display:flex;align-items:flex-start;gap:8px;padding:8px 10px;border-radius:11px;border:1px solid var(--line);background:rgba(255,255,255,.025);font-size:11.5px;color:var(--ink);line-height:1.45}
.step-index{font-family:var(--mono);font-size:10px;color:var(--accent2)}
.objectives{display:grid;gap:7px}
.objective{display:flex;align-items:flex-start;gap:8px;width:100%;padding:9px 10px;border-radius:12px;border:1px solid var(--line);background:rgba(255,255,255,.025);color:var(--muted);font-size:11.5px;text-align:start;line-height:1.45}
.objective .check{display:inline-flex;align-items:center;justify-content:center;width:17px;height:17px;border-radius:50%;border:1px solid var(--line);flex:none;color:var(--accent)}
.objective .check .ic{width:11px;height:11px}
.objective.is-done{color:var(--ink)}
.objective.is-done .check{border-color:var(--accent);background:color-mix(in srgb,var(--accent) 18%,transparent)}
.loadout,.rewards{list-style:none;margin:0;padding:0;display:grid;gap:7px}
.loadout li,.rewards li{display:flex;align-items:center;gap:9px;padding:8px 10px;border-radius:11px;border:1px solid var(--line);background:rgba(255,255,255,.025);font-size:11.5px;color:var(--ink)}
.slot-icon,.reward-icon{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:9px;border:1px solid color-mix(in srgb,var(--accent) 32%,transparent);background:color-mix(in srgb,var(--accent) 10%,transparent);color:var(--accent);flex:none}
.reward-icon{border-color:color-mix(in srgb,var(--accent2) 34%,transparent);background:color-mix(in srgb,var(--accent2) 10%,transparent);color:var(--accent2)}
.note{color:var(--muted);font-size:11px;line-height:1.6}
@media (min-width:1040px){
  .briefing{grid-template-columns:minmax(0,1.15fr) minmax(280px,.75fr) minmax(250px,.65fr);gap:16px;padding:16px}
  .side{position:sticky;top:76px;max-height:calc(100dvh - 92px);overflow:auto}
}
@media (max-width:640px){
  .topbar{padding:10px 12px}
  .mission-chip{max-width:60%}
  .briefing{padding:10px;gap:12px}
  .map-head h2{font-size:21px}
  .panel{padding:12px}
}
`;

  const script = `
(function(){
  var PHASES = ${JSON.stringify(
    PHASES.map((phase) => ({
      id: phase.id,
      brief: isFa ? phase.briefFa : phase.briefEn,
      steps: phase.steps.map(([en, fa]) => (isFa ? fa : en)),
    })),
  )};
  var tabs = Array.prototype.slice.call(document.querySelectorAll('.phase-tab'));
  var markers = Array.prototype.slice.call(document.querySelectorAll('.marker'));
  var objectives = Array.prototype.slice.call(document.querySelectorAll('.objective'));
  var brief = document.querySelector('[data-phase-brief]');
  var steps = document.querySelector('[data-steps]');
  var CHECK = ${JSON.stringify(icon('check'))};

  function selectPhase(id) {
    var phase = PHASES[0];
    PHASES.forEach(function(entry) { if (entry.id === id) phase = entry; });
    tabs.forEach(function(tab) {
      var on = tab.getAttribute('data-phase') === id;
      tab.classList.toggle('is-active', on);
      tab.setAttribute('aria-pressed', String(on));
    });
    markers.forEach(function(marker) {
      var on = marker.getAttribute('data-marker') === id;
      marker.classList.toggle('is-active', on);
      marker.setAttribute('aria-pressed', String(on));
    });
    if (brief) brief.textContent = phase.brief;
    if (steps) {
      steps.innerHTML = '';
      phase.steps.forEach(function(text, index) {
        var li = document.createElement('li');
        li.innerHTML = '<span class="step-index">0' + (index + 1) + '</span><span>' + text + '</span>';
        steps.appendChild(li);
      });
    }
  }

  tabs.forEach(function(tab) {
    tab.addEventListener('click', function() { selectPhase(tab.getAttribute('data-phase')); });
  });
  markers.forEach(function(marker) {
    marker.addEventListener('click', function() { selectPhase(marker.getAttribute('data-marker')); });
  });
  objectives.forEach(function(objective) {
    objective.addEventListener('click', function() {
      var on = objective.getAttribute('aria-pressed') !== 'true';
      objective.setAttribute('aria-pressed', String(on));
      objective.classList.toggle('is-done', on);
      var check = objective.querySelector('.check');
      if (check) check.innerHTML = on ? CHECK : '';
    });
  });
  selectPhase(PHASES[0].id);
})();
`;

  return { palette: PALETTE, output: { body, css, script } };
}
