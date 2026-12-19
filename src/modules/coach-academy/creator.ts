/**
 * The creation engine behind the cinematic coach page.
 *
 * It runs the vendored Petros UIX engine (Aipetros-ui-generetor) on the
 * visitor's request for the game/genre/intent/layout, then composes a real,
 * self-contained HTML creation — a website, an image, a game interface, an
 * HTML/CSS experience or a visual concept — with no scripts, no external
 * resources and no network, so it previews safely in a sandboxed iframe.
 *
 * Everything is composed locally by this engine (demo mode): nothing here
 * pretends that a remote AI model generated it.
 */
import { UIXEngine } from './generator/engine/UIXEngine.js';
import { LayoutComposer } from './generator/engine/LayoutComposer.js';
import { refineIntent, templateKeyFor, type TemplateKey } from './genre';
import type { Translator } from './strings';
import { isRtlLanguage, normalizeLanguage } from './language';

export type CreationKind = 'website' | 'image' | 'interface' | 'experience' | 'concept';
export type CreationStageId = 'understanding' | 'scene' | 'materialize' | 'ready';
export type CreationStatus = 'pending' | 'running' | 'done';

export interface CreationResult {
  id: string;
  kind: CreationKind;
  title: string;
  language: string;
  dir: 'rtl' | 'ltr';
  html: string;
  accent: string;
  demo: true;
}

export interface CreateRequest {
  request: string;
  language: string;
  t: Translator;
  onStage?: (id: CreationStageId, status: CreationStatus) => void;
}

interface Palette {
  accent: string;
  primary: string;
  background: string;
  heading: string;
  body: string;
}

interface EngineState {
  genre?: string | null;
  intent?: { type?: string; topic?: string } | null;
  layout?: { name?: string } | null;
}

const KIND_HINTS: Array<[CreationKind, RegExp]> = [
  ['website', /\b(website|web site|landing|web page|site)\b|وب\s?سایت|سایت|صفحه/i],
  ['image', /\b(image|picture|illustration|poster|artwork|art)\b|تصویر|عکس|پوستر/i],
  ['interface', /\b(interface|hud|game ui|ui|menu|dashboard)\b|رابط|رابط کاربری|منو/i],
  ['experience', /\b(html|css|experience|interactive|animation|scene)\b|تجربه|انیمیشن|تعاملی/i],
  ['concept', /\b(concept|visual|mood|idea)\b|کانسپت|مفهوم/i],
];

const KIND_LABEL_KEYS: Record<CreationKind, string> = {
  website: 'make.kind.website',
  image: 'make.kind.image',
  interface: 'make.kind.interface',
  experience: 'make.kind.experience',
  concept: 'make.kind.concept',
};

export function classifyCreation(request: string): CreationKind {
  for (const [kind, pattern] of KIND_HINTS) {
    if (pattern.test(request)) return kind;
  }
  return 'concept';
}

function esc(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function hashOf(text: string): number {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

function hexColor(value: unknown, fallback: string): string {
  const raw = String(value ?? '').trim();
  return /^#[0-9a-f]{3,8}$/i.test(raw) ? raw : fallback;
}

function fontStack(kind: string): string {
  const value = String(kind ?? '').toLowerCase();
  if (value.includes('mono')) {
    return 'ui-monospace, "JetBrains Mono", "SFMono-Regular", Menlo, monospace';
  }
  if (value.includes('serif')) {
    return '"Cormorant Garamond", "Vazirmatn", Georgia, "Times New Roman", serif';
  }
  return '"Plus Jakarta Sans", "Vazirmatn", system-ui, -apple-system, "Segoe UI", sans-serif';
}

async function readPalette(request: string): Promise<Palette> {
  const engine = new UIXEngine();
  let state: EngineState | null = null;
  try {
    state = (await engine.generate(request)) as unknown as EngineState;
  } catch {
    state = null;
  }

  let intentType = 'tutorial';
  try {
    intentType = refineIntent(String(state?.intent?.type || 'tutorial'), request);
  } catch {
    intentType = 'tutorial';
  }

  let templateKey: TemplateKey = 'tactical-strategy';
  try {
    templateKey = templateKeyFor(String(state?.genre || ''), request, intentType);
  } catch {
    templateKey = 'tactical-strategy';
  }

  let layout: {
    colors?: { accent?: string; primary?: string; background?: string };
    typography?: { heading?: string; body?: string };
  } = {};
  try {
    layout = new LayoutComposer().compose(
      templateKey,
      { type: intentType },
      {},
    ) as typeof layout;
  } catch {
    layout = {};
  }

  return {
    accent: hexColor(layout?.colors?.accent, '#38bdf8'),
    primary: hexColor(layout?.colors?.primary, '#0d1117'),
    background: hexColor(layout?.colors?.background, '#010409'),
    heading: String(layout?.typography?.heading || 'sans-serif'),
    body: String(layout?.typography?.body || 'sans-serif'),
  };
}

function documentShell({
  lang,
  dir,
  title,
  bodyFont,
  headingFont,
  accent,
  background,
  css,
  body,
}: {
  lang: string;
  dir: string;
  title: string;
  bodyFont: string;
  headingFont: string;
  accent: string;
  background: string;
  css: string;
  body: string;
}): string {
  return `<!doctype html>
<html lang="${esc(lang)}" dir="${esc(dir)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:;">
<title>${esc(title)}</title>
<style>
:root{--accent:${accent};--bg:${background};--font-head:${headingFont};--font-body:${bodyFont};}
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;min-height:100%}
body{background:var(--bg);color:#f2f6ff;font-family:var(--font-body);-webkit-font-smoothing:antialiased;overflow-x:hidden;min-height:100vh}
h1,h2,h3,p{margin:0}
@media (prefers-reduced-motion: reduce){*,*::before,*::after{animation-duration:.01ms !important;animation-iteration-count:1 !important;transition-duration:.01ms !important}}
${css}
</style>
</head>
<body>
${body}
</body>
</html>`;
}

function websiteArtifact(request: string, title: string, t: Translator, p: Palette, lang: string, dir: string): string {
  const h = fontStack(p.heading);
  const b = fontStack(p.body);
  const css = `
body{background:radial-gradient(120% 90% at 50% 0%, ${p.accent}2e 0%, ${p.primary}e6 46%, ${p.background} 100%);display:grid;place-items:center;padding:clamp(16px,5vw,52px);min-height:100vh}
.site{width:min(1040px,100%);border-radius:26px;overflow:hidden;border:1px solid ${p.accent}3d;background:linear-gradient(160deg,${p.primary}d9,${p.background}f2);box-shadow:0 40px 90px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,255,255,.14)}
.nav{display:flex;align-items:center;gap:14px;padding:16px 20px;border-bottom:1px solid rgba(255,255,255,.08)}
.mark{width:30px;height:30px;border-radius:10px;background:conic-gradient(from 120deg,${p.accent},#fff 45%,${p.accent});box-shadow:0 0 24px ${p.accent}80;animation:markSpin 6s linear infinite;flex:none}
.brand{font-family:${h};font-weight:700;letter-spacing:.12em;font-size:13px}
.nav nav{margin-inline-start:auto;display:flex;gap:8px}
.nav nav i{display:block;width:34px;height:8px;border-radius:99px;background:rgba(255,255,255,.14)}
.nav nav i:first-child{background:${p.accent}99}
.hero{position:relative;padding:clamp(26px,6vw,60px) clamp(20px,5vw,48px)}
.hero::after{content:"";position:absolute;inset:-30% -10% auto;height:70%;background:radial-gradient(closest-side,${p.accent}30,transparent 70%);filter:blur(8px);pointer-events:none}
.kicker{margin:0 0 14px;font-size:11px;font-weight:700;letter-spacing:.22em;text-transform:uppercase;color:${p.accent}}
h1{font-family:${h};font-size:clamp(26px,5vw,50px);line-height:1.08;letter-spacing:-.01em}
.sub{margin:16px 0 0;max-width:60ch;line-height:1.65;color:rgba(226,232,240,.72);font-size:clamp(13px,1.6vw,15px)}
.cta{display:inline-flex;align-items:center;margin-top:22px;padding:12px 22px;border-radius:999px;font-weight:700;font-size:13px;color:${p.background};background:linear-gradient(120deg,#fff,${p.accent});box-shadow:0 12px 32px ${p.accent}4d;animation:ctaPulse 3.2s ease-in-out infinite}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:14px;margin-top:34px}
.tiles article{position:relative;padding:18px;border-radius:20px;border:1px solid rgba(255,255,255,.1);background:linear-gradient(160deg,rgba(255,255,255,.09),rgba(255,255,255,.02));overflow:hidden;transition:transform .45s cubic-bezier(.16,1,.3,1),border-color .45s;animation:tileIn .9s cubic-bezier(.16,1,.3,1) both}
.tiles article:nth-child(2){animation-delay:.12s}
.tiles article:nth-child(3){animation-delay:.24s}
.tiles article:hover{transform:translateY(-6px);border-color:${p.accent}66}
.tiles article::before{content:"";display:block;width:34px;height:34px;border-radius:12px;margin-bottom:16px;background:radial-gradient(circle at 30% 30%,#fff,${p.accent} 45%,transparent 72%);box-shadow:0 0 22px ${p.accent}80;animation:orbFloat 4.5s ease-in-out infinite}
.tiles article:nth-child(2)::before{background:radial-gradient(circle at 30% 30%,#fff,${p.primary} 45%,transparent 72%)}
.tiles article:nth-child(3)::before{opacity:.7}
.tiles i{display:block;height:10px;border-radius:99px;background:rgba(255,255,255,.16);margin-top:9px}
.tiles i:first-of-type{width:62%;background:rgba(255,255,255,.3)}
footer{display:flex;justify-content:space-between;gap:12px;padding:16px 20px;border-top:1px solid rgba(255,255,255,.08);font-size:11px;color:rgba(226,232,240,.45)}
@keyframes markSpin{to{transform:rotate(360deg)}}
@keyframes ctaPulse{0%,100%{box-shadow:0 12px 32px ${p.accent}4d}50%{box-shadow:0 12px 44px ${p.accent}99}}
@keyframes tileIn{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:none}}
@keyframes orbFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-5px)}}
`;
  const tile = '<article><i></i><i></i><i></i></article>';
  const body = `<div class="site">
<header class="nav"><span class="mark"></span><span class="brand">${esc(t('brandSub'))}</span><nav aria-hidden="true"><i></i><i></i><i></i></nav></header>
<main class="hero">
<p class="kicker">${esc(title)}</p>
<h1>${esc(request)}</h1>
<p class="sub">${esc(t('make.local'))}</p>
<span class="cta">${esc(title)}</span>
<div class="tiles">${tile}${tile}${tile}</div>
</main>
<footer><span>${esc(t('make.kicker'))}</span><span>${esc(t('brandSub'))}</span></footer>
</div>`;
  return documentShell({ lang, dir, title, bodyFont: b, headingFont: h, accent: p.accent, background: p.background, css, body });
}

function artSvg(seed: number, p: Palette): string {
  const shapes: string[] = [];
  for (let index = 0; index < 8; index += 1) {
    const s = (seed + index * 97 + 13) % 997;
    const cx = 90 + (s % 820);
    const cy = 60 + ((s * 7) % 500);
    const r = 34 + ((s * 13) % 140);
    const opacity = 0.18 + (s % 34) / 100;
    shapes.push(
      `<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#g${index % 3})" opacity="${opacity.toFixed(2)}" filter="url(#soft)"/>`,
    );
  }
  const rings: string[] = [];
  for (let index = 0; index < 4; index += 1) {
    const rx = 220 + index * 110;
    rings.push(
      `<ellipse cx="500" cy="330" rx="${rx}" ry="${Math.round(rx * 0.42)}" fill="none" stroke="${p.accent}" stroke-opacity="${(0.28 - index * 0.05).toFixed(2)}" stroke-width="2"/>`,
    );
  }
  return `<svg viewBox="0 0 1000 620" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
<defs>
<linearGradient id="bg0" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${p.primary}"/><stop offset="1" stop-color="${p.background}"/></linearGradient>
<radialGradient id="g0"><stop offset="0" stop-color="#ffffff" stop-opacity=".9"/><stop offset=".45" stop-color="${p.accent}" stop-opacity=".7"/><stop offset="1" stop-color="${p.accent}" stop-opacity="0"/></radialGradient>
<radialGradient id="g1"><stop offset="0" stop-color="${p.accent}" stop-opacity=".85"/><stop offset="1" stop-color="${p.primary}" stop-opacity="0"/></radialGradient>
<radialGradient id="g2"><stop offset="0" stop-color="#ffffff" stop-opacity=".5"/><stop offset="1" stop-color="${p.primary}" stop-opacity="0"/></radialGradient>
<filter id="soft" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="22"/></filter>
</defs>
<rect width="1000" height="620" fill="url(#bg0)"/>
${rings.join('')}
${shapes.join('')}
</svg>`;
}

function imageArtifact(request: string, title: string, t: Translator, p: Palette, lang: string, dir: string, seed: number): string {
  const h = fontStack(p.heading);
  const b = fontStack(p.body);
  const css = `
body{background:${p.background};display:grid;place-items:center;padding:clamp(14px,4vw,42px);min-height:100vh}
.frame{position:relative;width:min(1060px,100%);border-radius:28px;overflow:hidden;border:1px solid ${p.accent}55;box-shadow:0 46px 100px rgba(0,0,0,.6),0 0 60px ${p.accent}22;animation:frameIn 1.2s cubic-bezier(.16,1,.3,1) both}
.art{position:relative;aspect-ratio:100/62;background:radial-gradient(120% 100% at 30% 10%,${p.primary},${p.background})}
.art svg{display:block;width:100%;height:100%;animation:artDrift 10s ease-in-out infinite}
.caption{position:absolute;inset-inline:0;bottom:0;padding:clamp(16px,4vw,30px);background:linear-gradient(to top,rgba(2,4,8,.9),rgba(2,4,8,.34) 62%,transparent);display:flex;flex-direction:column;gap:8px}
.kicker{font-size:10.5px;font-weight:700;letter-spacing:.22em;text-transform:uppercase;color:${p.accent}}
h1{font-family:${h};font-size:clamp(20px,4vw,42px);line-height:1.1;text-shadow:0 6px 24px rgba(0,0,0,.6)}
.local{font-family:${b};font-size:11px;color:rgba(226,232,240,.52)}
@keyframes frameIn{from{opacity:0;transform:translateY(22px) scale(.97)}to{opacity:1;transform:none}}
@keyframes artDrift{0%,100%{transform:scale(1) translate3d(0,0,0)}50%{transform:scale(1.04) translate3d(-1.2%,1%,0)}}
`;
  const body = `<main class="frame">
<div class="art">${artSvg(seed, p)}</div>
<div class="caption">
<p class="kicker">${esc(title)}</p>
<h1>${esc(request)}</h1>
<p class="local">${esc(t('make.local'))}</p>
</div>
</main>`;
  return documentShell({ lang, dir, title, bodyFont: b, headingFont: h, accent: p.accent, background: p.background, css, body });
}

function interfaceArtifact(request: string, title: string, t: Translator, p: Palette, lang: string, dir: string, seed: number): string {
  const h = fontStack(p.heading);
  const b = fontStack(p.body);
  const css = `
body{background:radial-gradient(120% 90% at 50% 20%,${p.primary},${p.background});display:grid;place-items:center;padding:clamp(12px,3vw,28px);font-family:${b};min-height:100vh}
.hud{width:min(1080px,100%);height:min(620px,82vh);display:grid;grid-template-rows:auto 1fr auto;gap:12px;padding:clamp(12px,2.4vw,22px);border-radius:24px;border:1px solid ${p.accent}3a;background:linear-gradient(160deg,${p.primary}b8,${p.background}f0);box-shadow:0 40px 90px rgba(0,0,0,.6),inset 0 1px 0 rgba(255,255,255,.12);position:relative;overflow:hidden}
.hud::before{content:"";position:absolute;inset:0;background-image:linear-gradient(rgba(255,255,255,.03) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.03) 1px,transparent 1px);background-size:38px 38px;pointer-events:none}
.top{display:flex;align-items:center;gap:12px}
.vitals{display:flex;flex-direction:column;gap:5px;flex:1;max-width:220px}
.vitals span{display:block;height:7px;border-radius:99px;background:${p.accent};box-shadow:0 0 14px ${p.accent}99;animation:vital 2.6s ease-in-out infinite}
.vitals span:nth-child(2){width:76%;background:#fff;opacity:.75;animation-delay:.3s}
.vitals span:nth-child(3){width:48%;opacity:.6;animation-delay:.6s}
.tag{font-family:${h};font-size:11px;font-weight:700;letter-spacing:.18em;text-transform:uppercase;color:${p.accent}}
.chip{margin-inline-start:auto;padding:6px 12px;border-radius:99px;border:1px solid rgba(255,255,255,.14);font-size:10.5px;letter-spacing:.12em;text-transform:uppercase;color:rgba(226,232,240,.6)}
.field{position:relative;border-radius:20px;border:1px solid ${p.accent}2e;background:radial-gradient(80% 80% at 50% 40%,${p.primary}99,rgba(0,0,0,.25));overflow:hidden}
.radar{position:absolute;left:50%;top:50%;width:min(46%,230px);aspect-ratio:1;transform:translate(-50%,-50%);border-radius:50%;border:1px solid ${p.accent}55;overflow:hidden;background:radial-gradient(circle,${p.accent}12 0%,transparent 70%)}
.radar::before,.radar::after{content:"";position:absolute;background:${p.accent}33}
.radar::before{inset:50% 0 auto;height:1px}
.radar::after{inset:0 auto 0 50%;width:1px}
.sweep{position:absolute;inset:0;background:conic-gradient(from 0deg,${p.accent}cc,transparent 28%);animation:sweep 4s linear infinite;mix-blend-mode:screen}
.radar i{position:absolute;width:7px;height:7px;border-radius:50%;background:#fff;box-shadow:0 0 12px ${p.accent};animation:blip 3.2s ease-in-out infinite}
.radar i:nth-child(2){left:30%;top:58%;animation-delay:.7s}
.radar i:nth-child(3){left:66%;top:34%;animation-delay:1.5s}
.radar i:nth-child(4){left:56%;top:72%;animation-delay:2.3s}
.crosshair{position:absolute;inset:42% 49%;width:26px;height:26px;border-radius:50%;border:1px solid ${p.accent}66;box-shadow:0 0 16px ${p.accent}44}
.objective{position:absolute;inset-inline:clamp(12px,2.4vw,22px);bottom:clamp(12px,2.4vw,22px);max-width:460px;padding:14px 16px;border-radius:18px;border:1px solid ${p.accent}55;background:linear-gradient(150deg,rgba(8,13,22,.88),rgba(4,6,11,.92));box-shadow:0 18px 40px rgba(0,0,0,.5);animation:objIn .9s cubic-bezier(.16,1,.3,1) both}
.objective p{font-size:10px;font-weight:700;letter-spacing:.2em;text-transform:uppercase;color:${p.accent}}
.objective h1{font-family:${h};margin-top:6px;font-size:clamp(15px,2.4vw,22px);line-height:1.25}
.bottom{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
.ability{height:clamp(38px,7vh,58px);border-radius:14px;border:1px solid ${p.accent}40;background:linear-gradient(160deg,${p.accent}2e,rgba(255,255,255,.03));display:grid;place-items:center;animation:ability 3s ease-in-out infinite}
.ability:nth-child(2){animation-delay:.4s}
.ability:nth-child(3){animation-delay:.8s}
.ability:nth-child(4){animation-delay:1.2s}
.ability i{display:block;width:18px;height:18px;border-radius:6px;background:radial-gradient(circle at 30% 30%,#fff,${p.accent} 55%,transparent 76%);box-shadow:0 0 18px ${p.accent}99}
@keyframes sweep{to{transform:rotate(360deg)}}
@keyframes blip{0%,100%{opacity:.35;transform:scale(.8)}50%{opacity:1;transform:scale(1.25)}}
@keyframes vital{0%,100%{opacity:.65}50%{opacity:1}}
@keyframes objIn{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:none}}
@keyframes ability{0%,100%{box-shadow:0 0 0 ${p.accent}00}50%{box-shadow:0 0 22px ${p.accent}4d}}
`;
  const body = `<main class="hud">
<header class="top">
<div class="vitals" aria-hidden="true"><span></span><span></span><span></span></div>
<span class="tag">${esc(title)}</span>
<span class="chip">${esc(t('make.kicker'))}</span>
</header>
<section class="field">
<div class="radar" aria-hidden="true"><span class="sweep"></span><i></i><i></i><i></i></div>
<div class="crosshair" aria-hidden="true"></div>
<article class="objective">
<p>${esc(t('make.objective'))}</p>
<h1>${esc(request)}</h1>
</article>
</section>
<footer class="bottom" aria-hidden="true"><div class="ability"><i></i></div><div class="ability"><i></i></div><div class="ability"><i></i></div><div class="ability"><i></i></div></footer>
</main>`;
  return documentShell({ lang, dir, title, bodyFont: b, headingFont: h, accent: p.accent, background: p.background, css, body });
}

function experienceArtifact(request: string, title: string, t: Translator, p: Palette, lang: string, dir: string): string {
  const h = fontStack(p.heading);
  const b = fontStack(p.body);
  const css = `
body{background:${p.background};display:grid;place-items:center;min-height:100vh;overflow:hidden}
.sr{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}
.exp{position:relative;width:100vw;height:100vh;overflow:hidden;display:grid;place-items:center}
.scene{position:absolute;inset:0;opacity:0;transform:scale(1.06);transition:opacity .9s cubic-bezier(.16,1,.3,1),transform 1.2s cubic-bezier(.16,1,.3,1);display:grid;place-items:center;padding:clamp(18px,5vw,52px)}
.scene.a{background:radial-gradient(90% 80% at 30% 20%,${p.accent}66,transparent 60%),radial-gradient(80% 80% at 75% 80%,${p.primary},${p.background})}
.scene.b{background:radial-gradient(80% 80% at 70% 20%,${p.accent}80,transparent 58%),radial-gradient(90% 90% at 20% 80%,${p.primary},${p.background})}
.scene.c{background:radial-gradient(70% 70% at 50% 50%,${p.accent}99,transparent 64%),linear-gradient(160deg,${p.primary},${p.background})}
.dots{position:absolute;inset:0;background-image:radial-gradient(${p.accent}cc 1.1px,transparent 1.3px);background-size:34px 34px;opacity:.34;animation:dotDrift 14s linear infinite}
.sun{width:min(52vw,330px);aspect-ratio:1;border-radius:50%;background:radial-gradient(circle at 34% 30%,#fff,${p.accent} 42%,${p.primary} 78%);box-shadow:0 0 90px ${p.accent}80;animation:sunFloat 7s ease-in-out infinite}
#scene-a:checked ~ .exp .scene.a,
#scene-b:checked ~ .exp .scene.b,
#scene-c:checked ~ .exp .scene.c{opacity:1;transform:none}
.halo{width:min(60vw,380px);aspect-ratio:1;border-radius:50%;border:2px solid ${p.accent}99;box-shadow:0 0 70px ${p.accent}66,inset 0 0 60px ${p.accent}44;animation:haloPulse 4.6s ease-in-out infinite}
.grid{position:absolute;inset:0;background-image:linear-gradient(${p.accent}33 1px,transparent 1px),linear-gradient(90deg,${p.accent}33 1px,transparent 1px);background-size:64px 64px;transform:perspective(500px) rotateX(58deg) scale(2.2);transform-origin:50% 78%;opacity:.5}
.head{position:absolute;inset-inline:clamp(16px,5vw,56px);top:clamp(16px,4vw,40px);z-index:2;pointer-events:none}
.kicker{font-size:10.5px;font-weight:700;letter-spacing:.22em;text-transform:uppercase;color:${p.accent}}
h1{font-family:${h};margin-top:8px;font-size:clamp(24px,5vw,50px);line-height:1.08;max-width:22ch;text-shadow:0 8px 30px rgba(0,0,0,.7)}
.dials{position:absolute;bottom:clamp(18px,5vw,44px);inset-inline:0;display:flex;justify-content:center;gap:14px;z-index:3}
.dial{width:52px;height:52px;border-radius:50%;border:1px solid ${p.accent}55;background:radial-gradient(circle at 32% 30%,#fff,${p.accent} 46%,${p.primary});box-shadow:0 8px 30px rgba(0,0,0,.5);cursor:pointer;transition:transform .35s cubic-bezier(.16,1,.3,1),box-shadow .35s}
.dial:hover{transform:translateY(-5px) scale(1.06)}
.dial.d2{background:radial-gradient(circle at 32% 30%,#fff,${p.primary} 46%,${p.background});border-color:rgba(255,255,255,.3)}
.dial.d3{background:radial-gradient(circle at 32% 30%,#fff,${p.accent} 70%,${p.accent});opacity:.72}
#scene-a:checked ~ .exp .dial.d1,#scene-b:checked ~ .exp .dial.d2,#scene-c:checked ~ .exp .dial.d3{box-shadow:0 0 28px ${p.accent}cc,0 0 0 2px rgba(255,255,255,.5)}
.foot{position:absolute;bottom:clamp(6px,2vw,16px);inset-inline:0;text-align:center;font-family:${b};font-size:10.5px;color:rgba(226,232,240,.5);z-index:2;pointer-events:none}
@keyframes dotDrift{to{background-position:340px 340px}}
@keyframes sunFloat{0%,100%{transform:translateY(0) scale(1)}50%{transform:translateY(-12px) scale(1.04)}}
@keyframes haloPulse{0%,100%{transform:scale(.92);opacity:.7}50%{transform:scale(1.05);opacity:1}}
`;
  const body = `<input class="sr" type="radio" name="scene" id="scene-a" checked>
<input class="sr" type="radio" name="scene" id="scene-b">
<input class="sr" type="radio" name="scene" id="scene-c">
<main class="exp">
<section class="scene a"><div class="dots" aria-hidden="true"></div><div class="sun" aria-hidden="true"></div></section>
<section class="scene b"><div class="grid" aria-hidden="true"></div><div class="halo" aria-hidden="true"></div></section>
<section class="scene c"><div class="dots" aria-hidden="true"></div><div class="halo" aria-hidden="true"></div></section>
<header class="head">
<p class="kicker">${esc(title)}</p>
<h1>${esc(request)}</h1>
</header>
<nav class="dials" aria-label="${esc(title)}">
<label class="dial d1" for="scene-a"></label>
<label class="dial d2" for="scene-b"></label>
<label class="dial d3" for="scene-c"></label>
</nav>
<p class="foot">${esc(t('make.local'))}</p>
</main>`;
  return documentShell({ lang, dir, title, bodyFont: b, headingFont: h, accent: p.accent, background: p.background, css, body });
}

function conceptArtifact(request: string, title: string, t: Translator, p: Palette, lang: string, dir: string, seed: number): string {
  const h = fontStack(p.heading);
  const b = fontStack(p.body);
  const panels = [0, 1, 2, 3].map((index) => {
    const angle = (seed + index * 71) % 360;
    return `.m${index + 1}{background:linear-gradient(${angle}deg,${p.accent}${index % 2 === 0 ? 'cc' : '66'},${p.primary},${p.background});animation:drift${index + 1} ${6 + index}s ease-in-out infinite}`;
  }).join('\n');
  const css = `
body{background:radial-gradient(110% 90% at 50% 0%,${p.primary}d9,${p.background});display:grid;place-items:center;padding:clamp(14px,4vw,44px);min-height:100vh}
.board{width:min(1080px,100%);display:grid;gap:18px;padding:clamp(16px,3.6vw,32px);border-radius:30px;border:1px solid ${p.accent}3d;background:linear-gradient(160deg,${p.primary}c7,${p.background}f0);box-shadow:0 44px 100px rgba(0,0,0,.6);position:relative;overflow:hidden;animation:boardIn 1.1s cubic-bezier(.16,1,.3,1) both}
.board::before{content:"";position:absolute;inset:0;background:radial-gradient(70% 60% at 80% 10%,${p.accent}2b,transparent 62%);pointer-events:none}
.kicker{font-size:10.5px;font-weight:700;letter-spacing:.24em;text-transform:uppercase;color:${p.accent}}
h1{font-family:${h};margin-top:8px;font-size:clamp(24px,5vw,48px);line-height:1.08;letter-spacing:-.01em}
.sub{font-family:${b};margin-top:8px;max-width:56ch;color:rgba(226,232,240,.6);font-size:clamp(12px,1.5vw,14px);line-height:1.6}
.mood{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.m{position:relative;min-height:clamp(84px,16vw,168px);border-radius:20px;border:1px solid rgba(255,255,255,.12);overflow:hidden;box-shadow:inset 0 1px 0 rgba(255,255,255,.18)}
.m::after{content:"";position:absolute;inset:0;background:radial-gradient(60% 60% at 30% 26%,rgba(255,255,255,.28),transparent 62%)}
${panels}
.foot{display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding-top:4px}
.swatch{width:22px;height:22px;border-radius:8px;border:1px solid rgba(255,255,255,.2)}
.s1{background:${p.accent}}
.s2{background:${p.primary}}
.s3{background:${p.background}}
.local{font-family:${b};margin-inline-start:auto;font-size:10.5px;color:rgba(226,232,240,.5)}
@keyframes boardIn{from{opacity:0;transform:translateY(22px) scale(.97)}to{opacity:1;transform:none}}
@keyframes drift1{0%,100%{transform:translate3d(0,0,0) rotate(0deg)}50%{transform:translate3d(-10px,-14px,0) rotate(-6deg)}}
@keyframes drift2{0%,100%{transform:translate3d(0,0,0) rotate(0deg)}50%{transform:translate3d(12px,10px,0) rotate(7deg)}}
@keyframes drift3{0%,100%{transform:translate3d(0,0,0) rotate(0deg)}50%{transform:translate3d(-8px,12px,0) rotate(5deg)}}
@keyframes drift4{0%,100%{transform:translate3d(0,0,0) rotate(0deg)}50%{transform:translate3d(14px,-10px,0) rotate(-5deg)}}
`;
  const body = `<main class="board">
<header>
<p class="kicker">${esc(title)}</p>
<h1>${esc(request)}</h1>
<p class="sub">${esc(t('make.local'))}</p>
</header>
<section class="mood" aria-hidden="true">
<article class="m m1"></article><article class="m m2"></article><article class="m m3"></article><article class="m m4"></article>
</section>
<footer class="foot">
<span class="swatch s1" aria-hidden="true"></span><span class="swatch s2" aria-hidden="true"></span><span class="swatch s3" aria-hidden="true"></span>
<span class="local">${esc(t('make.local'))}</span>
</footer>
</main>`;
  return documentShell({ lang, dir, title, bodyFont: b, headingFont: h, accent: p.accent, background: p.background, css, body });
}

export async function createCreation({
  request,
  language,
  t,
  onStage,
}: CreateRequest): Promise<CreationResult> {
  const clean = request.trim();
  const lang = normalizeLanguage(language);
  const dir: 'rtl' | 'ltr' = isRtlLanguage(lang) ? 'rtl' : 'ltr';

  onStage?.('understanding', 'running');
  const palette = await readPalette(clean);
  onStage?.('understanding', 'done');

  onStage?.('scene', 'running');
  const kind = classifyCreation(clean);
  const title = t(KIND_LABEL_KEYS[kind]);
  const seed = hashOf(`${clean}|${lang}|${kind}`);
  let html = '';
  if (kind === 'website') {
    html = websiteArtifact(clean, title, t, palette, lang, dir);
  } else if (kind === 'image') {
    html = imageArtifact(clean, title, t, palette, lang, dir, seed);
  } else if (kind === 'interface') {
    html = interfaceArtifact(clean, title, t, palette, lang, dir, seed);
  } else if (kind === 'experience') {
    html = experienceArtifact(clean, title, t, palette, lang, dir);
  } else {
    html = conceptArtifact(clean, title, t, palette, lang, dir, seed);
  }
  onStage?.('scene', 'done');

  onStage?.('materialize', 'running');
  await new Promise<void>((resolve) => {
    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(() => window.setTimeout(() => resolve(), 420));
    } else {
      setTimeout(resolve, 420);
    }
  });
  onStage?.('materialize', 'done');

  onStage?.('ready', 'running');
  await new Promise<void>((resolve) => setTimeout(resolve, 220));
  onStage?.('ready', 'done');

  return {
    id: `${kind}-${seed.toString(36)}`,
    kind,
    title,
    language: lang,
    dir,
    html,
    accent: palette.accent,
    demo: true,
  };
}
