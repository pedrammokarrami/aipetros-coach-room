// A bounded walk of the full Game Coach journey on the iPhone 15 Pro Max
// profile. Each step logs before and after and races its own timeout, so a
// waiting page or action is named in the job log.
const fs = require('fs');
const { chromium, devices } = require('@playwright/test');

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
        timer = setTimeout(() => reject(new Error(`step timeout after ${ms}ms`)), ms);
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

async function hudScreenshot(context, title, objective) {
  const hud = await context.newPage();
  await step('hud viewport', () => hud.setViewportSize({ width: 1280, height: 720 }), 5000);
  await step('hud content', () => hud.setContent(`<!doctype html><html><body style="margin:0;background:#07111c;font-family:Arial,sans-serif;color:#e8f1ff">
    <div style="position:relative;width:1280px;height:720px;overflow:hidden;background:radial-gradient(circle at 50% 55%,#173a4a 0%,#081018 68%)">
      <div style="position:absolute;left:24px;top:20px;width:150px;height:150px;border:2px solid #7dd3fc;background:rgba(8,22,38,.8);border-radius:10px;padding:10px;box-sizing:border-box">
        <div style="font-size:13px;color:#7dd3fc">RADAR</div>
        <div style="position:absolute;left:64px;top:70px;width:12px;height:12px;background:#fbbf24;border-radius:50%"></div>
      </div>
      <div style="position:absolute;left:50%;top:26px;transform:translateX(-50%);padding:8px 18px;border:1px solid #38bdf8;background:rgba(4,12,22,.85);border-radius:8px;font-size:20px;font-weight:700">${title}</div>
      <div style="position:absolute;left:50%;top:80px;transform:translateX(-50%);font-size:26px;font-weight:800;color:#fbbf24">${objective}</div>
      <div style="position:absolute;left:40px;bottom:32px;padding:10px 18px;border:1px solid #f87171;background:rgba(4,12,22,.85);border-radius:8px;font-size:26px;font-weight:800;color:#fca5a5">HEALTH 100</div>
      <div style="position:absolute;right:40px;bottom:32px;padding:10px 18px;border:1px solid #38bdf8;background:rgba(4,12,22,.85);border-radius:8px;font-size:26px;font-weight:800;color:#7dd3fc">AMMO 30 / 90</div>
      <div style="position:absolute;left:50%;top:50%;width:10px;height:10px;border:2px solid #e2e8f0;border-radius:50%;transform:translate(-50%,-50%)"></div>
    </div>
  </body></html>`), 10000);
  const buffer = await step('hud screenshot', () => hud.screenshot({ timeout: 15000 }), 16000);
  await step('hud close', () => hud.close(), 5000);
  return { name: 'hud.png', mimeType: 'image/png', buffer };
}

(async () => {
  fs.mkdirSync('coach-report', { recursive: true });
  const browser = await chromium.launch();
  const { defaultBrowserType, ...iPhone } = devices['iPhone 15 Pro Max'];
  const context = await browser.newContext(iPhone);
  const page = await context.newPage();
  page.on('pageerror', (error) => log(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') log(`console error: ${message.text()}`);
  });

  const image = await hudScreenshot(context, 'VALORANT', 'SPIKE PLANTED');
  await step('goto page', () => page.goto('http://127.0.0.1:4173/', { timeout: 15000 }), 16000);
  log(`title: ${await page.title()}`);
  await step('click core', () => page.locator('[data-testid="creation-core"]').click({ timeout: 5000 }), 6000);
  await step(
    'wait workspace',
    () =>
      page.waitForFunction(
        () => document.querySelector('[data-testid="coach-page"]')?.getAttribute('data-phase') === 'workspace',
        null,
        { timeout: 10000 },
      ),
    11000,
  );
  await step('fill question', () => page.locator('[data-testid="creation-input"]').fill('What should I do next?', { timeout: 5000 }), 6000);
  await step('select game', () => page.locator('[data-testid="game-select"]').selectOption('valorant', { timeout: 5000 }), 6000);
  await step('set file', () => page.locator('[data-testid="media-input"]').setInputFiles(image, { timeout: 5000 }), 6000);
  await step(
    'wait media ready',
    () =>
      page.waitForFunction(
        () => document.querySelector('[data-testid="media-analysis"]')?.getAttribute('data-ready') === 'true',
        null,
        { timeout: 35000 },
      ),
    36000,
  );
  await step('submit', () => page.locator('[data-testid="creation-submit"]').click({ timeout: 5000 }), 6000);
  await step(
    'wait preview',
    () =>
      page.waitForFunction(
        () => document.querySelector('[data-testid="coach-page"]')?.getAttribute('data-phase') === 'preview',
        null,
        { timeout: 45000 },
      ),
    46000,
  );
  await step(
    'coach workspace visible',
    () => page.locator('[data-testid="coach-workspace"]').waitFor({ state: 'visible', timeout: 5000 }),
    6000,
  );
  log(`game match: ${(await page.locator('[data-testid="game-match"]').innerText({ timeout: 5000 })).replace(/\s+/g, ' ').slice(0, 120)}`);
  await step(
    'screenshot surface visible',
    () => page.locator('[data-testid="screenshot-surface"]').waitFor({ state: 'visible', timeout: 5000 }),
    6000,
  );
  await step('view original', () => page.locator('[data-testid="view-original"]').click({ timeout: 5000 }), 6000);
  log(`view is now ${await page.locator('[data-testid="screenshot-surface"]').getAttribute('data-view', { timeout: 5000 })}`);
  await step('view annotated', () => page.locator('[data-testid="view-annotated"]').click({ timeout: 5000 }), 6000);
  await step(
    'learning panel visible',
    () => page.locator('[data-testid="learning-panel"]').waitFor({ state: 'visible', timeout: 5000 }),
    6000,
  );
  log(`learning: ${(await page.locator('[data-testid="learning-panel"]').innerText({ timeout: 5000 })).replace(/\s+/g, ' ').slice(0, 120)}`);
  const report = page.waitForEvent('download', { timeout: 8000 });
  await step('download report', () => page.locator('[data-testid="download-report"]').click({ timeout: 5000, noWaitAfter: true }), 6000);
  const download = await report;
  log(`report download: ${download.suggestedFilename()}`);
  await download.cancel();
  await step('follow fill', () => page.locator('[data-testid="follow-input"]').fill('Where should I hold?', { timeout: 5000 }), 6000);
  await step('follow submit', () => page.locator('[data-testid="follow-submit"]').click({ timeout: 5000 }), 6000);
  await step(
    'follow answer ready',
    () => page.locator('[data-testid="follow-input"]').waitFor({ state: 'visible', timeout: 45000 }),
    46000,
  );
  log('full walk done');
  await Promise.race([browser.close(), new Promise((resolve) => setTimeout(resolve, 8000))]);
  process.exit(0);
})().catch((error) => {
  console.error('DIAG ERROR', error);
  process.exit(1);
});
