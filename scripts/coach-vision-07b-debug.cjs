// Mission 07B — slim diagnostics: run the ORIGINAL sports frames (and the new
// motion frames) through the built Vision Lab and print, per frame, the OCR
// lines, the mapped detections, the tracker changes and the tactical decision.
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('@playwright/test');

const BASE_URL = (process.env.COACH_URL || 'http://127.0.0.1:4173').replace(/\/+$/, '');
const ROOT = path.join(__dirname, '..');
const REPORT_ROOT = path.join(ROOT, 'vision-report');
const REPORT_DIR = path.join(REPORT_ROOT, '07b');

function norm(value) {
  return String(value || '').replace(/\s+/g, ' ').trim().toLowerCase();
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

async function main() {
  const truth = JSON.parse(fs.readFileSync(path.join(REPORT_ROOT, 'ground-truth.json'), 'utf8'));
  const motionTruth = JSON.parse(fs.readFileSync(path.join(REPORT_DIR, 'ground-truth-07b.json'), 'utf8'));
  const sportsFrames = truth.frames.filter((frame) => frame.genre === 'sports');
  const motionFrames = motionTruth.frames.map((frame) => ({ ...frame, file: `07b/${frame.file}` }));

  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    page.on('pageerror', (error) => console.log(`PAGEERROR ${error.message}`));
    page.on('console', (message) => {
      if (message.type() === 'error') console.log(`CONSOLE ${message.text().slice(0, 200)}`);
    });
    await page.goto(`${BASE_URL}/?vision=1`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForSelector('[data-testid="vision-lab"]', { timeout: 30000 });

    for (const [label, frames] of [
      ['sports', sportsFrames],
      ['sports-motion', motionFrames],
    ]) {
      const paths = frames.map((frame) => path.join(REPORT_ROOT, frame.file));
      const previous = String((await page.locator('[data-testid="vision-frames-json"]').textContent()) || '');
      await page.fill('[data-testid="vision-threshold"]', '0.35');
      await page.fill('[data-testid="vision-iou"]', '0.45');
      await page.fill('[data-testid="vision-reliable"]', '0.55');
      await page.fill('[data-testid="vision-confirm"]', '2');
      await page.selectOption('[data-testid="vision-profile"]', 'auto');
      await page.selectOption('[data-testid="vision-specialized"]', 'on');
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
      const appFrames = JSON.parse(String(json || '[]'));
      console.log(`=== ${label} (${appFrames.length} frames) ===`);
      for (let index = 0; index < appFrames.length; index += 1) {
        const app = appFrames[index];
        const gt = frames[index];
        const result = app.result || {};
        const decision = app.decision || {};
        console.log(
          `FRAME ${gt.id} status=${result.status} profile=${result.profile && result.profile.profile}${result.profile && result.profile.fallback ? '/fallback' : ''} secondary=${result.secondary && result.secondary.status} ocr=${JSON.stringify((app.ocrLines || []).map((line) => line.text))} fields=${JSON.stringify((app.after && app.after.fields ? app.after.fields : []).map((field) => `${field.key}=${field.value}`))} detections=${JSON.stringify((result.detections || []).map((det) => `${det.className}:${det.cocoClass}:${Math.round(det.confidence * 100)}:${det.verified ? 'v' : '-'}:${det.marker || ''}:${det.trackId || '-'}:${det.model}`))} changes=${JSON.stringify((result.changes || []).map((change) => `${change.kind}:${change.subject}`))} events=${JSON.stringify((result.events || []).map((event) => `${event.kind}:${event.status}:${event.subject}`))} rules=${JSON.stringify(decision.ruleIds || [])} action=${JSON.stringify(decision.action || '')} priorities=${JSON.stringify(decision.priorities || [])} risks=${JSON.stringify(decision.risks || [])} planHasGoal=${decision ? planText(decision).includes('goal 1 - 0') : false} sports=${JSON.stringify(result.sports && { ballVisible: result.sports.ballVisible, ballMoved: result.sports.ballMoved, players: result.sports.players, teammates: result.sports.teammates, opponents: result.sports.opponents, possession: result.sports.possession && `${result.sports.possession.team}:${result.sports.possession.confidence}`, scoringCandidate: result.sports.scoringCandidate })}`,
        );
      }
    }
  } finally {
    await Promise.race([
      browser.close().catch(() => undefined),
      new Promise((resolve) => setTimeout(resolve, 6000)),
    ]);
  }
}

main().catch((error) => {
  console.error('DEBUG 07B ERROR', error);
  process.exit(1);
});
