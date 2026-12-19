/**
 * Max Payne-inspired game menu.
 *
 * A noir main menu: rain over a city skyline, a vertical list of chapters,
 * graphic-novel panels and an optional bullet-time treatment. The motion and
 * type follow the `cinematic-story` design system from the original UIX Maker
 * templates, and the menu follows the original `Hero`/`Timeline` block shapes.
 */
import type { CreationPlan } from '../classify';
import type { DesignSystem, Palette, SceneOutput } from '../core';
import { esc, icon, pick } from '../core';

export interface SceneResult {
  palette: Palette;
  output: SceneOutput;
}

const PALETTE: Palette = {
  bg: '#080808',
  surface: '#121213',
  surface2: '#1b1b1d',
  ink: '#f3eee2',
  muted: '#a29d93',
  accent: '#e6c15a',
  accent2: '#c0392b',
  line: 'rgba(255,255,255,.1)',
};

function cityBackdrop(seed: number): string {
  const towers: string[] = [];
  for (let i = 0; i < 16; i += 1) {
    const s = (seed + i * 59) % 991;
    const w = 60 + (s % 70);
    const h = 130 + ((s * 5) % 220);
    const x = i * 82 - 20;
    const y = 420 - h;
    towers.push(
      `<rect x="${x}" y="${y}" width="${w}" height="${h + 40}" fill="#0c0c0d"/>`,
      `<rect x="${x}" y="${y}" width="${w}" height="3" fill="rgba(230,193,90,.14)"/>`,
    );
    for (let r = 0; r < 5; r += 1) {
      for (let c = 0; c < 3; c += 1) {
        if ((s + r * 13 + c * 7) % 3 !== 0) continue;
        towers.push(`<rect x="${x + 8 + c * (w / 3.4)}" y="${y + 12 + r * 30}" width="6" height="10" fill="rgba(230,193,90,.22)"/>`);
      }
    }
  }
  return `<svg class="city" viewBox="0 0 1400 520" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
  <defs>
    <linearGradient id="night" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1018"/><stop offset=".6" stop-color="#2a1b12"/><stop offset="1" stop-color="#0a0808"/></linearGradient>
    <radialGradient id="lamp"><stop offset="0" stop-color="#e6c15a" stop-opacity=".22"/><stop offset="1" stop-color="#e6c15a" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="1400" height="520" fill="url(#night)"/>
  <circle cx="1120" cy="190" r="280" fill="url(#lamp)"/>
  <circle cx="1120" cy="170" r="52" fill="rgba(230,193,90,.14)" stroke="rgba(230,193,90,.2)" stroke-width="2"/>
  ${towers.join('')}
</svg>`;
}

function comicPanels(isFa: boolean): string {
  const panels = [
    {
      title: isFa ? 'پنل ۱ — کوچه' : 'Panel 1 — The alley',
      art: '<path d="M40 150 120 40l70 22v120H40Z" fill="#16171a"/><path d="M120 40v120" stroke="rgba(255,255,255,.1)" stroke-width="2"/><path d="M78 96h18l8 34h-12l-3-18-3 18H74l4-34Z" fill="#0a0a0b"/><circle cx="96" cy="88" r="10" fill="#0a0a0b"/>',
    },
    {
      title: isFa ? 'پنل ۲ — باران' : 'Panel 2 — The rain',
      art: '<g stroke="rgba(230,193,90,.4)" stroke-width="1.4"><path d="M30 20l-14 44M70 10l-14 44M110 24l-14 44M150 8l-14 44M186 26l-14 44"/></g><path d="M20 130c40-22 96-22 140 0l14 30H18l2-30Z" fill="#111214"/><path d="M66 132h56v22H66Z" fill="#1c1d21" stroke="rgba(230,193,90,.3)" stroke-width="1.4"/>',
    },
    {
      title: isFa ? 'پنل ۳ — سایه' : 'Panel 3 — The shadow',
      art: '<path d="M60 160V70c0-22 18-40 40-40s40 18 40 40v90" fill="#121316"/><circle cx="100" cy="52" r="12" fill="#0a0a0b"/><path d="M100 66v52m0 0-20 22m20-22 20 22" stroke="#0a0a0b" stroke-width="6" stroke-linecap="round"/>',
    },
  ];
  return panels
    .map(
      (panel) => `<article class="comic-panel"><svg viewBox="0 0 200 190" role="img" aria-label="${esc(panel.title)}"><rect width="200" height="190" fill="#0b0b0c"/>${panel.art}</svg><span>${esc(panel.title)}</span></article>`,
    )
    .join('');
}

export function renderNoir(plan: CreationPlan, _design: DesignSystem): SceneResult {
  const { isFa, request, seed } = plan;

  const items = [
    { id: 'new', icon: 'play', label: pick(isFa, 'New Game', 'بازی جدید') },
    { id: 'continue', icon: 'chevron', label: pick(isFa, 'Continue', 'ادامه') },
    { id: 'chapters', icon: 'layers', label: pick(isFa, 'Chapters', 'فصل‌ها') },
    { id: 'settings', icon: 'gear', label: pick(isFa, 'Settings', 'تنظیمات') },
    { id: 'extras', icon: 'doc', label: pick(isFa, 'Extras', 'افزوده‌ها') },
    { id: 'quit', icon: 'back', label: pick(isFa, 'Quit', 'خروج') },
  ];

  const menu = items
    .map(
      (item, i) =>
        `<button type="button" class="menu-item${i === 0 ? ' is-active' : ''}" role="tab" data-item="${item.id}" aria-selected="${i === 0}" aria-controls="pane-${item.id}">${icon(item.icon)}<span>${esc(item.label)}</span></button>`,
    )
    .join('');

  const chapters = [
    [pick(isFa, 'Chapter 1 — The Cold Room', 'فصل ۱ — اتاق سرد'), pick(isFa, 'A routine raid ends in a hallway you were never meant to leave.', 'یک یورش معمول در راهرویی تمام می‌شود که نباید ترکش می‌کردی.'), 100],
    [pick(isFa, 'Chapter 2 — A Bullet for the Rain', 'فصل ۲ — گلوله‌ای برای باران'), pick(isFa, 'Follow the shell casings across the bridge before the water rises.', 'پوکه‌ها را تا آن‌طرف پل دنبال کن، پیش از آنکه آب بالا بیاید.'), 62],
    [pick(isFa, 'Chapter 3 — Last Light', 'فصل ۳ — آخرین نور'), pick(isFa, 'The last chapter opens under the neon of a hotel sign.', 'آخرین فصل زیر نئون تابلوی هتل باز می‌شود.'), 0],
  ];

  const chaptersHtml = chapters
    .map(
      ([title, detail, progress], i) =>
        `<article class="chapter${i === 1 ? ' is-selected' : ''}" data-chapter="${i}" tabindex="0"><span class="chapter-index">${String(i + 1).padStart(2, '0')}</span><div><h3>${esc(title)}</h3><p>${esc(detail)}</p></div><span class="chapter-progress">${progress === 100 ? icon('check') : `${progress}%`}</span></article>`,
    )
    .join('');

  const body = `<div class="app">
  <h1 class="sr-only">${esc(request)}</h1>
  ${cityBackdrop(seed)}
  <div class="rain" aria-hidden="true">${Array.from({ length: 34 }, (_, i) => `<span style="--x:${(i * 37 + 7) % 100}%;--d:${(0.9 + (i % 5) * 0.22).toFixed(2)}s;--delay:${(i % 7) * 0.17}s"></span>`).join('')}</div>
  <div class="grain" aria-hidden="true"></div>
  <div class="veil" aria-hidden="true"></div>

  <div class="menu-wrap">
    <header class="menu-top"><span class="studio">AIPETROS NOIR</span><span class="edition">${esc(pick(isFa, 'A Max Payne-inspired menu', 'منویی الهام‌گرفته از Max Payne'))}</span></header>

    <div class="menu-body">
      <section class="brand-side">
        <span class="kicker">${esc(pick(isFa, 'GAME MENU', 'منوی بازی'))}</span>
        <h2 class="game-title">NIGHT<br>FALLS</h2>
        <p class="tagline">${esc(pick(isFa, 'The city is cold. The rain keeps the record.', 'شهر سرد است. باران سابقه را نگه می‌دارد.'))}</p>
        <nav class="menu-list" role="tablist" aria-label="${esc(pick(isFa, 'Main menu', 'منوی اصلی'))}">${menu}</nav>
        <p class="menu-hint"><span class="kbd-row"><kbd class="keycap">↑</kbd><kbd class="keycap">↓</kbd> ${esc(pick(isFa, 'Navigate', 'حرکت'))}</span><span class="kbd-row"><kbd class="keycap">Enter</kbd> ${esc(pick(isFa, 'Select', 'انتخاب'))}</span></p>
      </section>

      <main class="menu-pane" data-testid="noir-pane">
        <section class="pane is-active" data-pane="new" role="tabpanel">
          <span class="eyebrow">${esc(pick(isFa, 'New game', 'بازی جدید'))}</span>
          <h3>${esc(pick(isFa, 'The Cold Room', 'اتاق سرد'))}</h3>
          <p class="pane-copy">${esc(pick(isFa, 'A routine raid, a warm gun and a city that has stopped answering. Three chapters; the first starts in a rain-soaked alley.', 'یورش معمول، یک قبضهٔ گرم و شهری که دیگر جواب نمی‌دهد. سه فصل؛ اولی در کوچه‌ای بارانی شروع می‌شود.'))}</p>
          <div class="pane-facts"><span>${esc(pick(isFa, '3 chapters', '۳ فصل'))}</span><span>${esc(pick(isFa, 'Single player', 'تک‌نفره'))}</span><span>${esc(pick(isFa, 'Noir story', 'داستان نوآر'))}</span></div>
          <button type="button" class="btn btn--primary" data-start="chapter-one">${icon('play')}<span>${esc(pick(isFa, 'Start chapter one', 'شروع فصل اول'))}</span></button>
        </section>

        <section class="pane" data-pane="continue" role="tabpanel" hidden>
          <span class="eyebrow">${esc(pick(isFa, 'Continue', 'ادامه'))}</span>
          <h3>${esc(pick(isFa, 'Chapter 2 — A Bullet for the Rain', 'فصل ۲ — گلوله‌ای برای باران'))}</h3>
          <p class="pane-copy">${esc(pick(isFa, 'The bridge, the shell casings and the hotel sign. Progress is kept in a local demo slot.', 'پل، پوکه‌ها و نئون هتل. پیشرفت در یک جای ذخیرهٔ نمایشی محلی نگه داشته می‌شود.'))}</p>
          <div class="progress-row"><span>${esc(pick(isFa, 'Chapter progress', 'پیشرفت فصل'))}</span><div class="meter"><span style="width:62%"></span></div><strong>62%</strong></div>
          <button type="button" class="btn btn--primary" data-start="chapter-two">${icon('play')}<span>${esc(pick(isFa, 'Continue chapter two', 'ادامهٔ فصل دوم'))}</span></button>
        </section>

        <section class="pane" data-pane="chapters" role="tabpanel" hidden>
          <span class="eyebrow">${esc(pick(isFa, 'Chapters', 'فصل‌ها'))}</span>
          <h3>${esc(pick(isFa, 'The story so far', 'داستان تا اینجا'))}</h3>
          <div class="chapter-list">${chaptersHtml}</div>
        </section>

        <section class="pane" data-pane="settings" role="tabpanel" hidden>
          <span class="eyebrow">${esc(pick(isFa, 'Settings', 'تنظیمات'))}</span>
          <h3>${esc(pick(isFa, 'Presentation', 'ارائه'))}</h3>
          <div class="toggle-list">
            <button type="button" class="toggle-row" data-toggle="bullet-time" aria-pressed="false"><span>${esc(pick(isFa, 'Bullet time', 'زمان گلوله'))}</span><span class="switch" aria-hidden="true"></span></button>
            <button type="button" class="toggle-row" data-toggle="grain" aria-pressed="true"><span>${esc(pick(isFa, 'Film grain', 'دانهٔ فیلم'))}</span><span class="switch" aria-hidden="true"></span></button>
            <button type="button" class="toggle-row" data-toggle="subtitles" aria-pressed="false"><span>${esc(pick(isFa, 'Subtitles', 'زیرنویس'))}</span><span class="switch" aria-hidden="true"></span></button>
          </div>
          <p class="pane-note">${esc(pick(isFa, 'Bullet time desaturates the city and slows the rain.', 'زمان گلوله شهر را بی‌رنگ می‌کند و باران را کند می‌سازد.'))}</p>
        </section>

        <section class="pane" data-pane="extras" role="tabpanel" hidden>
          <span class="eyebrow">${esc(pick(isFa, 'Extras', 'افزوده‌ها'))}</span>
          <h3>${esc(pick(isFa, 'Graphic novel panels', 'پنل‌های رمان گرافیکی'))}</h3>
          <div class="comic-grid">${comicPanels(isFa)}</div>
        </section>

        <section class="pane" data-pane="quit" role="tabpanel" hidden>
          <span class="eyebrow">${esc(pick(isFa, 'Quit', 'خروج'))}</span>
          <h3>${esc(pick(isFa, 'Close the case?', 'پرونده بسته شود؟'))}</h3>
          <p class="pane-copy">${esc(pick(isFa, 'Your demo progress stays on this page. Quitting returns to the menu.', 'پیشرفت نمایشی در همین صفحه می‌ماند. خروج به منو برمی‌گردد.'))}</p>
          <button type="button" class="btn btn--primary" data-quit>${icon('back')}<span>${esc(pick(isFa, 'Return to desktop', 'بازگشت به دسکتاپ'))}</span></button>
        </section>
      </main>
    </div>
  </div>

  <div class="loading-overlay" data-loading hidden>
    <div class="loading-card">
      <span class="eyebrow" data-loading-kicker>${esc(pick(isFa, 'AIPETROS NOIR', 'AIPETROS NOIR'))}</span>
      <h2 data-loading-title>${esc(pick(isFa, 'Chapter 1 — The Cold Room', 'فصل ۱ — اتاق سرد'))}</h2>
      <div class="meter loading-meter"><span></span></div>
      <p class="pane-copy" data-loading-copy>${esc(pick(isFa, 'The rain starts. The case opens.', 'باران شروع می‌شود. پرونده باز می‌شود.'))}</p>
      <button type="button" class="btn btn--sm" data-loading-back>${icon('back')}<span>${esc(pick(isFa, 'Back to menu', 'بازگشت به منو'))}</span></button>
    </div>
  </div>
  <div class="toast" data-toast hidden></div>
</div>`;

  const css = `
.app{position:relative;display:flex;flex-direction:column;min-height:100dvh;overflow:hidden;background:#070707;color:var(--ink)}
.city{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;filter:grayscale(.35) contrast(1.05);opacity:.92}
.rain{position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:2}
.rain span{position:absolute;top:-16%;left:var(--x);width:1.5px;height:64px;background:linear-gradient(to bottom,transparent,rgba(230,193,90,.75));transform:rotate(12deg);animation:rainFall var(--d) linear var(--delay) infinite}
.grain{position:absolute;inset:0;z-index:3;pointer-events:none;opacity:.4;background-image:repeating-linear-gradient(0deg,rgba(255,255,255,.04) 0 1px,transparent 1px 3px),repeating-linear-gradient(90deg,rgba(255,255,255,.03) 0 1px,transparent 1px 4px);mix-blend-mode:overlay}
.veil{position:absolute;inset:0;z-index:1;pointer-events:none;background:radial-gradient(120% 90% at 50% 10%,transparent 35%,rgba(0,0,0,.72) 100%),linear-gradient(90deg,rgba(4,4,5,.92),rgba(4,4,5,.5) 55%,transparent)}
.menu-wrap{position:relative;z-index:4;display:flex;flex-direction:column;flex:1;min-height:100dvh;width:100%;max-width:1440px;margin:0 auto;padding:14px}
.menu-top{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 4px 18px;color:var(--muted);font-size:10px;font-weight:600;letter-spacing:.18em;text-transform:uppercase}
.studio{color:var(--accent)}
.menu-body{display:grid;grid-template-columns:minmax(0,1fr);gap:18px;flex:1;align-items:center;padding-bottom:24px}
.kicker{display:block;font-size:10px;font-weight:700;letter-spacing:.34em;text-transform:uppercase;color:var(--accent);margin-bottom:10px}
.game-title{font-family:var(--display);font-size:clamp(52px,10vw,110px);line-height:.88;letter-spacing:-.02em;font-weight:600;color:#f6f1e3;text-shadow:0 10px 40px rgba(0,0,0,.65);margin-bottom:10px}
.tagline{max-width:32ch;color:var(--muted);font-size:13px;line-height:1.6;margin-bottom:18px}
.menu-list{display:flex;flex-direction:column;gap:2px;max-width:300px}
.menu-item{display:flex;align-items:center;gap:11px;padding:10px 12px;border:1px solid transparent;border-radius:10px;background:transparent;color:var(--muted);font-family:var(--display);font-size:19px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;text-align:start;transition:color .22s,transform .22s var(--ease),background .22s,border-color .22s}
.menu-item .ic{width:16px;height:16px;opacity:.7}
.menu-item:hover{color:var(--ink);transform:translateX(3px)}
.menu-item.is-active{color:#0a0a0b;background:linear-gradient(120deg,var(--accent),color-mix(in srgb,var(--accent) 62%,#fff));border-color:transparent;box-shadow:0 10px 30px color-mix(in srgb,var(--accent) 22%,transparent)}
.menu-item.is-active .ic{opacity:1}
.menu-hint{display:flex;flex-wrap:wrap;gap:12px;margin-top:16px;color:var(--muted);font-size:10.5px}
.menu-pane{border:1px solid var(--line);border-radius:20px;background:linear-gradient(160deg,rgba(19,19,21,.86),rgba(7,7,8,.92));backdrop-filter:blur(16px);padding:18px;min-width:0;animation:fadeUp .5s var(--ease) both}
.pane[hidden]{display:none}
.eyebrow{display:block;font-size:9.5px;font-weight:700;letter-spacing:.26em;text-transform:uppercase;color:var(--accent);margin-bottom:5px}
h3{font-family:var(--display);font-size:25px;line-height:1.12;letter-spacing:.01em}
.pane-copy{color:var(--muted);font-size:12.5px;line-height:1.65;margin:10px 0 14px}
.pane-facts{display:flex;flex-wrap:wrap;gap:7px;margin-bottom:16px}
.pane-facts span{padding:5px 9px;border-radius:7px;border:1px solid var(--line);background:rgba(255,255,255,.03);font-family:var(--mono);font-size:9.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
.pane-note{margin-top:12px;color:var(--muted);font-size:11px;line-height:1.55}
.progress-row{display:grid;grid-template-columns:auto minmax(0,1fr) 42px;align-items:center;gap:10px;font-size:11px;color:var(--muted);margin-bottom:16px}
.progress-row strong{text-align:end;font-family:var(--mono);font-size:10.5px;color:var(--ink)}
.chapter-list{display:grid;gap:8px;margin-top:12px}
.chapter{display:flex;align-items:flex-start;gap:11px;padding:12px;border-radius:14px;border:1px solid var(--line);background:rgba(255,255,255,.025);cursor:pointer;transition:border-color .2s,transform .2s}
.chapter:hover,.chapter.is-selected{border-color:color-mix(in srgb,var(--accent) 48%,transparent);transform:translateY(-1px)}
.chapter-index{font-family:var(--mono);font-size:10px;font-weight:700;color:var(--accent);padding-top:2px}
.chapter div{flex:1;min-width:0}
.chapter h3{font-family:var(--body);font-size:12.5px;letter-spacing:0}
.chapter p{color:var(--muted);font-size:11px;line-height:1.5;margin-top:3px}
.chapter-progress{font-family:var(--mono);font-size:10px;color:var(--accent);display:inline-flex;align-items:center}
.toggle-list{display:grid;gap:8px;margin-top:10px}
.toggle-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 14px;border-radius:14px;border:1px solid var(--line);background:rgba(255,255,255,.03);font-size:12.5px;font-weight:600;text-align:start}
.toggle-row:hover{border-color:color-mix(in srgb,var(--accent) 42%,transparent)}
.switch{position:relative;width:38px;height:22px;border-radius:999px;background:rgba(255,255,255,.12);transition:background .25s;flex:none}
.switch::after{content:"";position:absolute;top:3px;inset-inline-start:3px;width:16px;height:16px;border-radius:50%;background:#fff;transition:transform .25s var(--ease)}
.toggle-row[aria-pressed="true"] .switch{background:var(--accent)}
.toggle-row[aria-pressed="true"] .switch::after{transform:translateX(16px)}
[dir="rtl"] .toggle-row[aria-pressed="true"] .switch::after{transform:translateX(-16px)}
.comic-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin-top:12px}
.comic-panel{display:flex;flex-direction:column;gap:6px}
.comic-panel svg{width:100%;height:auto;border-radius:10px;border:1px solid var(--line);display:block;transition:transform .35s var(--ease),border-color .35s}
.comic-panel:hover svg{transform:scale(1.025);border-color:color-mix(in srgb,var(--accent) 48%,transparent)}
.comic-panel span{font-size:10px;color:var(--muted);letter-spacing:.04em}
.loading-overlay{position:fixed;inset:0;z-index:20;display:grid;place-items:center;padding:18px;background:rgba(4,4,5,.9);backdrop-filter:blur(10px);animation:fadeIn .35s ease both}
.loading-overlay[hidden]{display:none}
.loading-card{width:min(560px,100%);padding:22px;border-radius:20px;border:1px solid color-mix(in srgb,var(--accent) 30%,transparent);background:linear-gradient(160deg,rgba(20,20,22,.96),rgba(7,7,8,.98));box-shadow:0 30px 80px rgba(0,0,0,.6)}
.loading-meter{margin:16px 0 12px;height:4px}
.loading-meter span{display:block;height:100%;width:40%;border-radius:999px;background:linear-gradient(90deg,var(--accent),var(--accent2));animation:loadSlide 1.1s ease-in-out infinite}
.toast{position:fixed;inset-inline:0;bottom:20px;margin-inline:auto;width:max-content;max-width:90vw;padding:9px 16px;border-radius:999px;border:1px solid color-mix(in srgb,var(--accent) 45%,transparent);background:rgba(12,12,13,.95);color:var(--ink);font-size:12px;font-weight:700;z-index:30;animation:popIn .35s var(--ease)}
.toast[hidden]{display:none}
.app.bullet-time .city{filter:grayscale(.85) contrast(1.2) brightness(.8);transition:filter .6s ease}
.app.bullet-time .rain span{animation-duration:calc(var(--d) * 4);opacity:.55}
.app.bullet-time .veil{background:radial-gradient(120% 90% at 50% 10%,transparent 25%,rgba(0,0,0,.85) 100%),linear-gradient(90deg,rgba(3,6,12,.94),rgba(3,6,12,.6) 55%,transparent)}
.app.no-grain .grain{display:none}
@keyframes rainFall{from{transform:translateY(-20vh) rotate(12deg)}to{transform:translateY(135vh) rotate(12deg)}}
@keyframes loadSlide{0%{transform:translateX(0)}50%{transform:translateX(140%)}100%{transform:translateX(0)}}
@media (min-width:900px){
  .menu-body{grid-template-columns:minmax(0,1fr) minmax(360px,.85fr);gap:28px;padding-inline:12px}
}
@media (max-width:640px){
  .menu-wrap{padding:10px}
  .menu-top{padding-bottom:10px}
  .game-title{font-size:54px}
  .menu-list{max-width:none}
  .menu-item{padding:8px 10px;font-size:16px}
  .menu-pane{padding:14px;border-radius:16px}
  h3{font-size:21px}
}
`;

  const script = `
(function(){
  var app = document.querySelector('.app');
  var items = Array.prototype.slice.call(document.querySelectorAll('.menu-item'));
  var panes = Array.prototype.slice.call(document.querySelectorAll('.pane'));
  var chapters = Array.prototype.slice.call(document.querySelectorAll('.chapter'));
  var toggles = Array.prototype.slice.call(document.querySelectorAll('.toggle-row'));
  var loading = document.querySelector('[data-loading]');
  var toast = document.querySelector('[data-toast]');
  var toastTimer = null;
  var loadTimer = null;
  var active = 0;
  var COPY = ${JSON.stringify({
    chapterOne: pick(isFa, 'Chapter 1 — The Cold Room', 'فصل ۱ — اتاق سرد'),
    chapterTwo: pick(isFa, 'Chapter 2 — A Bullet for the Rain', 'فصل ۲ — گلوله‌ای برای باران'),
    opened: pick(isFa, 'Chapter loaded — demo mode', 'فصل بارگذاری شد — حالت نمایشی'),
    chapterPicked: pick(isFa, 'Chapter selected', 'فصل انتخاب شد'),
    quit: pick(isFa, 'Returning to the menu — demo mode', 'بازگشت به منو — حالت نمایشی'),
    back: pick(isFa, 'Back to menu', 'بازگشت به منو'),
  })};

  function showToast(text) {
    if (!toast) return;
    toast.textContent = text;
    toast.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function() { toast.hidden = true; }, 1800);
  }

  function open(id) {
    active = items.findIndex(function(item) { return item.getAttribute('data-item') === id; });
    if (active < 0) active = 0;
    items.forEach(function(item, i) {
      var on = i === active;
      item.classList.toggle('is-active', on);
      item.setAttribute('aria-selected', String(on));
    });
    panes.forEach(function(pane) {
      var on = pane.getAttribute('data-pane') === id;
      pane.classList.toggle('is-active', on);
      pane.hidden = !on;
    });
  }

  function start(title) {
    if (!loading) return;
    var titleNode = loading.querySelector('[data-loading-title]');
    if (titleNode) titleNode.textContent = title;
    loading.hidden = false;
    window.clearTimeout(loadTimer);
    loadTimer = window.setTimeout(function() {
      showToast(COPY.opened);
    }, 1300);
  }
  function closeLoading() {
    window.clearTimeout(loadTimer);
    if (loading) loading.hidden = true;
  }

  items.forEach(function(item) {
    item.addEventListener('click', function() { open(item.getAttribute('data-item')); });
  });
  chapters.forEach(function(chapter) {
    chapter.addEventListener('click', function() {
      chapters.forEach(function(node) { node.classList.toggle('is-selected', node === chapter); });
      showToast(COPY.chapterPicked);
    });
    chapter.addEventListener('keydown', function(event) {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); chapter.click(); }
    });
  });
  document.querySelectorAll('[data-start]').forEach(function(button) {
    button.addEventListener('click', function() {
      var which = button.getAttribute('data-start');
      start(which === 'chapter-two' ? COPY.chapterTwo : COPY.chapterOne);
    });
  });
  document.querySelectorAll('[data-quit]').forEach(function(button) {
    button.addEventListener('click', function() {
      showToast(COPY.quit);
      open('new');
    });
  });
  var back = document.querySelector('[data-loading-back]');
  if (back) back.addEventListener('click', closeLoading);

  toggles.forEach(function(row) {
    row.addEventListener('click', function() {
      var id = row.getAttribute('data-toggle');
      var on = row.getAttribute('aria-pressed') !== 'true';
      row.setAttribute('aria-pressed', String(on));
      if (id === 'bullet-time') app.classList.toggle('bullet-time', on);
      if (id === 'grain') app.classList.toggle('no-grain', !on);
    });
  });

  document.addEventListener('keydown', function(event) {
    if (!loading || loading.hidden) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        var count = items.length;
        var next = (active + (event.key === 'ArrowDown' ? 1 : -1) + count) % count;
        open(items[next].getAttribute('data-item'));
      }
      if (event.key === 'Escape') closeLoading();
    } else if (event.key === 'Escape') {
      closeLoading();
    }
  });
})();
`;

  return { palette: PALETTE, output: { body, css, script } };
}
