import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCoachPrompt, PROMPT_LIMIT } from './prompt';
import { FALLBACK_PALETTE } from './screenshot';
import type { GameMatch, ScreenshotRead } from './types';
import { fallbackRecords } from './game-catalog';

const game = fallbackRecords().find((entry) => entry.id === 'valorant')!;
const match: GameMatch = {
  game,
  confidence: 0.9,
  reason: 'Matched from OCR text: "VALORANT" → VALORANT.',
  candidates: [game],
  needsConfirmation: false,
  matchedBy: 'ocr',
};

function read(): ScreenshotRead {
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
    ocr: {
      status: 'native',
      engine: 'browser TextDetector',
      lines: [
        { id: 'l1', text: 'SPIKE PLANTED', confidence: 0.8, box: { x: 0.4, y: 0.05, w: 0.2, h: 0.05 } },
        { id: 'l2', text: 'Site A', confidence: 0.7, box: { x: 0.8, y: 0.1, w: 0.1, h: 0.04 } },
      ],
    },
    detections: [
      {
        id: 'ocr-1',
        kind: 'objective',
        box: { x: 0.4, y: 0.05, w: 0.2, h: 0.05 },
        label: 'Objective text (OCR)',
        detail: 'OCR read "SPIKE PLANTED"',
        confidence: 0.8,
        evidence: 'ocr',
        text: 'SPIKE PLANTED',
      },
    ],
    hudCandidates: [],
    objectiveText: 'SPIKE PLANTED',
    keywords: ['spike'],
    facts: ['Screen size 1600×900'],
    previewUrl: 'blob:local',
    createdAt: 1,
  };
}

test('the evidence packet carries the OCR words, the coordinates and the honesty rules', () => {
  const prompt = buildCoachPrompt({
    question: 'What should I do next?',
    language: 'en',
    gameMatch: match,
    screenshot: read(),
    history: [],
  });
  assert.ok(prompt.includes('VALORANT'));
  assert.ok(prompt.includes('SPIKE PLANTED'));
  assert.ok(prompt.includes('x=40%'));
  assert.ok(prompt.includes('Never invent an enemy position'));
  assert.ok(prompt.length <= PROMPT_LIMIT);
});

test('no screenshot is said plainly and no game is guessed', () => {
  const prompt = buildCoachPrompt({
    question: 'help',
    language: 'fa',
    gameMatch: { ...match, game: null, matchedBy: 'none', needsConfirmation: true, confidence: 0 },
    screenshot: null,
    history: [],
  });
  assert.ok(prompt.includes('No screenshot was uploaded'));
  assert.ok(prompt.includes('do not guess a game'));
  assert.ok(prompt.includes('Answer in that language'));
  assert.ok(prompt.length <= PROMPT_LIMIT);
});

test('OCR unavailable is passed to the coach instead of pretending text was read', () => {
  const unavailable = read();
  unavailable.ocr = { status: 'unavailable', engine: 'none', lines: [], error: 'blocked' };
  const prompt = buildCoachPrompt({
    question: 'where?',
    language: 'en',
    gameMatch: match,
    screenshot: unavailable,
    history: [],
  });
  assert.ok(prompt.includes('OCR unavailable: blocked'));
  assert.ok(prompt.includes('Objective text read by OCR: not read'));
});

test('previous turns stay in the packet, bounded', () => {
  const prompt = buildCoachPrompt({
    question: 'and now?',
    language: 'en',
    gameMatch: match,
    screenshot: read(),
    history: [
      {
        id: 't1',
        question: 'where should I stand?',
        screenshotId: 'shot-1',
        screenshotName: 'shot.png',
        answeredAt: 1,
        answer: {
          source: 'local',
          language: 'en',
          gameName: 'VALORANT',
          gameId: 'valorant',
          templateKey: 'fps-shooter',
          whatISee: [],
          currentSituation: 'held site',
          objective: '',
          problem: '',
          recommendedAction: 'Hold site A from cover',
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
      },
    ],
  });
  assert.ok(prompt.includes('Hold site A from cover'));
  assert.ok(prompt.includes('Previous turns'));
});
