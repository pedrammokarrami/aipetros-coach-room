/**
 * Counter-Strike tactical map interface.
 *
 * The map, callouts and utility lineups are drawn here; the aim plan, the
 * sensitivity recommendation and the crosshair config come from the original
 * `services/gaming/cs2-coach-service.js` (vendored), fed with demo-mode
 * knowledge that is labelled in the interface as locally composed data.
 */
import type { CreationPlan } from '../classify';
import type { DesignSystem, Palette, SceneOutput } from '../core';
import { esc, icon, pick } from '../core';
import {
  buildDailyPlan,
  crosshairConfig,
  recommendSensitivity,
} from '../../generator/vendor/src/services/gaming/cs2-coach-service.js';

export interface SceneResult {
  palette: Palette;
  output: SceneOutput;
}

const PALETTE: Palette = {
  bg: '#060a08',
  surface: '#0c1310',
  surface2: '#13201a',
  ink: '#eafff0',
  muted: '#8caa9a',
  accent: '#c8ff3d',
  accent2: '#38bdf8',
  line: 'rgba(255,255,255,.1)',
};

const CALLOUTS: Array<{ id: string; en: string; fa: string; x: number; y: number; site?: 'A' | 'B' }> = [
  { id: 'a-site', en: 'A Site', fa: 'سایت A', x: 80, y: 19, site: 'A' },
  { id: 'b-site', en: 'B Site', fa: 'سایت B', x: 20, y: 17, site: 'B' },
  { id: 'ct-spawn', en: 'CT Spawn', fa: 'اسپاون CT', x: 50, y: 8 },
  { id: 't-spawn', en: 'T Spawn', fa: 'اسپاون T', x: 50, y: 92 },
  { id: 'mid', en: 'Mid', fa: 'مید', x: 50, y: 45 },
  { id: 'palace', en: 'Palace', fa: 'پالاس', x: 88, y: 29 },
  { id: 'apartments', en: 'Apartments', fa: 'آپارتمان‌ها', x: 15, y: 48 },
  { id: 'ramp', en: 'Ramp', fa: 'رمپ', x: 65, y: 42 },
  { id: 'connector', en: 'Connector', fa: 'کانکتور', x: 66, y: 28 },
  { id: 'jungle', en: 'Jungle', fa: 'جنگل', x: 84, y: 67 },
  { id: 'stairs', en: 'Stairs', fa: 'پله‌ها', x: 27, y: 38 },
  { id: 'window', en: 'Window', fa: 'پنجره', x: 54, y: 24 },
  { id: 'short', en: 'Short', fa: 'شورت', x: 67, y: 73 },
  { id: 'catwalk', en: 'Catwalk', fa: 'کت‌واک', x: 38, y: 43 },
];

const UTILITIES: Array<{ id: string; en: string; fa: string; color: string; icon: string }> = [
  { id: 'smoke', en: 'Smoke', fa: 'دود', color: '#9aa3ad', icon: 'layers' },
  { id: 'flash', en: 'Flash', fa: 'فلش', color: '#f8fafc', icon: 'bolt' },
  { id: 'molotov', en: 'Molotov', fa: 'مولوتوف', color: '#ff8a2a', icon: 'flame' },
  { id: 'he', en: 'HE Grenade', fa: 'نارنجک HE', color: '#ff3b30', icon: 'target' },
];

function mapSvg(): string {
  return `<svg class="map-art" viewBox="0 0 600 700" preserveAspectRatio="none" aria-hidden="true">
  <defs>
    <pattern id="grid" width="30" height="30" patternUnits="userSpaceOnUse">
      <path d="M30 0H0V30" fill="none" stroke="rgba(200,255,61,.07)" stroke-width="1"/>
    </pattern>
    <linearGradient id="siteA" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff8a2a" stop-opacity=".26"/><stop offset="1" stop-color="#ff8a2a" stop-opacity=".08"/></linearGradient>
    <linearGradient id="siteB" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffb020" stop-opacity=".24"/><stop offset="1" stop-color="#ffb020" stop-opacity=".06"/></linearGradient>
  </defs>
  <rect width="600" height="700" fill="#0a120f"/>
  <rect width="600" height="700" fill="url(#grid)"/>
  <g fill="none" stroke="#16261d" stroke-linecap="round">
    <path d="M300 90v510" stroke-width="74"/>
    <path d="M300 340H100v-180" stroke-width="52"/>
    <path d="M300 380h200v-190" stroke-width="52"/>
    <path d="M300 480H140v-160" stroke-width="46"/>
    <path d="M300 500h170v120" stroke-width="46"/>
    <path d="M300 250H120" stroke-width="42"/>
    <path d="M300 270h170" stroke-width="42"/>
  </g>
  <g fill="#0f1b15" stroke="rgba(200,255,61,.2)" stroke-width="2">
    <rect x="56" y="62" width="150" height="130" rx="10" fill="url(#siteB)"/>
    <rect x="400" y="72" width="150" height="130" rx="10" fill="url(#siteA)"/>
    <rect x="235" y="28" width="130" height="76" rx="10"/>
    <rect x="235" y="596" width="130" height="76" rx="10"/>
    <rect x="240" y="230" width="120" height="190" rx="8"/>
    <rect x="40" y="236" width="112" height="220" rx="10"/>
    <rect x="450" y="222" width="112" height="196" rx="10"/>
    <rect x="362" y="256" width="64" height="92" rx="8"/>
    <rect x="372" y="188" width="46" height="56" rx="8"/>
    <rect x="452" y="430" width="112" height="122" rx="10"/>
    <rect x="146" y="236" width="58" height="76" rx="8"/>
    <rect x="292" y="158" width="56" height="52" rx="8"/>
    <rect x="364" y="472" width="56" height="96" rx="8"/>
  </g>
  <g font-family="IBM Plex Mono, monospace" font-size="15" font-weight="700" fill="rgba(255,255,255,.5)" text-anchor="middle">
    <text x="476" y="150" fill="#ffb36b">A</text>
    <text x="131" y="140" fill="#ffd166">B</text>
  </g>
  <path class="throw-line" data-throw-line d="M300 620 L300 480" fill="none" stroke="#c8ff3d" stroke-width="3.4" stroke-linecap="round" stroke-dasharray="9 8" opacity=".9"/>
</svg>`;
}

function utilityLineup(utility: string, target: string, isFa: boolean): string[] {
  const utilityLabel = UTILITIES.find((u) => u.id === utility)?.[isFa ? 'fa' : 'en'] ?? utility;
  return [
    pick(isFa, 'Stand at T Spawn and face the map centre.', 'در اسپاون T بایست و رو به مرکز نقشه باش.'),
    pick(isFa, `Line the crosshair on the ${target} callout and hold ${utilityLabel}.`, `نشانه را روی کال‌اوت ${target} بگیر و ${utilityLabel} را نگه دار.`),
    pick(isFa, 'Step out and release — the smoke lands on the target mark.', 'قدم بگذار بیرون و رها کن — دود روی نشانهٔ هدف می‌نشیند.'),
  ];
}

export function renderTacticalMap(plan: CreationPlan, _design: DesignSystem): SceneResult {
  const { isFa, request, seed } = plan;
  const t = (en: string, fa: string) => (isFa ? fa : en);

  // Demo-mode knowledge for the original cs2-coach-service: locally composed,
  // labelled as such in the interface. No network call is made.
  const knowledge = {
    available: true,
    yawDegreesPerCount: 0.022,
    domains: [
      { id: 'clicking', label: t('Clicking', 'کلیک‌کردن'), weight: 1.2, good: t('Precision on single taps', 'دقت روی تک‌شلیک‌ها'), drillIds: ['tile', 'spray'] },
      { id: 'tracking', label: t('Tracking', 'ردگیری'), weight: 1.1, good: t('Keep the crosshair on a moving target', 'نگه داشتن نشانه روی هدف متحرک'), drillIds: ['trackshot'] },
      { id: 'movement', label: t('Counter-strafe', 'ضدچرخش حرکت'), weight: 1, good: t('Stop before you shoot', 'قبل از شلیک بایست'), drillIds: ['strafe'] },
    ],
    roles: [
      { id: 'rifler', label: t('Rifler', 'تفنگ‌دار'), cm360: [40, 56], note: t('Entry rifler range', 'محدودهٔ تفنگ‌دار ورودی') },
      { id: 'awper', label: t('AWPer', 'اسنایپر'), cm360: [28, 40], note: t('Scoped precision range', 'محدودهٔ دقت اسکوپ') },
    ],
    drills: [
      { id: 'warmup', name: t('Range warm-up', 'گرم‌کردن رِنج'), minutes: 5, warmup: true },
      { id: 'tile', name: t('Tile click grid', 'شبکهٔ کلیک کاشی'), minutes: 8 },
      { id: 'spray', name: t('Spray control', 'کنترل اسپری'), minutes: 7 },
      { id: 'strafe', name: t('Counter-strafe stops', 'توقف ضدچرخش'), minutes: 6 },
      { id: 'trackshot', name: t('Tracking bots', 'ربات‌های ردگیری'), minutes: 6 },
    ],
    crosshairs: {
      static: {
        label: t('Static', 'ثابت'),
        commands: ['cl_crosshairstyle 4', 'cl_crosshairsize 2', 'cl_crosshairgap -1', 'cl_crosshaircolor 4', 'cl_crosshairalpha 220', 'cl_crosshairdot 0'],
      },
    },
  };

  let planResult: any = null;
  try {
    planResult = (buildDailyPlan as unknown as (args: Record<string, unknown>) => unknown)({
      ratings: { clicking: 4, tracking: 2, movement: 3 },
      minutes: 30,
      knowledge,
    });
  } catch {
    planResult = null;
  }
  let sensitivity: any = null;
  try {
    sensitivity = (recommendSensitivity as unknown as (args: Record<string, unknown>) => unknown)({
      roleId: 'rifler',
      dpi: 800,
      knowledge,
    });
  } catch {
    sensitivity = null;
  }
  let crosshair: any = null;
  try {
    crosshair = (
      crosshairConfig as unknown as (styleId: string, args: Record<string, unknown>) => unknown
    )('static', {
      knowledge,
    });
  } catch {
    crosshair = null;
  }

  const planRows = Array.isArray(planResult?.plan) && planResult.plan.length
    ? planResult.plan
        .map(
          (entry: any, index: number) =>
            `<li class="aim-step"><span class="step-index">${String(index + 1).padStart(2, '0')}</span><div><strong>${esc(entry.label ?? '')}</strong><p>${esc(entry.why ?? '')}</p></div><span class="step-min">${esc(String(entry.minutes ?? 0))}′</span></li>`,
        )
        .join('')
    : `<li class="aim-step"><span class="step-index">01</span><div><strong>${esc(t('Aim plan', 'برنامهٔ نشانه‌گیری'))}</strong><p>${esc(t('Demo-mode plan is composed locally.', 'برنامهٔ حالت نمایشی به‌صورت محلی ساخته شده است.'))}</p></div><span class="step-min">30′</span></li>`;

  const sensTarget = sensitivity?.available ? `${sensitivity.cm360Target} cm/360` : '48 cm/360';
  const sensValue = sensitivity?.available ? String(sensitivity.sensitivity) : '1.08';
  const sensEdpi = sensitivity?.available ? String(sensitivity.edpi) : '864';
  const crossConfig = crosshair?.config || 'cl_crosshairstyle 4; cl_crosshairsize 2';

  const calloutButtons = CALLOUTS.map(
    (callout, i) =>
      `<button type="button" class="pin${callout.site ? ' pin--site' : ''}${i === 0 ? ' is-active' : ''}" style="left:${callout.x}%;top:${callout.y}%" data-callout="${callout.id}" aria-pressed="${i === 0}" aria-label="${esc(isFa ? callout.fa : callout.en)}"><span class="pin-dot">${callout.site ? esc(callout.site) : ''}</span><span class="pin-label">${esc(isFa ? callout.fa : callout.en)}</span></button>`,
  ).join('');

  const utilityButtons = UTILITIES.map(
    (utility, i) =>
      `<button type="button" class="utility${i === 0 ? ' is-active' : ''}" style="--utility:${utility.color}" data-utility="${utility.id}" aria-pressed="${i === 0}">${icon(utility.icon)}<span>${esc(isFa ? utility.fa : utility.en)}</span></button>`,
  ).join('');

  const initialTarget = CALLOUTS[0];
  const initialTargetLabel = isFa ? initialTarget.fa : initialTarget.en;
  const steps = utilityLineup('smoke', initialTargetLabel, isFa)
    .map(
      (step, index) =>
        `<li class="lineup-step"><span class="step-index">${String(index + 1).padStart(2, '0')}</span><span>${esc(step)}</span></li>`,
    )
    .join('');

  const body = `<div class="app">
  <h1 class="sr-only">${esc(request)}</h1>
  <header class="topbar">
    <div class="brand"><span class="mark">${icon('crosshair')}</span><div><strong>TACTICAL MAP</strong><small>${esc(t('Counter-Strike-inspired utility board', 'تختهٔ ابزار الهام‌گرفته از Counter-Strike'))}</small></div></div>
    <div class="map-tabs" role="group" aria-label="${esc(t('Map', 'نقشه'))}"><span class="map-tab is-active">MIRAGE</span><span class="map-tab">INFERNO</span><span class="map-tab">ANUBIS</span></div>
    <div class="round-chip">${icon('clock')}<span>${esc(t('Round 1:35', 'راند ۱:۳۵'))}</span></div>
  </header>

  <div class="board">
    <main class="map-stage">
      <div class="map-wrap" data-testid="tactical-map">
        ${mapSvg()}
        ${calloutButtons}
        <span class="utility-dot" data-utility-dot aria-hidden="true"></span>
      </div>
      <div class="map-legend">
        <span><i class="dot-a"></i>${esc(t('Bomb site', 'سایت بمب'))}</span>
        <span><i class="dot-callout"></i>${esc(t('Callout', 'کال‌اوت'))}</span>
        <span><i class="dot-line"></i>${esc(t('Lineup path', 'مسیر پرتاب'))}</span>
        <span class="legend-note">${esc(t('Locally composed demo map', 'نقشهٔ نمایشی ساخت محلی'))}</span>
      </div>
    </main>

    <aside class="side">
      <section class="panel lineup-panel">
        <div class="panel-head"><span class="eyebrow">${esc(t('Utility', 'ابزار'))}</span><h2>${esc(t('Lineups', 'پرتاب‌ها'))}</h2></div>
        <div class="utilities" role="group" aria-label="${esc(t('Utility type', 'نوع ابزار'))}">${utilityButtons}</div>
        <div class="target-row"><span>${esc(t('Target', 'هدف'))}</span><strong data-target-label>${esc(initialTargetLabel)}</strong></div>
        <ol class="lineup-steps" data-lineup-steps>${steps}</ol>
        <button type="button" class="btn btn--primary" data-play-lineup>${icon('play')}<span>${esc(t('Play lineup', 'پخش پرتاب'))}</span></button>
      </section>

      <section class="panel">
        <div class="panel-head"><span class="eyebrow">${esc(t('Aim coach', 'مربی نشانه‌گیری'))}</span><h2>${esc(t('30-minute plan', 'برنامهٔ ۳۰ دقیقه‌ای'))}</h2></div>
        <ol class="aim-plan">${planRows}</ol>
        <p class="panel-note">${esc(t('Composed with the cs2-coach-service demo knowledge.', 'با دانش نمایشی cs2-coach-service ساخته شده است.'))}</p>
      </section>

      <section class="panel">
        <div class="panel-head"><span class="eyebrow">${esc(t('Settings', 'تنظیمات'))}</span><h2>${esc(t('Sensitivity & crosshair', 'حساسیت و نشانه'))}</h2></div>
        <div class="mini-grid">
          <div class="mini"><span>DPI</span><strong>800</strong></div>
          <div class="mini"><span>cm/360</span><strong>${esc(sensTarget)}</strong></div>
          <div class="mini"><span>${esc(t('Sensitivity', 'حساسیت'))}</span><strong>${esc(sensValue)}</strong></div>
          <div class="mini"><span>eDPI</span><strong>${esc(sensEdpi)}</strong></div>
        </div>
        <div class="config-box"><span class="eyebrow">${esc(t('Crosshair config', 'تنظیمات نشانه'))}</span><code data-crosshair>${esc(crossConfig)}</code></div>
      </section>
    </aside>
  </div>
</div>`;

  const css = `
.app{display:flex;flex-direction:column;min-height:100dvh;background:radial-gradient(100% 70% at 50% 0%,#0d1f16 0%,var(--bg) 60%)}
.topbar{display:flex;align-items:center;flex-wrap:wrap;gap:12px;padding:12px 16px;border-bottom:1px solid var(--line);background:rgba(6,10,8,.78);backdrop-filter:blur(14px);position:sticky;top:0;z-index:30}
.brand{display:flex;align-items:center;gap:10px;min-width:0}
.brand strong{display:block;font-family:var(--display);font-size:17px;letter-spacing:.16em}
.brand small{display:block;color:var(--muted);font-size:9.5px;letter-spacing:.13em;text-transform:uppercase}
.map-tabs{display:flex;gap:4px;margin-inline:auto;padding:4px;border-radius:999px;border:1px solid var(--line);background:rgba(255,255,255,.03)}
.map-tab{padding:5px 11px;border-radius:999px;font-family:var(--mono);font-size:10px;font-weight:700;letter-spacing:.1em;color:var(--muted)}
.map-tab.is-active{background:color-mix(in srgb,var(--accent) 16%,transparent);color:var(--accent)}
.round-chip{display:inline-flex;align-items:center;gap:6px;color:var(--muted);font-family:var(--mono);font-size:11px;font-weight:700;margin-inline-start:auto}
.board{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;padding:14px;max-width:1400px;margin:0 auto;flex:1;width:100%;align-items:start}
.map-stage{display:flex;flex-direction:column;align-items:center;gap:10px;min-width:0}
.map-wrap{position:relative;width:min(100%,580px);aspect-ratio:600/700;border-radius:22px;overflow:hidden;border:1px solid color-mix(in srgb,var(--accent) 26%,transparent);box-shadow:0 32px 80px rgba(0,0,0,.55),0 0 48px color-mix(in srgb,var(--accent) 10%,transparent)}
.map-art{position:absolute;inset:0;width:100%;height:100%;display:block}
.pin{position:absolute;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;gap:2px;border:0;background:transparent;padding:0;z-index:3;transition:transform .2s var(--ease)}
.pin:hover{transform:translate(-50%,-50%) scale(1.08);z-index:5}
.pin-dot{display:flex;align-items:center;justify-content:center;width:16px;height:16px;border-radius:50%;border:1.5px solid var(--accent);background:rgba(6,14,10,.85);color:var(--accent);font-family:var(--mono);font-size:8px;font-weight:800;box-shadow:0 0 10px color-mix(in srgb,var(--accent) 40%,transparent)}
.pin--site .pin-dot{width:22px;height:22px;border-color:var(--accent2);color:var(--accent2);box-shadow:0 0 14px color-mix(in srgb,var(--accent2) 55%,transparent)}
.pin-label{padding:1px 5px;border-radius:5px;background:rgba(4,9,7,.82);border:1px solid rgba(255,255,255,.1);color:#dfffe9;font-family:var(--mono);font-size:8px;font-weight:600;white-space:nowrap}
.pin.is-active{z-index:6}
.pin.is-active .pin-dot{background:var(--accent);color:#06140b;box-shadow:0 0 0 4px color-mix(in srgb,var(--accent) 26%,transparent),0 0 22px color-mix(in srgb,var(--accent) 60%,transparent)}
.pin.is-active .pin-label{border-color:color-mix(in srgb,var(--accent) 55%,transparent);color:var(--accent)}
.utility-dot{position:absolute;width:12px;height:12px;border-radius:50%;background:var(--utility,#9aa3ad);box-shadow:0 0 14px var(--utility,#9aa3ad);transform:translate(-50%,-50%);left:50%;top:92%;opacity:0;z-index:4;pointer-events:none}
.utility-dot.is-live{opacity:1;transition:left .95s cubic-bezier(.3,.9,.4,1),top .95s cubic-bezier(.3,.9,.4,1)}
.map-legend{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:14px;color:var(--muted);font-size:10.5px}
.map-legend span{display:inline-flex;align-items:center;gap:5px}
.map-legend i{width:8px;height:8px;border-radius:50%;display:inline-block}
.dot-a{background:var(--accent2)}
.dot-callout{background:var(--accent)}
.dot-line{background:var(--accent);border-radius:2px !important}
.legend-note{opacity:.7}
.side{display:flex;flex-direction:column;gap:12px;min-width:0}
.panel{padding:14px;border-radius:20px;border:1px solid var(--line);background:linear-gradient(160deg,rgba(13,21,17,.92),rgba(5,9,7,.96));box-shadow:0 18px 46px rgba(0,0,0,.35)}
.panel-head{margin-bottom:12px}
.eyebrow{display:block;font-size:9px;font-weight:700;letter-spacing:.22em;text-transform:uppercase;color:var(--accent);margin-bottom:3px}
h2{font-family:var(--display);font-size:22px;line-height:1.1}
.utilities{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;margin-bottom:12px}
.utility{display:flex;align-items:center;gap:7px;padding:9px 10px;border-radius:12px;border:1px solid var(--line);background:rgba(255,255,255,.03);font-size:11.5px;font-weight:700;color:var(--muted)}
.utility .ic{width:16px;height:16px;color:var(--utility)}
.utility.is-active{border-color:var(--utility);color:var(--ink);background:color-mix(in srgb,var(--utility) 12%,transparent);box-shadow:0 0 18px color-mix(in srgb,var(--utility) 20%,transparent)}
.target-row{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:9px 12px;border-radius:12px;border:1px solid var(--line);background:rgba(255,255,255,.03);font-size:11px;color:var(--muted);margin-bottom:10px}
.target-row strong{color:var(--accent);font-family:var(--mono);font-size:11px}
.lineup-steps,.aim-plan{display:flex;flex-direction:column;gap:8px;margin:0 0 12px;padding:0;list-style:none}
.lineup-step,.aim-step{display:flex;align-items:flex-start;gap:9px;padding:9px 10px;border-radius:12px;border:1px solid var(--line);background:rgba(255,255,255,.025);font-size:11.5px;color:var(--muted);line-height:1.5}
.step-index{font-family:var(--mono);font-size:10px;font-weight:700;color:var(--accent);padding-top:1px}
.aim-step div{flex:1;min-width:0}
.aim-step strong{display:block;font-size:11.5px;color:var(--ink);font-weight:700}
.aim-step p{margin-top:2px;font-size:10.5px;color:var(--muted)}
.step-min{font-family:var(--mono);font-size:10px;color:var(--accent);white-space:nowrap}
.panel-note{font-size:10px;color:var(--muted);opacity:.8;line-height:1.5}
.mini-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-bottom:12px}
.mini{padding:10px 12px;border-radius:12px;border:1px solid var(--line);background:rgba(255,255,255,.03)}
.mini span{display:block;font-size:9px;letter-spacing:.14em;text-transform:uppercase;color:var(--muted);margin-bottom:3px}
.mini strong{font-family:var(--mono);font-size:13px;color:var(--ink)}
.config-box{padding:11px 12px;border-radius:12px;border:1px solid var(--line);background:rgba(0,0,0,.35)}
.config-box code{display:block;font-family:var(--mono);font-size:10px;line-height:1.6;color:var(--accent);word-break:break-word;white-space:pre-wrap}
@media (min-width:960px){
  .board{grid-template-columns:minmax(0,1.25fr) minmax(330px,.8fr);gap:16px}
  .side{position:sticky;top:76px;max-height:calc(100dvh - 90px);overflow:auto}
  .map-wrap{width:min(100%,600px,calc((100dvh - 130px) * 0.857))}
}
@media (max-width:640px){
  .topbar{padding:10px 12px}
  .map-tabs{order:3;width:100%;justify-content:center;margin-inline:0}
  .round-chip{margin-inline-start:0}
  .board{padding:10px;gap:12px}
  .pin-label{font-size:7px;padding:1px 4px}
}
`;

  const script = `
(function(){
  var CALLOUTS = ${JSON.stringify(
    CALLOUTS.map((c) => ({
      id: c.id,
      label: isFa ? c.fa : c.en,
      x: c.x,
      y: c.y,
      site: c.site || '',
    })),
  )};
  var UTILITIES = ${JSON.stringify(UTILITIES.map((u) => ({ id: u.id, label: isFa ? u.fa : u.en, color: u.color })))};
  var COPY = ${JSON.stringify({
    steps: [
      [pick(isFa, 'Stand at T Spawn and face the map centre.', 'در اسپاون T بایست و رو به مرکز نقشه باش.'), pick(isFa, 'Hold the utility from the spawn.', 'ابزار را از اسپاون نگه دار.')],
      [pick(isFa, 'Line the crosshair on the callout.', 'نشانه را روی کال‌اوت بگیر.'), pick(isFa, 'Aim at the target mark.', 'روی نشانهٔ هدف نشانه‌گیری کن.')],
      [pick(isFa, 'Step out and release.', 'قدم بگذار بیرون و رها کن.'), pick(isFa, 'The utility lands on the mark.', 'ابزار روی نشانه می‌نشیند.')],
    ],
  })};

  var state = { callout: CALLOUTS[0].id, utility: 'smoke' };
  var pins = Array.prototype.slice.call(document.querySelectorAll('[data-callout]'));
  var utilities = Array.prototype.slice.call(document.querySelectorAll('[data-utility]'));
  var steps = document.querySelector('[data-lineup-steps]');
  var targetLabel = document.querySelector('[data-target-label]');
  var line = document.querySelector('[data-throw-line]');
  var dot = document.querySelector('[data-utility-dot]');
  var map = document.querySelector('.map-wrap');

  function callout() {
    for (var i = 0; i < CALLOUTS.length; i++) if (CALLOUTS[i].id === state.callout) return CALLOUTS[i];
    return CALLOUTS[0];
  }
  function utility() {
    for (var i = 0; i < UTILITIES.length; i++) if (UTILITIES[i].id === state.utility) return UTILITIES[i];
    return UTILITIES[0];
  }
  function renderSteps() {
    var c = callout();
    var u = utility();
    if (targetLabel) targetLabel.textContent = c.label;
    if (steps) {
      var html = '';
      var texts = [
        COPY.steps[0][0],
        COPY.steps[1][0].replace('callout', c.label).replace('کال‌اوت', c.label),
        COPY.steps[2][0] + ' ' + u.label
      ];
      for (var i = 0; i < texts.length; i++) {
        html += '<li class="lineup-step"><span class="step-index">0' + (i + 1) + '</span><span>' + texts[i] + '</span></li>';
      }
      steps.innerHTML = html;
    }
    if (dot) {
      dot.style.setProperty('--utility', u.color);
      dot.style.left = '50%';
      dot.style.top = '92%';
      dot.classList.remove('is-live');
    }
  }
  function aimLine() {
    var c = callout();
    if (!line) return;
    var x = (c.x / 100) * 600;
    var y = (c.y / 100) * 700;
    line.setAttribute('d', 'M300 620 Q ' + (300 + (x - 300) * 0.2) + ' ' + (620 + (y - 620) * 0.65) + ' ' + x + ' ' + y);
  }
  function selectCallout(id) {
    state.callout = id;
    pins.forEach(function(pin) {
      var on = pin.getAttribute('data-callout') === id;
      pin.classList.toggle('is-active', on);
      pin.setAttribute('aria-pressed', String(on));
    });
    aimLine();
    renderSteps();
  }
  function selectUtility(id) {
    state.utility = id;
    utilities.forEach(function(button) {
      var on = button.getAttribute('data-utility') === id;
      button.classList.toggle('is-active', on);
      button.setAttribute('aria-pressed', String(on));
    });
    renderSteps();
  }
  function play() {
    var c = callout();
    var u = utility();
    if (!dot || !map) return;
    dot.style.transition = 'none';
    dot.style.left = '50%';
    dot.style.top = '92%';
    dot.classList.add('is-live');
    dot.style.setProperty('--utility', u.color);
    void dot.offsetWidth;
    dot.style.transition = '';
    dot.style.left = c.x + '%';
    dot.style.top = c.y + '%';
    window.setTimeout(function() {
      if (dot) dot.classList.remove('is-live');
    }, 1300);
  }

  pins.forEach(function(pin) {
    pin.addEventListener('click', function() { selectCallout(pin.getAttribute('data-callout')); });
  });
  utilities.forEach(function(button) {
    button.addEventListener('click', function() { selectUtility(button.getAttribute('data-utility')); });
  });
  document.querySelectorAll('[data-play-lineup]').forEach(function(button) {
    button.addEventListener('click', play);
  });

  aimLine();
  renderSteps();
})();
`;

  return { palette: PALETTE, output: { body, css, script } };
}
