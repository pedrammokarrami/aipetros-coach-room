/**
 * Reads a screenshot before anything is answered.
 *
 * The original file stays untouched for display and export. A capped copy is
 * drawn only for measurement: pixel reading on a small canvas, OCR on a
 * readable but bounded canvas. Every detection is mapped back to normalised
 * coordinates of the original image.
 */
import { analyzeMediaFile, mediaKindOf, type MediaAnalysis, type MediaHint } from '../coach-academy/media';
import { buildPalette } from '../coach-academy/media';
import type { Palette } from '../coach-academy/maker/core';
import { runOcr } from './ocr';
import { analyzePixels, candidateDetections } from './pixel-analysis';
import { keywordsOf, objectiveLineOf, ocrDetections } from './signals';
import type { Detection, GameRecord, ScreenshotRead } from './types';

export const FALLBACK_PALETTE: Palette = {
  bg: '#03050a',
  surface: '#0b1220',
  surface2: '#121c2c',
  ink: '#e8f1ff',
  muted: '#93a4bd',
  accent: '#38bdf8',
  accent2: '#7dd3fc',
  line: '#1e3a5f',
};

const MAX_ANALYSIS_SIDE = 1600;
const PIXEL_SIDE = 280;

const HINT_LABELS: Record<string, string> = {
  field: 'Green field or outdoor arena',
  menu: 'Menu or HUD on screen',
  fast: 'Fast action',
  still: 'Still scene',
  portrait: 'Portrait frame',
  landscape: 'Wide frame',
};

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function canDecodeImage(file: File): boolean {
  const kind = mediaKindOf(file);
  return kind === 'image' || kind === 'video';
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const timer = window.setTimeout(() => reject(new Error('image timeout')), 7000);
    image.onload = () => {
      window.clearTimeout(timer);
      resolve(image);
    };
    image.onerror = () => {
      window.clearTimeout(timer);
      reject(new Error('image could not be decoded'));
    };
    image.decoding = 'async';
    image.src = url;
  });
}

function waitEvent(target: HTMLVideoElement, name: string, ms: number): Promise<void> {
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
      target.removeEventListener(name, ok);
      target.removeEventListener('error', bad);
    }
    target.addEventListener(name, ok, { once: true });
    target.addEventListener('error', bad, { once: true });
  });
}

async function firstVideoFrame(file: File): Promise<{ file: File; width: number; height: number }> {
  const url = URL.createObjectURL(file);
  try {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    const metadata = waitEvent(video, 'loadedmetadata', 5000);
    video.src = url;
    video.load();
    await metadata;
    const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
    const wanted = duration > 0.4 ? Math.min(duration - 0.05, Math.max(0.1, duration * 0.1)) : 0;
    if (wanted > 0) {
      try {
        const seeked = waitEvent(video, 'seeked', 3500);
        video.currentTime = wanted;
        await seeked;
      } catch {
        // The first decoded frame is still used; a seek that fails is not invented.
      }
    }
    const width = video.videoWidth || 1280;
    const height = video.videoHeight || 720;
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, MAX_ANALYSIS_SIDE / Math.max(width, height));
    canvas.width = Math.max(2, Math.round(width * scale));
    canvas.height = Math.max(2, Math.round(height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas unavailable');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((value) => resolve(value), 'image/jpeg', 0.95),
    );
    if (!blob) throw new Error('video frame could not be written');
    return {
      file: new File([blob], `frame-${file.name.replace(/\.[^.]+$/, '')}.jpg`, { type: 'image/jpeg' }),
      width,
      height,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function drawAnalysisCanvas(
  source: HTMLImageElement | HTMLCanvasElement,
  width: number,
  height: number,
  maxSide: number,
): HTMLCanvasElement {
  const scale = Math.min(1, maxSide / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(2, Math.round(width * scale));
  canvas.height = Math.max(2, Math.round(height * scale));
  const ctx = canvas.getContext('2d', { willReadFrequently: true } as CanvasRenderingContext2DSettings);
  if (!ctx) throw new Error('canvas unavailable');
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function detectionSort(a: Detection, b: Detection): number {
  const order: Record<string, number> = {
    objective: 0,
    minimap: 1,
    health: 2,
    ammo: 3,
    timer: 4,
    score: 5,
    hud: 6,
    prompt: 7,
    menu: 8,
    candidate: 9,
  };
  return (order[a.kind] ?? 9) - (order[b.kind] ?? 9) || b.confidence - a.confidence;
}

function overlapRatio(a: Detection, b: Detection): number {
  const left = Math.max(a.box.x, b.box.x);
  const top = Math.max(a.box.y, b.box.y);
  const right = Math.min(a.box.x + a.box.w, b.box.x + b.box.w);
  const bottom = Math.min(a.box.y + a.box.h, b.box.y + b.box.h);
  if (right <= left || bottom <= top) return 0;
  const overlap = (right - left) * (bottom - top);
  return overlap / Math.max(0.0001, Math.min(a.box.w * a.box.h, b.box.w * b.box.h));
}

function mergeDetections(ocr: Detection[], pixel: Detection[]): Detection[] {
  const kept: Detection[] = [...ocr];
  for (const candidate of pixel) {
    // A pixel region already explained by a real OCR box is not repeated as a
    // second, weaker marker on the same place.
    if (kept.some((entry) => entry.evidence === 'ocr' && overlapRatio(entry, candidate) > 0.72)) {
      continue;
    }
    kept.push(candidate);
  }
  return kept.sort(detectionSort).slice(0, 22);
}

function fallbackRead(
  file: File,
  previewUrl: string,
  reason: string,
): ScreenshotRead {
  return {
    id: `${Date.now()}-${file.name}`,
    name: file.name,
    kind: mediaKindOf(file) === 'video' ? 'video-frame' : 'image',
    width: 0,
    height: 0,
    aspect: 0,
    orientation: 'landscape',
    readable: false,
    brightness: 0,
    saturation: 0,
    contrast: 0,
    colors: [],
    palette: FALLBACK_PALETTE,
    hints: [],
    ocr: { status: 'not-run', engine: 'none', lines: [], error: reason },
    detections: [],
    hudCandidates: [],
    objectiveText: '',
    keywords: [],
    facts: [reason],
    previewUrl,
    createdAt: Date.now(),
  };
}

export interface ReadScreenshotOptions {
  language: string;
  game?: GameRecord | null;
  onStage?: (stage: 'pixels' | 'ocr' | 'detections') => void;
  signal?: AbortSignal;
}

/**
 * Reads an image file (or a video's first frame) end to end. Nothing here
 * fabricates a detection: an image that cannot be decoded comes back
 * `readable: false` with the reason.
 */
export async function readScreenshotFile(
  file: File,
  options: ReadScreenshotOptions,
): Promise<ScreenshotRead> {
  const previewUrl = URL.createObjectURL(file);
  if (!canDecodeImage(file)) {
    return fallbackRead(file, previewUrl, 'Choose a screenshot (PNG, JPG, WebP) or a video file.');
  }
  const kind = mediaKindOf(file);
  try {
    options.onStage?.('pixels');
    let sourceFile: File = file;
    if (kind === 'video') {
      const frame = await firstVideoFrame(file);
      sourceFile = frame.file;
    }
    const analysisUrl = kind === 'video' ? URL.createObjectURL(sourceFile) : previewUrl;
    let image: HTMLImageElement | null = null;
    try {
      image = await loadImage(analysisUrl);
    } finally {
      // The frame URL is released once it is drawn; the preview URL is the
      // original file and belongs to this reading.
      if (kind === 'video') URL.revokeObjectURL(analysisUrl);
    }
    if (!image) throw new Error('The image could not be loaded.');
    const width = image.naturalWidth || image.width;
    const height = image.naturalHeight || image.height;
    if (!width || !height) throw new Error('The image has no dimensions.');

    const pixelCanvas = drawAnalysisCanvas(image, width, height, PIXEL_SIDE);
    const pixelCtx = pixelCanvas.getContext('2d', { willReadFrequently: true } as CanvasRenderingContext2DSettings);
    if (!pixelCtx) throw new Error('The browser could not read image pixels.');
    const imageData = pixelCtx.getImageData(0, 0, pixelCanvas.width, pixelCanvas.height);
    const pixelReport = analyzePixels(imageData.data, pixelCanvas.width, pixelCanvas.height);
    options.onStage?.('ocr');

    const analysisCanvas = drawAnalysisCanvas(image, width, height, MAX_ANALYSIS_SIDE);
    if (options.signal?.aborted) throw new Error('The reading was cancelled.');
    const ocr = await runOcr(analysisCanvas, width, height, options.language);
    options.onStage?.('detections');

    let media: MediaAnalysis | null = null;
    try {
      media = await analyzeMediaFile(sourceFile);
    } catch {
      media = null;
    }
    const mediaHints = media?.hints || [];
    const hintText = mediaHints.map((hint) => HINT_LABELS[hint] || hint).filter(Boolean);

    const ocrDetectionsList = ocrDetections(ocr.lines, options.game || null);
    const pixelDetections = candidateDetections(pixelReport);
    const detections = mergeDetections(ocrDetectionsList, pixelDetections);
    const colors = pixelReport.colors.slice(0, 5).map((color) => {
      const hex = (value: number) => value.toString(16).padStart(2, '0');
      return `#${hex(color.r)}${hex(color.g)}${hex(color.b)}`;
    });
    const palette = colors.length ? buildPalette(colors) : FALLBACK_PALETTE;
    const allFacts = [
      ...pixelReport.facts,
      ocr.status === 'unavailable'
        ? `OCR: ${ocr.error || 'no text could be read'}`
        : ocr.lines.length > 0
          ? `OCR read ${ocr.lines.length} text line${ocr.lines.length === 1 ? '' : 's'} (${ocr.engine}).`
          : 'OCR ran and read no text from this image.',
      detections.length > 0
        ? `${detections.length} visual element${detections.length === 1 ? '' : 's'} tied to OCR or pixel evidence.`
        : 'No objective, HUD or menu text was reliably detected; only the screen facts are reported.',
    ];
    if (hintText.length) allFacts.unshift(...hintText);

    return {
      id: `${Date.now()}-${file.name}`,
      name: file.name,
      kind: kind === 'video' ? 'video-frame' : 'image',
      width,
      height,
      aspect: Number((width / height).toFixed(3)),
      orientation: pixelReport.orientation,
      readable: pixelReport.readable,
      brightness: pixelReport.brightness,
      saturation: pixelReport.saturation,
      contrast: pixelReport.contrast,
      colors,
      palette,
      hints: mediaHints,
      ocr,
      detections,
      hudCandidates: pixelDetections,
      objectiveText: objectiveLineOf(ocr.lines, options.game || null),
      keywords: keywordsOf(ocr.lines, options.game || null),
      facts: allFacts,
      previewUrl,
      createdAt: Date.now(),
    };
  } catch (error) {
    return fallbackRead(
      file,
      previewUrl,
      error instanceof Error ? error.message : 'The screenshot could not be read on this device.',
    );
  }
}

export function releaseScreenshot(read: ScreenshotRead | null): void {
  if (!read) return;
  try {
    URL.revokeObjectURL(read.previewUrl);
  } catch {
    // An already released URL is harmless.
  }
}

/**
 * Re-reads the OCR words against a game that was chosen after the image
 * arrived. The pixel reading is untouched; only the word classification and
 * the facts it produces are rebuilt.
 */
export function reclassifyScreenshot(read: ScreenshotRead, game: GameRecord | null): ScreenshotRead {
  const ocrList = ocrDetections(read.ocr.lines, game);
  const detections = mergeDetections(ocrList, read.hudCandidates);
  const baseFacts = read.facts.filter(
    (fact) =>
      !fact.startsWith('OCR') &&
      !/visual element|No objective, HUD or menu/i.test(fact),
  );
  const ocrFact =
    read.ocr.status === 'unavailable'
      ? `OCR: ${read.ocr.error || 'no text could be read'}`
      : read.ocr.lines.length > 0
        ? `OCR read ${read.ocr.lines.length} text line${read.ocr.lines.length === 1 ? '' : 's'} (${read.ocr.engine}).`
        : 'OCR ran and read no text from this image.';
  const detectionFact =
    detections.length > 0
      ? `${detections.length} visual element${detections.length === 1 ? '' : 's'} tied to OCR or pixel evidence.`
      : 'No objective, HUD or menu text was reliably detected; only the screen facts are reported.';
  return {
    ...read,
    detections,
    objectiveText: objectiveLineOf(read.ocr.lines, game),
    keywords: keywordsOf(read.ocr.lines, game),
    facts: [...baseFacts, ocrFact, detectionFact],
  };
}

export { clamp01 };
