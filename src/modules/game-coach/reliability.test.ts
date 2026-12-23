import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_VISION_CONFIG,
  getVisionConfig,
  isReliableDetection,
  nonMaxSuppression,
  resetVisionConfig,
  setVisionConfig,
} from './vision';
import { applyFrameTracking, intersectionOverMin, rectIou } from './tracking';
import type { Rect, VisionClass, VisionDetection, VisionTrack } from './types';

const T0 = '2026-01-01T00:00:00.000Z';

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
    cocoClass: className === 'vehicle' ? 'car' : 'person',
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

test.after(() => {
  resetVisionConfig();
});

test('NMS removes an overlapping duplicate and keeps the higher confidence', () => {
  const box: Rect = { x: 0.3, y: 0.3, w: 0.2, h: 0.4 };
  const result = nonMaxSuppression([
    det('car', 'vehicle', box, 0.97, { cocoClass: 'car' }),
    det('truck', 'vehicle', { x: 0.31, y: 0.31, w: 0.2, h: 0.4 }, 0.405, { cocoClass: 'truck' }),
    det('bus', 'vehicle', { x: 0.8, y: 0.3, w: 0.2, h: 0.4 }, 0.964, { cocoClass: 'bus' }),
  ]);
  assert.equal(result.kept.length, 2);
  assert.equal(result.removed.length, 1);
  assert.equal(result.removed[0].cocoClass, 'truck');
  assert.ok(result.kept.some((entry) => entry.cocoClass === 'car'));
  assert.ok(result.kept.some((entry) => entry.cocoClass === 'bus'));
});

test('NMS prefers a ring-verified detection over an unverified overlapping one', () => {
  const box: Rect = { x: 0.3, y: 0.3, w: 0.2, h: 0.4 };
  const result = nonMaxSuppression([
    det('person', 'person', box, 0.9, { verified: false }),
    det('enemy', 'enemy', { x: 0.31, y: 0.3, w: 0.2, h: 0.4 }, 0.8, {
      verified: true,
      marker: 'enemy@0.95',
    }),
  ]);
  assert.equal(result.kept.length, 1);
  assert.equal(result.kept[0].className, 'enemy');
  assert.equal(result.removed[0].className, 'person');
});

test('NMS suppresses a nested box across classes and keeps distant boxes', () => {
  const big: Rect = { x: 0.2, y: 0.2, w: 0.4, h: 0.6 };
  const small: Rect = { x: 0.3, y: 0.3, w: 0.1, h: 0.15 };
  assert.ok(rectIou(big, small) < DEFAULT_VISION_CONFIG.nmsIou);
  assert.ok(intersectionOverMin(big, small) >= DEFAULT_VISION_CONFIG.nmsContainment);
  const result = nonMaxSuppression([
    det('table', 'environment-object', big, 0.4, { cocoClass: 'diningtable' }),
    det('bottle', 'health-item', small, 0.9, { cocoClass: 'bottle', verified: true }),
    det('cat', 'environment-object', { x: 0.75, y: 0.2, w: 0.2, h: 0.2 }, 0.5, {
      cocoClass: 'cat',
    }),
  ]);
  assert.equal(result.kept.length, 2);
  assert.equal(result.kept[0].className, 'health-item');
  assert.equal(result.removed.length, 1);
  assert.equal(result.removed[0].cocoClass, 'diningtable');
});

test('NMS IoU threshold is configurable and 1 disables suppression', () => {
  const a: Rect = { x: 0.3, y: 0.3, w: 0.2, h: 0.4 };
  const b: Rect = { x: 0.35, y: 0.3, w: 0.2, h: 0.4 };
  const entries = [
    det('a', 'enemy', a, 0.9, { verified: true }),
    det('b', 'enemy', b, 0.8, { verified: true }),
  ];
  const strict = nonMaxSuppression(entries, { iouThreshold: 0.9, containmentThreshold: 1 });
  assert.equal(strict.kept.length, 2);
  const loose = nonMaxSuppression(entries, { iouThreshold: 0.2, containmentThreshold: 1 });
  assert.equal(loose.kept.length, 1);
  const defaultResult = nonMaxSuppression(entries);
  assert.equal(defaultResult.kept.length, 1);
});

test('vision thresholds are configurable and reset to the defaults', () => {
  assert.equal(getVisionConfig().reliableConfidence, DEFAULT_VISION_CONFIG.reliableConfidence);
  const entry = det('enemy', 'enemy', { x: 0.3, y: 0.3, w: 0.2, h: 0.4 }, 0.7, { verified: true });
  assert.equal(isReliableDetection(entry), true);
  setVisionConfig({ reliableConfidence: 0.8 });
  assert.equal(getVisionConfig().reliableConfidence, 0.8);
  assert.equal(isReliableDetection(entry), false);
  setVisionConfig({ reliableConfidence: 5 });
  assert.equal(getVisionConfig().reliableConfidence, 1);
  resetVisionConfig();
  assert.equal(getVisionConfig().reliableConfidence, DEFAULT_VISION_CONFIG.reliableConfidence);
  assert.equal(isReliableDetection(entry), true);
  assert.equal(isReliableDetection({ ...entry, confirmed: false }), false);
});

test('one frame cannot create two tracks for overlapping detections of one object', () => {
  const box: Rect = { x: 0.3, y: 0.3, w: 0.2, h: 0.4 };
  const first = det('a', 'enemy', box, 0.92, { verified: true });
  const second = det('b', 'person', { x: 0.31, y: 0.3, w: 0.2, h: 0.4 }, 0.7);
  const update = applyFrameTracking({
    previousTracks: [],
    detections: [second, first],
    frameIndex: 0,
    timestamp: T0,
    frameDiff: 0,
  });
  assert.equal(update.tracks.length, 1);
  assert.equal(first.trackId, 'trk-1');
  assert.equal(second.trackId, null);
  assert.equal(second.confirmed, false);
  assert.ok(update.changes.filter((change) => change.kind === 'entered').length === 1);
});

test('a tentative later-frame detection is confirmed only when seen again, else dropped silently', () => {
  const a: Rect = { x: 0.1, y: 0.2, w: 0.2, h: 0.5 };
  const b: Rect = { x: 0.6, y: 0.2, w: 0.2, h: 0.5 };
  let state = applyFrameTracking({
    previousTracks: [],
    detections: [det('a0', 'enemy', a, 0.92, { verified: true })],
    frameIndex: 0,
    timestamp: T0,
    frameDiff: 0,
  });
  assert.equal(state.tracks[0].confirmed, true);

  const frame1 = [
    det('a1', 'enemy', a, 0.92, { verified: true }),
    det('b1', 'enemy', b, 0.9, { verified: true }),
  ];
  state = applyFrameTracking({
    previousTracks: state.tracks,
    detections: frame1,
    frameIndex: 1,
    timestamp: T0,
    frameDiff: 0.01,
  });
  assert.equal(frame1[0].confirmed, true);
  assert.equal(frame1[1].trackId, 'trk-2');
  assert.equal(frame1[1].confirmed, false);
  const tentative = state.tracks.find((track) => track.id === 'trk-2');
  assert.ok(tentative);
  assert.equal(tentative.confirmed, false);
  assert.equal(isReliableDetection({ ...frame1[1], trackId: 'trk-2' }), false);

  const dropped = applyFrameTracking({
    previousTracks: state.tracks,
    detections: [det('a2', 'enemy', a, 0.92, { verified: true })],
    frameIndex: 2,
    timestamp: T0,
    frameDiff: 0.01,
  });
  assert.ok(!dropped.tracks.some((track) => track.id === 'trk-2'));
  assert.ok(
    !dropped.changes.some(
      (change) => change.subject.includes('trk-2') && change.kind !== 'entered',
    ),
  );

  let confirmed = applyFrameTracking({
    previousTracks: [state.tracks.find((track) => track.id === 'trk-2') as VisionTrack],
    detections: [det('b2', 'enemy', b, 0.9, { verified: true })],
    frameIndex: 2,
    timestamp: T0,
    frameDiff: 0.01,
  });
  const b2 = confirmed.tracks.find((track) => track.id === 'trk-2');
  assert.ok(b2);
  assert.equal(b2.confirmed, true);
  assert.equal(b2.seenFrames, 2);
  confirmed = applyFrameTracking({
    previousTracks: confirmed.tracks,
    detections: [],
    frameIndex: 3,
    timestamp: T0,
    frameDiff: 0.01,
  });
  assert.equal(confirmed.tracks.find((track) => track.id === 'trk-2')?.state, 'lost');
});

test('an object that leaves and comes back re-acquires its exited track instead of a new id', () => {
  const box: Rect = { x: 0.4, y: 0.2, w: 0.2, h: 0.4 };
  let state = applyFrameTracking({
    previousTracks: [],
    detections: [det('v0', 'vehicle', box, 0.97, { cocoClass: 'bus' })],
    frameIndex: 0,
    timestamp: T0,
    frameDiff: 0,
  });
  state = applyFrameTracking({
    previousTracks: state.tracks,
    detections: [],
    frameIndex: 1,
    timestamp: T0,
    frameDiff: 0.05,
    regionDiff: () => 0.05,
  });
  assert.equal(state.tracks[0].state, 'lost');
  state = applyFrameTracking({
    previousTracks: state.tracks,
    detections: [],
    frameIndex: 2,
    timestamp: T0,
    frameDiff: 0.05,
    regionDiff: () => 0.05,
  });
  assert.equal(state.tracks[0].state, 'exited');
  const back = [det('v3', 'vehicle', box, 0.96, { cocoClass: 'bus' })];
  state = applyFrameTracking({
    previousTracks: state.tracks,
    detections: back,
    frameIndex: 3,
    timestamp: T0,
    frameDiff: 0.05,
  });
  assert.equal(back[0].trackId, 'trk-1');
  assert.equal(state.tracks.length, 1);
  assert.equal(state.tracks[0].state, 'active');
  assert.ok(
    state.changes.some(
      (change) => change.kind === 'entered' && change.subject.includes('trk-1') && change.detail.includes('re-acquired'),
    ),
  );
  assert.equal(state.changes.some((change) => change.kind === 'entered' && change.subject.includes('trk-2')), false);
});
