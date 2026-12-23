// The Game Coach acceptance journey in real Chromium, at desktop, tablet,
// Android (Pixel 5), iPhone 15 Pro Max and 320px iPhone SE sizes. It uploads a real screenshot
// of a mock game HUD, checks the reading, annotated image, grounded answer,
// follow-up context, second screenshot, honest unknown-game answer, downloads
// both evidence files, and writes the report JSON.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, devices } = require('@playwright/test');

const BASE_URL = (process.env.COACH_URL || 'http://127.0.0.1:4173').replace(/\/+$/, '');
const REPORT_DIR = path.join(__dirname, '..', 'coach-report');

function log(message) {
  console.log(`${new Date().toISOString()} ${message}`);
}

async function step(name, work, ms = 15000) {
  log(`BEGIN ${name}`);
  let timer;
  try {
    const result = await Promise.race([
      work(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`step timed out after ${ms}ms: ${name}`)), ms);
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

async function waitFor(page, fn, arg, timeout, label) {
  try {
    await page.waitForFunction(fn, arg, { timeout });
  } catch (error) {
    throw new Error(`${label} (${error.message})`);
  }
}

async function waitVisible(page, testId, timeout = 6000) {
  const locator = page.locator(`[data-testid="${testId}"]`);
  await waitFor(
    page,
    (id) => {
      const element = document.querySelector(`[data-testid="${id}"]`);
      if (!element) return false;
      const rect = element.getBoundingClientRect();
      const style = window.getComputedStyle(element);
      return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
    },
    testId,
    timeout,
    `the ${testId} should be visible`,
  );
  return locator;
}

function watchProblems(page, notes) {
  const problems = [];
  page.on('pageerror', (error) => {
    problems.push(`pageerror: ${error.message}`);
  });
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    const text = message.text();
    if (/favicon/i.test(text)) return;
    if (/Failed to load resource/i.test(text)) {
      notes.networkConsoleErrors += 1;
      return;
    }
    problems.push(`console: ${text}`);
  });
  return problems;
}

async function hudScreenshot(context, title, objective, name = 'hud.png', hudValues = { health: 'HEALTH 100', ammo: 'AMMO 30 / 90' }) {
  const hud = await context.newPage();
  try {
    await step('hud viewport', () => hud.setViewportSize({ width: 1280, height: 720 }), 5000);
    await step(
      'hud content',
      () =>
        hud.setContent(`<!doctype html><html><body style="margin:0;background:#07111c;font-family:Arial,sans-serif;color:#e8f1ff">
    <div style="position:relative;width:1280px;height:720px;overflow:hidden;background:radial-gradient(circle at 50% 55%,#173a4a 0%,#081018 68%)">
      <div style="position:absolute;left:24px;top:20px;width:170px;height:170px;border:3px solid #7dd3fc;background:rgba(8,22,38,.86);border-radius:12px;padding:12px;box-sizing:border-box">
        <div style="font-size:16px;font-weight:700;color:#7dd3fc">RADAR</div>
        <div style="position:absolute;left:66px;top:74px;width:16px;height:16px;background:#fbbf24;border-radius:50%"></div>
        <div style="position:absolute;left:30px;top:40px;width:96px;height:96px;border:2px dashed #38bdf8;border-radius:50%"></div>
      </div>
      <div style="position:absolute;left:50%;top:26px;transform:translateX(-50%);padding:10px 22px;border:2px solid #38bdf8;background:rgba(4,12,22,.9);border-radius:10px;font-size:26px;font-weight:800;letter-spacing:.08em">${title}</div>
      <div style="position:absolute;left:50%;top:98px;transform:translateX(-50%);font-size:34px;font-weight:900;color:#fbbf24">${objective}</div>
      <div style="position:absolute;left:45px;bottom:34px;padding:12px 22px;border:3px solid #f87171;background:rgba(4,12,22,.9);border-radius:10px;font-size:32px;font-weight:900;color:#fca5a5">${hudValues.health}</div>
      <div style="position:absolute;right:45px;bottom:34px;padding:12px 22px;border:3px solid #38bdf8;background:rgba(4,12,22,.9);border-radius:10px;font-size:32px;font-weight:900;color:#7dd3fc">${hudValues.ammo}</div>
      <div style="position:absolute;left:50%;top:50%;width:14px;height:14px;border:3px solid #e2e8f0;border-radius:50%;transform:translate(-50%,-50%)"></div>
      <div style="position:absolute;left:0;top:0;right:0;bottom:0;background:linear-gradient(180deg,rgba(7,17,28,.06),rgba(2,6,12,.32))"></div>
    </div>
  </body></html>`),
      10000,
    );
    const buffer = await step('hud screenshot', () => hud.screenshot({ timeout: 15000 }), 16000);
    assert.ok(buffer.length > 10000, 'the HUD screenshot should be a real image');
    return { name, mimeType: 'image/png', buffer };
  } finally {
    await Promise.race([hud.close().catch(() => undefined), new Promise((resolve) => setTimeout(resolve, 4000))]);
  }
}

const PROFILES = [
  { name: 'desktop', options: { viewport: { width: 1440, height: 900 } } },
  { name: 'tablet', options: { viewport: { width: 1024, height: 768 }, hasTouch: true } },
  {
    name: 'android',
    options: (({ defaultBrowserType, ...rest }) => rest)(devices['Pixel 5']),
  },
  {
    name: 'iphone-15-pro-max',
    options: (({ defaultBrowserType, ...rest }) => rest)(devices['iPhone 15 Pro Max']),
  },
  {
    name: 'iphone-se',
    options: {
      ...(({ defaultBrowserType, ...rest }) => rest)(devices['iPhone 15 Pro Max']),
      viewport: { width: 320, height: 568 },
    },
  },
];

async function openWorkspace(page) {
  await step('open the coach page', () => page.goto(`${BASE_URL}/`, { timeout: 15000 }), 16000);
  const title = await page.title();
  assert.ok(/Petros/.test(title), `the title should name Petros, got "${title}"`);
  await waitVisible(page, 'creation-core', 6000);
  await step('click the core', () => page.locator('[data-testid="creation-core"]').click({ timeout: 5000 }), 6000);
  await waitFor(
    page,
    () => document.querySelector('[data-testid="coach-page"]')?.getAttribute('data-phase') === 'workspace',
    null,
    10000,
    'the workspace should open',
  );
}

async function runProfile(browser, profile, notes) {
  log(`PROFILE ${profile.name}`);
  const context = await browser.newContext(profile.options);
  const page = await context.newPage();
  const problems = watchProblems(page, notes);
  const checks = {};
  const image = await hudScreenshot(context, 'VALORANT', 'SPIKE PLANTED', 'hud.png');
  await openWorkspace(page);

  const gameSelect = page.locator('[data-testid="game-select"]');
  await step(
    'the catalogue offers VALORANT',
    async () => {
      await page.waitForFunction(
        () => !!document.querySelector('[data-testid="game-select"] option[value="valorant"]'),
        null,
        { timeout: 8000 },
      );
    },
    9000,
  );
  await step('select VALORANT', () => gameSelect.selectOption('valorant', { timeout: 5000 }), 6000);
  await step('write the question', () => page.locator('[data-testid="creation-input"]').fill('What should I do next?', { timeout: 5000 }), 6000);
  await step('attach the HUD screenshot', () => page.locator('[data-testid="media-input"]').setInputFiles(image, { timeout: 5000 }), 6000);
  await waitFor(
    page,
    () => document.querySelector('[data-testid="media-analysis"]')?.getAttribute('data-ready') === 'true',
    null,
    35000,
    'the screenshot should finish being read on the device',
  );
  checks.screenshotReadable = await page
    .locator('[data-testid="media-analysis"]')
    .getAttribute('data-readable');
  assert.equal(checks.screenshotReadable, 'true', 'the HUD screenshot should be readable');
  checks.ocrStatus = await page
    .locator('[data-testid="media-analysis"]')
    .getAttribute('data-ocr-status');
  checks.ocrEngine = await page
    .locator('[data-testid="media-analysis"]')
    .getAttribute('data-ocr-engine');
  checks.ocrLines = Number(
    (await page.locator('[data-testid="media-analysis"]').getAttribute('data-ocr-lines')) || '0',
  );
  checks.detections = Number(
    (await page.locator('[data-testid="media-analysis"]').getAttribute('data-detections')) || '0',
  );
  assert.ok(
    checks.ocrStatus === 'tesseract' || checks.ocrStatus === 'native',
    `OCR should read the HUD (status ${checks.ocrStatus})`,
  );
  assert.ok(checks.ocrLines >= 2, `OCR should read the HUD lines (read ${checks.ocrLines})`);
  assert.ok(checks.detections >= 2, `HUD interpretation should tie detections (${checks.detections})`);
  await step('submit the question', () => page.locator('[data-testid="creation-submit"]').click({ timeout: 5000 }), 6000);
  await waitFor(
    page,
    () => document.querySelector('[data-testid="coach-page"]')?.getAttribute('data-phase') === 'preview',
    null,
    45000,
    'the coach workspace should open after the reading',
  );
  const workspace = await waitVisible(page, 'coach-workspace', 6000);
  await waitVisible(page, 'game-match', 6000);
  const matchText = await page.locator('[data-testid="game-match"]').innerText({ timeout: 5000 });
  assert.ok(/VALORANT/i.test(matchText), `the game match should name VALORANT, got "${matchText}"`);
  checks.gameMatched = 'VALORANT';

  const answer = await waitVisible(page, 'coach-answer', 6000);
  const source = await answer.getAttribute('data-source');
  assert.ok(
    source === 'multimodal' || source === 'live' || source === 'local',
    'the answer should name its source',
  );
  checks.answerSource = source;
  const answerText = await answer.innerText({ timeout: 5000 });
  // The section headings are styled in uppercase; innerText carries that case.
  const upperAnswer = answerText.toUpperCase();
  for (const heading of [
    'What I See',
    'Current Situation',
    'Your Objective',
    'Problem',
    'Recommended Action',
    'Step-by-Step Guide',
    'Important Warnings',
    'Alternative Strategy',
    'Evidence',
  ]) {
    assert.ok(
      upperAnswer.includes(heading.toUpperCase()),
      `the answer should include "${heading}"`,
    );
  }
  assert.ok(/OCR/.test(answerText), 'the answer should say what OCR could or could not read');
  assert.ok(
    upperAnswer.includes('SPIKE PLANTED') || upperAnswer.includes('HEALTH') || upperAnswer.includes('AMMO'),
    'the answer should cite the visible HUD evidence',
  );
  checks.answerCitesEvidence = true;
  checks.answerConfidence = await answer.getAttribute('data-confidence');
  assert.ok(
    !checks.answerConfidence || checks.answerConfidence !== 'high',
    'without a verified stage the confidence is not high',
  );
  assert.ok(
    /stage, mission or chapter was not verified/i.test(answerText),
    'the answer should say the stage was not verified',
  );
  checks.uncertaintyStated = true;

  // The measured HUD reaches the answer: the state fields and the decision.
  const stateFields = (await answer.getAttribute('data-state-fields')) || '';
  const decisionRules = (await answer.getAttribute('data-decision')) || '';
  const actionText = await page.locator('[data-testid="answer-action"]').innerText({ timeout: 5000 });
  assert.ok(/objective=[^;]*SPIKE PLANTED/i.test(stateFields), `the state carries the objective, got "${stateFields}"`);
  assert.ok(/health=HEALTH 100/i.test(stateFields), 'the state carries health 100');
  assert.ok(/resources=AMMO 30\s*\/\s*90/i.test(stateFields), 'the state carries the ammo value');
  assert.ok(/game=VALORANT/i.test(stateFields), 'the state carries the game identity');
  assert.ok(stateFields.split('; ').some((part) => /%/.test(part)), 'every field left for the decision keeps its confidence');
  assert.ok(decisionRules !== '' && decisionRules !== 'none', 'a tactical rule decided the answer');
  assert.ok(/SPIKE PLANTED/i.test(actionText), `the decision cites the objective, got "${actionText}"`);
  assert.ok(/HEALTH 100/i.test(actionText), 'the decision cites the health value');
  assert.ok(/AMMO 30\s*\/\s*90/i.test(actionText), 'the decision cites the ammo value');
  checks.stateFields = true;
  checks.decisionGrounded = true;

  await waitVisible(page, 'screenshot-surface', 6000);
  const hudReading = await page
    .locator('[data-testid="screenshot-surface"]')
    .evaluate((element) => element.textContent || '');
  assert.ok(/SPIKE PLANTED/.test(hudReading), 'OCR should read the objective text');
  assert.ok(/HEALTH 100/.test(hudReading), 'OCR should read health');
  assert.ok(/AMMO 30\s*\/\s*90/.test(hudReading), 'OCR should read ammunition');
  const imageInfo = await page.locator('[data-testid="screenshot-image"]').evaluate((element) => ({
    alt: element.getAttribute('alt'),
    width: element.naturalWidth,
    height: element.naturalHeight,
    complete: element.complete,
  }));
  // High-DPR devices capture the same 1280×720 HUD at their own pixel scale
  // (3840×2160 at 3×); the original image is never downscaled.
  assert.ok(imageInfo.width >= 1280, 'the original screenshot keeps at least its CSS width');
  assert.ok(imageInfo.height >= 720, 'the original screenshot keeps at least its CSS height');
  assert.ok(
    Math.abs(imageInfo.width / imageInfo.height - 16 / 9) < 0.02,
    'the original screenshot keeps its 16:9 frame',
  );
  assert.equal(imageInfo.complete, true, 'the original screenshot should be drawn');
  checks.screenshotSize = `${imageInfo.width}×${imageInfo.height}`;

  await step('view the original', () => page.locator('[data-testid="view-original"]').click({ timeout: 5000 }), 6000);
  assert.equal(
    await page.locator('[data-testid="screenshot-surface"]').getAttribute('data-view', { timeout: 5000 }),
    'original',
  );
  assert.equal(await page.locator('[data-testid="screenshot-overlay"]').count(), 0, 'the original has no markers');
  await step('view the analyzed image', () => page.locator('[data-testid="view-annotated"]').click({ timeout: 5000 }), 6000);
  assert.equal(
    await page.locator('[data-testid="screenshot-surface"]').getAttribute('data-view', { timeout: 5000 }),
    'analyzed',
  );
  checks.annotationMarkers = await page.locator('[data-testid="annotation-marker"]').count();
  if (checks.annotationMarkers === 0) {
    assert.ok(
      (await page.locator('[data-testid="screenshot-surface"]').innerText({ timeout: 5000 })).includes(
        'No reliable element was detected',
      ),
      'without a reliable detection the image says no marker is drawn',
    );
  }

  const learning = await waitVisible(page, 'learning-panel', 6000);
  const learningText = await learning.innerText({ timeout: 5000 });
  assert.ok(/VALORANT/i.test(learningText), 'the learning panel should name the matched game');
  assert.ok(/WASD/.test(learningText), 'the learning panel should show the controls');
  checks.controlsVisible = true;
  const videoLink = page.locator('[data-testid="video-search-link"]');
  const videoHref = await videoLink.getAttribute('href', { timeout: 5000 });
  assert.ok(/youtube\.com\/results\?search_query=/.test(videoHref), 'the video link should be a real YouTube search');
  if ((await page.locator('[data-testid="video-guide-embed"]').count()) > 0) {
    const embed = await page.locator('[data-testid="video-guide-embed"] iframe').getAttribute('src');
    assert.ok(/youtube-nocookie\.com\/embed\/[A-Za-z0-9_-]{11}/.test(embed), 'a discovered video is a real embed');
  }

  // Download the annotated PNG and keep it as evidence.
  const pngWait = page.waitForEvent('download', { timeout: 10000 });
  await step(
    'download the annotated PNG',
    () => page.locator('[data-testid="download-annotated"]').click({ timeout: 5000, noWaitAfter: true }),
    6000,
  );
  const pngDownload = await pngWait;
  const pngFile = path.join(REPORT_DIR, `annotated-${profile.name}.png`);
  await pngDownload.saveAs(pngFile);
  const pngBytes = fs.readFileSync(pngFile);
  assert.ok(
    pngBytes.length > 5000 &&
      pngBytes[0] === 0x89 &&
      pngBytes[1] === 0x50 &&
      pngBytes[2] === 0x4e &&
      pngBytes[3] === 0x47,
    'the annotated download is a real PNG',
  );
  checks.annotatedPngBytes = pngBytes.length;

  // Download the report HTML and check its real content.
  const reportWait = page.waitForEvent('download', { timeout: 10000 });
  await step(
    'download the report',
    () => page.locator('[data-testid="download-report"]').click({ timeout: 5000, noWaitAfter: true }),
    6000,
  );
  const reportDownload = await reportWait;
  const reportFile = path.join(REPORT_DIR, `report-${profile.name}.html`);
  await reportDownload.saveAs(reportFile);
  const report = fs.readFileSync(reportFile, 'utf8');
  assert.ok(report.startsWith('<!doctype html>'), 'the report is HTML');
  assert.ok(report.includes('AIGAMERIA AI Game Coach'), 'the report names the coach');
  assert.ok(report.includes('media-insights'), 'the report carries the screenshot reading');
  assert.ok(report.includes('VALORANT'), 'the report names the matched game');
  checks.reportBytes = report.length;

  // A follow-up keeps the screenshot and the conversation context.
  await step(
    'ask a follow-up',
    async () => {
      await page.locator('[data-testid="follow-input"]').fill('Where should I hold?', { timeout: 5000 });
      await page.locator('[data-testid="follow-submit"]').click({ timeout: 5000 });
    },
    8000,
  );
  await waitFor(
    page,
    () => {
      const field = document.querySelector('[data-testid="follow-input"]');
      return !!field && !field.disabled;
    },
    null,
    45000,
    'the follow-up should answer and enable the next question',
  );
  const afterFollowText = await page
    .locator('[data-testid="coach-workspace"]')
    .evaluate((element) => element.textContent || '');
  assert.ok(
    afterFollowText.includes('What should I do next?'),
    'the conversation keeps the earlier turn',
  );
  checks.conversationContext = true;

  // A second screenshot is read without losing the answer or the transcript.
  const second = await hudScreenshot(context, 'VALORANT', 'DEFEND SITE A', 'hud2.png');
  await step('attach the second screenshot', () => page.locator('[data-testid="second-media-input"]').setInputFiles(second, { timeout: 5000 }), 6000);
  await waitFor(
    page,
    () => document.querySelector('[data-testid="screenshot-image"]')?.getAttribute('alt') === 'hud2.png',
    null,
    45000,
    'the second screenshot should replace the image being viewed',
  );
  await waitVisible(page, 'coach-answer', 6000);
  const afterSecondText = await page
    .locator('[data-testid="coach-workspace"]')
    .evaluate((element) => element.textContent || '');
  assert.ok(
    afterSecondText.includes('Conversation'),
    'the transcript stays after the second screenshot',
  );
  checks.secondScreenshot = true;

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(overflow <= 1, `the page should not overflow sideways (overflow ${overflow})`);
  checks.horizontalOverflowPx = overflow;

  await page.screenshot({
    path: path.join(REPORT_DIR, `evidence-${profile.name}.png`),
    timeout: 15000,
  }).catch((error) => log(`evidence screenshot skipped: ${error.message}`));
  assert.deepEqual(problems, [], `no app console or page errors: ${problems.join(' | ')}`);
  await context.close();
  log(`PROFILE ${profile.name} PASSED`);
  return checks;
}

async function runUnknownGame(browser, notes) {
  log('UNKNOWN GAME');
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const problems = watchProblems(page, notes);
  await openWorkspace(page);
  await step('ask without a game', async () => {
    await page.locator('[data-testid="creation-input"]').fill('Where should I go next?', { timeout: 5000 });
    await page.locator('[data-testid="creation-submit"]').click({ timeout: 5000 });
  }, 8000);
  await waitFor(
    page,
    () => document.querySelector('[data-testid="coach-page"]')?.getAttribute('data-phase') === 'preview',
    null,
    75000,
    'the local reading should open for an unknown game',
  );
  const match = await waitVisible(page, 'game-match', 6000);
  assert.equal(await match.getAttribute('data-confidence'), 'unconfirmed');
  const matchText = await match.innerText({ timeout: 5000 });
  assert.ok(/not confirmed/i.test(matchText), `the match should say it is unconfirmed, got "${matchText}"`);
  const learning = await waitVisible(page, 'learning-panel', 6000);
  assert.equal(await learning.getAttribute('data-known'), 'false');
  const answerText = await page.locator('[data-testid="coach-answer"]').innerText({ timeout: 5000 });
  assert.ok(/No screenshot was attached/i.test(answerText), 'the answer says the screenshot is missing');
  assert.ok(/not confirmed/i.test(answerText), 'the answer says the game is not confirmed');
  assert.ok(!/VALORANT|Counter-Strike|Fortnite/i.test(matchText), 'the unknown game is not guessed');
  assert.deepEqual(problems, [], `no app console or page errors: ${problems.join(' | ')}`);
  await page.screenshot({ path: path.join(REPORT_DIR, 'evidence-unknown-game.png'), timeout: 15000 }).catch(() => undefined);
  await context.close();
  log('UNKNOWN GAME PASSED');
  return { gameNotGuessed: true, missingScreenshotStated: true };
}

async function runOcrFallback(browser, notes) {
  log('OCR FALLBACK');
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await context.route('https://cdn.jsdelivr.net/**', (route) => route.abort());
  const page = await context.newPage();
  const problems = watchProblems(page, notes);
  const image = await hudScreenshot(context, 'VALORANT', 'SPIKE PLANTED', 'fallback-hud.png');
  await openWorkspace(page);
  await page.waitForFunction(
    () => !!document.querySelector('[data-testid="game-select"] option[value="valorant"]'),
    null,
    { timeout: 8000 },
  );
  await page.locator('[data-testid="game-select"]').selectOption('valorant', { timeout: 5000 });
  await page.locator('[data-testid="creation-input"]').fill('What should I do next?', { timeout: 5000 });
  await page.locator('[data-testid="media-input"]').setInputFiles(image, { timeout: 5000 });
  await waitFor(
    page,
    () => document.querySelector('[data-testid="media-analysis"]')?.getAttribute('data-ready') === 'true',
    null,
    35000,
    'the unreadable screenshot is still bounded to a ready reading',
  );
  assert.equal(
    await page.locator('[data-testid="media-analysis"]').getAttribute('data-ocr-status'),
    'unavailable',
    'blocked OCR should say unavailable',
  );
  assert.equal(
    Number(await page.locator('[data-testid="media-analysis"]').getAttribute('data-ocr-lines')),
    0,
    'blocked OCR should read no lines',
  );
  await step('submit with OCR unavailable', () => page.locator('[data-testid="creation-submit"]').click({ timeout: 5000 }), 6000);
  await waitFor(
    page,
    () => document.querySelector('[data-testid="coach-page"]')?.getAttribute('data-phase') === 'preview',
    null,
    75000,
    'the fallback answer should open in preview',
  );
  await waitVisible(page, 'screenshot-surface', 6000);
  const readingText = await page
    .locator('[data-testid="screenshot-surface"]')
    .evaluate((element) => element.textContent || '');
  assert.ok(/OCR was not available|OCR unavailable/i.test(readingText), 'the reading states OCR was unavailable');
  const answerText = await page.locator('[data-testid="coach-answer"]').innerText({ timeout: 5000 });
  assert.ok(/OCR/.test(answerText), 'the fallback answer names OCR');
  assert.ok(/not read/i.test(answerText), 'the fallback answer says OCR did not read the image');
  assert.equal(
    await page.locator('[data-testid="coach-answer"]').getAttribute('data-source'),
    'local',
    'a missing OCR falls back to the local reading',
  );
  assert.ok(/The objective was not read from the image/i.test(answerText), 'no objective is invented without OCR');
  assert.ok(
    /OCR did not read the HUD text/i.test(answerText),
    'the warning says OCR did not read the HUD text',
  );
  assert.deepEqual(problems, [], `no app console or page errors: ${problems.join(' | ')}`);
  await page.screenshot({ path: path.join(REPORT_DIR, 'evidence-ocr-fallback.png'), timeout: 15000 }).catch(() => undefined);
  await context.close();
  log('OCR FALLBACK PASSED');
  return { ocrUnavailable: true, localFallback: true, noFabricatedOcr: true };
}

async function runStateChange(browser, notes) {
  log('STATE CHANGE');
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const problems = watchProblems(page, notes);
  const firstImage = await hudScreenshot(context, 'VALORANT', 'SPIKE PLANTED', 'state-a.png', {
    health: 'HEALTH 100',
    ammo: 'AMMO 30 / 90',
  });
  await openWorkspace(page);
  await page.waitForFunction(
    () => !!document.querySelector('[data-testid="game-select"] option[value="valorant"]'),
    null,
    { timeout: 8000 },
  );
  await page.locator('[data-testid="game-select"]').selectOption('valorant', { timeout: 5000 });
  await page.locator('[data-testid="creation-input"]').fill('What should I do next?', { timeout: 5000 });
  await page.locator('[data-testid="media-input"]').setInputFiles(firstImage, { timeout: 5000 });
  await waitFor(
    page,
    () => document.querySelector('[data-testid="media-analysis"]')?.getAttribute('data-ready') === 'true',
    null,
    35000,
    'the first HUD should be read on the device',
  );
  await step('submit the first state', () => page.locator('[data-testid="creation-submit"]').click({ timeout: 5000 }), 6000);
  await waitFor(
    page,
    () => document.querySelector('[data-testid="coach-page"]')?.getAttribute('data-phase') === 'preview',
    null,
    45000,
    'the first state answer should open',
  );
  await waitVisible(page, 'coach-answer', 6000);
  const answer = page.locator('[data-testid="coach-answer"]');
  const actionA = await page.locator('[data-testid="answer-action"]').innerText({ timeout: 5000 });
  const stateA = (await answer.getAttribute('data-state-fields')) || '';
  assert.ok(/SPIKE PLANTED/i.test(actionA), `the first decision cites the objective, got "${actionA}"`);
  assert.ok(/HEALTH 100/i.test(actionA), 'the first decision cites health 100');
  assert.ok(/AMMO 30\s*\/\s*90/i.test(actionA), 'the first decision cites ammo 30 / 90');
  assert.ok(/health=HEALTH 100/i.test(stateA), 'the first state measures health 100');

  const secondImage = await hudScreenshot(context, 'VALORANT', 'SPIKE PLANTED', 'state-b.png', {
    health: 'HEALTH 18',
    ammo: 'AMMO 4 / 12',
  });
  await step(
    'attach the changed HUD',
    () => page.locator('[data-testid="second-media-input"]').setInputFiles(secondImage, { timeout: 5000 }),
    6000,
  );
  await waitFor(
    page,
    () => document.querySelector('[data-testid="screenshot-image"]')?.getAttribute('alt') === 'state-b.png',
    null,
    45000,
    'the changed HUD should replace the image being viewed',
  );
  await step(
    'ask after the changed HUD',
    async () => {
      await page.locator('[data-testid="follow-input"]').fill('What should I do now?', { timeout: 5000 });
      await page.locator('[data-testid="follow-submit"]').click({ timeout: 5000 });
    },
    8000,
  );
  await waitFor(
    page,
    () => {
      const element = document.querySelector('[data-testid="coach-answer"]');
      const fields = element?.getAttribute('data-state-fields') || '';
      const changes = Number(element?.getAttribute('data-state-changes') || 0);
      return /HEALTH 18/i.test(fields) && changes >= 2;
    },
    null,
    60000,
    'the changed HUD should be read and compared with the previous state',
  );
  const actionB = await page.locator('[data-testid="answer-action"]').innerText({ timeout: 5000 });
  const stateB = (await answer.getAttribute('data-state-fields')) || '';
  const changesB = Number((await answer.getAttribute('data-state-changes')) || 0);
  const decisionB = (await answer.getAttribute('data-decision')) || '';
  const answerB = await answer.innerText({ timeout: 5000 });
  assert.notEqual(stateB, stateA, 'the state fields change with the HUD');
  assert.ok(/health=HEALTH 18/i.test(stateB), 'the new health 18 is measured');
  assert.ok(/resources=AMMO 4\s*\/\s*12/i.test(stateB), 'the new ammo 4 / 12 is measured');
  assert.ok(changesB >= 2, `the health and ammo changes are recorded (${changesB})`);
  assert.notEqual(actionB, actionA, 'the changed HUD changes the decision');
  assert.ok(/18/i.test(actionB), `the decision uses the new health value, got "${actionB}"`);
  assert.ok(/AMMO 4\s*\/\s*12/i.test(actionB), 'the decision shows the new ammo value');
  assert.ok(/critical-health/i.test(decisionB), 'the critical health rule decides');
  assert.ok(/low-ammo/i.test(decisionB), 'the low ammo rule is part of the plan');
  assert.ok(/State change/i.test(answerB), 'the change is shown in the answer');
  assert.ok(/HEALTH 100/i.test(answerB) && /HEALTH 18/i.test(answerB), 'the change keeps both values');
  assert.ok(/Previous decision/i.test(answerB) && /Review/i.test(answerB), 'the previous decision is reviewed');
  assert.ok(/stage, mission or chapter was not verified/i.test(answerB), 'the stage uncertainty is still stated');
  assert.ok(/Visible enemies were not detected/i.test(answerB), 'no enemy is claimed when none was detected');
  assert.deepEqual(problems, [], `no app console or page errors: ${problems.join(' | ')}`);
  await page.screenshot({ path: path.join(REPORT_DIR, 'evidence-state-change.png'), timeout: 15000 }).catch(() => undefined);
  await context.close();
  log('STATE CHANGE PASSED');
  return {
    stateChanged: stateB !== stateA,
    decisionChanged: actionB !== actionA,
    numbersUsed: /18/.test(actionB) && /AMMO 4\s*\/\s*12/i.test(actionB),
    stateChanges: changesB,
    decisionRules: decisionB,
    firstAction: actionA.slice(0, 200),
    secondAction: actionB.slice(0, 200),
  };
}

(async () => {
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  const notes = { networkConsoleErrors: 0 };
  const results = {};
  let failure = null;
  const browser = await chromium.launch();
  try {
    for (const profile of PROFILES) {
      try {
        results[profile.name] = await runProfile(browser, profile, notes);
      } catch (error) {
        failure = failure || `${profile.name}: ${error.message}`;
        results[profile.name] = { error: error.message };
      }
    }
    try {
      results['unknown-game'] = await runUnknownGame(browser, notes);
    } catch (error) {
      failure = failure || `unknown-game: ${error.message}`;
      results['unknown-game'] = { error: error.message };
    }
    try {
      results['ocr-fallback'] = await runOcrFallback(browser, notes);
    } catch (error) {
      failure = failure || `ocr-fallback: ${error.message}`;
      results['ocr-fallback'] = { error: error.message };
    }
    try {
      results['state-change'] = await runStateChange(browser, notes);
    } catch (error) {
      failure = failure || `state-change: ${error.message}`;
      results['state-change'] = { error: error.message };
    }
  } finally {
    await Promise.race([browser.close().catch(() => undefined), new Promise((resolve) => setTimeout(resolve, 8000))]);
  }
  const report = {
    baseUrl: BASE_URL,
    checkedAt: new Date().toISOString(),
    profiles: results,
    ignored: {
      localPreview404ConsoleErrors: notes.networkConsoleErrors,
    },
    failure,
  };
  fs.writeFileSync(path.join(REPORT_DIR, 'acceptance-report.json'), JSON.stringify(report, null, 2));
  log(`ACCEPTANCE ${failure ? `FAILED: ${failure}` : 'PASSED'}`);
  process.exit(failure ? 1 : 0);
})().catch((error) => {
  console.error('ACCEPTANCE ERROR', error);
  process.exit(1);
});
