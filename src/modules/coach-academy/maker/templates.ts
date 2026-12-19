/**
 * Design systems from the original repository.
 *
 * The eight systems (fonts, motion, section order and vocabulary) come from
 * `uix-maker/templates/templates.js`; the palettes and typography fall back to
 * the original `LayoutComposer`. Fonts are local stacks: the preview has no
 * network, so the Google font families are referenced with system fallbacks.
 */
import { TEMPLATES } from '../generator/vendor/uix-maker/templates/templates.js';
import { LayoutComposer } from '../generator/vendor/src/engine/LayoutComposer.js';
import type { DesignSystem } from './core';

type RawTemplate = {
  name?: string;
  motion?: { duration?: number; stagger?: number; ease?: string; reveal?: string };
  order?: string[];
  words?: Record<string, string>;
};

const FONT_STACKS: Record<string, { display: string; body: string; mono: string }> = {
  'cinematic-story': {
    display: '"Cormorant Garamond", "Palatino Linotype", Palatino, Georgia, serif',
    body: 'Inter, system-ui, -apple-system, "Segoe UI", sans-serif',
    mono: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
  },
  'tactical-strategy': {
    display: '"IBM Plex Serif", "Iowan Old Style", Palatino, Georgia, serif',
    body: '"IBM Plex Sans Condensed", "Arial Narrow", system-ui, sans-serif',
    mono: '"IBM Plex Mono", ui-monospace, Menlo, monospace',
  },
  'fps-shooter': {
    display: '"Chakra Petch", "Rajdhani", system-ui, sans-serif',
    body: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
    mono: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
  },
  'sports-broadcast': {
    display: '"Barlow Condensed", "Arial Narrow", "Oswald", sans-serif',
    body: 'Barlow, Inter, system-ui, -apple-system, sans-serif',
    mono: '"IBM Plex Mono", ui-monospace, Menlo, monospace',
  },
  'racing-telemetry': {
    display: '"Titillium Web", "Segoe UI", system-ui, sans-serif',
    body: '"Titillium Web", "Segoe UI", system-ui, sans-serif',
    mono: '"IBM Plex Mono", ui-monospace, Menlo, monospace',
  },
  'rpg-codex': {
    display: 'Cinzel, "Trajan Pro", "Palatino Linotype", Georgia, serif',
    body: '"EB Garamond", "Iowan Old Style", Georgia, serif',
    mono: '"IBM Plex Mono", ui-monospace, Menlo, monospace',
  },
  'survival-manual': {
    display: '"Special Elite", "Courier New", ui-monospace, monospace',
    body: '"Space Grotesk", system-ui, -apple-system, sans-serif',
    mono: '"IBM Plex Mono", ui-monospace, Menlo, monospace',
  },
  'simulation-dashboard': {
    display: '"IBM Plex Sans", Inter, system-ui, sans-serif',
    body: '"IBM Plex Sans", Inter, system-ui, sans-serif',
    mono: '"IBM Plex Mono", ui-monospace, Menlo, monospace',
  },
};

const DEFAULT_KEYS = [
  'cinematic-story',
  'tactical-strategy',
  'fps-shooter',
  'sports-broadcast',
  'racing-telemetry',
  'rpg-codex',
  'survival-manual',
  'simulation-dashboard',
];

let composer: LayoutComposer | null = null;

function composerFor(key: string) {
  if (!composer) composer = new LayoutComposer();
  const layout = composer.compose(key, { type: 'tutorial' }, {}) as {
    colors?: { primary?: string; accent?: string; background?: string };
    typography?: { heading?: string; body?: string };
  };
  return {
    colors: {
      primary: layout?.colors?.primary || '#0d1117',
      accent: layout?.colors?.accent || '#38bdf8',
      background: layout?.colors?.background || '#010409',
    },
    typography: {
      heading: String(layout?.typography?.heading || 'sans-serif'),
      body: String(layout?.typography?.body || 'sans-serif'),
    },
  };
}

function rtlSuffix(isFa: boolean): string {
  return isFa ? ', "Vazirmatn", Tahoma, "Noto Sans Arabic", sans-serif' : '';
}

/** Resolve a template key to the tokens the renderer uses. */
export function designFor(templateKey: string, isFa: boolean): DesignSystem {
  const table = TEMPLATES as unknown as Record<string, RawTemplate>;
  const key = table[templateKey] ? templateKey : 'tactical-strategy';
  const raw = table[key] ?? {};
  const fonts = FONT_STACKS[key] ?? FONT_STACKS['tactical-strategy'];
  const fallback = composerFor(key);
  const suffix = rtlSuffix(isFa);
  return {
    key,
    name: String(raw.name || key),
    displayFont: `${fonts.display}${isFa ? ', "Vazirmatn", Tahoma, "Noto Naskh Arabic", serif' : ''}`,
    bodyFont: `${fonts.body}${isFa ? suffix : ''}`,
    monoFont: fonts.mono,
    motion: {
      duration: Number(raw.motion?.duration || 0.55),
      stagger: Number(raw.motion?.stagger || 0.06),
      ease: String(raw.motion?.ease || 'power2.out'),
      reveal: String(raw.motion?.reveal || 'fade'),
    },
    words: raw.words ?? {},
    order: raw.order ?? ['hero', 'feature', 'diagram', 'analysis', 'controls', 'gallery', 'sources'],
    colors: fallback.colors,
    typography: fallback.typography,
  };
}

export { DEFAULT_KEYS as TEMPLATE_KEY_LIST };
