/**
 * Tactical command interface — the generic "game tactics interface".
 *
 * A grid battlefield with friendly and enemy units, move range, attack, command
 * buttons and an action log. Blocks follow the original UIX Maker
 * `Diagram` (grid surface) and `Controls` shapes, with the `tactical-strategy`
 * design system from the original repo.
 */
import type { CreationPlan } from '../classify';
import type { DesignSystem, Palette, SceneOutput } from '../core';
import { esc, icon, pick } from '../core';

export interface SceneResult {
  palette: Palette;
  output: SceneOutput;
}

const PALETTE: Palette = {
  bg: '#080b16',
  surface: '#0e1428',
  surface2: '#151d38',
  ink: '#eef4ff',
  muted: '#8f9cc4',
  accent: '#00d4ff',
  accent2: '#ffb020',
  line: 'rgba(255,255,255,.1)',
};

const COLS = 9;
const ROWS = 7;
const COLS_LABEL = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'];

const UNITS = [
  { id: 'vanguard', en: 'Vanguard', fa: 'پیشتاز', clsEn: 'Assault', clsFa: 'تهاجمی', hp: 100, ap: 2, dmg: 28, range: 2, col: 1, row: 5, glyph: 'V' },
  { id: 'marksman', en: 'Marksman', fa: 'تیرانداز', clsEn: 'Sniper', clsFa: 'اسنایپر', hp: 80, ap: 2, dmg: 36, range: 3, col: 2, row: 6, glyph: 'M' },
  { id: 'engineer', en: 'Engineer', fa: 'مهندس', clsEn: 'Support', clsFa: 'پشتیبان', hp: 90, ap: 1, dmg: 18, range: 1, col: 0, row: 3, glyph: 'E' },
];

const ENEMIES = [
  { id: 'e1', en: 'Raider', fa: 'مهاجم', hp: 60, col: 7, row: 1, glyph: 'R' },
  { id: 'e2', en: 'Raider', fa: 'مهاجم', hp: 60, col: 6, row: 2, glyph: 'R' },
  { id: 'e3', en: 'Brute', fa: 'غول', hp: 90, col: 8, row: 3, glyph: 'B' },
];

const TERRAIN: Array<[number, number, string]> = [
  [4, 2, 'rock'], [4, 3, 'rock'], [5, 4, 'cover'], [3, 1, 'cover'], [6, 5, 'water'], [4, 5, 'rock'],
];

function cellKey(col: number, row: number): string {
  return COLS_LABEL[col] + String(row + 1);
}

export function renderTactical(plan: CreationPlan, _design: DesignSystem): SceneResult {
  const { isFa, request, seed } = plan;
  const t = (en: string, fa: string) => (isFa ? fa : en);

  const terrainMap = new Map(TERRAIN.map(([c, r, kind]) => [`${c},${r}`, kind]));
  const cells: string[] = [];
  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      const terrain = terrainMap.get(`${c},${r}`) || '';
      cells.push(
        `<button type="button" class="cell${terrain ? ` cell--${terrain}` : ''}" data-cell="${c},${r}" data-col="${c}" data-row="${r}" aria-label="${cellKey(c, r)}"><span class="cell-coord">${cellKey(c, r)}</span>${terrain ? `<span class="terrain terrain--${terrain}" aria-hidden="true"></span>` : ''}</button>`,
      );
    }
  }

  const unitHtml = UNITS.map(
    (unit) =>
      `<button type="button" class="unit unit--ally${unit.id === 'vanguard' ? ' is-selected' : ''}" data-unit="${unit.id}" data-col="${unit.col}" data-row="${unit.row}" aria-pressed="${unit.id === 'vanguard'}" aria-label="${esc(t(unit.en, unit.fa))}"><span class="unit-glyph">${esc(unit.glyph)}</span><span class="unit-hp"><i style="width:100%"></i></span></button>`,
  ).join('');
  const enemyHtml = ENEMIES.map(
    (enemy) =>
      `<button type="button" class="unit unit--enemy" data-enemy="${enemy.id}" data-col="${enemy.col}" data-row="${enemy.row}" aria-label="${esc(t(enemy.en, enemy.fa))}"><span class="unit-glyph">${esc(enemy.glyph)}</span><span class="unit-hp"><i style="width:100%"></i></span></button>`,
  ).join('');

  const unitList = UNITS.map(
    (unit) =>
      `<button type="button" class="unit-row${unit.id === 'vanguard' ? ' is-selected' : ''}" data-pick="${unit.id}" aria-pressed="${unit.id === 'vanguard'}"><span class="unit-glyph unit-glyph--row">${esc(unit.glyph)}</span><span class="unit-row-copy"><strong>${esc(t(unit.en, unit.fa))}</strong><small>${esc(t(unit.clsEn, unit.clsFa))} · ${unit.hp} HP · ${unit.ap} AP</small></span>${icon('chevron')}</button>`,
  ).join('');

  const objectives = [
    [t('Reach the relay at H2', 'به رله در H2 برس'), true],
    [t('Keep the Vanguard alive', 'پیشتاز را زنده نگه دار'), true],
    [t('Eliminate the Raider patrol', 'گشتی مهاجمان را از بین ببر'), false],
  ]
    .map(
      ([label, done]) =>
        `<li class="objective${done ? ' is-done' : ''}"><span class="check">${done ? icon('check') : ''}</span><span>${esc(label as string)}</span></li>`,
    )
    .join('');

  const body = `<div class="app">
  <h1 class="sr-only">${esc(request)}</h1>
  <header class="topbar">
    <div class="brand"><span class="mark">${icon('target')}</span><div><strong>TACTICAL COMMAND</strong><small>${esc(t('Turn-based squad interface', 'رابط فرماندهی گروهی نوبتی'))}</small></div></div>
    <div class="mission-chip">${icon('flag')}<span>${esc(t('Outpost 7 · Relay run', 'پایگاه ۷ · رسیدن به رله'))}</span></div>
    <div class="turn-chip"><span>${esc(t('Turn', 'نوبت'))}</span><strong data-turn>3</strong><span>/ 10</span></div>
  </header>

  <div class="command">
    <aside class="squad">
      <div class="panel-head"><span class="eyebrow">${esc(t('Squad', 'گروه'))}</span><h2>${esc(t('Field units', 'یگان‌های میدان'))}</h2></div>
      <div class="unit-list">${unitList}</div>
      <div class="panel-head objectives-head"><span class="eyebrow">${esc(t('Mission', 'مأموریت'))}</span><h2>${esc(t('Objectives', 'اهداف'))}</h2></div>
      <ul class="objectives">${objectives}</ul>
    </aside>

    <main class="field-wrap">
      <div class="field-head"><span class="eyebrow">${esc(t('Sector grid', 'شبکهٔ بخش'))}</span><span class="field-hint">${esc(t('Select a unit, then choose a highlighted cell', 'یک یگان انتخاب کن، بعد یک خانهٔ روشن را بزن'))}</span></div>
      <div class="field" data-testid="tactical-field" data-cols="${COLS}" data-rows="${ROWS}">${cells.join('')}<div class="tokens" data-tokens>${unitHtml}${enemyHtml}</div></div>
      <div class="field-legend">
        <span><i class="lg lg--ally"></i>${esc(t('Squad unit', 'یگان خودی'))}</span>
        <span><i class="lg lg--enemy"></i>${esc(t('Hostile', 'دشمن'))}</span>
        <span><i class="lg lg--move"></i>${esc(t('Move range', 'برد حرکت'))}</span>
        <span><i class="lg lg--rock"></i>${esc(t('Rock / cover', 'سنگ / سنگر'))}</span>
      </div>
      <div class="commands" role="group" aria-label="${esc(t('Commands', 'فرمان‌ها'))}">
        <button type="button" class="cmd is-active" data-command="move" aria-pressed="true">${icon('arrow')}<span>${esc(t('Move', 'حرکت'))}</span></button>
        <button type="button" class="cmd" data-command="attack" aria-pressed="false">${icon('crosshair')}<span>${esc(t('Attack', 'حمله'))}</span></button>
        <button type="button" class="cmd" data-command="overwatch" aria-pressed="false">${icon('eye')}<span>${esc(t('Overwatch', 'دیدبانی'))}</span></button>
        <button type="button" class="cmd cmd--end" data-end-turn>${icon('clock')}<span>${esc(t('End turn', 'پایان نوبت'))}</span></button>
      </div>
    </main>

    <aside class="detail">
      <div class="panel-head"><span class="eyebrow">${esc(t('Selected', 'انتخاب‌شده'))}</span><h2 data-unit-name>${esc(t(UNITS[0].en, UNITS[0].fa))}</h2></div>
      <div class="unit-card">
        <span class="unit-badge">${esc(UNITS[0].glyph)}</span>
        <div><span class="role-line" data-unit-class>${esc(t(UNITS[0].clsEn, UNITS[0].clsFa))}</span><span class="hp-line"><span data-unit-hp>100</span> HP</span></div>
      </div>
      <div class="stat-row"><span>${esc(t('Action points', 'نقاط کنش'))}</span><span class="ap-pips" data-ap><i class="on"></i><i class="on"></i></span></div>
      <div class="stat-row"><span>${esc(t('Damage', 'آسیب'))}</span><strong>${UNITS[0].dmg}</strong></div>
      <div class="stat-row"><span>${esc(t('Range', 'برد'))}</span><strong>${UNITS[0].range}</strong></div>
      <div class="stat-row"><span>${esc(t('Position', 'موقعیت'))}</span><strong data-unit-pos>${cellKey(UNITS[0].col, UNITS[0].row)}</strong></div>
      <div class="panel-head log-head"><span class="eyebrow">${esc(t('Action log', 'گزارش کنش‌ها'))}</span><h2>${esc(t('Last moves', 'آخرین حرکت‌ها'))}</h2></div>
      <ul class="log" data-log></ul>
    </aside>
  </div>
</div>`;

  const css = `
.app{display:flex;flex-direction:column;min-height:100dvh;background:radial-gradient(100% 70% at 50% 0%,#101a38 0%,var(--bg) 58%)}
.topbar{display:flex;align-items:center;flex-wrap:wrap;gap:12px;padding:12px 16px;border-bottom:1px solid var(--line);background:rgba(8,11,22,.8);backdrop-filter:blur(14px);position:sticky;top:0;z-index:20}
.brand{display:flex;align-items:center;gap:10px;min-width:0}
.brand strong{display:block;font-family:var(--display);font-size:17px;letter-spacing:.14em}
.brand small{display:block;color:var(--muted);font-size:9.5px;letter-spacing:.13em;text-transform:uppercase}
.mission-chip{display:inline-flex;align-items:center;gap:6px;margin-inline:auto;padding:6px 11px;border-radius:999px;border:1px solid var(--line);background:rgba(255,255,255,.03);color:var(--muted);font-size:11px;font-weight:600}
.turn-chip{display:inline-flex;align-items:center;gap:5px;margin-inline-start:auto;font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:var(--muted)}
.turn-chip strong{font-family:var(--mono);font-size:15px;color:var(--accent)}
.command{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;padding:14px;max-width:1420px;margin:0 auto;flex:1;width:100%;align-items:start}
.panel-head{margin-bottom:10px}
.eyebrow{display:block;font-size:9px;font-weight:700;letter-spacing:.22em;text-transform:uppercase;color:var(--accent);margin-bottom:3px}
h2{font-family:var(--display);font-size:19px;line-height:1.12}
.squad,.detail{border:1px solid var(--line);border-radius:20px;background:linear-gradient(160deg,rgba(14,20,40,.9),rgba(7,10,20,.96));padding:14px}
.unit-list{display:flex;flex-direction:column;gap:7px;margin-bottom:16px}
.unit-row{display:flex;align-items:center;gap:10px;width:100%;padding:9px 10px;border-radius:13px;border:1px solid var(--line);background:rgba(255,255,255,.03);text-align:start;color:var(--ink);transition:border-color .2s,transform .2s}
.unit-row:hover{transform:translateY(-1px);border-color:color-mix(in srgb,var(--accent) 42%,transparent)}
.unit-row.is-selected{border-color:var(--accent);background:color-mix(in srgb,var(--accent) 10%,transparent)}
.unit-row .ic{width:15px;height:15px;color:var(--muted);margin-inline-start:auto}
.unit-glyph{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:10px;background:linear-gradient(140deg,var(--accent),color-mix(in srgb,var(--accent) 40%,#000));color:#04121a;font-family:var(--mono);font-size:13px;font-weight:800;flex:none}
.unit-glyph--row{width:32px;height:32px}
.unit-row-copy{min-width:0}
.unit-row-copy strong{display:block;font-size:12px}
.unit-row-copy small{display:block;color:var(--muted);font-size:10px;margin-top:2px}
.objectives-head{margin-top:4px}
.objectives{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:7px}
.objective{display:flex;align-items:flex-start;gap:8px;font-size:11px;line-height:1.45;color:var(--muted)}
.objective .check{display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;border-radius:50%;border:1px solid var(--line);flex:none;color:var(--accent)}
.objective .check .ic{width:11px;height:11px}
.objective.is-done{color:var(--ink)}
.objective.is-done .check{border-color:var(--accent);background:color-mix(in srgb,var(--accent) 18%,transparent)}
.field-wrap{display:flex;flex-direction:column;gap:10px;min-width:0}
.field-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px}
.field-hint{font-size:10.5px;color:var(--muted)}
.field{position:relative;display:grid;grid-template-columns:repeat(9,minmax(0,1fr));gap:2px;padding:4px;border-radius:18px;border:1px solid color-mix(in srgb,var(--accent) 28%,transparent);background:linear-gradient(160deg,rgba(11,18,36,.95),rgba(5,8,16,.98));box-shadow:0 26px 60px rgba(0,0,0,.45)}
.cell{position:relative;aspect-ratio:1;border:1px solid rgba(255,255,255,.05);border-radius:5px;background:rgba(255,255,255,.025);padding:0;transition:background .2s,border-color .2s}
.cell:hover{border-color:color-mix(in srgb,var(--accent) 45%,transparent)}
.cell-coord{position:absolute;inset-inline-start:3px;inset-block-start:2px;font-family:var(--mono);font-size:6.5px;color:rgba(255,255,255,.26);pointer-events:none}
.cell.in-range{background:color-mix(in srgb,var(--accent) 14%,transparent);border-color:color-mix(in srgb,var(--accent) 35%,transparent);cursor:pointer}
.cell--rock{background:rgba(255,255,255,.08)}
.cell--cover{background:color-mix(in srgb,var(--accent2) 12%,transparent)}
.cell--water{background:color-mix(in srgb,var(--accent) 12%,transparent)}
.terrain{position:absolute;inset:18%;border-radius:4px;background:rgba(255,255,255,.14)}
.terrain--rock{background:linear-gradient(140deg,#4a5575,#232b44);border-radius:42%}
.terrain--cover{background:linear-gradient(140deg,var(--accent2),#6b4a10);border-radius:6px}
.terrain--water{background:linear-gradient(140deg,var(--accent),#0a4e63);border-radius:50%}
.tokens{position:absolute;inset:4px;display:grid;grid-template-columns:repeat(9,minmax(0,1fr));grid-template-rows:repeat(7,minmax(0,1fr));gap:2px;pointer-events:none}
.unit{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;border:0;background:transparent;padding:0;pointer-events:auto;border-radius:8px}
.cell .unit{position:absolute;inset:5%;}
.unit-glyph--row{background:linear-gradient(140deg,var(--accent),#0a4e63);color:#04121a}
.unit-glyph{pointer-events:none}
.unit--ally .unit-glyph{background:linear-gradient(140deg,var(--accent),#0a4e63);box-shadow:0 0 12px color-mix(in srgb,var(--accent) 45%,transparent)}
.unit--ally.is-selected .unit-glyph{box-shadow:0 0 0 2px #fff,0 0 18px color-mix(in srgb,var(--accent) 70%,transparent)}
.unit--enemy .unit-glyph{background:linear-gradient(140deg,#ff6b6b,var(--accent2));color:#1a0505}
.unit-hp{width:66%;height:3px;border-radius:999px;background:rgba(255,255,255,.14);overflow:hidden;pointer-events:none}
.unit-hp i{display:block;height:100%;border-radius:inherit;background:var(--accent);transition:width .35s var(--ease)}
.unit--enemy .unit-hp i{background:#ff6b6b}
.unit.is-dead{opacity:.25;pointer-events:none}
.field-legend{display:flex;flex-wrap:wrap;gap:12px;color:var(--muted);font-size:10px}
.field-legend span{display:inline-flex;align-items:center;gap:5px}
.lg{width:8px;height:8px;border-radius:3px;display:inline-block}
.lg--ally{background:var(--accent)}
.lg--enemy{background:#ff6b6b}
.lg--move{background:color-mix(in srgb,var(--accent) 20%,transparent);border:1px solid color-mix(in srgb,var(--accent) 50%,transparent)}
.lg--rock{background:#4a5575}
.commands{display:flex;flex-wrap:wrap;gap:7px}
.cmd{display:inline-flex;align-items:center;gap:6px;padding:9px 12px;border-radius:12px;border:1px solid var(--line);background:rgba(255,255,255,.03);color:var(--muted);font-size:11.5px;font-weight:700}
.cmd:hover{border-color:color-mix(in srgb,var(--accent) 45%,transparent);color:var(--ink)}
.cmd.is-active{border-color:var(--accent);background:color-mix(in srgb,var(--accent) 14%,transparent);color:var(--accent)}
.cmd--end{margin-inline-start:auto;background:linear-gradient(135deg,color-mix(in srgb,var(--accent) 24%,transparent),color-mix(in srgb,var(--accent2) 18%,transparent));color:var(--ink)}
.detail{display:flex;flex-direction:column;gap:8px}
.unit-card{display:flex;align-items:center;gap:10px;padding:10px;border-radius:14px;border:1px solid var(--line);background:rgba(255,255,255,.03);margin-bottom:4px}
.unit-badge{display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:14px;background:linear-gradient(140deg,var(--accent),#0a4e63);color:#04121a;font-family:var(--mono);font-size:18px;font-weight:800}
.unit-card>div{display:flex;flex-direction:column;gap:2px}
.role-line{font-size:11px;color:var(--muted);letter-spacing:.06em;text-transform:uppercase;font-size:9.5px}
.hp-line{font-family:var(--mono);font-size:12px;color:var(--ink)}
.stat-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 0;border-top:1px solid var(--line);font-size:11px;color:var(--muted)}
.stat-row strong{font-family:var(--mono);font-size:11px;color:var(--ink)}
.ap-pips{display:inline-flex;gap:4px}
.ap-pips i{width:14px;height:7px;border-radius:3px;background:rgba(255,255,255,.14)}
.ap-pips i.on{background:linear-gradient(90deg,var(--accent),#7fe9ff)}
.log-head{margin-top:8px}
.log{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px;max-height:180px;overflow:auto}
.log li{padding:7px 9px;border-radius:10px;border:1px solid var(--line);background:rgba(255,255,255,.025);font-size:10.5px;color:var(--muted);line-height:1.45}
.log li:first-child{border-color:color-mix(in srgb,var(--accent) 35%,transparent);color:var(--ink)}
@media (min-width:1020px){
  .command{grid-template-columns:230px minmax(0,1fr) 270px;gap:16px;padding:16px}
  .squad,.detail{position:sticky;top:76px;max-height:calc(100dvh - 92px);overflow:auto}
  .field{max-width:720px;margin-inline:auto;width:100%}
}
@media (max-width:640px){
  .topbar{padding:10px 12px}
  .mission-chip{order:3;width:100%;justify-content:center;margin-inline:0}
  .command{padding:10px;gap:12px}
  .field-wrap{order:-1}
  .squad,.detail{padding:12px}
  .cell-coord{font-size:5px}
  .cmd--end{margin-inline-start:0}
}
`;

  const script = `
(function(){
  var UNITS = ${JSON.stringify(UNITS.map((u) => ({ id: u.id, name: t(u.en, u.fa), cls: t(u.clsEn, u.clsFa), hp: u.hp, ap: u.ap, dmg: u.dmg, range: u.range, col: u.col, row: u.row })))};
  var ENEMIES = ${JSON.stringify(ENEMIES.map((e) => ({ id: e.id, name: t(e.en, e.fa), hp: e.hp, col: e.col, row: e.row })))};
  var TERRAIN = ${JSON.stringify(TERRAIN.map(([c, r, kind]) => ({ col: c, row: r, kind })))};
  var COPY = ${JSON.stringify({
    moved: pick(isFa, 'moved to', 'حرکت کرد به'),
    attacked: pick(isFa, 'attacked', 'حمله کرد به'),
    down: pick(isFa, 'is down', 'از پا افتاد'),
    overwatch: pick(isFa, 'is on overwatch', 'در حالت دیدبانی است'),
    turnEnded: pick(isFa, 'Turn ended — hostile patrol advances', 'نوبت تمام شد — گشتی دشمن جلو می‌آید'),
    noAp: pick(isFa, 'No action points left', 'نقاط کنش تمام شد'),
    selectUnit: pick(isFa, 'Select a squad unit first', 'اول یک یگان خودی انتخاب کن'),
    noTarget: pick(isFa, 'Choose an adjacent hostile to attack', 'یک دشمن مجاور را برای حمله انتخاب کن'),
    cols: COLS_LABEL,
  })};
  var state = { unit: 'vanguard', command: 'move', turn: 3, log: [] };
  var cells = Array.prototype.slice.call(document.querySelectorAll('.cell'));
  var tokens = document.querySelector('[data-tokens]');
  var log = document.querySelector('[data-log]');
  var unitRows = Array.prototype.slice.call(document.querySelectorAll('.unit-row'));
  var commands = Array.prototype.slice.call(document.querySelectorAll('.cmd[data-command]'));
  var field = document.querySelector('.field');

  function unit(id) { for (var i = 0; i < UNITS.length; i++) if (UNITS[i].id === id) return UNITS[i]; return UNITS[0]; }
  function enemy(id) { for (var i = 0; i < ENEMIES.length; i++) if (ENEMIES[i].id === id) return ENEMIES[i]; return null; }
  function blocked(col, row) {
    if (col < 0 || col >= 9 || row < 0 || row >= 7) return true;
    for (var i = 0; i < TERRAIN.length; i++) if (TERRAIN[i].col === col && TERRAIN[i].row === row) return true;
    for (var j = 0; j < ENEMIES.length; j++) if (ENEMIES[j].hp > 0 && ENEMIES[j].col === col && ENEMIES[j].row === row) return true;
    return false;
  }
  function distance(a, b) { return Math.abs(a.col - b.col) + Math.abs(a.row - b.row); }
  function key(col, row) { return COPY.cols[col] + (row + 1); }

  function addLog(text) {
    state.log.unshift(text);
    if (state.log.length > 8) state.log.pop();
    if (!log) return;
    log.innerHTML = '';
    state.log.forEach(function(entry, i) {
      var li = document.createElement('li');
      li.textContent = entry;
      log.appendChild(li);
    });
  }

  function renderRange() {
    var current = unit(state.unit);
    cells.forEach(function(cell) {
      var c = Number(cell.getAttribute('data-col'));
      var r = Number(cell.getAttribute('data-row'));
      var reach = { col: c, row: r };
      var inRange = state.command === 'move'
        ? distance(current, reach) > 0 && distance(current, reach) <= Math.min(3, current.ap + 1) && !blocked(c, r)
        : false;
      cell.classList.toggle('in-range', inRange);
    });
  }

  function renderUnits() {
    var nodes = Array.prototype.slice.call(document.querySelectorAll('.unit'));
    nodes.forEach(function(node) {
      var allyId = node.getAttribute('data-unit');
      var enemyId = node.getAttribute('data-enemy');
      var target = allyId ? unit(allyId) : enemy(enemyId);
      if (!target) return;
      var cell = field.querySelector('[data-cell="' + target.col + ',' + target.row + '"]');
      if (cell) cell.appendChild(node);
      if (allyId) {
        node.classList.toggle('is-selected', allyId === state.unit);
        node.setAttribute('aria-pressed', String(allyId === state.unit));
        node.classList.toggle('is-dead', target.hp <= 0);
      } else {
        node.classList.toggle('is-dead', target.hp <= 0);
      }
      var bar = node.querySelector('.unit-hp i');
      if (bar) {
        var max = allyId ? (allyId === 'vanguard' ? 100 : allyId === 'marksman' ? 80 : 90) : (enemyId === 'e3' ? 90 : 60);
        bar.style.width = Math.max(0, Math.round((target.hp / max) * 100)) + '%';
      }
    });
  }

  function renderDetail() {
    var current = unit(state.unit);
    var name = document.querySelector('[data-unit-name]');
    var cls = document.querySelector('[data-unit-class]');
    var hp = document.querySelector('[data-unit-hp]');
    var pos = document.querySelector('[data-unit-pos]');
    var ap = document.querySelector('[data-ap]');
    if (name) name.textContent = current.name;
    if (cls) cls.textContent = current.cls;
    if (hp) hp.textContent = String(current.hp);
    if (pos) pos.textContent = key(current.col, current.row);
    if (ap) {
      var html = '';
      for (var i = 0; i < Math.max(2, current.ap); i++) html += '<i class="' + (i < current.ap ? 'on' : '') + '"></i>';
      ap.innerHTML = html;
    }
    unitRows.forEach(function(row) {
      var on = row.getAttribute('data-pick') === state.unit;
      row.classList.toggle('is-selected', on);
      row.setAttribute('aria-pressed', String(on));
    });
  }

  function selectUnit(id) {
    state.unit = id;
    renderDetail();
    renderRange();
  }
  function selectCommand(id) {
    state.command = id;
    commands.forEach(function(button) {
      var on = button.getAttribute('data-command') === id;
      button.classList.toggle('is-active', on);
      button.setAttribute('aria-pressed', String(on));
    });
    renderRange();
  }

  function clickCell(col, row) {
    var current = unit(state.unit);
    if (current.ap <= 0) { addLog(COPY.noAp); return; }
    var targetEnemy = null;
    for (var i = 0; i < ENEMIES.length; i++) {
      if (ENEMIES[i].hp > 0 && ENEMIES[i].col === col && ENEMIES[i].row === row) targetEnemy = ENEMIES[i];
    }
    if (state.command === 'attack') {
      if (!targetEnemy) { addLog(COPY.noTarget); return; }
      if (distance(current, targetEnemy) > current.range) { addLog(COPY.noTarget); return; }
      targetEnemy.hp = Math.max(0, targetEnemy.hp - current.dmg);
      current.ap = Math.max(0, current.ap - 1);
      addLog(current.name + ' ' + COPY.attacked + ' ' + targetEnemy.name + (targetEnemy.hp <= 0 ? ' — ' + COPY.down : ''));
      renderUnits();
      renderDetail();
      renderRange();
      return;
    }
    if (state.command === 'overwatch') {
      addLog(current.name + ' ' + COPY.overwatch);
      state.command = 'move';
      selectCommand('move');
      return;
    }
    if (blocked(col, row)) return;
    if (distance(current, { col: col, row: row }) > Math.min(3, current.ap + 1)) return;
    current.col = col;
    current.row = row;
    current.ap = Math.max(0, current.ap - 1);
    addLog(current.name + ' ' + COPY.moved + ' ' + key(col, row));
    renderUnits();
    renderDetail();
    renderRange();
  }

  cells.forEach(function(cell) {
    cell.addEventListener('click', function() {
      var col = Number(cell.getAttribute('data-col'));
      var row = Number(cell.getAttribute('data-row'));
      var ally = cell.querySelector('.unit--ally');
      if (ally && state.command === 'move') {
        selectUnit(ally.getAttribute('data-unit'));
        return;
      }
      clickCell(col, row);
    });
  });
  document.querySelectorAll('.unit--ally').forEach(function(node) {
    node.addEventListener('click', function(event) {
      event.stopPropagation();
      selectUnit(node.getAttribute('data-unit'));
    });
  });
  document.querySelectorAll('.unit--enemy').forEach(function(node) {
    node.addEventListener('click', function(event) {
      event.stopPropagation();
      var e = enemy(node.getAttribute('data-enemy'));
      if (e && e.hp > 0) {
        selectCommand('attack');
        clickCell(e.col, e.row);
      }
    });
  });
  unitRows.forEach(function(row) {
    row.addEventListener('click', function() { selectUnit(row.getAttribute('data-pick')); });
  });
  commands.forEach(function(button) {
    button.addEventListener('click', function() { selectCommand(button.getAttribute('data-command')); });
  });
  document.querySelectorAll('[data-end-turn]').forEach(function(button) {
    button.addEventListener('click', function() {
      state.turn += 1;
      UNITS.forEach(function(u) { if (u.hp > 0) u.ap = u.id === 'engineer' ? 1 : 2; });
      var turn = document.querySelector('[data-turn]');
      if (turn) turn.textContent = String(state.turn);
      addLog(COPY.turnEnded);
      renderDetail();
      renderUnits();
      renderRange();
    });
  });

  renderUnits();
  renderDetail();
  renderRange();
  addLog(${JSON.stringify(pick(isFa, 'Turn 3 — the patrol holds the ridge', 'نوبت ۳ — گشتی یال را نگه داشته است'))});
})();
`;

  return { palette: PALETTE, output: { body, css, script } };
}
