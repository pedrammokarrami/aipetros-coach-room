import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RELIABLE_CONFIDENCE,
  classifyPixelColor,
  isReliableDetection,
  mapModelDetections,
  resolveGameClass,
  sampleMarkerFromPixels,
  visionStateFields,
} from './vision';
import type {
  Rect,
  SceneChangeEvent,
  VisionClass,
  VisionDetection,
  VisionTrack,
} from './types';

function paint(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  box: Rect,
  color: [number, number, number],
  side: 'all' | 'left' | 'right' = 'all',
): void {
  const pad = 0.08;
  const x0 = Math.max(0, Math.floor((box.x - pad) * width));
  const y0 = Math.max(0, Math.floor((box.y - pad) * height));
  const x1 = Math.min(width, Math.ceil((box.x + box.w + pad) * width));
  const y1 = Math.min(height, Math.ceil((box.y + box.h + pad) * height));
  const ix0 = Math.floor(box.x * width);
  const iy0 = Math.floor(box.y * height);
  const ix1 = Math.ceil((box.x + box.w) * width);
  const iy1 = Math.ceil((box.y + box.h) * height);
  const middle = Math.floor((x0 + x1) / 2);
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      if (x >= ix0 && x < ix1 && y >= iy0 && y < iy1) continue;
      if (side === 'left' && x >= middle) continue;
      if (side === 'right' && x < middle) continue;
      const index = (y * width + x) * 4;
      pixels[index] = color[0];
      pixels[index + 1] = color[1];
      pixels[index + 2] = color[2];
      pixels[index + 3] = 255;
    }
  }
}

function canvasPixels(width: number, height: number): Uint8ClampedArray {
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < pixels.length; i += 4) {
    pixels[i] = 10;
    pixels[i + 1] = 12;
    pixels[i + 2] = 16;
    pixels[i + 3] = 255;
  }
  return pixels;
}

function detection(overrides: Partial<VisionDetection> = {}): VisionDetection {
  return {
    id: 'det-0-1',
    className: 'enemy' as VisionClass,
    cocoClass: 'person',
    box: { x: 0.3, y: 0.3, w: 0.2, h: 0.5 },
    confidence: 0.9,
    timestamp: '2026-01-01T00:00:00.000Z',
    trackId: null,
    source: 'model',
    model: 'rtdetr-v2-r18vd-int8',
    visibility: 'visible',
    frameIndex: 0,
    verified: true,
    ...overrides,
  };
}

test('one RGB pixel is classified into a saturated marker colour family', () => {
  assert.equal(classifyPixelColor(255, 0, 0), 'red');
  assert.equal(classifyPixelColor(220, 40, 30), 'red');
  assert.equal(classifyPixelColor(255, 128, 0), 'orange');
  assert.equal(classifyPixelColor(255, 235, 0), 'yellow');
  assert.equal(classifyPixelColor(30, 200, 60), 'green');
  assert.equal(classifyPixelColor(0, 220, 230), 'cyan');
  assert.equal(classifyPixelColor(40, 90, 240), 'blue');
  assert.equal(classifyPixelColor(10, 10, 10), null);
  assert.equal(classifyPixelColor(128, 128, 128), null);
  assert.equal(classifyPixelColor(180, 170, 160), null);
});

test('COCO classes plus a HUD ring resolve to game classes, and unknown stays neutral', () => {
  assert.equal(resolveGameClass('person', 'player'), 'player');
  assert.equal(resolveGameClass('person', 'teammate'), 'teammate');
  assert.equal(resolveGameClass('person', 'enemy'), 'enemy');
  assert.equal(resolveGameClass('person', null), 'person');
  assert.equal(resolveGameClass('car', null), 'vehicle');
  assert.equal(resolveGameClass('bicycle', null), 'vehicle');
  assert.equal(resolveGameClass('knife', null), 'weapon');
  assert.equal(resolveGameClass('bottle', 'health-item'), 'health-item');
  assert.equal(resolveGameClass('bottle', 'ammo-pickup'), 'ammo-pickup');
  assert.equal(resolveGameClass('bottle', null), 'interactive-object');
  assert.equal(resolveGameClass('sports ball', 'objective'), 'objective');
  assert.equal(resolveGameClass('sports ball', null), 'interactive-object');
  assert.equal(resolveGameClass('traffic light', null), 'environment-object');
  assert.equal(resolveGameClass('cell phone', null), 'interactive-object');
  assert.equal(resolveGameClass('cat', null), 'environment-object');
  assert.equal(resolveGameClass('', null), 'environment-object');
});

test('a saturated ring around a box is sampled from the pixels and tells the marker', () => {
  const width = 100;
  const height = 100;
  const box: Rect = { x: 0.3, y: 0.3, w: 0.4, h: 0.4 };

  const red = canvasPixels(width, height);
  paint(red, width, height, box, [255, 0, 0]);
  const redMarker = sampleMarkerFromPixels(red, width, height, box);
  assert.ok(redMarker);
  assert.equal(redMarker.color, 'red');
  assert.equal(redMarker.marker, 'enemy');
  assert.ok(redMarker.confidence >= 0.6);
  assert.ok(redMarker.coverage >= 0.04);

  const cyan = canvasPixels(width, height);
  paint(cyan, width, height, box, [0, 210, 230]);
  assert.equal(sampleMarkerFromPixels(cyan, width, height, box)?.marker, 'health-item');

  const green = canvasPixels(width, height);
  paint(green, width, height, box, [20, 220, 60]);
  assert.equal(sampleMarkerFromPixels(green, width, height, box)?.marker, 'player');

  const plain = canvasPixels(width, height);
  assert.equal(sampleMarkerFromPixels(plain, width, height, box), null);

  const mixed = canvasPixels(width, height);
  paint(mixed, width, height, box, [255, 0, 0], 'left');
  paint(mixed, width, height, box, [40, 90, 240], 'right');
  assert.equal(sampleMarkerFromPixels(mixed, width, height, box), null);

  const tiny = canvasPixels(width, height);
  const index = (0 + width * 0) * 4;
  tiny[index] = 255;
  tiny[index + 3] = 255;
  assert.equal(sampleMarkerFromPixels(tiny, width, height, box), null);
});

test('model detections are normalised, mapped with the ring, and never invent a class', () => {
  const width = 100;
  const height = 100;
  const box: Rect = { x: 0.3, y: 0.3, w: 0.4, h: 0.4 };
  const pixels = canvasPixels(width, height);
  paint(pixels, width, height, box, [255, 0, 0]);
  const mapped = mapModelDetections(
    [{ label: 'person', score: 0.92, box: { xmin: 30, ymin: 30, xmax: 70, ymax: 70 } }],
    { frameIndex: 2, timestamp: '2026-01-01T00:00:00.000Z', width, height, pixels },
  );
  assert.equal(mapped.length, 1);
  const entry = mapped[0];
  assert.equal(entry.id, 'det-2-1');
  assert.equal(entry.cocoClass, 'person');
  assert.equal(entry.className, 'enemy');
  assert.equal(entry.source, 'model');
  assert.equal(entry.model, 'rtdetr-v2-r18vd-int8');
  assert.equal(entry.frameIndex, 2);
  assert.equal(entry.visibility, 'visible');
  assert.equal(entry.verified, true);
  assert.ok(entry.marker && entry.marker.startsWith('enemy@'));
  assert.deepEqual(entry.box, box);

  const noPixels = mapModelDetections(
    [{ label: 'person', score: 0.92, box: { xmin: 30, ymin: 30, xmax: 70, ymax: 70 } }],
    { frameIndex: 0, timestamp: '2026-01-01T00:00:00.000Z', width, height },
  );
  assert.equal(noPixels[0].className, 'person');
  assert.equal(noPixels[0].verified, false);
  assert.equal(noPixels[0].marker, undefined);

  const clipped = mapModelDetections(
    [{ label: 'car', score: 0.97, box: { xmin: 0, ymin: 20, xmax: 100, ymax: 90 } }],
    { frameIndex: 0, timestamp: '2026-01-01T00:00:00.000Z', width, height },
  );
  assert.equal(clipped[0].className, 'vehicle');
  assert.equal(clipped[0].visibility, 'partial');

  const bad = mapModelDetections(
    [{ label: 'person', score: 0.9, box: { xmin: 10, ymin: 10, xmax: 10, ymax: 40 } }],
    { frameIndex: 0, timestamp: '2026-01-01T00:00:00.000Z', width, height },
  );
  assert.equal(bad.length, 0);
});

test('only a confidence-checked, non-neutral detection is reliable', () => {
  assert.equal(isReliableDetection(detection({ confidence: 0.9 })), true);
  assert.equal(isReliableDetection(detection({ confidence: 0.7, verified: false })), true);
  assert.equal(isReliableDetection(detection({ confidence: 0.6, verified: false })), false);
  assert.equal(isReliableDetection(detection({ confidence: 0.6, verified: true })), true);
  assert.equal(isReliableDetection(detection({ confidence: 0.4 })), false);
  assert.equal(isReliableDetection(detection({ className: 'person', cocoClass: 'person' })), false);
  assert.equal(isReliableDetection(detection({ className: 'interactive-object' })), false);
  assert.equal(isReliableDetection(detection({ visibility: 'unknown' })), false);
  assert.equal(RELIABLE_CONFIDENCE, 0.55);
});

test('the visual state fields carry track ids, tracking and temporal evidence only when present', () => {
  const width = 100;
  const height = 100;
  const box: Rect = { x: 0.3, y: 0.3, w: 0.4, h: 0.5 };
  const pixels = canvasPixels(width, height);
  paint(pixels, width, height, box, [255, 0, 0]);
  paint(pixels, width, height, { x: 0.8, y: 0.7, w: 0.1, h: 0.2 }, [0, 210, 230]);
  const raw = mapModelDetections(
    [
      { label: 'person', score: 0.92, box: { xmin: 30, ymin: 30, xmax: 70, ymax: 80 } },
      { label: 'bottle', score: 0.91, box: { xmin: 80, ymin: 70, xmax: 90, ymax: 90 } },
    ],
    { frameIndex: 1, timestamp: '2026-01-01T00:00:00.000Z', width, height, pixels },
  );
  assert.equal(raw.length, 2);
  assert.equal(raw[1].className, 'health-item');
  const enemy = raw[0];
  enemy.trackId = 'trk-1';
  const track: VisionTrack = {
    id: 'trk-1',
    className: 'enemy',
    firstFrame: 0,
    lastFrame: 1,
    frames: [
      { frame: 0, box: { x: 0.3, y: 0.3, w: 0.4, h: 0.5 }, confidence: 0.9, timestamp: 't0' },
      { frame: 1, box, confidence: 0.92, timestamp: 't1' },
    ],
    state: 'active',
    missed: 0,
    seenFrames: 2,
    continuity: 1,
    displacement: 0.12,
    movement: { dx: 0.12, dy: 0, speed: 0.12 },
  };
  const changes: SceneChangeEvent[] = [
    {
      kind: 'entered',
      subject: 'enemy trk-1',
      detail: 'new detection on frame 0',
      confidence: 0.9,
      timestamp: 't0',
      frameIndex: 0,
    },
  ];
  const fields = visionStateFields({
    status: 'ready',
    detections: raw,
    tracks: [track],
    changes,
    timestamp: '2026-01-01T00:00:00.000Z',
    model: 'rtdetr-v2-r18vd-int8',
  });
  const keys = fields.map((field) => field.key);
  assert.ok(keys.includes('visibleEnemies'));
  assert.ok(keys.includes('pickups'));
  assert.ok(keys.includes('tracking'));
  assert.ok(keys.includes('temporal'));
  assert.ok(!keys.includes('weapons'));
  assert.ok(!keys.includes('vehicles'));
  const enemies = fields.find((field) => field.key === 'visibleEnemies');
  assert.ok(enemies);
  assert.equal(enemies.source, 'vision');
  assert.equal(enemies.confidence, 0.92);
  assert.equal(enemies.at, '2026-01-01T00:00:00.000Z');
  assert.ok(enemies.value.includes('trk-1'));
  assert.equal(enemies.verified, true);
  const tracking = fields.find((field) => field.key === 'tracking');
  assert.ok(tracking && tracking.source === 'tracking');
  assert.ok(tracking.value.includes('trk-1'));
  assert.ok(tracking.value.includes('dx=0.12'));
  const temporal = fields.find((field) => field.key === 'temporal');
  assert.ok(temporal && temporal.value.includes('entered:enemy trk-1'));
  assert.equal(temporal.source, 'temporal');
  assert.deepEqual(
    visionStateFields({
      status: 'unavailable',
      detections: raw,
      tracks: [track],
      changes,
      timestamp: '2026-01-01T00:00:00.000Z',
      model: 'rtdetr-v2-r18vd-int8',
    }),
    [],
  );
});

test('a neutral person detection stays a candidate and adds no enemy field', () => {
  const person = detection({ className: 'person', confidence: 0.9 });
  assert.equal(isReliableDetection(person), false);
  const fields = visionStateFields({
    status: 'ready',
    detections: [person],
    tracks: [],
    changes: [],
    timestamp: '2026-01-01T00:00:00.000Z',
    model: 'rtdetr-v2-r18vd-int8',
  });
  assert.ok(fields.every((field) => field.key !== 'visibleEnemies'));
});
