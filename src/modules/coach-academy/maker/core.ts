/**
 * Shared pieces of the local UIX Maker renderer.
 *
 * The block shapes, templates and gaming services come from the original
 * Aipetros-ui-generetor repository (vendored under ./generator/vendor). This
 * file only holds the plumbing every generated scene shares: escaping, hashing,
 * the inline icon set, the document shell and the base CSS tokens.
 */

export type SceneOutput = {
  body: string;
  css: string;
  script?: string;
};

export interface Palette {
  bg: string;
  surface: string;
  surface2: string;
  ink: string;
  muted: string;
  accent: string;
  accent2: string;
  line: string;
}

export interface DesignSystem {
  key: string;
  name: string;
  displayFont: string;
  bodyFont: string;
  monoFont: string;
  motion: { duration: number; stagger: number; ease: string; reveal: string };
  words: Record<string, string>;
  order: string[];
  colors: { primary: string; accent: string; background: string };
  typography: { heading: string; body: string };
}

export function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function hashOf(text: string): number {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

/** Two-language copy: Persian when the visitor wrote Persian, English otherwise. */
export function pick(isFa: boolean, en: string, fa: string): string {
  return isFa ? fa : en;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

const ICON_PATHS: Record<string, string> = {
  arrow: '<path d="M5 12h13m-5-5 5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
  back: '<path d="M19 12H6m5-5-5 5 5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
  up: '<path d="m6 15 6-6 6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
  down: '<path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
  left: '<path d="m15 6-6 6 6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
  right: '<path d="m9 6 6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
  check: '<path d="m5 13 4 4 10-10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  close: '<path d="m6 6 12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>',
  plus: '<path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  minus: '<path d="M5 12h14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  search: '<circle cx="11" cy="11" r="6" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="m16 16 4 4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  play: '<path d="M8 5.5v13l10.5-6.5L8 5.5Z" fill="currentColor"/>',
  pause: '<path d="M8 5v14M16 5v14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
  star: '<path d="m12 3.6 2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.8l5.9-.8L12 3.6Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>',
  heart: '<path d="M12 20s-7-4.4-7-9.4A4 4 0 0 1 12 8a4 4 0 0 1 7 2.6C19 15.6 12 20 12 20Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>',
  clock: '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M12 8v4.4l2.8 1.8" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
  shield: '<path d="M12 3.5 19 6v5.4c0 4.3-2.8 7.4-7 9.1-4.2-1.7-7-4.8-7-9.1V6l7-2.5Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>',
  ball: '<circle cx="12" cy="12" r="8.2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="m12 7.6 3.2 2.3-1.2 3.7h-4l-1.2-3.7L12 7.6Zm-1.9 9.1 1.9-1.4 1.9 1.4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>',
  map: '<path d="M4 6.5 9 4l6 2.5L20 4v13.5L15 20l-6-2.5L4 20V6.5Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M9 4v13.5M15 6.5V20" fill="none" stroke="currentColor" stroke-width="1.6"/>',
  pin: '<path d="M12 21s-6-5.4-6-10a6 6 0 1 1 12 0c0 4.6-6 10-6 10Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><circle cx="12" cy="11" r="2.2" fill="currentColor"/>',
  car: '<path d="M4 14.5 5.8 9.5h12.4L20 14.5v4h-2.4v-1.6H6.4V18.5H4v-4Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><circle cx="7.6" cy="16.4" r="1.7" fill="currentColor"/><circle cx="16.4" cy="16.4" r="1.7" fill="currentColor"/>',
  bolt: '<path d="M13 3.5 5.5 13h5l-1 7.5L18 10h-5l0-6.5Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>',
  trophy: '<path d="M8 4h8v4.5a4 4 0 0 1-8 0V4Zm1 8.5h6l1 4.5H8l1-4.5Zm-1 6.5h8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>',
  users: '<circle cx="9" cy="8.5" r="3" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M3.5 19c.5-3 2.5-4.5 5.5-4.5s5 1.5 5.5 4.5M16 6.2a3 3 0 0 1 0 5.7m1.5 2.6c2 .4 3 1.8 3.3 4.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
  gear: '<circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M12 3v2.4m0 13.2V21m-6.5-9H3m18 0h-2.5M5.6 5.6l1.7 1.7m9.4 9.4 1.7 1.7m0-12.8-1.7 1.7m-9.4 9.4-1.7 1.7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
  backpack: '<path d="M7 9a5 5 0 0 1 10 0v9.5a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V9Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M9.5 5.5V4h5v1.5M9 13h6v4H9v-4Z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>',
  bow: '<path d="M5 19c5-1 8-4 9-9m0 0 4-4m-4 4 4 1m-4-1-1-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M5 19 4 21m1-2 2 1" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  gem: '<path d="m7 4 10 0 3 5-8 11L4 9l3-5Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M4 9h16M9.5 4 8 9l4 11 4-11-1.5-5" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/>',
  doc: '<path d="M7 3.5h7l4 4v13H7v-17Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M14 3.5v4h4M9.5 12h6M9.5 15.5h6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>',
  rope: '<path d="M5 7c3-4 11-4 14 0s-1 6-4 5-6 3-5 6 8 2 9-2" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
  lantern: '<path d="M9 8h6l1.5 8H7.5L9 8Zm1.5-2h3V4h-3v2Zm1.5 2v8M12 3v1" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M10.5 12h3l1 3h-5l1-3Z" fill="currentColor"/>',
  axe: '<path d="M6 20 16 6M13 4l5 2-1 5-4-2 0-5Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>',
  gun: '<path d="M4 9h12l4 2-2 2-3-1H8l-2 4H4v-7Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>',
  flag: '<path d="M6 21V4m0 0 11 3-11 3" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>',
  crosshair: '<circle cx="12" cy="12" r="7.5" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M12 3v5m0 8v5M3 12h5m8 0h5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/>',
  flame: '<path d="M12 21c4 0 6.5-2.6 6.5-6 0-3.4-3-4.8-3.4-8.4C13 8 9.6 9.4 9.6 12.7 8 12 7 11 6.6 9.2 5.4 12 5 13.9 5.5 15c.9 3.6 3.3 6 6.5 6Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>',
  volume: '<path d="M4 10h3l4-3.5v11L7 14H4v-4Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M15 9.5c1.6 1.5 1.6 3.5 0 5m2.5-7.5c3 2.8 3 6.2 0 9" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>',
  eye: '<path d="M3.5 12S6.6 6.8 12 6.8 20.5 12 20.5 12 17.4 17.2 12 17.2 3.5 12 3.5 12Z" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="12" r="2.6" fill="none" stroke="currentColor" stroke-width="1.6"/>',
  copy: '<rect x="8" y="8" width="11" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4H5.5A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8" fill="none" stroke="currentColor" stroke-width="1.7"/>',
  target: '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="12" cy="12" r="2.4" fill="currentColor"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1.6" fill="none" stroke="currentColor" stroke-width="1.7"/><rect x="13" y="4" width="7" height="7" rx="1.6" fill="none" stroke="currentColor" stroke-width="1.7"/><rect x="4" y="13" width="7" height="7" rx="1.6" fill="none" stroke="currentColor" stroke-width="1.7"/><rect x="13" y="13" width="7" height="7" rx="1.6" fill="currentColor"/>',
  layers: '<path d="m12 4 8 4-8 4-8-4 8-4Zm-8 8 8 4 8-4m-16 4 8 4 8-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>',
  save: '<path d="M5 4h11l3 3v13H5V4Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M8 4v5h7V4M8 20v-6h8v6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>',
  trash: '<path d="M5 7h14m-9-3h4l1 3H9l1-3Zm-4 3 1 13h8l1-13M10 11v5m4-5v5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  home: '<path d="m4 11 8-7 8 7m-2 8v-7H6v7h12Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>',
  palette: '<path d="M12 3.5c4.8 0 8.5 3.2 8.5 7.4 0 2.7-2 4.6-4.3 4.6h-1.4c-1.2 0-2 .9-2 2 0 .6.3 1 .3 1.6 0 1-1 1.4-2.1 1.4-4.6 0-8.5-3.6-8.5-8.5 0-4.6 4-8.5 9.5-8.5Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><circle cx="8" cy="10" r="1.2" fill="currentColor"/><circle cx="12" cy="8" r="1.2" fill="currentColor"/><circle cx="16" cy="10" r="1.2" fill="currentColor"/><circle cx="8" cy="14.5" r="1.2" fill="currentColor"/>',
  wrench: '<path d="M14.5 6.5a4 4 0 0 0-4.7 5.2L4 17.5 6.5 20l5.8-5.8a4 4 0 0 0 5.2-4.7l-2.6 2.6-2.5-.4-.4-2.5 2.5-2.7Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>',
  spark: '<path d="M12 3.5 13.7 9l5.3 1.7-5.3 1.7L12 18l-1.7-5.6L5 10.7 10.3 9 12 3.5Zm6.5 10.5.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2Z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>',
};

export function icon(name: string, extra = ''): string {
  const glyph = ICON_PATHS[name] || ICON_PATHS.spark;
  return `<svg class="ic ${extra}" viewBox="0 0 24 24" aria-hidden="true">${glyph}</svg>`;
}

export const BASE_CSS = `
*,*::before,*::after{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
html,body{margin:0;padding:0;min-height:100%}
body{font-family:var(--body);color:var(--ink);background:var(--bg);line-height:1.5;-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility;overflow-x:auto;overflow-y:auto;min-height:100dvh}
::selection{background:var(--accent);color:#05070c}
h1,h2,h3,h4,h5,p{margin:0}
button{font:inherit;color:inherit;cursor:pointer}
a{color:inherit;text-decoration:none}
img,svg{max-width:100%}
button,input,select,textarea{font:inherit}
:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}
.ic{width:18px;height:18px;flex:none;display:block}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;border:1px solid var(--line);border-radius:12px;background:var(--surface-2);color:var(--ink);padding:10px 16px;font-weight:700;font-size:13px;letter-spacing:.01em;transition:transform .25s var(--ease),background .25s,border-color .25s,box-shadow .25s}
.btn:hover{transform:translateY(-1px);border-color:color-mix(in srgb,var(--accent) 55%,transparent)}
.btn:active{transform:translateY(0) scale(.985)}
.btn--primary{background:linear-gradient(135deg,var(--accent),var(--accent-2));color:#05070c;border-color:transparent;box-shadow:0 12px 34px color-mix(in srgb,var(--accent) 32%,transparent)}
.btn--primary:hover{box-shadow:0 16px 42px color-mix(in srgb,var(--accent) 46%,transparent)}
.btn--ghost{background:transparent}
.btn--sm{padding:7px 12px;font-size:11.5px;border-radius:10px}
.chip{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line);border-radius:999px;background:color-mix(in srgb,var(--surface-2) 88%,transparent);color:var(--muted);padding:6px 11px;font-size:10.5px;font-weight:700;letter-spacing:.1em;text-transform:uppercase}
.chip--on,.chip[aria-pressed="true"],.chip[aria-selected="true"]{border-color:color-mix(in srgb,var(--accent) 62%,transparent);background:color-mix(in srgb,var(--accent) 16%,transparent);color:var(--accent)}
.keycap{display:inline-flex;align-items:center;justify-content:center;min-width:22px;height:22px;padding:0 6px;border-radius:6px;border:1px solid var(--line);border-bottom-width:2px;background:var(--surface-2);color:var(--ink);font-family:var(--mono);font-size:10px;font-weight:600}
.kbd-row{display:inline-flex;align-items:center;gap:4px}
.meter{position:relative;height:7px;border-radius:999px;background:color-mix(in srgb,var(--ink) 12%,transparent);overflow:hidden}
.meter > span{display:block;height:100%;border-radius:inherit;background:linear-gradient(90deg,var(--accent-2),var(--accent));box-shadow:0 0 12px color-mix(in srgb,var(--accent) 45%,transparent);transition:width .5s var(--ease)}
.mark{display:inline-flex;align-items:center;justify-content:center;width:38px;height:38px;border-radius:12px;border:1px solid color-mix(in srgb,var(--accent) 38%,transparent);background:color-mix(in srgb,var(--accent) 14%,transparent);color:var(--accent)}
.mono{font-family:var(--mono)}
.scroll-x{overflow-x:auto;overflow-y:hidden;max-width:100%;-webkit-overflow-scrolling:touch}
*::-webkit-scrollbar{width:9px;height:9px}
*::-webkit-scrollbar-track{background:transparent}
*::-webkit-scrollbar-thumb{background:color-mix(in srgb,var(--ink) 18%,transparent);border-radius:999px;border:2px solid var(--bg)}
@keyframes fadeUp{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
@keyframes fadeIn{from{opacity:0}to{opacity:1}}
@keyframes popIn{from{opacity:0;transform:scale(.94)}to{opacity:1;transform:none}}
@keyframes spinSlow{to{transform:rotate(360deg)}}
@keyframes pulseGlow{0%,100%{opacity:.6}50%{opacity:1}}
.rise{animation:fadeUp .7s var(--ease) both}
@media (prefers-reduced-motion: reduce){
  *,*::before,*::after{animation-duration:.01ms !important;animation-iteration-count:1 !important;transition-duration:.01ms !important;scroll-behavior:auto !important}
}
`;

export function paletteVars(p: Palette): string {
  return `--bg:${p.bg};--surface:${p.surface};--surface-2:${p.surface2};--ink:${p.ink};--muted:${p.muted};--accent:${p.accent};--accent-2:${p.accent2};--line:${p.line};`;
}

export function documentHtml({
  lang,
  dir,
  title,
  creation,
  palette,
  design,
  css,
  body,
  script,
}: {
  lang: string;
  dir: 'rtl' | 'ltr';
  title: string;
  creation: string;
  palette: Palette;
  design: DesignSystem;
  css: string;
  body: string;
  script?: string;
}): string {
  const fonts = `--display:${design.displayFont};--body:${design.bodyFont};--mono:${design.monoFont};--ease:cubic-bezier(.16,1,.3,1);--dur:${design.motion.duration}s;--stagger:${design.motion.stagger}s;`;
  return `<!doctype html>
<html lang="${esc(lang)}" dir="${esc(dir)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="dark">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; script-src 'unsafe-inline'; font-src data:; media-src data:">
<title>${esc(title)}</title>
<style>
:root{${paletteVars(palette)}${fonts}}
${BASE_CSS}
${css}
</style>
</head>
<body data-creation="${esc(creation)}" data-template="${esc(design.key)}">
${body}
${script ? `<script>\n${script}\n</script>` : ''}
</body>
</html>`;
}
