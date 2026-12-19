/**
 * Modern responsive gaming website.
 *
 * A complete site: sticky navigation, hero, filterable game library, esports
 * fixtures, community band and footer. It uses the original UIX Maker
 * `fps-shooter` design system (Chakra Petch type, scan reveal) and the
 * `Hero` / `Collection` / `StatBoard` block vocabulary from the repo.
 */
import type { CreationPlan } from '../classify';
import type { DesignSystem, Palette, SceneOutput } from '../core';
import { esc, hashOf, icon, pick } from '../core';

export interface SceneResult {
  palette: Palette;
  output: SceneOutput;
}

const PALETTE: Palette = {
  bg: '#06060c',
  surface: '#0c0c18',
  surface2: '#15152a',
  ink: '#f5f6ff',
  muted: '#9da3c0',
  accent: '#8b5cf6',
  accent2: '#22d3ee',
  line: 'rgba(255,255,255,.1)',
};

interface Game {
  id: string;
  en: string;
  fa: string;
  genre: string;
  genreFa: string;
  descEn: string;
  descFa: string;
  c1: string;
  c2: string;
  rating: string;
  players: string;
}

const GAMES: Game[] = [
  { id: 'neon-drift', en: 'Neon Drift', fa: 'دریفت نئون', genre: 'Racing', genreFa: 'مسابقه‌ای', descEn: 'Slide through a rain-lit city at 240 km/h. Master the handbrake, chase the ghost line and beat the midnight ladder.', descFa: 'با ۲۴۰ کیلومتر بر ساعت در شهری بارانی سُر بخور. ترمز دستی را مسلط شو، خط شبح را دنبال کن و نردبان نیمه‌شب را ببر.', c1: '#ff3b6b', c2: '#ffb020', rating: '4.8', players: '128k' },
  { id: 'iron-vanguard', en: 'Iron Vanguard', fa: 'پیشتاز آهنین', genre: 'Shooter', genreFa: 'شوتر', descEn: 'Five-player tactical rounds with destructible cover. One callout, one lineup and one clean retake wins the round.', descFa: 'راندهای تاکتیکی پنج‌نفره با سنگرهای تخریب‌پذیر. یک کال‌اوت، یک پرتاب و یک بازپس‌گیری تمیز راند را می‌برد.', c1: '#22d3ee', c2: '#6366f1', rating: '4.6', players: '342k' },
  { id: 'pitch-masters', en: 'Pitch Masters', fa: 'استادان زمین', genre: 'Sports', genreFa: 'ورزشی', descEn: 'Build a formation, set the pressing line and take control of every match day in a living football season.', descFa: 'آرایش را ببند، خط پرس را تنظیم کن و هر روز مسابقه را در یک فصل زندهٔ فوتبال در دست بگیر.', c1: '#22c55e', c2: '#a3e635', rating: '4.7', players: '510k' },
  { id: 'echoes-arden', en: 'Echoes of Arden', fa: 'پژواک‌های آردن', genre: 'RPG', genreFa: 'نقش‌آفرینی', descEn: 'A hand-drawn world of ruins and lanterns. Shape a build, gather a party and write your own route through the dark.', descFa: 'دنیایی دست‌نقاشی از خرابه‌ها و فانوس‌ها. بیلدت را بساز، گروهی جمع کن و مسیر خودت را در تاریکی بنویس.', c1: '#e6c15a', c2: '#c0392b', rating: '4.9', players: '96k' },
  { id: 'starfall-tactics', en: 'Starfall Tactics', fa: 'تاکتیک ستاره‌بار', genre: 'Strategy', genreFa: 'استراتژی', descEn: 'Command a fleet on a hex board. Every move, every ability and every turn has a cost — and a counter.', descFa: 'فرماندهی ناوگان روی تختهٔ شش‌ضلعی. هر حرکت، هر توانایی و هر نوبت هزینه دارد — و یک پادزهر.', c1: '#a855f7', c2: '#38bdf8', rating: '4.5', players: '74k' },
  { id: 'velocity-circuit', en: 'Velocity Circuit', fa: 'مدار سرعت', genre: 'Racing', genreFa: 'مسابقه‌ای', descEn: 'Pure circuit racing with a garage that matters: tune the car, read the telemetry and find the braking point.', descFa: 'مسابقهٔ خالص پیست با گاراژی که مهم است: خودرو را تیون کن، تله‌متری را بخوان و نقطهٔ ترمز را پیدا کن.', c1: '#f97316', c2: '#facc15', rating: '4.4', players: '88k' },
];

const FILTERS: Array<[string, string, string]> = [
  ['all', 'All games', 'همهٔ بازی‌ها'],
  ['Racing', 'Racing', 'مسابقه‌ای'],
  ['Shooter', 'Shooter', 'شوتر'],
  ['Sports', 'Sports', 'ورزشی'],
  ['RPG', 'RPG', 'نقش‌آفرینی'],
  ['Strategy', 'Strategy', 'استراتژی'],
];

function coverArt(game: Game, seed: number): string {
  const s = (seed + hashOf(game.id)) % 997;
  return `<svg class="cover" viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <defs>
    <linearGradient id="g-${game.id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${game.c1}"/><stop offset="1" stop-color="${game.c2}"/></linearGradient>
    <radialGradient id="r-${game.id}"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="400" height="260" fill="#0a0a14"/>
  <rect width="400" height="260" fill="url(#g-${game.id})" opacity=".82"/>
  <circle cx="${70 + (s % 240)}" cy="${40 + (s % 120)}" r="${90 + (s % 60)}" fill="url(#r-${game.id})"/>
  <g fill="none" stroke="rgba(255,255,255,.36)" stroke-width="2" stroke-linecap="round">
    <path d="M${40 + (s % 80)} ${220 - (s % 60)}l${60 + (s % 40)}-${40 + (s % 30)} ${70 + (s % 50)} ${26 - (s % 20)} ${56 + (s % 30)}-${46 + (s % 26)}"/>
    <circle cx="${300 - (s % 60)}" cy="${70 + (s % 40)}" r="${24 + (s % 20)}"/>
    <path d="M${190 - (s % 40)} ${60 + (s % 40)}h${46 + (s % 30)}M${214 - (s % 40)} ${36 + (s % 40)}v${46 + (s % 30)}"/>
  </g>
  <g fill="rgba(8,8,16,.5)" opacity=".65">
    <rect x="0" y="200" width="400" height="60"/>
    <rect x="${s % 60}" y="${168 + (s % 24)}" width="36" height="32" rx="4"/>
    <rect x="${120 + (s % 60)}" y="${150 + (s % 28)}" width="46" height="50" rx="4"/>
    <rect x="${270 + (s % 40)}" y="${176 + (s % 20)}" width="40" height="24" rx="4"/>
  </g>
  <rect x="12" y="12" width="376" height="236" rx="14" fill="none" stroke="rgba(255,255,255,.18)"/>
</svg>`;
}

export function renderGamingWebsite(plan: CreationPlan, _design: DesignSystem): SceneResult {
  const { isFa, request, seed } = plan;

  const filterChips = FILTERS.map(
    ([id, en, fa], i) =>
      `<button type="button" class="chip filter-chip${i === 0 ? ' is-active' : ''}" data-filter="${id}" aria-pressed="${i === 0}">${esc(isFa ? fa : en)}</button>`,
  ).join('');

  const cards = GAMES.map((game, index) => {
    const title = isFa ? game.fa : game.en;
    const genre = isFa ? game.genreFa : game.genre;
    const desc = isFa ? game.descFa : game.descEn;
    return `<article class="game-card" data-game="${game.id}" data-genre="${game.genre}" style="--c1:${game.c1};--c2:${game.c2}">
      <div class="cover-wrap">${coverArt(game, seed)}<span class="genre-pill">${esc(genre)}</span><span class="rating-pill">${icon('star')}${esc(game.rating)}</span></div>
      <div class="game-body">
        <h3>${esc(title)}</h3>
        <p>${esc(desc)}</p>
        <div class="game-foot"><span class="players">${icon('users')}${esc(game.players)} ${esc(pick(isFa, 'playing', 'نفر آنلاین'))}</span><button type="button" class="btn btn--primary btn--sm" data-play="${game.id}" aria-label="${esc(pick(isFa, `Play ${title}`, `بازی ${title}`))}">${icon('play')}<span>${esc(pick(isFa, 'Play', 'بازی'))}</span></button></div>
      </div>
    </article>`;
  }).join('');

  const fixtures = [
    [pick(isFa, 'FRI 21:00', 'جمعه ۲۱:۰۰'), pick(isFa, 'Neon Drift · Midnight Ladder', 'دریفت نئون · نردبان نیمه‌شب'), pick(isFa, 'Live', 'زنده')],
    [pick(isFa, 'SAT 18:30', 'شنبه ۱۸:۳۰'), pick(isFa, 'Iron Vanguard · Autumn Cup', 'پیشتاز آهنین · جام پاییز'), pick(isFa, 'Open', 'باز')],
    [pick(isFa, 'SUN 20:00', 'یکشنبه ۲۰:۰۰'), pick(isFa, 'Pitch Masters · League Final', 'استادان زمین · فینال لیگ'), pick(isFa, 'Open', 'باز')],
  ]
    .map(
      ([when, what, state]) =>
        `<li class="fixture"><span class="fixture-when">${esc(when)}</span><span class="fixture-what">${esc(what)}</span><span class="fixture-state">${esc(state)}</span></li>`,
    )
    .join('');

  const gameModal = `<div class="modal" data-modal hidden>
    <div class="modal-backdrop" data-modal-close></div>
    <div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <button type="button" class="modal-close" data-modal-close aria-label="${esc(pick(isFa, 'Close', 'بستن'))}">${icon('close')}</button>
      <div class="modal-art" data-modal-art></div>
      <span class="genre-pill modal-genre" data-modal-genre></span>
      <h2 id="modal-title" data-modal-title></h2>
      <p class="modal-desc" data-modal-desc></p>
      <div class="modal-facts"><span data-modal-rating></span><span data-modal-players></span><span>${esc(pick(isFa, 'Demo build', 'نسخهٔ نمایشی'))}</span></div>
      <div class="modal-actions"><button type="button" class="btn btn--primary" data-modal-start>${icon('play')}<span>${esc(pick(isFa, 'Start demo', 'شروع نمایشی'))}</span></button><button type="button" class="btn" data-modal-close>${esc(pick(isFa, 'Back to library', 'بازگشت به کتابخانه'))}</button></div>
    </div>
  </div>`;

  const body = `<div class="app">
  <h1 class="sr-only">${esc(request)}</h1>
  <header class="nav-bar">
    <a class="brand" href="#top" aria-label="${esc(pick(isFa, 'NEXUS PLAY home', 'خانهٔ NEXUS PLAY'))}"><span class="brand-mark">${icon('spark')}</span><span>NEXUS<em>PLAY</em></span></a>
    <nav class="nav-links" data-nav aria-label="${esc(pick(isFa, 'Main navigation', 'ناوبری اصلی'))}">
      <a href="#games">${esc(pick(isFa, 'Games', 'بازی‌ها'))}</a>
      <a href="#esports">${esc(pick(isFa, 'Esports', 'ورزش‌های الکترونیک'))}</a>
      <a href="#community">${esc(pick(isFa, 'Community', 'انجمن'))}</a>
    </nav>
    <button type="button" class="btn btn--primary btn--sm nav-cta" data-join>${icon('users')}<span>${esc(pick(isFa, 'Join free', 'عضویت رایگان'))}</span></button>
    <button type="button" class="nav-toggle" data-nav-toggle aria-expanded="false" aria-controls="nav-links" aria-label="${esc(pick(isFa, 'Open menu', 'باز کردن منو'))}">${icon('menu')}</button>
  </header>

  <main id="top">
    <section class="hero">
      <div class="hero-glow" aria-hidden="true"></div>
      <div class="hero-copy">
        <span class="kicker">${esc(pick(isFa, 'NEXT-GEN GAMING PLATFORM', 'پلتفرم بازی نسل بعد'))}</span>
        <h2>${esc(pick(isFa, 'Play beyond the next level.', 'فراتر از سطح بعدی بازی کن.'))}</h2>
        <p>${esc(pick(isFa, 'One library for competitive shooters, racing, football and story worlds. Jump into a demo instantly — no download, no account needed.', 'یک کتابخانه برای شوترهای رقابتی، مسابقه، فوتبال و دنیاهای داستانی. بی‌درنگ وارد یک نمایش شو — بدون دانلود و بدون حساب کاربری.'))}</p>
        <div class="hero-actions"><a class="btn btn--primary" href="#games">${icon('play')}<span>${esc(pick(isFa, 'Browse games', 'مرور بازی‌ها'))}</span></a><a class="btn" href="#esports">${icon('trophy')}<span>${esc(pick(isFa, 'Watch esports', 'تماشای ای‌اسپورت'))}</span></a></div>
        <div class="hero-stats">
          <div><strong>2.4M</strong><span>${esc(pick(isFa, 'Players', 'بازیکن'))}</span></div>
          <div><strong>180+</strong><span>${esc(pick(isFa, 'Games', 'بازی'))}</span></div>
          <div><strong>24/7</strong><span>${esc(pick(isFa, 'Live servers', 'سرور زنده'))}</span></div>
        </div>
      </div>
      <div class="hero-art" aria-hidden="true">
        <svg class="hero-svg" viewBox="0 0 520 520">
          <defs>
            <radialGradient id="orb"><stop offset="0" stop-color="#ffffff" stop-opacity=".9"/><stop offset=".4" stop-color="#8b5cf6" stop-opacity=".7"/><stop offset="1" stop-color="#22d3ee" stop-opacity="0"/></radialGradient>
            <linearGradient id="ring" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#22d3ee"/><stop offset="1" stop-color="#8b5cf6"/></linearGradient>
          </defs>
          <circle cx="260" cy="260" r="230" fill="none" stroke="url(#ring)" stroke-width="2" opacity=".5"/>
          <ellipse cx="260" cy="260" rx="240" ry="96" fill="none" stroke="url(#ring)" stroke-width="2" opacity=".55" transform="rotate(-24 260 260)"/>
          <ellipse cx="260" cy="260" rx="240" ry="96" fill="none" stroke="url(#ring)" stroke-width="1.4" opacity=".35" transform="rotate(38 260 260)"/>
          <circle cx="260" cy="260" r="130" fill="url(#orb)"/>
          <g fill="none" stroke="rgba(255,255,255,.65)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
            <path d="M186 300h148c18 0 26-10 30-24l12-44c4-14 0-22-12-22-10 0-16 8-20 22l-6 20H182l-6-20c-4-14-10-22-20-22-12 0-16 8-12 22l12 44c4 14 12 24 30 24Z" fill="rgba(6,6,12,.55)"/>
            <circle cx="192" cy="252" r="7" fill="#22d3ee" stroke="none"/>
            <circle cx="212" cy="266" r="7" fill="#8b5cf6" stroke="none"/>
            <path d="M306 248h16M314 240v16"/>
          </g>
          <g fill="#22d3ee"><circle cx="88" cy="140" r="6"/><circle cx="430" cy="180" r="8"/><circle cx="410" cy="400" r="5"/><circle cx="120" cy="410" r="4"/></g>
        </svg>
      </div>
    </section>

    <section class="section" id="games">
      <div class="section-head"><div><span class="kicker">${esc(pick(isFa, 'LIBRARY', 'کتابخانه'))}</span><h2>${esc(pick(isFa, 'Featured games', 'بازی‌های ویژه'))}</h2></div><div class="filters" role="group" aria-label="${esc(pick(isFa, 'Filter by genre', 'فیلتر بر اساس ژانر'))}">${filterChips}</div></div>
      <div class="game-grid" data-testid="game-grid">${cards}</div>
    </section>

    <section class="section" id="esports">
      <div class="section-head"><div><span class="kicker">${esc(pick(isFa, 'ESPORTS', 'ای‌اسپورت'))}</span><h2>${esc(pick(isFa, 'This week’s fixtures', 'دیدارهای این هفته'))}</h2></div><a class="btn btn--sm" href="#games">${icon('trophy')}<span>${esc(pick(isFa, 'All tournaments', 'همهٔ تورنمنت‌ها'))}</span></a></div>
      <ul class="fixtures">${fixtures}</ul>
    </section>

    <section class="community" id="community">
      <div>
        <span class="kicker">${esc(pick(isFa, 'COMMUNITY', 'انجمن'))}</span>
        <h2>${esc(pick(isFa, 'Squad up tonight.', 'امشب با تیم همراه شو.'))}</h2>
        <p>${esc(pick(isFa, 'Join over two million players. Free to start, no download required for the demo builds, and every game page is one click away.', 'به بیش از دو میلیون بازیکن بپیوند. شروع رایگان است، نسخه‌های نمایشی به دانلود نیاز ندارند و هر صفحهٔ بازی یک کلیک فاصله دارد.'))}</p>
      </div>
      <button type="button" class="btn btn--primary" data-join>${icon('users')}<span>${esc(pick(isFa, 'Create a free account', 'ساخت حساب رایگان'))}</span></button>
    </section>
  </main>

  <footer class="footer">
    <div class="brand"><span class="brand-mark">${icon('spark')}</span><span>NEXUS<em>PLAY</em></span></div>
    <p>${esc(pick(isFa, 'A gaming experience composed locally by the Petros UIX engine. Demo mode — no real accounts or downloads.', 'یک تجربهٔ گیمینگ ساخته‌شدهٔ محلی توسط موتور Petros UIX. حالت نمایشی — بدون حساب و دانلود واقعی.'))}</p>
    <span class="footer-note">AIGAMERIA · 2026</span>
  </footer>

  ${gameModal}
  <div class="toast" data-toast hidden></div>
</div>`;

  const css = `
.app{display:flex;flex-direction:column;min-height:100dvh;background:var(--bg)}
.nav-bar{position:sticky;top:0;z-index:40;display:flex;align-items:center;gap:14px;padding:12px 18px;border-bottom:1px solid var(--line);background:rgba(6,6,12,.78);backdrop-filter:blur(16px)}
.brand{display:inline-flex;align-items:center;gap:9px;font-family:var(--display);font-weight:700;font-size:17px;letter-spacing:.12em}
.brand em{font-style:normal;color:var(--accent2);margin-inline-start:2px}
.brand-mark{display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:10px;border:1px solid color-mix(in srgb,var(--accent) 45%,transparent);background:color-mix(in srgb,var(--accent) 16%,transparent);color:var(--accent)}
.nav-links{display:flex;align-items:center;gap:20px;margin-inline:auto}
.nav-links a{font-size:12px;font-weight:700;color:var(--muted);letter-spacing:.04em;transition:color .2s}
.nav-links a:hover{color:var(--ink)}
.nav-cta{flex:none}
.nav-toggle{display:none;align-items:center;justify-content:center;width:38px;height:38px;border-radius:11px;border:1px solid var(--line);background:rgba(255,255,255,.04);color:var(--ink)}
main{flex:1}
.hero{position:relative;display:grid;grid-template-columns:minmax(0,1fr);gap:18px;padding:38px 18px 30px;max-width:1200px;margin:0 auto;align-items:center;overflow:hidden}
.hero-glow{position:absolute;inset:-30% -10% auto;height:80%;background:radial-gradient(closest-side,color-mix(in srgb,var(--accent) 28%,transparent),transparent);filter:blur(10px);pointer-events:none}
.hero-copy{position:relative;z-index:2}
.kicker{display:block;font-size:10px;font-weight:700;letter-spacing:.28em;text-transform:uppercase;color:var(--accent2);margin-bottom:10px}
.hero h2{font-family:var(--display);font-size:clamp(36px,6.4vw,66px);line-height:.98;letter-spacing:-.01em;max-width:14ch}
.hero p{max-width:56ch;color:var(--muted);font-size:14px;line-height:1.7;margin:16px 0 20px}
.hero-actions{display:flex;flex-wrap:wrap;gap:10px}
.hero-stats{display:flex;flex-wrap:wrap;gap:22px;margin-top:26px}
.hero-stats div{display:flex;flex-direction:column;gap:2px}
.hero-stats strong{font-family:var(--display);font-size:24px;color:var(--ink)}
.hero-stats span{font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:var(--muted)}
.hero-art{position:relative;z-index:1;display:flex;justify-content:center}
.hero-art svg{width:min(100%,440px);height:auto;animation:spinSlow 36s linear infinite}
.section{padding:28px 18px;max-width:1200px;margin:0 auto;width:100%}
.section-head{display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:12px;margin-bottom:16px}
.section-head h2{font-family:var(--display);font-size:clamp(24px,3.4vw,36px);line-height:1.05}
.filters{display:flex;flex-wrap:wrap;gap:6px}
.filter-chip{cursor:pointer}
.game-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:14px}
.game-card{border:1px solid var(--line);border-radius:20px;overflow:hidden;background:linear-gradient(160deg,var(--surface),rgba(6,6,12,.95));display:flex;flex-direction:column;transition:transform .3s var(--ease),border-color .3s,box-shadow .3s}
.game-card:hover{transform:translateY(-4px);border-color:color-mix(in srgb,var(--c1,var(--accent)) 48%,transparent);box-shadow:0 22px 50px rgba(0,0,0,.45)}
.game-card[hidden]{display:none}
.cover-wrap{position:relative;overflow:hidden;background:#0a0a14}
.cover{display:block;width:100%;height:auto;aspect-ratio:400/260;transition:transform .6s var(--ease)}
.game-card:hover .cover{transform:scale(1.05)}
.genre-pill,.rating-pill{position:absolute;top:10px;padding:4px 8px;border-radius:8px;background:rgba(6,6,12,.76);border:1px solid rgba(255,255,255,.14);font-family:var(--mono);font-size:9px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--ink);backdrop-filter:blur(8px)}
.genre-pill{inset-inline-start:10px}
.rating-pill{inset-inline-end:10px;display:inline-flex;align-items:center;gap:4px;color:var(--accent2)}
.rating-pill .ic{width:11px;height:11px}
.game-body{padding:14px;display:flex;flex-direction:column;gap:8px;flex:1}
.game-body h3{font-family:var(--display);font-size:19px;letter-spacing:.01em}
.game-body p{color:var(--muted);font-size:11.5px;line-height:1.6;flex:1}
.game-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;padding-top:4px}
.players{display:inline-flex;align-items:center;gap:5px;color:var(--muted);font-family:var(--mono);font-size:9.5px}
.players .ic{width:14px;height:14px}
.fixtures{list-style:none;margin:0;padding:0;display:grid;gap:8px}
.fixture{display:grid;grid-template-columns:110px minmax(0,1fr) 70px;align-items:center;gap:12px;padding:12px 14px;border-radius:14px;border:1px solid var(--line);background:linear-gradient(160deg,var(--surface),rgba(6,6,12,.9));font-size:12px}
.fixture-when{font-family:var(--mono);font-size:10px;color:var(--accent2);letter-spacing:.08em}
.fixture-what{font-weight:700;color:var(--ink)}
.fixture-state{justify-self:end;padding:4px 8px;border-radius:7px;border:1px solid color-mix(in srgb,var(--accent) 40%,transparent);background:color-mix(in srgb,var(--accent) 12%,transparent);color:var(--accent);font-family:var(--mono);font-size:9px;letter-spacing:.1em;text-transform:uppercase}
.community{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:18px;padding:28px;margin:14px 18px 34px;max-width:1164px;border-radius:24px;border:1px solid color-mix(in srgb,var(--accent) 32%,transparent);background:linear-gradient(140deg,color-mix(in srgb,var(--accent) 18%,var(--surface)),rgba(6,6,12,.92));margin-inline:auto;width:calc(100% - 36px)}
.community h2{font-family:var(--display);font-size:clamp(26px,4vw,42px);line-height:1.02}
.community p{color:var(--muted);font-size:12.5px;line-height:1.65;max-width:56ch;margin-top:8px}
.footer{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;padding:18px;border-top:1px solid var(--line);color:var(--muted);font-size:11px}
.footer p{max-width:60ch;line-height:1.6}
.footer-note{font-family:var(--mono);font-size:9.5px;letter-spacing:.14em}
.modal{position:fixed;inset:0;z-index:60;display:grid;place-items:center;padding:16px}
.modal[hidden]{display:none}
.modal-backdrop{position:absolute;inset:0;background:rgba(3,3,8,.78);backdrop-filter:blur(10px)}
.modal-card{position:relative;z-index:2;width:min(560px,100%);max-height:88dvh;overflow:auto;padding:16px;border-radius:22px;border:1px solid color-mix(in srgb,var(--accent) 36%,transparent);background:linear-gradient(160deg,var(--surface2),rgba(6,6,12,.98));box-shadow:0 40px 90px rgba(0,0,0,.6);animation:popIn .4s var(--ease) both}
.modal-close{position:absolute;top:12px;inset-inline-end:12px;z-index:3;display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:50%;border:1px solid var(--line);background:rgba(6,6,12,.7);color:var(--ink)}
.modal-art{border-radius:14px;overflow:hidden;margin-bottom:12px}
.modal-art .cover{aspect-ratio:400/200}
.modal-genre{position:static;display:inline-block;margin-bottom:6px}
.modal-card h2{font-family:var(--display);font-size:28px;line-height:1.05;padding-inline-end:34px}
.modal-desc{color:var(--muted);font-size:12.5px;line-height:1.65;margin:8px 0 12px}
.modal-facts{display:flex;flex-wrap:wrap;gap:7px;margin-bottom:14px}
.modal-facts span{padding:5px 9px;border-radius:7px;border:1px solid var(--line);background:rgba(255,255,255,.03);font-family:var(--mono);font-size:9.5px;letter-spacing:.06em;color:var(--muted)}
.modal-actions{display:flex;flex-wrap:wrap;gap:8px}
.toast{position:fixed;inset-inline:0;bottom:20px;margin-inline:auto;width:max-content;max-width:90vw;padding:9px 16px;border-radius:999px;border:1px solid color-mix(in srgb,var(--accent) 45%,transparent);background:rgba(10,10,18,.95);color:var(--ink);font-size:12px;font-weight:700;z-index:70;animation:popIn .35s var(--ease)}
.toast[hidden]{display:none}
@media (min-width:900px){
  .hero{grid-template-columns:minmax(0,1.1fr) minmax(0,.9fr);padding:56px 24px 40px}
  .hero-copy{padding-inline-start:6px}
}
@media (max-width:760px){
  .nav-bar{padding:10px 12px;gap:10px}
  .nav-toggle{display:inline-flex}
  .nav-links{position:absolute;top:100%;inset-inline:10px;display:none;flex-direction:column;align-items:stretch;gap:2px;padding:8px;border-radius:16px;border:1px solid var(--line);background:rgba(8,8,16,.96);box-shadow:0 24px 50px rgba(0,0,0,.5);margin:0}
  .nav-links.is-open{display:flex}
  .nav-links a{padding:10px 12px;border-radius:10px}
  .nav-links a:hover{background:rgba(255,255,255,.05)}
  .nav-cta{margin-inline-start:auto}
  .hero{padding:26px 14px 22px}
  .hero p{font-size:13px}
  .hero-art{order:-1}
  .hero-art svg{width:min(72%,260px)}
  .section{padding:22px 14px}
  .game-grid{grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:12px}
  .fixture{grid-template-columns:minmax(0,1fr) auto;gap:6px 10px}
  .fixture-what{grid-column:1 / -1;order:3;font-size:11.5px}
  .community{margin:8px 12px 26px;padding:18px;width:calc(100% - 24px)}
  .footer{padding:14px}
}
@media (min-width:641px){
  .game-grid{grid-template-columns:repeat(auto-fill,minmax(270px,1fr))}
}
`;

  const script = `
(function(){
  var DATA = ${JSON.stringify(
    GAMES.map((game) => ({
      id: game.id,
      title: isFa ? game.fa : game.en,
      genre: isFa ? game.genreFa : game.genre,
      desc: isFa ? game.descFa : game.descEn,
      rating: game.rating,
      players: game.players,
      art: coverArt(game, seed),
      c1: game.c1,
      c2: game.c2,
    })),
  )};
  var COPY = ${JSON.stringify({
    playing: pick(isFa, 'Demo started — enjoy the preview build', 'نمایش شروع شد — از نسخهٔ پیش‌نمایش لذت ببر'),
    joined: pick(isFa, 'Free account demo — welcome to NEXUS PLAY', 'حساب نمایشی رایگان — به NEXUS PLAY خوش آمدی'),
    menuOpen: pick(isFa, 'Open menu', 'باز کردن منو'),
    menuClose: pick(isFa, 'Close menu', 'بستن منو'),
  })};
  var filters = Array.prototype.slice.call(document.querySelectorAll('.filter-chip'));
  var cards = Array.prototype.slice.call(document.querySelectorAll('.game-card'));
  var modal = document.querySelector('[data-modal]');
  var toast = document.querySelector('[data-toast]');
  var nav = document.querySelector('[data-nav]');
  var navToggle = document.querySelector('[data-nav-toggle]');
  var toastTimer = null;
  var activeFilter = 'all';
  var lastFocus = null;

  function showToast(text) {
    if (!toast) return;
    toast.textContent = text;
    toast.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function() { toast.hidden = true; }, 1900);
  }

  function filter(id) {
    activeFilter = id;
    filters.forEach(function(chip) {
      var on = chip.getAttribute('data-filter') === id;
      chip.classList.toggle('is-active', on);
      chip.setAttribute('aria-pressed', String(on));
    });
    cards.forEach(function(card) {
      var show = id === 'all' || card.getAttribute('data-genre') === id;
      card.hidden = !show;
    });
  }

  function gameById(id) {
    for (var i = 0; i < DATA.length; i++) if (DATA[i].id === id) return DATA[i];
    return DATA[0];
  }

  function openModal(id) {
    var game = gameById(id);
    if (!modal) return;
    lastFocus = document.activeElement;
    var art = modal.querySelector('[data-modal-art]');
    var title = modal.querySelector('[data-modal-title]');
    var genre = modal.querySelector('[data-modal-genre]');
    var desc = modal.querySelector('[data-modal-desc]');
    var rating = modal.querySelector('[data-modal-rating]');
    var players = modal.querySelector('[data-modal-players]');
    if (art) art.innerHTML = game.art;
    if (title) title.textContent = game.title;
    if (genre) genre.textContent = game.genre;
    if (desc) desc.textContent = game.desc;
    if (rating) rating.textContent = '★ ' + game.rating + ' / 5';
    if (players) players.textContent = game.players + ' ' + ${JSON.stringify(pick(isFa, 'players', 'بازیکن'))};
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
    var closeBtn = modal.querySelector('.modal-close');
    if (closeBtn) closeBtn.focus();
  }
  function closeModal() {
    if (!modal) return;
    modal.hidden = true;
    document.body.style.overflow = '';
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  filters.forEach(function(chip) {
    chip.addEventListener('click', function() { filter(chip.getAttribute('data-filter')); });
  });
  cards.forEach(function(card) {
    var button = card.querySelector('[data-play]');
    if (button) button.addEventListener('click', function(event) {
      event.stopPropagation();
      openModal(card.getAttribute('data-game'));
    });
  });
  document.querySelectorAll('[data-modal-close]').forEach(function(button) {
    button.addEventListener('click', closeModal);
  });
  var startBtn = document.querySelector('[data-modal-start]');
  if (startBtn) startBtn.addEventListener('click', function() {
    closeModal();
    showToast(COPY.playing);
  });
  document.querySelectorAll('[data-join]').forEach(function(button) {
    button.addEventListener('click', function() { showToast(COPY.joined); });
  });
  if (navToggle && nav) {
    navToggle.addEventListener('click', function() {
      var open = !nav.classList.contains('is-open');
      nav.classList.toggle('is-open', open);
      navToggle.setAttribute('aria-expanded', String(open));
      navToggle.setAttribute('aria-label', open ? COPY.menuClose : COPY.menuOpen);
    });
    nav.querySelectorAll('a').forEach(function(link) {
      link.addEventListener('click', function() {
        nav.classList.remove('is-open');
        navToggle.setAttribute('aria-expanded', 'false');
      });
    });
  }
  document.addEventListener('keydown', function(event) {
    if (event.key === 'Escape' && modal && !modal.hidden) closeModal();
  });
})();
`;

  return { palette: PALETTE, output: { body, css, script } };
}
