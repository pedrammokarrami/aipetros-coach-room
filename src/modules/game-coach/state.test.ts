import test from 'node:test';
import assert from 'node:assert/strict';
import { compareStates, readGameState, reviewDecision } from './state';
import { fallbackRecords } from './game-catalog';
import { FALLBACK_PALETTE } from './screenshot';
import type { CoachTurn, GameMatch, ScreenshotRead } from './types';

const at = Date.UTC(2026, 11, 22, 15, 50, 0);
const iso = new Date(at).toISOString();
const valorant = fallbackRecords().find((entry) => entry.id === 'valorant')!;
const match: GameMatch = {
  game: valorant,
  confidence: 0.9,
  reason: 'Matched from OCR text: "VALORANT" → VALORANT.',
  candidates: [valorant],
  needsConfirmation: false,
  matchedBy: 'ocr',
};

function readWith(lines: Array<{ text: string; confidence?: number }>, objectiveText = ''): ScreenshotRead {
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
    detections: objectiveText
      ? [
          {
            id: 'ocr-1',
            kind: 'objective',
            box: { x: 0.4, y: 0.05, w: 0.2, h: 0.05 },
            label: 'Objective text (OCR)',
            detail: `OCR read "${objectiveText}"`,
            confidence: 0.86,
            evidence: 'ocr',
            text: objectiveText,
          },
        ]
      : [],
    hudCandidates: [],
    objectiveText,
    keywords: [],
    facts: ['Screen size 1280×720'],
    previewUrl: 'blob:local',
    createdAt: at,
  };
}

test('the state reads objective, health, ammo, timer and visible enemies with confidence, source and time', () => {
  const state = readGameState(
    readWith(
      [
        { text: 'VALORANT 1:45' },
        { text: 'SPIKE PLANTED', confidence: 0.84 },
        { text: 'HEALTH 100 AMMO 30 / 90', confidence: 0.87 },
        { text: 'ENEMIES 2', confidence: 0.7 },
        { text: 'TEAMMATES 4', confidence: 0.7 },
      ],
      'SPIKE PLANTED',
    ),
    match,
  );
  const byKey = (key: string) => state.fields.find((field) => field.key === key);
  assert.equal(byKey('game')?.value, 'VALORANT');
  assert.equal(byKey('objective')?.value, 'SPIKE PLANTED');
  assert.equal(byKey('health')?.value, 'HEALTH 100');
  assert.equal(byKey('resources')?.value, 'AMMO 30 / 90');
  assert.equal(byKey('timer')?.value, '1:45');
  assert.equal(byKey('visibleEnemies')?.value, 'ENEMIES 2');
  assert.equal(byKey('visibleTeammates')?.value, 'TEAMMATES 4');
  for (const field of state.fields) {
    assert.equal(field.at, iso, 'every field carries its reading time');
    assert.ok(field.confidence > 0 && field.confidence <= 1, 'every field carries its confidence');
    assert.ok(field.source, 'every field carries its source');
  }
  assert.deepEqual(state.metrics.health, { current: 100, max: null });
  assert.deepEqual(state.metrics.ammo, { current: 30, reserve: 90 });
  assert.equal(state.metrics.timerSeconds, 105);
  assert.equal(state.metrics.enemies, 2);
  assert.equal(state.metrics.teammates, 4);
  assert.ok(state.summary.includes('SPIKE PLANTED'));
  assert.ok(state.summary.includes('HEALTH 100'));
  assert.equal(state.unknowns.some((code) => code === 'health'), false);
  assert.equal(state.unknowns.includes('visibleEnemies'), false);
  assert.equal(state.unknowns.includes('score'), true, 'a score that was not read stays unknown');
});

test('OCR unavailable leaves the state empty and claims no value', () => {
  const read = readWith([]);
  read.ocr = { status: 'unavailable', engine: 'none', lines: [], error: 'blocked' };
  const state = readGameState(read, match);
  assert.equal(state.fields.some((field) => field.key === 'health'), false);
  assert.equal(state.fields.some((field) => field.key === 'resources'), false);
  assert.equal(state.metrics.health, undefined);
  assert.equal(state.metrics.ammo, undefined);
  assert.equal(state.metrics.timerSeconds, undefined);
  assert.ok(state.unknowns.includes('ocr-unavailable'));
  assert.ok(state.unknowns.includes('health'));
  assert.ok(state.unknowns.includes('ammo'));
  assert.ok(state.unknowns.includes('visibleEnemies'));
  assert.equal(state.confidence, 'low');
});

test('visible enemies stay absent unless the OCR text says so', () => {
  const state = readGameState(
    readWith([{ text: 'HEALTH 100 AMMO 30 / 90' }], 'SPIKE PLANTED'),
    match,
  );
  assert.equal(state.metrics.enemies, undefined);
  assert.equal(state.fields.some((field) => field.key === 'visibleEnemies'), false);
  assert.ok(state.unknowns.includes('visibleEnemies'));
});

test('comparing two states reports only the fields that changed', () => {
  const first = readGameState(
    readWith(
      [
        { text: 'SPIKE PLANTED' },
        { text: 'HEALTH 100' },
        { text: 'AMMO 30 / 90' },
        { text: '1:45' },
      ],
      'SPIKE PLANTED',
    ),
    match,
  );
  const second = readGameState(
    readWith(
      [
        { text: 'SPIKE PLANTED' },
        { text: 'HEALTH 18' },
        { text: 'AMMO 4 / 12' },
        { text: '0:25' },
      ],
      'SPIKE PLANTED',
    ),
    match,
  );
  const changes = compareStates(first, second);
  const keys = changes.map((change) => change.key);
  assert.ok(keys.includes('health'));
  assert.ok(keys.includes('resources'));
  assert.ok(keys.includes('timer'));
  assert.equal(keys.includes('objective'), false);
  assert.equal(changes.find((change) => change.key === 'health')?.delta, '-82');
  assert.equal(changes.find((change) => change.key === 'resources')?.after, 'AMMO 4 / 12');
  assert.equal(compareStates(first, first).length, 0);
});

test('the previous decision is reviewed only by the new HUD evidence', () => {
  const first = readGameState(readWith([{ text: 'HEALTH 100' }], 'SPIKE PLANTED'), match);
  const second = readGameState(readWith([{ text: 'HEALTH 18' }], 'SPIKE PLANTED'), match);
  const changes = compareStates(first, second);
  const turn = {
    id: 't1',
    question: 'what next?',
    screenshotId: 'shot',
    screenshotName: 'shot.png',
    answeredAt: at,
    answer: {
      source: 'local',
      language: 'en',
      gameName: 'VALORANT',
      gameId: 'valorant',
      templateKey: 'fps-shooter',
      whatISee: [],
      currentSituation: '',
      objective: '',
      problem: '',
      recommendedAction: 'Hold the doorway to Site A',
      steps: [],
      warnings: [],
      alternative: '',
      sources: [],
      evidence: [],
      confidence: 'medium',
      uncertainties: [],
      followUps: [],
      videoGuides: [],
      markdown: '',
    },
  } as CoachTurn;
  const review = reviewDecision({
    previousTurn: turn,
    previousState: first,
    currentState: second,
    changes,
    language: 'en',
  });
  assert.ok(review);
  assert.equal(review!.verified, true);
  assert.ok(review!.observation.includes('HEALTH 100') && review!.observation.includes('HEALTH 18'));
  assert.ok(review!.observation.includes('Hold the doorway to Site A'));
  assert.equal(reviewDecision({ previousTurn: turn, previousState: first, currentState: first, changes: [], language: 'en' })?.verified, false);
  assert.equal(reviewDecision({ previousTurn: null, previousState: first, currentState: second, changes, language: 'en' }), null);
  const same = reviewDecision({
    previousTurn: turn,
    previousState: first,
    currentState: first,
    changes: [],
    language: 'en',
  });
  assert.ok(same!.observation.includes('cannot be verified'));
});
