/**
 * On-device OCR for a screenshot.
 *
 * The browser's own TextDetector is tried first (no download). If this
 * browser has none, Tesseract.js is loaded on demand from jsDelivr and reads
 * the same canvas. When neither can read the image, the result says
 * `status: 'unavailable'` and no text is ever invented.
 */
import type { OcrLine, OcrOutcome, Rect } from './types';

const TESSERACT_VERSION = '5.1.1';
const TESSERACT_SCRIPT = `https://cdn.jsdelivr.net/npm/tesseract.js@${TESSERACT_VERSION}/dist/tesseract.min.js`;

const LANGUAGE_CODES: Record<string, string> = {
  en: 'eng',
  fa: 'fas',
  ar: 'ara',
  de: 'deu',
  fr: 'fra',
  es: 'spa',
  it: 'ita',
  pt: 'por',
  ru: 'rus',
  tr: 'tur',
  zh: 'chi_sim',
  ja: 'jpn',
  ko: 'kor',
  hi: 'hin',
};

interface NativeTextDetector {
  detect: (
    source: CanvasImageSource,
  ) => Promise<Array<{ rawText?: string; boundingBox?: DOMRectReadOnly }>>;
}

interface TesseractLine {
  text?: string;
  confidence?: number;
  bbox?: { x0: number; y0: number; x1: number; y1: number };
}

interface TesseractWorker {
  recognize: (image: HTMLCanvasElement) => Promise<{
    data: { text?: string; lines?: TesseractLine[]; confidence?: number };
  }>;
  terminate: () => Promise<unknown>;
}

interface TesseractGlobal {
  createWorker: (
    languages?: string,
    oem?: number,
    options?: Record<string, unknown>,
  ) => Promise<TesseractWorker>;
}

function tesseractWindow(): { Tesseract?: TesseractGlobal } {
  return window as unknown as { Tesseract?: TesseractGlobal };
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function cleanText(value: unknown): string {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .replace(/[|¦]/g, ' ')
    .trim();
}

function boxFromPixels(
  x: number,
  y: number,
  w: number,
  h: number,
  width: number,
  height: number,
): Rect {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const left = clamp01(x / safeW);
  const top = clamp01(y / safeH);
  const right = clamp01((x + w) / safeW);
  const bottom = clamp01((y + h) / safeH);
  return {
    x: Number(left.toFixed(4)),
    y: Number(top.toFixed(4)),
    w: Number(Math.max(0, right - left).toFixed(4)),
    h: Number(Math.max(0, bottom - top).toFixed(4)),
  };
}

function dedupeLines(lines: OcrLine[]): OcrLine[] {
  const out: OcrLine[] = [];
  for (const line of lines) {
    if (!line.text) continue;
    const duplicate = out.find((existing) => {
      if (existing.text.toLowerCase() !== line.text.toLowerCase()) return false;
      if (!existing.box || !line.box) return true;
      const overlap =
        Math.max(0, Math.min(existing.box.x + existing.box.w, line.box.x + line.box.w) - Math.max(existing.box.x, line.box.x)) *
        Math.max(0, Math.min(existing.box.y + existing.box.h, line.box.y + line.box.h) - Math.max(existing.box.y, line.box.y));
      const area = Math.max(0.0001, existing.box.w * existing.box.h);
      return overlap / area > 0.5;
    });
    if (!duplicate) out.push(line);
  }
  return out.slice(0, 60);
}

let tesseractPromise: Promise<TesseractGlobal | null> | null = null;

function loadScript(src: string, timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof document === 'undefined') {
      reject(new Error('no document'));
      return;
    }
    const existing = document.querySelector<HTMLScriptElement>(`script[data-coach-ocr="${src}"]`);
    if (existing) {
      if (existing.dataset.loaded === 'true') resolve();
      else {
        existing.addEventListener('load', () => resolve(), { once: true });
        existing.addEventListener('error', () => reject(new Error('OCR script failed')), { once: true });
      }
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.dataset.coachOcr = src;
    const timer = window.setTimeout(() => reject(new Error('OCR script timed out')), timeoutMs);
    script.onload = () => {
      window.clearTimeout(timer);
      script.dataset.loaded = 'true';
      resolve();
    };
    script.onerror = () => {
      window.clearTimeout(timer);
      reject(new Error('OCR script failed'));
    };
    document.head.appendChild(script);
  });
}

async function loadTesseract(): Promise<TesseractGlobal | null> {
  if (typeof window === 'undefined') return null;
  if (tesseractWindow().Tesseract) return tesseractWindow().Tesseract || null;
  if (!tesseractPromise) {
    tesseractPromise = (async () => {
      await loadScript(TESSERACT_SCRIPT, 9000);
      return tesseractWindow().Tesseract || null;
    })().catch(() => null);
  }
  return tesseractPromise;
}

async function nativeOcr(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
): Promise<OcrLine[]> {
  const Detector = (
    window as unknown as { TextDetector?: new () => NativeTextDetector }
  ).TextDetector;
  if (!Detector) return [];
  const detector = new Detector();
  const found = await detector.detect(canvas);
  const lines: OcrLine[] = [];
  for (const entry of found || []) {
    const text = cleanText(entry.rawText);
    if (!text) continue;
    const box = entry.boundingBox
      ? boxFromPixels(
          entry.boundingBox.x,
          entry.boundingBox.y,
          entry.boundingBox.width,
          entry.boundingBox.height,
          width,
          height,
        )
      : null;
    lines.push({
      id: `native-${lines.length + 1}`,
      text: text.slice(0, 200),
      confidence: 0.72,
      box,
    });
  }
  return dedupeLines(lines);
}

function timed(ms: number): Promise<null> {
  return new Promise((resolve) => {
    window.setTimeout(() => resolve(null), ms);
  });
}

const ocrBuffers: {
  canvas: HTMLCanvasElement | null;
  ctx: CanvasRenderingContext2D | null;
  imageData: ImageData | null;
  width: number;
  height: number;
} = { canvas: null, ctx: null, imageData: null, width: 0, height: 0 };

/**
 * Tesseract's own binarisation can drop coloured HUD text (a green goal line
 * on a dark background falls below the threshold set by a white title). This
 * makes a copy with bright text black and the dark HUD background white, so
 * every HUD colour reaches the OCR at full contrast. The layout, sizes and
 * therefore the boxes are unchanged; the original canvas is not modified.
 * The copy canvas and its ImageData are reused across frames (Mission 07C)
 * so a per-frame canvas allocation is avoided.
 */
function prepareForOcr(canvas: HTMLCanvasElement): HTMLCanvasElement {
  try {
    const width = canvas.width;
    const height = canvas.height;
    if (!width || !height) return canvas;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return canvas;
    const image = ctx.getImageData(0, 0, width, height);
    const data = image.data;
    if (
      !ocrBuffers.canvas ||
      !ocrBuffers.ctx ||
      !ocrBuffers.imageData ||
      ocrBuffers.width !== width ||
      ocrBuffers.height !== height
    ) {
      const copy = document.createElement('canvas');
      copy.width = width;
      copy.height = height;
      const target = copy.getContext('2d');
      if (!target) return canvas;
      ocrBuffers.canvas = copy;
      ocrBuffers.ctx = target;
      ocrBuffers.imageData = target.createImageData(width, height);
      ocrBuffers.width = width;
      ocrBuffers.height = height;
    }
    const out = ocrBuffers.imageData;
    const result = out.data;
    for (let i = 0; i + 3 < data.length; i += 4) {
      const luma = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      const value = luma >= 80 ? 0 : 255;
      result[i] = value;
      result[i + 1] = value;
      result[i + 2] = value;
      result[i + 3] = 255;
    }
    ocrBuffers.ctx.putImageData(out, 0, 0);
    return ocrBuffers.canvas;
  } catch {
    return canvas;
  }
}

export function resetOcrBuffers(): void {
  ocrBuffers.canvas = null;
  ocrBuffers.ctx = null;
  ocrBuffers.imageData = null;
  ocrBuffers.width = 0;
  ocrBuffers.height = 0;
}

async function tesseractOcr(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  language: string,
): Promise<OcrLine[]> {
  const tesseract = await loadTesseract();
  if (!tesseract || typeof tesseract.createWorker !== 'function') return [];
  const prepared = prepareForOcr(canvas);
  const base = String(language || 'en').toLowerCase().split(/[-_]/)[0];
  const preferred = LANGUAGE_CODES[base] || 'eng';
  const attempts = preferred === 'eng' ? ['eng'] : ['eng', preferred];
  let lastError = '';
  for (const code of attempts) {
    let worker: TesseractWorker | null = null;
    try {
      let pending: Promise<TesseractWorker> | null = null;
      worker = await Promise.race([
        (pending = tesseract.createWorker(code)).catch((error) => {
          lastError = error instanceof Error ? error.message : String(error);
          return null;
        }),
        timed(6000),
      ]);
      if (!worker) {
        // A worker that finishes its load after the wait is stopped at once.
        if (pending) {
          void pending
            .then((late) => {
              if (late) return late.terminate();
              return null;
            })
            .catch(() => undefined);
        }
        continue;
      }
      const activeWorker = worker;
      let stopped = false;
      const stopLate = () => {
        if (stopped) return;
        stopped = true;
        void activeWorker.terminate().catch(() => undefined);
      };
      let result: Awaited<ReturnType<TesseractWorker['recognize']>> | null = null;
      try {
        result = await Promise.race([
          activeWorker.recognize(prepared),
          new Promise<null>((resolve) => {
            window.setTimeout(() => {
              stopLate();
              resolve(null);
            }, 8000);
          }),
        ]);
      } catch (error) {
        lastError = error instanceof Error ? error.message : String(error);
        result = null;
      }
      if (!result) {
        stopLate();
        continue;
      }
      const rawLines = Array.isArray(result.data.lines) ? result.data.lines : [];
      const lines: OcrLine[] = [];
      for (const line of rawLines) {
        const text = cleanText(line.text);
        if (!text) continue;
        const confidence = clamp01(Number(line.confidence ?? result.data.confidence ?? 0) / 100);
        if (confidence < 0.12) continue;
        const box =
          line.bbox && Number.isFinite(line.bbox.x0)
            ? boxFromPixels(
                line.bbox.x0,
                line.bbox.y0,
                line.bbox.x1 - line.bbox.x0,
                line.bbox.y1 - line.bbox.y0,
                width,
                height,
              )
            : null;
        lines.push({
          id: `tess-${lines.length + 1}`,
          text: text.slice(0, 200),
          confidence: Number(confidence.toFixed(2)),
          box,
        });
      }
      if (lines.length > 0) return dedupeLines(lines);
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    } finally {
      if (worker) {
        try {
          await Promise.race([worker.terminate(), timed(1500)]);
        } catch {
          // A worker that cannot stop is left to the browser to clear.
        }
      }
    }
  }
  if (lastError) throw new Error(lastError);
  return [];
}

export async function runOcr(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  language: string,
): Promise<OcrOutcome> {
  if (!width || !height) {
    return { status: 'unavailable', engine: 'none', lines: [], error: 'The image has no pixels.' };
  }
  try {
    const nativeLines = await Promise.race([
      nativeOcr(canvas, width, height),
      new Promise<OcrLine[]>((resolve) => {
        window.setTimeout(() => resolve([]), 2_500);
      }),
    ]);
    if (nativeLines.length > 0) {
      return { status: 'native', engine: 'browser TextDetector', lines: nativeLines };
    }
  } catch {
    // A browser without a usable TextDetector falls through to Tesseract.
  }
  try {
    const engine = await loadTesseract();
    if (!engine) {
      return {
        status: 'unavailable',
        engine: 'none',
        lines: [],
        error: 'Neither the browser TextDetector nor Tesseract could be loaded.',
      };
    }
    const lines = await Promise.race([
      tesseractOcr(canvas, width, height, language),
      new Promise<OcrLine[]>((resolve) => {
        window.setTimeout(() => resolve([]), 16_000);
      }),
    ]);
    return {
      status: lines.length > 0 ? 'tesseract' : 'unavailable',
      engine: 'Tesseract.js',
      lines,
      error:
        lines.length > 0
          ? undefined
          : 'OCR did not finish in time or read no text from this image.',
    };
  } catch (error) {
    return {
      status: 'unavailable',
      engine: 'Tesseract.js',
      lines: [],
      error: error instanceof Error ? error.message : 'OCR failed.',
    };
  }
}
