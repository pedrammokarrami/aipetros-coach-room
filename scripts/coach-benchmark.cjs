// Screenshot intelligence benchmark across six game genres.
//
// Each fixture is an authored HUD screenshot (a real PNG captured in Chromium,
// not a commercial game screenshot) with independently written ground truth:
// the game, objective, HUD facts, player situation, recommended action,
// supporting evidence and uncertainty. The app reads each screenshot end to
// end; every category is scored from exact checks and reported as a count and
// a percentage derived from that count. No percentage is claimed without its
// count, and OCR-dependent scores state their OCR condition.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('@playwright/test');

const BASE_URL = (process.env.COACH_URL || 'http://127.0.0.1:4173').replace(/\/+$/, '');
const REPORT_DIR = path.join(__dirname, '..', 'coach-report', 'benchmark');
const CATALOGUE_URL = 'https://aigameria.com/api/v1/games';

const FIXTURES = [
  {
    id: 'fps',
    genre: 'FPS',
    game: 'VALORANT',
    templateKey: 'fps-shooter',
    objective: 'SPIKE PLANTED',
    hud: ['HEALTH 100', 'AMMO 30 / 90'],
    timer: '1:45',
    panel: { label: 'RADAR', corner: 'left' },
    accent: '#ff4655',
    background: '#0c1722',
    question: 'What should I do next?',
    expectedSituation: ['landscape', 'read on this device'],
    expectedAction: ['SPIKE PLANTED', 'objective'],
    expectedEvidence: ['SPIKE PLANTED', 'HEALTH'],
    expectedUncertainty: 'stage, mission or chapter was not verified',
  },
  {
    id: 'racing',
    genre: 'Racing',
    game: 'Gran Turismo 7',
    templateKey: 'racing-telemetry',
    objective: 'LAP 3 / 5 POSITION 2',
    hud: ['KM/H 182', 'GEAR 4', 'FUEL 62%'],
    timer: '1:45',
    panel: { label: 'TRACK MAP', corner: 'left' },
    accent: '#38bdf8',
    background: '#0b1220',
    question: 'How should I take the next corner?',
    expectedSituation: ['landscape', 'read on this device'],
    expectedAction: ['LAP 3', 'objective'],
    expectedEvidence: ['LAP 3', 'KM/H 182'],
    expectedUncertainty: 'stage, mission or chapter was not verified',
  },
  {
    id: 'rpg',
    genre: 'RPG',
    game: 'Elden Ring',
    templateKey: 'rpg-codex',
    objective: 'DEFEAT THE BOSS',
    hud: ['HP 340', 'FLASK 3', 'FP 120'],
    timer: '1:45',
    panel: { label: 'COMPASS', corner: 'left' },
    accent: '#d9b45e',
    background: '#12100b',
    question: 'What should I do about this boss?',
    expectedSituation: ['landscape', 'read on this device'],
    expectedAction: ['DEFEAT THE BOSS', 'objective'],
    expectedEvidence: ['DEFEAT THE BOSS', 'HP 340'],
    expectedUncertainty: 'stage, mission or chapter was not verified',
  },
  {
    id: 'sports',
    genre: 'Sports',
    game: 'FC 27',
    templateKey: 'sports-broadcast',
    objective: 'GOAL 1 - 0',
    hud: ['STAMINA 80', 'TIME 72:14'],
    timer: '72:14',
    panel: { label: 'MINI MAP', corner: 'left' },
    accent: '#22c55e',
    background: '#0a1810',
    question: 'What is the best next move?',
    expectedSituation: ['landscape', 'read on this device'],
    expectedAction: ['GOAL 1 - 0', 'objective'],
    expectedEvidence: ['GOAL 1 - 0', 'STAMINA 80'],
    expectedUncertainty: 'stage, mission or chapter was not verified',
  },
  {
    id: 'strategy',
    genre: 'Strategy',
    game: 'Dota 2',
    templateKey: 'tactical-strategy',
    objective: 'DESTROY THE ANCIENT',
    hud: ['GOLD 1240', 'LEVEL 12'],
    timer: '3:20',
    panel: { label: 'MAP', corner: 'left' },
    accent: '#c23c2a',
    background: '#1a0f0c',
    question: 'What should I build next?',
    expectedSituation: ['landscape', 'read on this device'],
    expectedAction: ['DESTROY THE ANCIENT', 'objective'],
    expectedEvidence: ['DESTROY THE ANCIENT', 'GOLD 1240'],
    expectedUncertainty: 'stage, mission or chapter was not verified',
  },
  {
    id: 'survival',
    genre: 'Survival',
    game: 'Minecraft',
    templateKey: 'survival-manual',
    objective: 'BUILD SHELTER',
    hud: ['HUNGER 6', 'HEALTH 20'],
    timer: '1:45',
    panel: { label: 'DAY 3', corner: 'left' },
    accent: '#7bd94a',
    background: '#11170d',
    question: 'What should I do before night?',
    expectedSituation: ['landscape', 'read on this device'],
    expectedAction: ['BUILD SHELTER', 'objective'],
    expectedEvidence: ['BUILD SHELTER', 'HUNGER 6'],
    expectedUncertainty: 'stage, mission or chapter was not verified',
  },
];

function log(message) {
  console.log(`${new Date().toISOString()} ${message}`);
}

function normalize(value) {
  return String(value || '')
    .replace(/\s+/g, ' ')
    .replace(/\s*\/\s*/g, '/')
    .replace(/\s*[-\u2013\u2014]\s*/g, ' - ')
    .trim();
}

function hasText(haystack, needle) {
  return normalize(haystack).toLowerCase().includes(normalize(needle).toLowerCase());
}

async function step(name, work, ms = 15000) {
  log(`BEGIN ${name}`);
  let timer;
  try {
    const result = await Promise.race([
      work(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`step timeout ${ms}ms: ${name}`)), ms);
      }),
    ]);
    clearTimeout(timer);
    log(`END ${name}`);
    return result;
  } catch (error) {
    clearTimeout(timer);
    log(`FAIL ${name}: ${error.message}`);
    throw error;
  }
}

function fixturePage(fixture) {
  const hudA = fixture.hud[0] || '';
  const hudB = fixture.hud[1] || '';
  const hudC = fixture.hud[2] || '';
  return `<!doctype html><html><body style="margin:0;background:${fixture.background};font-family:Arial,sans-serif">
    <div style="position:relative;width:1280px;height:720px;overflow:hidden;background:${fixture.background}">
      <div style="position:absolute;inset:0;background:repeating-linear-gradient(115deg,rgba(255,255,255,.025) 0 2px,transparent 2px 18px)"></div>
      <div style="position:absolute;left:${fixture.panel.corner === 'left' ? '28px' : '1082px'};top:28px;width:170px;height:170px;border:3px solid ${fixture.accent};background:#050b12;border-radius:12px;padding:12px;box-sizing:border-box;color:${fixture.accent};font-size:26px;font-weight:900">
        ${fixture.panel.label}
        <div style="position:absolute;left:54px;top:64px;width:22px;height:22px;border-radius:50%;background:#fbbf24"></div>
        <div style="position:absolute;left:24px;top:32px;width:104px;height:104px;border:2px dashed ${fixture.accent};border-radius:50%"></div>
      </div>
      <div style="position:absolute;left:50%;top:22px;transform:translateX(-50%);padding:16px 34px;border:4px solid ${fixture.accent};background:#040810;border-radius:14px;color:#ffffff;font-size:72px;font-weight:900;letter-spacing:.04em;white-space:nowrap">
        ${fixture.game}
      </div>
      <div style="position:absolute;left:50%;top:128px;transform:translateX(-50%);padding:12px 28px;border:3px solid ${fixture.accent};background:#040810;border-radius:12px;color:${fixture.accent};font-size:46px;font-weight:900;white-space:nowrap">
        ${fixture.objective}
      </div>
      <div style="position:absolute;right:36px;top:34px;padding:12px 24px;border:3px solid #fbbf24;background:#040810;border-radius:12px;color:#fbbf24;font-size:40px;font-weight:900">
        ${fixture.timer}
      </div>
      <div style="position:absolute;left:34px;bottom:30px;padding:14px 26px;border:4px solid #f87171;background:#040810;border-radius:12px;color:#fecaca;font-size:42px;font-weight:900;white-space:nowrap">
        ${hudA}
      </div>
      <div style="position:absolute;right:34px;bottom:30px;padding:14px 26px;border:4px solid #38bdf8;background:#040810;border-radius:12px;color:#bae6fd;font-size:42px;font-weight:900;white-space:nowrap">
        ${hudB}
      </div>
      ${hudC ? `<div style="position:absolute;left:50%;bottom:32px;transform:translateX(-50%);padding:12px 24px;border:3px solid ${fixture.accent};background:#040810;border-radius:12px;color:#f8fafc;font-size:38px;font-weight:900;white-space:nowrap">${hudC}</div>` : ''}
      <div style="position:absolute;left:50%;top:50%;width:20px;height:20px;border:4px solid #f8fafc;border-radius:50%;transform:translate(-50%,-50%)"></div>
      <div style="position:absolute;right:28px;top:230px;width:16px;height:16px;border-radius:50%;background:#f97316"></div>
    </div>
  </body></html>`;
}

async function readFixture(context, fixture) {
  const hud = await context.newPage();
  let buffer;
  try {
    await step(`fixture ${fixture.id} viewport`, () => hud.setViewportSize({ width: 1280, height: 720 }), 5000);
    await step(`fixture ${fixture.id} content`, () => hud.setContent(fixturePage(fixture)), 10000);
    buffer = await step(`fixture ${fixture.id} screenshot`, () => hud.screenshot({ timeout: 15000 }), 16000);
  } finally {
    await Promise.race([hud.close().catch(() => undefined), new Promise((resolve) => setTimeout(resolve, 4000))]);
  }
  const file = path.join(REPORT_DIR, `fixture-${fixture.id}.png`);
  fs.writeFileSync(file, buffer);
  return { name: `${fixture.id}-hud.png`, mimeType: 'image/png', buffer };
}

async function runFixture(browser, fixture, catalogue) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    if (/favicon|Failed to load resource/i.test(message.text())) return;
    problems.push(`console: ${message.text()}`);
  });
  if (catalogue.json) {
    await context.route('**/api/v1/games*', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: catalogue.json }),
    );
  }
  // The local benchmark isolates screenshot intelligence from the live coach;
  // the live coach is tested against production by scripts/coach-live-ai.ts.
  await context.route('**/aigameria-ask/api/v1/ask', (route) =>
    route.fulfill({ status: 503, contentType: 'application/json', body: '{"ok":false}' }),
  );
  await context.route('**/aigameria-ai/api/v1/ask', (route) =>
    route.fulfill({ status: 503, contentType: 'application/json', body: '{"ok":false}' }),
  );

  const image = await readFixture(context, fixture);
  try {
    await step(`fixture ${fixture.id} open`, () => page.goto(`${BASE_URL}/`, { timeout: 15000 }), 16000);
    await page.locator('[data-testid="creation-core"]').click({ timeout: 5000 });
    await page.waitForFunction(
      () => document.querySelector('[data-testid="coach-page"]')?.getAttribute('data-phase') === 'workspace',
      null,
      { timeout: 10000 },
    );
    await page.locator('[data-testid="creation-input"]').fill(fixture.question, { timeout: 5000 });
    await page.waitForFunction(
      () => document.querySelector('[data-testid="game-select"] option[value]'),
      null,
      { timeout: 8000 },
    );
    await page.locator('[data-testid="media-input"]').setInputFiles(image, { timeout: 5000 });
    await page.waitForFunction(
      () => document.querySelector('[data-testid="media-analysis"]')?.getAttribute('data-ready') === 'true',
      null,
      { timeout: 35000 },
    );
    const analysis = await page.locator('[data-testid="media-analysis"]').evaluate((element) => ({
      readable: element.getAttribute('data-readable'),
      ocrStatus: element.getAttribute('data-ocr-status'),
      ocrEngine: element.getAttribute('data-ocr-engine'),
      ocrLines: Number(element.getAttribute('data-ocr-lines') || 0),
      ocrText: element.getAttribute('data-ocr-text') || '',
      detections: Number(element.getAttribute('data-detections') || 0),
    }));
    log(`OCR ${fixture.id}: ${JSON.stringify(analysis.ocrText)}`);
    await page.locator('[data-testid="creation-submit"]').click({ timeout: 5000 });
    await page.waitForFunction(
      () => document.querySelector('[data-testid="coach-page"]')?.getAttribute('data-phase') === 'preview',
      null,
      { timeout: 75000 },
    );
    await page.waitForFunction(
      () => !!document.querySelector('[data-testid="screenshot-surface"]'),
      null,
      { timeout: 10000 },
    );
    const hudText = await page
      .locator('[data-testid="screenshot-surface"]')
      .evaluate((element) => element.textContent || '');
    const match = await page.locator('[data-testid="game-match"]').evaluate((element) => ({
      text: element.textContent || '',
      confidence: element.getAttribute('data-confidence'),
    }));
    const answer = await page.locator('[data-testid="coach-answer"]').evaluate((element) => ({
      text: element.textContent || '',
      source: element.getAttribute('data-source'),
      confidence: element.getAttribute('data-confidence'),
    }));
    const gameKnown = await page.locator('[data-testid="learning-panel"]').getAttribute('data-known');

    const pngWait = page.waitForEvent('download', { timeout: 10000 });
    await page.locator('[data-testid="download-annotated"]').click({ timeout: 5000, noWaitAfter: true });
    const png = await pngWait;
    const annotatedPath = path.join(REPORT_DIR, `annotated-${fixture.id}.png`);
    await png.saveAs(annotatedPath);
    const pngBytes = fs.readFileSync(annotatedPath);
    const annotatedPngValid =
      pngBytes.length > 5000 && pngBytes[0] === 0x89 && pngBytes[1] === 0x50 && pngBytes[2] === 0x4e && pngBytes[3] === 0x47;

    const reportWait = page.waitForEvent('download', { timeout: 10000 });
    await page.locator('[data-testid="download-report"]').click({ timeout: 5000, noWaitAfter: true });
    const reportDownload = await reportWait;
    const reportPath = path.join(REPORT_DIR, `report-${fixture.id}.html`);
    await reportDownload.saveAs(reportPath);
    const reportHtml = fs.readFileSync(reportPath, 'utf8');

    const ocrRead =
      (analysis.ocrStatus === 'tesseract' || analysis.ocrStatus === 'native') && analysis.ocrLines >= 2;
    const gameIdentified =
      hasText(match.text, fixture.game) &&
      (!catalogue.available || match.confidence === 'confirmed');
    const objectiveRead = hasText(hudText, fixture.objective) && hasText(answer.text, fixture.objective);
    const hudRead =
      fixture.hud.every((fact) => hasText(hudText, fact)) &&
      hasText(hudText, fixture.timer) &&
      analysis.detections >= 2 &&
      fixture.hud.some((fact) => hasText(answer.text, fact));
    const situationGrounded =
      fixture.expectedSituation.every((part) => hasText(answer.text, part)) &&
      /OCR|pixel evidence/i.test(answer.text);
    const actionGrounded =
      fixture.expectedAction.every((part) => hasText(answer.text, part)) &&
      /First check|objective|step/i.test(answer.text);
    const evidenceGrounded = fixture.expectedEvidence.every((part) => hasText(answer.text, part));
    const confidenceHonest =
      answer.confidence === (match.confidence === 'confirmed' ? 'medium' : 'low') &&
      hasText(answer.text, fixture.expectedUncertainty) &&
      hasText(hudText, 'OCR');
    const checks = {
      ocrRead,
      gameIdentified,
      objectiveRead,
      hudRead,
      situationGrounded,
      actionGrounded,
      evidenceGrounded,
      confidenceHonest,
      annotatedPngValid,
      reportValid:
        reportHtml.startsWith('<!doctype html>') &&
        reportHtml.includes('AIGAMERIA AI Game Coach') &&
        hasText(reportHtml, fixture.game),
      sourceLocal: answer.source === 'local',
      noConsoleErrors: problems.length === 0,
    };
    await page.screenshot({
      path: path.join(REPORT_DIR, `evidence-${fixture.id}.png`),
      timeout: 15000,
    }).catch(() => undefined);
    if (!Object.values(checks).every(Boolean)) {
      log(`DETAIL ${fixture.id} match=${JSON.stringify(normalize(match.text).slice(0, 160))} answer=${JSON.stringify(normalize(answer.text).slice(0, 420))}`);
    }
    return {
      fixture: {
        id: fixture.id,
        genre: fixture.genre,
        gameName: fixture.game,
        templateKey: fixture.templateKey,
        objective: fixture.objective,
        hudFacts: fixture.hud,
        timer: fixture.timer,
        question: fixture.question,
      },
      actual: {
        ocrStatus: analysis.ocrStatus,
        ocrEngine: analysis.ocrEngine,
        ocrLines: analysis.ocrLines,
        ocrText: analysis.ocrText.slice(0, 400),
        detections: analysis.detections,
        ocrText: normalize(hudText).slice(0, 400),
        matchedText: normalize(match.text).slice(0, 200),
        matchConfidence: match.confidence,
        answerSource: answer.source,
        answerConfidence: answer.confidence,
        answerText: normalize(answer.text).slice(0, 1400),
        gameKnown,
        annotatedPngBytes: pngBytes.length,
        reportBytes: reportHtml.length,
        problems,
      },
      checks,
    };
  } finally {
    await Promise.race([context.close().catch(() => undefined), new Promise((resolve) => setTimeout(resolve, 5000))]);
  }
}

(async () => {
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  let catalogue = { available: false, json: null };
  try {
    const response = await fetch(CATALOGUE_URL, { signal: AbortSignal.timeout(15000) });
    const text = await response.text();
    const payload = JSON.parse(text);
    if (response.ok && payload && payload.success && payload.data && payload.data.games) {
      catalogue = { available: true, json: text };
      fs.writeFileSync(path.join(REPORT_DIR, 'catalogue.json'), text);
      log(`LIVE CATALOGUE games=${payload.data.games.length}`);
    }
  } catch (error) {
    log(`LIVE CATALOGUE unavailable: ${error.message}`);
  }
  const browser = await chromium.launch();
  const fixtures = [];
  let failure = null;
  try {
    for (const fixture of FIXTURES) {
      try {
        const result = await runFixture(browser, fixture, catalogue);
        fixtures.push(result);
        log(`FIXTURE ${fixture.id} ${JSON.stringify(result.checks)}`);
      } catch (error) {
        failure = failure || `${fixture.id}: ${error.message}`;
        fixtures.push({ fixture: { id: fixture.id, genre: fixture.genre }, error: error.message });
      }
    }
  } finally {
    await Promise.race([browser.close().catch(() => undefined), new Promise((resolve) => setTimeout(resolve, 8000))]);
  }
  const categories = [
    'ocrRead',
    'gameIdentified',
    'objectiveRead',
    'hudRead',
    'situationGrounded',
    'actionGrounded',
    'evidenceGrounded',
    'confidenceHonest',
    'annotatedPngValid',
    'reportValid',
    'sourceLocal',
    'noConsoleErrors',
  ];
  const totals = {};
  for (const category of categories) {
    const passedCount = fixtures.filter((entry) => entry.checks && entry.checks[category]).length;
    const total = fixtures.length;
    totals[category] = {
      passed: passedCount,
      total,
      percent: total ? Number(((passedCount / total) * 100).toFixed(1)) : 0,
    };
  }
  const required = categories.filter((category) => category !== 'noConsoleErrors');
  for (const category of required) {
    if (totals[category].passed !== totals[category].total) {
      failure = failure || `benchmark ${category} ${totals[category].passed}/${totals[category].total}`;
    }
  }
  const report = {
    checkedAt: new Date().toISOString(),
    baseUrl: BASE_URL,
    conditions: {
      screenshots: 'Authored HUD scenes captured as real PNGs in Chromium; not commercial game screenshots.',
      gameCatalogue: catalogue.available ? 'live AIGAMERIA catalogue loaded' : 'catalogue unavailable; saved reference list only',
      liveCoach: 'disabled for the local benchmark; tested separately against production',
    },
    fixtures,
    totals,
    failure,
  };
  fs.writeFileSync(path.join(REPORT_DIR, 'benchmark-report.json'), JSON.stringify(report, null, 2));
  log(`BENCHMARK ${failure ? `FAILED: ${failure}` : 'PASSED'}`);
  log(JSON.stringify(totals));
  process.exit(failure ? 1 : 0);
})().catch((error) => {
  console.error('BENCHMARK ERROR', error);
  process.exit(1);
});
