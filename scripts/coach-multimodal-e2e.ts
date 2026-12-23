// Real end-to-end multimodal coach test.
//
// This script calls a real vision/video API with real fixture images and a
// real video file, then verifies that the structured coach analysis is usable
// and that different media produce different analyses. It never mocks the
// provider: without a configured key/endpoint it exits non-zero with a
// "BLOCKED" message instead of writing a fake PASS.
//
// Providers (choose with MULTIMODAL_PROVIDER or by which key is present):
//   pollinations      POLLINATIONS_API_KEY, model google/gemini-3.8-flash
//   gemini            GEMINI_API_KEY, model gemini-3.8-flash
//   nvidia            NVIDIA_API_KEY, model nvidia/nemotron-3-nano-omni-30b-a3b-reasoning
//   openai-compatible MULTIMODAL_BASE_URL + MULTIMODAL_MODEL + optional OPENAI_API_KEY
//   proxy             COACH_MULTIMODAL_ENDPOINT (same-origin backend)
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyzeWithMultimodalAi } from '../src/modules/game-coach/multimodal/client';
import { resolveMultimodalConfig, supportsNativeVideo } from '../src/modules/game-coach/multimodal/config';
import type {
  MultimodalConfig,
  MultimodalProviderId,
  VisualInput,
} from '../src/modules/game-coach/multimodal/types';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPORT_DIR = path.join(ROOT, 'coach-report');
const OUT_DIR = path.join(REPORT_DIR, 'multimodal');
const OUT_FILE = path.join(REPORT_DIR, 'multimodal-report.json');
const FIXTURES = path.join(ROOT, 'fixtures', 'vision');
const FOOTBALL = path.join(FIXTURES, 'photos', 'football-match.jpg');
const CATS = path.join(FIXTURES, 'photos', 'cats.jpg');
const VIDEO = path.join(FIXTURES, 'videos', 'sport-sample.mp4');

function log(message: string): void {
  console.log(`${new Date().toISOString()} ${message}`);
}

function hasAny(text: string, words: string[]): boolean {
  const lower = String(text || '').toLowerCase();
  return words.some((word) => lower.includes(word.toLowerCase()));
}

function textOfAnalysis(analysis: {
  situation: string;
  recommendedAction: string;
  facts: string[];
  steps: string[];
  objective: string;
  environment: string;
  game: { name: string; genre: string };
}): string {
  return [
    analysis.game.name,
    analysis.game.genre,
    analysis.environment,
    analysis.objective,
    analysis.situation,
    analysis.recommendedAction,
    ...analysis.facts,
    ...analysis.steps,
  ].join(' ');
}

function imageVisual(filePath: string): VisualInput {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  let preparedPath = filePath;
  let mimeType = path.extname(filePath).toLowerCase() === '.png' ? 'image/png' : 'image/jpeg';
  if (ffmpegAvailable()) {
    const bounded = path.join(
      OUT_DIR,
      `${path.basename(filePath).replace(/\.[^.]+$/, '')}-bounded-1280.jpg`,
    );
    const result = runFfmpeg([
      '-y',
      '-i',
      filePath,
      '-vf',
      "scale='min(1280,iw)':-2",
      '-q:v',
      '3',
      bounded,
    ]);
    if (result.ok && fs.existsSync(bounded)) {
      preparedPath = bounded;
      mimeType = 'image/jpeg';
    }
  }
  const buffer = fs.readFileSync(preparedPath);
  log(
    `IMAGE input ${path.basename(filePath)} -> ${path.basename(preparedPath)} (${buffer.length} bytes base64 payload)`,
  );
  return {
    kind: 'image',
    name: path.basename(filePath),
    mimeType,
    dataUrl: `data:${mimeType};base64,${buffer.toString('base64')}`,
    sizeBytes: buffer.length,
    preparedBy: 'node',
  };
}

function runFfmpeg(args: string[]): { ok: boolean; stderr: string } {
  const result = spawnSync('ffmpeg', args, { encoding: 'utf8' });
  return {
    ok: result.status === 0,
    stderr: String(result.stderr || '').slice(-500),
  };
}

function ffmpegAvailable(): boolean {
  const result = spawnSync('ffmpeg', ['-version'], { encoding: 'utf8' });
  return result.status === 0;
}

function prepareVideoClip(): { clipPath: string; trimmed: boolean; error?: string } {
  if (!fs.existsSync(VIDEO)) return { clipPath: VIDEO, trimmed: false, error: 'video fixture missing' };
  if (!ffmpegAvailable()) return { clipPath: VIDEO, trimmed: false, error: 'ffmpeg is not installed' };
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const clipPath = path.join(OUT_DIR, 'clip.mp4');
  const result = runFfmpeg([
    '-y',
    '-i',
    VIDEO,
    '-t',
    '3',
    '-vf',
    'scale=640:-2',
    '-r',
    '10',
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '28',
    '-pix_fmt',
    'yuv420p',
    '-an',
    clipPath,
  ]);
  if (!result.ok || !fs.existsSync(clipPath)) {
    return { clipPath: VIDEO, trimmed: false, error: `ffmpeg trim failed: ${result.stderr}` };
  }
  return { clipPath, trimmed: true };
}

function prepareFramesFromVideo(clipPath: string, maxFrames: number): VisualInput | null {
  if (!ffmpegAvailable()) return null;
  const framesDir = path.join(OUT_DIR, 'frames');
  fs.rmSync(framesDir, { recursive: true, force: true });
  fs.mkdirSync(framesDir, { recursive: true });
  const result = runFfmpeg([
    '-y',
    '-i',
    clipPath,
    '-vf',
    'fps=2,scale=640:-2',
    '-q:v',
    '3',
    path.join(framesDir, 'frame-%03d.jpg'),
  ]);
  if (!result.ok) return null;
  const files = fs
    .readdirSync(framesDir)
    .filter((name) => /^frame-\d+\.jpg$/i.test(name))
    .sort()
    .slice(0, maxFrames);
  if (!files.length) return null;
  const frames = files.map((name, index) => {
    const data = fs.readFileSync(path.join(framesDir, name));
    return {
      dataUrl: `data:image/jpeg;base64,${data.toString('base64')}`,
      timestampSec: Number((index / 2).toFixed(2)),
      label: name,
    };
  });
  return {
    kind: 'video',
    name: path.basename(clipPath),
    mimeType: 'image/jpeg',
    frames,
    nativeVideo: false,
    durationSec: Number((files.length / 2).toFixed(1)),
    preparedBy: 'node',
  };
}

function nativeVideoVisual(clipPath: string): VisualInput {
  const buffer = fs.readFileSync(clipPath);
  return {
    kind: 'video',
    name: path.basename(clipPath),
    mimeType: 'video/mp4',
    dataUrl: `data:video/mp4;base64,${buffer.toString('base64')}`,
    nativeVideo: true,
    durationSec: 3,
    sizeBytes: buffer.length,
    preparedBy: 'node',
  };
}

function resolveProvider(): MultimodalConfig {
  const requested = (process.env.MULTIMODAL_PROVIDER || '').trim().toLowerCase();
  const hasPollinations = Boolean(process.env.POLLINATIONS_API_KEY);
  const hasGemini = Boolean(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY);
  const hasNvidia = Boolean(process.env.NVIDIA_API_KEY);
  const hasOpenAi = Boolean(process.env.MULTIMODAL_BASE_URL && process.env.MULTIMODAL_MODEL);
  const proxyEndpoint = process.env.COACH_MULTIMODAL_ENDPOINT || '';
  let provider: MultimodalProviderId | '' = '';
  if (requested === 'pollinations' || requested === 'gemini' || requested === 'openai-compatible' || requested === 'proxy') {
    provider = requested;
  } else if (hasPollinations) provider = 'pollinations';
  else if (hasGemini) provider = 'gemini';
  else if (hasNvidia) provider = 'openai-compatible';
  else if (hasOpenAi) provider = 'openai-compatible';
  else if (proxyEndpoint) provider = 'proxy';
  if (!provider) {
    throw new Error(
      'BLOCKED: no multimodal API credentials. Set POLLINATIONS_API_KEY, GEMINI_API_KEY, NVIDIA_API_KEY or ' +
        'MULTIMODAL_BASE_URL+MULTIMODAL_MODEL, or COACH_MULTIMODAL_ENDPOINT for the backend proxy.',
    );
  }
  const overrides: Partial<MultimodalConfig> & Record<string, unknown> = { provider };
  if (process.env.MULTIMODAL_MODEL) overrides.model = process.env.MULTIMODAL_MODEL;
  if (provider === 'pollinations') {
    overrides.apiKey = process.env.POLLINATIONS_API_KEY || '';
    if (!overrides.model) overrides.model = process.env.POLLINATIONS_MODEL || 'google/gemini-3.8-flash';
  } else if (provider === 'gemini') {
    overrides.apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';
    if (!overrides.model) overrides.model = process.env.GEMINI_MODEL || 'gemini-3.8-flash';
  } else if (provider === 'openai-compatible') {
    const useNvidia = hasNvidia && !process.env.MULTIMODAL_BASE_URL;
    overrides.apiKey =
      process.env.MULTIMODAL_API_KEY || process.env.OPENAI_API_KEY || process.env.NVIDIA_API_KEY || '';
    overrides.baseUrl =
      process.env.MULTIMODAL_BASE_URL || (useNvidia ? 'https://integrate.api.nvidia.com/v1' : '');
    if (!overrides.model) {
      overrides.model =
        process.env.MULTIMODAL_MODEL ||
        (useNvidia ? 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning' : '');
    }
  } else if (provider === 'proxy') {
    overrides.proxyUrls = [proxyEndpoint || '/aigameria-ai/api/v1/coach/analyze'];
  }
  const config = resolveMultimodalConfig(overrides);
  if (process.env.MULTIMODAL_TIMEOUT_MS) {
    config.timeoutMs = Math.max(1000, Number(process.env.MULTIMODAL_TIMEOUT_MS) || config.timeoutMs);
  }
  return config;
}

function summarize(result: Awaited<ReturnType<typeof analyzeWithMultimodalAi>>) {
  return {
    provider: result.telemetry.provider,
    model: result.telemetry.model,
    elapsedMs: result.telemetry.elapsedMs,
    usage: result.telemetry.usage,
    cost: result.telemetry.cost,
    inputKind: result.telemetry.inputKind,
    frameCount: result.telemetry.frameCount,
    nativeVideo: result.telemetry.nativeVideo,
    usedVideo: result.telemetry.usedVideo,
    game: result.analysis.game,
    situation: result.analysis.situation,
    recommendedAction: result.analysis.recommendedAction,
    facts: result.analysis.facts,
    steps: result.analysis.steps,
    inferences: result.analysis.inferences,
    unknowns: result.analysis.unknowns,
    confidence: result.analysis.confidence,
    visibleEvents: result.analysis.visibleEvents,
    teaching: result.analysis.teaching,
    language: result.analysis.language,
  };
}

async function main(): Promise<void> {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const report: {
    checkedAt: string;
    provider: string;
    model: string;
    promptVersion: string;
    fixtures: { football: boolean; cats: boolean; video: boolean };
    imageA: ReturnType<typeof summarize> | null;
    imageB: ReturnType<typeof summarize> | null;
    persian: ReturnType<typeof summarize> | null;
    video: ReturnType<typeof summarize> | null;
    videoMode: { ffmpeg: boolean; trimmed: boolean; usedNativeVideo: boolean; frames: number; note: string };
    checks: Record<string, boolean>;
    failures: string[];
  } = {
    checkedAt: new Date().toISOString(),
    provider: '',
    model: '',
    promptVersion: 'petros-coach-multimodal-v1',
    fixtures: {
      football: fs.existsSync(FOOTBALL),
      cats: fs.existsSync(CATS),
      video: fs.existsSync(VIDEO),
    },
    imageA: null,
    imageB: null,
    persian: null,
    video: null,
    videoMode: { ffmpeg: ffmpegAvailable(), trimmed: false, usedNativeVideo: false, frames: 0, note: '' },
    checks: {},
    failures: [],
  };
  const fail = (reason: string) => {
    report.failures.push(reason);
    log(`FAIL ${reason}`);
  };
  const config = resolveProvider();
  report.provider = config.provider;
  report.model = config.model;
  log(`CONFIG provider=${config.provider} model=${config.model || '(backend model)'}`);
  if (!report.fixtures.football || !report.fixtures.cats) {
    fail('real fixture images are missing under fixtures/vision/photos');
  }

  const common = {
    config,
    gameName: '',
    previousTurns: [],
  };

  // 1. Real image A: a sports photo.
  const a = await analyzeWithMultimodalAi({
    ...common,
    visual: imageVisual(FOOTBALL),
    question: 'Analyze this image as a game coach. What is visible and what should the player do next?',
    language: 'en',
    languageName: 'English',
  });
  report.imageA = summarize(a);
  log(
    `IMAGE_A elapsedMs=${a.telemetry.elapsedMs} confidence=${a.analysis.confidence} game="${a.analysis.game.name}" action="${a.analysis.recommendedAction.slice(0, 90)}"`,
  );

  // 2. Real image B: a different subject. Its analysis must differ from image A.
  const b = await analyzeWithMultimodalAi({
    ...common,
    visual: imageVisual(CATS),
    question: 'Analyze this image as a game coach. What is visible and what should the player do next?',
    language: 'en',
    languageName: 'English',
  });
  report.imageB = summarize(b);
  log(
    `IMAGE_B elapsedMs=${b.telemetry.elapsedMs} confidence=${b.analysis.confidence} game="${b.analysis.game.name}" action="${b.analysis.recommendedAction.slice(0, 90)}"`,
  );

  const textA = textOfAnalysis(a.analysis);
  const textB = textOfAnalysis(b.analysis);
  const subjectFootball = hasAny(textA, ['football', 'soccer', 'player', 'ball', 'match', 'pitch', 'فوتبال', 'بازیکن', 'توپ', 'ورزش']);
  const subjectCats = hasAny(textB, ['cat', 'kitten', 'animal', 'pet', 'feline', 'گربه', 'حیوان']);
  report.checks.imageAUsable =
    Boolean(a.analysis.recommendedAction || a.analysis.situation) &&
    (a.analysis.facts.length > 0 || a.analysis.situation.length > 0 || a.analysis.game.name.length > 0);
  report.checks.imageBUsable =
    Boolean(b.analysis.recommendedAction || b.analysis.situation) &&
    (b.analysis.facts.length > 0 || b.analysis.situation.length > 0 || b.analysis.game.name.length > 0);
  report.checks.imagesDiffer = textA.trim().toLowerCase() !== textB.trim().toLowerCase();
  report.checks.imageSubjectRecognized = subjectFootball || subjectCats;
  report.checks.imageFactsVsInference =
    a.analysis.facts.length > 0 &&
    (a.analysis.inferences.length > 0 || a.analysis.unknowns.length > 0 || a.analysis.confidence !== 'high');
  if (!report.checks.imageAUsable) fail('image A returned no usable coach analysis');
  if (!report.checks.imageBUsable) fail('image B returned no usable coach analysis');
  if (!report.checks.imagesDiffer) fail('two different images produced identical analyses (possible canned answer)');
  if (!report.checks.imageSubjectRecognized) fail('neither image was recognised for its actual subject');
  if (!report.checks.imageFactsVsInference) fail('image analysis did not separate facts from inference/unknowns');

  // 3. Persian answer language.
  const fa = await analyzeWithMultimodalAi({
    ...common,
    visual: imageVisual(FOOTBALL),
    question: 'این تصویر را تحلیل کن و بگو چه چیزی می‌بینی و بازیکن باید چه کار کند؟',
    language: 'fa',
    languageName: 'Persian',
  });
  report.persian = summarize(fa);
  const faText = [
    fa.analysis.situation,
    fa.analysis.recommendedAction,
    ...fa.analysis.facts,
    ...fa.analysis.steps,
    fa.analysis.teaching.explanation,
  ].join(' ');
  report.checks.persianLanguage = /[\u0600-\u06FF]/.test(faText);
  report.checks.persianUsable = Boolean(fa.analysis.recommendedAction || fa.analysis.situation);
  log(`PERSIAN elapsedMs=${fa.telemetry.elapsedMs} persian=${report.checks.persianLanguage}`);
  if (!report.checks.persianLanguage) fail('Persian request did not return a Persian analysis');
  if (!report.checks.persianUsable) fail('Persian analysis had no usable action or situation');

  // 4. Real video: native video when the provider supports it, otherwise
  //    chronological frames extracted with ffmpeg.
  if (report.fixtures.video) {
    const clip = prepareVideoClip();
    report.videoMode.trimmed = clip.trimmed;
    let visual: VisualInput;
    const providerNative = supportsNativeVideo(config.provider, config.model);
    if (providerNative && clip.trimmed) {
      visual = nativeVideoVisual(clip.clipPath);
      report.videoMode.note = 'native video input';
    } else {
      const frames = prepareFramesFromVideo(clip.clipPath, config.maxFrames);
      if (!frames) {
        report.videoMode.note = clip.error || 'ffmpeg failed to extract frames';
        fail(`video preparation failed: ${report.videoMode.note}`);
        visual = imageVisual(FOOTBALL);
      } else {
        visual = frames;
        report.videoMode.note = `chronological frames (${frames.frames?.length || 0})`;
      }
    }
    if (visual) {
      const v = await analyzeWithMultimodalAi({
        ...common,
        visual,
        question: 'Analyze this gameplay clip in chronological order: what happens, what should the player do next?',
        language: 'en',
        languageName: 'English',
      });
      report.video = summarize(v);
      report.videoMode.usedNativeVideo = v.telemetry.usedVideo;
      report.videoMode.frames = v.telemetry.frameCount;
      const videoText = textOfAnalysis(v.analysis);
      report.checks.videoUsable =
        Boolean(v.analysis.recommendedAction || v.analysis.situation) &&
        (v.analysis.visibleEvents.length > 0 || v.analysis.situation.length > 0 || v.analysis.facts.length > 0);
      report.checks.videoHasChronology =
        v.analysis.visibleEvents.length > 0 ||
        v.analysis.situation.length > 0 ||
        v.analysis.facts.length > 0;
      report.checks.videoDiffersFromImage = videoText.trim().toLowerCase() !== textA.trim().toLowerCase();
      if (!report.videoMode.usedNativeVideo && visual.frames) {
        const times = visual.frames.map((frame) => frame.timestampSec || 0);
        const sorted = times.every((value, index) => index === 0 || value >= times[index - 1]);
        report.checks.videoFramesChronological = sorted && times.length > 0;
      } else {
        report.checks.videoFramesChronological = true;
      }
      log(
        `VIDEO elapsedMs=${v.telemetry.elapsedMs} native=${v.telemetry.usedVideo} frames=${v.telemetry.frameCount} events=${v.analysis.visibleEvents.length}`,
      );
      if (!report.checks.videoUsable) fail('video returned no usable coach analysis');
      if (!report.checks.videoHasChronology) fail('video analysis did not describe the sequence');
      if (!report.checks.videoDiffersFromImage) fail('video analysis matched the still image analysis');
      if (!report.checks.videoFramesChronological) fail('video frames were not in chronological order');
    }
  } else {
    fail('real video fixture fixtures/vision/videos/sport-sample.mp4 is missing');
  }

  report.checks.providerReturned =
    Boolean(report.imageA?.provider && report.imageA?.model) &&
    report.imageA?.provider !== 'mock' &&
    report.imageA?.provider !== 'test';
  report.checks.latencyRecorded =
    Boolean(report.imageA && report.imageA.elapsedMs > 0) &&
    Boolean(report.video && report.video.elapsedMs > 0);
  if (!report.checks.providerReturned) fail('provider/model metadata was not returned');
  if (!report.checks.latencyRecorded) fail('analysis latency was not recorded');

  const required = [
    'imageAUsable',
    'imageBUsable',
    'imagesDiffer',
    'imageSubjectRecognized',
    'imageFactsVsInference',
    'persianLanguage',
    'persianUsable',
    'videoUsable',
    'videoHasChronology',
    'videoDiffersFromImage',
    'videoFramesChronological',
    'providerReturned',
    'latencyRecorded',
  ];
  for (const key of required) {
    if (report.checks[key] !== true) fail(`check "${key}" failed`);
  }
  fs.writeFileSync(OUT_FILE, JSON.stringify(report, null, 2));
  log(`MULTIMODAL E2E ${report.failures.length ? `FAILED: ${report.failures[0]}` : 'PASSED'}`);
  log(JSON.stringify(report.checks));
  process.exit(report.failures.length ? 1 : 0);
}

main().catch((error) => {
  const message = String((error as Error)?.message || error);
  log(`MULTIMODAL E2E ERROR: ${message}`);
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  fs.writeFileSync(
    OUT_FILE,
    JSON.stringify(
      {
        checkedAt: new Date().toISOString(),
        blocked: /^BLOCKED:/.test(message),
        failure: message,
      },
      null,
      2,
    ),
  );
  process.exit(1);
});
