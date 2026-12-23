// Mission 07B — Game-Aware Detection & Tactical Intelligence benchmark.
//
// Runs the ORIGINAL Mission 06 fixtures + independent Ground Truth (unchanged)
// and the ONE new Sports motion sequence (vision-report/07b/ground-truth-07b.json,
// authored before any model run) through the built Vision Lab in Chromium:
//   pass "generic_no_specialized" — profile forced generic, specialized off
//                                   (07B runtime without genre specialization);
//   pass "specialized_off"        — profile auto, specialized detector off
//                                   (genre strategies/events, no secondary model);
//   pass "full"                   — profile auto, specialized detector on
//                                   (full Mission 07B).
// Reports strict precision, recall, region precision, FP, FN, duplicate track
// rate, tracking accuracy, tactical accuracy, change accuracy, scene-change
// accuracy, unknown handling, event accuracy, profile selection, average/P95
// latency, memory, model init time and throughput per pass and per genre, plus
// sports-specific results, browser runtime tests (including a secondary-model
// failure fallback) and the Mission 07A baseline (c0fe514) for comparison.
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('@playwright/test');

const BASE_URL = (process.env.COACH_URL || 'http://127.0.0.1:4173').replace(/\/+$/, '');
const ROOT = path.join(__dirname, '..');
const REPORT_ROOT = path.join(ROOT, 'vision-report');
const REPORT_DIR = path.join(REPORT_ROOT, '07b');
const GENRES = ['fps', 'racing', 'rpg', 'sports', 'strategy', 'survival'];
const RELIABLE_CONFIDENCE = 0.55;
const HIGH_CONFIDENCE = 0.65;
const THRESHOLD = 0.35;

// Gates are the Mission 07B acceptance targets from the brief (not lowered).
const GATES = {
  precision: 0.7,
  recall: 0.82,
  regionPrecision: 0.95,
  trackingAccuracy: 0.95,
  duplicateTrackRateMax: 0.05,
  tacticalAccuracy: 0.75,
  changeAccuracy: 0.7,
  sceneChangeAccuracy: 0.95,
  unknownHandling: 0.95,
  sportsRecall: 0.65,
  sportsPrecision: 0.6,
  sportsTacticalAccuracy: 0.5,
  sportsChangeAccuracy: 0.5,
  motionRecall: 0.5,
  motionEventAccuracy: 0.8,
};

// Verified Mission 07A numbers from the real CI run on c0fe514 (artifact
// 17661107914): cited, not re-written.
const BASELINE_07A = {
  commit: 'c0fe514',
  runId: '51329275487',
  jobId: '158572023185',
  artifactId: '17661107914',
  overall: {
    precision: 0.721,
    recall: 0.775,
    regionPrecision: 1,
    falsePositives: 12,
    falseNegatives: 9,
    trackingConsistency: 1,
    duplicateTrackRate: 0,
    tacticalDecisionAccuracy: 0.667,
    changeAccuracy: 0.615,
    sceneChangeAccuracy: 1,
    unknownHandlingAccuracy: 1,
    latencyAvgMs: 1364,
    latencyP95Ms: 1429,
    memoryMbAvg: 11.3,
  },
  sports: {
    recall: 0.375,
    precision: 0.3,
    tacticalAccuracy: 0,
    changeAccuracy: 0,
    detections: 10,
    truePositives: 3,
  },
};

const PROFILE_EXPECTATIONS = {
  fps: { profile: 'fps', fallback: false },
  racing: { profile: 'racing', fallback: false },
  rpg: { profile: 'third-person-action', fallback: false },
  sports: { profile: 'sports', fallback: false },
  strategy: { profile: 'moba', fallback: false },
  survival: { profile: 'generic', fallback: true },
  scene: { profile: 'fps', fallback: false },
};

const CANDIDATE_ONLY_KINDS = [
  'possession_candidate',
  'scoring_candidate',
  'overtake_candidate',
  'threat_candidate',
  'attack_candidate',
  'damage_candidate',
  'elimination_candidate',
  'team_group_candidate',
  'fuel_low',
  'hud_ammo_low',
];

function log(message) {
  console.log(`${new Date().toISOString()} ${message}`);
}

function norm(value) {
  return String(value || '').replace(/\s+/g, ' ').trim().toLowerCase();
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
    eventFrames: 0,
    expectedEvents: 0,
    foundEvents: 0,
    eventFieldChecks: 0,
    eventFieldPassed: 0,
    candidateStatusChecks: 0,
    candidateStatusPassed: 0,
    frameEvents: 0,
    totalLatency: 0,
    latencies: [],
    memories: [],
    rawCount: 0,
    suppressedCount: 0,
    secondaryAccepted: 0,
    secondaryRejected: 0,
    secondaryUnavailable: 0,
    loadMs: null,
    secondaryLoadMs: null,
    profileChecks: 0,
    profilePassed: 0,
    unsupportedEvents: 0,
  };
}

function scoreFrame(gtFrame, appFrame, metrics, profileExpectation) {
  metrics.frames += 1;
  if (appFrame.result.status !== 'ready') {
    metrics.gtSubjects += gtFrame.subjects.length;
    metrics.falseNegatives += gtFrame.subjects.length;
    metrics.expectedChanges += (gtFrame.expectedChanges || []).length;
    metrics.sceneFrames += 1;
    metrics.profileChecks += 1;
    return { id: gtFrame.id, status: appFrame.result.status, error: appFrame.result.error || '' };
  }
  const detections = appFrame.result.detections || [];
  const tracks = appFrame.result.tracks || [];
  const events = appFrame.result.events || [];
  metrics.rawCount += appFrame.result.rawCount || 0;
  metrics.suppressedCount += appFrame.result.suppressedCount || 0;
  const lat = appFrame.result.totalLatencyMs ?? appFrame.result.latencyMs;
  if (typeof lat === 'number') metrics.latencies.push(lat);
  if (typeof appFrame.result.memoryMb === 'number') metrics.memories.push(appFrame.result.memoryMb);
  if (metrics.loadMs === null && typeof appFrame.result.loadMs === 'number') metrics.loadMs = appFrame.result.loadMs;
  if (appFrame.result.secondary) {
    const sec = appFrame.result.secondary;
    if (typeof sec.loadMs === 'number' && metrics.secondaryLoadMs === null) metrics.secondaryLoadMs = sec.loadMs;
    metrics.secondaryAccepted += sec.accepted || 0;
    metrics.secondaryRejected += sec.rejected || 0;
    if (sec.status === 'unavailable') metrics.secondaryUnavailable += 1;
  }
  if (profileExpectation) {
    metrics.profileChecks += 1;
    const profile = appFrame.result.profile;
    if (
      profile &&
      profile.profile === profileExpectation.profile &&
      Boolean(profile.fallback) === Boolean(profileExpectation.fallback)
    ) {
      metrics.profilePassed += 1;
    }
  }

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
      const geometry = rectGeometry(
        a.frames[a.frames.length - 1].box,
        b.frames[b.frames.length - 1].box,
      );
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

  metrics.frameEvents += events.length;
  for (const event of events) {
    for (const field of ['id', 'profile', 'kind', 'subject', 'detail', 'confidence', 'frameIndex', 'timestamp', 'source', 'status']) {
      metrics.eventFieldChecks += 1;
      if (event[field] !== undefined && event[field] !== null && event[field] !== '') {
        metrics.eventFieldPassed += 1;
      }
    }
    if (Array.isArray(event.evidence) && event.evidence.length > 0) metrics.eventFieldPassed += 1;
    metrics.eventFieldChecks += 1;
    if (CANDIDATE_ONLY_KINDS.includes(event.kind)) {
      metrics.candidateStatusChecks += 1;
      if (event.status === 'candidate') metrics.candidateStatusPassed += 1;
      else metrics.unsupportedEvents += 1;
    }
  }
  if ((gtFrame.expectedEventKinds || []).length > 0) {
    metrics.eventFrames += 1;
    for (const kind of gtFrame.expectedEventKinds) {
      metrics.expectedEvents += 1;
      if (events.some((event) => event.kind === kind)) metrics.foundEvents += 1;
    }
  }

  return {
    id: gtFrame.id,
    status: 'ready',
    profile: appFrame.result.profile ? appFrame.result.profile.profile : null,
    profileFallback: Boolean(appFrame.result.profile && appFrame.result.profile.fallback),
    secondaryStatus: appFrame.result.secondary ? appFrame.result.secondary.status : 'none',
    detections: detections.length,
    matched: matched.size,
    expected: gtFrame.subjects.length,
    events: events.map((event) => `${event.kind}:${event.status}`),
    duplicateTracks: flagged.size,
    latencyMs: lat,
    memoryMb: appFrame.result.memoryMb ?? null,
    processingMs: appFrame.processingMs ?? null,
    peakMemoryMb: appFrame.peakMemoryMb ?? null,
    runtime: appFrame.result.runtime || null,
    secondary: appFrame.result.secondary || null,
    ocr: (appFrame.ocrLines || []).map((line) => line.text),
    changes: (appFrame.result.changes || []).map((change) => `${change.kind}:${change.subject}`),
    detectionList: detections.map(
      (det) =>
        `${det.className}:${det.cocoClass}:${Math.round(det.confidence * 100)}:${det.verified ? 'v' : '-'}:${det.trackId || '-'}:${det.model}`,
    ),
    decision: appFrame.decision,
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
    trackingAccuracy: ratio(metrics.trackPairsStable, metrics.trackPairs),
    trackPairs: metrics.trackPairs,
    duplicateTrackRate: ratio(metrics.duplicateTrackSlots, metrics.activeTrackSlots),
    changeAccuracy: ratio(metrics.foundChanges, metrics.expectedChanges),
    expectedChanges: metrics.expectedChanges,
    foundChanges: metrics.foundChanges,
    sceneChangeAccuracy: ratio(metrics.sceneCorrect, metrics.sceneFrames),
    tacticalAccuracy: ratio(metrics.tacticalPassed, metrics.tacticalFrames),
    tacticalFrames: metrics.tacticalFrames,
    unknownHandling: ratio(metrics.unknownPassed, metrics.unknownChecks),
    eventAccuracy: ratio(metrics.foundEvents, metrics.expectedEvents),
    expectedEvents: metrics.expectedEvents,
    foundEvents: metrics.foundEvents,
    eventFieldIntegrity: ratio(metrics.eventFieldPassed, metrics.eventFieldChecks),
    candidateStatusIntegrity: ratio(metrics.candidateStatusPassed, metrics.candidateStatusChecks),
    frameEvents: metrics.frameEvents,
    rawDetections: metrics.rawCount,
    suppressedByNms: metrics.suppressedCount,
    secondaryAccepted: metrics.secondaryAccepted,
    secondaryRejected: metrics.secondaryRejected,
    secondaryUnavailableFrames: metrics.secondaryUnavailable,
    profileAccuracy: ratio(metrics.profilePassed, metrics.profileChecks),
    profileChecks: metrics.profileChecks,
    latencyAvgMs: avgLatency,
    latencyP95Ms: p95,
    latencyMinMs: sorted.length ? sorted[0] : null,
    latencyMaxMs: sorted.length ? sorted[sorted.length - 1] : null,
    throughputFps: avgLatency ? Number((1000 / avgLatency).toFixed(2)) : null,
    memoryMbAvg: memoryAvg,
    memoryMbMax: memories.length ? Math.max(...memories) : null,
    modelLoadMs: metrics.loadMs,
    secondaryLoadMs: metrics.secondaryLoadMs,
  };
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

async function runPass(page, paths, options) {
  const previous = String(
    (await page.locator('[data-testid="vision-frames-json"]').textContent()) || '',
  );
  await page.fill('[data-testid="vision-threshold"]', String(options.threshold));
  await page.fill('[data-testid="vision-iou"]', '0.45');
  await page.fill('[data-testid="vision-reliable"]', String(RELIABLE_CONFIDENCE));
  await page.fill('[data-testid="vision-confirm"]', '2');
  await page.selectOption('[data-testid="vision-profile"]', options.profile);
  await page.selectOption('[data-testid="vision-specialized"]', options.specialized);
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
    { timeout: 600000 },
  );
  const json = await page.locator('[data-testid="vision-frames-json"]').textContent();
  return JSON.parse(String(json || '[]'));
}

async function runPassSequence(page, sequence, options, passName) {
  const appFrames = await runPass(
    page,
    sequence.frames.map((frame) => path.join(REPORT_ROOT, frame.file)),
    options,
  );
  if (appFrames.length !== sequence.frames.length) {
    throw new Error(`${passName}/${sequence.id}: ${appFrames.length} frames returned, expected ${sequence.frames.length}`);
  }
  const metrics = emptyMetrics();
  const frameReports = [];
  for (let index = 0; index < sequence.frames.length; index += 1) {
    const scored = scoreFrame(
      sequence.frames[index],
      appFrames[index],
      metrics,
      sequence.profileExpectation || null,
    );
    frameReports.push(scored);
  }
  trackingPairsForGroup(sequence.frames, appFrames, metrics);
  return { metrics, appFrames, frameReports };
}

async function runPassAll(page, truth, motionTruth, options, passName) {
  const sequences = [
    ...GENRES.map((genre) => ({
      id: genre,
      frames: truth.frames.filter((frame) => frame.genre === genre),
      profileExpectation: PROFILE_EXPECTATIONS[genre],
    })),
    {
      id: 'scene',
      frames: truth.frames.filter((frame) => frame.genre === 'scene'),
      profileExpectation: PROFILE_EXPECTATIONS.scene,
    },
    {
      id: 'sports-motion',
      frames: motionTruth.frames,
      profileExpectation: { profile: 'sports', fallback: false },
    },
  ];
  const overall = emptyMetrics();
  const genres = {};
  const frameReports = [];
  for (const sequence of sequences) {
    const { metrics, frameReports: frameRows } = await runPassSequence(page, sequence, options, passName);
    frameReports.push(...frameRows);
    const summary = summarize(metrics);
    genres[sequence.id] = summary;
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
    console.log(
      `07B ${passName} SEQ ${sequence.id} frames=${summary.frames} detections=${summary.detections} tp=${summary.truePositives} fp=${summary.falsePositives} fn=${summary.falseNegatives} precision=${pctText(summary.strictPrecision)} recall=${pctText(summary.recall)} tracking=${pctText(summary.trackingAccuracy)} dup=${pctText(summary.duplicateTrackRate)} changes=${pctText(summary.changeAccuracy)} scene=${pctText(summary.sceneChangeAccuracy)} tactical=${pctText(summary.tacticalAccuracy)} unknown=${pctText(summary.unknownHandling)} events=${summary.foundEvents}/${summary.expectedEvents} profile=${pctText(summary.profileAccuracy)} latency=${summary.latencyAvgMs}/${summary.latencyP95Ms}ms memory=${summary.memoryMbAvg}MB`,
    );
    await page
      .screenshot({
        path: path.join(REPORT_DIR, 'screenshots', `${passName}-${sequence.id}.png`),
        timeout: 20000,
      })
      .catch(() => undefined);
  }
  const overallSummary = summarize(overall);
  overallSummary.sceneChangeAccuracy = genres.scene ? genres.scene.sceneChangeAccuracy : null;
  console.log(`07B ${passName} OVERALL ${JSON.stringify(overallSummary)}`);
  return { overall: overallSummary, sequences: genres, frames: frameReports };
}

async function runtimeCheck(browser, truth, motionTruth) {
  const notes = [];
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    const page = await context.newPage();
    page.on('pageerror', (error) => notes.push(`pageerror: ${error.message}`));
    page.on('console', (message) => {
      if (message.type() !== 'error') return;
      const text = message.text();
      if (/favicon/i.test(text) || /Failed to load resource/i.test(text)) return;
      notes.push(`console: ${text.slice(0, 200)}`);
    });
    await page.goto(`${BASE_URL}/?vision=1`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForSelector('[data-testid="vision-lab"]', { timeout: 30000 });
    const motionPaths = motionTruth.frames.map((frame) => path.join(REPORT_ROOT, frame.file));
    const frames = await runPass(page, motionPaths, {
      threshold: THRESHOLD,
      profile: 'auto',
      specialized: 'on',
    });
    const profileBadge = page.locator('[data-testid="vision-profile-badge"]');
    const sportsBox = page.locator('[data-testid="vision-sports"]');
    const eventRows = await page.locator('[data-testid="vision-event"]').count();
    const checks = {
      'browser: sports motion frames are ready': frames.every((frame) => frame.result.status === 'ready'),
      'browser: the sports profile is auto-selected from evidence': frames.every(
        (frame) => frame.result.profile && frame.result.profile.profile === 'sports',
      ),
      'browser: the profile badge shows sports': (await profileBadge.getAttribute('data-profile')) === 'sports',
      'browser: the sports summary box is rendered': (await sportsBox.count()) === 1,
      'browser: event rows are rendered in the page': eventRows === (frames[frames.length - 1].result.events || []).length,
      'browser: the specialized detector reports a status': frames.every(
        (frame) => frame.result.secondary && ['ready', 'unavailable'].includes(frame.result.secondary.status),
      ),
      'browser: no uncaught page error': notes.filter((line) => line.startsWith('pageerror')).length === 0,
    };
    await page
      .screenshot({
        path: path.join(REPORT_DIR, 'screenshots', 'runtime-sports-motion.png'),
        timeout: 20000,
      })
      .catch(() => undefined);
    return { checks, notes, lastFrame: frames[frames.length - 1] };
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
    page.on('console', (message) => {
      if (message.type() !== 'error') return;
      const text = message.text();
      if (/favicon/i.test(text) || /Failed to load resource/i.test(text)) return;
      notes.push(`console: ${text.slice(0, 200)}`);
    });
    await page.goto(`${BASE_URL}/?vision=1`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForSelector('[data-testid="vision-lab"]', { timeout: 30000 });
    const sportsPaths = truth.frames
      .filter((frame) => frame.genre === 'sports')
      .map((frame) => path.join(REPORT_ROOT, frame.file));
    const frames = await runPass(page, sportsPaths, {
      threshold: THRESHOLD,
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
    await page
      .screenshot({
        path: path.join(REPORT_DIR, 'screenshots', 'runtime-specialized-fallback.png'),
        timeout: 20000,
      })
      .catch(() => undefined);
    return { checks, notes };
  } finally {
    await context.close().catch(() => undefined);
  }
}

function buildChecks(report) {
  const full = report.passes.full.overall;
  const sportsOriginal = report.passes.full.sequences.sports;
  const motion = report.passes.full.sequences['sports-motion'];
  const checks = {};
  checks['the six genres are all measured with 3 frames'] = GENRES.every(
    (genre) => report.passes.full.sequences[genre] && report.passes.full.sequences[genre].frames === 3,
  );
  checks['the new sports-motion sequence is measured with 3 frames'] = motion.frames === 3;
  checks[`overall precision >= ${GATES.precision}`] = (full.strictPrecision ?? 0) >= GATES.precision;
  checks[`overall recall >= ${GATES.recall}`] = (full.recall ?? 0) >= GATES.recall;
  checks[`region precision >= ${GATES.regionPrecision}`] = (full.regionPrecision ?? 0) >= GATES.regionPrecision;
  checks[`tracking accuracy >= ${GATES.trackingAccuracy}`] = (full.trackingAccuracy ?? 0) >= GATES.trackingAccuracy;
  checks[`duplicate track rate <= ${GATES.duplicateTrackRateMax}`] = (full.duplicateTrackRate ?? 0) <= GATES.duplicateTrackRateMax;
  checks[`tactical accuracy >= ${GATES.tacticalAccuracy}`] = (full.tacticalAccuracy ?? 0) >= GATES.tacticalAccuracy;
  checks[`change accuracy >= ${GATES.changeAccuracy}`] = (full.changeAccuracy ?? 0) >= GATES.changeAccuracy;
  checks[`scene-change accuracy >= ${GATES.sceneChangeAccuracy}`] = (full.sceneChangeAccuracy ?? 0) >= GATES.sceneChangeAccuracy;
  checks[`unknown handling >= ${GATES.unknownHandling}`] = (full.unknownHandling ?? 0) >= GATES.unknownHandling;
  checks[`sports recall >= ${GATES.sportsRecall}`] = (sportsOriginal.recall ?? 0) >= GATES.sportsRecall;
  checks[`sports precision >= ${GATES.sportsPrecision}`] = (sportsOriginal.strictPrecision ?? 0) >= GATES.sportsPrecision;
  checks[`sports tactical accuracy >= ${GATES.sportsTacticalAccuracy}`] = (sportsOriginal.tacticalAccuracy ?? 0) >= GATES.sportsTacticalAccuracy;
  checks[`sports change accuracy >= ${GATES.sportsChangeAccuracy}`] = (sportsOriginal.changeAccuracy ?? 0) >= GATES.sportsChangeAccuracy;
  checks[`sports-motion recall >= ${GATES.motionRecall}`] = (motion.recall ?? 0) >= GATES.motionRecall;
  checks[`sports-motion expected events >= ${GATES.motionEventAccuracy}`] = (motion.eventAccuracy ?? 0) >= GATES.motionEventAccuracy;
  checks['profile selection matches the expected profile on every frame'] = (full.profileAccuracy ?? 0) >= 1;
  checks['every candidate-only event is marked candidate'] = (full.candidateStatusIntegrity ?? 1) >= 1;
  checks['every event carries its frame, confidence, source, evidence and status'] = (full.eventFieldIntegrity ?? 0) >= 1;
  checks['the full pass uses the specialized detector on sports frames'] = full.secondaryAccepted > 0;
  checks['browser runtime checks pass'] = Object.values(report.runtime.checks).every(Boolean);
  checks['specialized detector fallback checks pass'] = Object.values(report.fallback.checks).every(Boolean);
  return checks;
}

function htmlReport(report) {
  const row = (label, value) => `<tr><th>${escapeHtml(label)}</th><td>${value}</td></tr>`;
  const passes = ['generic_no_specialized', 'specialized_off', 'full'];
  const metric = (label, key, pct = true) => {
    const cells = passes
      .map((name) => {
        const value = report.passes[name]?.overall?.[key];
        return `<td>${value === null || value === undefined ? 'n/a' : pct ? pctText(value) : String(value)}</td>`;
      })
      .join('');
    const base = BASELINE_07A.overall[key];
    return `<tr><td>${escapeHtml(label)}</td><td>${base === undefined || base === null ? 'n/a' : pct ? pctText(base) : String(base)}</td>${cells}</tr>`;
  };
  const checks = Object.entries(report.checks || {})
    .map(([name, pass]) => `<tr><td>${pass ? 'PASS' : 'FAIL'}</td><td>${escapeHtml(name)}</td></tr>`)
    .join('\n');
  const genreRows = [...GENRES, 'scene', 'sports-motion']
    .filter((name) => report.passes.full.sequences[name])
    .map((name) => {
      const r = report.passes.full.sequences[name];
      return `<tr><td>${name}</td><td>${r.detections}</td><td>${r.truePositives}</td><td>${r.falsePositives}</td><td>${r.falseNegatives}</td><td>${pctText(r.strictPrecision)}</td><td>${pctText(r.recall)}</td><td>${pctText(r.trackingAccuracy)}</td><td>${pctText(r.duplicateTrackRate)}</td><td>${pctText(r.changeAccuracy)}</td><td>${pctText(r.tacticalAccuracy)}</td><td>${pctText(r.unknownHandling)}</td><td>${r.foundEvents}/${r.expectedEvents}</td><td>${r.latencyAvgMs}/${r.latencyP95Ms} ms</td><td>${r.memoryMbAvg} MB</td></tr>`;
    })
    .join('\n');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>AIGAMERIA Mission 07B Game-Aware Vision</title>
<style>body{font-family:Arial,sans-serif;background:#050a12;color:#e2e8f0;margin:24px}table{border-collapse:collapse;width:100%;margin:16px 0}th,td{border:1px solid #1e293b;padding:6px 8px;text-align:left;font-size:12px}th{background:#0f172a}</style></head><body>
<h1>AIGAMERIA Mission 07B — Game-Aware Detection &amp; Tactical Intelligence</h1>
<p>Original Mission 06 fixtures and Ground Truth are unchanged; the one new Sports motion sequence has its own Ground Truth written before the model ran (vision-report/07b/ground-truth-07b.json). Gates are the Mission 07B acceptance targets from the brief.</p>
<h2>Checks</h2><table><tr><th>Result</th><th>Check</th></tr>${checks}</table>
<h2>Before / after (same fixtures and independent Ground Truth)</h2>
<table><tr><th>Metric</th><th>Mission 07A baseline (c0fe514)</th><th>07B generic (no specialization)</th><th>07B profile, specialized off</th><th>07B full</th></tr>
${metric('Strict precision', 'strictPrecision')}
${metric('Recall', 'recall')}
${metric('Region precision', 'regionPrecision')}
${metric('False positives', 'falsePositives', false)}
${metric('False negatives', 'falseNegatives', false)}
${metric('Duplicate track rate', 'duplicateTrackRate')}
${metric('Tracking accuracy', 'trackingAccuracy')}
${metric('Tactical accuracy', 'tacticalAccuracy')}
${metric('Change accuracy', 'changeAccuracy')}
${metric('Scene-change accuracy', 'sceneChangeAccuracy')}
${metric('Unknown handling', 'unknownHandling')}
${metric('Detections', 'detections', false)}
${metric('Average inference latency (ms)', 'latencyAvgMs', false)}
${metric('P95 inference latency (ms)', 'latencyP95Ms', false)}
${metric('Memory average (MB)', 'memoryMbAvg', false)}
</table>
<h2>Sports-specific</h2>
<table><tr><th>Metric</th><th>Mission 07A baseline</th><th>07B original Sports frames</th><th>07B new Sports motion</th></tr>
<tr><th>Strict precision</th><td>${pctText(BASELINE_07A.sports.precision)}</td><td>${pctText(report.passes.full.sequences.sports.strictPrecision)}</td><td>${pctText(report.passes.full.sequences['sports-motion'].strictPrecision)}</td></tr>
<tr><th>Recall</th><td>${pctText(BASELINE_07A.sports.recall)}</td><td>${pctText(report.passes.full.sequences.sports.recall)}</td><td>${pctText(report.passes.full.sequences['sports-motion'].recall)}</td></tr>
<tr><th>Tactical accuracy</th><td>${pctText(BASELINE_07A.sports.tacticalAccuracy)}</td><td>${pctText(report.passes.full.sequences.sports.tacticalAccuracy)}</td><td>${pctText(report.passes.full.sequences['sports-motion'].tacticalAccuracy)}</td></tr>
<tr><th>Change accuracy</th><td>${pctText(BASELINE_07A.sports.changeAccuracy)}</td><td>${pctText(report.passes.full.sequences.sports.changeAccuracy)}</td><td>${pctText(report.passes.full.sequences['sports-motion'].changeAccuracy)}</td></tr>
<tr><th>Expected events</th><td>n/a</td><td>n/a</td><td>${report.passes.full.sequences['sports-motion'].foundEvents}/${report.passes.full.sequences['sports-motion'].expectedEvents} (${pctText(report.passes.full.sequences['sports-motion'].eventAccuracy)})</td></tr>
<tr><th>Tracking accuracy</th><td>${pctText(BASELINE_07A.overall.trackingConsistency)}</td><td>${pctText(report.passes.full.sequences.sports.trackingAccuracy)}</td><td>${pctText(report.passes.full.sequences['sports-motion'].trackingAccuracy)}</td></tr>
</table>
<h2>Per sequence (07B full)</h2><table><tr><th>Sequence</th><th>Detections</th><th>TP</th><th>FP</th><th>FN</th><th>Precision</th><th>Recall</th><th>Tracking</th><th>Duplicate track rate</th><th>Changes</th><th>Tactical</th><th>Unknowns</th><th>Events</th><th>Latency avg/P95</th><th>Memory</th></tr>${genreRows}</table>
<h2>Models</h2>
<table>${row('Primary', `${escapeHtml(report.models.primary.id)} (${escapeHtml(report.models.primary.label)}, ${escapeHtml(report.models.primary.license)}, ${report.models.primary.bytes} bytes)`)}${row('Secondary (Sports)', `${escapeHtml(report.models.secondary.id)} (${escapeHtml(report.models.secondary.label)}, ${escapeHtml(report.models.secondary.license)}, ${report.models.secondary.bytes} bytes)`)}${row('Runtime', 'transformers.js 3.8.1 + ONNX Runtime Web WASM on Chromium; CPU only')}</table>
<h2>Browser runtime and fallback</h2>
<pre>${escapeHtml(JSON.stringify({ runtime: report.runtime.checks, fallback: report.fallback.checks }, null, 2))}</pre>
<h2>Known limitations</h2>
<ul>${(report.limitations || []).map((line) => `<li>${escapeHtml(line)}</li>`).join('')}</ul>
${report.error ? `<h2>Error</h2><pre>${escapeHtml(report.error)}</pre>` : ''}
</body></html>`;
}

async function main() {
  fs.mkdirSync(path.join(REPORT_DIR, 'screenshots'), { recursive: true });
  const truth = JSON.parse(fs.readFileSync(path.join(REPORT_ROOT, 'ground-truth.json'), 'utf8'));
  const motionTruth = JSON.parse(
    fs.readFileSync(path.join(REPORT_DIR, 'ground-truth-07b.json'), 'utf8'),
  );
  // The 07B ground truth stores its frame paths relative to vision-report/07b;
  // prefix them so the same resolver reaches the files from vision-report/.
  for (const frame of motionTruth.frames || []) {
    if (!String(frame.file).startsWith('07b/')) frame.file = `07b/${frame.file}`;
  }
  const report = {
    startedAt: new Date().toISOString(),
    url: `${BASE_URL}/?vision=1`,
    groundTruthGeneratedAt: truth.generatedAt,
    motionGroundTruthGeneratedAt: motionTruth.generatedAt,
    gates: GATES,
    baselineMission07A: BASELINE_07A,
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
    },
    passes: {},
    runtime: { checks: {}, notes: [] },
    fallback: { checks: {}, notes: [] },
    limitations: [
      'Original Mission 06 fixtures and Ground Truth were not edited; one new Sports motion sequence (3 frames) was added with its own independently authored Ground Truth before the model ran.',
      'The new frames are authored composites from the same public photos (Xenova/transformers.js-docs, licence unclear → limitation); they are not commercial game screenshots.',
      'The models are COCO-pretrained (RT-DETRv2 r18vd int8 and YOLOS-tiny int8); game-specific entities still depend on the authored HUD ring cue and on the profile mapping. Goal zone and field boundaries are not detected by the current models and are reported as not visible.',
      'All runs are CPU/WASM in CI Chromium; WebGPU and physical devices were not tested. Latency includes the secondary detector when the Sports profile uses it.',
      'The secondary detector is loaded only for the Sports profile; other profiles keep the primary detector only.',
    ],
    problems: [],
  };
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    page.on('pageerror', (error) => report.problems.push(`pageerror: ${error.message}`));
    await page.goto(`${BASE_URL}/?vision=1`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForSelector('[data-testid="vision-lab"]', { timeout: 30000 });

    log('PASS generic_no_specialized');
    report.passes.generic_no_specialized = await runPassAll(
      page,
      truth,
      motionTruth,
      { threshold: THRESHOLD, profile: 'generic', specialized: 'off' },
      'generic',
    );
    log('PASS specialized_off');
    report.passes.specialized_off = await runPassAll(
      page,
      truth,
      motionTruth,
      { threshold: THRESHOLD, profile: 'auto', specialized: 'off' },
      'auto-off',
    );
    log('PASS full');
    report.passes.full = await runPassAll(
      page,
      truth,
      motionTruth,
      { threshold: THRESHOLD, profile: 'auto', specialized: 'on' },
      'full',
    );
    await context.close().catch(() => undefined);

    log('RUNTIME browser checks');
    report.runtime = await runtimeCheck(browser, truth, motionTruth);
    log('RUNTIME specialized fallback checks');
    report.fallback = await fallbackCheck(browser, truth);

    report.checks = buildChecks(report);
    report.finishedAt = new Date().toISOString();
    fs.writeFileSync(path.join(REPORT_DIR, 'mission-07b-report.json'), JSON.stringify(report, null, 2));
    fs.writeFileSync(path.join(REPORT_DIR, 'mission-07b-report.html'), htmlReport(report));
    for (const [name, pass] of Object.entries(report.checks)) {
      console.log(`07B GATE ${pass ? 'PASS' : 'FAIL'} ${name}`);
    }
    const full = report.passes.full.overall;
    console.log(
      `07B BEFORE_AFTER ${JSON.stringify({
        baseline: BASELINE_07A.overall,
        generic: report.passes.generic_no_specialized.overall,
        specializedOff: report.passes.specialized_off.overall,
        full,
        sportsBaseline: BASELINE_07A.sports,
        sportsOriginal: report.passes.full.sequences.sports,
        sportsMotion: report.passes.full.sequences['sports-motion'],
      })}`,
    );
    if (!Object.values(report.checks).every(Boolean)) {
      if (report.problems.length) console.log(`PROBLEMS ${report.problems.join(' | ').slice(0, 800)}`);
      process.exitCode = 1;
    }
  } catch (error) {
    report.error = String(error && error.stack ? error.stack : error);
    report.finishedAt = new Date().toISOString();
    fs.writeFileSync(path.join(REPORT_DIR, 'mission-07b-report.json'), JSON.stringify(report, null, 2));
    if (report.passes.full) {
      try {
        fs.writeFileSync(path.join(REPORT_DIR, 'mission-07b-report.html'), htmlReport(report));
      } catch {}
    }
    console.error('07B ERROR', report.error);
    process.exitCode = 1;
  } finally {
    await Promise.race([
      browser.close().catch(() => undefined),
      new Promise((resolve) => setTimeout(resolve, 6000)),
    ]);
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error('07B ERROR', error);
    process.exit(1);
  });
}

module.exports = {
  BASE_URL,
  ROOT,
  REPORT_ROOT,
  REPORT_DIR,
  GENRES,
  RELIABLE_CONFIDENCE,
  HIGH_CONFIDENCE,
  THRESHOLD,
  GATES,
  BASELINE_07A,
  emptyMetrics,
  scoreFrame,
  summarize,
  trackingPairsForGroup,
  runPass,
  runPassSequence,
  runPassAll,
  buildChecks,
  runtimeCheck,
  fallbackCheck,
};
