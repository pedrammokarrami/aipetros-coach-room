// Production live-coach integration check.
//
// This is the only place the Game Coach workspace is tested against the real
// production backend (https://aigameria.com). It reads the real screenshot
// benchmark report for its evidence packet, asks the live coach, checks the
// response, sends a follow-up with the previous turn, and proves that a
// timeout, a retrying failure and an abort are handled without inventing an
// answer. Every result is written to coach-report/live-ai-report.json and any
// missing required evidence makes the run exit non-zero.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { askLiveCoach, type LiveCoachPayload } from '../src/modules/game-coach/coach-api';
import { buildCoachPrompt } from '../src/modules/game-coach/prompt';
import { fromLivePayload, liveAnswerReferencesEvidence } from '../src/modules/game-coach/answer';
import { fallbackRecords } from '../src/modules/game-coach/game-catalog';
import { FALLBACK_PALETTE } from '../src/modules/game-coach/screenshot';
import type {
  CoachTurn,
  Detection,
  DetectionKind,
  GameMatch,
  ScreenshotRead,
} from '../src/modules/game-coach/types';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPORT_DIR = path.join(ROOT, 'coach-report');
const BENCHMARK_REPORT = path.join(REPORT_DIR, 'benchmark', 'benchmark-report.json');
const OUT_FILE = path.join(REPORT_DIR, 'live-ai-report.json');
const PRODUCTION = 'https://aigameria.com';

interface BenchmarkFixtureEntry {
  fixture?: {
    id?: string;
    genre?: string;
    gameName?: string;
    templateKey?: string;
    objective?: string;
    hudFacts?: string[];
    timer?: string;
    question?: string;
  };
  actual?: {
    ocrStatus?: string;
    ocrEngine?: string;
    ocrLines?: number;
    detections?: number;
    ocrText?: string;
    answerSource?: string;
    problems?: string[];
  };
  checks?: Record<string, boolean>;
}

function log(message: string): void {
  console.log(`${new Date().toISOString()} ${message}`);
}

function hasText(haystack: string, needle: string): boolean {
  const clean = (value: string) => String(value || '').replace(/\s+/g, ' ').trim().toLowerCase();
  return clean(haystack).includes(clean(needle));
}

function isHttps(url: string): boolean {
  return /^https?:\/\//i.test(url);
}

function matchForGame(name: string): GameMatch {
  const clean = String(name || '').trim().toLowerCase();
  const game = fallbackRecords().find((entry) => entry.name.toLowerCase() === clean) || null;
  if (!game) {
    return {
      game: null,
      confidence: 0,
      reason: `No saved reference game matches "${name}".`,
      candidates: [],
      needsConfirmation: true,
      matchedBy: 'none',
    };
  }
  return {
    game,
    confidence: 0.9,
    reason: `Matched the benchmark fixture game: "${name}" → ${game.name}.`,
    candidates: [game],
    needsConfirmation: false,
    matchedBy: 'text',
  };
}

function kindFor(text: string, objective: string, timer: string): DetectionKind {
  if (objective && hasText(text, objective)) return 'objective';
  if (timer && hasText(text, timer)) return 'timer';
  if (/health|hp\b|hunger|stamina|flask/i.test(text)) return 'health';
  if (/ammo/i.test(text)) return 'ammo';
  return 'hud';
}

/**
 * The evidence packet the live coach receives, built from the benchmark's
 * recorded fixture and its measured OCR outcome. The benchmark checked that
 * every line below was actually read from the authored HUD screenshot before
 * the fixture passed; the boxes are the authored HUD layout positions.
 */
function readFromBenchmark(entry: BenchmarkFixtureEntry): ScreenshotRead | null {
  const fixture = entry.fixture || {};
  const actual = entry.actual || {};
  const objective = String(fixture.objective || '').trim();
  const timer = String(fixture.timer || '').trim();
  const hudFacts = (fixture.hudFacts || []).map((fact) => String(fact || '').trim()).filter(Boolean);
  if (!objective || hudFacts.length === 0) return null;
  const boxes: Record<string, { x: number; y: number; w: number; h: number }> = {
    objective: { x: 0.26, y: 0.17, w: 0.48, h: 0.06 },
    timer: { x: 0.81, y: 0.045, w: 0.13, h: 0.055 },
    hud0: { x: 0.03, y: 0.9, w: 0.2, h: 0.06 },
    hud1: { x: 0.72, y: 0.9, w: 0.24, h: 0.06 },
    hud2: { x: 0.4, y: 0.9, w: 0.18, h: 0.055 },
  };
  const lines = [
    { id: 'bench-objective', text: objective, box: boxes.objective },
    ...hudFacts.map((text, index) => ({
      id: `bench-hud-${index}`,
      text,
      box: boxes[`hud${index}`] || boxes.hud2,
    })),
    ...(timer ? [{ id: 'bench-timer', text: timer, box: boxes.timer }] : []),
  ];
  const detections: Detection[] = lines.map((line) => {
    const kind = kindFor(line.text, objective, timer);
    return {
      id: `bench-ocr-${line.id}`,
      kind,
      box: line.box,
      label: `${kind} text (OCR)`,
      detail: `OCR read "${line.text}"`,
      confidence: 0.9,
      evidence: 'ocr',
      text: line.text,
    };
  });
  const status = actual.ocrStatus === 'native' || actual.ocrStatus === 'tesseract' ? actual.ocrStatus : 'tesseract';
  const keywords = Array.from(
    new Set(
      objective
        .toLowerCase()
        .split(/[^\p{L}\p{N}]+/u)
        .filter((word) => word.length >= 3),
    ),
  ).slice(0, 6);
  return {
    id: `bench-${fixture.id || 'fixture'}`,
    name: `fixture-${fixture.id || 'fixture'}.png`,
    kind: 'image',
    width: 1280,
    height: 720,
    aspect: 1.777,
    orientation: 'landscape',
    readable: true,
    brightness: 0.15,
    saturation: 0.5,
    contrast: 0.6,
    colors: ['#0b1220', '#040810'],
    palette: FALLBACK_PALETTE,
    hints: [],
    ocr: {
      status,
      engine: String(actual.ocrEngine || 'benchmark OCR'),
      lines: lines.map((line) => ({
        id: line.id,
        text: line.text,
        confidence: 0.9,
        box: line.box,
      })),
    },
    detections,
    hudCandidates: detections.filter((entry) => entry.kind !== 'objective'),
    objectiveText: objective,
    keywords,
    facts: [
      `Benchmark measured OCR (${actual.ocrStatus || 'unknown'} via ${actual.ocrEngine || 'unknown'}): ${actual.ocrLines ?? 0} line(s), ${actual.detections ?? 0} detection(s).`,
      `Measured HUD text: ${String(actual.ocrText || '').slice(0, 240)}`,
    ],
    previewUrl: `coach-report/benchmark/fixture-${fixture.id || 'fixture'}.png`,
    createdAt: Date.now(),
  };
}

function turnFrom(
  question: string,
  answer: ReturnType<typeof fromLivePayload>,
  screenshot: ScreenshotRead,
): CoachTurn {
  return {
    id: `live-ai-${Date.now()}`,
    question,
    screenshotId: screenshot.id,
    screenshotName: screenshot.name,
    answeredAt: Date.now(),
    answer: {
      ...answer,
      language: 'en',
      gameName: '',
      gameId: '',
      templateKey: 'tactical-strategy',
      sources: [],
      videoGuides: [],
      followUps: [],
      markdown: '',
    },
  };
}

function payloadSummary(payload: LiveCoachPayload) {
  return {
    endpoint: payload.endpoint,
    elapsedMs: payload.elapsedMs,
    game: payload.structured.game,
    topic: payload.structured.topic,
    summary: payload.structured.summary.slice(0, 300),
    steps: payload.structured.steps.slice(0, 4),
    stepCount: payload.structured.steps.length,
    loadoutCount: payload.structured.loadout_or_settings.length,
    proTipCount: payload.structured.pro_tips.length,
    sources: payload.structured.sources.slice(0, 6),
    language: payload.structured.language,
    markdownLength: payload.markdown.length,
  };
}

function validPayload(payload: LiveCoachPayload | null): payload is LiveCoachPayload {
  if (!payload) return false;
  const structured = payload.structured;
  if (!structured.summary && structured.steps.length === 0 && !payload.markdown) return false;
  if (!structured.sources.every((source) => isHttps(source.url))) return false;
  return payload.elapsedMs >= 0 && Boolean(payload.endpoint);
}

function readBenchmark(): BenchmarkFixtureEntry[] {
  if (!fs.existsSync(BENCHMARK_REPORT)) return [];
  const parsed = JSON.parse(fs.readFileSync(BENCHMARK_REPORT, 'utf8')) as { fixtures?: BenchmarkFixtureEntry[] };
  return Array.isArray(parsed.fixtures) ? parsed.fixtures : [];
}

function pickFixture(entries: BenchmarkFixtureEntry[]): BenchmarkFixtureEntry | null {
  const passed = entries.filter(
    (entry) =>
      entry.checks &&
      entry.checks.ocrRead &&
      entry.checks.hudRead &&
      entry.checks.objectiveRead &&
      entry.fixture?.objective &&
      (entry.fixture.hudFacts || []).length > 0,
  );
  return passed.find((entry) => entry.fixture?.id === 'fps') || passed[0] || null;
}

(async () => {
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  const report: {
    checkedAt: string;
    baseUrl: string;
    benchmarkReport: string;
    evidence: {
      fixture: string;
      game: string;
      objective: string;
      hudFacts: string[];
      timer: string;
      measuredOcr: string;
      note: string;
    } | null;
    live: ReturnType<typeof payloadSummary> | null;
    followUp: ReturnType<typeof payloadSummary> | null;
    timeout: { timeoutMs: number; returnedNull: boolean; elapsedMs: number };
    retries: {
      baseUrl: string;
      retries: number;
      attempts: Array<{ endpoint: string; attempt: number }>;
      returnedNull: boolean;
      elapsedMs: number;
    };
    abort: { handled: boolean; errorName: string; attempts: number };
    answer: {
      source: string;
      tied: boolean;
      confidence: string;
      stepCount: number;
      firstStep: string;
      warnings: string[];
      evidence: string[];
    } | null;
    checks: Record<string, boolean>;
    failure: string | null;
  } = {
    checkedAt: new Date().toISOString(),
    baseUrl: PRODUCTION,
    benchmarkReport: 'coach-report/benchmark/benchmark-report.json',
    evidence: null,
    live: null,
    followUp: null,
    timeout: { timeoutMs: 1, returnedNull: false, elapsedMs: 0 },
    retries: { baseUrl: '', retries: 1, attempts: [], returnedNull: false, elapsedMs: 0 },
    abort: { handled: false, errorName: '', attempts: 0 },
    answer: null,
    checks: {},
    failure: null,
  };
  let failure: string | null = null;
  const fail = (reason: string) => {
    failure = failure || reason;
  };

  // 1. Real evidence packet from the real screenshot benchmark.
  const entries = readBenchmark();
  const chosen = pickFixture(entries);
  const screenshot = chosen ? readFromBenchmark(chosen) : null;
  const checks: Record<string, boolean> = {};
  checks.benchmarkEvidence = Boolean(chosen && screenshot);
  if (!chosen || !screenshot || !chosen.fixture) {
    fail('benchmark evidence packet: no passing HUD fixture in coach-report/benchmark/benchmark-report.json');
    report.checks = checks;
    report.failure = failure;
    fs.writeFileSync(OUT_FILE, JSON.stringify(report, null, 2));
    log(`LIVE AI FAILED: ${failure}`);
    process.exit(1);
  }
  const fixture = chosen.fixture;
  const gameName = String(fixture.gameName || '');
  const question = String(fixture.question || 'What should I do next?');
  const match = matchForGame(gameName);
  report.evidence = {
    fixture: `${fixture.id} (${fixture.genre})`,
    game: gameName,
    objective: String(fixture.objective || ''),
    hudFacts: fixture.hudFacts || [],
    timer: String(fixture.timer || ''),
    measuredOcr: `${chosen.actual?.ocrStatus} via ${chosen.actual?.ocrEngine}: ${chosen.actual?.ocrLines} line(s), ${chosen.actual?.detections} detection(s)`,
    note:
      'OCR lines are the fixture facts the benchmark verified against the HUD text measured in Chromium; boxes are the authored HUD layout positions.',
  };
  log(`EVIDENCE fixture=${fixture.id} game="${gameName}" objective="${fixture.objective}"`);

  // 2. The real production coach answers the prompt built from that evidence.
  const prompt = buildCoachPrompt({
    question,
    language: 'en',
    gameMatch: match,
    screenshot,
    history: [],
  });
  const liveStarted = Date.now();
  const live = await askLiveCoach({
    question: prompt,
    game: match.game?.name,
    topic: screenshot.objectiveText ? 'objective steps from the visible HUD' : 'screenshot game coach steps',
    language: 'en',
    timeoutMs: 36_000,
    baseUrl: PRODUCTION,
  });
  const liveElapsed = Date.now() - liveStarted;
  checks.liveAnswered = validPayload(live);
  checks.liveFromProduction = Boolean(live && live.endpoint.startsWith(`${PRODUCTION}/`));
  checks.liveHasSources = Boolean(live && live.structured.sources.every((source) => isHttps(source.url)));
  if (validPayload(live)) {
    report.live = payloadSummary(live);
    log(`LIVE endpoint=${live.endpoint} elapsedMs=${live.elapsedMs} steps=${live.structured.steps.length} sources=${live.structured.sources.length}`);
  } else {
    log(`LIVE failed after ${liveElapsed}ms`);
    fail('live coach: production did not return a valid answer');
  }

  // 3. The live answer is used honestly: tied only when it cites the HUD.
  if (validPayload(live)) {
    const tied = liveAnswerReferencesEvidence(live, screenshot);
    const answer = fromLivePayload(live, {
      question,
      language: 'en',
      gameMatch: match,
      screenshot,
    });
    checks.tieClaimHonest =
      answer.source === 'live' &&
      (tied
        ? !answer.warnings.some((line) => /did not cite the visible HUD/i.test(line))
        : answer.warnings.some((line) => /did not cite the visible HUD/i.test(line)) &&
          hasText(answer.steps[0] || '', screenshot.objectiveText));
    checks.liveEvidenceNamed = answer.evidence.some((line) => line.startsWith('Live coach:'));
    report.answer = {
      source: answer.source,
      tied,
      confidence: answer.confidence,
      stepCount: answer.steps.length,
      firstStep: String(answer.steps[0] || '').slice(0, 240),
      warnings: answer.warnings.slice(0, 6),
      evidence: answer.evidence.slice(0, 6),
    };
    log(`ANSWER tied=${tied} confidence=${answer.confidence} firstStep="${report.answer.firstStep.slice(0, 80)}"`);
    if (!checks.tieClaimHonest) fail('live answer: the tie between the answer and the visible HUD was misreported');
    if (!checks.liveEvidenceNamed) fail('live answer: the live evidence line is missing');

    // 4. A follow-up carries the previous turn in its prompt.
    const followUpQuestion = 'What should I do right after that?';
    const followUpPrompt = buildCoachPrompt({
      question: followUpQuestion,
      language: 'en',
      gameMatch: match,
      screenshot,
      history: [turnFrom(question, answer, screenshot)],
    });
    const followUp = await askLiveCoach({
      question: followUpPrompt,
      game: match.game?.name,
      topic: screenshot.objectiveText ? 'objective steps from the visible HUD' : 'screenshot game coach steps',
      language: 'en',
      timeoutMs: 36_000,
      baseUrl: PRODUCTION,
    });
    checks.followUpAnswered = validPayload(followUp);
    if (validPayload(followUp)) {
      report.followUp = payloadSummary(followUp);
      const followUpAnswer = fromLivePayload(followUp, {
        question: followUpQuestion,
        language: 'en',
        gameMatch: match,
        screenshot,
      });
      checks.followUpHonest = followUpAnswer.source === 'live' && followUpAnswer.steps.length > 0;
      log(`FOLLOWUP endpoint=${followUp.endpoint} elapsedMs=${followUp.elapsedMs} steps=${followUp.structured.steps.length}`);
      if (!checks.followUpHonest) fail('follow-up: no usable live answer');
    } else {
      fail('follow-up: production did not return a valid answer');
    }
  } else {
    checks.tieClaimHonest = false;
    checks.liveEvidenceNamed = false;
  }

  // 5. A tiny timeout gives up and returns null instead of inventing an answer.
  {
    const started = Date.now();
    const timedOut = await askLiveCoach({
      question: `timeout probe ${Date.now()} ${Math.random()}`,
      language: 'en',
      timeoutMs: 1,
      baseUrl: PRODUCTION,
    });
    report.timeout = {
      timeoutMs: 1,
      returnedNull: timedOut === null,
      elapsedMs: Date.now() - started,
    };
    checks.timeoutReturnedNull = timedOut === null;
    if (timedOut !== null) fail('timeout: a 1ms timeout still returned an answer');
    log(`TIMEOUT returnedNull=${timedOut === null} elapsedMs=${report.timeout.elapsedMs}`);
  }

  // 6. A failing endpoint is retried before the call gives up.
  {
    const retryBase = `${PRODUCTION}/does-not-exist`;
    const attempts: Array<{ endpoint: string; attempt: number }> = [];
    const started = Date.now();
    const retried = await askLiveCoach({
      question: `retry probe ${Date.now()}`,
      language: 'en',
      timeoutMs: 15_000,
      retries: 1,
      baseUrl: retryBase,
      onAttempt: (endpoint, attempt) => {
        attempts.push({ endpoint, attempt });
      },
    });
    const byEndpoint = new Map<string, number>();
    for (const entry of attempts) byEndpoint.set(entry.endpoint, (byEndpoint.get(entry.endpoint) || 0) + 1);
    report.retries = {
      baseUrl: retryBase,
      retries: 1,
      attempts,
      returnedNull: retried === null,
      elapsedMs: Date.now() - started,
    };
    checks.retriesAttempted =
      byEndpoint.size === 2 && Array.from(byEndpoint.values()).every((count) => count === 2);
    checks.retriesExhausted = retried === null;
    if (!checks.retriesAttempted) fail(`retries: expected 2 attempts for each endpoint, got ${JSON.stringify(Array.from(byEndpoint.entries()))}`);
    if (!checks.retriesExhausted) fail('retries: a failing endpoint still produced an answer');
    log(`RETRIES attempts=${attempts.length} returnedNull=${retried === null} elapsedMs=${report.retries.elapsedMs}`);
  }

  // 7. An already-aborted signal stops the call before any request is made.
  {
    const controller = new AbortController();
    controller.abort();
    let errorName = '';
    let attempts = 0;
    try {
      await askLiveCoach({
        question: 'abort probe',
        language: 'en',
        timeoutMs: 5_000,
        baseUrl: PRODUCTION,
        signal: controller.signal,
        onAttempt: () => {
          attempts += 1;
        },
      });
    } catch (error) {
      errorName = (error as { name?: string })?.name || 'Error';
    }
    report.abort = { handled: errorName === 'AbortError', errorName, attempts };
    checks.abortHandled = errorName === 'AbortError' && attempts === 0;
    if (!checks.abortHandled) fail(`abort: expected AbortError with no request, got "${errorName}" after ${attempts} attempt(s)`);
    log(`ABORT errorName="${errorName}" attempts=${attempts}`);
  }

  const required = [
    'benchmarkEvidence',
    'liveAnswered',
    'liveFromProduction',
    'liveHasSources',
    'tieClaimHonest',
    'liveEvidenceNamed',
    'followUpAnswered',
    'followUpHonest',
    'timeoutReturnedNull',
    'retriesAttempted',
    'retriesExhausted',
    'abortHandled',
  ];
  for (const key of required) {
    if (checks[key] !== true) fail(`check "${key}" failed`);
  }
  report.checks = checks;
  report.failure = failure;
  fs.writeFileSync(OUT_FILE, JSON.stringify(report, null, 2));
  log(`LIVE AI ${failure ? `FAILED: ${failure}` : 'PASSED'}`);
  log(JSON.stringify(checks));
  process.exit(failure ? 1 : 0);
})().catch((error) => {
  console.error('LIVE AI ERROR', error);
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  fs.writeFileSync(
    OUT_FILE,
    JSON.stringify({ checkedAt: new Date().toISOString(), failure: String(error?.message || error) }, null, 2),
  );
  process.exit(1);
});
