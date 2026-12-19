/**
 * Tomb Raider-inspired inventory interface.
 *
 * A camp inventory: category rail, item grid, item detail and survivor status.
 * The layout follows the original UIX Maker `Collection` block vocabulary
 * (items with meta, description, tags and facts) in the cinematic-story
 * design system. Everything is composed locally in demo mode.
 */
import type { CreationPlan } from '../classify';
import type { DesignSystem, Palette, SceneOutput } from '../core';
import { esc, hashOf, icon, pick } from '../core';

export interface SceneResult {
  palette: Palette;
  output: SceneOutput;
}

const PALETTE: Palette = {
  bg: '#06100e',
  surface: '#0c1a17',
  surface2: '#132724',
  ink: '#f4eedf',
  muted: '#9cafaa',
  accent: '#e0b45c',
  accent2: '#3fb8a6',
  line: 'rgba(255,255,255,.1)',
};

interface Item {
  id: string;
  category: string;
  en: string;
  fa: string;
  descEn: string;
  descFa: string;
  icon: string;
  quantity: number;
  rarity: 'common' | 'rare' | 'legendary';
  statEn: [string, string, string];
  statFa: [string, string, string];
}

const CATEGORIES: Array<{ id: string; en: string; fa: string; icon: string }> = [
  { id: 'all', en: 'All items', fa: 'همهٔ آیتم‌ها', icon: 'grid' },
  { id: 'weapons', en: 'Weapons', fa: 'سلاح‌ها', icon: 'bow' },
  { id: 'gear', en: 'Gear', fa: 'تجهیزات', icon: 'backpack' },
  { id: 'relics', en: 'Relics', fa: 'آثار باستانی', icon: 'gem' },
  { id: 'documents', en: 'Documents', fa: 'اسناد', icon: 'doc' },
  { id: 'resources', en: 'Resources', fa: 'منابع', icon: 'bolt' },
];

const ITEMS: Item[] = [
  { id: 'bow', category: 'weapons', en: 'Recurve Bow', fa: 'کمان بازگشتی', descEn: 'Hand-carved from ash wood and strung with waxed sinew. Silent at range; the arrow drops more than a rifle at distance.', descFa: 'از چوب زبان‌گنجشک دست‌ساز شده و با سینوس موم‌اندود زه شده است. در برد ساکت است؛ تیر از تفنگ بیشتر افت می‌کند.', icon: 'bow', quantity: 1, rarity: 'rare', statEn: ['Damage', '72', '72'], statFa: ['آسیب', '۷۲', '72'] },
  { id: 'axe', category: 'weapons', en: 'Climbing Axe', fa: 'تبر کوهنوردی', descEn: 'A balanced pick with a wrapped grip. It bites into timber and ice, and it is the fastest answer when a wolf gets too close.', descFa: 'یک تبر متعادل با دستهٔ پیچیده. در چوب و یخ فرو می‌رود و وقتی گرگ نزدیک می‌شود سریع‌ترین جواب است.', icon: 'axe', quantity: 1, rarity: 'common', statEn: ['Damage', '58', '58'], statFa: ['آسیب', '۵۸', '58'] },
  { id: 'pistol', category: 'weapons', en: 'Heavy Pistol', fa: 'کلت سنگین', descEn: 'A weathered service pistol kept in a waxed holster. Heavy rounds, a slow reload, and very little patience for rust.', descFa: 'کلت فرسودهٔ سرویس در غلاف موم‌اندود. گلوله‌های سنگین، خشاب‌گذاری کند و تحمل بسیار کمی برای زنگ‌زدگی.', icon: 'gun', quantity: 1, rarity: 'rare', statEn: ['Damage', '81', '81'], statFa: ['آسیب', '۸۱', '81'] },
  { id: 'rope', category: 'gear', en: 'Climbing Rope', fa: 'طناب کوهنوردی', descEn: 'Forty metres of braided rope with a forged hook. Reach ledges you cannot climb; carry it dry whenever you can.', descFa: 'چهل متر طناب بافته‌شده با قلاب فورج‌شده. به لبه‌هایی می‌رسد که نمی‌توانی از آن‌ها بالا بروی؛ هر وقت می‌توانی خشک نگهش دار.', icon: 'rope', quantity: 1, rarity: 'common', statEn: ['Reach', '40 m', '80'], statFa: ['بُرد', '۴۰ متر', '80'] },
  { id: 'lantern', category: 'gear', en: 'Storm Lantern', fa: 'فانوس طوفان', descEn: 'A brass lantern with a hooded flame. It keeps the dark off your hands and holds warmth when the wind starts pulling at the camp.', descFa: 'فانوسی برنجی با شعلهٔ پوشیده. تاریکی را از دست‌هایت دور می‌کند و وقتی باد به اردوگاه می‌خورد، گرما را نگه می‌دارد.', icon: 'lantern', quantity: 1, rarity: 'rare', statEn: ['Warmth', '81', '81'], statFa: ['گرما', '۸۱', '81'] },
  { id: 'vest', category: 'gear', en: 'Hide Vest', fa: 'جلیقهٔ چرمی', descEn: 'Layered hide over a padded lining. It will not stop a bullet, but it turns claws and falling rock away from what matters.', descFa: 'چرم چندلایه روی آستر پر. جلوی گلوله را نمی‌گیرد، اما چنگال و سنگ را از قسمت‌های مهم دور می‌کند.', icon: 'shield', quantity: 1, rarity: 'common', statEn: ['Armour', '64', '64'], statFa: ['زره', '۶۴', '64'] },
  { id: 'idol', category: 'relics', en: 'Jade Idol', fa: 'بت جید', descEn: 'A small carved idol with a worn face. The stone is cold even in direct sun; a collector in the port would pay well for it.', descFa: 'بتی کوچک با چهره‌ای فرسوده. سنگ حتی زیر آفتاب مستقیم سرد است؛ کلکسیونی در بندر بهای خوبی برایش می‌دهد.', icon: 'gem', quantity: 1, rarity: 'legendary', statEn: ['Value', '940', '94'], statFa: ['ارزش', '۹۴۰', '94'] },
  { id: 'coin', category: 'relics', en: 'Sun Coin', fa: 'سکهٔ خورشید', descEn: 'A gold coin stamped with a rayed sun. The rim is chipped and the face is worn smooth where a thumb would hold it.', descFa: 'سکه‌ای طلایی با نقش خورشید تابان. لبه‌اش لب‌پریده و صورتش از جای انگشت صاف شده است.', icon: 'star', quantity: 3, rarity: 'rare', statEn: ['Value', '610', '61'], statFa: ['ارزش', '۶۱۰', '61'] },
  { id: 'map', category: 'documents', en: 'Expedition Map', fa: 'نقشهٔ اکتشاف', descEn: 'A hand-drawn map of the valley on oiled cloth. The old road is marked in red; the temple path fades near the last ridge.', descFa: 'نقشه‌ای دست‌کشیده از دره روی پارچهٔ روغن‌زده. جادهٔ قدیمی با قرمز علامت خورده؛ مسیر معبد نزدیک آخرین یال محو می‌شود.', icon: 'map', quantity: 1, rarity: 'rare', statEn: ['Clues', '74', '74'], statFa: ['سرنخ', '۷۴', '74'] },
  { id: 'log', category: 'documents', en: "Captain's Log", fa: 'دفترچهٔ ناخدا', descEn: 'A salt-stained notebook with half its pages torn out. The last entry mentions a storm and a door beneath the water line.', descFa: 'دفترچه‌ای لکه‌نمک که نصف صفحه‌هایش کنده شده. آخرین نوشته از طوفان و دری زیر خط آب می‌گوید.', icon: 'doc', quantity: 1, rarity: 'common', statEn: ['Intel', '68', '68'], statFa: ['اطلاعات', '۶۸', '68'] },
  { id: 'splints', category: 'resources', en: 'Medicine Herbs', fa: 'گیاهان دارویی', descEn: 'Bundles of bitter leaves pressed into a salve. Enough to close a bad wound once, if you have a moment to sit down.', descFa: 'دسته‌های برگ تلخ فشرده در مرهم. کافی است یک زخم بد را یک بار ببندد، اگر لحظه‌ای برای نشستن داشته باشی.', icon: 'heart', quantity: 5, rarity: 'common', statEn: ['Healing', '55', '55'], statFa: ['درمان', '۵۵', '55'] },
  { id: 'arrows', category: 'resources', en: 'Iron Arrows', fa: 'تیرهای آهنی', descEn: 'Forged heads bound to cedar shafts. Fletched with goose feather; they fly true when the bow is dry.', descFa: 'نوک‌های فورج‌شده روی چوب سدر. با پر فاخته پر شده؛ وقتی کمان خشک است درست پرواز می‌کنند.', icon: 'target', quantity: 18, rarity: 'common', statEn: ['Supply', '18', '45'], statFa: ['موجودی', '۱۸', '45'] },
];

const RARITY: Record<string, [string, string]> = {
  common: ['Common', 'معمولی'],
  rare: ['Rare', 'کمیاب'],
  legendary: ['Legendary', 'افسانه‌ای'],
};

function ruinArt(seed: number): string {
  const pillars: string[] = [];
  for (let i = 0; i < 5; i += 1) {
    const x = 100 + i * 210 + ((seed + i * 37) % 26);
    pillars.push(`<rect x="${x}" y="90" width="64" height="${380 - ((seed + i * 19) % 120)}" rx="8" fill="rgba(224,180,92,${0.05 + (i % 2) * 0.03})" stroke="rgba(224,180,92,.12)" stroke-width="2"/>`);
  }
  return `<svg class="ruin" viewBox="0 0 1200 640" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
  <defs><radialGradient id="mist"><stop offset="0" stop-color="#3fb8a6" stop-opacity=".22"/><stop offset="1" stop-color="#3fb8a6" stop-opacity="0"/></radialGradient></defs>
  <rect width="1200" height="640" fill="none"/>
  <circle cx="880" cy="180" r="300" fill="url(#mist)"/>
  ${pillars.join('')}
  <path d="M0 560h1200v80H0z" fill="#04100d"/>
  <g fill="none" stroke="rgba(224,180,92,.16)" stroke-width="3"><path d="M180 560V330c0-90 120-90 120 0v230"/><path d="M860 560V300c0-130 190-130 190 0v260"/></g>
  </svg>`;
}

export function renderInventory(plan: CreationPlan, _design: DesignSystem): SceneResult {
  const { isFa, request, seed } = plan;

  const tabs = CATEGORIES.map((category, i) => {
    const count = category.id === 'all' ? ITEMS.length : ITEMS.filter((item) => item.category === category.id).length;
    return `<button type="button" class="cat${i === 0 ? ' is-active' : ''}" role="tab" data-category="${category.id}" aria-selected="${i === 0}">${icon(category.icon)}<span>${esc(isFa ? category.fa : category.en)}</span><em>${count}</em></button>`;
  }).join('');

  const cards = ITEMS.map((item, index) => {
    const label = isFa ? item.fa : item.en;
    const rarity = isFa ? RARITY[item.rarity][1] : RARITY[item.rarity][0];
    return `<button type="button" class="item-card${index === 0 ? ' is-active' : ''}" data-item="${item.id}" data-category="${item.category}" aria-pressed="${index === 0}">
      <span class="item-art item-art--${item.rarity}">${icon(item.icon)}</span>
      <span class="item-name">${esc(label)}</span>
      <span class="item-meta"><span class="rarity rarity--${item.rarity}">${esc(rarity)}</span><span class="qty">×${item.quantity}</span></span>
    </button>`;
  }).join('');

  const initial = ITEMS[0];
  const initialLabel = isFa ? initial.fa : initial.en;
  const initialDesc = isFa ? initial.descFa : initial.descEn;
  const initialStats = isFa ? initial.statFa : initial.statEn;

  const body = `<div class="app">
  <h1 class="sr-only">${esc(request)}</h1>
  ${ruinArt(seed)}
  <div class="veil" aria-hidden="true"></div>
  <header class="topbar">
    <div class="brand"><span class="mark">${icon('backpack')}</span><div><strong>INVENTORY</strong><small>${esc(pick(isFa, 'Tomb Raider-inspired camp', 'اردوگاه الهام‌گرفته از Tomb Raider'))}</small></div></div>
    <div class="status-strip">
      <div class="status-item"><span>${esc(pick(isFa, 'Health', 'سلامتی'))}</span><div class="meter"><span style="width:82%"></span></div></div>
      <div class="status-item"><span>${esc(pick(isFa, 'Warmth', 'گرما'))}</span><div class="meter"><span style="width:64%"></span></div></div>
      <div class="status-item"><span>${esc(pick(isFa, 'Hunger', 'گرسنگی'))}</span><div class="meter"><span style="width:48%"></span></div></div>
      <button type="button" class="btn btn--sm" data-camp>${icon('flame')}<span>${esc(pick(isFa, 'Rest at camp', 'استراحت در اردوگاه'))}</span></button>
    </div>
  </header>

  <div class="inventory">
    <nav class="cats" role="tablist" aria-label="${esc(pick(isFa, 'Item categories', 'دسته‌های آیتم'))}">${tabs}</nav>

    <main class="grid" data-testid="inventory-grid" aria-label="${esc(pick(isFa, 'Items', 'آیتم‌ها'))}">${cards}</main>

    <aside class="detail" data-testid="inventory-detail">
      <div class="detail-art"><span class="detail-icon" data-detail-icon>${icon(initial.icon)}</span><span class="detail-glow" aria-hidden="true"></span></div>
      <span class="eyebrow" data-detail-rarity>${esc(pick(isFa, RARITY[initial.rarity][1], RARITY[initial.rarity][0]))}</span>
      <h2 data-detail-name>${esc(initialLabel)}</h2>
      <p class="detail-desc" data-detail-desc>${esc(initialDesc)}</p>
      <div class="detail-stats" data-detail-stats>
        <div class="stat-row"><span>${esc(initialStats[0])}</span><div class="meter"><span style="width:${initialStats[2]}%"></span></div><strong>${esc(initialStats[1])}</strong></div>
      </div>
      <div class="detail-actions">
        <button type="button" class="btn btn--primary" data-use>${icon('check')}<span>${esc(pick(isFa, 'Equip item', 'تجهیز آیتم'))}</span></button>
        <button type="button" class="btn" data-drop>${icon('trash')}<span>${esc(pick(isFa, 'Drop', 'رها کردن'))}</span></button>
      </div>
      <p class="detail-note">${esc(pick(isFa, 'Locally composed demo inventory', 'کوله‌پشتی نمایشی ساخت محلی'))}</p>
    </aside>
  </div>
  <div class="toast" data-toast hidden></div>
</div>`;

  const css = `
.app{position:relative;display:flex;flex-direction:column;min-height:100dvh;overflow:hidden;background:radial-gradient(100% 80% at 70% 0%,#12302b 0%,var(--bg) 58%)}
.ruin{position:absolute;inset:auto 0 0 0;width:100%;height:90%;object-fit:cover;opacity:.85;pointer-events:none}
.veil{position:absolute;inset:0;background:radial-gradient(120% 90% at 50% 10%,transparent 40%,rgba(0,0,0,.62) 100%),linear-gradient(180deg,rgba(4,12,10,.85),transparent 40%);pointer-events:none}
.topbar{position:relative;z-index:2;display:flex;align-items:center;flex-wrap:wrap;gap:12px;padding:12px 16px;border-bottom:1px solid var(--line);background:rgba(6,16,14,.78);backdrop-filter:blur(14px);position:sticky;top:0}
.brand{display:flex;align-items:center;gap:10px;min-width:0}
.brand strong{display:block;font-family:var(--display);font-size:20px;letter-spacing:.2em}
.brand small{display:block;color:var(--muted);font-size:9.5px;letter-spacing:.15em;text-transform:uppercase}
.status-strip{display:flex;align-items:center;flex-wrap:wrap;gap:10px;margin-inline-start:auto}
.status-item{display:grid;grid-template-columns:52px 86px;align-items:center;gap:6px;font-size:9.5px;letter-spacing:.1em;text-transform:uppercase;color:var(--muted)}
.status-item .meter{height:5px}
.inventory{position:relative;z-index:2;display:grid;grid-template-columns:minmax(0,1fr);gap:12px;padding:14px;max-width:1440px;margin:0 auto;flex:1;width:100%;align-items:start}
.cats{display:flex;gap:5px;overflow-x:auto;padding:5px;border-radius:16px;border:1px solid var(--line);background:rgba(8,20,17,.72);backdrop-filter:blur(12px)}
.cat{display:inline-flex;align-items:center;gap:6px;flex:none;padding:8px 11px;border-radius:11px;border:1px solid transparent;background:transparent;color:var(--muted);font-size:11px;font-weight:700}
.cat em{font-family:var(--mono);font-size:9px;font-style:normal;opacity:.7}
.cat.is-active{border-color:color-mix(in srgb,var(--accent) 45%,transparent);background:color-mix(in srgb,var(--accent) 12%,transparent);color:var(--accent)}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(112px,1fr));gap:10px;align-content:start}
.item-card{display:flex;flex-direction:column;gap:6px;padding:10px;border-radius:16px;border:1px solid var(--line);background:linear-gradient(160deg,rgba(19,39,36,.86),rgba(8,18,16,.9));text-align:start;transition:transform .22s var(--ease),border-color .22s,box-shadow .22s}
.item-card:hover{transform:translateY(-2px);border-color:color-mix(in srgb,var(--accent) 42%,transparent)}
.item-card.is-active{border-color:var(--accent);box-shadow:0 0 0 2px color-mix(in srgb,var(--accent) 22%,transparent),0 14px 30px rgba(0,0,0,.4)}
.item-card[hidden]{display:none}
.item-art{display:flex;align-items:center;justify-content:center;aspect-ratio:1.25;border-radius:12px;background:radial-gradient(70% 70% at 40% 30%,rgba(224,180,92,.18),rgba(3,10,9,.6));color:var(--accent);border:1px solid rgba(255,255,255,.06)}
.item-art .ic{width:30px;height:30px}
.item-art--legendary{background:radial-gradient(70% 70% at 40% 30%,rgba(224,180,92,.34),rgba(3,10,9,.7));box-shadow:inset 0 0 24px rgba(224,180,92,.16)}
.item-art--rare{color:var(--accent2)}
.item-name{font-size:11.5px;font-weight:700;line-height:1.3;color:var(--ink)}
.item-meta{display:flex;align-items:center;justify-content:space-between;gap:6px}
.rarity{font-size:8.5px;letter-spacing:.1em;text-transform:uppercase;color:var(--muted)}
.rarity--legendary{color:var(--accent)}
.rarity--rare{color:var(--accent2)}
.qty{font-family:var(--mono);font-size:10px;color:var(--muted)}
.detail{padding:16px;border-radius:22px;border:1px solid var(--line);background:linear-gradient(160deg,rgba(13,28,25,.9),rgba(5,13,11,.95));box-shadow:0 24px 60px rgba(0,0,0,.45);min-width:0}
.detail-art{position:relative;display:flex;align-items:center;justify-content:center;height:150px;margin-bottom:12px;border-radius:18px;border:1px solid color-mix(in srgb,var(--accent) 28%,transparent);background:radial-gradient(70% 70% at 42% 32%,rgba(224,180,92,.2),rgba(3,10,9,.7))}
.detail-icon{display:inline-flex;color:var(--accent);position:relative;z-index:2}
.detail-icon .ic{width:74px;height:74px}
.detail-glow{position:absolute;inset:24%;border-radius:50%;background:radial-gradient(closest-side,rgba(224,180,92,.32),transparent);filter:blur(18px)}
.eyebrow{display:block;font-size:9.5px;font-weight:700;letter-spacing:.22em;text-transform:uppercase;color:var(--accent);margin-bottom:4px}
h2{font-family:var(--display);font-size:26px;line-height:1.1}
.detail-desc{margin:8px 0 12px;color:var(--muted);font-size:12.5px;line-height:1.65}
.detail-stats{display:grid;gap:9px;margin-bottom:14px}
.stat-row{display:grid;grid-template-columns:82px minmax(0,1fr) 40px;gap:8px;align-items:center;font-size:11px;color:var(--muted)}
.stat-row strong{text-align:end;font-family:var(--mono);font-size:10px;color:var(--ink)}
.detail-actions{display:flex;flex-wrap:wrap;gap:8px}
.detail-actions .btn{flex:1;min-width:120px}
.detail-note{margin-top:12px;font-size:10px;color:var(--muted);opacity:.75;line-height:1.5}
.toast{position:fixed;inset-inline:0;bottom:20px;margin-inline:auto;width:max-content;max-width:90vw;padding:9px 16px;border-radius:999px;border:1px solid color-mix(in srgb,var(--accent) 45%,transparent);background:rgba(8,18,16,.95);color:var(--ink);font-size:12px;font-weight:700;z-index:30;animation:popIn .35s var(--ease)}
.toast[hidden]{display:none}
@media (min-width:980px){
  .inventory{grid-template-columns:190px minmax(0,1fr) 340px;gap:14px;padding:16px}
  .cats{flex-direction:column;position:sticky;top:78px;align-self:start;overflow:visible;padding:8px;border-radius:18px}
  .cat{width:100%;text-align:start}
  .cat em{margin-inline-start:auto}
  .grid{grid-template-columns:repeat(auto-fill,minmax(128px,1fr))}
  .detail{position:sticky;top:78px;max-height:calc(100dvh - 96px);overflow:auto}
}
@media (max-width:640px){
  .topbar{padding:10px 12px}
  .status-strip{order:3;width:100%;margin-inline-start:0;gap:8px}
  .status-item{grid-template-columns:44px 64px}
  .inventory{padding:10px}
  .grid{grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:8px}
  .detail{padding:12px}
  h2{font-size:23px}
}
`;

  const script = `
(function(){
  var ICONS = ${JSON.stringify(Object.fromEntries(Array.from(new Set(ITEMS.map((item) => item.icon))).map((name) => [name, icon(name)])))};
  var DATA = ${JSON.stringify(
    ITEMS.map((item) => ({
      id: item.id,
      category: item.category,
      name: isFa ? item.fa : item.en,
      desc: isFa ? item.descFa : item.descEn,
      icon: item.icon,
      rarity: isFa ? RARITY[item.rarity][1] : RARITY[item.rarity][0],
      stat: isFa ? item.statFa : item.statEn,
      quantity: item.quantity,
    })),
  )};
  var COPY = ${JSON.stringify({
    equip: pick(isFa, 'Equip item', 'تجهیز آیتم'),
    equipped: pick(isFa, 'Equipped', 'تجهیز شد'),
    remove: pick(isFa, 'Unequip', 'خارج کردن'),
    dropped: pick(isFa, 'Item dropped', 'آیتم رها شد'),
    rested: pick(isFa, 'You rest at camp — health restored', 'در اردوگاه استراحت کردی — سلامتی برگشت'),
  })};
  var cards = Array.prototype.slice.call(document.querySelectorAll('.item-card'));
  var cats = Array.prototype.slice.call(document.querySelectorAll('.cat'));
  var toast = document.querySelector('[data-toast]');
  var useButton = document.querySelector('[data-use]');
  var dropButton = document.querySelector('[data-drop]');
  var toastTimer = null;
  var state = { selected: DATA[0].id, category: 'all', equipped: false };

  function showToast(text) {
    if (!toast) return;
    toast.textContent = text;
    toast.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function() { toast.hidden = true; }, 1800);
  }

  function item(id) {
    for (var i = 0; i < DATA.length; i++) if (DATA[i].id === id) return DATA[i];
    return DATA[0];
  }

  function select(id) {
    state.selected = id;
    state.equipped = false;
    var current = item(id);
    cards.forEach(function(card) {
      var on = card.getAttribute('data-item') === id;
      card.classList.toggle('is-active', on);
      card.setAttribute('aria-pressed', String(on));
    });
    var name = document.querySelector('[data-detail-name]');
    var desc = document.querySelector('[data-detail-desc]');
    var rar = document.querySelector('[data-detail-rarity]');
    var icon = document.querySelector('[data-detail-icon]');
    var stats = document.querySelector('[data-detail-stats]');
    if (name) name.textContent = current.name;
    if (desc) desc.textContent = current.desc;
    if (rar) rar.textContent = current.rarity;
    if (icon) icon.innerHTML = ICONS[current.icon] || '';
    if (stats) {
      var pct = current.stat[2];
      stats.innerHTML = '<div class="stat-row"><span>' + current.stat[0] + '</span><div class="meter"><span style="width:' + pct + '%"></span></div><strong>' + current.stat[1] + '</strong></div>';
    }
    if (useButton) {
      var label = useButton.querySelector('span');
      if (label) label.textContent = COPY.equip;
      useButton.setAttribute('aria-pressed', 'false');
    }
  }

  function filter(category) {
    state.category = category;
    cats.forEach(function(cat) {
      var on = cat.getAttribute('data-category') === category;
      cat.classList.toggle('is-active', on);
      cat.setAttribute('aria-selected', String(on));
    });
    cards.forEach(function(card) {
      var show = category === 'all' || card.getAttribute('data-category') === category;
      card.hidden = !show;
    });
    var first = DATA.filter(function(entry) { return category === 'all' || entry.category === category; })[0];
    if (first) select(first.id);
  }

  var ICONS_LOCAL = ICONS;
  cards.forEach(function(card) {
    card.addEventListener('click', function() { select(card.getAttribute('data-item')); });
  });
  cats.forEach(function(cat) {
    cat.addEventListener('click', function() { filter(cat.getAttribute('data-category')); });
  });
  if (useButton) {
    useButton.addEventListener('click', function() {
      state.equipped = !state.equipped;
      var label = useButton.querySelector('span');
      if (label) label.textContent = state.equipped ? COPY.equipped : COPY.remove;
      useButton.setAttribute('aria-pressed', String(state.equipped));
      showToast(state.equipped ? COPY.equipped : COPY.remove);
    });
  }
  if (dropButton) {
    dropButton.addEventListener('click', function() { showToast(COPY.dropped); });
  }
  document.querySelectorAll('[data-camp]').forEach(function(button) {
    button.addEventListener('click', function() { showToast(COPY.rested); });
  });

  select(state.selected);
})();
`;

  return { palette: PALETTE, output: { body, css, script } };
}
