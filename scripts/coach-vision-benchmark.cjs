// Visual intelligence benchmark across six game genres (FPS, Racing, RPG,
// Sports, Strategy, Survival) plus the scene-change pair.
//
// Ground truth (vision-report/ground-truth.json) was written by the fixture
// generator before this script runs the model. This script uploads the real
// fixture frames into the built Vision Lab in Chromium, lets the app run OCR
// and the real RT-DETRv2 detector + tracker on each frame, and scores the
// returned frames against the ground truth: precision, recall, tracking
// consistency, scene-change accuracy, tactical decision accuracy, unknown
// handling accuracy, OCR-only vs vision-enabled comparison, inference
// latency and memory. Annotated frames and a JSON + HTML report are written
// to vision-report/benchmark for the CI artifact.
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('@playwright/test');

const BASE_URL = (process.env.COACH_URL || 'http://127.0.0.1:4173').replace(/\/+$/, '');
const ROOT = path.join(__dirname, '..');
const REPORT_ROOT = path.join(ROOT, 'vision-report');
const REPORT_DIR = path.join(REPORT_ROOT, 'benchmark');
const GENRES = ['fps', 'racing', 'rpg', 'sports', 'strategy', 'survival'];
const THRESHOLDS = {
  precision: 0.2,
  regionPrecision: 0.5,
  recall: 0.5,
  trackingConsistency: 0.7,
  changeAccuracy: 0.6,
  sceneChangeAccuracy: 0.8,
  tacticalAccuracy: 0.6,
  unknownAccuracy: 0.8,
};

function log(message) {
  console.log(`${new Date().toISOString()} ${message}`);
}

function norm(value) {
  return String(value || '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function ratio(count, total) {
  if (!total) return null;
  return Number((count / total).toFixed(3));
}

function pctText(value) {
  return value === null || value === undefined ? 'n/a' : `${Math.round(value * 100)}%`;
}

function centerInside(detBox, rect, pad = 0.05) {
  if (!detBox) return false;
  const cx = detBox.x + detBox.w / 2;
  const cy = detBox.y + detBox.h / 2;
  return (
    cx >= rect.x - pad &&
    cx <= rect.x + rect.w + pad &&
    cy >= rect.y - pad &&
    cy <= rect.y + rect.h + pad
  );
}

function detectionMatches(det, gtSubject) {
  if (!gtSubject.cocoClasses.includes(norm(det.cocoClass))) return false;
  if (det.className !== gtSubject.gameClass) return false;
  return centerInside(det.box, gtSubject.rect);
}

function isReliable(det) {
  if (det.confidence < 0.55) return false;
  if (det.visibility === 'unknown') return false;
  if (det.className === 'person' || det.className === 'interactive-object') return false;
  return Boolean(det.verified) || det.confidence >= 0.65;
}

function classMatchesCode(code, det) {
  if (code === 'weapons') return det.className === 'weapon';
  if (code === 'vehicles') return det.className === 'vehicle';
  if (code === 'environment') return det.className === 'environment-object';
  if (code === 'player') return det.className === 'player';
  if (code === 'pickups') {
    return det.className === 'health-item' || det.className === 'ammo-pickup';
  }
  return false;
}

function findMatch(detections, gtSubject) {
  return detections.find((det) => detectionMatches(det, gtSubject)) || null;
}

function ruleKeywords(decision) {
  const parts = [
    decision.action,
    decision.reason,
    ...(decision.risks || []),
    ...(decision.priorities || []),
    ...(decision.unknowns || []),
  ];
  return norm(parts.join(' '));
}

function emptyMetrics() {
  return {
    gtSubjects: 0,
    matchedSubjects: 0,
    detections: 0,
    truePositives: 0,
    falsePositives: 0,
    falseNegatives: 0,
    regionTrue: 0,
    regionFalse: 0,
    trackPairs: 0,
    trackPairsStable: 0,
    expectedChanges: 0,
    foundChanges: 0,
    saidChangeFrames: 0,
    actuallyChangeFrames: 0,
    tacticalFrames: 0,
    tacticalPassed: 0,
    unknownChecks: 0,
    unknownPassed: 0,
    ocrOnlyFields: 0,
    visionFields: 0,
    ocrOnlyRules: 0,
    visionRules: 0,
    framesActionChanged: 0,
    frames: 0,
  };
}

function addMetrics(target, source) {
  for (const key of Object.keys(target)) target[key] += source[key] || 0;
}

function summarize(metrics) {
  const precision = ratio(metrics.truePositives, metrics.detections);
  const recall = ratio(metrics.matchedSubjects, metrics.gtSubjects);
  return {
    frames: metrics.frames,
    gtSubjects: metrics.gtSubjects,
    matchedSubjects: metrics.matchedSubjects,
    recall,
    detections: metrics.detections,
    truePositives: metrics.truePositives,
    falsePositives: metrics.falsePositives,
    falseNegatives: metrics.falseNegatives,
    precision,
    falsePositiveRate: ratio(metrics.falsePositives, metrics.detections),
    regionPrecision: ratio(metrics.regionTrue, metrics.detections),
    regionFalseRate: ratio(metrics.regionFalse, metrics.detections),
    regionTrue: metrics.regionTrue,
    regionFalse: metrics.regionFalse,
    trackingConsistency: ratio(metrics.trackPairsStable, metrics.trackPairs),
    trackPairs: metrics.trackPairs,
    trackPairsStable: metrics.trackPairsStable,
    changeAccuracy: ratio(metrics.foundChanges, metrics.expectedChanges),
    expectedChanges: metrics.expectedChanges,
    foundChanges: metrics.foundChanges,
    sceneChangeAccuracy: ratio(metrics.saidChangeFrames, metrics.actuallyChangeFrames),
    sceneChangeFrames: metrics.actuallyChangeFrames,
    tacticalDecisionAccuracy: ratio(metrics.tacticalPassed, metrics.tacticalFrames),
    tacticalFrames: metrics.tacticalFrames,
    tacticalPassed: metrics.tacticalPassed,
    unknownHandlingAccuracy: ratio(metrics.unknownPassed, metrics.unknownChecks),
    unknownChecks: metrics.unknownChecks,
    unknownPassed: metrics.unknownPassed,
    ocrOnlyFields: metrics.ocrOnlyFields,
    visionFields: metrics.visionFields,
    ocrOnlyRules: metrics.ocrOnlyRules,
    visionRules: metrics.visionRules,
    framesActionChanged: metrics.framesActionChanged,
  };
}

function scoreFrame(gtFrame, appFrame, metrics) {
  const status = appFrame.result.status;
  if (status !== 'ready') {
    metrics.frames += 1;
    metrics.gtSubjects += gtFrame.subjects.length;
    metrics.falseNegatives += gtFrame.subjects.length;
    metrics.expectedChanges += gtFrame.expectedChanges.length;
    metrics.actuallyChangeFrames += 1;
    if (gtFrame.sceneChange) metrics.saidChangeFrames += 0;
    return {
      id: gtFrame.id,
      status,
      error: appFrame.result.error || '',
      detections: appFrame.result.detections.length,
    };
  }
  metrics.frames += 1;
  const detections = appFrame.result.detections || [];
  const matched = new Set();
  let tp = 0;
  let fp = 0;
  for (const det of detections) {
    const index = gtFrame.subjects.findIndex(
      (subject, subjectIndex) => !matched.has(subjectIndex) && detectionMatches(det, subject),
    );
    if (index >= 0) {
      matched.add(index);
      tp += 1;
    } else {
      fp += 1;
    }
  }
  metrics.gtSubjects += gtFrame.subjects.length;
  metrics.matchedSubjects += matched.size;
  metrics.detections += detections.length;
  metrics.truePositives += tp;
  metrics.falsePositives += fp;
  metrics.falseNegatives += gtFrame.subjects.length - matched.size;
  for (const det of detections) {
    const inRegion = gtFrame.subjects.some((subject) => centerInside(det.box, subject.rect));
    if (inRegion) metrics.regionTrue += 1;
    else metrics.regionFalse += 1;
  }

  for (const expected of gtFrame.expectedChanges || []) {
    metrics.expectedChanges += 1;
    const found = (appFrame.result.changes || []).some(
      (change) =>
        norm(change.subject).includes(norm(expected.subject)) &&
        expected.kinds.includes(change.kind),
    );
    if (found) metrics.foundChanges += 1;
  }

  metrics.actuallyChangeFrames += 1;
  if (Boolean(appFrame.result.sceneChange) === Boolean(gtFrame.sceneChange)) {
    metrics.saidChangeFrames += 1;
  }

  for (const code of gtFrame.absentUnknowns || []) {
    metrics.unknownChecks += 1;
    const unknowns = appFrame.after.unknowns || [];
    const visionField = (appFrame.after.fields || []).find(
      (field) => field.key === code && field.source === 'vision',
    );
    const backedByReliable = (appFrame.result.detections || []).some(
      (det) => classMatchesCode(code, det) && isReliable(det),
    );
    // An absent class passes when it stays unknown with no reliable
    // detection, or when a reliable detection backs a visible field;
    // a candidate-only guess never turns an unknown into a known value.
    const ok = backedByReliable
      ? Boolean(visionField) && !unknowns.includes(code)
      : unknowns.includes(code);
    if (ok) metrics.unknownPassed += 1;
  }

  if ((gtFrame.expectedRules || []).length > 0 || (gtFrame.expectedKeywords || []).length > 0) {
    metrics.tacticalFrames += 1;
    const decision = appFrame.decision || { action: '', reason: '', ruleIds: [], risks: [], priorities: [], unknowns: [] };
    const rulesOk = (gtFrame.expectedRules || []).every((id) => (decision.ruleIds || []).includes(id));
    const text = ruleKeywords(decision);
    const wordsOk = (gtFrame.expectedKeywords || []).every((word) => text.includes(norm(word)));
    if (rulesOk && wordsOk) metrics.tacticalPassed += 1;
  }

  metrics.ocrOnlyFields += (appFrame.before.fields || []).length;
  metrics.visionFields += (appFrame.after.fields || []).length;
  metrics.ocrOnlyRules += (appFrame.beforeDecision.ruleIds || []).length;
  metrics.visionRules += (appFrame.decision.ruleIds || []).length;
  if (appFrame.beforeDecision.action !== appFrame.decision.action) metrics.framesActionChanged += 1;

  return {
    id: gtFrame.id,
    status,
    detections: detections.length,
    matched: matched.size,
    expected: gtFrame.subjects.length,
    latencyMs: appFrame.result.latencyMs,
    loadMs: appFrame.result.loadMs ?? null,
    memoryMb: appFrame.result.memoryMb ?? null,
    frameDiff: appFrame.result.frameDiff,
    sceneChange: appFrame.result.sceneChange,
    changes: (appFrame.result.changes || []).map((change) => `${change.kind}:${change.subject}`),
    rules: appFrame.decision.ruleIds || [],
    conflict: (appFrame.after.conflicts || []).length,
  };
}

async function annotateFrame(browser, framePath, detections, outFile) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  try {
    await page.setContent('<!doctype html><html><body style="margin:0;background:#05080f"></body></html>');
    const url = await page.evaluate(
      async ({ source, boxes }) => {
        const image = await new Promise((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = () => reject(new Error('annotated frame image failed to load'));
          img.src = source;
        });
        const canvas = document.createElement('canvas');
        canvas.width = 1280;
        canvas.height = 720;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(image, 0, 0, 1280, 720);
        ctx.font = '700 18px Arial, sans-serif';
        ctx.textBaseline = 'top';
        for (const box of boxes) {
          const x = box.x * 1280;
          const y = box.y * 720;
          const w = box.w * 1280;
          const h = box.h * 720;
          ctx.strokeStyle = box.color;
          ctx.lineWidth = 3;
          ctx.strokeRect(x, y, w, h);
          const label = `${box.className} ${Math.round(box.confidence * 100)}% ${box.trackId || ''}`;
          const width = ctx.measureText(label).width + 10;
          ctx.fillStyle = 'rgba(0,0,0,0.78)';
          ctx.fillRect(x, Math.max(0, y - 24), width, 24);
          ctx.fillStyle = box.color;
          ctx.fillText(label, x + 5, Math.max(0, y - 22));
        }
        return canvas.toDataURL('image/png');
      },
      {
        source: `data:image/png;base64,${fs.readFileSync(framePath).toString('base64')}`,
        boxes: detections.map((det) => ({
          x: det.box.x,
          y: det.box.y,
          w: det.box.w,
          h: det.box.h,
          className: det.className,
          confidence: det.confidence,
          trackId: det.trackId || '',
          color: {
            player: '#22c55e',
            teammate: '#3b82f6',
            enemy: '#ef4444',
            person: '#94a3b8',
            weapon: '#f472b6',
            'health-item': '#06b6d4',
            'ammo-pickup': '#f97316',
            'interactive-object': '#a78bfa',
            objective: '#eab308',
            vehicle: '#38bdf8',
            'environment-object': '#64748b',
          }[det.className] || '#94a3b8',
        })),
      },
    );
    const base64 = String(url).replace(/^data:image\/png;base64,/, '');
    fs.writeFileSync(outFile, Buffer.from(base64, 'base64'));
  } finally {
    await Promise.race([
      page.close().catch(() => undefined),
      new Promise((resolve) => setTimeout(resolve, 4000)),
    ]);
  }
}

async function runFrames(page, framePaths, count) {
  const previous = String(
    (await page.locator('[data-testid="vision-frames-json"]').textContent()) || '',
  );
  await page.fill('[data-testid="vision-threshold"]', '0.35');
  await page.setInputFiles('[data-testid="vision-files"]', framePaths);
  await page.waitForFunction(
    ({ total, prev }) => {
      const lab = document.querySelector('[data-testid="vision-lab"]');
      if (!lab) return false;
      if (lab.getAttribute('data-busy') !== 'false') return false;
      if (Number(lab.getAttribute('data-frames') || '0') !== total) return false;
      const el = document.querySelector('[data-testid="vision-frames-json"]');
      const text = el ? el.textContent || '' : '';
      return text.length > 0 && text !== prev;
    },
    { total: count, prev: previous },
    { timeout: 300000 },
  );
  const json = await page.locator('[data-testid="vision-frames-json"]').textContent();
  return JSON.parse(String(json || '[]'));
}

async function main() {
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  const truth = JSON.parse(fs.readFileSync(path.join(REPORT_ROOT, 'ground-truth.json'), 'utf8'));
  const browser = await chromium.launch();
  const problems = [];
  const report = {
    startedAt: new Date().toISOString(),
    url: `${BASE_URL}/?vision=1`,
    groundTruthGeneratedAt: truth.generatedAt,
    thresholds: THRESHOLDS,
    model: '',
    modelLicense: '',
    genres: {},
    sceneChange: null,
    latency: { frames: 0, avg: 0, min: 0, max: 0, loadMs: null, memoryMbAvg: null },
    failures: [],
    frames: [],
  };
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
    page.on('console', (message) => {
      if (message.type() !== 'error') return;
      const text = message.text();
      if (/favicon/i.test(text)) return;
      if (/Failed to load resource/i.test(text)) return;
      problems.push(`console: ${text.slice(0, 240)}`);
    });
    await page.goto(`${BASE_URL}/?vision=1`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForSelector('[data-testid="vision-lab"]', { timeout: 30000 });

    const groups = [
      ...GENRES.map((genre) => ({ id: genre, genre, frames: truth.frames.filter((frame) => frame.genre === genre) })),
      { id: 'scene', genre: 'scene', frames: truth.frames.filter((frame) => frame.genre === 'scene') },
    ];
    const latencies = [];
    const memories = [];
    for (const group of groups) {
      const paths = group.frames.map((frame) => path.join(REPORT_ROOT, frame.file));
      log(`RUN ${group.id} frames=${group.frames.length}`);
      const appFrames = await runFrames(page, paths, group.frames.length);
      if (appFrames.length !== group.frames.length) {
        throw new Error(`${group.id}: the app returned ${appFrames.length} frames, expected ${group.frames.length}`);
      }
      const metrics = emptyMetrics();
      const frameReports = [];
      for (let index = 0; index < group.frames.length; index += 1) {
        const gtFrame = group.frames[index];
        const appFrame = appFrames[index];
        if (appFrame.result.status === 'ready') {
          if (appFrame.result.model && !report.model) report.model = appFrame.result.model;
          if (appFrame.result.modelLicense && !report.modelLicense) report.modelLicense = appFrame.result.modelLicense;
          latencies.push(appFrame.result.latencyMs);
          if (appFrame.result.loadMs !== undefined) report.latency.loadMs = appFrame.result.loadMs;
          if (typeof appFrame.result.memoryMb === 'number') memories.push(appFrame.result.memoryMb);
        }
        const scored = scoreFrame(gtFrame, appFrame, metrics);
        report.frames.push({ genre: group.genre, ...scored });
        frameReports.push(scored);
        const out = path.join(REPORT_DIR, `annotated-${gtFrame.id}.png`);
        await annotateFrame(browser, paths[index], appFrame.result.detections || [], out);
        console.log(
          `FRAME ${gtFrame.id} status=${appFrame.result.status} detections=${(appFrame.result.detections || []).length} matched=${scored.matched}/${scored.expected} diff=${appFrame.result.frameDiff} scene=${appFrame.result.sceneChange} changes=${scored.changes.join('|') || '-'}`,
        );
      }
      // Tracking consistency across consecutive frames of this group.
      for (let index = 0; index + 1 < group.frames.length; index += 1) {
        const firstGt = group.frames[index];
        const secondGt = group.frames[index + 1];
        for (const subject of firstGt.subjects) {
          const nextSubject = secondGt.subjects.find((entry) => entry.trackKey === subject.trackKey);
          if (!nextSubject) continue;
          if (appFrames[index].result.status !== 'ready' || appFrames[index + 1].result.status !== 'ready') continue;
          const first = findMatch(appFrames[index].result.detections || [], subject);
          const second = findMatch(appFrames[index + 1].result.detections || [], nextSubject);
          if (!first || !second) continue;
          metrics.trackPairs += 1;
          if (first.trackId && first.trackId === second.trackId) metrics.trackPairsStable += 1;
        }
      }
      const summary = summarize(metrics);
      report.genres[group.id] = summary;
      console.log(
        `GENRE ${group.id} frames=${metrics.frames} recall=${pctText(summary.recall)} precision=${pctText(summary.precision)} regionPrecision=${pctText(summary.regionPrecision)} tracking=${pctText(summary.trackingConsistency)} changes=${pctText(summary.changeAccuracy)} scene=${pctText(summary.sceneChangeAccuracy)} tactical=${pctText(summary.tacticalDecisionAccuracy)} unknown=${pctText(summary.unknownHandlingAccuracy)}`,
      );
      await page.screenshot({
        path: path.join(REPORT_DIR, `review-${group.id}.png`),
        timeout: 20000,
      }).catch(() => undefined);
    }

    // Overall metrics across the six genres only (scene pair reported apart).
    const overall = emptyMetrics();
    for (const genre of GENRES) {
      const summary = report.genres[genre];
      if (!summary) continue;
      overall.frames += summary.frames;
      overall.gtSubjects += summary.gtSubjects;
      overall.matchedSubjects += summary.matchedSubjects;
      overall.detections += summary.detections;
      overall.truePositives += summary.truePositives;
      overall.falsePositives += summary.falsePositives;
      overall.falseNegatives += summary.falseNegatives;
      overall.regionTrue += summary.regionTrue || 0;
      overall.regionFalse += summary.regionFalse || 0;
      overall.expectedChanges += summary.expectedChanges;
      overall.foundChanges += summary.foundChanges;
      overall.tacticalFrames += summary.tacticalFrames;
      overall.unknownChecks += summary.unknownChecks;
      overall.ocrOnlyFields += summary.ocrOnlyFields;
      overall.visionFields += summary.visionFields;
      overall.ocrOnlyRules += summary.ocrOnlyRules;
      overall.visionRules += summary.visionRules;
      overall.framesActionChanged += summary.framesActionChanged;
    }
    const overallSummary = summarize(overall);
    // Aggregate percentage metrics reported per genre need the raw counts for
    // tracking, scene-change and accuracy; read them back from the genre rows.
    const weighted = (passedKey, totalKey) => {
      let passed = 0;
      let total = 0;
      for (const genre of GENRES) {
        const summary = report.genres[genre];
        if (!summary) continue;
        const genreTotal =
          totalKey === 'sceneChangeFrames' ? summary.sceneChangeFrames : summary[totalKey];
        if (!genreTotal) continue;
        passed += summary[passedKey] || 0;
        total += genreTotal;
      }
      return ratio(passed, total);
    };
    overallSummary.trackingConsistency = weighted('trackPairsStable', 'trackPairs');
    overallSummary.changeAccuracy = weighted('foundChanges', 'expectedChanges');
    overallSummary.tacticalDecisionAccuracy = weighted('tacticalPassed', 'tacticalFrames');
    overallSummary.unknownHandlingAccuracy = weighted('unknownPassed', 'unknownChecks');
    const sceneSummary = report.genres.scene || null;
    overallSummary.sceneChangeAccuracy = sceneSummary ? sceneSummary.sceneChangeAccuracy : null;
    overallSummary.sceneChangeFrames = sceneSummary ? sceneSummary.sceneChangeFrames : 0;

    report.overall = overallSummary;
    report.sceneChange = sceneSummary;
    report.latency.frames = latencies.length;
    if (latencies.length) {
      report.latency.avg = Math.round(latencies.reduce((sum, value) => sum + value, 0) / latencies.length);
      report.latency.min = Math.min(...latencies);
      report.latency.max = Math.max(...latencies);
    }
    report.latency.memoryMbAvg = memories.length
      ? Number((memories.reduce((sum, value) => sum + value, 0) / memories.length).toFixed(1))
      : null;
    report.problems = problems;
    report.finishedAt = new Date().toISOString();

    const checks = {
      'the real model ran on every frame': report.frames.every((frame) => frame.status === 'ready'),
      'the model is the Apache-2.0 RT-DETRv2 r18vd int8': report.model === 'rtdetr-v2-r18vd-int8',
      'real detections were produced': overallSummary.detections > 0,
      [`precision >= ${THRESHOLDS.precision}`]: (overallSummary.precision ?? 0) >= THRESHOLDS.precision,
      [`region precision >= ${THRESHOLDS.regionPrecision}`]:
        (overallSummary.regionPrecision ?? 0) >= THRESHOLDS.regionPrecision,
      [`recall >= ${THRESHOLDS.recall}`]: (overallSummary.recall ?? 0) >= THRESHOLDS.recall,
      [`tracking consistency >= ${THRESHOLDS.trackingConsistency}`]:
        (overallSummary.trackingConsistency ?? 0) >= THRESHOLDS.trackingConsistency,
      [`change accuracy >= ${THRESHOLDS.changeAccuracy}`]:
        (overallSummary.changeAccuracy ?? 0) >= THRESHOLDS.changeAccuracy,
      [`scene-change accuracy >= ${THRESHOLDS.sceneChangeAccuracy}`]:
        (overallSummary.sceneChangeAccuracy ?? 0) >= THRESHOLDS.sceneChangeAccuracy,
      [`tactical decision accuracy >= ${THRESHOLDS.tacticalAccuracy}`]:
        (overallSummary.tacticalDecisionAccuracy ?? 0) >= THRESHOLDS.tacticalAccuracy,
      [`unknown handling accuracy >= ${THRESHOLDS.unknownAccuracy}`]:
        (overallSummary.unknownHandlingAccuracy ?? 0) >= THRESHOLDS.unknownAccuracy,
      'no uncaught page error': problems.filter((entry) => entry.startsWith('pageerror')).length === 0,
      'the six genres are all measured': GENRES.every((genre) => report.genres[genre] && report.genres[genre].frames === 3),
    };
    report.checks = checks;
    fs.writeFileSync(
      path.join(REPORT_DIR, 'vision-benchmark-report.json'),
      JSON.stringify(report, null, 2),
    );
    fs.writeFileSync(path.join(REPORT_DIR, 'vision-benchmark-report.html'), htmlReport(report));
    for (const [name, pass] of Object.entries(checks)) {
      console.log(`CHECK ${pass ? 'PASS' : 'FAIL'} ${name}`);
    }
    console.log(
      `OVERALL frames=${overallSummary.frames} detections=${overallSummary.detections} precision=${pctText(overallSummary.precision)} regionPrecision=${pctText(overallSummary.regionPrecision)} recall=${pctText(overallSummary.recall)} tracking=${pctText(overallSummary.trackingConsistency)} changes=${pctText(overallSummary.changeAccuracy)} scene=${pctText(overallSummary.sceneChangeAccuracy)} tactical=${pctText(overallSummary.tacticalDecisionAccuracy)} unknown=${pctText(overallSummary.unknownHandlingAccuracy)} latencyAvg=${report.latency.avg}ms memoryAvg=${report.latency.memoryMbAvg}MB`,
    );
    if (!Object.values(checks).every(Boolean)) {
      if (problems.length) console.log(`PROBLEMS ${problems.join(' | ').slice(0, 800)}`);
      process.exitCode = 1;
    }
  } catch (error) {
    report.error = String(error && error.stack ? error.stack : error);
    report.checks = { completed: false };
    fs.writeFileSync(
      path.join(REPORT_DIR, 'vision-benchmark-report.json'),
      JSON.stringify(report, null, 2),
    );
    fs.writeFileSync(path.join(REPORT_DIR, 'vision-benchmark-report.html'), htmlReport(report));
    console.error('BENCHMARK ERROR', report.error);
    process.exitCode = 1;
  } finally {
    await Promise.race([
      browser.close().catch(() => undefined),
      new Promise((resolve) => setTimeout(resolve, 6000)),
    ]);
  }
}

function tableRow(label, value) {
  return `<tr><th>${escapeHtml(label)}</th><td>${value}</td></tr>`;
}

function htmlReport(report) {
  const overall = report.overall || {};
  const genreNames = ['fps', 'racing', 'rpg', 'sports', 'strategy', 'survival', 'scene'];
  const genreRows = genreNames
    .filter((name) => report.genres[name])
    .map((name) => {
      const row = report.genres[name];
      return `<tr><td>${escapeHtml(name)}</td><td>${row.frames}</td><td>${row.gtSubjects}</td><td>${row.detections}</td><td>${row.truePositives}</td><td>${row.falsePositives}</td><td>${row.falseNegatives}</td><td>${pctText(row.precision)}</td><td>${pctText(row.recall)}</td><td>${pctText(row.falsePositiveRate)}</td><td>${pctText(row.trackingConsistency)} (${row.trackPairs})</td><td>${pctText(row.changeAccuracy)} (${row.foundChanges}/${row.expectedChanges})</td><td>${pctText(row.sceneChangeAccuracy)}</td><td>${pctText(row.tacticalDecisionAccuracy)} (${row.tacticalFrames})</td><td>${pctText(row.unknownHandlingAccuracy)} (${row.unknownChecks})</td><td>${pctText(row.framesActionChanged)}</td></tr>`;
    })
    .join('\n');
  const checkRows = Object.entries(report.checks || {})
    .map(
      ([name, pass]) =>
        `<tr><td>${pass ? 'PASS' : 'FAIL'}</td><td>${escapeHtml(name)}</td></tr>`,
    )
    .join('\n');
  const frameRows = (report.frames || [])
    .map(
      (frame) =>
        `<tr><td>${escapeHtml(frame.id)}</td><td>${escapeHtml(frame.status)}</td><td>${frame.detections ?? ''}</td><td>${frame.matched ?? ''}/${frame.expected ?? ''}</td><td>${frame.latencyMs ?? ''}</td><td>${frame.memoryMb ?? ''}</td><td>${frame.frameDiff ?? ''}</td><td>${frame.sceneChange ?? ''}</td><td>${escapeHtml((frame.changes || []).join(' | '))}</td><td>${escapeHtml((frame.rules || []).join(', '))}</td><td>${frame.conflict ?? ''}</td></tr>`,
    )
    .join('\n');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8" /><title>AIGAMERIA Visual Intelligence Benchmark</title>
<style>body{font-family:Arial,sans-serif;background:#050a12;color:#e2e8f0;margin:24px}table{border-collapse:collapse;width:100%;margin:16px 0}th,td{border:1px solid #1e293b;padding:6px 8px;text-align:left;font-size:12px}th{background:#0f172a}h1{font-size:22px}h2{font-size:16px;margin-top:24px}code{background:#0f172a;padding:2px 4px}</style></head><body>
<h1>AIGAMERIA Visual Intelligence Benchmark</h1>
<p>Model: ${escapeHtml(report.model || 'n/a')} (${escapeHtml(report.modelLicense || 'n/a')}). Ground truth authored at ${escapeHtml(report.groundTruthGeneratedAt || '')}, before the model ran. Run at ${escapeHtml(report.startedAt || '')}.</p>
<p>Every percentage is shown next to its count. Detection precision/recall compare the app's detections against the placed subjects and rectangles in the independent ground truth.</p>
<h2>Checks</h2><table><tr><th>Result</th><th>Check</th></tr>${checkRows || '<tr><td colspan="2">not completed</td></tr>'}</table>
<h2>Overall (six genres)</h2><table>
${tableRow('Frames', `${overall.frames ?? 0}`)}
${tableRow('Precision', `${pctText(overall.precision)} (${overall.truePositives ?? 0}/${overall.detections ?? 0})`)}
${tableRow('Recall', `${pctText(overall.recall)} (${overall.matchedSubjects ?? 0}/${overall.gtSubjects ?? 0})`)}
${tableRow('False positive rate', `${pctText(overall.falsePositiveRate)} (${overall.falsePositives ?? 0})`)}
${tableRow('Region precision (detection centre inside a GT rectangle)', `${pctText(overall.regionPrecision)} (${overall.regionTrue ?? 0}/${overall.detections ?? 0})`)}
${tableRow('Region false positive rate (centre outside every GT rectangle)', `${pctText(overall.regionFalseRate)} (${overall.regionFalse ?? 0})`)}
${tableRow('Tracking consistency', `${pctText(overall.trackingConsistency)}`)}
${tableRow('Change accuracy', `${pctText(overall.changeAccuracy)}`)}
${tableRow('Scene-change accuracy', `${pctText(overall.sceneChangeAccuracy)}`)}
${tableRow('Tactical decision accuracy', `${pctText(overall.tacticalDecisionAccuracy)}`)}
${tableRow('Unknown handling accuracy', `${pctText(overall.unknownHandlingAccuracy)}`)}
${tableRow('OCR-only fields → vision-enabled fields', `${overall.ocrOnlyFields ?? 0} → ${overall.visionFields ?? 0}`)}
${tableRow('OCR-only rule terms → vision-enabled rule terms', `${overall.ocrOnlyRules ?? 0} → ${overall.visionRules ?? 0}`)}
${tableRow('Frames whose action changed with vision', `${overall.framesActionChanged ?? 0}/${overall.frames ?? 0}`)}
${tableRow('Inference latency', `avg ${report.latency?.avg ?? 'n/a'} ms, min ${report.latency?.min ?? 'n/a'} ms, max ${report.latency?.max ?? 'n/a'} ms, model load ${report.latency?.loadMs ?? 'n/a'} ms`)}
${tableRow('Memory (used JS heap)', `${report.latency?.memoryMbAvg ?? 'n/a'} MB`)}
</table>
<h2>Per genre</h2><table><tr><th>Genre</th><th>Frames</th><th>GT subjects</th><th>Detections</th><th>TP</th><th>FP</th><th>FN</th><th>Precision</th><th>Recall</th><th>FPR</th><th>Tracking</th><th>Changes</th><th>Scene change</th><th>Tactical</th><th>Unknowns</th><th>Action changed</th></tr>${genreRows}</table>
<h2>Per frame</h2><table><tr><th>Frame</th><th>Status</th><th>Detections</th><th>Matched</th><th>Latency ms</th><th>Memory MB</th><th>Frame diff</th><th>Scene change</th><th>Changes</th><th>Rules</th><th>Conflicts</th></tr>${frameRows}</table>
${report.error ? `<h2>Error</h2><pre>${escapeHtml(report.error)}</pre>` : ''}
${(report.problems || []).length ? `<h2>Page problems</h2><pre>${escapeHtml(report.problems.join('\n'))}</pre>` : ''}
<p>Annotated frames: <code>annotated-&lt;frame&gt;.png</code>; review screenshots: <code>review-&lt;genre&gt;.png</code> in this artifact.</p>
</body></html>`;
}

main().catch((error) => {
  console.error('BENCHMARK ERROR', error);
  process.exit(1);
});
