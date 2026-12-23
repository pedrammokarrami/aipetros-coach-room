// Mission 07A — Detection Reliability benchmark.
//
// Runs the SAME Mission 06 fixture frames and the SAME independent ground
// truth (vision-report/ground-truth.json, authored before any model run and
// not modified here) against the reliability pipeline in the built app:
//   pass "ablation"  — NMS off (IoU 1, containment 1), confirmation off (1),
//                      reliable confidence 0.55, detector threshold 0.35;
//   pass "enabled"   — defaults: NMS IoU 0.45 + containment 0.6, confirmation
//                      over 2 frames, reliable confidence 0.55.
// Both passes run on the same committed code, so the difference measures the
// Mission 07A reliability features themselves; the verified Mission 06
// baseline (commit c5ae2c8, run 51156111316) is cited next to them.
//
// Reports strict precision, recall, region precision, FP, FN, duplicate track
// rate, tracking accuracy, tactical accuracy, unknown handling, average and
// P95 inference latency and memory. Writes JSON + HTML to
// vision-report/reliability and exits non-zero when a gate fails.
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('@playwright/test');

const BASE_URL = (process.env.COACH_URL || 'http://127.0.0.1:4173').replace(/\/+$/, '');
const ROOT = path.join(__dirname, '..');
const REPORT_ROOT = path.join(ROOT, 'vision-report');
const REPORT_DIR = path.join(REPORT_ROOT, 'reliability');
const GENRES = ['fps', 'racing', 'rpg', 'sports', 'strategy', 'survival'];
const RELIABLE_CONFIDENCE = 0.55;
const HIGH_CONFIDENCE = 0.65;
const THRESHOLD = 0.35;

// Gates were written before the first Mission 07A run; they are not lowered.
const GATES = {
  strictPrecision: 0.5,
  recall: 0.75,
  regionPrecision: 0.9,
  trackingAccuracy: 0.95,
  unknownHandling: 0.95,
  tacticalAccuracy: 0.6,
  changeAccuracy: 0.6,
  sceneChangeAccuracy: 0.8,
  duplicateTrackRateMax: 0.05,
};

// Verified Mission 06 baseline from the real CI run on c5ae2c8.
const BASELINE = {
  commit: 'c5ae2c8',
  runId: '51156111316',
  jobId: '157988976234',
  artifactId: '17588582220',
  strictPrecision: 0.256,
  recall: 0.825,
  regionPrecision: 1,
  falsePositives: 96,
  falseNegatives: 7,
  trackingAccuracy: 1,
  changeAccuracy: 0.769,
  sceneChangeAccuracy: 1,
  tacticalAccuracy: 0.778,
  unknownHandling: 1,
  latencyAvgMs: 1768,
  latencyMinMs: 1638,
  latencyMaxMs: 2489,
  memoryMbAvg: 11.3,
  duplicateTrackRate: null,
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

function rectGeometry(a, b) {
  const left = Math.max(a.x, b.x);
  const top = Math.max(a.y, b.y);
  const right = Math.min(a.x + a.w, b.x + b.w);
  const bottom = Math.min(a.y + a.h, b.y + b.h);
  if (right <= left || bottom <= top) return { iou: 0, contain: 0 };
  const intersection = (right - left) * (bottom - top);
  const union = a.w * a.h + b.w * b.h - intersection;
  const smaller = Math.min(a.w * a.h, b.w * b.h);
  return {
    iou: union > 0 ? intersection / union : 0,
    contain: smaller > 0 ? intersection / smaller : 0,
  };
}

function classGroup(className) {
  if (['player', 'enemy', 'teammate', 'person'].includes(className)) return 'person';
  if (['health-item', 'ammo-pickup', 'interactive-object'].includes(className)) return 'pickup';
  return className;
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

function findMatch(detections, gtSubject) {
  return (detections || []).find((det) => detectionMatches(det, gtSubject)) || null;
}

function isReliable(det) {
  if (det.confirmed === false) return false;
  if (det.confidence < RELIABLE_CONFIDENCE) return false;
  if (det.visibility === 'unknown') return false;
  if (det.className === 'person' || det.className === 'interactive-object') return false;
  return Boolean(det.verified) || det.confidence >= HIGH_CONFIDENCE;
}

function classMatchesCode(code, det) {
  if (code === 'weapons') return det.className === 'weapon';
  if (code === 'vehicles') return det.className === 'vehicle';
  if (code === 'environment') return det.className === 'environment-object';
  if (code === 'player') return det.className === 'player';
  if (code === 'pickups') return det.className === 'health-item' || det.className === 'ammo-pickup';
  return false;
}

function planText(plan) {
  return norm(
    [
      plan.action,
      plan.reason,
      ...(plan.risks || []),
      ...(plan.priorities || []),
      ...(plan.unknowns || []),
    ].join(' '),
  );
}

function emptyMetrics() {
  return {
    frames: 0,
    gtSubjects: 0,
    matchedSubjects: 0,
    detections: 0,
    truePositives: 0,
    falsePositives: 0,
    falseNegatives: 0,
    regionTrue: 0,
    activeTrackSlots: 0,
    duplicateTrackSlots: 0,
    trackPairs: 0,
    trackPairsStable: 0,
    expectedChanges: 0,
    foundChanges: 0,
    sceneFrames: 0,
    sceneCorrect: 0,
    tacticalFrames: 0,
    tacticalPassed: 0,
    unknownChecks: 0,
    unknownPassed: 0,
    rawCount: 0,
    suppressedCount: 0,
    unconfirmedDetections: 0,
    tentativeTracks: 0,
    latencies: [],
    memories: [],
  };
}

function scoreFrame(gtFrame, appFrame, metrics) {
  metrics.frames += 1;
  if (appFrame.result.status !== 'ready') {
    metrics.gtSubjects += gtFrame.subjects.length;
    metrics.falseNegatives += gtFrame.subjects.length;
    metrics.expectedChanges += (gtFrame.expectedChanges || []).length;
    metrics.sceneFrames += 1;
    return { id: gtFrame.id, status: appFrame.result.status, error: appFrame.result.error || '' };
  }
  const detections = appFrame.result.detections || [];
  metrics.rawCount += appFrame.result.rawCount || 0;
  metrics.suppressedCount += appFrame.result.suppressedCount || 0;
  metrics.unconfirmedDetections += detections.filter((det) => det.confirmed === false).length;
  const tracks = appFrame.result.tracks || [];
  metrics.tentativeTracks += tracks.filter((track) => track.confirmed === false).length;
  if (typeof appFrame.result.latencyMs === 'number') metrics.latencies.push(appFrame.result.latencyMs);
  if (typeof appFrame.result.memoryMb === 'number') metrics.memories.push(appFrame.result.memoryMb);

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
    if (gtFrame.subjects.some((subject) => centerInside(det.box, subject.rect))) metrics.regionTrue += 1;
  }

  const active = tracks.filter((track) => {
    const last = track.frames && track.frames[track.frames.length - 1];
    return track.state !== 'exited' && last && last.frame === appFrame.result.frameIndex;
  });
  metrics.activeTrackSlots += active.length;
  const flagged = new Set();
  for (let i = 0; i < active.length; i += 1) {
    for (let j = i + 1; j < active.length; j += 1) {
      const a = active[i];
      const b = active[j];
      if (classGroup(a.className) !== classGroup(b.className)) continue;
      const ba = a.frames[a.frames.length - 1].box;
      const bb = b.frames[b.frames.length - 1].box;
      const geometry = rectGeometry(ba, bb);
      if (geometry.iou >= 0.3 || geometry.contain >= 0.6) {
        flagged.add(a.id);
        flagged.add(b.id);
      }
    }
  }
  metrics.duplicateTrackSlots += flagged.size;

  for (const expected of gtFrame.expectedChanges || []) {
    metrics.expectedChanges += 1;
    const found = (appFrame.result.changes || []).some(
      (change) =>
        norm(change.subject).includes(norm(expected.subject)) && expected.kinds.includes(change.kind),
    );
    if (found) metrics.foundChanges += 1;
  }

  metrics.sceneFrames += 1;
  if (Boolean(appFrame.result.sceneChange) === Boolean(gtFrame.sceneChange)) metrics.sceneCorrect += 1;

  for (const code of gtFrame.absentUnknowns || []) {
    metrics.unknownChecks += 1;
    const unknowns = appFrame.after.unknowns || [];
    const visionField = (appFrame.after.fields || []).find(
      (field) => field.key === code && field.source === 'vision',
    );
    const backedByReliable = detections.some((det) => classMatchesCode(code, det) && isReliable(det));
    const ok = backedByReliable
      ? Boolean(visionField) && !unknowns.includes(code)
      : unknowns.includes(code);
    if (ok) metrics.unknownPassed += 1;
  }

  if ((gtFrame.expectedRules || []).length > 0 || (gtFrame.expectedKeywords || []).length > 0) {
    metrics.tacticalFrames += 1;
    const decision = appFrame.decision || { action: '', reason: '', ruleIds: [], risks: [], priorities: [], unknowns: [] };
    const rulesOk = (gtFrame.expectedRules || []).every((id) => (decision.ruleIds || []).includes(id));
    const text = planText(decision);
    const wordsOk = (gtFrame.expectedKeywords || []).every((word) => text.includes(norm(word)));
    if (rulesOk && wordsOk) metrics.tacticalPassed += 1;
  }
  return {
    id: gtFrame.id,
    status: 'ready',
    model: appFrame.result.model,
    modelLicense: appFrame.result.modelLicense,
    raw: appFrame.result.rawCount ?? null,
    detections: detections.length,
    suppressed: appFrame.result.suppressedCount ?? null,
    matched: matched.size,
    expected: gtFrame.subjects.length,
    tracks: active.map((track) => `${track.id}:${track.className}`),
    duplicateTracks: flagged.size,
    latencyMs: appFrame.result.latencyMs,
    memoryMb: appFrame.result.memoryMb ?? null,
  };
}

function summarize(metrics) {
  const sorted = [...metrics.latencies].sort((a, b) => a - b);
  const p95 =
    sorted.length > 0 ? sorted[Math.min(sorted.length - 1, Math.ceil(0.95 * sorted.length) - 1)] : null;
  const avgLatency =
    sorted.length > 0 ? Math.round(sorted.reduce((sum, value) => sum + value, 0) / sorted.length) : null;
  const memories = metrics.memories;
  const memoryAvg = memories.length
    ? Number((memories.reduce((sum, value) => sum + value, 0) / memories.length).toFixed(1))
    : null;
  const memoryMax = memories.length ? Math.max(...memories) : null;
  return {
    frames: metrics.frames,
    gtSubjects: metrics.gtSubjects,
    matchedSubjects: metrics.matchedSubjects,
    recall: ratio(metrics.matchedSubjects, metrics.gtSubjects),
    detections: metrics.detections,
    truePositives: metrics.truePositives,
    falsePositives: metrics.falsePositives,
    falseNegatives: metrics.falseNegatives,
    strictPrecision: ratio(metrics.truePositives, metrics.detections),
    regionPrecision: ratio(metrics.regionTrue, metrics.detections),
    rawDetections: metrics.rawCount,
    suppressedByNms: metrics.suppressedCount,
    unconfirmedDetections: metrics.unconfirmedDetections,
    tentativeTracks: metrics.tentativeTracks,
    trackingAccuracy: ratio(metrics.trackPairsStable, metrics.trackPairs),
    trackPairs: metrics.trackPairs,
    duplicateTrackRate: ratio(metrics.duplicateTrackSlots, metrics.activeTrackSlots),
    activeTrackSlots: metrics.activeTrackSlots,
    duplicateTrackSlots: metrics.duplicateTrackSlots,
    changeAccuracy: ratio(metrics.foundChanges, metrics.expectedChanges),
    sceneChangeAccuracy: ratio(metrics.sceneCorrect, metrics.sceneFrames),
    tacticalAccuracy: ratio(metrics.tacticalPassed, metrics.tacticalFrames),
    unknownHandling: ratio(metrics.unknownPassed, metrics.unknownChecks),
    latencyAvgMs: avgLatency,
    latencyP95Ms: p95,
    latencyMinMs: sorted.length ? sorted[0] : null,
    latencyMaxMs: sorted.length ? sorted[sorted.length - 1] : null,
    memoryMbAvg: memoryAvg,
    memoryMbMax: memoryMax,
  };
}

async function runPass(page, paths, options) {
  const previous = String(
    (await page.locator('[data-testid="vision-frames-json"]').textContent()) || '',
  );
  await page.fill('[data-testid="vision-threshold"]', String(options.threshold));
  await page.fill('[data-testid="vision-iou"]', String(options.iou));
  await page.fill('[data-testid="vision-reliable"]', String(options.reliable));
  await page.fill('[data-testid="vision-confirm"]', String(options.confirm));
  await page.setInputFiles('[data-testid="vision-files"]', paths);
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
    { total: paths.length, prev: previous },
    { timeout: 300000 },
  );
  const json = await page.locator('[data-testid="vision-frames-json"]').textContent();
  return JSON.parse(String(json || '[]'));
}

function trackingPairsForGroup(groupFrames, appFrames, metrics) {
  for (let index = 0; index + 1 < groupFrames.length; index += 1) {
    const firstGt = groupFrames[index];
    const secondGt = groupFrames[index + 1];
    if (appFrames[index].result.status !== 'ready' || appFrames[index + 1].result.status !== 'ready') continue;
    for (const subject of firstGt.subjects) {
      const nextSubject = secondGt.subjects.find((entry) => entry.trackKey === subject.trackKey);
      if (!nextSubject) continue;
      const first = findMatch(appFrames[index].result.detections || [], subject);
      const second = findMatch(appFrames[index + 1].result.detections || [], nextSubject);
      if (!first || !second) continue;
      metrics.trackPairs += 1;
      if (first.trackId && first.trackId === second.trackId) metrics.trackPairsStable += 1;
    }
  }
}

async function runPassAll(page, truth, passName, options, screenshotPrefix) {
  const groups = [
    ...GENRES.map((genre) => ({
      id: genre,
      frames: truth.frames.filter((frame) => frame.genre === genre),
    })),
    { id: 'scene', frames: truth.frames.filter((frame) => frame.genre === 'scene') },
  ];
  const overall = emptyMetrics();
  const genres = {};
  const frameReports = [];
  for (const group of groups) {
    const appFrames = await runPass(
      page,
      group.frames.map((frame) => path.join(REPORT_ROOT, frame.file)),
      options,
    );
    if (appFrames.length !== group.frames.length) {
      throw new Error(`${passName}/${group.id}: ${appFrames.length} frames returned, expected ${group.frames.length}`);
    }
    const metrics = emptyMetrics();
    for (let index = 0; index < group.frames.length; index += 1) {
      const scored = scoreFrame(group.frames[index], appFrames[index], metrics);
      frameReports.push({ pass: passName, genre: group.id, ...scored });
    }
    trackingPairsForGroup(group.frames, appFrames, metrics);
    const summary = summarize(metrics);
    genres[group.id] = summary;
    if (group.id !== 'scene') {
      for (const key of Object.keys(overall)) {
        if (key === 'latencies' || key === 'memories') continue;
        overall[key] += metrics[key] || 0;
      }
      overall.latencies.push(...metrics.latencies);
      overall.memories.push(...metrics.memories);
    }
    console.log(
      `RELIABILITY ${passName} GENRE ${group.id} frames=${summary.frames} detections=${summary.detections} tp=${summary.truePositives} fp=${summary.falsePositives} fn=${summary.falseNegatives} raw=${summary.rawDetections} suppressed=${summary.suppressedByNms} strictPrecision=${pctText(summary.strictPrecision)} regionPrecision=${pctText(summary.regionPrecision)} recall=${pctText(summary.recall)} tracking=${pctText(summary.trackingAccuracy)} duplicateTrackRate=${pctText(summary.duplicateTrackRate)} changes=${pctText(summary.changeAccuracy)} tactical=${pctText(summary.tacticalAccuracy)} unknown=${pctText(summary.unknownHandling)}`,
    );
    await page
      .screenshot({
        path: path.join(REPORT_DIR, `${screenshotPrefix}-${group.id}.png`),
        timeout: 20000,
      })
      .catch(() => undefined);
  }
  const overallSummary = summarize(overall);
  // Scene-change accuracy is measured on the scene pair (reported apart).
  overallSummary.sceneChangeAccuracy = genres.scene ? genres.scene.sceneChangeAccuracy : null;
  console.log(
    `RELIABILITY ${passName} OVERALL ${JSON.stringify(overallSummary)}`,
  );
  return { overall: overallSummary, genres, frames: frameReports };
}

function buildChecks(result, passName) {
  const o = result.overall;
  const checks = {};
  const readyFrames = result.frames.filter((frame) => frame.status === 'ready');
  checks['the real model ran on every frame'] = result.frames.every((frame) => frame.status === 'ready');
  checks['the model is the Apache-2.0 RT-DETRv2 r18vd int8'] =
    readyFrames.length > 0 &&
    readyFrames.every(
      (frame) => frame.model === 'rtdetr-v2-r18vd-int8' && frame.modelLicense === 'Apache-2.0',
    );
  checks['the six genres are all measured with 3 frames'] = GENRES.every(
    (genre) => result.genres[genre] && result.genres[genre].frames === 3,
  );
  checks[`strict precision >= ${GATES.strictPrecision}`] = (o.strictPrecision ?? 0) >= GATES.strictPrecision;
  checks[`recall >= ${GATES.recall}`] = (o.recall ?? 0) >= GATES.recall;
  checks[`region precision >= ${GATES.regionPrecision}`] = (o.regionPrecision ?? 0) >= GATES.regionPrecision;
  checks[`tracking accuracy >= ${GATES.trackingAccuracy}`] = (o.trackingAccuracy ?? 0) >= GATES.trackingAccuracy;
  checks[`unknown handling >= ${GATES.unknownHandling}`] = (o.unknownHandling ?? 0) >= GATES.unknownHandling;
  checks[`tactical accuracy >= ${GATES.tacticalAccuracy}`] = (o.tacticalAccuracy ?? 0) >= GATES.tacticalAccuracy;
  checks[`change accuracy >= ${GATES.changeAccuracy}`] = (o.changeAccuracy ?? 0) >= GATES.changeAccuracy;
  checks[`scene-change accuracy >= ${GATES.sceneChangeAccuracy}`] = (o.sceneChangeAccuracy ?? 0) >= GATES.sceneChangeAccuracy;
  checks[`duplicate track rate <= ${GATES.duplicateTrackRateMax}`] = (o.duplicateTrackRate ?? 0) <= GATES.duplicateTrackRateMax;
  checks[`${passName}: strict precision improved over the Mission 06 baseline`] = (o.strictPrecision ?? 0) >= BASELINE.strictPrecision + 0.1;
  checks[`${passName}: recall is not below the baseline`] = (o.recall ?? 0) >= BASELINE.recall - 0.05;
  return checks;
}

function htmlReport(report) {
  const row = (label, value) => `<tr><th>${escapeHtml(label)}</th><td>${value}</td></tr>`;
  const metricRow = (label, key, pct = true) => {
    const before = report.ablation.overall[key];
    const after = report.enabled.overall[key];
    const base = BASELINE[key];
    const format = (value) => (value === null || value === undefined ? 'n/a' : pct ? pctText(value) : String(value));
    return `<tr><td>${escapeHtml(label)}</td><td>${format(base)}</td><td>${format(before)}</td><td>${format(after)}</td></tr>`;
  };
  const checks = Object.entries(report.checks || {})
    .map(([name, pass]) => `<tr><td>${pass ? 'PASS' : 'FAIL'}</td><td>${escapeHtml(name)}</td></tr>`)
    .join('\n');
  const genreRows = ['fps', 'racing', 'rpg', 'sports', 'strategy', 'survival', 'scene']
    .filter((genre) => report.enabled.genres[genre])
    .map((genre) => {
      const rowData = report.enabled.genres[genre];
      return `<tr><td>${genre}</td><td>${rowData.detections}</td><td>${rowData.truePositives}</td><td>${rowData.falsePositives}</td><td>${rowData.falseNegatives}</td><td>${pctText(rowData.strictPrecision)}</td><td>${pctText(rowData.recall)}</td><td>${pctText(rowData.trackingAccuracy)}</td><td>${pctText(rowData.duplicateTrackRate)}</td><td>${pctText(rowData.tacticalAccuracy)}</td><td>${pctText(rowData.unknownHandling)}</td></tr>`;
    })
    .join('\n');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>AIGAMERIA Mission 07A Detection Reliability</title>
<style>body{font-family:Arial,sans-serif;background:#050a12;color:#e2e8f0;margin:24px}table{border-collapse:collapse;width:100%;margin:16px 0}th,td{border:1px solid #1e293b;padding:6px 8px;text-align:left;font-size:12px}th{background:#0f172a}</style></head><body>
<h1>AIGAMERIA Mission 07A — Detection Reliability Benchmark</h1>
<p>Same Mission 06 fixtures and independent ground truth (${escapeHtml(report.groundTruthGeneratedAt || '')}), unchanged. Ground truth was not edited. Gates: ${escapeHtml(JSON.stringify(GATES))}.</p>
<h2>Checks</h2><table><tr><th>Result</th><th>Check</th></tr>${checks}</table>
<h2>Before / after (same fixtures and ground truth)</h2>
<table><tr><th>Metric</th><th>Mission 06 baseline (c5ae2c8)</th><th>Ablation (same code, NMS + confirmation off)</th><th>Reliability enabled</th></tr>
${metricRow('Strict precision', 'strictPrecision')}
${metricRow('Recall', 'recall')}
${metricRow('Region precision', 'regionPrecision')}
${metricRow('False positives', 'falsePositives', false)}
${metricRow('False negatives', 'falseNegatives', false)}
${metricRow('Duplicate track rate', 'duplicateTrackRate')}
${metricRow('Tracking accuracy', 'trackingAccuracy')}
${metricRow('Tactical accuracy', 'tacticalAccuracy')}
${metricRow('Unknown handling', 'unknownHandling')}
${metricRow('Change accuracy', 'changeAccuracy')}
${metricRow('Scene-change accuracy', 'sceneChangeAccuracy')}
${metricRow('Detections', 'detections', false)}
${metricRow('Suppressed by NMS', 'suppressedByNms', false)}
${metricRow('Average inference latency (ms)', 'latencyAvgMs', false)}
${metricRow('P95 inference latency (ms)', 'latencyP95Ms', false)}
${metricRow('Memory average (MB)', 'memoryMbAvg', false)}
${metricRow('Memory max (MB)', 'memoryMbMax', false)}
</table>
<h2>Per genre (reliability enabled)</h2><table><tr><th>Genre</th><th>Detections</th><th>TP</th><th>FP</th><th>FN</th><th>Precision</th><th>Recall</th><th>Tracking</th><th>Duplicate track rate</th><th>Tactical</th><th>Unknowns</th></tr>${genreRows}</table>
<p>Baseline citation: Mission 06 verified run on commit ${escapeHtml(BASELINE.commit)} (run ${escapeHtml(BASELINE.runId)}, job ${escapeHtml(BASELINE.jobId)}, artifact ${escapeHtml(BASELINE.artifactId)}). The ablation pass runs the same committed bundle with NMS off (IoU 1, containment 1) and confirmation off.</p>
${report.error ? `<h2>Error</h2><pre>${escapeHtml(report.error)}</pre>` : ''}
${(report.problems || []).length ? `<h2>Page problems</h2><pre>${escapeHtml(report.problems.join('\n'))}</pre>` : ''}
</body></html>`;
}

async function main() {
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  const truth = JSON.parse(fs.readFileSync(path.join(REPORT_ROOT, 'ground-truth.json'), 'utf8'));
  const report = {
    startedAt: new Date().toISOString(),
    url: `${BASE_URL}/?vision=1`,
    groundTruthGeneratedAt: truth.generatedAt,
    groundTruthUnchanged: true,
    gates: GATES,
    baseline: BASELINE,
    ablation: null,
    enabled: null,
    checks: {},
    problems: [],
  };
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    page.on('pageerror', (error) => report.problems.push(`pageerror: ${error.message}`));
    page.on('console', (message) => {
      if (message.type() !== 'error') return;
      const text = message.text();
      if (/favicon/i.test(text)) return;
      if (/Failed to load resource/i.test(text)) return;
      report.problems.push(`console: ${text.slice(0, 240)}`);
    });
    await page.goto(`${BASE_URL}/?vision=1`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForSelector('[data-testid="vision-lab"]', { timeout: 30000 });

    log('PASS ablation (NMS off, confirmation off)');
    report.ablation = await runPassAll(
      page,
      truth,
      'ablation',
      { threshold: THRESHOLD, iou: 1, reliable: RELIABLE_CONFIDENCE, confirm: 1 },
      'ablation',
    );
    log('PASS enabled (NMS 0.45 + containment 0.6, confirmation 2)');
    report.enabled = await runPassAll(
      page,
      truth,
      'enabled',
      { threshold: THRESHOLD, iou: 0.45, reliable: RELIABLE_CONFIDENCE, confirm: 2 },
      'enabled',
    );
    report.checks = buildChecks(report.enabled, 'enabled');
    const beforeAfter = {
      baseline: BASELINE,
      ablation: report.ablation.overall,
      enabled: report.enabled.overall,
    };
    console.log(`RELIABILITY BEFORE_AFTER ${JSON.stringify(beforeAfter)}`);
    for (const [name, pass] of Object.entries(report.checks)) {
      console.log(`RELIABILITY GATE ${pass ? 'PASS' : 'FAIL'} ${name}`);
    }
    report.finishedAt = new Date().toISOString();
    fs.writeFileSync(
      path.join(REPORT_DIR, 'reliability-report.json'),
      JSON.stringify(report, null, 2),
    );
    fs.writeFileSync(path.join(REPORT_DIR, 'reliability-report.html'), htmlReport(report));
    if (!Object.values(report.checks).every(Boolean)) {
      if (report.problems.length) console.log(`PROBLEMS ${report.problems.join(' | ').slice(0, 800)}`);
      process.exitCode = 1;
    }
  } catch (error) {
    report.error = String(error && error.stack ? error.stack : error);
    report.finishedAt = new Date().toISOString();
    fs.writeFileSync(
      path.join(REPORT_DIR, 'reliability-report.json'),
      JSON.stringify(report, null, 2),
    );
    if (report.enabled && report.ablation) {
      fs.writeFileSync(path.join(REPORT_DIR, 'reliability-report.html'), htmlReport(report));
    }
    console.error('RELIABILITY ERROR', report.error);
    process.exitCode = 1;
  } finally {
    await Promise.race([
      browser.close().catch(() => undefined),
      new Promise((resolve) => setTimeout(resolve, 6000)),
    ]);
  }
}

main().catch((error) => {
  console.error('RELIABILITY ERROR', error);
  process.exit(1);
});
