// Read the built app's page error stack for OCR with a real HUD screenshot.
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('@playwright/test');

const BASE_URL = (process.env.COACH_URL || 'http://127.0.0.1:4173').replace(/\/+$/, '');

(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const hud = await context.newPage();
  await hud.setContent(`<!doctype html><html><body style="margin:0;background:#07111c;font-family:Arial,sans-serif">
    <div style="position:relative;width:1280px;height:720px;background:radial-gradient(circle at 50% 55%,#173a4a 0%,#081018 68%)">
      <div style="position:absolute;left:24px;top:20px;width:170px;height:170px;border:3px solid #7dd3fc;background:rgba(8,22,38,.86);border-radius:12px;padding:12px">RADAR</div>
      <div style="position:absolute;left:50%;top:26px;transform:translateX(-50%);padding:10px 22px;border:2px solid #38bdf8;background:rgba(4,12,22,.9);border-radius:10px;font-size:26px;font-weight:800">VALORANT</div>
      <div style="position:absolute;left:50%;top:98px;transform:translateX(-50%);font-size:34px;font-weight:900;color:#fbbf24">SPIKE PLANTED</div>
      <div style="position:absolute;left:45px;bottom:34px;padding:12px 22px;border:3px solid #f87171;background:rgba(4,12,22,.9);border-radius:10px;font-size:32px;font-weight:900;color:#fca5a5">HEALTH 100</div>
      <div style="position:absolute;right:45px;bottom:34px;padding:12px 22px;border:3px solid #38bdf8;background:rgba(4,12,22,.9);border-radius:10px;font-size:32px;font-weight:900;color:#7dd3fc">AMMO 30 / 90</div>
    </div>
  </body></html>`);
  const buffer = await hud.screenshot({ timeout: 15000 });
  await hud.close();

  const page = await context.newPage();
  const pageErrors = [];
  const consoleErrors = [];
  page.on('pageerror', (error) => {
    pageErrors.push({
      message: error.message,
      name: error.name,
      stack: String(error.stack || ''),
    });
  });
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  await page.goto(`${BASE_URL}/`, { timeout: 15000 });
  await page.locator('[data-testid="creation-core"]').click({ timeout: 5000 });
  await page.waitForFunction(
    () => document.querySelector('[data-testid="coach-page"]')?.getAttribute('data-phase') === 'workspace',
    null,
    { timeout: 10000 },
  );
  await page.locator('[data-testid="creation-input"]').fill('What should I do next?', { timeout: 5000 });
  await page.locator('[data-testid="game-select"]').selectOption('valorant', { timeout: 5000 });
  await page.locator('[data-testid="media-input"]').setInputFiles(
    { name: 'hud.png', mimeType: 'image/png', buffer },
    { timeout: 5000 },
  );
  await page.waitForFunction(
    () => document.querySelector('[data-testid="media-analysis"]')?.getAttribute('data-ready') === 'true',
    null,
    { timeout: 35000 },
  );
  const analysis = await page.locator('[data-testid="media-analysis"]').evaluate((element) => ({
    text: element.textContent || '',
    readable: element.getAttribute('data-readable'),
  }));
  const native = await page.evaluate(() => ({
    hasTextDetector: typeof window.TextDetector,
    tesseract: typeof window.Tesseract,
  }));
  console.log(JSON.stringify({ pageErrors, consoleErrors, analysis, native }, null, 2));
  fs.mkdirSync(path.join(__dirname, '..', 'coach-report'), { recursive: true });
  fs.writeFileSync(
    path.join(__dirname, '..', 'coach-report', 'ocr-app-debug.json'),
    JSON.stringify({ pageErrors, consoleErrors, analysis, native }, null, 2),
  );
  await Promise.race([
    browser.close().catch(() => undefined),
    new Promise((resolve) => setTimeout(resolve, 6000)),
  ]);
  process.exit(0);
})().catch((error) => {
  console.error('OCR_APP_DEBUG ERROR', error);
  process.exit(1);
});
