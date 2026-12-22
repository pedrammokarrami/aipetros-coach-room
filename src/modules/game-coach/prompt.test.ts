import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCoachPacket,
  buildCoachPrompt,
  PROMPT_LIMIT,
  QUERY_LIMIT,
  hudFieldsOf,
} from './prompt';
import { FALLBACK_PALETTE } from './screenshot';
import type { GameMatch, ScreenshotRead } from './types';
import { fallbackRecords } from './game-catalog';

const READ_AT = Date.UTC(2026, 11, 22, 15, 50, 0);
const READ_ISO = new Date(READ_AT).toISOString();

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
      status: 'tesseract',
      engine: 'Tesseract.js',
      lines: [
        { id: 'l1', text: 'SPIKE PLANTED', confidence: 0.82, box: { x: 0.4, y: 0.05, w: 0.2, h: 0.05 } },
        { id: 'l2', text: 'HEALTH 100', confidence: 0.84, box: { x: 0.05, y: 0.9, w: 0.2, h: 0.06 } },
        { id: 'l3', text: 'AMMO 30 / 90', confidence: 0.83, box: { x: 0.75, y: 0.9, w: 0.2, h: 0.06 } },
        { id: 'l4', text: '1:45', confidence: 0.8, box: { x: 0.84, y: 0.06, w: 0.1, h: 0.05 } },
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
      {
        id: 'ocr-2',
        kind: 'health',
        box: { x: 0.05, y: 0.9, w: 0.2, h: 0.06 },
        label: 'Health value (OCR)',
        detail: 'OCR read a health value: "HEALTH 100"',
        confidence: 0.84,
        evidence: 'ocr',
        text: 'HEALTH 100',
      },
      {
        id: 'ocr-3',
        kind: 'ammo',
        box: { x: 0.75, y: 0.9, w: 0.2, h: 0.06 },
        label: 'Ammo / magazine value (OCR)',
        detail: 'OCR read an ammo value: "AMMO 30 / 90"',
        confidence: 0.83,
        evidence: 'ocr',
        text: 'AMMO 30 / 90',
      },
      {
        id: 'ocr-4',
        kind: 'timer',
        box: { x: 0.84, y: 0.06, w: 0.1, h: 0.05 },
        label: 'Timer / clock (OCR)',
        detail: 'OCR read a time value "1:45"',
        confidence: 0.8,
        evidence: 'ocr',
        text: '1:45',
      },
    ],
    hudCandidates: [],
    objectiveText: 'SPIKE PLANTED',
    keywords: ['spike'],
    facts: ['Screen size 1600×900'],
    previewUrl: 'blob:local',
    createdAt: READ_AT,
  };
}

test('every HUD field carries its text, confidence, source, reading time and confirmation', () => {
  const fields = hudFieldsOf(read(), match);
  const byKind = new Map(fields.map((field) => [field.kind, field]));
  for (const kind of ['objective', 'health', 'ammo', 'timer', 'game']) {
    const field = byKind.get(kind);
    assert.ok(field, `the ${kind} field is measured and passed`);
    assert.equal(field!.at, READ_ISO);
    assert.ok(field!.confidence > 0 && field!.confidence <= 1);
    assert.ok(field!.source.length > 0);
    assert.equal(field!.confirmed, true);
  }
  assert.equal(byKind.get('objective')!.text, 'SPIKE PLANTED');
  assert.equal(byKind.get('health')!.text, 'HEALTH 100');
  assert.equal(byKind.get('ammo')!.text, 'AMMO 30 / 90');
  assert.equal(byKind.get('timer')!.text, '1:45');
  assert.equal(byKind.get('game')!.text, 'VALORANT');
});

test('the live prompt leads with the visible HUD, the question, the reading time and the confidence', () => {
  const prompt = buildCoachPrompt({
    question: 'What should I do next?',
    language: 'en',
    gameMatch: match,
    screenshot: read(),
    history: [],
  });
  assert.ok(prompt.startsWith('VALORANT (confirmed 90%): SPIKE PLANTED (objective, 82%), HEALTH 100 (health, 84%), AMMO 30 / 90 (ammo, 83%), 1:45 (timer, 80%).'));
  assert.ok(prompt.includes('Question: What should I do next?'));
  assert.ok(prompt.includes(`read ${READ_ISO}`));
  assert.ok(prompt.includes('confidence 80-84%'));
  assert.ok(prompt.includes('language en'));
  assert.ok(prompt.includes('never invent'));
  assert.ok(prompt.length <= QUERY_LIMIT);
});

test('the evidence packet carries the OCR words, the coordinates, the HUD fields and the honesty rules', () => {
  const packet = buildCoachPacket({
    question: 'What should I do next?',
    language: 'en',
    gameMatch: match,
    screenshot: read(),
    history: [],
  });
  assert.ok(packet.includes('VALORANT'));
  assert.ok(packet.includes('SPIKE PLANTED'));
  assert.ok(packet.includes('x=40%'));
  assert.ok(packet.includes('Never invent an enemy position'));
  assert.ok(packet.includes(`HUD read at: ${READ_ISO}`));
  assert.ok(packet.includes('health "HEALTH 100" (84% ocr)'));
  assert.ok(packet.includes('timer "1:45" (80% ocr)'));
  assert.ok(packet.length <= PROMPT_LIMIT);
});

test('two different screenshots build two different prompts for the same question', () => {
  const first = buildCoachPrompt({
    question: 'What should I do next?',
    language: 'en',
    gameMatch: match,
    screenshot: read(),
    history: [],
  });
  const changed = read();
  changed.objectiveText = 'DEFUSE THE SPIKE';
  changed.detections = changed.detections.map((entry) =>
    entry.kind === 'objective' ? { ...entry, text: 'DEFUSE THE SPIKE' } : entry,
  );
  changed.ocr = {
    ...changed.ocr,
    lines: changed.ocr.lines.map((line) =>
      line.text === 'SPIKE PLANTED' ? { ...line, text: 'DEFUSE THE SPIKE' } : line,
    ),
  };
  const second = buildCoachPrompt({
    question: 'What should I do next?',
    language: 'en',
    gameMatch: match,
    screenshot: changed,
    history: [],
  });
  assert.notEqual(first, second);
  assert.ok(first.includes('SPIKE PLANTED'));
  assert.ok(second.includes('DEFUSE THE SPIKE'));
  assert.ok(!second.includes('OBJECTIVE SPIKE PLANTED'));
});

test('no screenshot is said plainly and no game is guessed', () => {
  const prompt = buildCoachPrompt({
    question: 'help',
    language: 'fa',
    gameMatch: { ...match, game: null, matchedBy: 'none', needsConfirmation: true, confidence: 0 },
    screenshot: null,
    history: [],
  });
  assert.ok(prompt.includes('no HUD was read'));
  assert.ok(prompt.includes('no screenshot was uploaded'));
  assert.ok(prompt.includes('do not guess a game'));
  assert.ok(prompt.includes('language fa'));
  assert.ok(prompt.includes('never invent'));
  assert.ok(prompt.length <= QUERY_LIMIT);
  const packet = buildCoachPacket({
    question: 'help',
    language: 'fa',
    gameMatch: { ...match, game: null, matchedBy: 'none', needsConfirmation: true, confidence: 0 },
    screenshot: null,
    history: [],
  });
  assert.ok(packet.includes('No screenshot was uploaded'));
  assert.ok(packet.includes('do not guess a game'));
  assert.ok(packet.includes('HUD fields (confidence, source, confirmation): none read'));
});

test('OCR unavailable is passed to the coach instead of pretending text was read', () => {
  const unavailable = read();
  unavailable.ocr = { status: 'unavailable', engine: 'none', lines: [], error: 'blocked' };
  unavailable.detections = [];
  unavailable.objectiveText = '';
  const prompt = buildCoachPrompt({
    question: 'where?',
    language: 'en',
    gameMatch: match,
    screenshot: unavailable,
    history: [],
  });
  assert.ok(prompt.includes('no HUD was read (OCR unavailable: blocked)'));
  assert.ok(prompt.includes('never invent'));
  const packet = buildCoachPacket({
    question: 'where?',
    language: 'en',
    gameMatch: match,
    screenshot: unavailable,
    history: [],
  });
  assert.ok(packet.includes('OCR unavailable: blocked'));
  assert.ok(packet.includes('Objective text read by OCR: not read'));
  assert.ok(packet.includes('HUD fields (confidence, source, confirmation): game "VALORANT"'));
});

test('previous turns stay in the packet and the prompt, bounded', () => {
  const history = [
    {
      id: 't1',
      question: 'where should I stand?',
      screenshotId: 'shot-1',
      screenshotName: 'shot.png',
      answeredAt: READ_AT,
      answer: {
        source: 'local' as const,
        language: 'en',
        gameName: 'VALORANT',
        gameId: 'valorant',
        templateKey: 'fps-shooter' as const,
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
        confidence: 'medium' as const,
        uncertainties: [],
        followUps: [],
        videoGuides: [],
        markdown: '',
      },
    },
  ];
  const packet = buildCoachPacket({
    question: 'and now?',
    language: 'en',
    gameMatch: match,
    screenshot: read(),
    history,
  });
  assert.ok(packet.includes('Hold site A from cover'));
  assert.ok(packet.includes('Previous turns'));
  const prompt = buildCoachPrompt({
    question: 'and now?',
    language: 'en',
    gameMatch: match,
    screenshot: read(),
    history,
  });
  assert.ok(prompt.includes('Hold site A from cover'));
  assert.ok(prompt.includes('Earlier: Q: where should I stand?'));
});
