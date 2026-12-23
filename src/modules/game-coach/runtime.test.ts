import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chooseExecutionBackend,
  decideSecondaryRun,
  SECONDARY_MAX_GAP,
  type RuntimeCapabilities,
} from './runtime';
import type { Rect, VisionClass, VisionDetection, VisionTrack } from './types';

const T0 = '2026-01-01T00:00:00.000Z';

function caps(overrides: Partial<RuntimeCapabilities> = {}): RuntimeCapabilities {
  return {
    webgpu: false,
    adapter: '',
    secureContext: true,
    threads: true,
    wasm: true,
    userAgent: 'test',
    ...overrides,
  };
}

function det(
  id: string,
  className: VisionClass,
  box: Rect,
  confidence: number,
  extra: Partial<VisionDetection> = {},
): VisionDetection {
  return {
    id,
    className,
    cocoClass: className === 'objective' ? 'sports ball' : 'person',
    box,
    confidence,
    timestamp: T0,
    trackId: null,
    source: 'model',
    model: 'rtdetr-v2-r18vd-int8',
    visibility: 'visible',
    frameIndex: 0,
    verified: false,
    ...extra,
  };
}

function track(id: string, className: VisionClass, frames: number): VisionTrack {
  const box = { x: 0.2, y: 0.2, w: 0.2, h: 0.4 };
  return {
    id,
    className,
    firstFrame: 0,
    lastFrame: frames - 1,
    frames: Array.from({ length: frames }, (_, frame) => ({
      frame,
      box,
      confidence: 0.9,
      timestamp: T0,
    })),
    state: 'active',
    missed: 0,
    seenFrames: frames,
    continuity: 1,
    displacement: 0.02,
    movement: frames >= 2 ? { dx: 0.02, dy: 0, speed: 0.02 } : null,
    confirmed: frames >= 2,
  };
}

test('the execution backend is chosen safely: WebGPU only with an adapter, WASM otherwise', () => {
  const noGpu = chooseExecutionBackend('auto', caps());
  assert.equal(noGpu.backend, 'wasm');
  assert.equal(noGpu.fallback, false);
  assert.ok(noGpu.reason.includes('WASM'));

  const gpu = chooseExecutionBackend('auto', caps({ webgpu: true, adapter: 'NVIDIA Test' }));
  assert.equal(gpu.backend, 'webgpu');
  assert.equal(gpu.fallback, false);
  assert.ok(gpu.reason.includes('NVIDIA Test'));

  const forcedGpuMissing = chooseExecutionBackend('webgpu', caps());
  assert.equal(forcedGpuMissing.backend, 'wasm');
  assert.equal(forcedGpuMissing.fallback, true);
  assert.ok(forcedGpuMissing.reason.includes('fallback'));

  const forcedWasm = chooseExecutionBackend('wasm', caps({ webgpu: true, adapter: 'GPU' }));
  assert.equal(forcedWasm.backend, 'wasm');
  assert.equal(forcedWasm.fallback, false);
});

test('the secondary Sports detector runs first, on uncertainty, scene/profile changes and periodically, not every frame', () => {
  const stable = [det('d1', 'teammate', { x: 0.2, y: 0.2, w: 0.2, h: 0.4 }, 0.9), det('d2', 'objective', { x: 0.5, y: 0.3, w: 0.1, h: 0.1 }, 0.9)];
  const base = {
    enabled: true,
    profile: 'sports' as const,
    frameIndex: 3,
    sceneChange: false,
    detections: stable,
    tracks: [track('trk-1', 'teammate', 3), track('trk-2', 'objective', 3)],
    lastSecondaryFrame: 2,
    lastProfile: 'sports' as const,
    expectedClasses: ['sports ball', 'person'],
  };

  const first = decideSecondaryRun({ ...base, frameIndex: 0, lastSecondaryFrame: -1, lastProfile: '' });
  assert.equal(first.run, true);
  assert.ok(first.reason.includes('first frame'));

  const scene = decideSecondaryRun({ ...base, sceneChange: true });
  assert.equal(scene.run, true);
  assert.ok(scene.reason.includes('scene change'));

  const switched = decideSecondaryRun({ ...base, lastProfile: 'racing' });
  assert.equal(switched.run, true);
  assert.ok(switched.reason.includes('profile changed'));

  const neutral = decideSecondaryRun({
    ...base,
    detections: [det('p1', 'person', { x: 0.2, y: 0.2, w: 0.2, h: 0.4 }, 0.9)],
  });
  assert.equal(neutral.run, true);
  assert.ok(neutral.reason.includes('neutral person'));
  assert.ok(neutral.reason.includes('not discarded'));

  const low = decideSecondaryRun({
    ...base,
    detections: [det('p1', 'teammate', { x: 0.2, y: 0.2, w: 0.2, h: 0.4 }, 0.4)],
  });
  assert.equal(low.run, true);
  assert.ok(low.reason.includes('low-confidence'));

  const missing = decideSecondaryRun({
    ...base,
    detections: [det('v1', 'vehicle', { x: 0.2, y: 0.2, w: 0.2, h: 0.4 }, 0.9)],
  });
  assert.equal(missing.run, true);
  assert.ok(missing.reason.includes('expected specialized classes'));

  const skip = decideSecondaryRun(base);
  assert.equal(skip.run, false);
  assert.ok(skip.reason.includes('tracked object'));
  assert.ok(skip.reason.includes('reused'));

  const periodic = decideSecondaryRun({
    ...base,
    frameIndex: 2 + SECONDARY_MAX_GAP,
    lastSecondaryFrame: 2,
  });
  assert.equal(periodic.run, true);
  assert.ok(periodic.reason.includes('periodic'));

  const disabled = decideSecondaryRun({ ...base, enabled: false });
  assert.equal(disabled.run, false);
  assert.ok(disabled.reason.includes('disabled'));
});
