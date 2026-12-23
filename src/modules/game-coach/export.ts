/**
 * Exporting the evidence: the annotated PNG and the coaching report HTML.
 *
 * The PNG is drawn at the original screenshot's own resolution, with every
 * annotation placed from the same normalised coordinates, so it matches the
 * preview. The report is self-contained and lists only the evidence and the
 * answer the workspace already showed.
 */
import {
  MEDIA_INSIGHTS_CSS,
  mediaInsightsHtml,
  type MediaAnalysis,
} from '../coach-academy/media';
import { esc } from '../coach-academy/maker/core';
import type { Translator } from '../coach-academy/strings';
import { answerAsText } from './answer';
import type { Annotation, CoachAnswer, GameRecord, ScreenshotRead } from './types';

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const timer = window.setTimeout(() => reject(new Error('image timeout')), 6000);
    image.onload = () => {
      window.clearTimeout(timer);
      resolve(image);
    };
    image.onerror = () => {
      window.clearTimeout(timer);
      reject(new Error('image failed'));
    };
    image.src = url;
  });
}

function mediaAnalysisOf(read: ScreenshotRead): MediaAnalysis {
  return {
    kind: read.kind === 'video-frame' ? 'video' : 'image',
    name: read.name,
    width: read.width,
    height: read.height,
    orientation: read.orientation,
    aspect: read.aspect,
    duration: null,
    brightness: read.brightness,
    saturation: read.saturation,
    contrast: read.contrast,
    motion: null,
    colors: read.colors,
    palette: read.palette,
    hints: read.hints,
    readable: read.readable,
  };
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
): void {
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  scale: number,
) {
  const fontSize = Math.max(12, Math.round(18 * scale));
  ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
  const clean = text.length > 44 ? `${text.slice(0, 43)}…` : text;
  const metrics = ctx.measureText(clean);
  const padX = Math.round(8 * scale);
  const padY = Math.round(5 * scale);
  const w = Math.min(ctx.canvas.width * 0.72, metrics.width + padX * 2);
  const h = fontSize + padY * 2;
  const left = Math.max(4, Math.min(ctx.canvas.width - w - 4, x));
  const top = Math.max(4, Math.min(ctx.canvas.height - h - 4, y));
  ctx.fillStyle = 'rgba(3, 7, 14, 0.86)';
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1, 1.5 * scale);
  const r = Math.round(7 * scale);
  roundRectPath(ctx, left, top, w, h, r);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#f8fafc';
  ctx.textBaseline = 'middle';
  ctx.fillText(clean, left + padX, top + h / 2 + 1);
}

export async function renderAnnotatedPng(
  read: ScreenshotRead,
  annotations: Annotation[],
): Promise<Blob> {
  const image = await loadImage(read.previewUrl);
  const width = image.naturalWidth || read.width;
  const height = image.naturalHeight || read.height;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas unavailable');
  ctx.drawImage(image, 0, 0, width, height);
  const scale = Math.max(0.6, Math.min(2.2, Math.min(width, height) / 900));

  for (const annotation of annotations) {
    ctx.lineWidth = Math.max(2, Math.round(3.5 * scale));
    ctx.strokeStyle = annotation.color;
    ctx.fillStyle = `${annotation.color}22`;
    ctx.setLineDash(annotation.dashed ? [Math.round(8 * scale), Math.round(6 * scale)] : []);
    if (annotation.box) {
      const x = annotation.box.x * width;
      const y = annotation.box.y * height;
      const w = annotation.box.w * width;
      const h = annotation.box.h * height;
      roundRectPath(ctx, x, y, w, h, Math.round(6 * scale));
      ctx.fill();
      ctx.stroke();
      const number = String(annotation.number);
      const badge = Math.max(18, Math.round(26 * scale));
      ctx.setLineDash([]);
      ctx.fillStyle = annotation.color;
      ctx.beginPath();
      ctx.arc(x + badge * 0.45, y + badge * 0.45, badge * 0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#03050a';
      ctx.font = `800 ${Math.round(13 * scale)}px "Plus Jakarta Sans", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(number, x + badge * 0.45, y + badge * 0.45 + 1);
      ctx.textAlign = 'start';
      drawLabel(
        ctx,
        `${annotation.number}. ${annotation.label}`,
        x + badge + 6,
        y - Math.round(6 * scale),
        annotation.color,
        scale,
      );
    }
    if (annotation.point && annotation.to) {
      const x1 = annotation.point.x * width;
      const y1 = annotation.point.y * height;
      const x2 = annotation.to.x * width;
      const y2 = annotation.to.y * height;
      ctx.setLineDash([Math.round(10 * scale), Math.round(7 * scale)]);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      const angle = Math.atan2(y2 - y1, x2 - x1);
      const head = Math.round(14 * scale);
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - head * Math.cos(angle - Math.PI / 6), y2 - head * Math.sin(angle - Math.PI / 6));
      ctx.lineTo(x2 - head * Math.cos(angle + Math.PI / 6), y2 - head * Math.sin(angle + Math.PI / 6));
      ctx.closePath();
      ctx.fillStyle = annotation.color;
      ctx.fill();
      drawLabel(ctx, `${annotation.number}. ${annotation.label}`, x2 - 40 * scale, y2 + 12 * scale, annotation.color, scale);
    }
  }
  ctx.setLineDash([]);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((value) => resolve(value), 'image/png'),
  );
  if (!blob) throw new Error('the annotated PNG could not be written');
  return blob;
}

export function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function exportName(read: ScreenshotRead, suffix: string): string {
  const base = read.name.replace(/\.[^.]+$/, '').replace(/[^\w.-]+/g, '-').slice(0, 60) || 'screenshot';
  return `${base}-${suffix}`;
}

export function annotatedPngName(read: ScreenshotRead): string {
  return exportName(read, 'annotated.png');
}

export function reportHtml(params: {
  read: ScreenshotRead | null;
  answer: CoachAnswer;
  annotations: Annotation[];
  game: GameRecord | null;
  t: Translator;
}): string {
  const { read, answer, annotations, game, t } = params;
  const analysis = read ? mediaAnalysisOf(read) : null;
  const sections = [
    ['What I See', answer.whatISee],
    ['Current Situation', [answer.currentSituation]],
    ['Your Objective', [answer.objective]],
    ['Problem', [answer.problem]],
    ['Recommended Action', [answer.recommendedAction]],
    ['Step-by-Step Guide', answer.steps],
    ['Important Warnings', answer.warnings],
    ['Alternative Strategy', [answer.alternative]],
    ['Evidence', answer.evidence],
  ] as Array<[string, string[]]>;
  const bodySections = sections
    .filter(([, lines]) => lines.some((line) => line && line.trim()))
    .map(
      ([title, lines]) =>
        `<section><h2>${esc(title)}</h2><ul>${lines
          .filter(Boolean)
          .map((line) => `<li>${esc(line)}</li>`)
          .join('')}</ul></section>`,
    )
    .join('');
  const annotationList = annotations
    .map(
      (annotation) =>
        `<li><b>${annotation.number}. ${esc(annotation.label)}</b> — ${esc(annotation.detail)} <em>(${annotation.evidence}, ${Math.round(annotation.confidence * 100)}%)</em></li>`,
    )
    .join('');
  const sources = answer.sources
    .map(
      (source) =>
        `<li><a href="${esc(source.url)}" rel="noreferrer noopener" target="_blank">${esc(source.title)}</a></li>`,
    )
    .join('');
  return `<!doctype html>
<html lang="${esc(answer.language)}" dir="${answer.language.startsWith('fa') || answer.language.startsWith('ar') ? 'rtl' : 'ltr'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>AIGAMERIA coach report — ${esc(answer.gameName || 'game')}</title>
<style>
body{margin:0;padding:24px;background:#04070d;color:#e8f1ff;font-family:"Plus Jakarta Sans",system-ui,sans-serif;line-height:1.6}
main{max-width:860px;margin:0 auto}
h1{font-size:24px;margin:0 0 6px}
h2{font-size:14px;letter-spacing:.08em;text-transform:uppercase;color:#7dd3fc;margin:22px 0 8px}
ul{margin:0;padding-inline-start:20px}
li{margin:4px 0}
.meta{color:#93a4bd;font-size:12px}
.source{font-size:12px;color:#93a4bd}
${MEDIA_INSIGHTS_CSS}
</style>
</head>
<body>
<main>
<h1>AIGAMERIA AI Game Coach</h1>
<p class="meta">${esc(game?.name || answer.gameName || 'Game not confirmed')} · ${esc(answer.source === 'multimodal' ? 'multimodal AI answer' : answer.source === 'live' ? 'live coach answer' : 'local reading')} · confidence ${esc(answer.confidence)}</p>
${analysis ? mediaInsightsHtml(analysis, t) : '<p class="meta">No screenshot was attached.</p>'}
${bodySections}
<section><h2>Annotated screenshot markers</h2>${annotationList ? `<ul>${annotationList}</ul>` : '<p class="meta">No annotation was tied to a reliable detection.</p>'}</section>
<section><h2>Sources</h2>${sources ? `<ul>${sources}</ul>` : '<p class="meta">No external source was returned.</p>'}</section>
<pre style="white-space:pre-wrap;font:12px/1.5 ui-monospace,monospace;color:#93a4bd">${esc(answerAsText(answer))}</pre>
</main>
</body>
</html>`;
}
