import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCoachAnswer } from '../answer';
import { fallbackRecords } from '../game-catalog';
import { FALLBACK_PALETTE } from '../screenshot';
import type { GameMatch, ScreenshotRead } from '../types';
import { analyzeWithMultimodalAi } from './client';
import {
  estimateCost,
  orderedFrames,
  resolveMultimodalConfig,
  supportsNativeVideo,
} from './config';
import { extractJsonObject, normalizeAnalysis, parseCoachAnalysis } from './parse';
import { buildCoachUserPrompt, COACH_SYSTEM_PROMPT, MULTIMODAL_PROMPT_VERSION } from './prompt';
import { MultimodalError, type VisualInput } from './types';

const valorant = fallbackRecords().find((entry) => entry.id === 'valorant')!;
const match: GameMatch = {
  game: valorant,
  confidence: 0.9,
  reason: 'Matched from the selected game.',
  candidates: [valorant],
  needsConfirmation: false,
  matchedBy: 'selection',
};

function screenshot(): ScreenshotRead {
  return {
    id: 'shot-mm-1',
    name: 'valorant.png',
    kind: 'image',
    width: 1600,
    height: 900,
    aspect: 1.777,
    orientation: 'landscape',
    readable: true,
    brightness: 0.35,
    saturation: 0.4,
    contrast: 0.5,
    colors: ['#0b1220', '#ff4655'],
    palette: FALLBACK_PALETTE,
    hints: [],
    ocr: {
      status: 'native',
      engine: 'browser TextDetector',
      lines: [{ id: 'l1', text: 'SPIKE PLANTED', confidence: 0.82, box: null }],
    },
    detections: [],
    hudCandidates: [],
    objectiveText: 'SPIKE PLANTED',
    keywords: ['spike'],
    facts: ['Screen size 1600×900'],
    previewUrl: 'blob:local',
    createdAt: 1,
  };
}

function imageVisual(): VisualInput {
  return {
    kind: 'image',
    name: 'valorant.png',
    mimeType: 'image/jpeg',
    dataUrl: 'data:image/jpeg;base64,AAAA',
    width: 1600,
    height: 900,
    preparedBy: 'test',
  };
}

function frameVisual(): VisualInput {
  return {
    kind: 'video',
    name: 'clip.mp4',
    mimeType: 'image/jpeg',
    frames: [
      { dataUrl: 'data:image/jpeg;base64,QkJC', timestampSec: 4 },
      { dataUrl: 'data:image/jpeg;base64,QUFB', timestampSec: 1 },
      { dataUrl: 'data:image/jpeg;base64,Q0ND', timestampSec: 7 },
    ],
    durationSec: 8,
    nativeVideo: false,
    preparedBy: 'test',
  };
}

function modelAnswer(overrides: Record<string, unknown> = {}) {
  return {
    language: 'en',
    game: {
      name: 'VALORANT',
      genre: 'tactical FPS',
      confidence: 0.92,
      evidence: ['SPIKE PLANTED banner', 'ability HUD'],
    },
    hud: [
      { label: 'Objective', value: 'SPIKE PLANTED', confidence: 0.9, visible: true },
      { label: 'Health', value: '18', confidence: 0.7, visible: true },
    ],
    player: { description: 'attacker holding the site doorway', state: 'low health' },
    environment: 'A site, indoor doorway',
    visibleEvents: [
      { timestamp: '0.0s', event: 'player backs off from the doorway', evidence: 'position changes across frames' },
    ],
    situation: 'The spike is planted but the player is low health and exposed to a retake angle.',
    mistakes: [
      { mistake: 'standing in the open doorway', evidence: 'player is visible in the middle of the frame', impact: 'easy pre-aim target' },
    ],
    opportunities: [
      { opportunity: 'use the doorway as a one-way hold', evidence: 'doorway is to the player left', action: 'hold the corner and listen' },
    ],
    objective: 'Defend the planted spike until detonation.',
    recommendedAction: 'Fall back to the corner and hold the doorway with audio cues instead of peeking.',
    steps: ['Step back behind the wall', 'Listen for defuse steps', 'Peek only after the audio cue'],
    teaching: {
      concept: 'Off-angle holding',
      explanation: 'standing at the wall edge changes the timing of the duel in your favour',
      drill: 'in five deathmatches, hold each corner from one step back',
    },
    facts: ['SPIKE PLANTED is shown at the top', 'The player is at 18 health'],
    inferences: [
      { claim: 'at least one defender is retaking from the right', basis: 'audio cues are not visible; inferred from game context', confidence: 0.4 },
    ],
    unknowns: ['The exact enemy positions are not visible', 'The timer value is not legible'],
    confidence: 'high',
    followUps: ['What should I check before peeking the doorway?'],
    ...overrides,
  };
}

function stubFetch(handler: (url: string, init?: RequestInit) => Response | Promise<Response>): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) =>
    handler(String(input), init)) as typeof fetch;
}

test('the multimodal prompt asks for game detection, HUD, video chronology, facts vs inference and unknowns', () => {
  assert.ok(COACH_SYSTEM_PROMPT.includes('game'));
  assert.ok(COACH_SYSTEM_PROMPT.includes('HUD'));
  assert.ok(COACH_SYSTEM_PROMPT.includes('chronological'));
  assert.ok(COACH_SYSTEM_PROMPT.includes('inferences'));
  assert.ok(COACH_SYSTEM_PROMPT.includes('unknowns'));
  assert.ok(COACH_SYSTEM_PROMPT.includes('Return ONLY one valid JSON object'));
  const user = buildCoachUserPrompt({
    question: 'چه کار کنم؟',
    language: 'fa',
    languageName: 'Persian',
    gameName: 'VALORANT',
    visual: frameVisual(),
    auxiliaryHud: 'SPIKE PLANTED (82% ocr)',
    previousTurns: [{ question: 'where am I?', answer: 'A site' }],
  });
  assert.ok(user.includes(MULTIMODAL_PROMPT_VERSION));
  assert.ok(user.includes('Answer language: fa'));
  assert.ok(user.includes('Player question: چه کار کنم؟'));
  assert.ok(user.includes('Frame 1/3'));
  assert.ok(user.includes('Optional local OCR/pixel context'));
  assert.ok(user.includes('original schema') === false);
  assert.ok(user.includes('"visibleEvents"'));
});

test('structured analysis parser accepts fenced JSON and snake_case keys, and rejects empty output', () => {
  const fenced = extractJsonObject('```json\n{"situation":"ok","recommended_action":"do x"}\n```');
  assert.ok(fenced);
  const analysis = normalizeAnalysis(
    {
      situation: 'Spike is planted.',
      recommended_action: 'Hold the doorway.',
      steps: ['Hold', 'Listen'],
      visible_events: [{ time: '1.0s', event: 'enemy crosses', evidence: 'frame 2' }],
      facts: ['SPIKE PLANTED visible'],
      inferences: [{ claim: 'enemy right', basis: 'game sense', confidence: 0.4 }],
      unknowns: ['timer not readable'],
      confidence: 'medium',
    },
    'fa',
  );
  assert.equal(analysis.situation, 'Spike is planted.');
  assert.equal(analysis.recommendedAction, 'Hold the doorway.');
  assert.equal(analysis.visibleEvents[0].timestamp, '1.0s');
  assert.equal(analysis.facts[0], 'SPIKE PLANTED visible');
  assert.equal(analysis.inferences[0].confidence, 0.4);
  assert.equal(analysis.confidence, 'medium');
  assert.throws(() => parseCoachAnalysis('not json'), MultimodalError);
  assert.throws(() => normalizeAnalysis({}), MultimodalError);
});

test('provider selection, native video support and cost estimates are driven by the configured model', () => {
  const cfg = resolveMultimodalConfig({
    provider: 'pollinations',
    model: 'google/gemini-3.8-flash',
    apiKey: 'sk-test',
  });
  assert.equal(cfg.provider, 'pollinations');
  assert.equal(cfg.model, 'google/gemini-3.8-flash');
  assert.equal(supportsNativeVideo('pollinations', 'google/gemini-3.8-flash'), true);
  assert.equal(supportsNativeVideo('pollinations', 'openai/gpt-6-luna'), false);
  assert.equal(supportsNativeVideo('gemini', 'gemini-2.5-flash'), true);
  const cost = estimateCost('pollinations', 'openai/gpt-6-luna', {
    promptTokens: 1000,
    completionTokens: 500,
  });
  assert.ok(cost);
  assert.equal(cost!.currency, 'pollen');
  assert.ok((cost!.amount || 0) > 0);
  assert.equal(cost!.amount, Number(((1000 / 1e6) * 0.075 + (500 / 1e6) * 0.375).toFixed(8)));
  const frames = orderedFrames(frameVisual());
  assert.deepEqual(
    frames.map((entry) => entry.timestampSec),
    [1, 4, 7],
  );
});

test('OpenAI-compatible provider sends the actual image, keeps frame order, and returns usage', async () => {
  let capturedUrl = '';
  let capturedBody: Record<string, unknown> = {};
  let capturedAuth = '';
  const fetchImpl = stubFetch((url, init) => {
    capturedUrl = url;
    capturedAuth = String((init?.headers as Record<string, string>)?.Authorization || '');
    capturedBody = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: JSON.stringify(modelAnswer()) } }],
        usage: { prompt_tokens: 1234, completion_tokens: 456, total_tokens: 1690 },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  });
  const result = await analyzeWithMultimodalAi({
    visual: frameVisual(),
    question: 'What happened?',
    language: 'en',
    config: {
      provider: 'pollinations',
      model: 'openai/gpt-6-luna',
      apiKey: 'sk-test',
      baseUrl: 'https://gen.pollinations.ai/v1',
    },
    fetchImpl,
  });
  assert.equal(capturedUrl, 'https://gen.pollinations.ai/v1/chat/completions');
  assert.equal(capturedAuth, 'Bearer sk-test');
  const messages = capturedBody.messages as Array<{ role: string; content: Array<Record<string, unknown>> }>;
  const parts = messages[1].content;
  const imageParts = parts.filter((part) => part.type === 'image_url');
  assert.equal(imageParts.length, 3, 'three chronological frames are sent');
  const imageUrls = imageParts.map((part) => (part.image_url as { url: string }).url);
  assert.deepEqual(imageUrls, [
    'data:image/jpeg;base64,QUFB',
    'data:image/jpeg;base64,QkJC',
    'data:image/jpeg;base64,Q0ND',
  ]);
  assert.ok(parts.some((part) => part.type === 'text' && String(part.text).includes('1.00s')));
  assert.equal(result.analysis.game.name, 'VALORANT');
  assert.equal(result.analysis.recommendedAction.includes('Fall back to the corner'), true);
  assert.equal(result.telemetry.provider, 'pollinations');
  assert.equal(result.telemetry.model, 'openai/gpt-6-luna');
  assert.equal(result.telemetry.usage?.totalTokens, 1690);
  assert.equal(result.telemetry.frameCount, 3);
  assert.equal(result.telemetry.usedVideo, false);
  assert.ok(result.telemetry.cost?.amount && result.telemetry.cost.amount > 0);
});

test('Gemini provider sends inline image data and parses usageMetadata', async () => {
  let capturedUrl = '';
  let capturedBody: Record<string, unknown> = {};
  const fetchImpl = stubFetch((url, init) => {
    capturedUrl = url;
    capturedBody = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
    return new Response(
      JSON.stringify({
        candidates: [{ content: { parts: [{ text: JSON.stringify(modelAnswer()) }] } }],
        usageMetadata: { promptTokenCount: 900, candidatesTokenCount: 300, totalTokenCount: 1200 },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  });
  const result = await analyzeWithMultimodalAi({
    visual: imageVisual(),
    question: 'What next?',
    language: 'en',
    config: { provider: 'gemini', model: 'gemini-2.5-flash', apiKey: 'AIza-test' },
    fetchImpl,
  });
  assert.ok(capturedUrl.startsWith('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key='));
  const contents = capturedBody.contents as Array<{ parts: Array<Record<string, unknown>> }>;
  assert.ok(contents[0].parts.some((part) => (part.inlineData as { data?: string })?.data === 'AAAA'));
  assert.equal(result.telemetry.usage?.totalTokens, 1200);
  assert.equal(result.telemetry.usage?.promptTokens, 900);
});

test('proxy provider sends the upload to the same-origin endpoint and prefers the analysis payload', async () => {
  const calls: string[] = [];
  const fetchImpl = stubFetch((url) => {
    calls.push(url);
    if (url.includes('aigameria-ask')) {
      return new Response('not found', { status: 404 });
    }
    return new Response(
      JSON.stringify({
        ok: true,
        provider: 'pollinations',
        model: 'google/gemini-3.8-flash',
        elapsed_ms: 1400,
        analysis: modelAnswer(),
        usage: { prompt_tokens: 100, completion_tokens: 200, total_tokens: 300 },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  });
  const result = await analyzeWithMultimodalAi({
    visual: imageVisual(),
    question: 'Where should I stand?',
    language: 'en',
    config: {
      provider: 'proxy',
      proxyUrls: ['/aigameria-ask/api/v1/coach/analyze', '/aigameria-ai/api/v1/coach/analyze'],
    },
    fetchImpl,
  });
  assert.ok(calls.length >= 2);
  assert.equal(result.analysis.situation.includes('Spike is planted'), true);
  assert.equal(result.telemetry.provider, 'pollinations');
  assert.equal(result.telemetry.model, 'google/gemini-3.8-flash');
  assert.equal(result.telemetry.usage?.totalTokens, 300);
});

test('provider errors throw instead of inventing a result', async () => {
  const fetchImpl = stubFetch(
    () =>
      new Response(JSON.stringify({ error: { message: 'invalid api key' } }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      }),
  );
  await assert.rejects(
    () =>
      analyzeWithMultimodalAi({
        visual: imageVisual(),
        question: 'What next?',
        language: 'en',
        config: {
          provider: 'pollinations',
          model: 'google/gemini-3.8-flash',
          apiKey: 'bad-key',
        },
        fetchImpl,
      }),
    (error: unknown) =>
      error instanceof MultimodalError &&
      error.code === 'provider_error' &&
      error.message.includes('invalid api key'),
  );
});

test('buildCoachAnswer uses the multimodal analysis as the primary answer with facts, inferences, telemetry and Persian text', async () => {
  const originalFetch = globalThis.fetch;
  const requests: Array<{ url: string; body: Record<string, unknown> }> = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const body = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
    requests.push({ url, body });
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: JSON.stringify(modelAnswer({ language: 'fa' })) } }],
        usage: { prompt_tokens: 2000, completion_tokens: 500, total_tokens: 2500 },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;
  try {
    const answer = await buildCoachAnswer({
      question: 'الان چه کار کنم؟',
      language: 'fa',
      gameMatch: { ...match, game: { ...valorant, catalogue: true } },
      screenshot: screenshot(),
      visual: imageVisual(),
      multimodalConfig: {
        provider: 'openai-compatible',
        baseUrl: 'https://vision.example.test/v1',
        model: 'coach-vision',
        apiKey: 'test-key',
      },
      history: [],
    });
    assert.equal(answer.source, 'multimodal');
    assert.equal(requests.length, 1, 'the multimodal provider is called before any text live coach');
    assert.equal(requests[0].url, 'https://vision.example.test/v1/chat/completions');
    const messages = requests[0].body.messages as Array<{ role: string; content: Array<Record<string, unknown>> }>;
    const imagePart = messages[1].content.find((part) => part.type === 'image_url');
    assert.ok(imagePart, 'the actual image is uploaded');
    assert.ok(answer.recommendedAction.includes('Fall back to the corner'));
    assert.equal(answer.steps[0], 'Step back behind the wall');
    assert.ok(answer.whatISee.some((line) => line.includes('VALORANT')));
    assert.equal(answer.analysis?.inferences.length, 1);
    assert.equal(answer.analysis?.facts.length >= 2, true);
    assert.ok(answer.uncertainties.some((line) => line.includes('enemy positions')));
    assert.equal(answer.multimodal?.provider, 'openai-compatible');
    assert.equal(answer.multimodal?.model, 'coach-vision');
    assert.equal(answer.multimodal?.usage?.totalTokens, 2500);
    assert.ok(answer.evidence.some((line) => line.includes('Multimodal AI')));
    assert.ok(answer.evidence.some((line) => line.includes('Auxiliary local OCR')));
    assert.ok(answer.decision === undefined);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('a multimodal failure falls back honestly to the local reading and says why', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('vision.example.test')) {
      return new Response(
        JSON.stringify({ error: { message: 'quota exceeded' } }),
        { status: 429, headers: { 'Content-Type': 'application/json' } },
      );
    }
    return new Response('unavailable', { status: 503 });
  }) as typeof fetch;
  try {
    const answer = await buildCoachAnswer({
      question: 'What next?',
      language: 'en',
      gameMatch: match,
      screenshot: screenshot(),
      visual: imageVisual(),
      multimodalConfig: {
        provider: 'openai-compatible',
        baseUrl: 'https://vision.example.test/v1',
        model: 'coach-vision',
        apiKey: 'test-key',
      },
      history: [],
    });
    assert.equal(answer.source, 'local');
    assert.ok(answer.warnings.some((line) => line.includes('Multimodal AI did not answer')));
    assert.ok(answer.warnings.some((line) => line.includes('quota exceeded')));
    assert.ok(answer.uncertainties.some((line) => line.includes('not analysed by a multimodal model')));
    assert.ok(answer.evidence.some((line) => line.includes('Multimodal AI failed')));
  } finally {
    globalThis.fetch = originalFetch;
  }
});
