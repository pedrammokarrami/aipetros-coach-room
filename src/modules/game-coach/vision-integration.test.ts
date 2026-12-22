import test from 'node:test';
import assert from 'node:assert/strict';
import { fallbackRecords } from './game-catalog';
import { FALLBACK_PALETTE } from './screenshot';
import { readGameState } from './state';
import { planTactics } from './tactics';
import type {
  GameMatch,
  GameRecord,
  SceneChangeEvent,
  ScreenshotRead,
  VisionDetection,
  VisionFrameResult,
  VisionTrack,
} from './types';

const AT = Date.UTC(2026, 11, 22, 15, 50, 0);
const TS = '2026-01-01T00:00:00.000Z';
const records = fallbackRecords();
const valorant = records.find((entry) => entry.id === 'valorant') as GameRecord;

function matchFor(game: GameRecord): GameMatch {
  return {
    game,
    confidence: 0.9,
    reason: `Matched from OCR text: "${game.name}" → ${game.name}.`,
    candidates: [game],
    needsConfirmation: false,
    matchedBy: 'ocr',
  };
}

function readWith(
  lines: Array<{ text: string; confidence?: number }>,
  objectiveText = '',
): ScreenshotRead {
  return {
    id: 'shot',
    name: 'shot.png',
    kind: 'image',
    width: 1280,
    height: 720,
    aspect: 1.777,
    orientation: 'landscape',
    readable: true,
    brightness: 0.2,
    saturation: 0.4,
    contrast: 0.4,
    colors: ['#112233'],
    palette: FALLBACK_PALETTE,
    hints: [],
    ocr: {
      status: 'tesseract',
      engine: 'Tesseract.js',
      lines: lines.map((line, index) => ({
        id: `l${index}`,
        text: line.text,
        confidence: line.confidence ?? 0.88,
        box: { x: 0.1, y: 0.1, w: 0.2, h: 0.05 },
      })),
    },
    detections: [],
    hudCandidates: [],
    objectiveText,
    keywords: [],
    facts: [],
    previewUrl: 'blob:local',
    createdAt: AT,
  };
}

function enemyDetection(confidence = 0.92, trackId: string | null = 'trk-2'): VisionDetection {
  return {
    id: 'det-0-1',
    className: 'enemy',
    cocoClass: 'person',
    box: { x: 0.7, y: 0.2, w: 0.2, h: 0.5 },
    confidence,
    timestamp: TS,
    trackId,
    source: 'model',
    model: 'rtdetr-v2-r18vd-int8',
    visibility: 'visible',
    frameIndex: 0,
    verified: confidence >= 0.55 ? true : false,
    marker: 'enemy@0.95',
  };
}

function healthDetection(): VisionDetection {
  return {
    id: 'det-0-2',
    className: 'health-item',
    cocoClass: 'bottle',
    box: { x: 0.4, y: 0.2, w: 0.12, h: 0.5 },
    confidence: 0.9,
    timestamp: TS,
    trackId: 'trk-3',
    source: 'model',
    model: 'rtdetr-v2-r18vd-int8',
    visibility: 'visible',
    frameIndex: 0,
    verified: true,
    marker: 'health-item@0.9',
  };
}

function enemyTrack(id = 'trk-2'): VisionTrack {
  return {
    id,
    className: 'enemy',
    firstFrame: 0,
    lastFrame: 2,
    frames: [
      { frame: 0, box: { x: 0.7, y: 0.2, w: 0.2, h: 0.5 }, confidence: 0.9, timestamp: TS },
      { frame: 1, box: { x: 0.68, y: 0.2, w: 0.2, h: 0.5 }, confidence: 0.91, timestamp: TS },
      { frame: 2, box: { x: 0.66, y: 0.2, w: 0.2, h: 0.5 }, confidence: 0.92, timestamp: TS },
    ],
    state: 'active',
    missed: 0,
    seenFrames: 3,
    continuity: 1,
    displacement: 0.04,
    movement: { dx: -0.04, dy: 0, speed: 0.02 },
  };
}

function readyFrame(params: {
  detections: VisionDetection[];
  tracks?: VisionTrack[];
  changes?: SceneChangeEvent[];
  frameDiff?: number;
  sceneChange?: boolean;
}): VisionFrameResult {
  return {
    frameIndex: 2,
    timestamp: TS,
    status: 'ready',
    model: 'rtdetr-v2-r18vd-int8',
    modelLicense: 'Apache-2.0',
    latencyMs: 1350,
    loadMs: 1563,
    detections: params.detections,
    tracks: params.tracks || [],
    changes: params.changes || [],
    frameDiff: params.frameDiff ?? 0.04,
    sceneChange: params.sceneChange ?? false,
    memoryMb: 54,
  };
}

function unavailableFrame(): VisionFrameResult {
  return {
    frameIndex: 2,
    timestamp: TS,
    status: 'unavailable',
    error: 'the detector could not be loaded',
    model: 'rtdetr-v2-r18vd-int8',
    modelLicense: 'Apache-2.0',
    latencyMs: 0,
    detections: [],
    tracks: [],
    changes: [],
    frameDiff: 0,
    sceneChange: false,
    memoryMb: null,
  };
}

const ocrLines = [
  { text: 'VALORANT 1:45' },
  { text: 'SPIKE PLANTED', confidence: 0.84 },
  { text: 'HEALTH 100 AMMO 30 / 90', confidence: 0.87 },
  { text: 'ENEMIES 2', confidence: 0.7 },
];

test('the Game State keeps OCR and vision values side by side and records their conflict', () => {
  const read = readWith(ocrLines, 'SPIKE PLANTED');
  const match = matchFor(valorant);
  const before = readGameState(read, match);
  assert.equal(before.metrics.enemies, 2);
  assert.equal(before.vision, undefined);
  assert.deepEqual(before.conflicts, []);

  const after = readGameState(
    read,
    match,
    readyFrame({
      detections: [enemyDetection(), healthDetection()],
      tracks: [enemyTrack()],
    }),
  );
  assert.equal(after.vision?.status, 'ready');
  assert.equal(after.vision?.model, 'rtdetr-v2-r18vd-int8');
  assert.equal(after.vision?.modelLicense, 'Apache-2.0');
  assert.equal(after.vision?.timestamp, TS);
  assert.equal(after.metrics.enemies, 2);

  const conflict = (after.conflicts || []).find((entry) => entry.key === 'visibleEnemies');
  assert.ok(conflict);
  assert.equal(conflict.ocr, '2 enemies');
  assert.equal(conflict.vision, '1 enemies');
  assert.ok(conflict.note.includes('both values are kept'));

  const ocrEnemy = after.fields.find(
    (field) => field.key === 'visibleEnemies' && field.source === 'ocr',
  );
  assert.ok(ocrEnemy);
  assert.equal(ocrEnemy.value, 'ENEMIES 2');
  const visionEnemy = after.fields.find(
    (field) => field.key === 'visibleEnemies' && field.source === 'vision',
  );
  assert.ok(visionEnemy);
  assert.ok(visionEnemy.value.includes('trk-2'));
  assert.equal(visionEnemy.confidence, 0.92);
  assert.equal(visionEnemy.at, TS);
  assert.equal(visionEnemy.verified, true);

  assert.ok(after.unknowns.includes('weapons'));
  assert.ok(after.unknowns.includes('vehicles'));
  assert.ok(after.unknowns.includes('environment'));
  assert.ok(!after.unknowns.includes('pickups'));
  assert.ok(!after.unknowns.includes('vision-unavailable'));
});

test('the tactical engine uses the vision fields and still keeps the Mission 05 rules', () => {
  const read = readWith(ocrLines, 'SPIKE PLANTED');
  const match = matchFor(valorant);
  const state = readGameState(
    read,
    match,
    readyFrame({
      detections: [enemyDetection(), healthDetection()],
      tracks: [enemyTrack()],
    }),
  );
  const plan = planTactics({ state, game: valorant, gameMatch: match, language: 'en' });
  assert.ok(plan.ruleIds.includes('vision-enemy-close'));
  assert.ok(plan.ruleIds.includes('vision-health-item'));
  assert.ok(plan.ruleIds.includes('fps-planted'));
  assert.ok(plan.bestAction.includes('enemy'));
  assert.equal(plan.bestAction.includes('93%') || plan.bestAction.includes('92%'), true);
  assert.ok(plan.decision.evidence.some((line) => line.startsWith('visibleEnemies "')));
  assert.ok(plan.decision.evidence.every((line) => !line.includes('weapons')));
  assert.ok(plan.unknowns.some((line) => line.includes('No weapon was detected')));
  assert.ok(!plan.bestAction.toLowerCase().includes('weapon'));
  assert.equal(plan.confidence, 'high');
});

test('without vision the Mission 05 state and plan are unchanged', () => {
  const read = readWith(ocrLines, 'SPIKE PLANTED');
  const match = matchFor(valorant);
  const state = readGameState(read, match);
  const plan = planTactics({ state, game: valorant, gameMatch: match, language: 'en' });
  assert.ok(plan.ruleIds.includes('fps-planted'));
  assert.ok(plan.bestAction.includes('SPIKE PLANTED'));
  assert.ok(plan.bestAction.includes('HEALTH 100'));
  assert.ok(plan.bestAction.includes('AMMO 30 / 90'));
  assert.ok(plan.bestAction.includes('1:45'));
  assert.ok(plan.unknowns.every((line) => !line.includes('vision')));
  assert.ok(plan.ruleIds.every((id) => !id.startsWith('vision-')));
  assert.ok(state.fields.every((field) => field.source !== 'vision'));
});

test('when the model does not run the state says so and no vision decision is claimed', () => {
  const read = readWith(ocrLines, 'SPIKE PLANTED');
  const match = matchFor(valorant);
  const state = readGameState(read, match, unavailableFrame());
  assert.equal(state.vision?.status, 'unavailable');
  assert.equal(state.vision?.error, 'the detector could not be loaded');
  assert.deepEqual(state.vision?.detections, []);
  assert.ok(state.unknowns.includes('vision-unavailable'));
  assert.ok(!state.unknowns.includes('weapons'));
  assert.ok(state.fields.every((field) => field.source !== 'vision'));
  const plan = planTactics({ state, game: valorant, gameMatch: match, language: 'en' });
  assert.ok(plan.unknowns.some((line) => line.includes('The vision model did not run')));
  assert.ok(plan.ruleIds.every((id) => !id.startsWith('vision-')));
  assert.ok(plan.ruleIds.includes('fps-planted'));
  assert.ok(plan.bestAction.includes('SPIKE PLANTED'));
});

test('a low-confidence detection stays a candidate and never drives the decision', () => {
  const read = readWith(ocrLines, 'SPIKE PLANTED');
  const match = matchFor(valorant);
  const state = readGameState(
    read,
    match,
    readyFrame({ detections: [enemyDetection(0.4, null)], tracks: [] }),
  );
  assert.ok(state.vision?.detections.length === 1);
  const plan = planTactics({ state, game: valorant, gameMatch: match, language: 'en' });
  assert.ok(plan.ruleIds.every((id) => !id.startsWith('vision-')));
  assert.ok(plan.ruleIds.includes('fps-planted'));
  assert.ok(
    plan.unknowns.some((line) => line.includes('low-confidence detection')),
  );
  assert.ok(plan.bestAction.includes('SPIKE PLANTED'));
});
