/**
 * Preparing a real uploaded image or video for the multimodal provider.
 *
 * Images are decoded and bounded to a readable size (HUD text stays legible).
 * Videos use native video input when the caller asks for it and the file is
 * under the provider's size cap; otherwise a small number of frames are
 * sampled in chronological order, each carrying its timestamp.
 */
import { mediaKindOf } from '../../coach-academy/media';
import { supportsNativeVideo } from './config';
import { MultimodalError, type MultimodalConfig, type MultimodalFrame, type VisualInput } from './types';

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

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('file could not be read'));
    reader.readAsDataURL(file);
  });
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const timer = window.setTimeout(() => reject(new Error('image timeout')), 8000);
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

function loadVideo(url: string): Promise<HTMLVideoElement> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    const metadata = waitMedia(video, 'loadedmetadata', 7000);
    const data = waitMedia(video, 'loadeddata', 7000).catch(() => undefined);
    const timer = window.setTimeout(() => reject(new Error('video timeout')), 12000);
    video.src = url;
    video.load();
    metadata
      .then(() => data)
      .then(() => {
        window.clearTimeout(timer);
        resolve(video);
      })
      .catch((error) => {
        window.clearTimeout(timer);
        reject(error);
      });
  });
}

function drawBounded(
  source: CanvasImageSource,
  width: number,
  height: number,
  maxSide: number,
  quality: number,
): string {
  const scale = Math.min(1, maxSide / Math.max(width || 1, height || 1));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(2, Math.round((width || 1) * scale));
  canvas.height = Math.max(2, Math.round((height || 1) * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas unavailable');
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', quality);
}

function sampleTimestamps(duration: number, maxFrames: number): number[] {
  if (!Number.isFinite(duration) || duration <= 0.4) return [0];
  const count = Math.max(2, Math.min(maxFrames, Math.ceil(duration / 2.5)));
  if (count <= 1) return [0];
  const times: number[] = [];
  for (let index = 0; index < count; index += 1) {
    const ratio = 0.06 + (0.88 * index) / (count - 1);
    const time = Math.min(Math.max(0, duration - 0.05), duration * ratio);
    if (!times.length || time > times[times.length - 1] + 0.01) times.push(time);
  }
  return times.length ? times : [0];
}

export async function prepareVisualInput(
  file: File,
  options: {
    config?: Partial<MultimodalConfig>;
    preferNativeVideo?: boolean;
    provider?: string;
    model?: string;
  } = {},
): Promise<VisualInput> {
  if (typeof document === 'undefined') {
    throw new MultimodalError('Visual input preparation needs a browser document.', 'environment');
  }
  const kind = mediaKindOf(file);
  if (!kind) throw new MultimodalError(`Unsupported media type: ${file.type || file.name}`, 'invalid_media');
  const maxImageSide = options.config?.maxImageSide || 1600;
  const maxFrames = options.config?.maxFrames || 6;
  const maxVideoFrameSide = options.config?.maxVideoFrameSide || 1024;
  const maxNativeVideoBytes = options.config?.maxNativeVideoBytes || 12 * 1024 * 1024;
  const url = URL.createObjectURL(file);
  try {
    if (kind === 'image') {
      const image = await loadImage(url);
      const width = image.naturalWidth || image.width;
      const height = image.naturalHeight || image.height;
      const dataUrl = drawBounded(image, width, height, maxImageSide, 0.9);
      return {
        kind: 'image',
        name: file.name,
        mimeType: 'image/jpeg',
        dataUrl,
        width,
        height,
        sizeBytes: file.size,
        preparedBy: 'browser',
      };
    }

    const video = await loadVideo(url);
    const width = video.videoWidth || 0;
    const height = video.videoHeight || 0;
    const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
    const wantsNative =
      Boolean(options.preferNativeVideo) &&
      file.size <= maxNativeVideoBytes &&
      /^video\/(mp4|webm|quicktime|x-m4v|ogg)$/i.test(file.type || '');
    if (wantsNative) {
      const provider = options.provider || '';
      const model = options.model || '';
      if (!provider || supportsNativeVideo(provider, model)) {
        const dataUrl = await readAsDataUrl(file);
        if (dataUrl.length > 64) {
          return {
            kind: 'video',
            name: file.name,
            mimeType: file.type || 'video/mp4',
            dataUrl,
            nativeVideo: true,
            width,
            height,
            durationSec: duration || undefined,
            sizeBytes: file.size,
            preparedBy: 'browser',
          };
        }
      }
    }

    const frames: MultimodalFrame[] = [];
    for (const time of sampleTimestamps(duration, maxFrames)) {
      if (time > 0 && duration > 0) {
        try {
          const seeked = waitMedia(video, 'seeked', 2500);
          video.currentTime = time;
          await seeked;
        } catch {
          continue;
        }
      }
      try {
        const dataUrl = drawBounded(video, width, height, maxVideoFrameSide, 0.85);
        frames.push({
          dataUrl,
          timestampSec: Number(time.toFixed(2)),
          label: `frame ${frames.length + 1}`,
        });
      } catch {
        // A frame that cannot be drawn is skipped; the rest keep their order.
      }
    }
    if (!frames.length) {
      throw new MultimodalError('No video frame could be decoded from the uploaded file.', 'invalid_media');
    }
    frames.sort((a, b) => (a.timestampSec || 0) - (b.timestampSec || 0));
    return {
      kind: 'video',
      name: file.name,
      mimeType: 'image/jpeg',
      frames,
      nativeVideo: false,
      width,
      height,
      durationSec: duration || undefined,
      sizeBytes: file.size,
      preparedBy: 'browser',
    };
  } catch (error) {
    if (error instanceof MultimodalError) throw error;
    throw new MultimodalError(
      `Could not prepare the uploaded ${kind}: ${String((error as Error)?.message || error)}`,
      'invalid_media',
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}
