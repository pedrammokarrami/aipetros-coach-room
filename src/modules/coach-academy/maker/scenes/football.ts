/**
 * Football tactics editor — the FIFA-inspired tactics board.
 *
 * The pitch, the eleven positions, the formation patterns and the player
 * instructions are drawn here from the request; the block shapes follow the
 * original UIX Maker `Diagram` component (surface: pitch, patterns with
 * moves and passes) from Aipetros-ui-generetor.
 */
import type { CreationPlan } from '../classify';
import type { DesignSystem, Palette, SceneOutput } from '../core';
import { esc, icon, pick } from '../core';

export interface SceneResult {
  palette: Palette;
  output: SceneOutput;
}

const PALETTE: Palette = {
  bg: '#04100a',
  surface: '#091b11',
  surface2: '#0e2719',
  ink: '#f2fbf5',
  muted: '#8fb3a0',
  accent: '#3ee07f',
  accent2: '#ff8a2a',
  line: 'rgba(255,255,255,.1)',
};

interface Slot {
  x: number;
  y: number;
  pos: string;
}

const FORMATIONS: Array<{ id: string; name: [string, string]; style: [string, string]; slots: Slot[] }> = [
  {
    id: '4-3-3',
    name: ['4-3-3', '۴-۳-۳'],
    style: ['Balanced · Wide wingers', 'متعادل · وینگرهای باز'],
    slots: [
      { x: 50, y: 92, pos: 'GK' },
      { x: 14, y: 74, pos: 'LB' },
      { x: 36, y: 79, pos: 'CB' },
      { x: 64, y: 79, pos: 'CB' },
      { x: 86, y: 74, pos: 'RB' },
      { x: 28, y: 56, pos: 'CM' },
      { x: 50, y: 62, pos: 'DM' },
      { x: 72, y: 56, pos: 'CM' },
      { x: 16, y: 30, pos: 'LW' },
      { x: 50, y: 21, pos: 'ST' },
      { x: 84, y: 30, pos: 'RW' },
    ],
  },
  {
    id: '4-4-2',
    name: ['4-4-2', '۴-۴-۲'],
    style: ['Compact · Two banks of four', 'فشرده · دو خط چهارنفره'],
    slots: [
      { x: 50, y: 92, pos: 'GK' },
      { x: 13, y: 74, pos: 'LB' },
      { x: 36, y: 79, pos: 'CB' },
      { x: 64, y: 79, pos: 'CB' },
      { x: 87, y: 74, pos: 'RB' },
      { x: 13, y: 50, pos: 'LM' },
      { x: 38, y: 56, pos: 'CM' },
      { x: 62, y: 56, pos: 'CM' },
      { x: 87, y: 50, pos: 'RM' },
      { x: 40, y: 23, pos: 'ST' },
      { x: 60, y: 23, pos: 'ST' },
    ],
  },
  {
    id: '3-5-2',
    name: ['3-5-2', '۳-۵-۲'],
    style: ['Wing-backs · Tight middle', 'وینگ‌بک‌ها · میانهٔ فشرده'],
    slots: [
      { x: 50, y: 92, pos: 'GK' },
      { x: 24, y: 80, pos: 'CB' },
      { x: 50, y: 82, pos: 'CB' },
      { x: 76, y: 80, pos: 'CB' },
      { x: 9, y: 58, pos: 'LWB' },
      { x: 32, y: 58, pos: 'CM' },
      { x: 50, y: 62, pos: 'DM' },
      { x: 68, y: 58, pos: 'CM' },
      { x: 91, y: 58, pos: 'RWB' },
      { x: 40, y: 23, pos: 'ST' },
      { x: 60, y: 23, pos: 'ST' },
    ],
  },
  {
    id: '4-2-3-1',
    name: ['4-2-3-1', '۴-۲-۳-۱'],
    style: ['Control · Creative number ten', 'کنترل · شمارهٔ ده خلاق'],
    slots: [
      { x: 50, y: 92, pos: 'GK' },
      { x: 13, y: 74, pos: 'LB' },
      { x: 36, y: 79, pos: 'CB' },
      { x: 64, y: 79, pos: 'CB' },
      { x: 87, y: 74, pos: 'RB' },
      { x: 36, y: 62, pos: 'DM' },
      { x: 64, y: 62, pos: 'DM' },
      { x: 15, y: 40, pos: 'LW' },
      { x: 50, y: 42, pos: 'AM' },
      { x: 85, y: 40, pos: 'RW' },
      { x: 50, y: 20, pos: 'ST' },
    ],
  },
];

const PLAYERS = [
  { n: 'A. Rivera', num: 1, r: 84 },
  { n: 'M. Sato', num: 2, r: 81 },
  { n: 'L. Novak', num: 3, r: 83 },
  { n: 'D. Okafor', num: 4, r: 82 },
  { n: 'S. Haddad', num: 5, r: 79 },
  { n: 'J. Lindqvist', num: 6, r: 85 },
  { n: 'R. Silva', num: 7, r: 80 },
  { n: 'K. Mensah', num: 8, r: 86 },
  { n: 'T. Ivanov', num: 9, r: 88 },
  { n: 'N. Costa', num: 10, r: 89 },
  { n: 'E. Tanaka', num: 11, r: 87 },
];

const POS_ROLES: Record<string, [string, string]> = {
  GK: ['Goalkeeper · Sweeper keeper', 'دروازه‌بان · دروازه‌بان آزاد'],
  LB: ['Left-back · Join attacks', 'مدافع چپ · پیوستن به حمله'],
  RB: ['Right-back · Overlap', 'مدافع راست · هم‌پوشانی'],
  CB: ['Centre-back · Step up', 'مدافع میانی · جلو آمدن'],
  CM: ['Central midfielder · Box to box', 'هافبک میانی · دوطرفه'],
  DM: ['Defensive midfielder · Screen the back line', 'هافبک دفاعی · پوشش خط دفاع'],
  LM: ['Left midfielder · Hold width', 'هافبک چپ · حفظ عرض'],
  RM: ['Right midfielder · Hold width', 'هافبک راست · حفظ عرض'],
  LWB: ['Left wing-back · Sprint the flank', 'وینگ‌بک چپ · دویدن در جناح'],
  RWB: ['Right wing-back · Sprint the flank', 'وینگ‌بک راست · دویدن در جناح'],
  LW: ['Left winger · Cut inside', 'وینگر چپ · حرکت به داخل'],
  RW: ['Right winger · Run in behind', 'وینگر راست · دویدن پشت مدافع'],
  ST: ['Striker · Stay central, press the centre-backs', 'مهاجم · مرکز بمان، مدافعان را پرس کن'],
  AM: ['Attacking midfielder · Find pockets', 'هافبک هجومی · پیدا کردن فضای بین خطوط'],
};

const ROLE_OPTIONS: Array<[string, string]> = [
  ['Stay wide', 'کنار بمان'],
  ['Cut inside', 'به داخل بچرخ'],
  ['Overlap', 'هم‌پوشانی'],
  ['Hold position', 'جای خود بمان'],
  ['Press high', 'پرس بالا'],
  ['Drop deep', 'عقب بیا'],
];

const ATTRS: Array<[string, string]> = [
  ['Pace', 'سرعت'],
  ['Shooting', 'شوت'],
  ['Passing', 'پاس'],
  ['Dribbling', 'دریبل'],
  ['Defending', 'دفاع'],
  ['Physical', 'قدرت بدنی'],
];

const INSTRUCTIONS: Array<[string, string]> = [
  ['Offside trap', 'تله آفساید'],
  ['Build from the back', 'ساخت از عقب'],
  ['Counter attack', 'ضدحمله'],
  ['High press', 'پرس بالا'],
];

function json(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

function pitchMarkings(): string {
  return `<svg class="pitch-lines" viewBox="0 0 400 580" preserveAspectRatio="none" aria-hidden="true">
  <defs>
    <pattern id="grass" width="40" height="40" patternUnits="userSpaceOnUse">
      <rect width="40" height="40" fill="#0c3a22"/>
      <rect width="20" height="40" fill="#0e4428"/>
    </pattern>
    <linearGradient id="pitchShade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffffff" stop-opacity=".08"/>
      <stop offset=".5" stop-color="#ffffff" stop-opacity="0"/>
      <stop offset="1" stop-color="#000000" stop-opacity=".24"/>
    </linearGradient>
  </defs>
  <rect width="400" height="580" fill="url(#grass)"/>
  <rect width="400" height="580" fill="url(#pitchShade)"/>
  <g fill="none" stroke="rgba(255,255,255,.72)" stroke-width="2.2" stroke-linecap="round">
    <rect x="20" y="20" width="360" height="540" rx="2"/>
    <path d="M20 290h360"/>
    <circle cx="200" cy="290" r="50"/>
    <circle cx="200" cy="290" r="3" fill="rgba(255,255,255,.8)" stroke="none"/>
    <rect x="120" y="20" width="160" height="82"/>
    <rect x="160" y="20" width="80" height="30"/>
    <path d="M148 102a52 52 0 0 0 104 0"/>
    <circle cx="200" cy="84" r="2.8" fill="rgba(255,255,255,.8)" stroke="none"/>
    <rect x="120" y="478" width="160" height="82"/>
    <rect x="160" y="530" width="80" height="30"/>
    <path d="M148 478a52 52 0 0 1 104 0"/>
    <circle cx="200" cy="496" r="2.8" fill="rgba(255,255,255,.8)" stroke="none"/>
    <path d="M174 14h52v10h-52z"/>
    <path d="M174 566h52v-10h-52z"/>
    <path d="M20 34a14 14 0 0 0 14-14"/>
    <path d="M380 34a14 14 0 0 1-14-14"/>
    <path d="M20 546a14 14 0 0 1 14 14"/>
    <path d="M380 546a14 14 0 0 0-14 14"/>
  </g>
</svg>`;
}

function playerButton(index: number, slot: Slot, player: (typeof PLAYERS)[number], selected: boolean, isFa: boolean): string {
  const role = POS_ROLES[slot.pos] ?? POS_ROLES.CM;
  return `<button type="button" class="player${selected ? ' is-selected' : ''}" data-player="${index}" style="left:${slot.x}%;top:${slot.y}%" aria-label="${esc(player.n)} · ${esc(slot.pos)} · ${esc(isFa ? role[1] : role[0])}" aria-pressed="${selected}">
  <span class="player-dot"><span class="player-num">${player.num}</span></span>
  <span class="player-pos">${esc(slot.pos)}</span>
</button>`;
}

export function renderFootball(plan: CreationPlan, design: DesignSystem): SceneResult {
  const { isFa, request, topic, seed } = plan;
  const formation = FORMATIONS[0];
  const p0 = PLAYERS[0];
  const p0Role = POS_ROLES[formation.slots[0].pos];

  const attrsHtml = ATTRS.map(([en, fa]) => {
    const label = isFa ? fa : en;
    return `<div class="attr"><span class="attr-label">${esc(label)}</span><div class="meter"><span style="width:72%"></span></div><span class="attr-value">72</span></div>`;
  }).join('');

  const formationChips = FORMATIONS.map((f, i) => `<button type="button" class="chip formation-chip" data-formation="${i}" aria-pressed="${i === 0}">${esc(isFa ? f.name[1] : f.name[0])}</button>`).join('');
  const instructionChips = INSTRUCTIONS.map(([en, fa], i) => `<button type="button" class="chip instruction-chip" data-instruction="${i}" aria-pressed="${i < 2}">${esc(isFa ? fa : en)}</button>`).join('');
  const roleOptions = ROLE_OPTIONS.map(([en, fa]) => `<option value="${esc(isFa ? fa : en)}">${esc(isFa ? fa : en)}</option>`).join('');

  const data = {
    formations: FORMATIONS.map((f) => ({
      name: isFa ? f.name[1] : f.name[0],
      style: isFa ? f.style[1] : f.style[0],
      slots: f.slots.map((s) => ({ x: s.x, y: s.y, pos: s.pos })),
    })),
    players: PLAYERS.map((p, i) => ({
      ...p,
      attrs: ATTRS.map((_, a) => 45 + ((p.r * 7 + i * 13 + a * 17) % 50)),
    })),
    roles: Object.fromEntries(Object.entries(POS_ROLES).map(([k, v]) => [k, isFa ? v[1] : v[0]])),
    attrLabels: ATTRS.map(([en, fa]) => (isFa ? fa : en)),
    roleOptions: ROLE_OPTIONS.map(([en, fa]) => (isFa ? fa : en)),
    copy: {
      formation: pick(isFa, 'Formation', 'آرایش'),
      player: pick(isFa, 'Player', 'بازیکن'),
      teamStyle: pick(isFa, 'Team style', 'سبک تیم'),
      instructions: pick(isFa, 'Team instructions', 'دستورهای تیم'),
      save: pick(isFa, 'Save tactic', 'ذخیرهٔ تاکتیک'),
      saved: pick(isFa, 'Tactic saved', 'تاکتیک ذخیره شد'),
      role: pick(isFa, 'Player role', 'نقش بازیکن'),
      average: pick(isFa, 'Squad average', 'میانگین تیم'),
      active: pick(isFa, 'instructions active', 'دستور فعال'),
      width: pick(isFa, 'Width', 'عرض بازی'),
      depth: pick(isFa, 'Depth', 'عمق بازی'),
      press: pick(isFa, 'Pressing', 'شدت پرس'),
      balanced: pick(isFa, 'Balanced', 'متعادل'),
      wide: pick(isFa, 'Wide', 'باز'),
      narrow: pick(isFa, 'Narrow', 'بسته'),
      lowBlock: pick(isFa, 'Low block', 'بلوک پایین'),
      highLine: pick(isFa, 'High line', 'خط بالا'),
      midPress: pick(isFa, 'Mid press', 'پرس میانی'),
      highPress: pick(isFa, 'High press', 'پرس بالا'),
    },
  };

  const body = `<div class="app">
  <h1 class="sr-only">${esc(request)}</h1>
  <header class="topbar">
    <div class="brand">
      <span class="mark">${icon('shield')}</span>
      <div><strong>TACTICS</strong><small>${esc(isFa ? 'تحلیل تاکتیکی — آکادمی آپتروس' : 'AIPETROS TACTICS BOARD')}</small></div>
    </div>
    <nav class="topnav" aria-label="${esc(isFa ? 'ناوبری' : 'Sections')}">
      <span class="topnav-pill">${esc(pick(isFa, 'Squad', 'ترکیب'))}</span>
      <span class="topnav-pill is-active">${esc(pick(isFa, 'Tactics', 'تاکتیک'))}</span>
      <span class="topnav-pill">${esc(pick(isFa, 'Instructions', 'دستورها'))}</span>
    </nav>
    <div class="top-actions">
      <span class="match-chip">${icon('ball')}<span>${esc(pick(isFa, 'Match day', 'روز مسابقه'))}</span></span>
      <button type="button" class="btn btn--primary btn--sm" data-action="save" aria-pressed="false">${icon('save')}<span>${esc(isFa ? 'ذخیرهٔ تاکتیک' : 'Save tactic')}</span></button>
    </div>
  </header>

  <div class="tactics-layout">
    <aside class="panel panel-left">
      <section class="block">
        <div class="block-head"><span class="eyebrow">${esc(pick(isFa, 'Shape', 'شکل'))}</span><h2>${esc(pick(isFa, 'Formation', 'آرایش'))}</h2></div>
        <div class="chips" role="group" aria-label="${esc(pick(isFa, 'Formation', 'آرایش'))}">${formationChips}</div>
      </section>

      <section class="block">
        <div class="block-head"><span class="eyebrow">${esc(pick(isFa, 'Balance', 'توازن'))}</span><h2>${esc(pick(isFa, 'Team style', 'سبک تیم'))}</h2></div>
        <div class="slider-row"><label for="width">${esc(isFa ? 'عرض بازی' : 'Width')}</label><output data-output="width">62</output></div>
        <input id="width" class="range" type="range" min="0" max="100" value="62" data-slider="width" aria-label="${esc(isFa ? 'عرض بازی' : 'Width')}">
        <div class="slider-row"><label for="depth">${esc(isFa ? 'عمق بازی' : 'Depth')}</label><output data-output="depth">48</output></div>
        <input id="depth" class="range" type="range" min="0" max="100" value="48" data-slider="depth" aria-label="${esc(isFa ? 'عمق بازی' : 'Depth')}">
        <div class="slider-row"><label for="press">${esc(isFa ? 'شدت پرس' : 'Pressing')}</label><output data-output="press">70</output></div>
        <input id="press" class="range" type="range" min="0" max="100" value="70" data-slider="press" aria-label="${esc(isFa ? 'شدت پرس' : 'Pressing')}">
        <p class="summary" data-testid="style-summary">${esc(pick(isFa, 'Wide · High line · High press', 'باز · خط بالا · پرس بالا'))}</p>
      </section>

      <section class="block">
        <div class="block-head"><span class="eyebrow">${esc(pick(isFa, 'Instructions', 'دستورها'))}</span><h2>${esc(pick(isFa, 'Team instructions', 'دستورهای تیم'))}</h2></div>
        <div class="chips">${instructionChips}</div>
      </section>
    </aside>

    <main class="pitch-stage">
      <div class="pitch" data-testid="tactics-pitch">
        ${pitchMarkings()}
        ${formation.slots.map((slot, index) => playerButton(index, slot, PLAYERS[index], index === 0, isFa)).join('')}
      </div>
      <div class="pitch-caption">
        <span class="pitch-badge" data-formation-name>${esc(isFa ? formation.name[1] : formation.name[0])}</span>
        <span data-formation-style>${esc(isFa ? formation.style[1] : formation.style[0])}</span>
      </div>
    </main>

    <aside class="panel panel-right" data-testid="player-panel">
      <div class="player-card">
        <div class="player-head">
          <span class="role-badge" data-player-pos>${esc(formation.slots[0].pos)}</span>
          <div class="player-id"><span class="eyebrow">${esc(pick(isFa, 'Player', 'بازیکن'))}</span><h2 data-player-name>${esc(p0.n)}</h2></div>
          <span class="rating" data-player-rating>${p0.r}</span>
        </div>
        <p class="role-text" data-player-role>${esc(isFa ? p0Role[1] : p0Role[0])}</p>
        <label class="select-row" for="player-role"><span>${esc(pick(isFa, 'Player role', 'نقش بازیکن'))}</span>
          <select id="player-role" data-role-select aria-label="${esc(pick(isFa, 'Player role', 'نقش بازیکن'))}">${roleOptions}</select>
        </label>
        <div class="attrs" data-player-attrs>${attrsHtml}</div>
      </div>
      <div class="team-card">
        <span class="eyebrow">${esc(pick(isFa, 'Summary', 'خلاصه'))}</span>
        <div class="team-row"><span>${esc(pick(isFa, 'Squad average', 'میانگین تیم'))}</span><strong>${Math.round(PLAYERS.reduce((s, p) => s + p.r, 0) / PLAYERS.length)}</strong></div>
        <div class="team-row"><span>${esc(pick(isFa, 'Instructions active', 'دستور فعال'))}</span><strong data-active-count>2</strong></div>
      </div>
    </aside>
  </div>

  <footer class="hintbar">
    <span>${esc(pick(isFa, 'Select a player on the pitch to edit their role', 'برای ویرایش نقش، بازیکنی را روی زمین انتخاب کن'))}</span>
    <span class="hints"><span class="kbd-row"><kbd class="keycap">1</kbd>–<kbd class="keycap">4</kbd> ${esc(pick(isFa, 'formations', 'آرایش‌ها'))}</span></span>
  </footer>
</div>`;

  const css = `
.app{display:flex;flex-direction:column;min-height:100dvh;background:radial-gradient(120% 80% at 50% 0%,#0a2a17 0%,var(--bg) 58%)}
.topbar{display:flex;align-items:center;gap:14px;padding:12px 16px;border-bottom:1px solid var(--line);background:rgba(4,14,9,.72);backdrop-filter:blur(14px);position:sticky;top:0;z-index:20;flex-wrap:wrap}
.brand{display:flex;align-items:center;gap:10px;min-width:0}
.brand strong{display:block;font-family:var(--display);font-size:18px;letter-spacing:.16em}
.brand small{display:block;color:var(--muted);font-size:9.5px;letter-spacing:.2em;text-transform:uppercase}
.topnav{display:flex;gap:4px;margin-inline:auto;padding:4px;border-radius:999px;border:1px solid var(--line);background:rgba(255,255,255,.03)}
.topnav-pill{padding:6px 12px;border-radius:999px;font-size:11px;font-weight:700;color:var(--muted);letter-spacing:.04em}
.topnav-pill.is-active{background:color-mix(in srgb,var(--accent) 16%,transparent);color:var(--accent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--accent) 42%,transparent)}
.top-actions{display:flex;align-items:center;gap:10px;margin-inline-start:auto}
.match-chip{display:inline-flex;align-items:center;gap:6px;color:var(--muted);font-size:11px;font-weight:600}
.tactics-layout{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;padding:14px;width:100%;max-width:1440px;margin:0 auto;flex:1;align-items:start}
.panel{display:flex;flex-direction:column;gap:12px}
.block,.player-card,.team-card{border:1px solid var(--line);border-radius:20px;background:linear-gradient(160deg,var(--surface),rgba(4,10,7,.94));padding:16px;box-shadow:0 20px 50px rgba(0,0,0,.35)}
.block-head{margin-bottom:10px}
.eyebrow{display:block;font-size:9.5px;font-weight:700;letter-spacing:.22em;text-transform:uppercase;color:var(--accent);margin-bottom:4px}
h2{font-family:var(--display);font-size:17px;letter-spacing:.02em;line-height:1.15}
.chips{display:flex;flex-wrap:wrap;gap:7px}
.formation-chip,.instruction-chip{font-size:11.5px;padding:7px 12px;letter-spacing:.02em}
.chip{transition:transform .2s var(--ease),background .2s,border-color .2s}
.chip:hover{transform:translateY(-1px)}
.slider-row{display:flex;justify-content:space-between;align-items:center;margin-top:10px;font-size:12px;font-weight:600;color:var(--muted)}
.slider-row output{color:var(--ink);font-family:var(--mono);font-size:11px}
.range{width:100%;accent-color:var(--accent);margin:4px 0 8px;height:24px}
.summary{margin-top:8px;font-size:11.5px;color:var(--accent);font-weight:700;letter-spacing:.02em}
.pitch-stage{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;min-width:0}
.pitch{position:relative;width:min(100%,440px);aspect-ratio:400/580;border-radius:24px;overflow:hidden;border:1px solid color-mix(in srgb,var(--accent) 30%,transparent);box-shadow:0 34px 80px rgba(0,0,0,.55),0 0 50px color-mix(in srgb,var(--accent) 14%,transparent);isolation:isolate}
.pitch-lines{position:absolute;inset:0;width:100%;height:100%;display:block}
.player{position:absolute;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;gap:3px;border:0;background:transparent;padding:0;z-index:2;transition:left .55s var(--ease),top .55s var(--ease),transform .25s var(--ease)}
.player:hover{transform:translate(-50%,-50%) scale(1.08);z-index:4}
.player-dot{display:flex;align-items:center;justify-content:center;width:clamp(30px,8.4vw,42px);aspect-ratio:1;border-radius:50%;border:1.5px solid rgba(255,255,255,.85);background:linear-gradient(160deg,color-mix(in srgb,var(--accent) 82%,#fff),color-mix(in srgb,var(--accent) 40%,#052112));color:#03160b;font-weight:800;font-size:12px;box-shadow:0 6px 18px rgba(0,0,0,.45),0 0 0 3px rgba(5,22,12,.55);transition:box-shadow .25s,border-color .25s,background .25s}
.player-pos{margin-top:1px;padding:1px 6px;border-radius:6px;background:rgba(3,14,8,.82);border:1px solid rgba(255,255,255,.16);color:#eafff2;font-family:var(--mono);font-size:9px;font-weight:700;letter-spacing:.04em;white-space:nowrap}
.player.is-selected .player-dot{border-color:#fff;box-shadow:0 0 0 3px color-mix(in srgb,var(--accent-2) 75%,transparent),0 0 32px color-mix(in srgb,var(--accent) 65%,transparent);background:linear-gradient(160deg,#fff,color-mix(in srgb,var(--accent) 70%,#fff))}
.player.is-selected{z-index:5}
.pitch-caption{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px;font-size:11px;color:var(--muted);text-align:center}
.pitch-badge{padding:4px 10px;border-radius:999px;border:1px solid color-mix(in srgb,var(--accent) 44%,transparent);color:var(--accent);font-family:var(--mono);font-size:11px;font-weight:700}
.player-head{display:flex;align-items:center;gap:10px}
.role-badge{display:inline-flex;align-items:center;justify-content:center;min-width:44px;height:44px;padding:0 8px;border-radius:14px;border:1px solid color-mix(in srgb,var(--accent) 42%,transparent);background:color-mix(in srgb,var(--accent) 14%,transparent);color:var(--accent);font-family:var(--mono);font-size:13px;font-weight:800}
.player-id{min-width:0;flex:1}
.player-id h2{font-size:20px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rating{margin-inline-start:auto;display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:50%;background:conic-gradient(var(--accent) calc(var(--r,84) * 1%),color-mix(in srgb,var(--ink) 14%,transparent) 0);font-family:var(--mono);font-weight:800;font-size:14px;color:var(--ink);box-shadow:inset 0 0 0 4px var(--surface)}
.role-text{margin:12px 0 10px;color:var(--muted);font-size:12px;line-height:1.55}
.select-row{display:flex;flex-direction:column;gap:6px;font-size:11px;font-weight:600;color:var(--muted);margin-bottom:12px}
.select-row select{width:100%;border-radius:12px;border:1px solid var(--line);background:var(--surface2);color:var(--ink);padding:9px 10px;font-size:12px}
.attrs{display:flex;flex-direction:column;gap:9px}
.attr{display:grid;grid-template-columns:74px minmax(0,1fr) 26px;align-items:center;gap:8px;font-size:11px;color:var(--muted)}
.attr-value{text-align:end;font-family:var(--mono);font-size:10.5px;color:var(--ink)}
.team-card .team-row{display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-top:1px solid var(--line);font-size:12px;color:var(--muted)}
.team-card .team-row:first-of-type{border-top:0}
.team-card strong{color:var(--ink);font-family:var(--mono)}
.hintbar{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 16px;border-top:1px solid var(--line);color:var(--muted);font-size:11px;flex-wrap:wrap}
.hints{display:inline-flex;align-items:center;gap:8px}
@media (min-width: 980px){
  .tactics-layout{grid-template-columns:280px minmax(0,1fr) 300px;gap:16px;padding:16px 18px}
  .panel{max-height:calc(100dvh - 150px);overflow:auto;padding-inline-end:4px}
  .pitch{width:min(100%,440px,calc((100dvh - 190px) * 0.69))}
}
@media (max-width: 720px){
  .topnav{order:3;width:100%;margin-inline:0;justify-content:center}
  .pitch-stage{order:-1}
  .pitch{width:min(100%,calc((100dvh - 170px) * 0.69));max-width:460px}
  .tactics-layout{padding:10px;gap:12px}
  .topbar{padding:10px 12px}
  .match-chip{display:none}
}
`;

  const script = `
(function(){
  var DATA = ${json(data)};
  var state = { formation: 0, player: 0, sliders: { width: 62, depth: 48, press: 70 }, instructions: [true, true, false, false] };
  var players = Array.prototype.slice.call(document.querySelectorAll('.player'));
  var formationChips = Array.prototype.slice.call(document.querySelectorAll('.formation-chip'));
  var instructionChips = Array.prototype.slice.call(document.querySelectorAll('.instruction-chip'));
  var sliders = Array.prototype.slice.call(document.querySelectorAll('[data-slider]'));
  var roleSelect = document.querySelector('[data-role-select]');
  var saveBtn = document.querySelector('[data-action="save"]');

  function setText(selector, text) {
    var node = document.querySelector(selector);
    if (node) node.textContent = text;
  }

  function styleSummary() {
    var c = DATA.copy;
    var w = state.sliders.width;
    var d = state.sliders.depth;
    var p = state.sliders.press;
    var width = w > 66 ? c.wide : (w < 34 ? c.narrow : c.balanced);
    var depth = d > 66 ? c.highLine : (d < 34 ? c.lowBlock : c.balanced);
    var press = p > 66 ? c.highPress : (p < 34 ? c.lowBlock : c.midPress);
    var text = width + ' · ' + depth + ' · ' + press;
    setText('[data-testid="style-summary"]', text);
  }

  function applyFormation(index) {
    state.formation = index;
    var f = DATA.formations[index];
    formationChips.forEach(function(chip, i) { chip.setAttribute('aria-pressed', String(i === index)); });
    setText('[data-formation-name]', f.name);
    setText('[data-formation-style]', f.style);
    players.forEach(function(node, i) {
      var slot = f.slots[i];
      if (!slot) return;
      node.style.left = slot.x + '%';
      node.style.top = slot.y + '%';
      var pos = node.querySelector('.player-pos');
      if (pos) pos.textContent = slot.pos;
      node.setAttribute('aria-label', DATA.players[i].n + ' · ' + slot.pos);
    });
    showPlayer(state.player);
  }

  function showPlayer(index) {
    state.player = index;
    var player = DATA.players[index];
    var slot = DATA.formations[state.formation].slots[index];
    players.forEach(function(node, i) {
      var on = i === index;
      node.classList.toggle('is-selected', on);
      node.setAttribute('aria-pressed', String(on));
    });
    setText('[data-player-name]', player.n);
    setText('[data-player-pos]', slot ? slot.pos : 'CM');
    setText('[data-player-rating]', String(player.r));
    var rating = document.querySelector('[data-player-rating]');
    if (rating) rating.style.setProperty('--r', String(player.r));
    setText('[data-player-role]', DATA.roles[slot ? slot.pos : 'CM'] || '');
    var attrs = document.querySelector('[data-player-attrs]');
    if (attrs) {
      var html = '';
      for (var a = 0; a < player.attrs.length; a++) {
        var value = player.attrs[a];
        html += '<div class="attr"><span class="attr-label">' + DATA.attrLabels[a] + '</span><div class="meter"><span style="width:' + value + '%"></span></div><span class="attr-value">' + value + '</span></div>';
      }
      attrs.innerHTML = html;
    }
    if (roleSelect) {
      var role = DATA.roles[slot ? slot.pos : 'CM'] || '';
      var options = DATA.roleOptions;
      roleSelect.value = options[index % options.length];
    }
  }

  function updateCount() {
    var count = state.instructions.filter(Boolean).length;
    setText('[data-active-count]', String(count));
  }

  formationChips.forEach(function(chip) {
    chip.addEventListener('click', function() { applyFormation(Number(chip.getAttribute('data-formation'))); });
  });
  players.forEach(function(node) {
    node.addEventListener('click', function() { showPlayer(Number(node.getAttribute('data-player'))); });
  });
  instructionChips.forEach(function(chip, i) {
    chip.addEventListener('click', function() {
      state.instructions[i] = !state.instructions[i];
      chip.setAttribute('aria-pressed', String(state.instructions[i]));
      updateCount();
    });
  });
  sliders.forEach(function(input) {
    input.addEventListener('input', function() {
      var key = input.getAttribute('data-slider');
      state.sliders[key] = Number(input.value);
      setText('[data-output="' + key + '"]', input.value);
      styleSummary();
    });
  });
  if (roleSelect) {
    roleSelect.addEventListener('change', function() {
      var el = document.querySelector('[data-player-role]');
      if (el) el.textContent = roleSelect.value;
    });
  }
  if (saveBtn) {
    saveBtn.addEventListener('click', function() {
      var on = saveBtn.getAttribute('aria-pressed') !== 'true';
      saveBtn.setAttribute('aria-pressed', String(on));
      var label = saveBtn.querySelector('span');
      if (label) label.textContent = on ? DATA.copy.saved : DATA.copy.save;
    });
  }
  showPlayer(0);
  styleSummary();
  updateCount();
})();
`;

  return {
    palette: PALETTE,
    output: {
      body,
      css,
      script,
    },
  };
}
