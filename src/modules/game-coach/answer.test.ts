import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCoachAnswer } from './answer';
import { fallbackRecords } from './game-catalog';
import { FALLBACK_PALETTE } from './screenshot';
import type { GameMatch, ScreenshotRead } from './types';

const valorant = fallbackRecords().find((entry) => entry.id === 'valorant')!;
const match: GameMatch = {
  game: valorant,
  confidence: 0.9,
  reason: 'Matched from OCR text: "VALORANT" → VALORANT.',
  candidates: [valorant],
  needsConfirmation: false,
  matchedBy: 'ocr',
};

function read(overrides: Partial<ScreenshotRead> = {}): ScreenshotRead {
  return {
    id: 'shot-1',
    name: 'shot.png',
    kind: 'image',
    width: 1600,
    height: 900,
    aspect: 1.777,
    orientation: 'landscape',
    readable: true,
    brightness: 0.3,
    saturation: 0.4,
    contrast: 0.5,
    colors: ['#0b1220', '#ff4655'],
    palette: FALLBACK_PALETTE,
    hints: [],
    ocr: {
      status: 'native',
      engine: 'browser TextDetector',
      lines: [
        { id: 'l1', text: 'SPIKE PLANTED', confidence: 0.82, box: { x: 0.4, y: 0.05, w: 0.2, h: 0.05 } },
      ],
    },
    detections: [
      {
        id: 'ocr-1',
        kind: 'objective',
        box: { x: 0.4, y: 0.05, w: 0.2, h: 0.05 },
        label: 'Objective text (OCR)',
        detail: 'OCR read "SPIKE PLANTED"',
        confidence: 0.82,
        evidence: 'ocr',
        text: 'SPIKE PLANTED',
      },
    ],
    hudCandidates: [],
    objectiveText: 'SPIKE PLANTED',
    keywords: ['spike'],
    facts: ['Screen size 1600×900', 'OCR read 1 text line (browser TextDetector).'],
    previewUrl: 'blob:local',
    createdAt: 1,
    ...overrides,
  };
}

test('the local reading ties its objective to the OCR line and keeps the steps tied to evidence', async () => {
  const answer = await buildCoachAnswer({
    question: 'What next?',
    language: 'en',
    gameMatch: match,
    screenshot: read(),
    history: [],
  });
  assert.equal(answer.source, 'local');
  assert.ok(answer.objective.includes('SPIKE PLANTED'));
  assert.ok(answer.whatISee.some((line) => line.includes('OCR')));
  assert.ok(answer.steps[0].includes('SPIKE PLANTED'));
  assert.ok(answer.warnings.some((line) => /live coach did not answer/i.test(line)));
  assert.ok(answer.sources.some((source) => source.url === '/api/v1/games'));
  assert.ok(answer.evidence.some((line) => line.includes('SPIKE PLANTED')));
  assert.ok(answer.followUps.length > 0);
});

test('without a screenshot the local reading says the image is missing and never invents a game', async () => {
  const answer = await buildCoachAnswer({
    question: 'help me',
    language: 'en',
    gameMatch: { game: null, confidence: 0, reason: 'No game name was found.', candidates: [], needsConfirmation: true, matchedBy: 'none' },
    screenshot: null,
    history: [],
  });
  assert.equal(answer.gameName, '');
  assert.ok(answer.warnings.some((line) => /No screenshot was attached/i.test(line)));
  assert.ok(answer.uncertainties.some((line) => /game is not confirmed/i.test(line)));
  assert.equal(answer.confidence, 'low');
});

test('OCR unavailable is stated as a warning, not hidden', async () => {
  const noOcr = read({
    ocr: { status: 'unavailable', engine: 'none', lines: [], error: 'Tesseract blocked' },
    detections: [],
    objectiveText: '',
  });
  const answer = await buildCoachAnswer({
    question: 'where am I?',
    language: 'en',
    gameMatch: match,
    screenshot: noOcr,
    history: [],
  });
  assert.ok(answer.warnings.some((line) => /OCR did not read/i.test(line)));
  assert.ok(answer.objective.includes('not read'));
});

test('Persian answers use the built-in Persian reference steps', async () => {
  const answer = await buildCoachAnswer({
    question: 'حالا کجا بروم؟',
    language: 'fa',
    gameMatch: match,
    screenshot: read(),
    history: [],
  });
  assert.ok(answer.steps.some((line) => /هدف|HUD|پناه/.test(line)));
  assert.ok(answer.recommendedAction.length > 0);
  assert.ok(answer.warnings.some((line) => /اسکرین‌شات/.test(line) || /مربی زنده/.test(line) || /بازی/.test(line)));
});
