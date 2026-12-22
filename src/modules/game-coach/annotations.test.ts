import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAnnotations } from './annotations';
import { FALLBACK_PALETTE } from './screenshot';
import type { ScreenshotRead } from './types';

function readWith(overrides: Partial<ScreenshotRead> = {}): ScreenshotRead {
  return {
    id: 'shot-1',
    name: 'shot.png',
    kind: 'image',
    width: 1600,
    height: 900,
    aspect: 1.777,
    orientation: 'landscape',
    readable: true,
    brightness: 0.4,
    saturation: 0.5,
    contrast: 0.4,
    colors: ['#112233'],
    palette: FALLBACK_PALETTE,
    hints: [],
    ocr: { status: 'native', engine: 'browser TextDetector', lines: [] },
    detections: [],
    hudCandidates: [],
    objectiveText: '',
    keywords: [],
    facts: [],
    previewUrl: 'blob:local',
    createdAt: 1,
    ...overrides,
  };
}

test('no detection means no annotation and no decorative arrow', () => {
  assert.deepEqual(buildAnnotations(readWith(), 'en'), []);
});

test('an unreadable screenshot has no annotation even if a detection was attached', () => {
  const annotations = buildAnnotations(
    readWith({
      readable: false,
      detections: [
        {
          id: 'ocr-1',
          kind: 'objective',
          box: { x: 0.1, y: 0.1, w: 0.3, h: 0.1 },
          label: 'Objective text (OCR)',
          detail: 'OCR read "OBJECTIVE"',
          confidence: 0.8,
          evidence: 'ocr',
          text: 'OBJECTIVE',
        },
      ],
    }),
  );
  assert.equal(annotations.length, 0);
});

test('an OCR objective adds a numbered box and a guide arrow tied to that box', () => {
  const annotations = buildAnnotations(
    readWith({
      objectiveText: 'OBJECTIVE: Defend A',
      detections: [
        {
          id: 'ocr-1',
          kind: 'objective',
          box: { x: 0.62, y: 0.1, w: 0.26, h: 0.06 },
          label: 'Objective text (OCR)',
          detail: 'OCR read "OBJECTIVE: Defend A"',
          confidence: 0.82,
          evidence: 'ocr',
          text: 'OBJECTIVE: Defend A',
        },
        {
          id: 'pixel-1',
          kind: 'candidate',
          box: { x: 0.02, y: 0.04, w: 0.18, h: 0.24 },
          label: 'Corner HUD panel (candidate)',
          detail: 'Measured edge density 0.4',
          confidence: 0.51,
          evidence: 'pixel',
        },
      ],
    }),
    'en',
  );
  const objective = annotations.find((entry) => entry.kind === 'objective');
  assert.ok(objective);
  assert.equal(objective!.number, 1);
  assert.deepEqual(objective!.box, { x: 0.62, y: 0.1, w: 0.26, h: 0.06 });
  assert.equal(objective!.evidence, 'ocr');
  const candidate = annotations.find((entry) => entry.kind === 'candidate');
  assert.ok(candidate);
  assert.equal(candidate!.dashed, true);
  const route = annotations.find((entry) => entry.kind === 'route');
  assert.ok(route, 'an objective away from centre adds the guide arrow');
  assert.deepEqual(route!.point, { x: 0.5, y: 0.5 });
  assert.ok(Math.abs(route!.to!.x - 0.75) < 0.002);
  assert.ok(route!.detail.includes('direction to look'));
});

test('an objective at the centre adds no arrow', () => {
  const annotations = buildAnnotations(
    readWith({
      detections: [
        {
          id: 'ocr-1',
          kind: 'objective',
          box: { x: 0.42, y: 0.45, w: 0.16, h: 0.1 },
          label: 'Objective text (OCR)',
          detail: 'OCR read "OBJECTIVE"',
          confidence: 0.8,
          evidence: 'ocr',
        },
      ],
    }),
  );
  assert.equal(annotations.some((entry) => entry.kind === 'route'), false);
});

test('Persian labels are used for the annotation boxes while evidence stays exact', () => {
  const annotations = buildAnnotations(
    readWith({
      detections: [
        {
          id: 'ocr-1',
          kind: 'objective',
          box: { x: 0.1, y: 0.1, w: 0.2, h: 0.05 },
          label: 'Objective text (OCR)',
          detail: 'OCR read "هدف"',
          confidence: 0.8,
          evidence: 'ocr',
        },
      ],
    }),
    'fa',
  );
  assert.ok(annotations[0].label.includes('هدف'));
  assert.equal(annotations[0].detail, 'OCR read "هدف"');
});
