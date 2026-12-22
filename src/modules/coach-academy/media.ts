/**
 * Reading a photo or a video of the game before the answer.
 *
 * Everything is read on the visitor's device: the file never leaves the page.
 * A photo is drawn to a small canvas and measured; a video is sampled at a few
 * moments of its length. The reading holds the colours it shows, how bright it
 * is, how much of it is a green field, how it is framed and how much moves,
 * and a palette built from those colours. The creation then uses this reading:
 * its palette, its scene hints and the analysis shown in the answer.
 *
 * Nothing is guessed that the pixels do not show: a file that cannot be read
 * comes back with `readable: false`, never with invented colours.
 */
import { clamp, esc, type Palette } from './maker/core';
import type { Translator } from './strings';

export type MediaKind = 'image' | 'video';
export type MediaOrientation = 'landscape' | 'portrait' | 'square';
export type MediaHint = 'field' | 'menu' | 'fast' | 'still' | 'portrait' | 'landscape';

export interface MediaAnalysis {
  kind: MediaKind;
  name: string;
  width: number;
  height: number;
  orientation: MediaOrientation;
  aspect: number;
  duration: number | null;
  brightness: number;
  saturation: number;
  contrast: number;
  motion: number | null;
  colors: string[];
  palette: Palette;
  hints: MediaHint[];
  readable: boolean;
}

export interface MediaReading {
  kindLabel: string;
  sizeLabel: string;
  lengthLabel: string;
  brightnessLabel: string;
  motionLabel: string;
  hints: string[];
  colors: string[];
}

const SIZE = 48;
const FALLBACK_PALETTE: Palette = {
  bg: '#03050a',
  surface: '#0b1220',
  surface2: '#121c2c',
  ink: '#e8f1ff',
  muted: '#93a4bd',
  accent: '#38bdf8',
  accent2: '#7dd3fc',
  line: '#1e3a5f',
};

interface Bucket {
  r: number;
  g: number;
  b: number;
  count: number;
}

interface PixelStats {
  total: number;
  lumSum: number;
  lumSq: number;
  satSum: number;
  greenSum: number;
}

function newStats(): PixelStats {
  return { total: 0, lumSum: 0, lumSq: 0, satSum: 0, greenSum: 0 };
}

function toHex(r: number, g: number, b: number): string {
  return `#${[r, g, b]
    .map((value) => clamp(Math.round(value), 0, 255).toString(16).padStart(2, '0'))
    .join('')}`;
}

function fromHex(hex: string): [number, number, number] {
  const clean = String(hex || '').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((one) => one + one).join('') : clean;
  const value = Number.parseInt(full.slice(0, 6), 16);
  if (!Number.isFinite(value)) return [0, 0, 0];
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function mix(a: string, b: string, amount: number): string {
  const [ar, ag, ab] = fromHex(a);
  const [br, bg, bb] = fromHex(b);
  const t = clamp(amount, 0, 1);
  return toHex(ar + (br - ar) * t, ag + (bg - ag) * t, ab + (bb - ab) * t);
}

function colorDistance(a: string, b: string): number {
  const [ar, ag, ab] = fromHex(a);
  const [br, bg, bb] = fromHex(b);
  return Math.hypot(ar - br, ag - bg, ab - bb);
}

function saturationOf(hex: string): number {
  const [r, g, b] = fromHex(hex);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max === 0 ? 0 : (max - min) / max;
}

function luminanceOf(hex: string): number {
  const [r, g, b] = fromHex(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

function hueOf(r: number, g: number, b: number): number {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  if (delta === 0) return 0;
  let hue = 0;
  if (max === r) hue = ((g - b) / delta) % 6;
  else if (max === g) hue = (b - r) / delta + 2;
  else hue = (r - g) / delta + 4;
  hue *= 60;
  return hue < 0 ? hue + 360 : hue;
}

function scanPixels(
  source: CanvasImageSource,
  canvas: HTMLCanvasElement,
  buckets: Map<number, Bucket>,
  stats: PixelStats,
): Float32Array | null {
  const ctx = canvas.getContext('2d', { willReadFrequently: true } as CanvasRenderingContext2DSettings);
  if (!ctx) return null;
  try {
    ctx.clearRect(0, 0, SIZE, SIZE);
    ctx.drawImage(source, 0, 0, SIZE, SIZE);
    const data = ctx.getImageData(0, 0, SIZE, SIZE).data;
    const grid = new Float32Array(SIZE * SIZE);
    for (let index = 0, pixel = 0; index < data.length; index += 4, pixel += 1) {
      const r = data[index];
      const g = data[index + 1];
      const b = data[index + 2];
      const alpha = data[index + 3];
      if (alpha < 96) continue;
      const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const saturation = max === 0 ? 0 : (max - min) / max;
      stats.total += 1;
      stats.lumSum += luminance;
      stats.lumSq += luminance * luminance;
      stats.satSum += saturation;
      const hue = hueOf(r, g, b);
      if (hue >= 68 && hue <= 172 && saturation > 0.18 && luminance > 0.06 && luminance < 0.85) {
        stats.greenSum += 1;
      }
      const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
      const bucket = buckets.get(key);
      if (bucket) {
        bucket.r += r;
        bucket.g += g;
        bucket.b += b;
        bucket.count += 1;
      } else {
        buckets.set(key, { r, g, b, count: 1 });
      }
      grid[pixel] = luminance;
    }
    return grid;
  } catch {
    return null;
  }
}

function topColors(buckets: Map<number, Bucket>): string[] {
  const sorted = Array.from(buckets.values())
    .map((bucket) => ({
      color: toHex(bucket.r / bucket.count, bucket.g / bucket.count, bucket.b / bucket.count),
      count: bucket.count,
    }))
    .sort((a, b) => b.count - a.count);
  const picked: string[] = [];
  for (const entry of sorted) {
    if (picked.length >= 5) break;
    if (picked.some((color) => colorDistance(color, entry.color) < 42)) continue;
    picked.push(entry.color);
  }
  return picked;
}

export function buildPalette(colors: string[]): Palette {
  if (!colors.length) return FALLBACK_PALETTE;
  const byLight = [...colors].sort((a, b) => luminanceOf(a) - luminanceOf(b));
  const darkest = byLight[0];
  const dominant = colors[0];
  const bg = mix(darkest, '#03050a', 0.55);
  const surface = mix(bg, dominant, 0.18);
  const surface2 = mix(bg, dominant, 0.32);
  const vivid = [...colors].sort((a, b) => saturationOf(b) - saturationOf(a))[0] || dominant;
  const accent = luminanceOf(vivid) < 0.42 ? mix(vivid, '#ffffff', 0.28) : vivid;
  const other = colors.find((color) => colorDistance(color, vivid) > 80) || '';
  const accent2 = other
    ? luminanceOf(other) < 0.42
      ? mix(other, '#ffffff', 0.28)
      : other
    : mix(accent, '#e8f1ff', 0.42);
  const ink = mix('#f4f8ff', accent, 0.06);
  const muted = mix(ink, bg, 0.52);
  const line = mix(accent, bg, 0.62);
  return { bg, surface, surface2, ink, muted, accent, accent2, line };
}

function orientationOf(width: number, height: number): MediaOrientation {
  if (!width || !height) return 'landscape';
  const aspect = width / height;
  if (aspect > 1.12) return 'landscape';
  if (aspect < 0.89) return 'portrait';
  return 'square';
}

function buildHints(
  colorShare: { green: number },
  brightness: number,
  saturation: number,
  contrast: number,
  motion: number | null,
  orientation: MediaOrientation,
): MediaHint[] {
  const hints: MediaHint[] = [];
  // Light and dark are already shown as the light fact; the hints name what
  // else the pixels show: a field, a menu, motion, a still frame or framing.
  if (colorShare.green > 0.22) hints.push('field');
  if (motion !== null) {
    if (motion > 0.16) hints.push('fast');
    else if (motion < 0.04) hints.push('still');
  }
  if (orientation === 'portrait') hints.push('portrait');
  else if (orientation === 'landscape') hints.push('landscape');
  // A dark, almost colourless picture with sharp edges reads like a menu or HUD.
  if (saturation < 0.14 && contrast > 0.16 && brightness < 0.55) hints.push('menu');
  return Array.from(new Set(hints)).slice(0, 5);
}

function paletteFrom(
  buckets: Map<number, Bucket>,
  stats: PixelStats,
  kind: MediaKind,
  name: string,
  width: number,
  height: number,
  duration: number | null,
  motion: number | null,
): MediaAnalysis {
  const colors = topColors(buckets);
  const total = Math.max(1, stats.total);
  const brightness = stats.total ? clamp(stats.lumSum / total, 0, 1) : 0;
  const variance = stats.total ? Math.max(0, stats.lumSq / total - brightness * brightness) : 0;
  const contrast = clamp(Math.sqrt(variance) * 3.2, 0, 1);
  const saturation = stats.total ? clamp(stats.satSum / total, 0, 1) : 0;
  const green = stats.total ? stats.greenSum / total : 0;
  const orientation = orientationOf(width, height);
  const aspect = width && height ? Number((width / height).toFixed(3)) : 0;
  const readable = stats.total > 0;
  const hints = readable
    ? buildHints({ green }, brightness, saturation, contrast, motion, orientation)
    : [];
  const palette = buildPalette(colors);
  return {
    kind,
    name,
    width,
    height,
    orientation,
    aspect,
    duration,
    brightness,
    saturation,
    contrast,
    motion,
    colors,
    palette: readable ? palette : FALLBACK_PALETTE,
    hints: readable ? hints : [],
    readable,
  };
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const timer = window.setTimeout(() => reject(new Error('image timeout')), 4000);
    image.onload = () => {
      window.clearTimeout(timer);
      resolve(image);
    };
    image.onerror = () => {
      window.clearTimeout(timer);
      reject(new Error('image failed'));
    };
    image.decoding = 'async';
    image.src = url;
  });
}

function waitMedia(video: HTMLVideoElement, name: string, ms: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      cleanup();
      reject(new Error(`video ${name} timeout`));
    }, ms);
    function ok() {
      cleanup();
      resolve();
    }
    function bad() {
      cleanup();
      reject(new Error('video failed'));
    }
    function cleanup() {
      window.clearTimeout(timer);
      video.removeEventListener(name, ok);
      video.removeEventListener('error', bad);
    }
    video.addEventListener(name, ok, { once: true });
    video.addEventListener('error', bad, { once: true });
  });
}

function loadVideo(url: string): Promise<HTMLVideoElement> {
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  const metadata = waitMedia(video, 'loadedmetadata', 3000);
  const data = waitMedia(video, 'loadeddata', 3000).catch(() => undefined);
  video.src = url;
  video.load();
  return metadata.then(() => data).then(() => video);
}

function motionBetween(previous: Float32Array, next: Float32Array): number {
  if (!previous.length || previous.length !== next.length) return 0;
  let sum = 0;
  for (let index = 0; index < previous.length; index += 1) {
    sum += Math.abs(next[index] - previous[index]);
  }
  return clamp((sum / previous.length) * 3.4, 0, 1);
}

function emptyAnalysis(kind: MediaKind, name: string): MediaAnalysis {
  return {
    kind,
    name,
    width: 0,
    height: 0,
    orientation: 'landscape',
    aspect: 0,
    duration: null,
    brightness: 0,
    saturation: 0,
    contrast: 0,
    motion: null,
    colors: [],
    palette: FALLBACK_PALETTE,
    hints: [],
    readable: false,
  };
}

export function mediaKindOf(file: File | null | undefined): MediaKind | null {
  if (!file) return null;
  const type = String(file.type || '').toLowerCase();
  const name = String(file.name || '').toLowerCase();
  if (type.startsWith('image/') || /\.(png|jpe?g|webp|gif|avif|bmp|heic)$/i.test(name)) return 'image';
  if (type.startsWith('video/') || /\.(mp4|webm|mov|m4v|ogv|mkv)$/i.test(name)) return 'video';
  return null;
}

export async function analyzeMediaFile(file: File): Promise<MediaAnalysis> {
  const kind = mediaKindOf(file);
  const name = String(file.name || '');
  if (!kind) return emptyAnalysis('image', name);
  const url = URL.createObjectURL(file);
  const buckets = new Map<number, Bucket>();
  const stats = newStats();
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  try {
    if (kind === 'image') {
      const image = await loadImage(url);
      scanPixels(image, canvas, buckets, stats);
      return paletteFrom(
        buckets,
        stats,
        'image',
        name,
        image.naturalWidth || image.width,
        image.naturalHeight || image.height,
        null,
        null,
      );
    }
    const video = await loadVideo(url);
    const width = video.videoWidth || 0;
    const height = video.videoHeight || 0;
    const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
    const moments = duration > 0.4 ? [0.08, 0.32, 0.58, 0.84] : [0];
    const grids: Float32Array[] = [];
    for (const moment of moments) {
      if (duration > 0 && moment > 0) {
        try {
          const seeked = waitMedia(video, 'seeked', 1400);
          video.currentTime = Math.min(Math.max(0, duration - 0.06), moment * duration);
          await seeked;
        } catch {
          // A moment that cannot be decoded is left out, never invented.
        }
      }
      const grid = scanPixels(video, canvas, buckets, stats);
      if (grid) grids.push(grid);
    }
    let motion: number | null = null;
    if (grids.length > 1) {
      let total = 0;
      for (let index = 1; index < grids.length; index += 1) {
        total += motionBetween(grids[index - 1], grids[index]);
      }
      motion = clamp(total / (grids.length - 1), 0, 1);
    } else if (grids.length === 1) {
      motion = 0;
    }
    return paletteFrom(
      buckets,
      stats,
      'video',
      name,
      width,
      height,
      duration || null,
      motion,
    );
  } catch {
    return emptyAnalysis(kind, name);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function mediaPalette(analysis: MediaAnalysis): Partial<Palette> {
  return analysis.readable ? analysis.palette : {};
}

export function readMedia(analysis: MediaAnalysis, t: Translator): MediaReading {
  const brightnessKey =
    analysis.brightness < 0.28
      ? 'media.bright.night'
      : analysis.brightness > 0.68
        ? 'media.bright.day'
        : 'media.bright.mixed';
  const motionKey =
    analysis.motion === null
      ? ''
      : analysis.motion > 0.16
        ? 'media.motion.fast'
        : analysis.motion < 0.04
          ? 'media.motion.still'
          : 'media.motion.slow';
  const seconds = analysis.duration && analysis.duration > 0 ? Math.round(analysis.duration) : 0;
  const lengthLabel =
    seconds > 0
      ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
      : '';
  const sizeLabel = analysis.width > 0 && analysis.height > 0 ? `${analysis.width}×${analysis.height}` : '';
  return {
    kindLabel: t(analysis.kind === 'video' ? 'media.video' : 'media.image'),
    sizeLabel,
    lengthLabel,
    brightnessLabel: analysis.readable ? t(brightnessKey) : '',
    motionLabel: motionKey ? t(motionKey) : '',
    hints: analysis.hints.map((hint) => t(`media.hint.${hint}`)),
    colors: analysis.colors,
  };
}

export const MEDIA_INSIGHTS_CSS = `
.media-insights{display:flex;flex-direction:column;gap:8px;margin:0 0 18px;padding:12px 14px;border:1px solid color-mix(in srgb,var(--accent) 34%,transparent);border-radius:14px;background:color-mix(in srgb,var(--surface-2) 78%,transparent);font-size:12px;line-height:1.5;text-align:start}
.media-insights .mi-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px}
.media-insights .mi-kicker{font-size:10px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:var(--accent)}
.media-insights .mi-name{font-size:10.5px;color:var(--muted);max-width:60%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.media-insights .mi-lead{color:var(--muted);font-size:11.5px}
.media-insights .mi-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.media-insights .mi-fact{padding:4px 9px;border:1px solid var(--line);border-radius:999px;background:var(--surface);color:var(--ink);font-size:10.5px;font-weight:700}
.media-insights .mi-swatches{display:inline-flex;gap:4px;margin-inline-start:auto}
.media-insights .mi-swatch{width:18px;height:18px;border-radius:6px;border:1px solid var(--line)}
.media-insights .mi-hints{display:flex;flex-wrap:wrap;gap:6px;margin:0;padding:0;list-style:none}
.media-insights .mi-hints li{padding:3px 8px;border-radius:999px;background:color-mix(in srgb,var(--accent) 14%,transparent);color:var(--accent);font-size:10px;font-weight:700}
`;

export function mediaInsightsHtml(analysis: MediaAnalysis, t: Translator): string {
  const reading = readMedia(analysis, t);
  const facts = [
    reading.kindLabel,
    reading.sizeLabel,
    reading.lengthLabel,
    reading.brightnessLabel,
    reading.motionLabel,
  ]
    .filter(Boolean)
    .map((fact) => `<span class="mi-fact">${esc(fact)}</span>`)
    .join('');
  const swatches = reading.colors
    .map((color) => `<span class="mi-swatch" style="background:${esc(color)}"></span>`)
    .join('');
  const hints = reading.hints
    .map((hint) => `<li>${esc(hint)}</li>`)
    .join('');
  const body = analysis.readable
    ? `<p class="mi-lead">${esc(t('media.insight.before'))}</p>
    <div class="mi-row">${facts}${swatches ? `<span class="mi-swatches" aria-hidden="true">${swatches}</span>` : ''}</div>
    ${hints ? `<ul class="mi-hints">${hints}</ul>` : ''}`
    : `<p class="mi-lead">${esc(t('media.unreadable'))}</p>`;
  return `<section class="media-insights" data-testid="media-insights" data-kind="${esc(analysis.kind)}" data-readable="${analysis.readable ? 'true' : 'false'}">
  <header class="mi-head"><span class="mi-kicker">${esc(t('media.insight.title'))}</span><span class="mi-name">${esc(analysis.name)}</span></header>
  ${body}
</section>`;
}
