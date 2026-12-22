// The Visual Intelligence acceptance journey in real Chromium at desktop
// (1440×900), tablet (1024×768), Android (Pixel 5), iPhone 15 Pro Max and
// 320px iPhone SE sizes.
//
// For every profile it uploads the real fixture frames into the built Vision
// Lab, checks the real model detection, stable tracking ids, movement and
// disappearance, scene change, Game State update (source, confidence, time),
// the tactical response, unknown objects, the OCR/vision conflict, the
// low-confidence candidate rule and the honest fallback when the model files
// cannot be loaded. Results, screenshots and the parsed app JSON are written
// to vision-report/acceptance.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, devices } = require('@playwright/test');

const BASE_URL = (process.env.COACH_URL || 'http://127.0.0.1:4173').replace(/\/+$/, '');
const ROOT = path.join(__dirname, '..');
const REPORT_ROOT = path.join(ROOT, 'vision-report');
const REPORT_DIR = path.join(REPORT_ROOT, 'acceptance');
const truth = JSON.parse(fs.readFileSync(path.join(REPORT_ROOT, 'ground-truth.json'), 'utf8'));

function log(message) {
  console.log(`${new Date().toISOString()} ${message}`);
}

function gt(id) {
  const frame = truth.frames.find((entry) => entry.id === id);
  if (!frame) throw new Error(`ground truth has no frame ${id}`);
  return frame;
}

function framePath(id) {
  return path.join(REPORT_ROOT, gt(id).file);
}

function deviceOptions(name, fallback) {
  const device = devices[name];
  if (!device) return fallback;
  const { defaultBrowserType, ...rest } = device;
  void defaultBrowserType;
  return rest;
}

const PROFILES = [
  { name: 'desktop', options: { viewport: { width: 1440, height: 900 } } },
  { name: 'tablet', options: { viewport: { width: 1024, height: 768 }, hasTouch: true } },
  {
    name: 'android-pixel5',
    options: deviceOptions('Pixel 5', {
      viewport: { width: 393, height: 851 },
      hasTouch: true,
      isMobile: true,
      deviceScaleFactor: 2.75,
    }),
  },
  {
    name: 'iphone15-promax',
    options: deviceOptions('iPhone 15 Pro Max', {
      viewport: { width: 430, height: 932 },
      hasTouch: true,
      isMobile: true,
      deviceScaleFactor: 3,
    }),
  },
  {
    name: 'iphone-se',
    options: deviceOptions('iPhone SE', {
      viewport: { width: 320, height: 568 },
      hasTouch: true,
      isMobile: true,
      deviceScaleFactor: 2,
    }),
  },
];

function centerInside(detBox, rect, pad = 0.05) {
  const cx = detBox.x + detBox.w / 2;
  const cy = detBox.y + detBox.h / 2;
  return (
    cx >= rect.x - pad &&
    cx <= rect.x + rect.w + pad &&
    cy >= rect.y - pad &&
    cy <= rect.y + rect.h + pad
  );
}

function matches(det, subject) {
  return (
    subject.cocoClasses.includes(String(det.cocoClass || '').toLowerCase()) &&
    det.className === subject.gameClass &&
    centerInside(det.box, subject.rect)
  );
}

function findSubject(subject, detections) {
  return (detections || []).find((det) => matches(det, subject)) || null;
}

function isReliable(det) {
  if (det.confidence < 0.55) return false;
  if (det.visibility === 'unknown') return false;
  if (det.className === 'person' || det.className === 'interactive-object') return false;
  return Boolean(det.verified) || det.confidence >= 0.65;
}

function planText(plan) {
  return String(
    [
      plan.action,
      plan.reason,
      ...(plan.risks || []),
      ...(plan.priorities || []),
      ...(plan.unknowns || []),
    ].join(' '),
  );
}

async function framesJson(page) {
  const text = await page.locator('[data-testid="vision-frames-json"]').textContent();
  return { text: String(text || ''), frames: JSON.parse(String(text || '[]')) };
}

async function waitFinished(page, expectedFrames, previousText) {
  await page.waitForFunction(
    ({ total, previous }) => {
      const lab = document.querySelector('[data-testid="vision-lab"]');
      if (!lab) return false;
      if (lab.getAttribute('data-busy') !== 'false') return false;
      if (Number(lab.getAttribute('data-frames') || '0') !== total) return false;
      const el = document.querySelector('[data-testid="vision-frames-json"]');
      const text = el ? el.textContent || '' : '';
      if (text.length === 0) return false;
      if (previous !== null && text === previous) return false;
      return true;
    },
    { total: expectedFrames, previous: previousText ?? null },
    { timeout: 420000 },
  );
}

async function runFrames(page, ids, threshold) {
  const before = await framesJson(page);
  await page.fill('[data-testid="vision-threshold"]', String(threshold));
  await page.setInputFiles(
    '[data-testid="vision-files"]',
    ids.map((id) => framePath(id)),
  );
  await waitFinished(page, ids.length, before.text);
  return framesJson(page);
}

async function rerun(page, threshold) {
  const before = await framesJson(page);
  await page.fill('[data-testid="vision-threshold"]', String(threshold));
  await page.click('[data-testid="vision-run"]');
  await waitFinished(page, before.frames.length, before.text);
  return framesJson(page);
}

async function shot(page, profile, name) {
  await page
    .screenshot({ path: path.join(REPORT_DIR, `${profile}-${name}.png`), timeout: 20000 })
    .catch(() => undefined);
}

async function fpsScenario(page, profile) {
  const { frames } = await runFrames(page, ['fps-f1', 'fps-f2', 'fps-f3'], 0.35);
  assert.equal(frames.length, 3, `${profile}: three frames should be read`);
  for (const frame of frames) {
    assert.equal(
      frame.result.status,
      'ready',
      `${profile}: frame ${frame.frameIndex + 1} should be ready (${frame.result.error || ''})`,
    );
    assert.equal(frame.result.model, 'rtdetr-v2-r18vd-int8');
    assert.equal(frame.result.modelLicense, 'Apache-2.0');
    assert.ok(frame.result.latencyMs > 0, `${profile}: latency should be measured`);
  }
  assert.ok(typeof frames[0].result.loadMs === 'number', `${profile}: model load time should be measured`);
  assert.ok(
    frames.some((frame) => typeof frame.result.memoryMb === 'number'),
    `${profile}: memory should be measured`,
  );

  // Real detection on the real fixture frame.
  const detections0 = frames[0].result.detections;
  assert.ok(detections0.length > 0, `${profile}: the model should detect objects`);
  assert.ok(detections0.some(isReliable), `${profile}: at least one reliable detection is expected`);
  const gtEnemy0 = gt('fps-f1').subjects.find((subject) => subject.trackKey === 'enemy');
  const gtPlayer0 = gt('fps-f1').subjects.find((subject) => subject.trackKey === 'player');
  const enemy0 = findSubject(gtEnemy0, detections0);
  const player0 = findSubject(gtPlayer0, detections0);
  assert.ok(enemy0, `${profile}: the enemy should be detected on frame 1 (${JSON.stringify(detections0.map((d) => `${d.className}:${d.cocoClass}`))})`);
  assert.ok(player0, `${profile}: the player should be detected on frame 1`);
  assert.ok(enemy0.verified, `${profile}: the enemy ring should verify the detection`);
  assert.ok(enemy0.marker, `${profile}: the marker colour should be recorded`);

  // OCR/vision conflict is recorded, both values are kept.
  const conflict = (frames[0].after.conflicts || []).find((entry) => entry.key === 'visibleEnemies');
  assert.ok(conflict, `${profile}: the OCR/vision conflict should be recorded`);
  assert.equal(conflict.ocr, '5 enemies');
  assert.ok(/^\d+ enemies$/.test(conflict.vision), `${profile}: the vision count should be stated`);
  assert.notEqual(conflict.vision, '5 enemies', `${profile}: the OCR value should not replace the vision value`);
  assert.ok(
    frames[0].after.fields.some((field) => field.key === 'visibleEnemies' && field.source === 'ocr'),
    `${profile}: the OCR enemy field should be kept`,
  );
  assert.ok(
    frames[0].after.fields.some((field) => field.key === 'visibleEnemies' && field.source === 'vision'),
    `${profile}: the vision enemy field should be kept`,
  );

  // Stable tracking ids for the player and the moved enemy.
  const gtEnemy1 = gt('fps-f2').subjects.find((subject) => subject.trackKey === 'enemy');
  const gtPlayer1 = gt('fps-f2').subjects.find((subject) => subject.trackKey === 'player');
  const gtPlayer2 = gt('fps-f3').subjects.find((subject) => subject.trackKey === 'player');
  const enemy1 = findSubject(gtEnemy1, frames[1].result.detections);
  const player1 = findSubject(gtPlayer1, frames[1].result.detections);
  const player2 = findSubject(gtPlayer2, frames[2].result.detections);
  assert.ok(enemy1, `${profile}: the enemy should be detected on frame 2`);
  assert.ok(player1 && player2, `${profile}: the player should be tracked across frames`);
  assert.equal(enemy0.trackId, enemy1.trackId, `${profile}: the enemy track id should be stable`);
  assert.ok(player0.trackId && player0.trackId === player1.trackId && player1.trackId === player2.trackId, `${profile}: the player track id should be stable`);
  const enemyTrack = frames[1].result.tracks.find((track) => track.id === enemy1.trackId);
  assert.ok(enemyTrack, `${profile}: the enemy track should exist`);
  assert.ok(enemyTrack.displacement >= 0.04, `${profile}: the enemy move should be measured`);
  assert.ok(
    frames[1].result.changes.some((change) => change.kind === 'moved' && /enemy/i.test(change.subject)),
    `${profile}: the enemy move should be a change event`,
  );
  const gone = frames[2].result.changes.find(
    (change) =>
      ['occluded', 'disappeared', 'exited'].includes(change.kind) && /enemy/i.test(change.subject),
  );
  assert.ok(gone, `${profile}: the enemy leaving the view should be a change event`);

  // State update carries source, confidence, timestamp and unknowns.
  const last = frames[2];
  const visionFields = last.after.fields.filter((field) => field.source === 'vision');
  assert.ok(visionFields.length > 0, `${profile}: the state should carry vision fields`);
  for (const field of visionFields) {
    assert.equal(typeof field.confidence, 'number');
    assert.equal(field.at, last.timestamp, `${profile}: the vision field should keep the frame time`);
    assert.equal(typeof field.verified, 'boolean');
  }
  assert.ok(last.after.unknowns.includes('weapons'), `${profile}: a missing weapon stays unknown`);
  const reliableVehicle = last.result.detections.some(
    (det) => det.className === 'vehicle' && isReliable(det),
  );
  assert.equal(
    last.after.unknowns.includes('vehicles'),
    !reliableVehicle,
    `${profile}: a class stays unknown unless a reliable detection backs it`,
  );
  if (reliableVehicle) {
    assert.ok(
      last.after.fields.some((field) => field.key === 'vehicles' && field.source === 'vision'),
      `${profile}: a reliable vehicle should be shown with its source`,
    );
  }
  assert.ok(!last.after.unknowns.includes('vision-unavailable'));
  assert.equal(last.after.visionStatus, 'ready');

  // Tactical decision cites the vision evidence and the unknowns.
  assert.ok(
    frames[0].decision.ruleIds.includes('vision-enemy-close'),
    `${profile}: the close enemy should drive a vision rule`,
  );
  assert.ok(frames[0].decision.action.includes('enemy'));
  assert.ok(
    last.decision.ruleIds.some((id) => id.startsWith('vision-')),
    `${profile}: the last decision should use a vision rule`,
  );
  assert.ok(/enemy|health item/i.test(planText(last.decision)), `${profile}: the plan should mention the vision objects`);
  assert.ok(
    last.decision.unknowns.some((line) => line.includes('No weapon was detected')),
    `${profile}: the missing weapon should be stated`,
  );
  if (last.after.unknowns.includes('vehicles')) {
    assert.ok(
      last.decision.unknowns.some((line) => line.includes('No vehicle was detected')),
      `${profile}: an unknown vehicle should be stated`,
    );
  }
  assert.ok(!last.decision.action.toLowerCase().includes('weapon'), `${profile}: no weapon should be claimed`);

  // DOM reflects the last frame.
  const status = page.locator('[data-testid="vision-status"]');
  assert.equal(await status.getAttribute('data-status'), 'ready');
  assert.equal(await status.getAttribute('data-model'), 'rtdetr-v2-r18vd-int8');
  assert.ok(Number(await status.getAttribute('data-latency')) > 0);
  assert.equal(
    await page.locator('[data-testid="vision-detection"]').count(),
    last.result.detections.length,
    `${profile}: every detection should be listed`,
  );
  assert.equal(
    await page.locator('[data-testid="vision-track"]').count(),
    last.result.tracks.length,
    `${profile}: every track should be listed`,
  );
  assert.equal(
    await page.locator('[data-testid="vision-change"]').count(),
    last.result.changes.length,
    `${profile}: every change should be listed`,
  );
  assert.equal(
    String(await page.locator('[data-testid="vision-action"]').textContent()),
    last.decision.action,
  );
  const domState = JSON.parse(String(await page.locator('[data-testid="vision-state-json"]').textContent()));
  assert.equal(domState.fields.length, last.after.fields.length);
  assert.ok(domState.unknowns.includes('weapons'));
  const domBefore = JSON.parse(String(await page.locator('[data-testid="vision-ocr-state-json"]').textContent()));
  assert.equal(domBefore.visionStatus, 'none');
  assert.ok(domBefore.fields.every((field) => field.source !== 'vision'));
  const domDecision = JSON.parse(String(await page.locator('[data-testid="vision-decision-json"]').textContent()));
  assert.deepEqual(domDecision.ruleIds, last.decision.ruleIds);
  assert.ok(Array.isArray(domDecision.lowConfidence));
  assert.equal(
    await page.locator('[data-testid="vision-unknown"]').count(),
    last.decision.unknowns.length,
    `${profile}: every unknown should be listed`,
  );

  // Responsive: the page should not scroll sideways on a 320px screen.
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  assert.ok(overflow <= 2, `${profile}: the page should fit the screen (overflow ${overflow}px)`);
  await shot(page, profile, 'fps');
  return {
    detections: detections0.length,
    enemyTrack: enemy0.trackId,
    playerTrack: player0.trackId,
    latencyMs: last.result.latencyMs,
    memoryMb: last.result.memoryMb,
    visionFields: visionFields.length,
    conflicts: (frames[0].after.conflicts || []).length,
    rules: last.decision.ruleIds,
  };
}

async function sceneScenario(page, profile) {
  const { frames } = await runFrames(page, ['scene-f1', 'scene-f2'], 0.35);
  assert.equal(frames.length, 2);
  assert.equal(frames[0].result.status, 'ready');
  assert.equal(frames[1].result.status, 'ready');
  assert.equal(frames[0].result.sceneChange, false);
  assert.equal(frames[1].result.sceneChange, true, `${profile}: the background change should be a scene change`);
  assert.ok(frames[1].result.frameDiff >= 0.22, `${profile}: the frame difference should reach the threshold`);
  assert.ok(
    frames[1].result.changes.some((change) => change.kind === 'environment-change'),
    `${profile}: the scene change should be a change event`,
  );
  assert.equal(
    await page.locator('[data-testid="vision-status"]').getAttribute('data-scene-change'),
    'true',
  );
  const domState = JSON.parse(String(await page.locator('[data-testid="vision-state-json"]').textContent()));
  assert.equal(domState.sceneChange, true);
  assert.ok(
    planText(frames[1].decision).toLowerCase().includes('scene'),
    `${profile}: the decision should react to the scene change`,
  );
  await shot(page, profile, 'scene-change');
  return { frameDiff: frames[1].result.frameDiff, rules: frames[1].decision.ruleIds };
}

async function lowConfidenceScenario(page, profile) {
  const first = await runFrames(page, ['lowconfidence-f1'], 0.35);
  assert.equal(first.frames[0].result.status, 'ready');
  const baselineRules = first.frames[0].decision.ruleIds;
  const baselineAction = first.frames[0].decision.action;
  const second = await rerun(page, 0.1);
  const frame = second.frames[0];
  assert.equal(frame.result.status, 'ready');
  const candidates = frame.result.detections.filter((det) => !isReliable(det));
  assert.ok(candidates.length > 0, `${profile}: the low threshold should keep low-confidence candidates`);
  assert.deepEqual(
    frame.decision.ruleIds,
    baselineRules,
    `${profile}: low-confidence detections should not add a decision rule`,
  );
  assert.equal(
    frame.decision.action,
    baselineAction,
    `${profile}: low-confidence detections should not change the action`,
  );
  assert.ok(
    frame.decision.unknowns.some((line) => line.includes('low-confidence detection')),
    `${profile}: the plan should say the low-confidence detections were candidates only`,
  );
  const domDecision = JSON.parse(String(await page.locator('[data-testid="vision-decision-json"]').textContent()));
  assert.equal(
    domDecision.lowConfidence.length,
    candidates.length,
    `${profile}: every low-confidence detection should be flagged`,
  );
  assert.equal(
    await page.locator('[data-testid="vision-detection"][data-reliable="false"]').count(),
    candidates.length,
  );
  await shot(page, profile, 'low-confidence');
  return {
    threshold: 0.1,
    candidates: candidates.length,
    classes: candidates.map((det) => `${det.cocoClass}:${Math.round(det.confidence * 100)}%`),
    rules: baselineRules,
  };
}

async function fallbackScenario(browser, profile, options) {
  const context = await browser.newContext(options);
  const notes = { networkConsoleErrors: 0 };
  const problems = [];
  try {
    await context.route('**/models/**', (route) => route.abort());
    await context.route('**/huggingface.co/**', (route) => route.abort());
    const page = await context.newPage();
    page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
    page.on('console', (message) => {
      if (message.type() !== 'error') return;
      const text = message.text();
      if (/favicon/i.test(text)) return;
      if (/Failed to load resource/i.test(text)) {
        notes.networkConsoleErrors += 1;
        return;
      }
      problems.push(`console: ${text.slice(0, 200)}`);
    });
    await page.goto(`${BASE_URL}/?vision=1`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForSelector('[data-testid="vision-lab"]', { timeout: 30000 });
    const { frames } = await runFrames(page, ['fps-f1'], 0.35);
    assert.equal(frames.length, 1);
    const frame = frames[0];
    assert.equal(frame.result.status, 'unavailable', `${profile}: the model should be honestly unavailable`);
    assert.ok(frame.result.error, `${profile}: the model error should be shown`);
    assert.equal(frame.result.detections.length, 0, `${profile}: no detection should be invented`);
    assert.equal(frame.result.tracks.length, 0);
    assert.equal(frame.after.visionStatus, 'unavailable');
    assert.ok(frame.after.unknowns.includes('vision-unavailable'));
    assert.ok(
      frame.after.fields.every((field) => field.source !== 'vision'),
      `${profile}: no vision field should be filled when the model did not run`,
    );
    assert.ok(frame.decision.action && !/undefined|null/i.test(frame.decision.action));
    assert.ok(frame.decision.ruleIds.every((id) => !id.startsWith('vision-')));
    assert.ok(
      frame.decision.unknowns.some((line) => line.includes('The vision model did not run')),
      `${profile}: the decision should state the model did not run`,
    );
    assert.equal(await page.locator('[data-testid="vision-status"]').getAttribute('data-status'), 'unavailable');
    assert.equal(await page.locator('[data-testid="vision-detection"]').count(), 0);
    assert.ok(
      (await page.locator('[data-testid="vision-error"]').count()) === 1,
      `${profile}: the error should be visible`,
    );
    await shot(page, profile, 'model-failure');
    return {
      error: String(frame.result.error).slice(0, 160),
      action: frame.decision.action,
      rules: frame.decision.ruleIds,
      fields: frame.after.fields.length,
      problems,
      networkConsoleErrors: notes.networkConsoleErrors,
    };
  } finally {
    await context.close().catch(() => undefined);
  }
}

async function main() {
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  const browser = await chromium.launch();
  const report = {
    startedAt: new Date().toISOString(),
    url: `${BASE_URL}/?vision=1`,
    groundTruthGeneratedAt: truth.generatedAt,
    profiles: {},
    failures: [],
    finishedAt: '',
  };
  let failed = false;
  try {
    for (const profile of PROFILES) {
      const entry = { name: profile.name, viewport: profile.options.viewport, scenarios: {} };
      report.profiles[profile.name] = entry;
      const context = await browser.newContext(profile.options);
      const problems = [];
      try {
        const page = await context.newPage();
        page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
        page.on('console', (message) => {
          if (message.type() !== 'error') return;
          const text = message.text();
          if (/favicon/i.test(text)) return;
          if (/Failed to load resource/i.test(text)) return;
          problems.push(`console: ${text.slice(0, 200)}`);
        });
        await page.goto(`${BASE_URL}/?vision=1`, { waitUntil: 'domcontentloaded', timeout: 60000 });
        await page.waitForSelector('[data-testid="vision-lab"]', { timeout: 30000 });
        const scenarios = [
          ['fps', () => fpsScenario(page, profile.name)],
          ['scene-change', () => sceneScenario(page, profile.name)],
          ['low-confidence', () => lowConfidenceScenario(page, profile.name)],
          ['model-failure', () => fallbackScenario(browser, profile.name, profile.options)],
        ];
        for (const [name, work] of scenarios) {
          log(`BEGIN ${profile.name} ${name}`);
          try {
            const result = await work();
            entry.scenarios[name] = { pass: true, ...result };
            log(`PASS ${profile.name} ${name} ${JSON.stringify(result).slice(0, 300)}`);
          } catch (error) {
            failed = true;
            const message = error instanceof Error ? error.message : String(error);
            entry.scenarios[name] = { pass: false, error: message };
            report.failures.push({ profile: profile.name, scenario: name, error: message });
            log(`FAIL ${profile.name} ${name}: ${message}`);
            await shot(page, profile.name, `${name}-failed`);
          }
        }
        entry.problems = problems;
        if (problems.filter((line) => line.startsWith('pageerror')).length > 0) {
          failed = true;
          report.failures.push({ profile: profile.name, scenario: 'pageerror', error: problems.join(' | ') });
        }
      } finally {
        await context.close().catch(() => undefined);
      }
    }
  } catch (error) {
    failed = true;
    report.failures.push({ profile: 'all', scenario: 'run', error: String(error && error.stack ? error.stack : error) });
    console.error('ACCEPTANCE ERROR', error);
  } finally {
    await Promise.race([
      browser.close().catch(() => undefined),
      new Promise((resolve) => setTimeout(resolve, 6000)),
    ]);
  }
  report.finishedAt = new Date().toISOString();
  report.pass =
    !failed &&
    PROFILES.every((profile) =>
      ['fps', 'scene-change', 'low-confidence', 'model-failure'].every(
        (name) => report.profiles[profile.name]?.scenarios?.[name]?.pass === true,
      ),
    );
  fs.writeFileSync(path.join(REPORT_DIR, 'acceptance-report.json'), JSON.stringify(report, null, 2));
  fs.writeFileSync(path.join(REPORT_DIR, 'acceptance-report.html'), html(report));
  log(`ACCEPTANCE ${report.pass ? 'PASS' : 'FAIL'} failures=${report.failures.length}`);
  process.exit(report.pass ? 0 : 1);
}

function html(report) {
  const rows = [];
  for (const profile of PROFILES) {
    const entry = report.profiles[profile.name] || { scenarios: {} };
    for (const name of ['fps', 'scene-change', 'low-confidence', 'model-failure']) {
      const scenario = entry.scenarios[name] || { pass: false, error: 'not run' };
      rows.push(
        `<tr><td>${profile.name}</td><td>${name}</td><td>${scenario.pass ? 'PASS' : 'FAIL'}</td><td><code>${String(scenario.error || JSON.stringify(scenario)).replace(/</g, '&lt;').slice(0, 500)}</code></td></tr>`,
      );
    }
  }
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>AIGAMERIA Visual Intelligence Acceptance</title>
<style>body{font-family:Arial,sans-serif;background:#050a12;color:#e2e8f0;margin:24px}table{border-collapse:collapse;width:100%;margin:16px 0}th,td{border:1px solid #1e293b;padding:6px 8px;text-align:left;font-size:12px}th{background:#0f172a}</style></head><body>
<h1>AIGAMERIA Visual Intelligence Acceptance</h1>
<p>Run at ${report.startedAt} — ${report.pass ? 'PASS' : 'FAIL'}. Real Chromium at desktop, tablet, Pixel 5, iPhone 15 Pro Max and iPhone SE (device emulation, not physical devices).</p>
<table><tr><th>Profile</th><th>Scenario</th><th>Result</th><th>Detail</th></tr>${rows.join('\n')}</table>
</body></html>`;
}

main().catch((error) => {
  console.error('ACCEPTANCE ERROR', error);
  process.exit(1);
});
