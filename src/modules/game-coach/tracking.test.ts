import test from 'node:test';
import assert from 'node:assert/strict';
import {
  REGION_DIFF_OCCLUDED,
  SCENE_CHANGE_DIFF,
  TRACK_MAX_MISSED,
  applyFrameTracking,
  centerDistance,
  classGroup,
  compatibleClasses,
  frameDifference,
  rectIou,
  regionDifference,
} from './tracking';
import type { Rect, VisionClass, VisionDetection } from './types';

const T0 = '2026-01-01T00:00:00.000Z';

function detection(
  id: string,
  className: VisionClass,
  box: Rect,
  frameIndex: number,
  confidence = 0.9,
): VisionDetection {
  return {
    id,
    className,
    cocoClass: className === 'person' || className === 'enemy' || className === 'player' ? 'person' : 'bottle',
    box,
    confidence,
    timestamp: T0,
    trackId: null,
    source: 'model',
    model: 'rtdetr-v2-r18vd-int8',
    visibility: 'visible',
    frameIndex,
    verified: false,
  };
}

test('a detection keeps one stable track id across three frames and records its movement', () => {
  const boxes: Rect[] = [
    { x: 0.1, y: 0.2, w: 0.2, h: 0.5 },
    { x: 0.14, y: 0.2, w: 0.2, h: 0.5 },
    { x: 0.2, y: 0.2, w: 0.2, h: 0.5 },
  ];
  let tracks = applyFrameTracking({
    previousTracks: [],
    detections: [detection('d0', 'enemy', boxes[0], 0)],
    frameIndex: 0,
    timestamp: T0,
    frameDiff: 0,
  });
  assert.equal(tracks.tracks.length, 1);
  assert.equal(tracks.tracks[0].id, 'trk-1');
  assert.equal(tracks.tracks[0].state, 'active');
  assert.equal(tracks.tracks[0].seenFrames, 1);
  assert.equal(tracks.changes[0].kind, 'entered');
  assert.ok(tracks.changes[0].subject.includes('trk-1'));

  const secondDetections = [detection('d1', 'enemy', boxes[1], 1)];
  tracks = applyFrameTracking({
    previousTracks: tracks.tracks,
    detections: secondDetections,
    frameIndex: 1,
    timestamp: T0,
    frameDiff: 0.02,
  });
  assert.equal(secondDetections[0].trackId, 'trk-1');
  assert.equal(secondDetections[0].verified, true);
  assert.equal(tracks.tracks.length, 1);
  assert.equal(tracks.tracks[0].seenFrames, 2);
  assert.ok(tracks.tracks[0].displacement >= 0.03);
  assert.ok(tracks.changes.some((change) => change.kind === 'moved'));

  const thirdDetections = [detection('d2', 'enemy', boxes[2], 2)];
  tracks = applyFrameTracking({
    previousTracks: tracks.tracks,
    detections: thirdDetections,
    frameIndex: 2,
    timestamp: T0,
    frameDiff: 0.02,
  });
  assert.equal(thirdDetections[0].trackId, 'trk-1');
  assert.equal(tracks.tracks.length, 1);
  assert.equal(tracks.tracks[0].seenFrames, 3);
  assert.ok(tracks.tracks[0].movement);
  assert.ok(tracks.tracks[0].displacement >= 0.09);
  assert.equal(tracks.tracks[0].state, 'active');
  assert.ok(tracks.changes.some((change) => change.kind === 'moved'));
});

test('a track that is no longer detected disappears, then exits, and a new object gets a new id', () => {
  const box: Rect = { x: 0.6, y: 0.2, w: 0.2, h: 0.5 };
  let state = applyFrameTracking({
    previousTracks: [],
    detections: [detection('d0', 'enemy', box, 0)],
    frameIndex: 0,
    timestamp: T0,
    frameDiff: 0,
  });
  assert.equal(state.tracks.length, 1);

  state = applyFrameTracking({
    previousTracks: state.tracks,
    detections: [],
    frameIndex: 1,
    timestamp: T0,
    frameDiff: 0,
    regionDiff: () => 0,
  });
  assert.equal(state.tracks[0].state, 'lost');
  assert.equal(state.tracks[0].missed, 1);
  assert.ok(state.changes.some((change) => change.kind === 'disappeared'));

  state = applyFrameTracking({
    previousTracks: state.tracks,
    detections: [],
    frameIndex: 2,
    timestamp: T0,
    frameDiff: 0,
    regionDiff: () => 0,
  });
  assert.equal(state.tracks[0].state, 'exited');
  assert.equal(state.tracks[0].missed, 2);
  assert.equal(state.tracks[0].seenFrames, 1);
  assert.ok(state.changes.some((change) => change.kind === 'exited'));
  assert.ok(state.tracks.some((track) => track.id === 'trk-1'));

  const fresh = [detection('d3', 'health-item', { x: 0.1, y: 0.1, w: 0.1, h: 0.2 }, 3)];
  const later = applyFrameTracking({
    previousTracks: state.tracks,
    detections: fresh,
    frameIndex: 3,
    timestamp: T0,
    frameDiff: 0,
  });
  assert.equal(fresh[0].trackId, 'trk-2');
  assert.equal(later.tracks.length, 2);
  assert.ok(later.changes.some((change) => change.subject.includes('trk-2')));
});

test('a missing detection whose box region changed is marked occluded, not exited', () => {
  const box: Rect = { x: 0.3, y: 0.3, w: 0.2, h: 0.4 };
  let state = applyFrameTracking({
    previousTracks: [],
    detections: [detection('d0', 'vehicle', box, 0)],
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
    regionDiff: () => REGION_DIFF_OCCLUDED + 0.1,
  });
  assert.equal(state.tracks[0].state, 'occluded');
  assert.equal(state.tracks[0].missed, 1);
  const occluded = state.changes.find((change) => change.kind === 'occluded');
  assert.ok(occluded);
  assert.ok(occluded.detail.includes('region diff'));
});

test('a big pixel difference between two frames is an environment change', () => {
  const state = applyFrameTracking({
    previousTracks: [],
    detections: [],
    frameIndex: 1,
    timestamp: T0,
    frameDiff: SCENE_CHANGE_DIFF + 0.1,
  });
  assert.equal(state.changes.length, 1);
  assert.equal(state.changes[0].kind, 'environment-change');
  assert.equal(state.changes[0].subject, 'scene');
  assert.equal(state.changes[0].frameIndex, 1);
});

test('a role change between player and enemy stays on one person track', () => {
  const box: Rect = { x: 0.2, y: 0.2, w: 0.2, h: 0.5 };
  let state = applyFrameTracking({
    previousTracks: [],
    detections: [detection('d0', 'player', box, 0)],
    frameIndex: 0,
    timestamp: T0,
    frameDiff: 0,
  });
  const next = [detection('d1', 'enemy', { x: 0.22, y: 0.2, w: 0.2, h: 0.5 }, 1)];
  state = applyFrameTracking({
    previousTracks: state.tracks,
    detections: next,
    frameIndex: 1,
    timestamp: T0,
    frameDiff: 0.01,
  });
  assert.equal(next[0].trackId, 'trk-1');
  assert.equal(state.tracks.length, 1);
  assert.equal(state.tracks[0].seenFrames, 2);
});

test('the geometry helpers measure overlap, distance and pixel change', () => {
  const a: Rect = { x: 0.1, y: 0.1, w: 0.2, h: 0.2 };
  const b: Rect = { x: 0.1, y: 0.1, w: 0.2, h: 0.2 };
  assert.ok(Math.abs(rectIou(a, b) - 1) < 1e-9);
  assert.equal(rectIou(a, { x: 0.5, y: 0.5, w: 0.2, h: 0.2 }), 0);
  assert.ok(Math.abs(centerDistance(a, { x: 0.2, y: 0.1, w: 0.2, h: 0.2 }) - 0.1) < 1e-9);
  assert.equal(classGroup('player'), 'person');
  assert.equal(classGroup('enemy'), 'person');
  assert.equal(classGroup('health-item'), 'pickup');
  assert.equal(compatibleClasses('player', 'enemy'), true);
  assert.equal(compatibleClasses('health-item', 'ammo-pickup'), true);
  assert.equal(compatibleClasses('enemy', 'vehicle'), false);

  const dark = new Uint8ClampedArray(4 * 4 * 24).fill(10);
  const bright = new Uint8ClampedArray(4 * 4 * 24).fill(220);
  assert.equal(frameDifference(dark, dark), 0);
  assert.ok(frameDifference(dark, bright) > 0.7);

  const width = 8;
  const height = 8;
  const previous = new Uint8ClampedArray(width * height * 4);
  const current = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = (y * width + x) * 4;
      const value = x < 4 && y < 4 ? 255 : 0;
      current[index] = value;
      current[index + 1] = value;
      current[index + 2] = value;
      current[index + 3] = 255;
      previous[index + 3] = 255;
    }
  }
  assert.ok(regionDifference(previous, current, width, height, { x: 0, y: 0, w: 0.5, h: 0.5 }) > 0.9);
  assert.equal(regionDifference(previous, current, width, height, { x: 0.5, y: 0.5, w: 0.5, h: 0.5 }), 0);
  assert.equal(TRACK_MAX_MISSED, 2);
});
