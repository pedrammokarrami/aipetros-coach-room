/**
 * Game character design — the "game character" creation.
 *
 * A character sheet: large concept art, class switcher, palettes, attribute
 * bars and abilities. Follows the original UIX Maker `ImagePillar` /
 * `StatBars` / `Collection` block shapes and the `rpg-codex` design system.
 */
import type { CreationPlan } from '../classify';
import type { DesignSystem, Palette, SceneOutput } from '../core';
import { esc, icon, pick } from '../core';

export interface SceneResult {
  palette: Palette;
  output: SceneOutput;
}

const PALETTE: Palette = {
  bg: '#0b0714',
  surface: '#171126',
  surface2: '#221834',
  ink: '#f6f1ff',
  muted: '#a99bc4',
  accent: '#a78bfa',
  accent2: '#f0c46a',
  line: 'rgba(255,255,255,.1)',
};

interface ClassDef {
  id: string;
  en: string;
  fa: string;
  roleEn: string;
  roleFa: string;
  descEn: string;
  descFa: string;
  stats: Array<[string, string, number]>;
  abilities: Array<[string, string, string]>;
  pros: Array<[string, string]>;
  cons: Array<[string, string]>;
  scheme: [string, string];
}

const SCHEMES: Array<[string, string, string]> = [
  ['#a78bfa', '#f0c46a', 'Arcane dusk'],
  ['#ff7a1a', '#ffd166', 'Ember forge'],
  ['#38bdf8', '#a5f3fc', 'Frost glass'],
];

const CLASSES: ClassDef[] = [
  {
    id: 'warrior',
    en: 'Vanguard',
    fa: 'پیشتاز',
    roleEn: 'Front-line guardian',
    roleFa: 'نگهبان خط مقدم',
    descEn: 'A shield-first fighter in etched plate. Holds the line, takes the hit and gives the squad the space it needs to breathe.',
    descFa: 'جنگنده‌ای سپردار در زرهٔ حکاکی‌شده. خط را نگه می‌دارد، ضربه را می‌گیرد و فضای لازم را به گروه می‌دهد تا نفس بکشد.',
    stats: [['Strength', 'قدرت', 88], ['Defence', 'دفاع', 92], ['Speed', 'سرعت', 46], ['Courage', 'شهامت', 90]],
    abilities: [['Shield wall', 'دیوار سپر', 'shield'], ['Ground slam', 'کوبش زمین', 'flame'], ['Rally cry', 'فریاد بیداری', 'flag']],
    pros: [['Holds choke points', 'گلوگاه‌ها را نگه می‌دارد'], ['High defence', 'دفاع بالا'], ['Team anchor', 'لنگر تیم']],
    cons: [['Slow rotation', 'چرخش کند'], ['Short range', 'برد کوتاه'], ['Needs healer support', 'به پشتیبانی درمانگر نیاز دارد']],
    scheme: ['#ff7a1a', '#ffd166'],
  },
  {
    id: 'rogue',
    en: 'Nightstep',
    fa: 'قدم‌شب',
    roleEn: 'Silent infiltrator',
    roleFa: 'نفوذی خاموش',
    descEn: 'A hooded scout with twin blades and a quick exit. Strikes from the dark, marks the weak point and is already gone.',
    descFa: 'پیشاهنگ کلاه‌دار با دو تیغه و راه فرار سریع. از تاریکی ضربه می‌زند، نقطهٔ ضعف را علامت می‌زند و دیگر رفته است.',
    stats: [['Strength', 'قدرت', 52], ['Defence', 'دفاع', 44], ['Speed', 'سرعت', 93], ['Courage', 'شهامت', 68]],
    abilities: [['Shadow step', 'قدم سایه', 'eye'], ['Twin cut', 'برش دوقلو', 'bolt'], ['Smoke veil', 'پردهٔ دود', 'layers']],
    pros: [['Fast entry', 'ورود سریع'], ['High burst damage', 'آسیب انفجاری بالا'], ['Hard to spot', 'پیدا کردنش سخت']],
    cons: [['Fragile', 'شکننده'], ['Needs cover', 'به سنگر نیاز دارد'], ['Low team defence', 'دفاع تیمی پایین']],
    scheme: ['#a78bfa', '#27d9c4'],
  },
  {
    id: 'mage',
    en: 'Arcanist',
    fa: 'جادوگر',
    roleEn: 'Arcane controller',
    roleFa: 'کنترل‌کنندهٔ آرکین',
    descEn: 'A scholar of the old circles, carrying a staff that hums in the rain. Shapes the field with light and gravity before the fight begins.',
    descFa: 'دانشمندی از دایره‌های کهن با عصایی که زیر باران زمزمه می‌کند. پیش از شروع نبرد، میدان را با نور و گرانش شکل می‌دهد.',
    stats: [['Strength', 'قدرت', 36], ['Defence', 'دفاع', 42], ['Speed', 'سرعت', 58], ['Courage', 'شهامت', 86]],
    abilities: [['Arcane lance', 'نیزهٔ آرکین', 'spark'], ['Gravity well', 'چاه گرانش', 'target'], ['Ward', 'سپر جادویی', 'shield']],
    pros: [['Area control', 'کنترل منطقه'], ['Long range', 'برد بلند'], ['Team support', 'پشتیبانی تیم']],
    cons: [['Low defence', 'دفاع پایین'], ['Punished up close', 'در نبرد نزدیک تنبیه می‌شود'], ['Slow cast', 'اجرای کند']],
    scheme: ['#a78bfa', '#f0c46a'],
  },
];

function heroArt(kind: string): string {
  const accessory =
    kind === 'warrior'
      ? `<path d="M118 250h44v150h-44z" fill="#111827" stroke="rgba(255,255,255,.3)" stroke-width="2"/><path d="M122 256h36v12h-36z" fill="var(--c2)"/><path d="M352 236l34 22-8 222-30 6z" fill="#263042" stroke="rgba(255,255,255,.3)" stroke-width="2"/><path d="M350 300l30 6" stroke="rgba(255,255,255,.35)" stroke-width="3"/>`
      : kind === 'rogue'
        ? `<path d="M316 320l58 58-12 12-58-58z" fill="#e5e7eb"/><path d="M352 300l64 62-8 8-64-62z" fill="#cbd5e1"/><path d="M136 372l-56 54 10 10 56-54z" fill="#cbd5e1"/>`
        : `<path d="M366 150v310" stroke="var(--c2)" stroke-width="6" stroke-linecap="round"/><circle cx="366" cy="140" r="26" fill="var(--c1)" opacity=".85"/><circle cx="366" cy="140" r="44" fill="none" stroke="var(--c2)" stroke-width="1.5" opacity=".5"/><path d="M342 118a32 32 0 0 1 48 0" fill="none" stroke="#fff" stroke-width="2" opacity=".6"/>`;
  const hood =
    kind === 'rogue'
      ? `<path d="M168 126c14-58 70-88 126-72 40 12 64 48 58 92l-42-8c12-34-12-62-52-58-40 4-58 30-56 66z" fill="var(--c1)" opacity=".95"/>`
      : `<path d="M196 118c8-32 36-52 74-52s66 20 74 52l-18 8c-8-22-28-36-56-36s-48 14-56 36z" fill="var(--c1)"/>`;
  return `<svg class="hero-art-svg" data-art="${kind}" viewBox="0 0 440 560" role="img" aria-label="${esc(kind)} character concept">
  <defs>
    <radialGradient id="aura-${kind}"><stop offset="0" stop-color="var(--c1)" stop-opacity=".42"/><stop offset="1" stop-color="var(--c1)" stop-opacity="0"/></radialGradient>
    <linearGradient id="armor-${kind}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3b4560"/><stop offset=".5" stop-color="#1d2233"/><stop offset="1" stop-color="#11141f"/></linearGradient>
    <linearGradient id="trim-${kind}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--c2)"/><stop offset="1" stop-color="var(--c1)"/></linearGradient>
  </defs>
  <circle cx="220" cy="250" r="220" fill="url(#aura-${kind})"/>
  <circle cx="220" cy="250" r="188" fill="none" stroke="var(--c1)" stroke-width="1.5" opacity=".35" stroke-dasharray="6 10"/>
  <ellipse cx="220" cy="510" rx="150" ry="22" fill="#000" opacity=".45"/>
  <g class="hero-figure">
    <path d="M136 168c-58 86-56 232-22 330h212c34-98 36-244-22-330z" fill="var(--c1)" opacity=".62"/>
    <path d="M144 192c52-30 116-30 168 0l24 74-40 16-14-42c-4 58-6 96 8 158l-52 26-52-26c14-62 12-100 8-158l-14 42-40-16z" fill="url(#armor-${kind})" stroke="rgba(255,255,255,.28)" stroke-width="2"/>
    <path d="M184 258l36 26 36-26 8 42-44 24-44-24z" fill="url(#trim-${kind})" opacity=".9"/>
    <path d="M176 300h88v14h-88z" fill="#0f131e"/>
    <path d="M192 398l-18 104h34l14-88 14 88h34l-18-104z" fill="url(#armor-${kind})" stroke="rgba(255,255,255,.24)" stroke-width="2"/>
    <path d="M178 492h46v18h-52zM236 492h46l6 18h-52z" fill="#0d1018"/>
    <circle cx="228" cy="150" r="52" fill="url(#armor-${kind})" stroke="rgba(255,255,255,.3)" stroke-width="2"/>
    ${hood}
    <path d="M200 150h56v12h-56z" fill="#0a0d14"/>
    <circle cx="206" cy="156" r="5" fill="var(--c2)"/><circle cx="250" cy="156" r="5" fill="var(--c2)"/>
    ${accessory}
  </g>
  <g fill="var(--c2)" opacity=".85"><circle cx="88" cy="160" r="4"/><circle cx="360" cy="190" r="6"/><circle cx="96" cy="380" r="5"/><circle cx="346" cy="430" r="4"/></g>
</svg>`;
}

export function renderCharacter(plan: CreationPlan, _design: DesignSystem): SceneResult {
  const { isFa, request, seed } = plan;
  const initial = CLASSES[0];

  const paletteChips = SCHEMES.map(
    ([c1, c2, en], i) =>
      `<button type="button" class="scheme${i === 0 ? ' is-active' : ''}" data-scheme="${i}" style="--c1:${c1};--c2:${c2}" aria-label="${esc(en)}" aria-pressed="${i === 0}"><span></span></button>`,
  ).join('');

  const classTabs = CLASSES.map(
    (cls, i) =>
      `<button type="button" class="chip class-chip${i === 0 ? ' is-active' : ''}" data-class="${cls.id}" aria-pressed="${i === 0}">${esc(isFa ? cls.fa : cls.en)}</button>`,
  ).join('');

  const statRows = initial.stats
    .map(
      ([en, fa, value]) =>
        `<div class="stat-row"><span>${esc(isFa ? fa : en)}</span><div class="meter"><span style="width:${value}%"></span></div><strong>${value}</strong></div>`,
    )
    .join('');
  const abilityRows = initial.abilities
    .map(
      ([en, fa, glyph]) =>
        `<li class="ability"><span class="ability-icon">${icon(glyph)}</span><span>${esc(isFa ? fa : en)}</span></li>`,
    )
    .join('');
  const prosHtml = initial.pros.map(([en, fa]) => `<li>${icon('check')}<span>${esc(isFa ? fa : en)}</span></li>`).join('');
  const consHtml = initial.cons.map(([en, fa]) => `<li>${icon('close')}<span>${esc(isFa ? fa : en)}</span></li>`).join('');

  const body = `<div class="app">
  <h1 class="sr-only">${esc(request)}</h1>
  <header class="topbar">
    <div class="brand"><span class="mark">${icon('shield')}</span><div><strong>CHARACTER PROFILE</strong><small>${esc(pick(isFa, 'Character guide', 'راهنمای شخصیت'))}</small></div></div>
    <div class="class-tabs" role="group" aria-label="${esc(pick(isFa, 'Class', 'کلاس'))}">${classTabs}</div>
    <span class="sheet-id">CD-${String(seed % 900 + 100).padStart(3, '0')}</span>
  </header>

  <div class="sheet">
    <main class="art-board">
      <div class="art-stage" style="--c1:${initial.scheme[0]};--c2:${initial.scheme[1]}">
        ${CLASSES.map((cls) => heroArt(cls.id)).join('')}
      </div>
      <div class="art-foot"><span class="eyebrow">${esc(pick(isFa, 'Concept art', 'طرح مفهومی'))}</span><span>${esc(pick(isFa, 'Turnaround approved · 3 poses', 'نماهای مختلف تأیید شد · ۳ حالت'))}</span></div>
    </main>

    <aside class="info">
      <section class="panel">
        <span class="eyebrow">${esc(pick(isFa, 'Character', 'شخصیت'))}</span>
        <h2 data-class-name>${esc(isFa ? initial.fa : initial.en)}</h2>
        <span class="role-line" data-class-role>${esc(isFa ? initial.roleFa : initial.roleEn)}</span>
        <p class="desc" data-class-desc>${esc(isFa ? initial.descFa : initial.descEn)}</p>
      </section>

      <section class="panel">
        <span class="eyebrow">${esc(pick(isFa, 'Palette', 'پالت'))}</span>
        <div class="schemes" role="group" aria-label="${esc(pick(isFa, 'Colour schemes', 'طرح رنگ‌ها'))}">${paletteChips}</div>
        <p class="panel-note">${esc(pick(isFa, 'The scheme recolours the armour trim and the aura.', 'این طرح رنگ، حاشیهٔ زره و هاله را تغییر می‌دهد.'))}</p>
      </section>

      <section class="panel">
        <span class="eyebrow">${esc(pick(isFa, 'Attributes', 'ویژگی‌ها'))}</span>
        <div class="stats" data-stats>${statRows}</div>
      </section>

      <section class="panel">
        <span class="eyebrow">${esc(pick(isFa, 'Abilities', 'توانایی‌ها'))}</span>
        <ul class="abilities" data-abilities>${abilityRows}</ul>
      </section>

      <section class="panel">
        <span class="eyebrow">${esc(pick(isFa, 'Analysis', 'تحلیل'))}</span>
        <h3 class="panel-title">${esc(pick(isFa, 'Strengths & weaknesses', 'نقاط قوت و ضعف'))}</h3>
        <div class="pros-grid">
          <ul class="pros" data-pros>${prosHtml}</ul>
          <ul class="cons" data-cons>${consHtml}</ul>
        </div>
      </section>
    </aside>
  </div>
</div>`;

  const css = `
.app{display:flex;flex-direction:column;min-height:100dvh;background:radial-gradient(110% 80% at 50% 0%,#1c1233 0%,var(--bg) 58%)}
.topbar{display:flex;align-items:center;flex-wrap:wrap;gap:12px;padding:12px 16px;border-bottom:1px solid var(--line);background:rgba(11,7,20,.76);backdrop-filter:blur(14px);position:sticky;top:0;z-index:20}
.brand{display:flex;align-items:center;gap:10px;min-width:0}
.brand strong{display:block;font-family:var(--display);font-size:17px;letter-spacing:.14em}
.brand small{display:block;color:var(--muted);font-size:9.5px;letter-spacing:.15em;text-transform:uppercase}
.class-tabs{display:flex;gap:5px;margin-inline:auto;padding:4px;border-radius:999px;border:1px solid var(--line);background:rgba(255,255,255,.03)}
.class-chip{cursor:pointer}
.sheet-id{font-family:var(--mono);font-size:10px;color:var(--muted);letter-spacing:.1em;margin-inline-start:auto}
.sheet{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;padding:14px;max-width:1320px;margin:0 auto;flex:1;width:100%;align-items:start}
.art-board{border:1px solid var(--line);border-radius:24px;background:linear-gradient(160deg,rgba(34,24,52,.86),rgba(8,5,15,.95));padding:14px;box-shadow:0 30px 80px rgba(0,0,0,.5);min-width:0}
.art-stage{position:relative;aspect-ratio:440/560;width:min(100%,520px);margin-inline:auto;border-radius:18px;overflow:hidden;background:radial-gradient(80% 70% at 50% 30%,color-mix(in srgb,var(--c1) 20%,transparent),rgba(6,4,12,.7))}
.hero-art-svg{position:absolute;inset:0;width:100%;height:100%;display:block;opacity:0;transform:scale(.97);transition:opacity .45s ease,transform .45s var(--ease);animation:none}
.hero-art-svg.is-active{opacity:1;transform:none;animation:popIn .6s var(--ease) both}
.art-foot{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-top:10px;color:var(--muted);font-size:10.5px}
.eyebrow{display:block;font-size:9.5px;font-weight:700;letter-spacing:.22em;text-transform:uppercase;color:var(--accent2);margin-bottom:4px}
h2{font-family:var(--display);font-size:32px;line-height:1.05;letter-spacing:.03em}
.info{display:flex;flex-direction:column;gap:12px;min-width:0}
.panel{padding:14px;border-radius:20px;border:1px solid var(--line);background:linear-gradient(160deg,rgba(23,17,38,.9),rgba(8,5,15,.95));box-shadow:0 18px 44px rgba(0,0,0,.32)}
.role-line{display:block;color:var(--accent);font-size:10.5px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;margin:6px 0 8px}
.desc{color:var(--muted);font-size:12.5px;line-height:1.65}
.schemes{display:flex;gap:9px}
.scheme{width:44px;height:44px;padding:3px;border-radius:14px;border:1px solid var(--line);background:transparent;transition:transform .2s,border-color .2s}
.scheme span{display:block;width:100%;height:100%;border-radius:10px;background:linear-gradient(135deg,var(--c1),var(--c2));box-shadow:inset 0 0 10px rgba(0,0,0,.25)}
.scheme:hover{transform:translateY(-2px)}
.scheme.is-active{border-color:var(--accent2);box-shadow:0 0 0 2px color-mix(in srgb,var(--accent2) 35%,transparent)}
.panel-note{margin-top:9px;color:var(--muted);font-size:10.5px;line-height:1.5}
.stats{display:grid;gap:9px;margin-top:4px}
.stat-row{display:grid;grid-template-columns:92px minmax(0,1fr) 30px;align-items:center;gap:8px;font-size:11px;color:var(--muted)}
.stat-row strong{text-align:end;font-family:var(--mono);font-size:10.5px;color:var(--ink)}
.abilities{list-style:none;margin:4px 0 0;padding:0;display:grid;gap:7px}
.ability{display:flex;align-items:center;gap:9px;padding:9px 11px;border-radius:12px;border:1px solid var(--line);background:rgba(255,255,255,.03);font-size:12px;font-weight:600;color:var(--ink)}
.ability-icon{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:9px;border:1px solid color-mix(in srgb,var(--accent2) 35%,transparent);background:color-mix(in srgb,var(--accent2) 12%,transparent);color:var(--accent2);flex:none}
.panel-title{font-family:var(--body);font-size:13px;font-weight:700;margin:0 0 10px}
.pros-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
.pros,.cons{list-style:none;margin:0;padding:0;display:grid;gap:7px}
.pros li,.cons li{display:flex;align-items:flex-start;gap:7px;padding:8px 9px;border-radius:11px;border:1px solid var(--line);background:rgba(255,255,255,.025);font-size:11px;line-height:1.4;color:var(--ink)}
.pros li .ic{width:14px;height:14px;color:var(--accent2);margin-top:1px;flex:none}
.cons li .ic{width:14px;height:14px;color:#ff6b6b;margin-top:1px;flex:none}
@media (min-width:960px){
  .sheet{grid-template-columns:minmax(0,1.05fr) minmax(340px,.85fr);gap:16px;padding:16px}
  .info{position:sticky;top:76px;max-height:calc(100dvh - 92px);overflow:auto}
  .art-stage{width:min(100%,560px)}
}
@media (max-width:640px){
  .topbar{padding:10px 12px}
  .class-tabs{order:3;width:100%;justify-content:center;margin-inline:0}
  .sheet-id{margin-inline-start:0}
  .sheet{padding:10px;gap:12px}
  .art-board,.panel{padding:12px}
  h2{font-size:26px}
}
`;

  const script = `
(function(){
  var CLASSES = ${JSON.stringify(
    CLASSES.map((cls) => ({
      id: cls.id,
      name: isFa ? cls.fa : cls.en,
      role: isFa ? cls.roleFa : cls.roleEn,
      desc: isFa ? cls.descFa : cls.descEn,
      stats: cls.stats.map(([en, fa, value]) => ({ label: isFa ? fa : en, value: value })),
      abilities: cls.abilities.map(([en, fa, glyph]) => ({ label: isFa ? fa : en, glyph: glyph })),
      pros: cls.pros.map(([en, fa]) => (isFa ? fa : en)),
      cons: cls.cons.map(([en, fa]) => (isFa ? fa : en)),
      scheme: cls.scheme,
    })),
  )};
  var ICONS = ${JSON.stringify(Object.fromEntries(Array.from(new Set([...CLASSES.flatMap((cls) => cls.abilities.map(([, , glyph]) => glyph)), 'check', 'close'])).map((name) => [name, icon(name)])))};
  var tabs = Array.prototype.slice.call(document.querySelectorAll('.class-chip'));
  var schemes = Array.prototype.slice.call(document.querySelectorAll('.scheme'));
  var arts = Array.prototype.slice.call(document.querySelectorAll('.hero-art-svg'));
  var stage = document.querySelector('.art-stage');
  var current = CLASSES[0];

  function render(cls) {
    current = cls;
    var name = document.querySelector('[data-class-name]');
    var role = document.querySelector('[data-class-role]');
    var desc = document.querySelector('[data-class-desc]');
    var stats = document.querySelector('[data-stats]');
    var abilities = document.querySelector('[data-abilities]');
    var pros = document.querySelector('[data-pros]');
    var cons = document.querySelector('[data-cons]');
    if (name) name.textContent = cls.name;
    if (role) role.textContent = cls.role;
    if (desc) desc.textContent = cls.desc;
    if (stats) {
      stats.innerHTML = '';
      cls.stats.forEach(function(stat) {
        var row = document.createElement('div');
        row.className = 'stat-row';
        row.innerHTML = '<span>' + stat.label + '</span><div class="meter"><span style="width:' + stat.value + '%"></span></div><strong>' + stat.value + '</strong>';
        stats.appendChild(row);
      });
    }
    if (abilities) {
      abilities.innerHTML = '';
      cls.abilities.forEach(function(ability) {
        var li = document.createElement('li');
        li.className = 'ability';
        li.innerHTML = '<span class="ability-icon">' + (ICONS[ability.glyph] || '') + '</span><span>' + ability.label + '</span>';
        abilities.appendChild(li);
      });
    }
    if (pros) {
      pros.innerHTML = '';
      cls.pros.forEach(function(text) {
        var li = document.createElement('li');
        li.innerHTML = (ICONS.check || '') + '<span>' + text + '</span>';
        pros.appendChild(li);
      });
    }
    if (cons) {
      cons.innerHTML = '';
      cls.cons.forEach(function(text) {
        var li = document.createElement('li');
        li.innerHTML = (ICONS.close || '') + '<span>' + text + '</span>';
        cons.appendChild(li);
      });
    }
    arts.forEach(function(art) {
      var on = art.getAttribute('data-art') === cls.id;
      art.classList.toggle('is-active', on);
      art.style.display = on ? 'block' : 'none';
    });
    tabs.forEach(function(tab) {
      var on = tab.getAttribute('data-class') === cls.id;
      tab.classList.toggle('is-active', on);
      tab.setAttribute('aria-pressed', String(on));
    });
    if (stage) {
      stage.style.setProperty('--c1', cls.scheme[0]);
      stage.style.setProperty('--c2', cls.scheme[1]);
    }
    schemes.forEach(function(chip, i) {
      var on = i === 0;
      chip.classList.toggle('is-active', on);
      chip.setAttribute('aria-pressed', String(on));
    });
  }

  tabs.forEach(function(tab) {
    tab.addEventListener('click', function() {
      var id = tab.getAttribute('data-class');
      for (var i = 0; i < CLASSES.length; i++) if (CLASSES[i].id === id) render(CLASSES[i]);
    });
  });
  schemes.forEach(function(chip, index) {
    chip.addEventListener('click', function() {
      var colors = ${JSON.stringify(SCHEMES.map(([c1, c2]) => [c1, c2]))};
      var pair = colors[index] || colors[0];
      if (stage) {
        stage.style.setProperty('--c1', pair[0]);
        stage.style.setProperty('--c2', pair[1]);
      }
      schemes.forEach(function(node, i) {
        var on = i === index;
        node.classList.toggle('is-active', on);
        node.setAttribute('aria-pressed', String(on));
      });
    });
  });
  render(current);
})();
`;

  return { palette: PALETTE, output: { body, css, script } };
}
