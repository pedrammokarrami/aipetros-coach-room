/**
 * Weapon Intelligence — a weapon analysis experience.
 *
 * A weapon rail, a live silhouette, real stat bars, strengths and weaknesses
 * and a recommended loadout. It is a gaming intelligence surface, not a page.
 */
import type { CreationPlan } from '../classify';
import type { DesignSystem, Palette, SceneOutput } from '../core';
import { esc, icon, pick } from '../core';

export interface SceneResult {
  palette: Palette;
  output: SceneOutput;
}

const PALETTE: Palette = {
  bg: '#0b0908',
  surface: '#151110',
  surface2: '#221b18',
  ink: '#fbf3ea',
  muted: '#b09e91',
  accent: '#ff8a2a',
  accent2: '#ffd166',
  line: 'rgba(255,255,255,.1)',
};

interface Weapon {
  id: string;
  kind: 'rifle' | 'smg' | 'sniper' | 'shotgun';
  en: string;
  fa: string;
  clsEn: string;
  clsFa: string;
  roleEn: string;
  roleFa: string;
  stats: Array<[string, string, number]>;
  pros: Array<[string, string]>;
  cons: Array<[string, string]>;
  loadout: Array<[string, string]>;
  rangeEn: string;
  rangeFa: string;
  rangeStart: number;
  rangeEnd: number;
}

const WEAPONS: Weapon[] = [
  {
    id: 'rifle',
    kind: 'rifle',
    en: 'VK-7 Rifle',
    fa: 'تفنگ VK-7',
    clsEn: 'Assault rifle',
    clsFa: 'تفنگ هجومی',
    roleEn: 'Mid-range front-line rifle',
    roleFa: 'تفنگ خط مقدم برد متوسط',
    stats: [['Damage', 'آسیب', 68], ['Fire rate', 'سرعت شلیک', 72], ['Accuracy', 'دقت', 61], ['Range', 'برد', 82], ['Recoil control', 'کنترل ریکویل', 54], ['Mobility', 'تحرک', 66]],
    pros: [['Reliable at mid range', 'در برد متوسط قابل اعتماد'], ['Strong headshot damage', 'آسیب شلیک به سر بالا'], ['Good ammo reserve', 'ذخیرهٔ فشنگ مناسب']],
    cons: [['Hard to control in long bursts', 'کنترل در رگبار طولانی سخت'], ['Slow on close corners', 'در گوشه‌های نزدیک کند'], ['Heavy while sprinting', 'هنگام دویدن سنگین']],
    loadout: [['Compensator', 'جبران‌کننده'], ['Vertical grip', 'دستهٔ عمودی'], ['Tactical sight', 'دوربین تاکتیکی']],
    rangeEn: '12–42 m',
    rangeFa: '۱۲ تا ۴۲ متر',
    rangeStart: 22,
    rangeEnd: 64,
  },
  {
    id: 'smg',
    kind: 'smg',
    en: 'Vector SMG',
    fa: 'اسمی‌جی وکتور',
    clsEn: 'Submachine gun',
    clsFa: 'تفنگ خودکار کوچک',
    roleEn: 'Close-range entry weapon',
    roleFa: 'سلاح ورود برد نزدیک',
    stats: [['Damage', 'آسیب', 46], ['Fire rate', 'سرعت شلیک', 94], ['Accuracy', 'دقت', 58], ['Range', 'برد', 38], ['Recoil control', 'کنترل ریکویل', 62], ['Mobility', 'تحرک', 92]],
    pros: [['Very fast fire rate', 'سرعت شلیک بسیار بالا'], ['Quick movement', 'حرکت سریع'], ['Wins close rooms', 'برندهٔ اتاق‌های نزدیک']],
    cons: [['Falls off at range', 'در برد دور افت می‌کند'], ['Low single-shot damage', 'آسیب تک‌شلیک پایین'], ['Tight ammo budget', 'بودجهٔ فشنگ محدود']],
    loadout: [['Suppressor', 'کاهش‌دهندهٔ صدا'], ['Laser sight', 'نشانه‌گر لیزری'], ['Extended mag', 'خشاب اضافه']],
    rangeEn: '5–24 m',
    rangeFa: '۵ تا ۲۴ متر',
    rangeStart: 8,
    rangeEnd: 40,
  },
  {
    id: 'sniper',
    kind: 'sniper',
    en: 'Longbow SR',
    fa: 'اسنایپر لانگ‌بو',
    clsEn: 'Sniper rifle',
    clsFa: 'تفنگ اسنایپر',
    roleEn: 'Long-range hold weapon',
    roleFa: 'سلاح نگه‌داری برد بلند',
    stats: [['Damage', 'آسیب', 96], ['Fire rate', 'سرعت شلیک', 18], ['Accuracy', 'دقت', 94], ['Range', 'برد', 98], ['Recoil control', 'کنترل ریکویل', 44], ['Mobility', 'تحرک', 34]],
    pros: [['One-shot upper body', 'یک‌شلیک به نیم‌تنهٔ بالا'], ['Controls long sight lines', 'خط دید دور را کنترل می‌کند'], ['High accuracy', 'دقت بالا']],
    cons: [['Slow bolt cycle', 'چرخهٔ کند گلنگدن'], ['Weak in close fights', 'در نبرد نزدیک ضعیف'], ['Heavy movement', 'حرکت سنگین']],
    loadout: [['Long scope', 'اسکوپ برد بلند'], ['Cheek pad', 'بالشتک گونه'], ['Quick bolt', 'گلنگدن سریع']],
    rangeEn: '35–90 m',
    rangeFa: '۳۵ تا ۹۰ متر',
    rangeStart: 58,
    rangeEnd: 96,
  },
  {
    id: 'shotgun',
    kind: 'shotgun',
    en: 'Breacher Shotgun',
    fa: 'شات‌گان بریچر',
    clsEn: 'Pump shotgun',
    clsFa: 'شات‌گان پمپی',
    roleEn: 'Close-quarters breaker',
    roleFa: 'شکنندهٔ نبرد نزدیک',
    stats: [['Damage', 'آسیب', 88], ['Fire rate', 'سرعت شلیک', 24], ['Accuracy', 'دقت', 42], ['Range', 'برد', 26], ['Recoil control', 'کنترل ریکویل', 36], ['Mobility', 'تحرک', 52]],
    pros: [['Huge close damage', 'آسیب عظیم در برد نزدیک'], ['Clears tight corners', 'پاک‌سازی گوشه‌های تنگ'], ['Strong room defence', 'دفاع قوی از اتاق']],
    cons: [['Very short range', 'برد بسیار کوتاه'], ['Punished while reloading', 'هنگام خشاب‌گذاری تنبیه می‌شود'], ['Slow follow-up', 'شلیک بعدی کند']],
    loadout: [['Choke tube', 'لولهٔ چوک'], ['Shell carrier', 'نگهدارندهٔ فشنگ'], ['Tactical stock', 'قنداق تاکتیکی']],
    rangeEn: '2–12 m',
    rangeFa: '۲ تا ۱۲ متر',
    rangeStart: 4,
    rangeEnd: 24,
  },
];

function weaponArt(kind: string): string {
  if (kind === 'sniper') {
    return `<path d="M70 150h270l36-10h90l44-8h120v22H548l-24 14H350l-22 32h-56l-14-32H120v46h-50z" fill="url(#gunBody)" stroke="rgba(255,255,255,.35)" stroke-width="2"/><rect x="390" y="96" width="150" height="30" rx="12" fill="#111820" stroke="rgba(255,255,255,.3)" stroke-width="2"/><circle cx="462" cy="111" r="9" fill="#38bdf8" opacity=".7"/><path d="M140 210h80l20 58h-44l-24-58z" fill="url(#gunBody)" stroke="rgba(255,255,255,.25)" stroke-width="2"/><path d="M300 150v48m20-48v40" stroke="rgba(255,255,255,.25)" stroke-width="3"/>`;
  }
  if (kind === 'smg') {
    return `<path d="M120 140h260l30-12h70l40 12h60v34h-80l-24 24H360l-20 74h-54l-8-74H160v50h-46z" fill="url(#gunBody)" stroke="rgba(255,255,255,.35)" stroke-width="2"/><rect x="300" y="120" width="110" height="26" rx="8" fill="#111820" stroke="rgba(255,255,255,.3)" stroke-width="2"/><path d="M260 198h60l14 54h-44l-14-54z" fill="url(#gunBody)" stroke="rgba(255,255,255,.25)" stroke-width="2"/><path d="M520 140v34h44" stroke="rgba(255,255,255,.3)" stroke-width="4" fill="none"/>`;
  }
  if (kind === 'shotgun') {
    return `<path d="M60 140h420l30 10h110v34H500l-20 18H330l-16 70h-56l-10-70H120v52H70z" fill="url(#gunBody)" stroke="rgba(255,255,255,.35)" stroke-width="2"/><rect x="270" y="152" width="180" height="16" rx="6" fill="#111820" stroke="rgba(255,255,255,.26)" stroke-width="2"/><path d="M190 192h70l16 58h-50l-16-58z" fill="url(#gunBody)" stroke="rgba(255,255,255,.25)" stroke-width="2"/><circle cx="180" cy="176" r="13" fill="none" stroke="rgba(255,255,255,.3)" stroke-width="3"/>`;
  }
  return `<path d="M70 150h250l34-10h80l40-12h100v30H536l-24 16H330l-22 74h-58l-10-74H130v52H70z" fill="url(#gunBody)" stroke="rgba(255,255,255,.35)" stroke-width="2"/><rect x="300" y="112" width="86" height="24" rx="6" fill="#111820" stroke="rgba(255,255,255,.3)" stroke-width="2"/><path d="M360 140v28h30" stroke="rgba(255,255,255,.28)" stroke-width="4" fill="none"/><path d="M190 198h64l14 56h-46l-14-56z" fill="url(#gunBody)" stroke="rgba(255,255,255,.25)" stroke-width="2"/><path d="M90 170v34h50" stroke="rgba(255,255,255,.28)" stroke-width="5" fill="none"/>`;
}

export function renderWeaponIntel(plan: CreationPlan, _design: DesignSystem): SceneResult {
  const { isFa, request, topic } = plan;
  const t = (en: string, fa: string) => (isFa ? fa : en);
  const initial = WEAPONS[0];

  const tabs = WEAPONS.map(
    (weapon, i) =>
      `<button type="button" class="weapon-tab${i === 0 ? ' is-active' : ''}" data-weapon="${weapon.id}" aria-pressed="${i === 0}"><span class="weapon-tab-icon">${icon('gun')}</span><span><strong>${esc(t(weapon.en, weapon.fa))}</strong><small>${esc(t(weapon.clsEn, weapon.clsFa))}</small></span></button>`,
  ).join('');
  const statRows = initial.stats
    .map(
      ([en, fa, value]) =>
        `<div class="stat-row"><span>${esc(t(en, fa))}</span><div class="meter"><span style="width:${value}%"></span></div><strong>${value}</strong></div>`,
    )
    .join('');
  const prosHtml = initial.pros.map(([en, fa]) => `<li>${icon('check')}<span>${esc(t(en, fa))}</span></li>`).join('');
  const consHtml = initial.cons.map(([en, fa]) => `<li>${icon('close')}<span>${esc(t(en, fa))}</span></li>`).join('');
  const loadoutHtml = initial.loadout
    .map(
      ([en, fa], i) =>
        `<div class="slot"><span class="slot-index">${String(i + 1).padStart(2, '0')}</span><span>${esc(t(en, fa))}</span></div>`,
    )
    .join('');

  const body = `<div class="app">
  <h1 class="sr-only">${esc(request)}</h1>
  <header class="topbar">
    <div class="brand"><span class="mark">${icon('crosshair')}</span><div><strong>WEAPON INTELLIGENCE</strong><small>${esc(isFa ? 'تحلیل تخصصی اسلحه' : 'Weapon analysis · stats and loadout')}</small></div></div>
    <div class="topic-chip">${esc(topic || t('Weapon analysis', 'تحلیل اسلحه'))}</div>
  </header>

  <div class="intel">
    <aside class="rail" role="group" aria-label="${esc(t('Weapons', 'اسلحه‌ها'))}">${tabs}</aside>

    <main class="stage">
      <div class="stage-head"><span class="eyebrow">${esc(t('Weapon profile', 'پروفایل اسلحه'))}</span><h2 data-weapon-name>${esc(t(initial.en, initial.fa))}</h2><span class="role-line" data-weapon-role>${esc(t(initial.roleEn, initial.roleFa))}</span></div>
      <div class="art-box" data-testid="weapon-stage">
        <svg class="weapon-art" viewBox="0 0 640 300" role="img" aria-label="${esc(t(initial.en, initial.fa))}">
          <defs>
            <linearGradient id="gunBody" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6b7385"/><stop offset=".5" stop-color="#333b4a"/><stop offset="1" stop-color="#151a22"/></linearGradient>
            <radialGradient id="burst"><stop offset="0" stop-color="#ff8a2a" stop-opacity=".5"/><stop offset="1" stop-color="#ff8a2a" stop-opacity="0"/></radialGradient>
          </defs>
          <rect width="640" height="300" fill="#0d0b0a"/>
          <circle cx="560" cy="80" r="120" fill="url(#burst)"/>
          <g data-weapon-art>${weaponArt(initial.kind)}</g>
          <path d="M40 254h560" stroke="rgba(255,255,255,.12)" stroke-width="2"/>
        </svg>
      </div>
      <div class="range-box"><span class="eyebrow">${esc(t('Effective range', 'برد مؤثر'))}</span><div class="range-track"><span class="range-fill" data-range-fill style="left:${initial.rangeStart}%;width:${initial.rangeEnd - initial.rangeStart}%"></span></div><div class="range-labels"><span>${esc(t('Close', 'نزدیک'))}</span><strong data-range-text>${esc(t(initial.rangeEn, initial.rangeFa))}</strong><span>${esc(t('Long', 'دور'))}</span></div></div>
    </main>

    <aside class="side">
      <section class="panel"><div class="panel-head"><span class="eyebrow">${esc(t('Stats', 'آمار'))}</span><h2>${esc(t('Performance', 'عملکرد'))}</h2></div><div class="stats" data-stats>${statRows}</div></section>
      <section class="panel"><div class="panel-head"><span class="eyebrow">${esc(t('Analysis', 'تحلیل'))}</span><h2>${esc(t('Strengths & weaknesses', 'نقاط قوت و ضعف'))}</h2></div><ul class="pros" data-pros>${prosHtml}</ul><ul class="cons" data-cons>${consHtml}</ul></section>
      <section class="panel"><div class="panel-head"><span class="eyebrow">${esc(t('Loadout', 'لوت‌اوت'))}</span><h2>${esc(t('Recommended build', 'بیلد پیشنهادی'))}</h2></div><div class="loadout" data-loadout>${loadoutHtml}</div></section>
    </aside>
  </div>
</div>`;

  const css = `
.app{display:flex;flex-direction:column;min-height:100dvh;background:radial-gradient(100% 70% at 50% 0%,#24120a 0%,var(--bg) 58%)}
.topbar{display:flex;align-items:center;flex-wrap:wrap;gap:12px;padding:12px 16px;border-bottom:1px solid var(--line);background:rgba(11,9,8,.8);backdrop-filter:blur(14px);position:sticky;top:0;z-index:20}
.brand{display:flex;align-items:center;gap:10px;min-width:0}
.brand strong{display:block;font-family:var(--display);font-size:17px;letter-spacing:.14em}
.brand small{display:block;color:var(--muted);font-size:9.5px;letter-spacing:.13em;text-transform:uppercase}
.topic-chip{margin-inline-start:auto;padding:6px 11px;border-radius:999px;border:1px solid var(--line);background:rgba(255,255,255,.03);color:var(--muted);font-size:11px;max-width:50%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.intel{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;padding:14px;max-width:1420px;margin:0 auto;flex:1;width:100%;align-items:start}
.rail{display:flex;gap:6px;overflow-x:auto;padding:6px;border-radius:16px;border:1px solid var(--line);background:rgba(21,17,16,.86)}
.weapon-tab{display:flex;align-items:center;gap:8px;flex:none;padding:9px 10px;border-radius:12px;border:1px solid transparent;background:transparent;color:var(--muted);text-align:start}
.weapon-tab-icon{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:9px;border:1px solid var(--line);color:var(--muted);flex:none}
.weapon-tab strong{display:block;font-size:11.5px;color:inherit}
.weapon-tab small{display:block;font-size:9.5px;opacity:.75}
.weapon-tab.is-active{border-color:color-mix(in srgb,var(--accent) 55%,transparent);background:color-mix(in srgb,var(--accent) 12%,transparent);color:var(--ink)}
.weapon-tab.is-active .weapon-tab-icon{border-color:color-mix(in srgb,var(--accent) 45%,transparent);color:var(--accent)}
.stage{display:flex;flex-direction:column;gap:10px;min-width:0}
.stage-head{margin-bottom:2px}
.eyebrow{display:block;font-size:9px;font-weight:700;letter-spacing:.22em;text-transform:uppercase;color:var(--accent);margin-bottom:3px}
h2{font-family:var(--display);font-size:26px;line-height:1.05}
.role-line{display:block;color:var(--muted);font-size:11px;letter-spacing:.06em;margin-top:4px}
.art-box{border-radius:20px;overflow:hidden;border:1px solid color-mix(in srgb,var(--accent) 30%,transparent);background:#0d0b0a;box-shadow:0 24px 60px rgba(0,0,0,.5)}
.weapon-art{display:block;width:100%;height:auto}
.range-box{padding:12px 14px;border-radius:16px;border:1px solid var(--line);background:rgba(255,255,255,.025)}
.range-track{position:relative;height:8px;border-radius:999px;background:rgba(255,255,255,.1);margin:8px 0 6px}
.range-fill{position:absolute;top:0;bottom:0;border-radius:999px;background:linear-gradient(90deg,var(--accent2),var(--accent));box-shadow:0 0 16px color-mix(in srgb,var(--accent) 50%,transparent);transition:left .45s var(--ease),width .45s var(--ease)}
.range-labels{display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:10px;color:var(--muted);letter-spacing:.08em;text-transform:uppercase}
.range-labels strong{font-family:var(--mono);font-size:11px;color:var(--ink);text-transform:none;letter-spacing:0}
.side{display:flex;flex-direction:column;gap:12px;min-width:0}
.panel{padding:14px;border-radius:20px;border:1px solid var(--line);background:linear-gradient(160deg,rgba(21,17,16,.92),rgba(9,7,6,.96));box-shadow:0 18px 44px rgba(0,0,0,.3)}
.panel-head{margin-bottom:10px}
.stats{display:grid;gap:9px}
.stat-row{display:grid;grid-template-columns:100px minmax(0,1fr) 30px;align-items:center;gap:8px;font-size:11px;color:var(--muted)}
.stat-row strong{text-align:end;font-family:var(--mono);font-size:10.5px;color:var(--ink)}
.pros,.cons{list-style:none;margin:0;padding:0;display:grid;gap:7px}
.pros{margin-bottom:10px}
.pros li,.cons li{display:flex;align-items:flex-start;gap:8px;padding:8px 10px;border-radius:11px;border:1px solid var(--line);background:rgba(255,255,255,.025);font-size:11.5px;line-height:1.45;color:var(--ink)}
.pros li .ic{color:var(--accent2);width:15px;height:15px;margin-top:1px}
.cons li .ic{color:#ff6b6b;width:15px;height:15px;margin-top:1px}
.loadout{display:grid;gap:7px}
.slot{display:flex;align-items:center;gap:9px;padding:9px 11px;border-radius:12px;border:1px solid var(--line);background:rgba(255,255,255,.03);font-size:12px;font-weight:600;color:var(--ink)}
.slot-index{font-family:var(--mono);font-size:10px;color:var(--accent)}
@media (min-width:1000px){
  .intel{grid-template-columns:210px minmax(0,1fr) 330px;gap:16px;padding:16px}
  .rail{flex-direction:column;position:sticky;top:76px}
  .weapon-tab{width:100%}
  .side{position:sticky;top:76px;max-height:calc(100dvh - 92px);overflow:auto}
}
@media (max-width:640px){
  .topbar{padding:10px 12px}
  .topic-chip{display:none}
  .intel{padding:10px;gap:12px}
  .stage-head h2{font-size:23px}
  .panel{padding:12px}
  .stat-row{grid-template-columns:88px minmax(0,1fr) 28px}
}
`;

  const script = `
(function(){
  var WEAPONS = ${JSON.stringify(
    WEAPONS.map((weapon) => ({
      id: weapon.id,
      kind: weapon.kind,
      name: isFa ? weapon.fa : weapon.en,
      role: isFa ? weapon.roleFa : weapon.roleEn,
      stats: weapon.stats.map(([en, fa, value]) => ({ label: isFa ? fa : en, value: value })),
      pros: weapon.pros.map(([en, fa]) => (isFa ? fa : en)),
      cons: weapon.cons.map(([en, fa]) => (isFa ? fa : en)),
      loadout: weapon.loadout.map(([en, fa]) => (isFa ? fa : en)),
      range: isFa ? weapon.rangeFa : weapon.rangeEn,
      rangeStart: weapon.rangeStart,
      rangeEnd: weapon.rangeEnd,
    })),
  )};
  var ART = ${JSON.stringify(
    Object.fromEntries(WEAPONS.map((weapon) => [weapon.id, weaponArt(weapon.kind)])),
  )};
  var tabs = Array.prototype.slice.call(document.querySelectorAll('.weapon-tab'));
  var current = WEAPONS[0];

  function render(weapon) {
    current = weapon;
    var name = document.querySelector('[data-weapon-name]');
    var role = document.querySelector('[data-weapon-role]');
    var art = document.querySelector('[data-weapon-art]');
    var stats = document.querySelector('[data-stats]');
    var pros = document.querySelector('[data-pros]');
    var cons = document.querySelector('[data-cons]');
    var loadout = document.querySelector('[data-loadout]');
    var fill = document.querySelector('[data-range-fill]');
    var range = document.querySelector('[data-range-text]');
    if (name) name.textContent = weapon.name;
    if (role) role.textContent = weapon.role;
    if (art) art.innerHTML = ART[weapon.id] || '';
    if (stats) {
      stats.innerHTML = '';
      weapon.stats.forEach(function(stat) {
        var row = document.createElement('div');
        row.className = 'stat-row';
        row.innerHTML = '<span>' + stat.label + '</span><div class="meter"><span style="width:' + stat.value + '%"></span></div><strong>' + stat.value + '</strong>';
        stats.appendChild(row);
      });
    }
    if (pros) {
      pros.innerHTML = '';
      weapon.pros.forEach(function(text) {
        var li = document.createElement('li');
        li.innerHTML = ${JSON.stringify(icon('check'))} + '<span>' + text + '</span>';
        pros.appendChild(li);
      });
    }
    if (cons) {
      cons.innerHTML = '';
      weapon.cons.forEach(function(text) {
        var li = document.createElement('li');
        li.innerHTML = ${JSON.stringify(icon('close'))} + '<span>' + text + '</span>';
        cons.appendChild(li);
      });
    }
    if (loadout) {
      loadout.innerHTML = '';
      weapon.loadout.forEach(function(text, i) {
        var slot = document.createElement('div');
        slot.className = 'slot';
        slot.innerHTML = '<span class="slot-index">0' + (i + 1) + '</span><span>' + text + '</span>';
        loadout.appendChild(slot);
      });
    }
    if (fill) {
      fill.style.left = weapon.rangeStart + '%';
      fill.style.width = (weapon.rangeEnd - weapon.rangeStart) + '%';
    }
    if (range) range.textContent = weapon.range;
    tabs.forEach(function(tab) {
      var on = tab.getAttribute('data-weapon') === weapon.id;
      tab.classList.toggle('is-active', on);
      tab.setAttribute('aria-pressed', String(on));
    });
  }

  tabs.forEach(function(tab) {
    tab.addEventListener('click', function() {
      var id = tab.getAttribute('data-weapon');
      for (var i = 0; i < WEAPONS.length; i++) if (WEAPONS[i].id === id) render(WEAPONS[i]);
    });
  });
  render(current);
})();
`;

  return { palette: PALETTE, output: { body, css, script } };
}
