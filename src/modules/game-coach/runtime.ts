/**
 * Real-device runtime decisions (Mission 07C).
 *
 * Pure policy functions live here so they can be unit-tested without a
 * browser: hardware backend selection (WebGPU when a real adapter exists,
 * WASM CPU otherwise) and the schedule for the optional Sports detector.
 * The secondary detector is not run on every frame: it runs on the first
 * frame, after a scene change or profile change, when the primary output is
 * uncertain (neutral person, low confidence, missing expected class) and
 * periodically otherwise. Skipped frames keep the primary detections, and
 * the reason for every decision is exposed to the UI and benchmark.
 */
import type { GenreProfileKey, VisionDetection, VisionTrack } from './types';

export type ExecutionPreference = 'auto' | 'webgpu' | 'wasm';
export type ExecutionBackend = 'webgpu' | 'wasm';

export interface RuntimeCapabilities {
  webgpu: boolean;
  adapter: string;
  secureContext: boolean;
  threads: boolean;
  wasm: boolean;
  userAgent: string;
}

export interface ExecutionChoice {
  backend: ExecutionBackend;
  requested: ExecutionPreference;
  fallback: boolean;
  reason: string;
}

export const SECONDARY_MAX_GAP = 6;
export const SECONDARY_RELIABLE_CONFIDENCE = 0.55;

export function chooseExecutionBackend(
  preference: ExecutionPreference,
  capabilities: RuntimeCapabilities,
): ExecutionChoice {
  if (preference === 'wasm') {
    return {
      backend: 'wasm',
      requested: preference,
      fallback: false,
      reason: 'WASM CPU selected by the visitor',
    };
  }
  if (preference === 'webgpu') {
    if (capabilities.webgpu) {
      return {
        backend: 'webgpu',
        requested: preference,
        fallback: false,
        reason: `WebGPU selected by the visitor (${capabilities.adapter || 'adapter available'})`,
      };
    }
    return {
      backend: 'wasm',
      requested: preference,
      fallback: true,
      reason: 'WebGPU was requested but no adapter is available; using the WASM CPU fallback',
    };
  }
  if (capabilities.webgpu) {
    return {
      backend: 'webgpu',
      requested: preference,
      fallback: false,
      reason: `WebGPU adapter detected (${capabilities.adapter || 'available'}); using WebGPU`,
    };
  }
  return {
    backend: 'wasm',
    requested: preference,
    fallback: false,
    reason: 'No WebGPU adapter detected; using the WASM CPU runtime',
  };
}

/** Detects browser capabilities without assuming WebGPU is present everywhere. */
export async function detectRuntimeCapabilities(): Promise<RuntimeCapabilities> {
  const base: RuntimeCapabilities = {
    webgpu: false,
    adapter: '',
    secureContext: false,
    threads: false,
    wasm: false,
    userAgent: '',
  };
  if (typeof window === 'undefined') return base;
  base.userAgent = typeof navigator !== 'undefined' ? String(navigator.userAgent || '') : '';
  base.secureContext = Boolean((window as unknown as { isSecureContext?: boolean }).isSecureContext);
  base.threads = Boolean(
    typeof SharedArrayBuffer !== 'undefined' &&
      typeof crossOriginIsolated !== 'undefined' &&
      crossOriginIsolated,
  );
  base.wasm = typeof WebAssembly !== 'undefined' && typeof WebAssembly.instantiate === 'function';
  const gpu = (navigator as unknown as {
    gpu?: {
      requestAdapter?: (options?: Record<string, unknown>) => Promise<unknown | null>;
    };
  }).gpu;
  if (gpu && typeof gpu.requestAdapter === 'function') {
    try {
      const adapter = await Promise.race([
        gpu.requestAdapter(),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 2500)),
      ]);
      if (adapter) {
        base.webgpu = true;
        const info = (adapter as { info?: { vendor?: string; architecture?: string; description?: string } }).info;
        base.adapter = [info?.vendor, info?.architecture, info?.description]
          .filter(Boolean)
          .join(' ')
          .trim() || 'WebGPU adapter';
      }
    } catch {
      base.webgpu = false;
    }
  }
  return base;
}

/** Hides a broken WebGPU adapter while the WASM CPU fallback is initialised. */
export function disableWebGpuForFallback(): void {
  if (typeof navigator === 'undefined') return;
  try {
    Object.defineProperty(navigator, 'gpu', { configurable: true, value: undefined });
  } catch {
    // A read-only navigator keeps the wasm-only device option.
  }
}

export interface SecondaryScheduleInput {
  enabled: boolean;
  profile: GenreProfileKey;
  frameIndex: number;
  sceneChange: boolean;
  detections: VisionDetection[];
  tracks: VisionTrack[];
  lastSecondaryFrame: number;
  lastProfile: GenreProfileKey | '';
  expectedClasses: string[];
  reliableConfidence?: number;
  maxGap?: number;
}

export interface SecondaryScheduleDecision {
  run: boolean;
  reason: string;
  uncertainty: number;
}

export function decideSecondaryRun(input: SecondaryScheduleInput): SecondaryScheduleDecision {
  if (!input.enabled) {
    return { run: false, reason: 'secondary detector is disabled for this frame', uncertainty: 0 };
  }
  if (input.lastProfile && input.lastProfile !== input.profile) {
    return { run: true, reason: `genre profile changed to ${input.profile}; re-checking with the specialized detector`, uncertainty: 1 };
  }
  if (input.lastSecondaryFrame < 0 || input.frameIndex === 0) {
    return { run: true, reason: 'first frame: the specialized detector seeds the track state', uncertainty: 1 };
  }
  if (input.sceneChange) {
    return { run: true, reason: 'scene change detected; the specialized detector re-checks the new view', uncertainty: 1 };
  }
  const reliable = input.reliableConfidence ?? SECONDARY_RELIABLE_CONFIDENCE;
  const neutral = input.detections.filter(
    (detection) =>
      detection.confirmed !== false &&
      detection.className === 'person' &&
      String(detection.cocoClass || '').toLowerCase() === 'person',
  );
  if (neutral.length > 0) {
    return {
      run: true,
      reason: `neutral person detection without a ring class (${neutral.length}) may need the specialized detector; kept as a candidate, not discarded`,
      uncertainty: 0.8,
    };
  }
  const low = input.detections.filter(
    (detection) => detection.confirmed !== false && detection.confidence < reliable,
  );
  if (low.length > 0) {
    return {
      run: true,
      reason: `${low.length} low-confidence primary detection(s) below ${Math.round(reliable * 100)}% need corroboration; kept as candidates`,
      uncertainty: 0.7,
    };
  }
  const expected = input.expectedClasses.map((entry) => entry.toLowerCase());
  const present = new Set(
    input.detections
      .filter((detection) => detection.confirmed !== false)
      .map((detection) => String(detection.cocoClass || '').toLowerCase())
      .filter(Boolean),
  );
  const missing = expected.filter((entry) => !present.has(entry));
  if (expected.length > 0 && missing.length > 0) {
    return {
      run: true,
      reason: `expected specialized classes are missing or neutral in the primary output (${missing.join(', ')})`,
      uncertainty: 0.6,
    };
  }
  const gap = input.frameIndex - input.lastSecondaryFrame;
  const maxGap = Math.max(1, Math.round(input.maxGap ?? SECONDARY_MAX_GAP));
  if (gap >= maxGap) {
    return {
      run: true,
      reason: `periodic re-check after ${gap} frames (max gap ${maxGap})`,
      uncertainty: 0.3,
    };
  }
  const stable = input.tracks.filter(
    (track) => track.confirmed !== false && track.seenFrames >= 2,
  ).length;
  return {
    run: false,
    reason: `primary detections and ${stable} tracked object(s) are confident; specialized detector skipped and the track state is reused`,
    uncertainty: 0,
  };
}
