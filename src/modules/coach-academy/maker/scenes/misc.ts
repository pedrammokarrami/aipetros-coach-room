/**
 * Smaller scene families: the generic game menu, the topic website, the
 * image poster, the interactive HTML/CSS experience, the concept board and
 * the visual explainer.
 *
 * Each scene keeps the original UIX Maker block vocabulary (Hero,
 * StatBars, Timeline, Collection, Analysis, Sources) and the design tokens
 * chosen from `uix-maker/templates/templates.js`.
 */
import type { CreationPlan } from '../classify';
import type { DesignSystem, Palette, SceneOutput } from '../core';
import { esc, hashOf, icon, pick } from '../core';

export interface SceneResult {
  palette: Palette;
  output: SceneOutput;
}

function json(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

/* ------------------------------------------------------------------ */
/* Generic game main menu                                              */
/* ------------------------------------------------------------------ */

export function renderGameMenu(plan: CreationPlan, _design: DesignSystem): SceneResult {
  const { isFa, request, topic, seed } = plan;
  const palette: Palette = {
    bg: '#070b16',
    surface: '#0e1528',
    surface2: '#16203a',
    ink: '#f3f6ff',
    muted: '#93a1c4',
    accent: '#38bdf8',
    accent2: '#f472b6',
    line: 'rgba(255,255,255,.1)',
  };
  const title = isFa ? 'درون‌گاه' : 'AETHER RUN';
  const subtitle = topic && topic.length > 2 ? topic : pick(isFa, 'A new game menu', 'یک منوی بازی تازه');
  const items = [
    { id: 'new', icon: 'play', label: pick(isFa, 'New game', 'بازی جدید') },
    { id: 'continue', icon: 'chevron', label: pick(isFa, 'Continue', 'ادامه') },
    { id: 'settings', icon: 'gear', label: pick(isFa, 'Settings', 'تنظیمات') },
    { id: 'quit', icon: 'back', label: pick(isFa, 'Quit', 'خروج') },
  ];
  const menu = items
    .map(
      (item, i) =>
        `<button type="button" class="menu-item${i === 0 ? ' is-active' : ''}" data-item="${item.id}" aria-pressed="${i === 0}">${icon(item.icon)}<span>${esc(item.label)}</span></button>`,
    )
    .join('');
  const body = `<div class="app">
  <h1 class="sr-only">${esc(request)}</h1>
  <div class="bg" aria-hidden="true"><span class="orb o1"></span><span class="orb o2"></span><span class="ring r1"></span><span class="ring r2"></span></div>
  <div class="menu-wrap">
    <span class="kicker">${esc(pick(isFa, 'GAME MENU', 'منوی بازی'))}</span>
    <h2 class="game-title">${esc(title)}</h2>
    <p class="tagline">${esc(subtitle)}</p>
    <nav class="menu-list" aria-label="${esc(pick(isFa, 'Main menu', 'منوی اصلی'))}">${menu}</nav>
    <div class="menu-panel" data-panel>
      <p data-panel-copy>${esc(pick(isFa, 'Select a game option. This is a locally composed game menu in demo mode.', 'یک گزینهٔ بازی انتخاب کن. این منوی بازی ساخت محلی در حالت نمایشی است.'))}</p>
      <div class="toggles" data-toggles hidden>
        <button type="button" class="toggle-row" data-toggle="music" aria-pressed="true"><span>${esc(pick(isFa, 'Music', 'موسیقی'))}</span><span class="switch" aria-hidden="true"></span></button>
        <button type="button" class="toggle-row" data-toggle="motion" aria-pressed="true"><span>${esc(pick(isFa, 'Motion effects', 'جلوه‌های حرکتی'))}</span><span class="switch" aria-hidden="true"></span></button>
      </div>
    </div>
  </div>
  <div class="loading" data-loading hidden><div class="loading-card"><span class="kicker">${esc(pick(isFa, 'LOADING', 'بارگذاری'))}</span><h3 data-loading-title>${esc(title)}</h3><div class="meter"><span></span></div><button type="button" class="btn btn--sm" data-back>${icon('back')}<span>${esc(pick(isFa, 'Back', 'بازگشت'))}</span></button></div></div>
  <div class="toast" data-toast hidden></div>
</div>`;
  const css = `
.app{position:relative;display:flex;flex-direction:column;justify-content:center;min-height:100dvh;overflow:hidden;background:radial-gradient(100% 80% at 50% 0%,#14203c 0%,var(--bg) 62%)}
.bg{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.orb{position:absolute;border-radius:50%;filter:blur(4px)}
.orb.o1{width:min(62vw,420px);aspect-ratio:1;left:50%;top:42%;transform:translate(-50%,-50%);background:radial-gradient(circle at 34% 30%,#fff,var(--accent) 42%,transparent 74%);opacity:.65;animation:pulseGlow 5s ease-in-out infinite}
.orb.o2{width:min(38vw,240px);aspect-ratio:1;left:62%;top:56%;transform:translate(-50%,-50%);background:radial-gradient(circle,var(--accent2),transparent 70%);opacity:.35;filter:blur(22px)}
.ring{position:absolute;left:50%;top:42%;transform:translate(-50%,-50%) rotate(-22deg);border:1.5px solid color-mix(in srgb,var(--accent) 50%,transparent);border-radius:50%}
.ring.r1{width:min(86vw,560px);height:min(40vw,240px)}
.ring.r2{width:min(66vw,420px);height:min(30vw,180px);transform:translate(-50%,-50%) rotate(32deg);opacity:.45}
.menu-wrap{position:relative;z-index:2;display:flex;flex-direction:column;align-items:center;text-align:center;gap:8px;padding:24px 16px}
.kicker{display:block;font-size:10px;font-weight:700;letter-spacing:.3em;text-transform:uppercase;color:var(--accent)}
.game-title{font-family:var(--display);font-size:clamp(44px,9vw,82px);line-height:.9;letter-spacing:.02em;text-shadow:0 12px 44px rgba(0,0,0,.6);animation:fadeUp .8s var(--ease) both}
.tagline{max-width:38ch;color:var(--muted);font-size:12.5px;line-height:1.55;margin-bottom:12px}
.menu-list{display:flex;flex-direction:column;gap:7px;width:min(300px,100%)}
.menu-item{display:flex;align-items:center;justify-content:center;gap:9px;padding:12px 16px;border-radius:14px;border:1px solid var(--line);background:rgba(10,15,28,.7);color:var(--muted);font-family:var(--display);font-size:17px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;transition:transform .22s var(--ease),border-color .22s,color .22s,background .22s}
.menu-item:hover{transform:translateY(-2px);color:var(--ink);border-color:color-mix(in srgb,var(--accent) 50%,transparent)}
.menu-item.is-active{background:linear-gradient(135deg,var(--accent),color-mix(in srgb,var(--accent) 55%,#fff));color:#04121a;border-color:transparent;box-shadow:0 14px 34px color-mix(in srgb,var(--accent) 24%,transparent)}
.menu-panel{margin-top:14px;padding:12px 14px;border-radius:16px;border:1px solid var(--line);background:rgba(9,13,25,.72);backdrop-filter:blur(12px);max-width:420px;width:100%}
.menu-panel p{color:var(--muted);font-size:11.5px;line-height:1.55}
.toggles{display:grid;gap:8px;margin-top:10px}
.toggles[hidden]{display:none}
.toggle-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border-radius:12px;border:1px solid var(--line);background:rgba(255,255,255,.03);font-size:12px;font-weight:600;text-align:start}
.switch{position:relative;width:38px;height:22px;border-radius:999px;background:rgba(255,255,255,.12);transition:background .25s;flex:none}
.switch::after{content:"";position:absolute;top:3px;inset-inline-start:3px;width:16px;height:16px;border-radius:50%;background:#fff;transition:transform .25s var(--ease)}
.toggle-row[aria-pressed="true"] .switch{background:var(--accent)}
.toggle-row[aria-pressed="true"] .switch::after{transform:translateX(16px)}
[dir="rtl"] .toggle-row[aria-pressed="true"] .switch::after{transform:translateX(-16px)}
.loading{position:fixed;inset:0;z-index:20;display:grid;place-items:center;padding:18px;background:rgba(4,6,12,.9);backdrop-filter:blur(10px)}
.loading[hidden]{display:none}
.loading-card{width:min(460px,100%);padding:22px;border-radius:20px;border:1px solid color-mix(in srgb,var(--accent) 34%,transparent);background:linear-gradient(160deg,var(--surface2),rgba(4,6,12,.98));text-align:center;animation:popIn .35s var(--ease) both}
.loading-card h3{font-family:var(--display);font-size:26px;margin:6px 0 14px}
.loading-card .meter{height:4px;margin-bottom:14px}
.loading-card .meter span{display:block;height:100%;width:40%;border-radius:999px;background:linear-gradient(90deg,var(--accent),var(--accent2));animation:loadSlide 1.1s ease-in-out infinite}
.toast{position:fixed;inset-inline:0;bottom:20px;margin-inline:auto;width:max-content;max-width:90vw;padding:9px 16px;border-radius:999px;border:1px solid color-mix(in srgb,var(--accent) 45%,transparent);background:rgba(10,15,28,.95);color:var(--ink);font-size:12px;font-weight:700;z-index:30;animation:popIn .35s var(--ease)}
.toast[hidden]{display:none}
@keyframes loadSlide{0%{transform:translateX(0)}50%{transform:translateX(140%)}100%{transform:translateX(0)}}
@media (max-width:640px){ .menu-wrap{padding:20px 14px} .game-title{font-size:44px} }
`;
  const script = `
(function(){
  var COPY = ${json({
    start: pick(isFa, 'Starting a new game — demo mode', 'شروع بازی جدید — حالت نمایشی'),
    cont: pick(isFa, 'No saved game yet — starting fresh', 'هنوز ذخیره‌ای نیست — شروع تازه'),
    settings: pick(isFa, 'Toggle the options below', 'گزینه‌های زیر را تغییر بده'),
    quit: pick(isFa, 'Thanks for playing — demo mode', 'ممنون که بازی کردی — حالت نمایشی'),
    back: pick(isFa, 'Back', 'بازگشت'),
    title: title,
  })};
  var items = Array.prototype.slice.call(document.querySelectorAll('.menu-item'));
  var toggles = document.querySelector('[data-toggles]');
  var panelCopy = document.querySelector('[data-panel-copy]');
  var loading = document.querySelector('[data-loading]');
  var toast = document.querySelector('[data-toast]');
  var toastTimer = null;

  function showToast(text) {
    if (!toast) return;
    toast.textContent = text;
    toast.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function() { toast.hidden = true; }, 1800);
  }
  function select(id) {
    items.forEach(function(item) {
      var on = item.getAttribute('data-item') === id;
      item.classList.toggle('is-active', on);
      item.setAttribute('aria-pressed', String(on));
    });
    if (toggles) toggles.hidden = id !== 'settings';
    if (panelCopy) panelCopy.textContent = id === 'settings' ? COPY.settings : COPY.start;
  }
  function start(titleText) {
    if (!loading) return;
    var node = loading.querySelector('[data-loading-title]');
    if (node) node.textContent = titleText;
    loading.hidden = false;
    window.setTimeout(function() { showToast(COPY.start); }, 900);
  }
  items.forEach(function(item) {
    item.addEventListener('click', function() {
      var id = item.getAttribute('data-item');
      select(id);
      if (id === 'new') start(COPY.title);
      if (id === 'continue') { showToast(COPY.cont); start(COPY.title); }
      if (id === 'quit') showToast(COPY.quit);
    });
  });
  document.querySelectorAll('.toggle-row').forEach(function(row) {
    row.addEventListener('click', function() {
      var on = row.getAttribute('aria-pressed') !== 'true';
      row.setAttribute('aria-pressed', String(on));
    });
  });
  var back = document.querySelector('[data-back]');
  if (back) back.addEventListener('click', function() { if (loading) loading.hidden = true; });
  document.addEventListener('keydown', function(event) { if (event.key === 'Escape' && loading) loading.hidden = true; });
})();
`;
  return { palette, output: { body, css, script } };
}

/* ------------------------------------------------------------------ */
/* Generic topic website                                              */
/* ------------------------------------------------------------------ */

function topicArt(topic: string, seed: number, accent: string, accent2: string): string {
  const s = hashOf(topic) + seed;
  if (/football|soccer|fifa|فوتبال|تاکتیک/i.test(topic)) {
    return `<svg viewBox="0 0 520 360" class="hero-svg" aria-hidden="true">
      <defs><linearGradient id="tw-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${accent}"/><stop offset="1" stop-color="${accent2}"/></linearGradient></defs>
      <rect width="520" height="360" rx="22" fill="#07130c"/>
      <rect width="520" height="360" rx="22" fill="url(#tw-bg)" opacity=".28"/>
      <g fill="none" stroke="rgba(255,255,255,.75)" stroke-width="2.4">
        <rect x="32" y="24" width="456" height="312" rx="4"/><path d="M260 24v312"/><circle cx="260" cy="180" r="46"/>
        <rect x="32" y="108" width="72" height="144"/><rect x="416" y="108" width="72" height="144"/>
        <rect x="32" y="148" width="26" height="64"/><rect x="462" y="148" width="26" height="64"/>
      </g>
      <g fill="${accent2}"><circle cx="110" cy="180" r="15"/><circle cx="190" cy="110" r="13"/><circle cx="190" cy="250" r="13"/></g>
      <g fill="${accent}"><circle cx="330" cy="180" r="15"/><circle cx="410" cy="110" r="13"/><circle cx="410" cy="250" r="13"/></g>
      <path d="M120 172c70-40 150-40 200-6" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="7 6" opacity=".9"/>
    </svg>`;
  }
  if (/car|racing|speed|ماشین|مسابقه|رانندگی/i.test(topic)) {
    return `<svg viewBox="0 0 520 360" class="hero-svg" aria-hidden="true">
      <rect width="520" height="360" rx="22" fill="#0b0b0e"/>
      <rect width="520" height="360" rx="22" fill="${accent}" opacity=".2"/>
      <path d="M50 240c12-34 62-50 110-54l48-40c30-20 94-24 144-10l44 42c46 8 84 26 96 58v18H50z" fill="${accent}" stroke="rgba(255,255,255,.4)" stroke-width="2"/>
      <path d="M230 148c30-14 80-16 116-4l32 32H212z" fill="#0d1520" stroke="rgba(255,255,255,.3)" stroke-width="1.5"/>
      <circle cx="160" cy="238" r="38" fill="#08090c" stroke="${accent2}" stroke-width="6"/><circle cx="380" cy="238" r="38" fill="#08090c" stroke="${accent2}" stroke-width="6"/>
      <circle cx="160" cy="238" r="16" fill="none" stroke="${accent2}" stroke-width="3"/><circle cx="380" cy="238" r="16" fill="none" stroke="${accent2}" stroke-width="3"/>
    </svg>`;
  }
  const blocks: string[] = [];
  for (let i = 0; i < 6; i += 1) {
    const b = (s + i * 53) % 997;
    blocks.push(`<rect x="${30 + ((b % 400))}" y="${30 + ((b * 3) % 240)}" width="${40 + (b % 70)}" height="${36 + ((b * 7) % 60)}" rx="10" fill="${i % 2 ? accent2 : accent}" opacity="${0.18 + (i % 3) * 0.08}"/>`);
  }
  return `<svg viewBox="0 0 520 360" class="hero-svg" aria-hidden="true">
    <defs><radialGradient id="tw-orb"><stop offset="0" stop-color="#fff"/><stop offset=".5" stop-color="${accent}"/><stop offset="1" stop-color="${accent2}" stop-opacity="0"/></radialGradient></defs>
    <rect width="520" height="360" rx="22" fill="#080c14"/>
    <circle cx="260" cy="180" r="170" fill="url(#tw-orb)" opacity=".7"/>
    ${blocks.join('')}
    <g fill="none" stroke="rgba(255,255,255,.35)" stroke-width="2"><circle cx="260" cy="180" r="120"/><circle cx="260" cy="180" r="84"/></g>
  </svg>`;
}

export function renderGenericWebsite(plan: CreationPlan, design: DesignSystem): SceneResult {
  const { isFa, request, topic, seed } = plan;
  const palette: Palette = {
    bg: design.colors.background || '#070a10',
    surface: '#0e131d',
    surface2: '#151c2a',
    ink: '#f4f7fb',
    muted: '#96a3b8',
    accent: design.colors.accent || '#38bdf8',
    accent2: design.colors.primary || '#818cf8',
    line: 'rgba(255,255,255,.1)',
  };
  const subject = topic && topic.length > 1 ? topic : pick(isFa, 'your next idea', 'ایدهٔ بعدی تو');
  const features = [
    ['spark', pick(isFa, 'Designed around the subject', 'طراحی‌شده حول موضوع'), pick(isFa, `Every section of this experience is written and drawn for ${subject}.`, `هر بخش این تجربه برای ${subject} نوشته و ترسیم شده است.`)],
    ['layers', pick(isFa, 'Responsive by default', 'واکنش‌گرا به‌صورت پیش‌فرض'), pick(isFa, 'From a small phone to a wide desktop, the layout reflows without horizontal scrolling.', 'از گوشی کوچک تا دسکتاپ عریض، چیدمان بدون اسکرول افقی جا باز می‌کند.')],
    ['bolt', pick(isFa, 'Fast and self-contained', 'سریع و خودبسنده'), pick(isFa, 'Semantic HTML, one stylesheet and no external assets, so it opens instantly.', 'HTML معنایی، یک شیوه‌نامه و بدون منبع بیرونی، پس بی‌درنگ باز می‌شود.')],
  ]
    .map(
      ([glyph, title, copy]) =>
        `<article class="feature"><span class="feature-icon">${icon(glyph as string)}</span><h3>${esc(title as string)}</h3><p>${esc(copy as string)}</p></article>`,
    )
    .join('');
  const body = `<div class="app">
  <h1 class="sr-only">${esc(request)}</h1>
  <header class="nav"><a class="brand" href="#top"><span class="brand-mark">${icon('spark')}</span><span>${esc(subject.toUpperCase().slice(0, 18))}</span></a><nav class="links" aria-label="${esc(pick(isFa, 'Sections', 'بخش‌ها'))}"><a href="#about">${esc(pick(isFa, 'About', 'درباره'))}</a><a href="#features">${esc(pick(isFa, 'Features', 'ویژگی‌ها'))}</a><a href="#contact">${esc(pick(isFa, 'Contact', 'تماس'))}</a></nav><button type="button" class="btn btn--primary btn--sm" data-start>${icon('arrow')}<span>${esc(pick(isFa, 'Get started', 'شروع کن'))}</span></button></header>
  <main id="top">
    <section class="hero">
      <div class="hero-copy"><span class="kicker">${esc(pick(isFa, 'GAMING EXPERIENCE', 'تجربهٔ گیمینگ'))}</span><h2>${esc(isFa ? `${subject} — یک تجربهٔ گیمینگ کامل` : `${subject}, built as a gaming experience.`)}</h2><p>${esc(pick(isFa, `A complete gaming experience built for ${subject}: a clear opening, a section for what it offers and a direct way to get in touch.`, `یک تجربهٔ گیمینگ کامل و واکنش‌گرا برای ${subject}: شروع روشن، بخشی برای آنچه ارائه می‌دهد و راهی مستقیم برای تماس.`))}</p><div class="hero-actions"><a class="btn btn--primary" href="#features">${icon('arrow')}<span>${esc(pick(isFa, 'See what’s inside', 'ببین داخلش چیست'))}</span></a><a class="btn" href="#contact">${icon('users')}<span>${esc(pick(isFa, 'Talk to us', 'با ما حرف بزن'))}</span></a></div></div>
      <div class="hero-art">${topicArt(subject, seed, palette.accent, palette.accent2)}</div>
    </section>
    <section class="stats">${[[pick(isFa, 'Built in one session', 'ساخته در یک نشست'), '01'], [pick(isFa, 'Responsive breakpoints', 'نقاط واکنش‌گرا'), '04'], [pick(isFa, 'External assets', 'منبع بیرونی'), '00']].map(([label, value]) => `<div><strong>${esc(value)}</strong><span>${esc(label)}</span></div>`).join('')}</section>
    <section class="section" id="features"><div class="section-head"><span class="kicker">${esc(pick(isFa, 'FEATURES', 'ویژگی‌ها'))}</span><h2>${esc(pick(isFa, 'What this experience gives you', 'این تجربه چه چیزی به تو می‌دهد'))}</h2></div><div class="features">${features}</div></section>
    <section class="section about" id="about"><div><span class="kicker">${esc(pick(isFa, 'ABOUT', 'درباره'))}</span><h2>${esc(pick(isFa, `Made for ${subject}.`, `ساخته‌شده برای ${subject}.`))}</h2><p>${esc(pick(isFa, `This experience is a locally composed demo for ${subject}. The copy, layout and artwork are generated together so you can see the direction without waiting for a remote service.`, `این تجربه یک نمایش ساخت محلی برای ${subject} است. متن، چیدمان و تصویر با هم ساخته شده‌اند تا بدون انتظار برای سرویس بیرونی، جهت کار را ببینی.`))}</p></div><button type="button" class="btn" data-start>${icon('arrow')}<span>${esc(pick(isFa, 'Start a project', 'شروع یک پروژه'))}</span></button></section>
    <section class="contact" id="contact"><span class="kicker">${esc(pick(isFa, 'CONTACT', 'تماس'))}</span><h2>${esc(pick(isFa, 'Tell us what you are building.', 'بگو چه چیزی می‌سازی.'))}</h2><p>${esc(pick(isFa, 'Send a message and the demo will confirm it locally.', 'پیامی بفرست و نمایش به‌صورت محلی تأییدش می‌کند.'))}</p><form class="contact-form" data-form><input type="email" required placeholder="${esc(pick(isFa, 'Your email', 'ایمیل تو'))}" aria-label="${esc(pick(isFa, 'Email', 'ایمیل'))}"><button type="submit" class="btn btn--primary">${icon('arrow')}<span>${esc(pick(isFa, 'Send', 'ارسال'))}</span></button></form></section>
  </main>
  <footer class="footer"><div class="brand"><span class="brand-mark">${icon('spark')}</span><span>${esc(subject.toUpperCase().slice(0, 18))}</span></div><span>${esc(pick(isFa, 'Composed locally by the Petros UIX engine · demo mode', 'ساخته‌شدهٔ محلی توسط موتور Petros UIX · حالت نمایشی'))}</span></footer>
  <div class="toast" data-toast hidden></div>
</div>`;
  const css = `
.app{display:flex;flex-direction:column;min-height:100dvh;background:radial-gradient(110% 70% at 50% 0%,color-mix(in srgb,var(--accent) 16%,transparent) 0%,var(--bg) 58%)}
.nav{position:sticky;top:0;z-index:20;display:flex;align-items:center;gap:14px;padding:12px 18px;border-bottom:1px solid var(--line);background:rgba(7,10,16,.78);backdrop-filter:blur(14px)}
.brand{display:inline-flex;align-items:center;gap:9px;font-family:var(--display);font-weight:700;font-size:16px;letter-spacing:.08em}
.brand-mark{display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:10px;border:1px solid color-mix(in srgb,var(--accent) 45%,transparent);background:color-mix(in srgb,var(--accent) 15%,transparent);color:var(--accent)}
.links{display:flex;gap:18px;margin-inline:auto}
.links a{font-size:12px;font-weight:700;color:var(--muted);transition:color .2s}
.links a:hover{color:var(--ink)}
main{flex:1}
.hero{display:grid;grid-template-columns:minmax(0,1fr);gap:18px;padding:34px 18px 24px;max-width:1120px;margin:0 auto;align-items:center}
.kicker{display:block;font-size:10px;font-weight:700;letter-spacing:.26em;text-transform:uppercase;color:var(--accent);margin-bottom:8px}
.hero h2{font-family:var(--display);font-size:clamp(32px,5.4vw,56px);line-height:1.02;letter-spacing:-.01em;max-width:16ch}
.hero p{max-width:56ch;color:var(--muted);font-size:13.5px;line-height:1.7;margin:14px 0 18px}
.hero-actions{display:flex;flex-wrap:wrap;gap:9px}
.hero-art{width:100%}
.hero-svg{display:block;width:100%;height:auto;border-radius:22px;border:1px solid var(--line);box-shadow:0 26px 60px rgba(0,0,0,.45)}
.stats{display:flex;flex-wrap:wrap;gap:18px;justify-content:center;padding:8px 18px 22px;max-width:1120px;margin:0 auto}
.stats div{display:flex;flex-direction:column;gap:2px;padding:12px 18px;border-radius:16px;border:1px solid var(--line);background:rgba(255,255,255,.025);min-width:150px}
.stats strong{font-family:var(--display);font-size:26px;color:var(--accent)}
.stats span{font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:var(--muted)}
.section{padding:24px 18px;max-width:1120px;margin:0 auto}
.section-head{margin-bottom:14px}
.section h2{font-family:var(--display);font-size:clamp(24px,3.4vw,36px);line-height:1.08}
.features{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}
.feature{padding:16px;border-radius:18px;border:1px solid var(--line);background:linear-gradient(160deg,var(--surface),rgba(7,10,16,.95))}
.feature-icon{display:inline-flex;align-items:center;justify-content:center;width:38px;height:38px;border-radius:12px;border:1px solid color-mix(in srgb,var(--accent) 38%,transparent);background:color-mix(in srgb,var(--accent) 13%,transparent);color:var(--accent);margin-bottom:10px}
.feature h3{font-size:13.5px;font-weight:700;margin-bottom:6px}
.feature p{color:var(--muted);font-size:11.5px;line-height:1.6}
.about{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:18px;padding:24px;margin:12px auto 24px;border-radius:22px;border:1px solid color-mix(in srgb,var(--accent) 30%,transparent);background:linear-gradient(140deg,color-mix(in srgb,var(--accent) 14%,var(--surface)),rgba(7,10,16,.92));width:calc(100% - 36px)}
.about div{max-width:62ch}
.about p{color:var(--muted);font-size:12.5px;line-height:1.65;margin-top:8px}
.contact{padding:26px 18px 40px;max-width:1120px;margin:0 auto;text-align:center}
.contact h2{font-family:var(--display);font-size:clamp(26px,4vw,42px);line-height:1.05}
.contact p{color:var(--muted);font-size:12.5px;margin:8px auto 16px;max-width:50ch}
.contact-form{display:flex;flex-wrap:wrap;justify-content:center;gap:8px}
.contact-form input{flex:1;min-width:200px;max-width:320px;padding:11px 13px;border-radius:12px;border:1px solid var(--line);background:rgba(255,255,255,.04);color:var(--ink);font-size:12.5px;outline:none}
.contact-form input:focus{border-color:color-mix(in srgb,var(--accent) 55%,transparent)}
.footer{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding:16px 18px;border-top:1px solid var(--line);color:var(--muted);font-size:10.5px}
.toast{position:fixed;inset-inline:0;bottom:20px;margin-inline:auto;width:max-content;max-width:90vw;padding:9px 16px;border-radius:999px;border:1px solid color-mix(in srgb,var(--accent) 45%,transparent);background:rgba(9,13,22,.95);color:var(--ink);font-size:12px;font-weight:700;z-index:40;animation:popIn .35s var(--ease)}
.toast[hidden]{display:none}
@media (min-width:900px){ .hero{grid-template-columns:minmax(0,1.05fr) minmax(0,.95fr);padding:50px 24px 36px} }
@media (max-width:760px){
  .nav{padding:10px 12px;gap:8px}
  .links{display:none}
  .hero{padding:24px 14px 18px}
  .hero-art{order:-1}
  .stats{padding:6px 14px 16px;gap:10px}
  .stats div{min-width:0;flex:1;padding:10px 12px}
  .section{padding:20px 14px}
  .about{width:calc(100% - 24px);padding:18px;margin:8px auto 18px}
  .footer{padding:12px 14px}
}
`;
  const script = `
(function(){
  var COPY = ${json({
    started: pick(isFa, 'Project request saved locally — demo mode', 'درخواست پروژه به‌صورت محلی ذخیره شد — حالت نمایشی'),
    sent: pick(isFa, 'Message saved locally — we will be in touch (demo)', 'پیام به‌صورت محلی ذخیره شد — به‌زودی خبر می‌دهیم (نمایشی)'),
  })};
  var toast = document.querySelector('[data-toast]');
  var timer = null;
  function show(text) {
    if (!toast) return;
    toast.textContent = text;
    toast.hidden = false;
    window.clearTimeout(timer);
    timer = window.setTimeout(function() { toast.hidden = true; }, 1900);
  }
  document.querySelectorAll('[data-start]').forEach(function(button) {
    button.addEventListener('click', function() { show(COPY.started); });
  });
  var form = document.querySelector('[data-form]');
  if (form) form.addEventListener('submit', function(event) {
    event.preventDefault();
    show(COPY.sent);
    form.reset();
  });
})();
`;
  return { palette, output: { body, css, script } };
}

/* ------------------------------------------------------------------ */
/* Image poster                                                        */
/* ------------------------------------------------------------------ */

export function renderImagePoster(plan: CreationPlan, _design: DesignSystem): SceneResult {
  const { isFa, request, topic, seed } = plan;
  const palette: Palette = {
    bg: '#0a0808',
    surface: '#151012',
    surface2: '#20171a',
    ink: '#fbf3e8',
    muted: '#b0a299',
    accent: '#ff7a1a',
    accent2: '#ffd166',
    line: 'rgba(255,255,255,.1)',
  };
  const subject = topic && topic.length > 1 ? topic : pick(isFa, 'a football tactics board', 'یک تختهٔ تاکتیک فوتبال');
  const text = subject.toLowerCase();
  let art: string;
  if (/football|soccer|fifa|tactics|formation|فوتبال|تاکتیک|آرایش/.test(text)) {
    const dots = (
      [
        [200, 560, '1'], [80, 470, '2'], [160, 470, '3'], [240, 470, '4'], [320, 470, '5'],
        [100, 360, '6'], [200, 360, '7'], [300, 360, '8'], [70, 250, '9'], [200, 230, '10'], [330, 250, '11'],
      ] as Array<[number, number, string]>
    )
      .map(
        ([x, y, n]) =>
          `<g><circle cx="${x}" cy="${y}" r="17" fill="${n === '10' ? 'var(--c2)' : 'var(--c1)'}" stroke="#0a0a0a" stroke-width="3"/><text x="${x}" y="${y + 5}" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="13" font-weight="800" fill="#080808">${n}</text></g>`,
      )
      .join('');
    art = `<svg viewBox="0 0 400 660" class="poster-svg" role="img" aria-label="${esc(subject)}">
      <defs><pattern id="pg" width="40" height="40" patternUnits="userSpaceOnUse"><rect width="40" height="40" fill="#0d3b24"/><rect width="20" height="40" fill="#10482c"/></pattern></defs>
      <rect width="400" height="660" fill="#080b0a"/>
      <rect x="20" y="40" width="360" height="600" rx="16" fill="url(#pg)"/>
      <g fill="none" stroke="rgba(255,255,255,.75)" stroke-width="3"><rect x="20" y="40" width="360" height="600"/><path d="M20 340h360"/><circle cx="200" cy="340" r="48"/><rect x="120" y="40" width="160" height="86"/><rect x="120" y="554" width="160" height="86"/><rect x="160" y="40" width="80" height="30"/><rect x="160" y="610" width="80" height="30"/></g>
      ${dots}
      <path d="M100 360c40-40 100-30 120 10s70 50 110 10" fill="none" stroke="var(--c2)" stroke-width="4" stroke-dasharray="10 8" stroke-linecap="round"/>
      <text x="28" y="682" font-family="IBM Plex Mono, monospace" font-size="14" letter-spacing="4" fill="var(--c2)" opacity=".9">TACTICS · 4-3-3</text>
    </svg>`;
  } else if (/car|racing|speed|ماشین|مسابقه|رانندگی/.test(text)) {
    art = `<svg viewBox="0 0 400 660" class="poster-svg" role="img" aria-label="${esc(subject)}">
      <rect width="400" height="660" fill="#070709"/>
      <rect width="400" height="660" fill="var(--c1)" opacity=".16"/>
      <circle cx="300" cy="150" r="150" fill="var(--c2)" opacity=".22"/>
      <g fill="none" stroke="var(--c1)" stroke-width="2" opacity=".6"><circle cx="200" cy="360" r="180"/><circle cx="200" cy="360" r="130"/></g>
      <path d="M40 430c12-40 66-58 120-62l52-44c34-22 104-26 158-10l48 46c50 8 92 28 106 62v22H40z" fill="var(--c1)" stroke="rgba(255,255,255,.4)" stroke-width="2.5"/>
      <path d="M232 330c30-14 84-16 122-4l34 34H212z" fill="#0c1118" stroke="rgba(255,255,255,.3)" stroke-width="2"/>
      <circle cx="160" cy="450" r="46" fill="#08090c" stroke="var(--c2)" stroke-width="7"/><circle cx="160" cy="450" r="18" fill="none" stroke="var(--c2)" stroke-width="3"/>
      <circle cx="380" cy="450" r="46" fill="#08090c" stroke="var(--c2)" stroke-width="7"/><circle cx="380" cy="450" r="18" fill="none" stroke="var(--c2)" stroke-width="3"/>
      <text x="34" y="600" font-family="Sans-serif" font-size="40" font-weight="800" letter-spacing="6" fill="#fff">APEX</text>
      <text x="34" y="632" font-family="IBM Plex Mono, monospace" font-size="13" letter-spacing="4" fill="var(--c2)">TRACK EDITION</text>
    </svg>`;
  } else if (/gaming|game|controller|player|گیمینگ|بازی/.test(text)) {
    art = `<svg viewBox="0 0 400 660" class="poster-svg" role="img" aria-label="${esc(subject)}">
      <defs><radialGradient id="po"><stop offset="0" stop-color="#fff"/><stop offset=".45" stop-color="var(--c1)"/><stop offset="1" stop-color="var(--c2)" stop-opacity="0"/></radialGradient></defs>
      <rect width="400" height="660" fill="#08080f"/>
      <circle cx="200" cy="300" r="190" fill="url(#po)" opacity=".7"/>
      <g fill="none" stroke="rgba(255,255,255,.7)" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M110 360h180c22 0 32-12 36-30l14-52c6-18 0-28-16-28-12 0-20 10-24 28l-8 24H140l-8-24c-6-18-14-28-26-28-16 0-22 10-16 28l14 52c4 18 14 30 36 30Z" fill="rgba(6,6,14,.7)"/></g>
      <circle cx="158" cy="312" r="9" fill="var(--c2)"/><circle cx="182" cy="332" r="9" fill="var(--c1)"/>
      <path d="M276 300h20m-10-10v20" stroke="var(--c2)" stroke-width="4" stroke-linecap="round"/>
      <text x="200" y="580" text-anchor="middle" font-family="Sans-serif" font-size="36" font-weight="800" letter-spacing="8" fill="#fff">LEVEL UP</text>
      <text x="200" y="610" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="12" letter-spacing="6" fill="var(--c2)">NEXT-GEN PLAY</text>
    </svg>`;
  } else {
    const shapes: string[] = [];
    for (let i = 0; i < 7; i += 1) {
      const s = (seed + i * 71) % 997;
      shapes.push(`<circle cx="${60 + (s % 280)}" cy="${120 + ((s * 3) % 380)}" r="${40 + (s % 90)}" fill="${i % 2 ? 'var(--c2)' : 'var(--c1)'}" opacity="${0.14 + (i % 3) * 0.1}"/>`);
    }
    art = `<svg viewBox="0 0 400 660" class="poster-svg" role="img" aria-label="${esc(subject)}">
      <rect width="400" height="660" fill="#080810"/>
      <g filter="none">${shapes.join('')}</g>
      <g fill="none" stroke="rgba(255,255,255,.35)" stroke-width="2"><circle cx="200" cy="320" r="150"/><circle cx="200" cy="320" r="104"/></g>
      <text x="200" y="560" text-anchor="middle" font-family="Sans-serif" font-size="30" font-weight="800" fill="#fff">${esc(subject.slice(0, 18))}</text>
      <text x="200" y="590" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="11" letter-spacing="4" fill="var(--c2)">VISUAL CONCEPT</text>
    </svg>`;
  }
  const body = `<div class="app">
  <h1 class="sr-only">${esc(request)}</h1>
  <header class="bar"><div class="brand"><span class="mark">${icon('palette')}</span><div><strong>IMAGE</strong><small>${esc(pick(isFa, 'Poster concept', 'طرح پوستر'))}</small></div></div><div class="styles" role="group" aria-label="${esc(pick(isFa, 'Poster style', 'سبک پوستر'))}"><button type="button" class="chip style-chip is-active" data-style="0" aria-pressed="true">${esc(pick(isFa, 'Midnight', 'نیمه‌شب'))}</button><button type="button" class="chip style-chip" data-style="1" aria-pressed="false">${esc(pick(isFa, 'Ember', 'اخگر'))}</button><button type="button" class="chip style-chip" data-style="2" aria-pressed="false">${esc(pick(isFa, 'Paper', 'کاغذی'))}</button></div></header>
  <main class="stage">
    <figure class="poster" data-testid="image-poster">${art}<figcaption><span>${esc(pick(isFa, 'Composed locally · demo mode', 'ساخت محلی · حالت نمایشی'))}</span><span>POS-${String(seed % 900 + 100)}</span></figcaption></figure>
    <div class="side"><span class="eyebrow">${esc(pick(isFa, 'Prompt', 'درخواست'))}</span><p class="prompt">${esc(subject)}</p><p class="copy">${esc(pick(isFa, 'An illustrative poster drawn with inline SVG, shaped by the details of your request. Switch the style above to recolour it.', 'پوستری تصویری که با SVG درون‌خطی کشیده شده و با جزئیات درخواست تو شکل گرفته است. برای تغییر رنگ، سبک بالا را عوض کن.'))}</p><div class="swatch-row"><span style="background:var(--c1)"></span><span style="background:var(--c2)"></span><span style="background:var(--surface2)"></span></div></div>
  </main>
</div>`;
  const css = `
.app{display:flex;flex-direction:column;min-height:100dvh;background:radial-gradient(100% 70% at 50% 0%,#1a1014 0%,var(--bg) 60%)}
.bar{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;padding:12px 16px;border-bottom:1px solid var(--line);position:sticky;top:0;background:rgba(10,8,8,.78);backdrop-filter:blur(14px);z-index:20}
.brand{display:flex;align-items:center;gap:10px}
.brand strong{display:block;font-family:var(--display);font-size:16px;letter-spacing:.16em}
.brand small{display:block;color:var(--muted);font-size:9.5px;letter-spacing:.15em;text-transform:uppercase}
.styles{display:flex;gap:6px}
.style-chip{cursor:pointer}
.stage{display:grid;grid-template-columns:minmax(0,1fr);gap:18px;padding:18px;max-width:1080px;margin:0 auto;flex:1;align-items:center;width:100%}
.poster{position:relative;margin:0;width:min(100%,480px);margin-inline:auto;border-radius:22px;overflow:hidden;border:1px solid var(--line);background:#0a0808;box-shadow:0 34px 80px rgba(0,0,0,.55)}
.poster-svg{display:block;width:100%;height:auto}
.poster figcaption{display:flex;justify-content:space-between;gap:8px;padding:10px 14px;font-size:10px;letter-spacing:.1em;text-transform:uppercase;color:var(--muted);background:rgba(8,6,7,.9);border-top:1px solid var(--line)}
.side{padding:16px;border-radius:20px;border:1px solid var(--line);background:linear-gradient(160deg,var(--surface),rgba(8,6,7,.94))}
.eyebrow{display:block;font-size:9.5px;font-weight:700;letter-spacing:.22em;text-transform:uppercase;color:var(--accent2);margin-bottom:5px}
.prompt{font-family:var(--display);font-size:22px;line-height:1.25}
.copy{color:var(--muted);font-size:12px;line-height:1.65;margin-top:10px}
.swatch-row{display:flex;gap:8px;margin-top:14px}
.swatch-row span{width:34px;height:34px;border-radius:10px;border:1px solid var(--line)}
@media (min-width:860px){ .stage{grid-template-columns:minmax(0,1fr) minmax(280px,.7fr);gap:24px;padding:24px} }
@media (max-width:640px){ .bar{padding:10px 12px} .stage{padding:12px;gap:14px} .side{padding:14px} .prompt{font-size:19px} }
`;
  const script = `
(function(){
  var root = document.documentElement;
  var STYLES = [
    ['#ff7a1a', '#ffd166', '#151012'],
    ['#ff3b30', '#f4a261', '#1a0e0e'],
    ['#1d4ed8', '#f59e0b', '#131313']
  ];
  var chips = Array.prototype.slice.call(document.querySelectorAll('.style-chip'));
  chips.forEach(function(chip, index) {
    chip.addEventListener('click', function() {
      var style = STYLES[index] || STYLES[0];
      root.style.setProperty('--c1', style[0]);
      root.style.setProperty('--c2', style[1]);
      chips.forEach(function(node, i) {
        var on = i === index;
        node.classList.toggle('is-active', on);
        node.setAttribute('aria-pressed', String(on));
      });
    });
  });
})();
`;
  return { palette, output: { body, css, script } };
}

/* ------------------------------------------------------------------ */
/* Interactive HTML/CSS experience                                     */
/* ------------------------------------------------------------------ */

export function renderExperience(plan: CreationPlan, _design: DesignSystem): SceneResult {
  const { isFa, request, topic, seed } = plan;
  const palette: Palette = {
    bg: '#04060b',
    surface: '#0a101c',
    surface2: '#111a2c',
    ink: '#f2f7ff',
    muted: '#8fa0c0',
    accent: '#22d3ee',
    accent2: '#a78bfa',
    line: 'rgba(255,255,255,.1)',
  };
  const subject = topic && topic.length > 1 ? topic : pick(isFa, 'a light field', 'یک میدان نور');
  const scenes = [
    ['aurora', pick(isFa, 'Aurora', 'شفق'), '#22d3ee', '#a78bfa'],
    ['ember', pick(isFa, 'Ember', 'اخگر'), '#ff7a1a', '#ffd166'],
    ['depth', pick(isFa, 'Depth', 'عمق'), '#3b82f6', '#0ea5e9'],
  ];
  const sceneButtons = scenes
    .map(
      ([id, label, c1, c2], i) =>
        `<button type="button" class="scene-chip${i === 0 ? ' is-active' : ''}" data-scene="${id}" style="--s1:${c1};--s2:${c2}" aria-pressed="${i === 0}">${esc(label)}</button>`,
    )
    .join('');
  const body = `<div class="app">
  <h1 class="sr-only">${esc(request)}</h1>
  <div class="field" data-field aria-hidden="true">
    <span class="glow g1"></span><span class="glow g2"></span>
    <span class="ring r1"></span><span class="ring r2"></span><span class="ring r3"></span>
    <span class="core"></span>
    ${Array.from({ length: 18 }, (_, i) => `<span class="mote" style="--x:${(i * 47 + 9) % 100}%;--y:${(i * 29 + 13) % 100}%;--d:${(5 + (i % 6))}s;--delay:${(i % 5) * -0.8}s"></span>`).join('')}
  </div>
  <header class="bar"><span class="sr-only">${esc(subject)}</span><div class="brand"><span class="mark">${icon('spark')}</span><div><strong>LIGHT FIELD</strong><small>${esc(pick(isFa, 'An interactive HTML/CSS experience', 'یک تجربهٔ تعاملی HTML/CSS'))}</small></div></div><span class="hint">${esc(pick(isFa, 'Move the pointer · change the light', 'نشانگر را حرکت بده · نور را عوض کن'))}</span></header>
  <main class="overlay">
    <span class="eyebrow">${esc(pick(isFa, 'EXPERIENCE', 'تجربه'))}</span>
    <h2>${esc(isFa ? `${subject} — یک تجربهٔ زنده` : `${subject}, in motion.`)}</h2>
    <p>${esc(pick(isFa, 'A self-contained scene built only from HTML, CSS and a small inline script. Choose a light, tune the glow and move the pointer to shift the field.', 'صحنه‌ای خودبسنده که فقط از HTML، CSS و یک اسکریپت کوچک درون‌خطی ساخته شده. یک نور انتخاب کن، درخشش را تنظیم کن و برای جابه‌جایی میدان نشانگر را حرکت بده.'))}</p>
    <div class="scenes" role="group" aria-label="${esc(pick(isFa, 'Scene', 'صحنه'))}">${sceneButtons}</div>
    <label class="slider"><span>${esc(pick(isFa, 'Glow', 'درخشش'))}</span><input type="range" min="0" max="100" value="62" data-glow aria-label="${esc(pick(isFa, 'Glow', 'درخشش'))}"></label>
    <label class="slider"><span>${esc(pick(isFa, 'Motion', 'حرکت'))}</span><input type="range" min="0" max="100" value="48" data-motion aria-label="${esc(pick(isFa, 'Motion', 'حرکت'))}"></label>
  </main>
</div>`;
  const css = `
.app{position:relative;display:flex;flex-direction:column;min-height:100dvh;overflow:hidden;background:var(--bg);color:var(--ink)}
.field{position:absolute;inset:0;overflow:hidden;pointer-events:none}
.glow{position:absolute;border-radius:50%;filter:blur(60px);opacity:calc(var(--glow, .62));transition:background .8s ease}
.glow.g1{width:70vw;height:70vw;left:calc(50% + var(--mx, 0px) - 35vw);top:calc(45% + var(--my, 0px) - 35vw);background:radial-gradient(circle,var(--c1),transparent 66%);animation:drift1 calc(16s / var(--speed, 1)) ease-in-out infinite}
.glow.g2{width:52vw;height:52vw;left:calc(58% + var(--mx, 0px) - 26vw);top:calc(52% + var(--my, 0px) - 26vw);background:radial-gradient(circle,var(--c2),transparent 68%);animation:drift2 calc(19s / var(--speed, 1)) ease-in-out infinite}
.ring{position:absolute;left:50%;top:46%;border-radius:50%;border:1px solid color-mix(in srgb,var(--c1) 45%,transparent);transform:translate(-50%,-50%) rotate(var(--rot, 0deg));transition:border-color .8s}
.ring.r1{width:min(58vw,440px);aspect-ratio:1;animation:spinSlow calc(38s / var(--speed, 1)) linear infinite}
.ring.r2{width:min(76vw,600px);height:min(28vw,220px);animation:spinReverse calc(44s / var(--speed, 1)) linear infinite}
.ring.r3{width:min(40vw,300px);aspect-ratio:1;border-style:dashed;opacity:.55;animation:spinSlow calc(28s / var(--speed, 1)) linear infinite}
.core{position:absolute;left:50%;top:46%;width:min(24vw,170px);aspect-ratio:1;transform:translate(-50%,-50%);border-radius:50%;background:radial-gradient(circle at 34% 30%,#fff,var(--c1) 42%,color-mix(in srgb,var(--c2) 80%,#000) 82%);box-shadow:0 0 calc(var(--glow, .62) * 90px) var(--c1),0 0 40px var(--c2);animation:pulseGlow calc(4.4s / var(--speed, 1)) ease-in-out infinite;transition:box-shadow .4s}
.mote{position:absolute;left:var(--x);top:var(--y);width:4px;height:4px;border-radius:50%;background:#fff;opacity:.7;box-shadow:0 0 10px var(--c1);animation:moteFloat var(--d) linear var(--delay) infinite}
.bar{position:relative;z-index:3;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 18px}
.brand{display:flex;align-items:center;gap:10px}
.brand strong{display:block;font-family:var(--display);font-size:15px;letter-spacing:.2em}
.brand small{display:block;color:var(--muted);font-size:9px;letter-spacing:.16em;text-transform:uppercase}
.hint{font-size:10.5px;color:var(--muted);letter-spacing:.06em}
.overlay{position:relative;z-index:3;margin-top:auto;padding:24px 18px 34px;max-width:1080px;width:100%;margin-inline:auto;display:flex;flex-direction:column;gap:10px;background:linear-gradient(180deg,transparent,rgba(4,6,11,.72) 40%)}
.eyebrow{display:block;font-size:10px;font-weight:700;letter-spacing:.26em;text-transform:uppercase;color:var(--c1)}
.overlay h2{font-family:var(--display);font-size:clamp(30px,5.4vw,58px);line-height:1.02;max-width:16ch}
.overlay p{max-width:58ch;color:var(--muted);font-size:13px;line-height:1.65}
.scenes{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}
.scene-chip{cursor:pointer;padding:8px 13px;border-radius:999px;border:1px solid var(--line);background:rgba(8,12,22,.66);color:var(--muted);font-size:11px;font-weight:700;letter-spacing:.04em;backdrop-filter:blur(10px)}
.scene-chip.is-active{border-color:var(--s1);color:var(--ink);background:color-mix(in srgb,var(--s1) 18%,transparent);box-shadow:0 0 20px color-mix(in srgb,var(--s1) 26%,transparent)}
.slider{display:grid;grid-template-columns:64px minmax(0,240px);align-items:center;gap:10px;font-size:10.5px;letter-spacing:.1em;text-transform:uppercase;color:var(--muted)}
.slider input{width:100%;accent-color:var(--c1)}
@keyframes drift1{0%,100%{transform:translate3d(0,0,0) scale(1)}50%{transform:translate3d(-6vw,-4vh,0) scale(1.08)}}
@keyframes drift2{0%,100%{transform:translate3d(0,0,0) scale(1)}50%{transform:translate3d(5vw,3vh,0) scale(.94)}}
@keyframes spinReverse{to{transform:translate(-50%,-50%) rotate(360deg)}}
@keyframes moteFloat{0%{transform:translateY(0);opacity:0}15%{opacity:.8}100%{transform:translateY(-120px);opacity:0}}
@media (max-width:640px){
  .bar{padding:10px 12px}
  .hint{display:none}
  .overlay{padding:18px 12px 26px}
  .overlay h2{font-size:30px}
  .overlay p{font-size:12px}
  .ring.r1{width:82vw}.ring.r2{width:100vw}.ring.r3{width:58vw}
  .core{width:34vw}
  .glow.g1{width:120vw;height:120vw;left:calc(50% - 60vw)}.glow.g2{width:90vw;height:90vw;left:calc(50% - 45vw)}
  .slider{grid-template-columns:52px minmax(0,1fr)}
}
`;
  const script = `
(function(){
  var root = document.documentElement;
  var SCENES = ${json(scenes.map(([id, label, c1, c2]) => ({ id: id, c1: c1, c2: c2 })))};
  var chips = Array.prototype.slice.call(document.querySelectorAll('.scene-chip'));
  var glow = document.querySelector('[data-glow]');
  var motion = document.querySelector('[data-motion]');

  function apply(c1, c2) {
    root.style.setProperty('--c1', c1);
    root.style.setProperty('--c2', c2);
  }
  chips.forEach(function(chip) {
    chip.addEventListener('click', function() {
      var id = chip.getAttribute('data-scene');
      var scene = SCENES[0];
      SCENES.forEach(function(entry) { if (entry.id === id) scene = entry; });
      apply(scene.c1, scene.c2);
      chips.forEach(function(node) {
        var on = node.getAttribute('data-scene') === id;
        node.classList.toggle('is-active', on);
        node.setAttribute('aria-pressed', String(on));
      });
    });
  });
  if (glow) glow.addEventListener('input', function() {
    root.style.setProperty('--glow', String(Number(glow.value) / 100));
  });
  if (motion) motion.addEventListener('input', function() {
    root.style.setProperty('--speed', String(0.4 + Number(motion.value) / 100 * 1.8));
  });
  document.addEventListener('pointermove', function(event) {
    if (event.pointerType === 'touch') return;
    var x = (event.clientX / window.innerWidth - 0.5) * 40;
    var y = (event.clientY / window.innerHeight - 0.5) * 30;
    root.style.setProperty('--mx', x.toFixed(1) + 'px');
    root.style.setProperty('--my', y.toFixed(1) + 'px');
  });
  apply(SCENES[0].c1, SCENES[0].c2);
})();
`;
  return { palette, output: { body, css, script } };
}

/* ------------------------------------------------------------------ */
/* Visual concept board                                                */
/* ------------------------------------------------------------------ */

export function renderConceptBoard(plan: CreationPlan, _design: DesignSystem): SceneResult {
  const { isFa, request, topic, seed } = plan;
  const palette: Palette = {
    bg: '#090b10',
    surface: '#11151e',
    surface2: '#181e2b',
    ink: '#f2f5fb',
    muted: '#98a4b8',
    accent: '#e6c15a',
    accent2: '#38bdf8',
    line: 'rgba(255,255,255,.1)',
  };
  const subject = topic && topic.length > 1 ? topic : pick(isFa, 'a new direction', 'یک جهت تازه');
  const directions = [
    ['dusk', pick(isFa, 'Dusk', 'غروب'), '#e6c15a', '#7c3aed', '#101018'],
    ['forge', pick(isFa, 'Forge', 'کوره'), '#ff7a1a', '#ffd166', '#180d08'],
    ['glass', pick(isFa, 'Glass', 'شیشه'), '#22d3ee', '#6366f1', '#071018'],
  ];
  const dirs = directions
    .map(
      ([id, label, c1, c2, bg], i) =>
        `<button type="button" class="dir${i === 0 ? ' is-active' : ''}" data-dir="${id}" style="--c1:${c1};--c2:${c2};--bg:${bg}" aria-pressed="${i === 0}"><span class="dir-chip"></span><span>${esc(label)}</span></button>`,
    )
    .join('');
  const tiles = [0, 1, 2]
    .map((i) => {
      const s = (seed + (hashOf(subject) % 300) + i * 97) % 997;
      return `<div class="mood m${i + 1}" style="--rot:${(s % 40) - 20}deg"><span class="m-shape s1"></span><span class="m-shape s2"></span><span class="m-shape s3"></span></div>`;
    })
    .join('');
  const body = `<div class="app">
  <h1 class="sr-only">${esc(request)}</h1>
  <header class="bar"><div class="brand"><span class="mark">${icon('palette')}</span><div><strong>CONCEPT BOARD</strong><small>${esc(pick(isFa, 'Visual direction', 'جهت بصری'))}</small></div></div><span class="dirs" role="group" aria-label="${esc(pick(isFa, 'Direction', 'جهت'))}">${dirs}</span></header>
  <main class="board" data-testid="concept-board">
    <section class="head"><span class="eyebrow">${esc(pick(isFa, 'CONCEPT', 'کانسپت'))}</span><h2>${esc(subject)}</h2><p>${esc(pick(isFa, `A moodboard for ${subject}: the palette, type voice, mood tiles and keywords that set the direction before a single screen is built.`, `مودبوردی برای ${subject}: پالت، صدای تایپ، کاشی‌های حس و کلیدواژه‌هایی که پیش از ساخت حتی یک صفحه، جهت را مشخص می‌کنند.`))}</p></section>
    <section class="palette-block"><span class="eyebrow">${esc(pick(isFa, 'Palette', 'پالت'))}</span><div class="swatches"><div style="background:var(--c1)"><span>${esc(pick(isFa, 'Accent', 'لهجه'))}</span><small>var(--c1)</small></div><div style="background:var(--c2)"><span>${esc(pick(isFa, 'Secondary', 'ثانویه'))}</span><small>var(--c2)</small></div><div style="background:var(--bg)"><span>${esc(pick(isFa, 'Surface', 'سطح'))}</span><small>var(--bg)</small></div><div style="background:var(--ink)"><span>${esc(pick(isFa, 'Ink', 'متن'))}</span><small>var(--ink)</small></div></div></section>
    <section class="type-block"><span class="eyebrow">${esc(pick(isFa, 'Typography', 'تایپوگرافی'))}</span><div class="specimen"><strong>Aa</strong><div><h3>${esc(pick(isFa, 'Display — headline voice', 'نمایشی — صدای تیتر'))}</h3><p>${esc(pick(isFa, 'Body — calm, legible copy for every detail.', 'متن — آرام و خوانا برای هر جزئیات.'))}</p><small>Display · Body · Mono</small></div></div></section>
    <section class="mood-block"><span class="eyebrow">${esc(pick(isFa, 'Mood', 'حس'))}</span><div class="moods">${tiles}</div></section>
    <section class="keywords"><span class="eyebrow">${esc(pick(isFa, 'Keywords', 'کلیدواژه‌ها'))}</span><div class="chips">${[pick(isFa, 'Bold', 'جسور'), pick(isFa, 'Focused', 'متمرکز'), pick(isFa, 'Cinematic', 'سینمایی'), pick(isFa, 'Playful', 'بازیگوش'), pick(isFa, 'Modern', 'مدرن')].map((k) => `<span class="chip">${esc(k)}</span>`).join('')}</div></section>
  </main>
</div>`;
  const css = `
.app{display:flex;flex-direction:column;min-height:100dvh;background:radial-gradient(100% 70% at 50% 0%,color-mix(in srgb,var(--c1) 14%,transparent) 0%,var(--bg) 58%);transition:background .6s}
.bar{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;padding:12px 16px;border-bottom:1px solid var(--line);position:sticky;top:0;background:rgba(9,11,16,.78);backdrop-filter:blur(14px);z-index:20}
.brand{display:flex;align-items:center;gap:10px}
.brand strong{display:block;font-family:var(--display);font-size:16px;letter-spacing:.16em}
.brand small{display:block;color:var(--muted);font-size:9.5px;letter-spacing:.15em;text-transform:uppercase}
.dirs{display:flex;gap:6px}
.dir{display:inline-flex;align-items:center;gap:6px;padding:6px 11px;border-radius:999px;border:1px solid var(--line);background:rgba(255,255,255,.03);color:var(--muted);font-size:11px;font-weight:700}
.dir.is-active{border-color:var(--c1);color:var(--ink);background:color-mix(in srgb,var(--c1) 14%,transparent)}
.dir-chip{width:12px;height:12px;border-radius:50%;background:linear-gradient(135deg,var(--c1),var(--c2))}
.board{display:flex;flex-direction:column;gap:14px;padding:18px;max-width:1100px;margin:0 auto;flex:1;width:100%}
.eyebrow{display:block;font-size:9.5px;font-weight:700;letter-spacing:.22em;text-transform:uppercase;color:var(--c1);margin-bottom:6px}
.head h2{font-family:var(--display);font-size:clamp(30px,5vw,54px);line-height:1.02}
.head p{max-width:58ch;color:var(--muted);font-size:13px;line-height:1.65;margin-top:10px}
.palette-block,.type-block,.mood-block,.keywords{padding:16px;border-radius:20px;border:1px solid var(--line);background:linear-gradient(160deg,var(--surface),rgba(7,9,13,.95))}
.swatches{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:10px}
.swatches div{display:flex;flex-direction:column;justify-content:flex-end;min-height:110px;padding:10px;border-radius:14px;border:1px solid rgba(255,255,255,.12);color:#fff}
.swatches span{font-size:11px;font-weight:700}
.swatches small{font-family:var(--mono);font-size:9px;opacity:.75}
.specimen{display:flex;align-items:center;gap:18px}
.specimen > strong{font-family:var(--display);font-size:64px;line-height:1;color:var(--c1)}
.specimen h3{font-family:var(--display);font-size:20px}
.specimen p{color:var(--muted);font-size:12px;line-height:1.6;margin:4px 0}
.specimen small{font-family:var(--mono);font-size:9.5px;letter-spacing:.12em;text-transform:uppercase;color:var(--muted)}
.moods{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}
.mood{position:relative;aspect-ratio:4/3;border-radius:16px;overflow:hidden;border:1px solid rgba(255,255,255,.1);background:linear-gradient(150deg,color-mix(in srgb,var(--c2) 60%,var(--bg)),var(--bg) 70%)}
.m-shape{position:absolute;display:block;border-radius:50%;filter:blur(1px)}
.m-shape.s1{width:60%;aspect-ratio:1;left:-10%;top:-14%;background:radial-gradient(circle at 34% 30%,#fff,var(--c1) 48%,transparent 74%);opacity:.7}
.m-shape.s2{width:44%;aspect-ratio:1;right:4%;bottom:6%;background:radial-gradient(circle,var(--c2),transparent 72%);opacity:.6}
.m-shape.s3{width:26%;aspect-ratio:1;left:42%;top:36%;border:1.5px solid var(--c1);background:transparent;opacity:.8}
.chips{display:flex;flex-wrap:wrap;gap:7px}
@media (min-width:860px){ .board{padding:24px;gap:16px} .specimen > strong{font-size:84px} }
@media (max-width:640px){ .bar{padding:10px 12px} .board{padding:12px;gap:12px} .palette-block,.type-block,.mood-block,.keywords{padding:12px} .specimen > strong{font-size:52px} .specimen{gap:12px} }
`;
  const script = `
(function(){
  var root = document.documentElement;
  var DIRS = ${json(directions.map(([id, label, c1, c2, bg]) => ({ id: id, c1: c1, c2: c2, bg: bg })))};
  var buttons = Array.prototype.slice.call(document.querySelectorAll('.dir'));
  buttons.forEach(function(button) {
    button.addEventListener('click', function() {
      var id = button.getAttribute('data-dir');
      var dir = DIRS[0];
      DIRS.forEach(function(entry) { if (entry.id === id) dir = entry; });
      root.style.setProperty('--c1', dir.c1);
      root.style.setProperty('--c2', dir.c2);
      root.style.setProperty('--bg', dir.bg);
      buttons.forEach(function(node) {
        var on = node.getAttribute('data-dir') === id;
        node.classList.toggle('is-active', on);
        node.setAttribute('aria-pressed', String(on));
      });
    });
  });
})();
`;
  return { palette, output: { body, css, script } };
}

/* ------------------------------------------------------------------ */
/* Visual explainer                                                    */
/* ------------------------------------------------------------------ */

export function renderExplainer(plan: CreationPlan, _design: DesignSystem): SceneResult {
  const { isFa, request, topic, seed } = plan;
  const palette: Palette = {
    bg: '#080b0f',
    surface: '#10151c',
    surface2: '#181f29',
    ink: '#f2f6fa',
    muted: '#97a5b4',
    accent: '#38bdf8',
    accent2: '#f0c46a',
    line: 'rgba(255,255,255,.1)',
  };
  const subject = topic && topic.length > 1 ? topic : pick(isFa, 'this idea', 'این ایده');
  const lower = `${request} ${subject}`.toLowerCase();
  const football = /football|soccer|offside|fifa|فوتبال|آفساید/.test(lower);
  const steps = [
    [pick(isFa, 'Read the setup', 'موقعیت را بخوان'), pick(isFa, `Start with the situation: what ${subject} is and which parts are on the field.`, `با موقعیت شروع کن: ${subject} چیست و کدام بخش‌ها روی زمین هستند.`)],
    [pick(isFa, 'Follow the rule', 'قانون را دنبال کن'), pick(isFa, 'The middle step is the rule that decides the outcome. Look at the moving part, the line and the ball at the same moment.', 'گام میانی همان قانونی است که نتیجه را تعیین می‌کند. بخش متحرک، خط و توپ را در همان لحظه ببین.')],
    [pick(isFa, 'Check the outcome', 'نتیجه را بررسی کن'), pick(isFa, 'The last step is the result: what counts, what is called back and what play restarts. Test the same rule on the next example.', 'گام آخر نتیجه است: چه چیزی حساب می‌شود، چه چیزی برمی‌گردد و بازی از کجا شروع می‌شود. همان قانون را روی مثال بعدی امتحان کن.')],
  ]
    .map(
      ([title, detail], i) =>
        `<article class="step"><span class="step-index">${String(i + 1).padStart(2, '0')}</span><h3>${esc(title as string)}</h3><p>${esc(detail as string)}</p></article>`,
    )
    .join('');
  const diagram = football
    ? `<svg viewBox="0 0 640 340" class="diagram-svg" role="img" aria-label="${esc(pick(isFa, 'Offside line diagram', 'نمودار خط آفساید'))}">
        <rect width="640" height="340" rx="18" fill="#0a2416"/>
        <g fill="none" stroke="rgba(255,255,255,.6)" stroke-width="2"><rect x="20" y="20" width="600" height="300"/><path d="M320 20v300"/><circle cx="320" cy="170" r="44"/><rect x="20" y="100" width="70" height="140"/><rect x="550" y="100" width="70" height="140"/></g>
        <path d="M470 20v300" stroke="#f0c46a" stroke-width="2.4" stroke-dasharray="8 7"/>
        <g><circle cx="500" cy="170" r="13" fill="#38bdf8"/><circle cx="430" cy="150" r="13" fill="#38bdf8"/><circle cx="360" cy="200" r="13" fill="#38bdf8"/></g>
        <g><circle cx="540" cy="200" r="13" fill="#ff6b6b"/><circle cx="480" cy="220" r="13" fill="#ff6b6b"/></g>
        <circle cx="520" cy="190" r="7" fill="#fff"/>
        <text x="486" y="46" fill="#f0c46a" font-family="IBM Plex Mono, monospace" font-size="11">${esc(pick(isFa, 'OFFSIDE LINE', 'خط آفساید'))}</text>
      </svg>`
    : `<svg viewBox="0 0 640 340" class="diagram-svg" role="img" aria-label="${esc(pick(isFa, 'Concept flow diagram', 'نمودار جریان مفهوم'))}">
        <defs><linearGradient id="eg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#38bdf8"/><stop offset="1" stop-color="#f0c46a"/></linearGradient></defs>
        <rect width="640" height="340" rx="18" fill="#08121c"/>
        <g fill="none" stroke="url(#eg)" stroke-width="3"><circle cx="140" cy="170" r="58"/><rect x="270" y="112" width="116" height="116" rx="26"/><path d="M460 112l58 58-58 58-58-58z"/></g>
        <g stroke="rgba(255,255,255,.45)" stroke-width="2" stroke-dasharray="6 6"><path d="M198 170h72M386 170h16"/></g>
        <g font-family="IBM Plex Mono, monospace" font-size="11" fill="#cfe8ff" text-anchor="middle"><text x="140" y="266">01</text><text x="328" y="266">02</text><text x="460" y="266">03</text></g>
      </svg>`;
  const body = `<div class="app">
  <h1 class="sr-only">${esc(request)}</h1>
  <header class="bar"><div class="brand"><span class="mark">${icon('doc')}</span><div><strong>VISUAL EXPLAINER</strong><small>${esc(pick(isFa, 'A worked explanation', 'یک توضیح ساخته‌شده'))}</small></div></div><span class="badge">${esc(pick(isFa, 'Demo mode', 'حالت نمایشی'))}</span></header>
  <main class="article">
    <span class="eyebrow">${esc(pick(isFa, 'QUESTION', 'پرسش'))}</span>
    <h2>${esc(request)}</h2>
    <p class="lede">${esc(isFa ? `این صفحه ${subject} را روی سه گام و یک نمودار باز می‌کند. محتوا به‌صورت محلی در حالت نمایشی ساخته شده است.` : `This page breaks ${subject} into three steps and one diagram. The content is composed locally in demo mode.`)}</p>
    <figure class="diagram">${diagram}<figcaption>${esc(football ? pick(isFa, 'The attacker is level with the second-last defender when the ball is played — onside.', 'مهاجم هنگام پاس با دومین مدافع آخر هم‌سطح است — آفساید نیست.') : pick(isFa, 'The flow from setup to rule to outcome.', 'جریان از موقعیت تا قانون تا نتیجه.'))}</figcaption></figure>
    <section class="steps">${steps}</section>
    <section class="note"><span class="eyebrow">${esc(pick(isFa, 'How this was made', 'چگونه ساخته شد'))}</span><p>${esc(pick(isFa, 'Composed locally by the Petros UIX engine from the request; it is a demonstration of the visual explainer, not a live remote answer.', 'ساخته‌شدهٔ محلی توسط موتور Petros UIX از روی درخواست؛ این نمایش یک توضیح تصویری است، نه پاسخ زندهٔ سرویس بیرونی.'))}</p></section>
  </main>
</div>`;
  const css = `
.app{display:flex;flex-direction:column;min-height:100dvh;background:radial-gradient(100% 60% at 50% 0%,#12202e 0%,var(--bg) 60%)}
.bar{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 16px;border-bottom:1px solid var(--line)}
.brand{display:flex;align-items:center;gap:10px}
.brand strong{display:block;font-family:var(--display);font-size:15px;letter-spacing:.16em}
.brand small{display:block;color:var(--muted);font-size:9.5px;letter-spacing:.13em;text-transform:uppercase}
.badge{padding:5px 10px;border-radius:999px;border:1px solid var(--line);background:rgba(255,255,255,.03);font-family:var(--mono);font-size:9.5px;letter-spacing:.1em;text-transform:uppercase;color:var(--muted)}
.article{display:flex;flex-direction:column;gap:14px;padding:22px 18px 34px;max-width:900px;margin:0 auto;width:100%}
.eyebrow{display:block;font-size:9.5px;font-weight:700;letter-spacing:.22em;text-transform:uppercase;color:var(--accent);margin-bottom:4px}
.article h2{font-family:var(--display);font-size:clamp(28px,4.6vw,44px);line-height:1.06}
.lede{color:var(--muted);font-size:13.5px;line-height:1.7;max-width:64ch}
.diagram{margin:4px 0;border-radius:20px;overflow:hidden;border:1px solid var(--line);background:var(--surface)}
.diagram-svg{display:block;width:100%;height:auto}
.diagram figcaption{padding:10px 14px;color:var(--muted);font-size:11px;line-height:1.5;border-top:1px solid var(--line)}
.steps{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}
.step{padding:16px;border-radius:18px;border:1px solid var(--line);background:linear-gradient(160deg,var(--surface),rgba(8,11,15,.95))}
.step-index{display:inline-block;font-family:var(--mono);font-size:10px;font-weight:700;color:var(--accent);margin-bottom:8px}
.step h3{font-size:13.5px;font-weight:700;margin-bottom:6px}
.step p{color:var(--muted);font-size:11.5px;line-height:1.6}
.note{padding:16px;border-radius:18px;border:1px solid var(--line);background:rgba(255,255,255,.02)}
.note p{color:var(--muted);font-size:11.5px;line-height:1.6}
@media (max-width:640px){ .bar{padding:10px 12px} .article{padding:16px 12px 26px;gap:12px} .article h2{font-size:27px} .lede{font-size:12.5px} }
`;
  return { palette, output: { body, css } };
}
