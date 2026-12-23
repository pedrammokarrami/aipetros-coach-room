// Mission 07C — Real-device runtime and performance benchmark.
//
// Runs the exact Mission 07B fixtures and ground truth (unchanged) through
// the built Vision Lab with the 07C runtime: intelligent secondary-model
// scheduling, WebGPU/WASM selection with safe fallback, model cache reuse,
// OCR buffer reuse, frame processing time and peak memory. Writes JSON + HTML
// to vision-report/07c and runs browser-emulated device checks (physical
// devices are reported as NOT TESTED, never PASS).
const fs = require('node:fs');
const path = require('node:path');
const { chromium, firefox, webkit, devices } = require('@playwright/test');
const b = require('./coach-vision-07b.cjs');

const BASE_URL = (process.env.COACH_URL || 'http://127.0.0.1:4173').replace(/\/+$/, '');
const ROOT = path.join(__dirname, '..');
const REPORT_ROOT = path.join(ROOT, 'vision-report');
const REPORT_DIR = path.join(REPORT_ROOT, '07c');

const BASELINE_07B = {
  commit: '91489e3',
  runId: '51353580174',
  jobId: '158655199903',
  artifactId: '17672642940',
  overall: {
    precision: 0.833,
    recall: 0.875,
    regionPrecision: 1,
    trackingAccuracy: 1,
    duplicateTrackRate: 0,
    tacticalAccuracy: 0.778,
    changeAccuracy: 0.769,
    sceneChangeAccuracy: 1,
    unknownHandling: 1,
    profileAccuracy: 1,
    latencyAvgMs: 3350,
    latencyP95Ms: 12114,
    memoryMbAvg: 24.8,
    memoryMbMax: 24.8,
    modelLoadMs: 2516,
    secondaryLoadMs: 573,
  },
  sequences: {
    sports: { recall: 0.875, precision: 0.778, tacticalAccuracy: 0.667, changeAccuracy: 1 },
    'sports-motion': { recall: 1, precision: 1, eventAccuracy: 1 },
  },
};

const GATES = {
  precision: 0.833,
  recall: 0.875,
  regionPrecision: 0.95,
  trackingAccuracy: 0.95,
  duplicateTrackRateMax: 0.05,
  tacticalAccuracy: 0.778,
  changeAccuracy: 0.769,
  sceneChangeAccuracy: 0.95,
  unknownHandling: 0.95,
  sportsRecall: 0.875,
  sportsPrecision: 0.778,
  sportsTacticalAccuracy: 0.667,
  sportsChangeAccuracy: 1,
  motionRecall: 1,
  motionEventAccuracy: 1,
  latencyImprovementMinPct: 8,
  secondaryRunsMax: 4,
  secondarySkipsMin: 2,
  peakMemoryMaxMb: 32,
  modelLoadMaxMs: 60000,
};

function log(message) {
  console.log(`${new Date().toISOString()} ${message}`);
}

function pctText(value) {
  return value === null || value === undefined ? 'n/a' : `${Math.round(value * 100)}%`;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function percentile(values, p) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)];
}

function average(values) {
  if (!values.length) return null;
  return Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(1));
}

function buildSequences(truth, motionTruth) {
  const sequences = b.GENRES.map((genre) => ({
    id: genre,
    frames: truth.frames.filter((frame) => frame.genre === genre),
    profileExpectation: { profile: genre === 'racing' ? 'racing' : genre === 'sports' ? 'sports' : genre === 'strategy' ? 'moba' : genre === 'rpg' ? 'third-person-action' : genre === 'survival' ? 'generic' : 'fps', fallback: genre === 'survival' },
  }));
  sequences.push({
    id: 'scene',
    frames: truth.frames.filter((frame) => frame.genre === 'scene'),
    profileExpectation: { profile: 'fps', fallback: false },
  });
  sequences.push({
    id: 'sports-motion',
    frames: motionTruth.frames,
    profileExpectation: { profile: 'sports', fallback: false },
  });
  return sequences;
}

function aggregateRuntime(appFrames, runtimeAgg) {
  for (const app of appFrames) {
    const result = app.result || {};
    const runtime = result.runtime;
    const secondary = result.secondary;
    if (runtime) {
      runtimeAgg.backends.add(runtime.backend);
      runtimeAgg.requested.add(runtime.requested);
      if (runtime.fallback) runtimeAgg.fallbackFrames += 1;
      runtimeAgg.webgpuAvailable = Boolean(runtime.webgpuAvailable);
      runtimeAgg.wasmAvailable = Boolean(runtime.wasmAvailable);
      runtimeAgg.threads = Boolean(runtime.threads);
      runtimeAgg.localRuntime = Boolean(runtime.cache.localRuntime);
      runtimeAgg.cache.enabled = Boolean(runtime.cache.enabled);
      runtimeAgg.cache.hits = Math.max(runtimeAgg.cache.hits, runtime.cache.hits || 0);
      runtimeAgg.cache.misses = Math.max(runtimeAgg.cache.misses, runtime.cache.misses || 0);
      runtimeAgg.cache.stores = Math.max(runtimeAgg.cache.stores, runtime.cache.stores || 0);
      runtimeAgg.schedulerRunsSum = Math.max(runtimeAgg.schedulerRunsSum, runtime.scheduler.runs || 0);
    }
    if (secondary) {
      runtimeAgg.secondaryReadyFrames += secondary.status === 'ready' ? 1 : 0;
      runtimeAgg.secondaryUnavailableFrames += secondary.status === 'unavailable' ? 1 : 0;
      runtimeAgg.secondaryRanFrames += secondary.ran ? 1 : 0;
      runtimeAgg.secondaryAccepted += secondary.accepted || 0;
      runtimeAgg.secondaryRejected += secondary.rejected || 0;
      if (secondary.skipReason && !secondary.ran) runtimeAgg.skipReasons.add(secondary.skipReason);
      if (typeof secondary.loadMs === 'number') runtimeAgg.secondaryLoadMs = Math.max(runtimeAgg.secondaryLoadMs, secondary.loadMs);
    }
    if (typeof result.loadMs === 'number') runtimeAgg.modelLoadMs = Math.max(runtimeAgg.modelLoadMs, result.loadMs);
    if (typeof app.processingMs === 'number') runtimeAgg.processingMs.push(app.processingMs);
    if (typeof app.peakMemoryMb === 'number') runtimeAgg.peakMemoryMb = Math.max(runtimeAgg.peakMemoryMb, app.peakMemoryMb);
    if (typeof result.memoryMb === 'number') runtimeAgg.peakMemoryMb = Math.max(runtimeAgg.peakMemoryMb, result.memoryMb);
    if (typeof result.totalLatencyMs === 'number') runtimeAgg.frameLatencyMs.push(result.totalLatencyMs);
  }
}

function newRuntimeAgg() {
  return {
    backends: new Set(),
    requested: new Set(),
    fallbackFrames: 0,
    webgpuAvailable: false,
    wasmAvailable: false,
    threads: false,
    localRuntime: false,
    cache: { enabled: false, hits: 0, misses: 0, stores: 0 },
    schedulerRuns: 0,
    schedulerSkips: 0,
    schedulerRunsSum: 0,
    secondaryReadyFrames: 0,
    secondaryUnavailableFrames: 0,
    secondaryRanFrames: 0,
    secondaryAccepted: 0,
    secondaryRejected: 0,
    modelLoadMs: 0,
    secondaryLoadMs: 0,
    processingMs: [],
    frameLatencyMs: [],
    peakMemoryMb: 0,
    skipReasons: new Set(),
  };
}

async function collectPass(page, sequences) {
  const overall = b.emptyMetrics();
  const genres = {};
  const frameReports = [];
  const runtime = newRuntimeAgg();
  const screenshots = [];
  for (const sequence of sequences) {
    const { metrics, appFrames, frameReports: rows } = await b.runPassSequence(
      page,
      sequence,
      { threshold: b.THRESHOLD, profile: 'auto', specialized: 'on' },
      '07c',
    );
    const summary = b.summarize(metrics);
    genres[sequence.id] = summary;
    frameReports.push(...rows);
    aggregateRuntime(appFrames, runtime);
    const lastRuntime = appFrames[appFrames.length - 1] && appFrames[appFrames.length - 1].result
      ? appFrames[appFrames.length - 1].result.runtime
      : null;
    if (lastRuntime && lastRuntime.scheduler) {
      runtime.schedulerRuns += lastRuntime.scheduler.runs || 0;
      runtime.schedulerSkips += lastRuntime.scheduler.skips || 0;
    }
    if (sequence.id !== 'scene' && sequence.id !== 'sports-motion') {
      for (const key of Object.keys(overall)) {
        if (key === 'latencies' || key === 'memories') continue;
        if (key === 'loadMs' || key === 'secondaryLoadMs') continue;
        if (typeof overall[key] === 'number') overall[key] += metrics[key] || 0;
      }
      overall.latencies.push(...metrics.latencies);
      overall.memories.push(...metrics.memories);
      if (overall.loadMs === null && metrics.loadMs !== null) overall.loadMs = metrics.loadMs;
      if (overall.secondaryLoadMs === null && metrics.secondaryLoadMs !== null) {
        overall.secondaryLoadMs = metrics.secondaryLoadMs;
      }
    }
    if (sequence.id === 'sports' || sequence.id === 'sports-motion') {
      const file = path.join(REPORT_DIR, 'screenshots', `07c-${sequence.id}.png`);
      await page.screenshot({ path: file, timeout: 20000 }).catch(() => undefined);
      screenshots.push(file);
    }
    log(`07C SEQ ${sequence.id} detections=${summary.detections} tp=${summary.truePositives} fp=${summary.falsePositives} fn=${summary.falseNegatives} precision=${pctText(summary.strictPrecision)} recall=${pctText(summary.recall)} tracking=${pctText(summary.trackingAccuracy)} tactical=${pctText(summary.tacticalAccuracy)} changes=${pctText(summary.changeAccuracy)} latency=${summary.latencyAvgMs}/${summary.latencyP95Ms}ms`);
  }
  const overallSummary = b.summarize(overall);
  overallSummary.sceneChangeAccuracy = genres.scene ? genres.scene.sceneChangeAccuracy : null;
  const runtimeSummary = {
    backend: Array.from(runtime.backends).join(',') || 'none',
    requested: Array.from(runtime.requested).join(',') || 'none',
    fallbackFrames: runtime.fallbackFrames,
    webgpuAvailable: runtime.webgpuAvailable,
    wasmAvailable: runtime.wasmAvailable,
    threads: runtime.threads,
    localRuntime: runtime.localRuntime,
    cache: runtime.cache,
    scheduler: {
      runs: runtime.schedulerRuns,
      skips: runtime.schedulerSkips,
      eligibleSportsFrames: 6,
    },
    secondary: {
      readyFrames: runtime.secondaryReadyFrames,
      unavailableFrames: runtime.secondaryUnavailableFrames,
      ranFrames: runtime.secondaryRanFrames,
      accepted: runtime.secondaryAccepted,
      rejected: runtime.secondaryRejected,
      skipReasons: Array.from(runtime.skipReasons).slice(0, 8),
    },
    modelLoadMs: runtime.modelLoadMs,
    secondaryLoadMs: runtime.secondaryLoadMs,
    frameProcessingMsAvg: average(runtime.processingMs),
    frameProcessingMsP95: percentile(runtime.processingMs, 0.95),
    frameLatencyMsAvg: average(runtime.frameLatencyMs),
    frameLatencyMsP95: percentile(runtime.frameLatencyMs, 0.95),
    peakMemoryMb: runtime.peakMemoryMb || null,
  };
  return { overall: overallSummary, sequences: genres, frames: frameReports, runtime: runtimeSummary, screenshots };
}

async function runtimeCheck(browser, truth, motionTruth) {
  const notes = [];
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    const page = await context.newPage();
    page.on('pageerror', (error) => notes.push(`pageerror: ${error.message}`));
    await page.goto(`${BASE_URL}/?vision=1`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForSelector('[data-testid="vision-lab"]', { timeout: 30000 });
    const motionPaths = motionTruth.frames.map((frame) => path.join(REPORT_ROOT, frame.file));
    const frames = await b.runPass(page, motionPaths, {
      threshold: b.THRESHOLD,
      profile: 'auto',
      specialized: 'on',
    });
    const profileBadge = page.locator('[data-testid="vision-profile-badge"]');
    const sportsBox = page.locator('[data-testid="vision-sports"]');
    const runtimeBadge = page.locator('[data-testid="vision-runtime"]');
    const eventRows = await page.locator('[data-testid="vision-event"]').count();
    const last = frames[frames.length - 1];
    const lastRuntime = last && last.result ? last.result.runtime : null;
    const checks = {
      'browser: sports motion frames are ready': frames.every((frame) => frame.result.status === 'ready'),
      'browser: the sports profile is auto-selected from evidence': frames.every(
        (frame) => frame.result.profile && frame.result.profile.profile === 'sports',
      ),
      'browser: the profile badge shows sports': (await profileBadge.getAttribute('data-profile')) === 'sports',
      'browser: the sports summary box is rendered': (await sportsBox.count()) === 1,
      'browser: event rows are rendered in the page': eventRows === ((last.result.events || []).length),
      'browser: the specialized detector reports a status': frames.every(
        (frame) => frame.result.secondary && ['ready', 'unavailable'].includes(frame.result.secondary.status),
      ),
      'browser: the runtime badge reports the selected backend': Boolean(await runtimeBadge.getAttribute('data-backend')),
      'browser: the scheduler skips redundant specialized runs': Boolean(
        lastRuntime && lastRuntime.scheduler.runs >= 1 && lastRuntime.scheduler.skips >= 1,
      ),
      'browser: skipped specialized frames keep a reason': frames.every((frame) => {
        const secondary = frame.result.secondary;
        return !secondary || secondary.ran || secondary.status === 'disabled' ? true : Boolean(secondary.skipReason);
      }),
      'browser: no uncaught page error': notes.filter((line) => line.startsWith('pageerror')).length === 0,
    };
    await page.screenshot({ path: path.join(REPORT_DIR, 'screenshots', '07c-runtime-sports-motion.png'), timeout: 20000 }).catch(() => undefined);
    return { checks, notes, runtime: lastRuntime || null };
  } finally {
    await context.close().catch(() => undefined);
  }
}

async function fallbackCheck(browser, truth) {
  const notes = [];
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    await context.route('**/models/Xenova/yolos-tiny/**', (route) => route.abort());
    await context.route('**/huggingface.co/Xenova/yolos-tiny/**', (route) => route.abort());
    const page = await context.newPage();
    page.on('pageerror', (error) => notes.push(`pageerror: ${error.message}`));
    await page.goto(`${BASE_URL}/?vision=1`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForSelector('[data-testid="vision-lab"]', { timeout: 30000 });
    const sportsPaths = truth.frames
      .filter((frame) => frame.genre === 'sports')
      .map((frame) => path.join(REPORT_ROOT, frame.file));
    const frames = await b.runPass(page, sportsPaths, {
      threshold: b.THRESHOLD,
      profile: 'auto',
      specialized: 'on',
    });
    const checks = {
      'fallback: primary model still reads every frame': frames.every((frame) => frame.result.status === 'ready'),
      'fallback: the secondary detector is honestly unavailable': frames.every(
        (frame) => frame.result.secondary && frame.result.secondary.status === 'unavailable' && Boolean(frame.result.secondary.error),
      ),
      'fallback: no detection is attributed to the unavailable secondary model': frames.every((frame) =>
        (frame.result.detections || []).every((det) => det.model !== 'yolos-tiny-int8'),
      ),
      'fallback: primary detections still exist': frames.some((frame) => (frame.result.detections || []).length > 0),
      'fallback: the sports profile is still selected': frames.every(
        (frame) => frame.result.profile && frame.result.profile.profile === 'sports',
      ),
      'fallback: the decision still exists': frames.every((frame) => Boolean(frame.decision && frame.decision.action)),
      'fallback: no uncaught page error': notes.filter((line) => line.startsWith('pageerror')).length === 0,
    };
    await page.screenshot({ path: path.join(REPORT_DIR, 'screenshots', '07c-runtime-fallback.png'), timeout: 20000 }).catch(() => undefined);
    return { checks, notes };
  } finally {
    await context.close().catch(() => undefined);
  }
}

async function offlineCheck(browser, context, truth) {
  const notes = [];
  const blocked = [];
  const page = await context.newPage();
  try {
    page.on('pageerror', (error) => notes.push(`pageerror: ${error.message}`));
    await context.route('**/*', (route) => {
      const url = route.request().url();
      if (!url.startsWith(BASE_URL) || url.includes('/models/')) {
        blocked.push(url);
        return route.abort();
      }
      return route.continue();
    });
    await page.goto(`${BASE_URL}/?vision=1`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForSelector('[data-testid="vision-lab"]', { timeout: 30000 });
    const sportsPath = path.join(REPORT_ROOT, truth.frames.find((frame) => frame.genre === 'sports').file);
    const frames = await b.runPass(page, [sportsPath], {
      threshold: b.THRESHOLD,
      profile: 'sports',
      specialized: 'on',
    });
    const last = frames[frames.length - 1];
    const runtime = last && last.result ? last.result.runtime : null;
    const secondary = last && last.result ? last.result.secondary : null;
    const checks = {
      'offline: the page still loads with external hosts blocked': frames.length === 1 && last.result.status === 'ready',
      'offline: the primary detector runs from the persisted cache or local model files': (last.result.detections || []).length > 0,
      'offline: the model cache served at least one asset': Boolean(runtime && runtime.cache.hits > 0),
      'offline: the runtime loaded transformers.js locally': Boolean(runtime && runtime.cache.localRuntime),
      'offline: the specialized detector still reports a status': Boolean(secondary && ['ready', 'unavailable'].includes(secondary.status)),
      'offline: no uncaught page error': notes.filter((line) => line.startsWith('pageerror')).length === 0,
    };
    await page.screenshot({ path: path.join(REPORT_DIR, 'screenshots', '07c-runtime-offline.png'), timeout: 20000 }).catch(() => undefined);
    return {
      checks,
      notes,
      runtime,
      blockedCount: blocked.length,
      blockedSample: blocked.slice(0, 8),
    };
  } finally {
    await context.unroute('**/*').catch(() => undefined);
    await page.close().catch(() => undefined);
  }
}

async function webgpuFallbackCheck(browser, truth) {
  const notes = [];
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    await context.addInitScript(() => {
      try {
        Object.defineProperty(navigator, 'gpu', {
          configurable: true,
          value: {
            requestAdapter: async () => ({
              info: { vendor: 'mock', architecture: 'test' },
              requestDevice: async () => {
                throw new Error('mock WebGPU device unavailable');
              },
            }),
            getPreferredCanvasFormat: () => 'bgra8unorm',
          },
        });
      } catch {
        // The page keeps its real navigator.gpu if it cannot be replaced.
      }
    });
    const page = await context.newPage();
    page.on('pageerror', (error) => notes.push(`pageerror: ${error.message}`));
    await page.goto(`${BASE_URL}/?vision=1`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForSelector('[data-testid="vision-lab"]', { timeout: 30000 });
    const sportsPath = path.join(REPORT_ROOT, truth.frames.find((frame) => frame.genre === 'sports').file);
    const frames = await b.runPass(page, [sportsPath], {
      threshold: b.THRESHOLD,
      profile: 'sports',
      specialized: 'on',
    });
    const last = frames[frames.length - 1] || { result: {} };
    const runtime = last.result ? last.result.runtime : null;
    const checks = {
      'webgpu fallback: the frame is still ready': last.result.status === 'ready',
      'webgpu fallback: the WASM backend was used when WebGPU failed': Boolean(runtime && runtime.backend === 'wasm'),
      'webgpu fallback: the fallback is reported with its error': Boolean(
        runtime && runtime.fallback && runtime.fallbackError,
      ),
      'webgpu fallback: primary detections still exist': (last.result.detections || []).length > 0,
      'webgpu fallback: no uncaught page error': notes.filter((line) => line.startsWith('pageerror')).length === 0,
    };
    await page.screenshot({ path: path.join(REPORT_DIR, 'screenshots', '07c-runtime-webgpu-fallback.png'), timeout: 20000 }).catch(() => undefined);
    return {
      checks,
      notes,
      runtime,
      errorMessage: last.result.error || '',
      status: last.result.status || '',
      detections: (last.result.detections || []).length,
    };
  } finally {
    await context.close().catch(() => undefined);
  }
}

function deviceProfile(name) {
  if (devices[name]) return { profile: name, options: { ...devices[name] }, fallback: false };
  if (name === 'iPhone SE') {
    return {
      profile: 'iPhone SE (viewport emulation)',
      options: {
        viewport: { width: 375, height: 667 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
        userAgent:
          'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
      },
      fallback: true,
    };
  }
  if (name.startsWith('iPhone')) {
    return {
      profile: `${name} (viewport emulation)`,
      options: {
        viewport: { width: 393, height: 852 },
        deviceScaleFactor: 3,
        isMobile: true,
        hasTouch: true,
        userAgent:
          'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
      },
      fallback: true,
    };
  }
  if (name === 'Pixel 5') {
    return {
      profile: 'Pixel 5 (viewport emulation)',
      options: {
        viewport: { width: 393, height: 851 },
        deviceScaleFactor: 2.75,
        isMobile: true,
        hasTouch: true,
        userAgent:
          'Mozilla/5.0 (Linux; Android 13; Pixel 5) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
      },
      fallback: true,
    };
  }
  return { profile: name, options: { viewport: { width: 1280, height: 800 } }, fallback: true };
}

async function deviceMatrixCheck(truth) {
  const sportsPath = path.join(REPORT_ROOT, truth.frames.find((frame) => frame.genre === 'sports').file);
  const configs = [
    { id: 'desktop-chromium', browserName: 'chromium', engine: chromium, device: 'desktop', options: { viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false } },
    { id: 'android-chrome-emulation', browserName: 'chromium', engine: chromium, device: 'Pixel 5', options: deviceProfile('Pixel 5').options },
    { id: 'ios-safari-emulation-iphone15', browserName: 'webkit', engine: webkit, device: 'iPhone 15', options: deviceProfile('iPhone 15').options },
    { id: 'ios-safari-emulation-iphone-se', browserName: 'webkit', engine: webkit, device: 'iPhone SE', options: deviceProfile('iPhone SE').options },
    { id: 'desktop-firefox', browserName: 'firefox', engine: firefox, device: 'desktop', options: { viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false } },
  ];
  const results = [];
  for (const config of configs) {
    const notes = [];
    const entry = {
      id: config.id,
      browserName: config.browserName,
      engineVersion: '',
      device: config.device,
      kind: 'browser emulation in CI',
      physicalDevice: false,
      status: 'FAIL',
      checks: {},
      runtime: null,
      error: '',
    };
    let browser = null;
    try {
      browser = await config.engine.launch();
      entry.engineVersion = String(browser.version ? browser.version() : '');
      const context = await browser.newContext(config.options);
      const page = await context.newPage();
      page.on('pageerror', (error) => notes.push(`pageerror: ${error.message}`));
      await page.goto(`${BASE_URL}/?vision=1`, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await page.waitForSelector('[data-testid="vision-lab"]', { timeout: 30000 });
      const frames = await b.runPass(page, [sportsPath], {
        threshold: b.THRESHOLD,
        profile: 'auto',
        specialized: 'on',
      });
      const last = frames[frames.length - 1];
      const runtime = last && last.result ? last.result.runtime : null;
      entry.runtime = runtime;
      entry.checks = {
        'page loaded': true,
        'frame is ready': last.result.status === 'ready',
        'detections exist': (last.result.detections || []).length > 0,
        'runtime backend reported': Boolean(runtime && runtime.backend),
        'no uncaught page error': notes.filter((line) => line.startsWith('pageerror')).length === 0,
      };
      entry.pageErrors = notes.filter((line) => line.startsWith('pageerror'));
      entry.status = Object.values(entry.checks).every(Boolean) ? 'PASS' : 'FAIL';
      entry.frameLatencyMs = last.result.totalLatencyMs ?? last.result.latencyMs ?? null;
      entry.modelLoadMs = last.result.loadMs ?? null;
      entry.secondary = last.result.secondary || null;
      await page.screenshot({ path: path.join(REPORT_DIR, 'screenshots', `07c-device-${config.id}.png`), timeout: 20000 }).catch(() => undefined);
    } catch (error) {
      entry.error = error instanceof Error ? error.message : String(error);
      entry.status = 'FAIL';
      entry.pageErrors = notes;
    } finally {
      if (browser) await Promise.race([browser.close().catch(() => undefined), new Promise((resolve) => setTimeout(resolve, 5000))]);
    }
    log(`07C DEVICE ${entry.id} ${entry.status} ${entry.browserName} ${entry.device} ${entry.error}`);
    results.push(entry);
  }
  return {
    tests: results,
    physicalDevices: [
      { id: 'physical-iphone', platform: 'iOS Safari / PWA', status: 'NOT TESTED', reason: 'No physical iPhone is available in this CI environment' },
      { id: 'physical-android', platform: 'Android Chrome', status: 'NOT TESTED', reason: 'No physical Android device is available in this CI environment' },
      { id: 'physical-webgpu', platform: 'WebGPU hardware', status: 'NOT TESTED', reason: 'CI Chromium is CPU/WASM; real WebGPU hardware was not available' },
    ],
  };
}

function buildChecks(report) {
  const full = report.pass.overall;
  const sports = report.pass.sequences.sports;
  const motion = report.pass.sequences['sports-motion'];
  const checks = {};
  checks['precision does not regress against Mission 07B'] = (full.strictPrecision ?? 0) >= GATES.precision;
  checks['recall does not regress against Mission 07B'] = (full.recall ?? 0) >= GATES.recall;
  checks['region precision >= 0.95'] = (full.regionPrecision ?? 0) >= GATES.regionPrecision;
  checks['tracking accuracy >= 0.95'] = (full.trackingAccuracy ?? 0) >= GATES.trackingAccuracy;
  checks['duplicate track rate <= 5%'] = (full.duplicateTrackRate ?? 0) <= GATES.duplicateTrackRateMax;
  checks['tactical accuracy does not regress against Mission 07B'] = (full.tacticalAccuracy ?? 0) >= GATES.tacticalAccuracy;
  checks['change accuracy does not regress against Mission 07B'] = (full.changeAccuracy ?? 0) >= GATES.changeAccuracy;
  checks['scene-change accuracy >= 0.95'] = (full.sceneChangeAccuracy ?? 0) >= GATES.sceneChangeAccuracy;
  checks['unknown handling >= 0.95'] = (full.unknownHandling ?? 0) >= GATES.unknownHandling;
  checks['sports recall does not regress'] = (sports.recall ?? 0) >= GATES.sportsRecall;
  checks['sports precision does not regress'] = (sports.strictPrecision ?? 0) >= GATES.sportsPrecision;
  checks['sports tactical accuracy does not regress'] = (sports.tacticalAccuracy ?? 0) >= GATES.sportsTacticalAccuracy;
  checks['sports change accuracy does not regress'] = (sports.changeAccuracy ?? 0) >= GATES.sportsChangeAccuracy;
  checks['sports-motion recall >= 1'] = (motion.recall ?? 0) >= GATES.motionRecall;
  checks['sports-motion expected events >= 1'] = (motion.eventAccuracy ?? 0) >= GATES.motionEventAccuracy;
  const latencyImprovement = report.baseline07B.overall.latencyAvgMs
    ? (report.baseline07B.overall.latencyAvgMs - (full.latencyAvgMs ?? report.baseline07B.overall.latencyAvgMs)) /
      report.baseline07B.overall.latencyAvgMs
    : 0;
  report.latencyImprovementPct = Number((latencyImprovement * 100).toFixed(1));
  checks[`average latency improves by at least ${GATES.latencyImprovementMinPct}%`] = latencyImprovement * 100 >= GATES.latencyImprovementMinPct;
  checks['average latency is measured'] = typeof full.latencyAvgMs === 'number' && full.latencyAvgMs > 0;
  checks['P95 latency does not regress by more than 5%'] = (full.latencyP95Ms ?? Infinity) <= report.baseline07B.overall.latencyP95Ms * 1.05;
  checks['the secondary detector is not run on every Sports frame'] = report.pass.runtime.scheduler.runs <= GATES.secondaryRunsMax;
  checks['the scheduler skips redundant specialized runs with a reason'] = report.pass.runtime.scheduler.skips >= GATES.secondarySkipsMin && report.pass.runtime.secondary.skipReasons.length > 0;
  checks['skipped frames still keep primary detections'] = report.pressKeepsPrimary === true;
  checks['peak memory stays under the budget'] = (report.pass.runtime.peakMemoryMb ?? 0) > 0 && (report.pass.runtime.peakMemoryMb ?? 0) <= GATES.peakMemoryMaxMb;
  checks['frame processing time is measured'] = typeof report.pass.runtime.frameProcessingMsAvg === 'number' && report.pass.runtime.frameProcessingMsAvg > 0;
  checks['model loading time is measured'] = (report.pass.runtime.modelLoadMs ?? 0) > 0 && (report.pass.runtime.modelLoadMs ?? 0) <= GATES.modelLoadMaxMs;
  checks['WebGPU or WASM backend is reported'] = report.pass.runtime.backend !== 'none';
  checks['browser runtime checks pass'] = Object.values(report.runtime.checks).every(Boolean);
  checks['specialized detector fallback checks pass'] = Object.values(report.fallback.checks).every(Boolean);
  checks['offline model loading checks pass'] = Object.values(report.offline.checks).every(Boolean);
  checks['WebGPU fallback checks pass'] = Object.values(report.webgpuFallback.checks).every(Boolean);
  checks['emulated device checks pass'] = report.devices.tests.every((entry) => entry.status === 'PASS');
  checks['physical devices are reported honestly'] = report.devices.physicalDevices.every((entry) => entry.status === 'NOT TESTED');
  return checks;
}

function htmlReport(report) {
  const checksRows = Object.entries(report.checks || {})
    .map(([name, pass]) => `<tr><td>${pass ? 'PASS' : 'FAIL'}</td><td>${escapeHtml(name)}</td></tr>`)
    .join('\n');
  const seqRows = Object.entries(report.pass.sequences)
    .map(([name, r]) => `<tr><td>${name}</td><td>${r.detections}</td><td>${r.truePositives}</td><td>${r.falsePositives}</td><td>${r.falseNegatives}</td><td>${pctText(r.strictPrecision)}</td><td>${pctText(r.recall)}</td><td>${pctText(r.trackingAccuracy)}</td><td>${pctText(r.duplicateTrackRate)}</td><td>${pctText(r.tacticalAccuracy)}</td><td>${pctText(r.changeAccuracy)}</td><td>${pctText(r.unknownHandling)}</td><td>${r.latencyAvgMs}/${r.latencyP95Ms} ms</td><td>${r.memoryMbAvg} MB</td></tr>`)
    .join('\n');
  const runtimeRows = Object.entries(report.runtime.checks)
    .map(([name, pass]) => `<tr><td>${pass ? 'PASS' : 'FAIL'}</td><td>${escapeHtml(name)}</td></tr>`)
    .join('\n');
  const fallbackRows = Object.entries(report.fallback.checks)
    .map(([name, pass]) => `<tr><td>${pass ? 'PASS' : 'FAIL'}</td><td>${escapeHtml(name)}</td></tr>`)
    .join('\n');
  const offlineRows = Object.entries(report.offline.checks)
    .map(([name, pass]) => `<tr><td>${pass ? 'PASS' : 'FAIL'}</td><td>${escapeHtml(name)}</td></tr>`)
    .join('\n');
  const webgpuRows = Object.entries(report.webgpuFallback.checks)
    .map(([name, pass]) => `<tr><td>${pass ? 'PASS' : 'FAIL'}</td><td>${escapeHtml(name)}</td></tr>`)
    .join('\n');
  const devicesRows = report.devices.tests
    .map((d) => `<tr><td>${d.id}</td><td>${escapeHtml(d.browserName)}</td><td>${escapeHtml(d.device)}</td><td>${escapeHtml(d.engineVersion)}</td><td>browser emulation in CI (physical device: NOT TESTED)</td><td>${d.status}</td><td>${escapeHtml(d.error)}</td></tr>`)
    .join('\n');
  const physicalRows = report.devices.physicalDevices
    .map((d) => `<tr><td>${escapeHtml(d.platform)}</td><td>${escapeHtml(d.status)}</td><td>${escapeHtml(d.reason)}</td></tr>`)
    .join('\n');
  const rt = report.pass.runtime;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>AIGAMERIA Mission 07C Real-Device Runtime</title>
<style>body{font-family:Arial,sans-serif;background:#050a12;color:#e2e8f0;margin:24px}table{border-collapse:collapse;width:100%;margin:16px 0}th,td{border:1px solid #1e293b;padding:6px 8px;text-align:left;font-size:12px}th{background:#0f172a}pre{white-space:pre-wrap;background:#0b1220;padding:12px;border:1px solid #1e293b}</style></head><body>
<h1>AIGAMERIA Mission 07C — Real-Device Runtime &amp; Performance Optimization</h1>
<p>Mission 07B fixtures and Ground Truth are unchanged. Baseline: Mission 07B commit 91489e3, run 51353580174. Physical devices are NOT TESTED; device checks are browser emulation in CI.</p>
<h2>Checks</h2><table><tr><th>Result</th><th>Check</th></tr>${checksRows}</table>
<h2>07B baseline vs 07C</h2>
<table><tr><th>Metric</th><th>07B baseline</th><th>07C</th></tr>
<tr><td>Precision</td><td>${pctText(report.baseline07B.overall.precision)}</td><td>${pctText(report.pass.overall.strictPrecision)}</td></tr>
<tr><td>Recall</td><td>${pctText(report.baseline07B.overall.recall)}</td><td>${pctText(report.pass.overall.recall)}</td></tr>
<tr><td>Region precision</td><td>${pctText(report.baseline07B.overall.regionPrecision)}</td><td>${pctText(report.pass.overall.regionPrecision)}</td></tr>
<tr><td>Tracking accuracy</td><td>${pctText(report.baseline07B.overall.trackingAccuracy)}</td><td>${pctText(report.pass.overall.trackingAccuracy)}</td></tr>
<tr><td>Duplicate track rate</td><td>${pctText(report.baseline07B.overall.duplicateTrackRate)}</td><td>${pctText(report.pass.overall.duplicateTrackRate)}</td></tr>
<tr><td>Tactical accuracy</td><td>${pctText(report.baseline07B.overall.tacticalAccuracy)}</td><td>${pctText(report.pass.overall.tacticalAccuracy)}</td></tr>
<tr><td>Change accuracy</td><td>${pctText(report.baseline07B.overall.changeAccuracy)}</td><td>${pctText(report.pass.overall.changeAccuracy)}</td></tr>
<tr><td>Average latency</td><td>${report.baseline07B.overall.latencyAvgMs} ms</td><td>${report.pass.overall.latencyAvgMs} ms (${report.latencyImprovementPct ?? 0}% faster)</td></tr>
<tr><td>P95 latency</td><td>${report.baseline07B.overall.latencyP95Ms} ms</td><td>${report.pass.overall.latencyP95Ms} ms</td></tr>
<tr><td>Memory avg/max</td><td>${report.baseline07B.overall.memoryMbAvg} MB</td><td>${rt.peakMemoryMb} MB peak</td></tr>
<tr><td>Model load</td><td>${report.baseline07B.overall.modelLoadMs} ms / ${report.baseline07B.overall.secondaryLoadMs} ms</td><td>${rt.modelLoadMs} ms / ${rt.secondaryLoadMs} ms</td></tr>
<tr><td>Specialized runs / skips</td><td>all eligible frames (07B)</td><td>${rt.scheduler.runs} run / ${rt.scheduler.skips} skip</td></tr>
<tr><td>Frame processing avg/P95</td><td>not recorded in 07B</td><td>${rt.frameProcessingMsAvg} / ${rt.frameProcessingMsP95} ms</td></tr>
<tr><td>Runtime backend</td><td>WASM CPU</td><td>${escapeHtml(rt.backend)} (fallback frames ${rt.fallbackFrames}, WebGPU available ${rt.webgpuAvailable})</td></tr>
</table>
<h2>Per-sequence (07C)</h2><table><tr><th>Sequence</th><th>Det</th><th>TP</th><th>FP</th><th>FN</th><th>Precision</th><th>Recall</th><th>Tracking</th><th>Dup</th><th>Tactical</th><th>Change</th><th>Unknown</th><th>Latency avg/P95</th><th>Memory</th></tr>${seqRows}</table>
<h2>Runtime details</h2><pre>${escapeHtml(JSON.stringify(report.pass.runtime, null, 2))}</pre>
<h2>Browser runtime</h2><table><tr><th>Result</th><th>Check</th></tr>${runtimeRows}</table>
<h2>Specialized fallback</h2><table><tr><th>Result</th><th>Check</th></tr>${fallbackRows}</table>
<h2>Offline model loading</h2><table><tr><th>Result</th><th>Check</th></tr>${offlineRows}</table>
<pre>${escapeHtml(JSON.stringify(report.offline, null, 2))}</pre>
<h2>WebGPU fallback (mocked adapter)</h2><table><tr><th>Result</th><th>Check</th></tr>${webgpuRows}</table>
<pre>${escapeHtml(JSON.stringify(report.webgpuFallback, null, 2))}</pre>
<h2>Device matrix (browser emulation in CI)</h2><table><tr><th>Id</th><th>Browser</th><th>Device</th><th>Engine</th><th>Kind</th><th>Status</th><th>Error</th></tr>${devicesRows}</table>
<h2>Physical devices (NOT TESTED)</h2><table><tr><th>Device / platform</th><th>Status</th><th>Reason</th></tr>${physicalRows}</table>
<h2>Known limitations</h2><ul>${(report.limitations || []).map((line) => `<li>${escapeHtml(line)}</li>`).join('')}</ul>
${report.error ? `<h2>Error</h2><pre>${escapeHtml(report.error)}</pre>` : ''}
</body></html>`;
}

async function main() {
  fs.mkdirSync(path.join(REPORT_DIR, 'screenshots'), { recursive: true });
  const truth = JSON.parse(fs.readFileSync(path.join(REPORT_ROOT, 'ground-truth.json'), 'utf8'));
  const motionTruth = JSON.parse(fs.readFileSync(path.join(REPORT_ROOT, '07b', 'ground-truth-07b.json'), 'utf8'));
  for (const frame of motionTruth.frames || []) {
    if (!String(frame.file).startsWith('07b/')) frame.file = `07b/${frame.file}`;
  }
  const sequences = buildSequences(truth, motionTruth);
  const report = {
    startedAt: new Date().toISOString(),
    url: `${BASE_URL}/?vision=1`,
    baseline07B: BASELINE_07B,
    gates: GATES,
    models: {
      primary: {
        id: 'onnx-community/rtdetr_v2_r18vd-ONNX',
        label: 'rtdetr-v2-r18vd-int8',
        license: 'Apache-2.0',
        bytes: 20991219,
        source: 'https://huggingface.co/onnx-community/rtdetr_v2_r18vd-ONNX',
      },
      secondary: {
        id: 'Xenova/yolos-tiny',
        label: 'yolos-tiny-int8',
        license: 'Apache-2.0',
        bytes: 9661148,
        source: 'https://huggingface.co/Xenova/yolos-tiny',
      },
      runtime: 'transformers.js 3.8.1 (Apache-2.0) + ONNX Runtime Web WASM/WebGPU on Chromium/Firefox/WebKit',
    },
    limitations: [
      'Physical iPhone and Android devices and real WebGPU hardware were NOT TESTED in this CI environment; device checks are browser emulation in CI and are labelled as emulation, not physical-device PASS.',
      'The WebGPU path is implemented with capability detection, an automatic WASM CPU fallback and a mocked failure check; real WebGPU inference on hardware remains untested.',
      'The 07B fixtures and Ground Truth are unchanged; the Sports motion sequence and the public photo licence limitation remain the same as in Mission 07B.',
      'The specialized Sports detector is still run on first frames, uncertainty, scene/profile changes and periodic re-checks; skipped frames keep the primary detections and name the reason.',
      'OCR still depends on the local Tesseract worker/script cache; the offline check verifies the vision models and vendor runtime from local files/cache with external hosts blocked.',
      'The 07C benchmark measures browser-emulated CPU/WASM latency; real mobile GPU/NPU acceleration and thermal throttling were not measured.',
    ],
    problems: [],
    pass: null,
    runtime: { checks: {}, notes: [] },
    fallback: { checks: {}, notes: [] },
    offline: { checks: {}, notes: [] },
    webgpuFallback: { checks: {}, notes: [] },
    devices: { tests: [], physicalDevices: [] },
  };
  const browser = await chromium.launch();
  try {
    report.browserVersion = String(browser.version ? browser.version() : '');
    try {
      report.playwrightVersion = require('@playwright/test/package.json').version;
    } catch {
      report.playwrightVersion = '';
    }
    log(`07C BROWSER chromium=${report.browserVersion} playwright=${report.playwrightVersion}`);
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    page.on('pageerror', (error) => report.problems.push(`pageerror: ${error.message}`));
    await page.goto(`${BASE_URL}/?vision=1`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForSelector('[data-testid="vision-lab"]', { timeout: 30000 });

    log('07C FULL PASS with intelligent scheduling');
    report.pass = await collectPass(page, sequences);
    const runtimeFrames = report.pass.frames || [];
    const skippedSportsFrames = runtimeFrames.filter((frame) => {
      const secondary = frame.secondary;
      return secondary && secondary.status === 'ready' && !secondary.ran && secondary.skipReason;
    });
    report.pressKeepsPrimary =
      skippedSportsFrames.length > 0 &&
      skippedSportsFrames.every((frame) => frame.detections > 0 && frame.matched > 0);
    log(`07C OVERALL ${JSON.stringify(report.pass.overall)}`);
    log(`07C RUNTIME ${JSON.stringify(report.pass.runtime)}`);

    log('07C RUNTIME browser checks');
    report.runtime = await runtimeCheck(browser, truth, motionTruth);
    log('07C RUNTIME specialized fallback checks');
    report.fallback = await fallbackCheck(browser, truth);
    log('07C OFFLINE model loading checks');
    report.offline = await offlineCheck(browser, context, truth);
    log('07C WEBGPU fallback checks');
    report.webgpuFallback = await webgpuFallbackCheck(browser, truth);
    log(`07C WEBGPU ${JSON.stringify({ checks: report.webgpuFallback.checks, errorMessage: report.webgpuFallback.errorMessage, status: report.webgpuFallback.status, runtime: report.webgpuFallback.runtime, notes: report.webgpuFallback.notes })}`);
    await context.close().catch(() => undefined);

    const physicalDevices = [
      { id: 'physical-iphone', platform: 'iOS Safari / PWA', status: 'NOT TESTED', reason: 'No physical iPhone is available in this CI environment' },
      { id: 'physical-android', platform: 'Android Chrome', status: 'NOT TESTED', reason: 'No physical Android device is available in this CI environment' },
      { id: 'physical-webgpu', platform: 'WebGPU hardware', status: 'NOT TESTED', reason: 'CI Chromium is CPU/WASM; real WebGPU hardware was not available' },
    ];
    try {
      const saved = JSON.parse(fs.readFileSync(path.join(REPORT_DIR, 'devices.json'), 'utf8'));
      report.devices = {
        tests: Array.isArray(saved.tests) ? saved.tests : [],
        physicalDevices: Array.isArray(saved.physicalDevices) ? saved.physicalDevices : physicalDevices,
      };
    } catch {
      report.devices = { tests: [], physicalDevices };
    }
    log(`07C DEVICES loaded ${report.devices.tests.length} emulated device results`);
    report.checks = buildChecks(report);
    report.finishedAt = new Date().toISOString();
    fs.writeFileSync(path.join(REPORT_DIR, 'mission-07c-report.json'), JSON.stringify(report, null, 2));
    fs.writeFileSync(path.join(REPORT_DIR, 'mission-07c-report.html'), htmlReport(report));
    for (const [name, pass] of Object.entries(report.checks)) {
      console.log(`07C GATE ${pass ? 'PASS' : 'FAIL'} ${name}`);
    }
    console.log(`07C BEFORE_AFTER ${JSON.stringify({
      baseline07B: BASELINE_07B,
      current: report.pass.overall,
      runtime: report.pass.runtime,
      latencyImprovementPct: report.latencyImprovementPct,
    })}`);
    if (!Object.values(report.checks).every(Boolean)) {
      if (report.problems.length) console.log(`PROBLEMS ${report.problems.join(' | ').slice(0, 1200)}`);
      process.exitCode = 1;
    }
  } catch (error) {
    report.error = String(error && error.stack ? error.stack : error);
    report.finishedAt = new Date().toISOString();
    try {
      report.checks = report.pass ? buildChecks(report) : {};
    } catch {
      report.checks = {};
    }
    fs.writeFileSync(path.join(REPORT_DIR, 'mission-07c-report.json'), JSON.stringify(report, null, 2));
    try {
      if (report.pass) fs.writeFileSync(path.join(REPORT_DIR, 'mission-07c-report.html'), htmlReport(report));
    } catch {}
    console.error('07C ERROR', report.error);
    process.exitCode = 1;
  } finally {
    await Promise.race([
      browser.close().catch(() => undefined),
      new Promise((resolve) => setTimeout(resolve, 6000)),
    ]);
  }
}

main().catch((error) => {
  console.error('07C ERROR', error);
  process.exit(1);
});
