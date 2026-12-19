/**
 * GTA-inspired pause menu.
 *
 * A paused game overlay: translucent map, mission log, player profile, weapon
 * wheel, vehicle card, stats, settings and quit panes. The pane list follows
 * the UIX Maker `Analysis`/`Controls` block vocabulary from the original repo;
 * the scene itself is the pause menu layer of a game interface.
 */
import type { CreationPlan } from '../classify';
import type { DesignSystem, Palette, SceneOutput } from '../core';
import { esc, hashOf, icon, pick } from '../core';

export interface SceneResult {
  palette: Palette;
  output: SceneOutput;
}

const PALETTE: Palette = {
  bg: '#07090c',
  surface: '#11161d',
  surface2: '#19212b',
  ink: '#f5f7f3',
  muted: '#98a3af',
  accent: '#a3e635',
  accent2: '#ffd166',
  line: 'rgba(255,255,255,.1)',
};

function skylineSvg(seed: number): string {
  const buildings: string[] = [];
  for (let i = 0; i < 22; i += 1) {
    const s = (seed + i * 73) % 991;
    const width = 22 + (s % 46);
    const height = 40 + ((s * 7) % 150);
    const x = i * 46 - 10 + ((s % 9) - 4);
    const y = 360 - height;
    buildings.push(
      `<rect x="${x}" y="${y}" width="${width}" height="${height + 40}" rx="2" fill="#0b1118"/>`,
    );
    for (let row = 0; row < 4; row += 1) {
      for (let col = 0; col < 3; col += 1) {
        if ((s + row * 7 + col * 11) % 4 === 0) continue;
        buildings.push(
          `<rect x="${x + 5 + col * (width / 3.6)}" y="${y + 10 + row * 22}" width="4" height="7" fill="rgba(163,230,53,${0.14 + ((s + row + col) % 4) * 0.08})"/>`,
        );
      }
    }
  }
  return `<svg class="skyline" viewBox="0 0 1000 400" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#071019"/><stop offset=".55" stop-color="#12303b"/><stop offset="1" stop-color="#1f5c54"/>
    </linearGradient>
    <radialGradient id="haze"><stop offset="0" stop-color="#8ff0c0" stop-opacity=".3"/><stop offset="1" stop-color="#8ff0c0" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="1000" height="400" fill="url(#sky)"/>
  <circle cx="780" cy="120" r="150" fill="url(#haze)"/>
  <g opacity=".95">${buildings.join('')}</g>
  <rect width="1000" height="400" fill="url(#vignette)" opacity=".01"/>
</svg>`;
}

function minimapSvg(isFa: boolean, seed: number): string {
  const roads: string[] = [];
  for (let i = 0; i < 8; i += 1) {
    roads.push(`<path d="M${20 + i * 66} 0V280" stroke="rgba(255,255,255,.08)" stroke-width="10"/>`);
    roads.push(`<path d="M0 ${24 + i * 38}H600" stroke="rgba(255,255,255,.08)" stroke-width="8"/>`);
  }
  const blocks: string[] = [];
  for (let i = 0; i < 14; i += 1) {
    const s = (seed + i * 53) % 997;
    const x = 34 + (s % 500);
    const y = 22 + ((s * 3) % 220);
    blocks.push(`<rect x="${x}" y="${y}" width="${30 + (s % 52)}" height="${24 + ((s * 7) % 42)}" rx="4" fill="rgba(163,230,53,${0.05 + (s % 5) * 0.015})" stroke="rgba(163,230,53,.14)"/>`);
  }
  const label = (x: number, y: number, text: string, tone = 'accent') => {
    const end = x > 420;
    return `<g><circle cx="${x}" cy="${y}" r="5" fill="${tone === 'accent' ? '#a3e635' : '#ffd166'}"/><circle cx="${x}" cy="${y}" r="10" fill="none" stroke="${tone === 'accent' ? '#a3e635' : '#ffd166'}" opacity=".35"/><text x="${end ? x - 12 : x + 12}" y="${y + 4}" text-anchor="${end ? 'end' : 'start'}" fill="#e8f5e0" font-family="IBM Plex Mono, monospace" font-size="10">${esc(text)}</text></g>`;
  };
  return `<svg class="minimap" viewBox="0 0 600 280" role="img" aria-label="${esc(pick(isFa, 'City map with mission markers', 'نقشهٔ شهر با نشانه‌های مأموریت'))}">
  <rect width="600" height="280" rx="16" fill="#0a1410"/>
  ${roads.join('')}${blocks.join('')}
  <path d="M40 230C160 190 240 214 330 150S510 120 566 44" fill="none" stroke="#a3e635" stroke-width="3" stroke-linecap="round" stroke-dasharray="8 7" opacity=".85"/>
  ${label(40, 230, pick(isFa, 'You', 'تو'))}
  ${label(566, 44, pick(isFa, 'Downtown meet', 'قرار مرکز شهر'), 'gold')}
  ${label(330, 150, pick(isFa, 'Garage', 'گاراژ'))}
  </svg>`;
}

function barsHtml(rows: Array<[string, number, string?]>): string {
  return rows
    .map(
      ([label, value, suffix]) =>
        `<div class="stat-row"><span>${esc(label)}</span><div class="meter"><span style="width:${value}%"></span></div><strong>${esc(suffix ?? `${value}%`)}</strong></div>`,
    )
    .join('');
}

export function renderPause(plan: CreationPlan, _design: DesignSystem): SceneResult {
  const { isFa, request, seed } = plan;

  const items = [
    { id: 'map', icon: 'map', label: pick(isFa, 'Map', 'نقشه') },
    { id: 'missions', icon: 'flag', label: pick(isFa, 'Missions', 'مأموریت‌ها') },
    { id: 'player', icon: 'users', label: pick(isFa, 'Player', 'بازیکن') },
    { id: 'weapons', icon: 'gun', label: pick(isFa, 'Weapons', 'سلاح‌ها') },
    { id: 'vehicles', icon: 'car', label: pick(isFa, 'Vehicles', 'خودروها') },
    { id: 'stats', icon: 'trophy', label: pick(isFa, 'Stats', 'آمار') },
    { id: 'settings', icon: 'gear', label: pick(isFa, 'Settings', 'تنظیمات') },
    { id: 'quit', icon: 'back', label: pick(isFa, 'Quit', 'خروج') },
  ];

  const menu = items
    .map(
      (item, index) =>
        `<button type="button" class="menu-item${index === 0 ? ' is-active' : ''}" role="tab" data-item="${item.id}" aria-selected="${index === 0}" aria-controls="pane-${item.id}">${icon(item.icon)}<span>${esc(item.label)}</span><span class="menu-index">${String(index + 1).padStart(2, '0')}</span></button>`,
    )
    .join('');

  const missionsHtml = [
    [pick(isFa, 'The Port Job', 'کار بندر'), pick(isFa, 'Steal the container manifest before the dawn shift.', 'مانیفست کانتینر را قبل از شیفت صبح بدزد.'), 62],
    [pick(isFa, 'Night Run', 'دوی شبانه'), pick(isFa, 'Lose the tail between the docks and the hills.', 'تعقیب‌کننده را بین اسکله‌ها و تپه‌ها گم کن.'), 35],
    [pick(isFa, 'Dead Drop', 'تحویل مخفی'), pick(isFa, 'Leave the package at the old motel, room 12.', 'بسته را در متل قدیمی، اتاق ۱۲ بگذار.'), 12],
  ]
    .map(
      ([title, detail, progress], i) =>
        `<article class="mission${i === 0 ? ' is-selected' : ''}" data-mission="${i}" tabindex="0">
        <div class="mission-top"><span class="mission-index">${String(i + 1).padStart(2, '0')}</span><h3>${esc(title)}</h3><span class="tag">${esc(pick(isFa, i === 0 ? 'ACTIVE' : 'AVAILABLE', i === 0 ? 'فعال' : 'در دسترس'))}</span></div>
        <p>${esc(detail)}</p>
        <div class="meter"><span style="width:${progress}%"></span></div>
      </article>`,
    )
    .join('');

  const weaponCards = [
    { icon: 'gun', name: pick(isFa, '9mm Pistol', 'کلت ۹ میلی‌متری'), meta: pick(isFa, 'Ammo 48 / 96 · Sidearm', 'فشنگ ۴۸ / ۹۶ · سلاح کمری'), value: '62%' },
    { icon: 'target', name: pick(isFa, 'Pump Shotgun', 'شات‌گان پمپی'), meta: pick(isFa, 'Ammo 8 / 32 · Close range', 'فشنگ ۸ / ۳۲ · برد نزدیک'), value: '78%' },
    { icon: 'crosshair', name: pick(isFa, 'Carbine Rifle', 'تفنگ کاربین'), meta: pick(isFa, 'Ammo 30 / 180 · Mid range', 'فشنگ ۳۰ / ۱۸۰ · برد متوسط'), value: '85%' },
  ]
    .map(
      (weapon) =>
        `<article class="item-card"><span class="mark">${icon(weapon.icon)}</span><div><h3>${esc(weapon.name)}</h3><p>${esc(weapon.meta)}</p></div><strong class="item-value">${esc(weapon.value)}</strong></article>`,
    )
    .join('');

  const toggleRows = [
    [pick(isFa, 'Music', 'موسیقی'), 'music', true],
    [pick(isFa, 'Vibration', 'لرزش', ), 'vibration', true],
    [pick(isFa, 'Subtitles', 'زیرنویس'), 'subtitles', false],
    [pick(isFa, 'HUD', 'نمایشگر'), 'hud', true],
  ]
    .map(
      ([label, id, on]) =>
        `<button type="button" class="toggle-row" data-toggle="${id}" aria-pressed="${on}"><span>${esc(label as string)}</span><span class="switch" aria-hidden="true"></span></button>`,
    )
    .join('');

  const body = `<div class="app" data-paused="true">
  <h1 class="sr-only">${esc(request)}</h1>
  ${skylineSvg(seed)}
  <div class="noise" aria-hidden="true"></div>
  <div class="pause-wrap">
    <header class="pause-top">
      <div class="pause-brand"><span class="brand-pill">PAUSED</span><strong>${esc(pick(isFa, 'Game menu', 'منوی بازی'))}</strong></div>
      <div class="pause-meta">
        <span>${esc(pick(isFa, 'Monday · 21:47', 'دوشنبه · ۲۱:۴۷'))}</span>
        <span class="meta-dot"></span>
        <span>${esc(pick(isFa, 'Downtown', 'مرکز شهر'))}</span>
      </div>
      <div class="pause-bank"><span class="cash">$24,860</span><span class="wanted" aria-label="${esc(pick(isFa, 'Wanted level 2 of 5', 'سطح تعقیب ۲ از ۵'))}">${[1, 2, 3, 4, 5].map((n) => `<i class="${n <= 2 ? 'on' : ''}"></i>`).join('')}</span></div>
    </header>

    <div class="pause-body">
      <nav class="menu" role="tablist" aria-label="${esc(pick(isFa, 'Pause menu', 'منوی توقف'))}">${menu}</nav>
      <main class="panes" data-testid="pause-panes">
        <section class="pane is-active" id="pane-map" data-pane="map" role="tabpanel">
          <div class="pane-head"><span class="eyebrow">${esc(pick(isFa, 'Navigation', 'مسیریابی'))}</span><h2>${esc(pick(isFa, 'The map', 'نقشه'))}</h2></div>
          <div class="map-grid">${minimapSvg(isFa, seed)}<div class="map-info"><div><span>${esc(pick(isFa, 'Nearest mission', 'نزدیک‌ترین مأموریت'))}</span><strong>${esc(pick(isFa, 'The Port Job · 1.2 km', 'کار بندر · ۱٫۲ کیلومتر'))}</strong></div><div><span>${esc(pick(isFa, 'Weather', 'آب‌وهوا'))}</span><strong>${esc(pick(isFa, 'Clear · 18°C', 'صاف · ۱۸ درجه'))}</strong></div><div><span>${esc(pick(isFa, 'Traffic', 'ترافیک'))}</span><strong>${esc(pick(isFa, 'Light', 'سبک'))}</strong></div></div></div>
        </section>

        <section class="pane" id="pane-missions" data-pane="missions" role="tabpanel" hidden>
          <div class="pane-head"><span class="eyebrow">${esc(pick(isFa, 'Progress', 'پیشرفت'))}</span><h2>${esc(pick(isFa, 'Missions', 'مأموریت‌ها'))}</h2></div>
          <div class="mission-list">${missionsHtml}</div>
        </section>

        <section class="pane" id="pane-player" data-pane="player" role="tabpanel" hidden>
          <div class="pane-head"><span class="eyebrow">${esc(pick(isFa, 'Profile', 'پروفایل'))}</span><h2>${esc(pick(isFa, 'Player', 'بازیکن'))}</h2></div>
          <div class="player-grid">
            <div class="avatar-card"><span class="avatar">${icon('users')}</span><h3>M. RIVERA</h3><p>${esc(pick(isFa, 'Rank 24 · Wheels specialist', 'رنک ۲۴ · متخصص خودرو'))}</p></div>
            <div class="stats-card">${barsHtml([
              [pick(isFa, 'Health', 'سلامتی'), 86],
              [pick(isFa, 'Stamina', 'استقامت'), 72],
              [pick(isFa, 'Driving', 'رانندگی'), 78],
              [pick(isFa, 'Shooting', 'شلیک'), 64],
              [pick(isFa, 'Stealth', 'مخفی‌کاری'), 58],
            ])}</div>
          </div>
        </section>

        <section class="pane" id="pane-weapons" data-pane="weapons" role="tabpanel" hidden>
          <div class="pane-head"><span class="eyebrow">${esc(pick(isFa, 'Loadout', 'لوت‌اوت'))}</span><h2>${esc(pick(isFa, 'Weapons', 'سلاح‌ها'))}</h2></div>
          <div class="item-list">${weaponCards}</div>
        </section>

        <section class="pane" id="pane-vehicles" data-pane="vehicles" role="tabpanel" hidden>
          <div class="pane-head"><span class="eyebrow">${esc(pick(isFa, 'Garage', 'گاراژ'))}</span><h2>${esc(pick(isFa, 'Vehicles', 'خودروها'))}</h2></div>
          <div class="item-card"><span class="mark">${icon('car')}</span><div><h3>${esc(pick(isFa, 'Comet Sport', 'دنباله‌دار اسپرت'))}</h3><p>${esc(pick(isFa, 'Sports · Top speed 318 km/h', 'اسپرت · حداکثر سرعت ۳۱۸ کیلومتر بر ساعت'))}</p></div><strong class="item-value">94%</strong></div>
          <div class="stats-card">${barsHtml([
            [pick(isFa, 'Engine', 'موتور'), 92],
            [pick(isFa, 'Handling', 'فرمان‌پذیری'), 84],
            [pick(isFa, 'Brakes', 'ترمز'), 76],
          ])}</div>
        </section>

        <section class="pane" id="pane-stats" data-pane="stats" role="tabpanel" hidden>
          <div class="pane-head"><span class="eyebrow">${esc(pick(isFa, 'Career', 'کارنامه'))}</span><h2>${esc(pick(isFa, 'Stats', 'آمار'))}</h2></div>
          <div class="stats-card">${barsHtml([
            [pick(isFa, 'Distance driven', 'مسافت رانندگی'), 68, '412 km'],
            [pick(isFa, 'Shots fired', 'شلیک‌ها'), 44, '1,284'],
            [pick(isFa, 'Missions completed', 'مأموریت‌های تمام‌شده'), 35, '7 / 20'],
            [pick(isFa, 'Wanted level', 'سطح تعقیب'), 40, '2 / 5'],
          ])}</div>
        </section>

        <section class="pane" id="pane-settings" data-pane="settings" role="tabpanel" hidden>
          <div class="pane-head"><span class="eyebrow">${esc(pick(isFa, 'Options', 'گزینه‌ها'))}</span><h2>${esc(pick(isFa, 'Settings', 'تنظیمات'))}</h2></div>
          <div class="toggle-list">${toggleRows}</div>
        </section>

        <section class="pane" id="pane-quit" data-pane="quit" role="tabpanel" hidden>
          <div class="pane-head"><span class="eyebrow">${esc(pick(isFa, 'Session', 'نشست'))}</span><h2>${esc(pick(isFa, 'Quit', 'خروج'))}</h2></div>
          <p class="pane-copy">${esc(pick(isFa, 'Your progress was saved at the last safe house.', 'پیشرفت تو در آخرین خانهٔ امن ذخیره شد.'))}</p>
          <div class="quit-actions"><button type="button" class="btn btn--primary" data-resume>${icon('play')}<span>${esc(pick(isFa, 'Resume game', 'ادامهٔ بازی'))}</span></button><button type="button" class="btn" data-quit>${icon('back')}<span>${esc(pick(isFa, 'Quit to desktop', 'خروج به دسکتاپ'))}</span></button></div>
        </section>
      </main>
    </div>

    <footer class="pause-foot"><span class="kbd-row"><kbd class="keycap">↑</kbd><kbd class="keycap">↓</kbd> ${esc(pick(isFa, 'Navigate', 'حرکت'))}</span><span class="kbd-row"><kbd class="keycap">Enter</kbd> ${esc(pick(isFa, 'Select', 'انتخاب'))}</span><span class="kbd-row"><kbd class="keycap">Esc</kbd> ${esc(pick(isFa, 'Resume', 'ادامه'))}</span></footer>
  </div>
  <div class="resume-flash" data-resume-flash hidden><span class="resume-dot"></span><span>${esc(pick(isFa, 'Game resumed', 'بازی ادامه یافت'))}</span><button type="button" class="btn btn--sm" data-reopen>${icon('menu')}<span>${esc(pick(isFa, 'Pause', 'توقف'))}</span></button></div>
</div>`;

  const css = `
.app{position:relative;min-height:100dvh;overflow:hidden;background:#05080b;display:flex;flex-direction:column}
.skyline{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;filter:blur(1.4px) saturate(.9);transform:scale(1.03);opacity:.85}
.noise{position:absolute;inset:0;background:radial-gradient(120% 90% at 50% 10%,transparent 30%,rgba(0,0,0,.62) 100%),repeating-linear-gradient(0deg,rgba(255,255,255,.025) 0 1px,transparent 1px 3px);pointer-events:none}
.pause-wrap{position:relative;z-index:2;display:flex;flex-direction:column;flex:1;min-height:100dvh;width:100%;max-width:1280px;margin:0 auto;padding:14px}
.pause-top{display:flex;align-items:center;flex-wrap:wrap;gap:12px;padding:12px 14px;border:1px solid var(--line);border-radius:18px;background:rgba(8,12,17,.72);backdrop-filter:blur(16px)}
.pause-brand{display:flex;align-items:center;gap:10px}
.brand-pill{padding:4px 9px;border-radius:7px;background:var(--accent);color:#071009;font-family:var(--mono);font-size:10px;font-weight:800;letter-spacing:.16em}
.pause-brand strong{font-size:13px;letter-spacing:.08em;text-transform:uppercase}
.pause-meta{display:flex;align-items:center;gap:8px;margin-inline:auto;color:var(--muted);font-size:11px;font-weight:600}
.meta-dot{width:4px;height:4px;border-radius:50%;background:var(--accent)}
.pause-bank{display:flex;align-items:center;gap:10px;margin-inline-start:auto}
.cash{font-family:var(--mono);font-size:12px;font-weight:700;color:var(--accent)}
.wanted{display:inline-flex;gap:3px}
.wanted i{width:7px;height:7px;border-radius:2px;background:rgba(255,255,255,.18);transform:rotate(45deg)}
.wanted i.on{background:var(--accent2);box-shadow:0 0 8px color-mix(in srgb,var(--accent2) 60%,transparent)}
.pause-body{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;padding-top:14px;flex:1;align-items:start}
.menu{display:flex;flex-direction:column;gap:4px;padding:8px;border:1px solid var(--line);border-radius:18px;background:rgba(8,12,17,.76);backdrop-filter:blur(16px)}
.menu-item{display:flex;align-items:center;gap:10px;width:100%;text-align:start;padding:11px 12px;border-radius:12px;border:1px solid transparent;background:transparent;color:var(--muted);font-size:13px;font-weight:700;letter-spacing:.02em;transition:transform .2s var(--ease),background .2s,color .2s,border-color .2s}
.menu-item:hover{color:var(--ink);background:rgba(255,255,255,.05);transform:translateX(2px)}
.menu-item.is-active{color:#071009;background:linear-gradient(135deg,var(--accent),color-mix(in srgb,var(--accent) 70%,#fff));border-color:transparent;box-shadow:0 8px 28px color-mix(in srgb,var(--accent) 26%,transparent)}
.menu-index{margin-inline-start:auto;font-family:var(--mono);font-size:10px;opacity:.65}
.panes{min-width:0}
.pane{border:1px solid var(--line);border-radius:20px;background:linear-gradient(160deg,rgba(15,21,28,.88),rgba(6,10,14,.92));backdrop-filter:blur(18px);padding:16px;animation:fadeUp .5s var(--ease) both}
.pane[hidden]{display:none}
.pane-head{margin-bottom:12px}
.eyebrow{display:block;font-size:9.5px;font-weight:700;letter-spacing:.22em;text-transform:uppercase;color:var(--accent);margin-bottom:3px}
h2{font-family:var(--display);font-size:24px;line-height:1.1;letter-spacing:.01em}
h3{font-size:13px;font-weight:700}
.map-grid{display:grid;gap:12px}
.minimap{width:100%;height:auto;border-radius:16px;border:1px solid var(--line);display:block}
.map-info{display:grid;gap:8px;grid-template-columns:repeat(auto-fit,minmax(150px,1fr))}
.map-info>div{padding:10px 12px;border-radius:14px;border:1px solid var(--line);background:rgba(255,255,255,.03)}
.map-info span{display:block;font-size:9.5px;letter-spacing:.16em;text-transform:uppercase;color:var(--muted);margin-bottom:4px}
.map-info strong{font-size:12px}
.mission-list{display:grid;gap:10px}
.mission{padding:12px;border-radius:14px;border:1px solid var(--line);background:rgba(255,255,255,.03);cursor:pointer;transition:border-color .2s,transform .2s}
.mission:hover,.mission.is-selected{border-color:color-mix(in srgb,var(--accent) 55%,transparent);transform:translateY(-1px)}
.mission-top{display:flex;align-items:center;gap:8px;margin-bottom:5px}
.mission-index{font-family:var(--mono);font-size:10px;color:var(--accent)}
.mission p{font-size:11.5px;color:var(--muted);margin-bottom:9px}
.tag{margin-inline-start:auto;padding:3px 7px;border-radius:6px;border:1px solid var(--line);font-family:var(--mono);font-size:9px;letter-spacing:.1em;color:var(--muted)}
.player-grid{display:grid;gap:12px}
.avatar-card,.stats-card,.item-card{padding:14px;border-radius:16px;border:1px solid var(--line);background:rgba(255,255,255,.03)}
.avatar-card{display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center}
.avatar{width:64px;height:64px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;border:1px solid color-mix(in srgb,var(--accent) 45%,transparent);background:color-mix(in srgb,var(--accent) 14%,transparent);color:var(--accent)}
.avatar .ic{width:30px;height:30px}
.avatar-card p,.pane-copy{color:var(--muted);font-size:11.5px;line-height:1.55}
.stats-card{display:grid;gap:10px}
.stat-row{display:grid;grid-template-columns:112px minmax(0,1fr) 58px;gap:8px;align-items:center;font-size:11px;color:var(--muted)}
.stat-row strong{text-align:end;font-family:var(--mono);font-size:10px;color:var(--ink)}
.item-list{display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));margin-bottom:12px}
.item-card{display:flex;align-items:center;gap:10px}
.item-card>div{min-width:0;flex:1}
.item-card p{color:var(--muted);font-size:11px;margin-top:2px}
.item-value{font-family:var(--mono);font-size:12px;color:var(--accent)}
.toggle-list{display:grid;gap:8px}
.toggle-row{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;padding:12px 14px;border-radius:14px;border:1px solid var(--line);background:rgba(255,255,255,.03);font-size:12px;font-weight:600;text-align:start}
.toggle-row:hover{border-color:color-mix(in srgb,var(--accent) 42%,transparent)}
.switch{position:relative;width:38px;height:22px;border-radius:999px;background:rgba(255,255,255,.12);transition:background .25s;flex:none}
.switch::after{content:"";position:absolute;top:3px;inset-inline-start:3px;width:16px;height:16px;border-radius:50%;background:#fff;transition:transform .25s var(--ease)}
.toggle-row[aria-pressed="true"] .switch{background:var(--accent)}
.toggle-row[aria-pressed="true"] .switch::after{transform:translateX(16px)}
[dir="rtl"] .toggle-row[aria-pressed="true"] .switch::after{transform:translateX(-16px)}
.quit-actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:14px}
.pause-foot{display:flex;flex-wrap:wrap;align-items:center;gap:16px;padding-top:12px;color:var(--muted);font-size:11px}
.resume-flash{position:fixed;inset-inline:0;bottom:20px;z-index:9;display:flex;align-items:center;justify-content:center;gap:10px;padding:10px 14px;margin-inline:auto;width:max-content;max-width:92vw;border-radius:999px;border:1px solid var(--line);background:rgba(8,12,17,.9);backdrop-filter:blur(14px);font-size:12px;font-weight:700}
.resume-flash[hidden]{display:none}
.resume-dot{width:8px;height:8px;border-radius:50%;background:var(--accent);animation:pulseGlow 1.6s ease-in-out infinite}
.app[data-paused="false"] .pause-body{opacity:0;pointer-events:none;transform:scale(.98);transition:opacity .35s,transform .35s}
@media (min-width:900px){
  .pause-body{grid-template-columns:250px minmax(0,1fr)}
  .player-grid{grid-template-columns:220px minmax(0,1fr)}
}
@media (max-width:640px){
  .pause-wrap{padding:10px}
  .pause-meta{order:3;width:100%;justify-content:center;margin:0}
  .menu{flex-direction:row;overflow-x:auto;padding:6px}
  .menu-item{flex:none;width:auto;padding:9px 11px;font-size:11.5px}
  .menu-index{display:none}
  h2{font-size:21px}
  .stat-row{grid-template-columns:96px minmax(0,1fr) 48px}
}
`;

  const script = `
(function(){
  var app = document.querySelector('.app');
  var menuItems = Array.prototype.slice.call(document.querySelectorAll('.menu-item'));
  var panes = Array.prototype.slice.call(document.querySelectorAll('.pane'));
  var toggles = Array.prototype.slice.call(document.querySelectorAll('.toggle-row'));
  var missions = Array.prototype.slice.call(document.querySelectorAll('.mission'));
  var active = 0;

  function open(id) {
    active = menuItems.findIndex(function(item) { return item.getAttribute('data-item') === id; });
    if (active < 0) active = 0;
    menuItems.forEach(function(item, i) {
      var on = i === active;
      item.classList.toggle('is-active', on);
      item.setAttribute('aria-selected', String(on));
    });
    panes.forEach(function(pane) {
      var on = pane.getAttribute('data-pane') === id;
      pane.classList.toggle('is-active', on);
      pane.hidden = !on;
    });
    var current = menuItems[active];
    if (current && current.scrollIntoView) current.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  function resume() {
    app.setAttribute('data-paused', 'false');
    var flash = document.querySelector('[data-resume-flash]');
    if (flash) flash.hidden = false;
  }
  function reopen() {
    app.setAttribute('data-paused', 'true');
    var flash = document.querySelector('[data-resume-flash]');
    if (flash) flash.hidden = true;
  }

  menuItems.forEach(function(item) {
    item.addEventListener('click', function() { open(item.getAttribute('data-item')); });
  });
  missions.forEach(function(mission) {
    mission.addEventListener('click', function() {
      missions.forEach(function(m) { m.classList.toggle('is-selected', m === mission); });
    });
    mission.addEventListener('keydown', function(event) {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); mission.click(); }
    });
  });
  toggles.forEach(function(row) {
    row.addEventListener('click', function() {
      var on = row.getAttribute('aria-pressed') !== 'true';
      row.setAttribute('aria-pressed', String(on));
    });
  });
  document.querySelectorAll('[data-resume]').forEach(function(button) {
    button.addEventListener('click', resume);
  });
  document.querySelectorAll('[data-quit]').forEach(function(button) {
    button.addEventListener('click', function() {
      app.setAttribute('data-paused', 'false');
      var flash = document.querySelector('[data-resume-flash]');
      if (flash) flash.hidden = false;
    });
  });
  var reopenBtn = document.querySelector('[data-reopen]');
  if (reopenBtn) reopenBtn.addEventListener('click', reopen);

  document.addEventListener('keydown', function(event) {
    if (event.key === 'Escape') {
      if (app.getAttribute('data-paused') === 'false') reopen();
      else resume();
      return;
    }
    if (app.getAttribute('data-paused') === 'false') return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      var count = menuItems.length;
      var next = (active + (event.key === 'ArrowDown' ? 1 : -1) + count) % count;
      open(menuItems[next].getAttribute('data-item'));
    }
  });
})();
`;

  return { palette: PALETTE, output: { body, css, script } };
}
