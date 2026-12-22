import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCoachAnswer, fromLivePayload, liveAnswerReferencesEvidence } from './answer';
import { fallbackRecords } from './game-catalog';
import { FALLBACK_PALETTE } from './screenshot';
import type { GameMatch, ScreenshotRead } from './types';
import type { LiveCoachPayload } from './coach-api';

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

function livePayload(overrides: Partial<LiveCoachPayload['structured']> = {}): LiveCoachPayload {
  return {
    endpoint: 'https://aigameria.com/aigameria-ask/api/v1/ask',
    elapsedMs: 1200,
    markdown: '## VALORANT\nHold Site A and listen for the defuse.',
    structured: {
      game: 'VALORANT',
      topic: 'objective steps from the visible HUD',
      summary: 'Spike is planted at Site A.',
      steps: ['Hold the doorway to Site A', 'Listen for the defuse sound'],
      loadout_or_settings: ['Keep 100 health'],
      pro_tips: ['Do not push alone'],
      sources: [{ title: 'Guide', url: 'https://example.com/guide' }],
      language: 'en',
      ...overrides,
    },
    raw: {},
  };
}

test('a live answer that cites the visible objective becomes supplementary; the decision stays tactical', () => {
  const payload = livePayload();
  const screenshot = read({
    objectiveText: 'SPIKE PLANTED',
    keywords: ['spike', 'planted'],
  });
  const confirmed = { ...match, game: { ...valorant, catalogue: true } };
  assert.equal(liveAnswerReferencesEvidence(payload, screenshot), true);
  const answer = fromLivePayload(payload, {
    question: 'What next?',
    language: 'en',
    gameMatch: confirmed,
    screenshot,
  });
  assert.equal(answer.source, 'live');
  assert.ok(answer.recommendedAction.includes('SPIKE PLANTED'), 'the tactical decision leads');
  assert.equal(answer.recommendedAction, answer.decision!.action);
  assert.equal(answer.decision!.from, 'tactical');
  assert.ok(answer.decision!.ruleIds.includes('fps-planted'));
  assert.ok(answer.steps[0].includes('SPIKE PLANTED'), 'the tactical steps lead');
  assert.ok(
    answer.steps.some((line) => line.startsWith('Live coach reference: Hold the doorway')),
    'the tied live step is kept as supplementary reference',
  );
  assert.equal(answer.confidence, 'medium');
  assert.equal(
    answer.warnings.some((line) => /live coach did not answer/i.test(line)),
    false,
    'a live answer must not claim the live coach did not answer',
  );
  assert.ok(answer.evidence.some((line) => line.includes('Live coach')));
});

test('generic live settings that ignore the HUD do not replace the screenshot steps', () => {
  const payload = livePayload({
    summary: 'These settings fit most players.',
    steps: ['Use 800 DPI and 0.35 sensitivity', 'Lower graphics settings'],
    loadout_or_settings: ['800 DPI', '0.35 sens'],
  });
  const screenshot = read({
    objectiveText: 'SPIKE PLANTED',
    keywords: ['spike', 'planted'],
  });
  assert.equal(liveAnswerReferencesEvidence(payload, screenshot), false);
  const answer = fromLivePayload(payload, {
    question: 'What next?',
    language: 'en',
    gameMatch: match,
    screenshot,
  });
  assert.ok(answer.steps[0].includes('SPIKE PLANTED'), 'the screenshot objective leads the steps');
  assert.ok(answer.warnings.some((line) => /did not cite the visible HUD/i.test(line)));
  assert.ok(answer.alternative.includes('not tied to the visible HUD'));
  assert.equal(answer.confidence, 'medium');
});

test('a live answer with no screenshot stays a low-confidence live note', () => {
  const payload = livePayload({
    summary: 'General game guidance.',
    steps: ['Check the objective on screen'],
  });
  const answer = fromLivePayload(payload, {
    question: 'What next?',
    language: 'en',
    gameMatch: match,
    screenshot: null,
  });
  assert.equal(answer.source, 'live');
  assert.equal(answer.confidence, 'low');
  assert.ok(answer.warnings.some((line) => /No screenshot was attached/i.test(line)));
});

test('the HUD read from the screenshot travels in the live request and the grounded live steps come back', async () => {
  const originalFetch = globalThis.fetch;
  const requests: Array<{ url: string; body: Record<string, unknown> }> = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    requests.push({ url: String(input), body: JSON.parse(String(init?.body || '{}')) as Record<string, unknown> });
    return new Response(
      JSON.stringify({
        ok: true,
        markdown: '## VALORANT\nSpike is planted at Site A.',
        structured: {
          game: 'VALORANT',
          topic: 'objective steps from the visible HUD',
          summary: 'Spike is planted; hold the doorway and listen for the defuse.',
          steps: ['Hold the doorway to Site A and listen for the defuse', 'Check SPIKE PLANTED before peeking the site'],
          loadout_or_settings: [],
          pro_tips: [],
          sources: [{ title: 'VALORANT guide', url: 'https://example.com/valorant' }],
          language: 'en',
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;
  try {
    const answer = await buildCoachAnswer({
      question: 'What should I do next?',
      language: 'en',
      gameMatch: { ...match, game: { ...valorant, catalogue: true } },
      screenshot: read(),
      history: [],
    });
    assert.ok(requests.length >= 1, 'the live coach was called');
    const body = requests[0].body;
    const sent = String(body.question || '');
    assert.ok(sent.includes('VALORANT (confirmed 90%): SPIKE PLANTED (objective, 82%)'));
    assert.ok(sent.includes('Question: What should I do next?'));
    assert.ok(sent.includes('read 1970-01-01T00:00:00.001Z'));
    assert.ok(sent.includes('confidence 82-82%'));
    assert.ok(sent.includes('never invent'));
    assert.equal(body.game, 'VALORANT');
    assert.equal(answer.source, 'live');
    assert.ok(answer.recommendedAction.includes('SPIKE PLANTED'), 'the decision is the tactical one');
    assert.ok(answer.steps[0].includes('SPIKE PLANTED'), 'the tactical steps lead');
    assert.ok(
      answer.steps.some((line) => line.startsWith('Live coach reference: Hold the doorway')),
      'the tied live step is kept as supplementary reference',
    );
    assert.equal(answer.decision?.from, 'tactical');
    assert.ok((answer.decision?.ruleIds.length || 0) > 0);
    assert.ok(answer.evidence.some((line) => line.includes('Live coach')));
    assert.equal(
      answer.warnings.some((line) => /did not cite the visible HUD/i.test(line)),
      false,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('a changed HUD changes the decision and the previous decision is reviewed from evidence only', async () => {
  const first = read({
    ocr: {
      status: 'native',
      engine: 'browser TextDetector',
      lines: [
        { id: 'l1', text: 'SPIKE PLANTED', confidence: 0.82, box: { x: 0.4, y: 0.05, w: 0.2, h: 0.05 } },
        { id: 'l2', text: 'HEALTH 100', confidence: 0.84, box: { x: 0.05, y: 0.9, w: 0.2, h: 0.06 } },
        { id: 'l3', text: 'AMMO 30 / 90', confidence: 0.83, box: { x: 0.75, y: 0.9, w: 0.2, h: 0.06 } },
      ],
    },
    detections: [
      ...read().detections,
      {
        id: 'ocr-health',
        kind: 'health',
        box: { x: 0.05, y: 0.9, w: 0.2, h: 0.06 },
        label: 'Health value (OCR)',
        detail: 'OCR read a health value: "HEALTH 100"',
        confidence: 0.84,
        evidence: 'ocr',
        text: 'HEALTH 100',
      },
      {
        id: 'ocr-ammo',
        kind: 'ammo',
        box: { x: 0.75, y: 0.9, w: 0.2, h: 0.06 },
        label: 'Ammo value (OCR)',
        detail: 'OCR read an ammo value: "AMMO 30 / 90"',
        confidence: 0.83,
        evidence: 'ocr',
        text: 'AMMO 30 / 90',
      },
    ],
  });
  const firstAnswer = await buildCoachAnswer({
    question: 'What should I do next?',
    language: 'en',
    gameMatch: match,
    screenshot: first,
    history: [],
  });
  assert.ok(firstAnswer.recommendedAction.includes('SPIKE PLANTED'));
  assert.ok(firstAnswer.state!.fields.some((field) => field.key === 'health' && field.value === 'HEALTH 100'));
  const firstTurn = {
    id: 'turn-1',
    question: 'What should I do next?',
    screenshotId: first.id,
    screenshotName: first.name,
    answeredAt: 1,
    answer: firstAnswer,
    state: firstAnswer.state || null,
  };

  const second = read({
    ocr: {
      status: 'native',
      engine: 'browser TextDetector',
      lines: [
        { id: 'l1b', text: 'SPIKE PLANTED', confidence: 0.82, box: { x: 0.4, y: 0.05, w: 0.2, h: 0.05 } },
        { id: 'l2b', text: 'HEALTH 18', confidence: 0.84, box: { x: 0.05, y: 0.9, w: 0.2, h: 0.06 } },
        { id: 'l3b', text: 'AMMO 4 / 12', confidence: 0.83, box: { x: 0.75, y: 0.9, w: 0.2, h: 0.06 } },
      ],
    },
    detections: [
      {
        id: 'ocr-1b',
        kind: 'objective',
        box: { x: 0.4, y: 0.05, w: 0.2, h: 0.05 },
        label: 'Objective text (OCR)',
        detail: 'OCR read "SPIKE PLANTED"',
        confidence: 0.82,
        evidence: 'ocr',
        text: 'SPIKE PLANTED',
      },
      {
        id: 'ocr-health-2',
        kind: 'health',
        box: { x: 0.05, y: 0.9, w: 0.2, h: 0.06 },
        label: 'Health value (OCR)',
        detail: 'OCR read a health value: "HEALTH 18"',
        confidence: 0.84,
        evidence: 'ocr',
        text: 'HEALTH 18',
      },
      {
        id: 'ocr-ammo-2',
        kind: 'ammo',
        box: { x: 0.75, y: 0.9, w: 0.2, h: 0.06 },
        label: 'Ammo value (OCR)',
        detail: 'OCR read an ammo value: "AMMO 4 / 12"',
        confidence: 0.83,
        evidence: 'ocr',
        text: 'AMMO 4 / 12',
      },
    ],
  });
  const secondAnswer = await buildCoachAnswer({
    question: 'What should I do now?',
    language: 'en',
    gameMatch: match,
    screenshot: second,
    history: [firstTurn],
  });
  assert.notEqual(secondAnswer.recommendedAction, firstAnswer.recommendedAction);
  assert.ok(secondAnswer.recommendedAction.includes('18'), 'the new health value is used in the decision');
  assert.ok(secondAnswer.recommendedAction.includes('AMMO 4 / 12'), 'the new ammo value is shown');
  assert.equal(secondAnswer.decision?.ruleIds[0], 'critical-health');
  assert.ok(secondAnswer.decision?.ruleIds.includes('low-ammo'));
  assert.ok(
    secondAnswer.changes?.some((change) => change.key === 'health' && change.before === 'HEALTH 100' && change.after === 'HEALTH 18'),
    'the health change is recorded',
  );
  assert.ok(
    secondAnswer.changes?.some((change) => change.key === 'resources' && change.after === 'AMMO 4 / 12'),
  );
  assert.equal(secondAnswer.review?.verified, true);
  assert.ok(secondAnswer.review?.observation.includes('HEALTH 100') && secondAnswer.review?.observation.includes('HEALTH 18'));
  assert.ok(secondAnswer.alternative.includes('Previous decision'));

  const secondTurn = {
    id: 'turn-2',
    question: 'What should I do now?',
    screenshotId: second.id,
    screenshotName: second.name,
    answeredAt: 2,
    answer: secondAnswer,
    state: secondAnswer.state || null,
  };
  const repeatAnswer = await buildCoachAnswer({
    question: 'And now?',
    language: 'en',
    gameMatch: match,
    screenshot: second,
    history: [firstTurn, secondTurn],
  });
  assert.equal(repeatAnswer.changes?.length || 0, 0);
  assert.equal(repeatAnswer.review?.verified, false);
  assert.ok(
    repeatAnswer.review?.observation.includes('cannot be verified'),
    'the same HUD does not prove the previous decision succeeded',
  );
});
