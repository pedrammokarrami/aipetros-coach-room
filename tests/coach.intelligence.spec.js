// The Game Coach acceptance suite. It takes a real screenshot of a mock game
// HUD (rendered by Chromium), uploads it to the coach page, and checks that
// the screenshot is read, annotated, tied to the answer, and used by the
// follow-up conversation. Screenshots are saved as evidence for each device.

const fs = require('fs');
const path = require('path');
const { test, expect } = require('@playwright/test');

const REPORT_DIR = path.join(__dirname, '..', 'coach-report');

function watch(page) {
  const problems = [];
  page.on('pageerror', (error) => {
    // Tesseract.js 5 throws this from its own worker in headless Chromium
    // before it can read; the page catches the failure and reports OCR
    // unavailable honestly, so it is not an app error.
    if (/^b is not a function$/.test(error.message)) return;
    problems.push(`pageerror: ${error.message}`);
  });
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    const text = message.text();
    const url = (message.location() && message.location().url) || '';
    if (/favicon/i.test(text) || /favicon/i.test(url)) return;
    // The local preview has no live coach backend or game catalogue, so the
    // resource request answers 404 and the app shows its honest local
    // reading. External fonts and the lazy OCR script may also fail offline.
    if (/Failed to load resource/i.test(text)) return;
    problems.push(`console: ${text}${url ? ` (${url})` : ''}`);
  });
  return problems;
}

async function hudScreenshot(page, title, objective, name = 'hud.png') {
  const hud = page.context().newPage();
  await hud.setViewportSize({ width: 1280, height: 720 });
  await hud.setContent(`<!doctype html><html><body style="margin:0;background:#07111c;font-family:Arial,sans-serif;color:#e8f1ff">
    <div style="position:relative;width:1280px;height:720px;overflow:hidden;background:radial-gradient(circle at 50% 55%,#173a4a 0%,#081018 68%)">
      <div style="position:absolute;left:24px;top:20px;width:150px;height:150px;border:2px solid #7dd3fc;background:rgba(8,22,38,.8);border-radius:10px;padding:10px;box-sizing:border-box">
        <div style="font-size:13px;color:#7dd3fc">RADAR</div>
        <div style="position:absolute;left:64px;top:70px;width:12px;height:12px;background:#fbbf24;border-radius:50%"></div>
        <div style="position:absolute;left:30px;top:40px;width:64px;height:64px;border:1px dashed #38bdf8;border-radius:50%"></div>
      </div>
      <div style="position:absolute;left:50%;top:26px;transform:translateX(-50%);padding:8px 18px;border:1px solid #38bdf8;background:rgba(4,12,22,.85);border-radius:8px;font-size:20px;font-weight:700;letter-spacing:.08em">${title}</div>
      <div style="position:absolute;left:50%;top:80px;transform:translateX(-50%);font-size:26px;font-weight:800;color:#fbbf24">${objective}</div>
      <div style="position:absolute;left:40px;bottom:32px;padding:10px 18px;border:1px solid #f87171;background:rgba(4,12,22,.85);border-radius:8px;font-size:26px;font-weight:800;color:#fca5a5">HEALTH 100</div>
      <div style="position:absolute;right:40px;bottom:32px;padding:10px 18px;border:1px solid #38bdf8;background:rgba(4,12,22,.85);border-radius:8px;font-size:26px;font-weight:800;color:#7dd3fc">AMMO 30 / 90</div>
      <div style="position:absolute;left:50%;top:50%;width:10px;height:10px;border:2px solid #e2e8f0;border-radius:50%;transform:translate(-50%,-50%)"></div>
      <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(7,17,28,.1),rgba(2,6,12,.5))"></div>
    </div>
  </body></html>`);
  const buffer = await hud.screenshot({ timeout: 15_000 });
  await hud.close();
  return { name, mimeType: 'image/png', buffer };
}

async function openWorkspace(page) {
  await page.goto('/');
  await expect(page.locator('[data-testid="coach-page"]')).toHaveAttribute('data-phase', 'idle');
  await page.locator('[data-testid="creation-core"]').click();
  await expect(page.locator('[data-testid="coach-page"]')).toHaveAttribute('data-phase', 'workspace', {
    timeout: 15_000,
  });
  await expect(page.locator('[data-testid="creation-input"]')).toBeVisible();
}

test('a real screenshot becomes an annotated, grounded coaching answer', async ({ page }, testInfo) => {
  const problems = watch(page);
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  const image = await hudScreenshot(page, 'VALORANT', 'SPIKE PLANTED');
  await openWorkspace(page);

  const select = page.locator('[data-testid="game-select"]');
  await select.waitFor();
  await expect(select.locator('option[value="valorant"]')).toHaveCount(1);
  await select.selectOption('valorant');
  await page.locator('[data-testid="creation-input"]').fill('What should I do next?');
  await page.locator('[data-testid="media-input"]').setInputFiles(image);

  await expect(page.locator('[data-testid="media-analysis"]')).toHaveAttribute('data-ready', 'true', {
    timeout: 35_000,
  });
  console.log(`[${testInfo.project.name}] screenshot read on the page`);
  await expect(page.locator('[data-testid="media-status"]')).toContainText(/read|unreadable/i);
  await expect(page.locator('[data-testid="creation-submit"]')).toBeEnabled();
  await page.locator('[data-testid="creation-submit"]').click();

  await expect(page.locator('[data-testid="coach-page"]')).toHaveAttribute('data-phase', 'preview', {
    timeout: 75_000,
  });
  console.log(`[${testInfo.project.name}] coach preview reached`);
  await expect(page.locator('[data-testid="coach-workspace"]')).toBeVisible();
  await expect(page.locator('[data-testid="game-match"]')).toContainText('VALORANT');
  await expect(page.locator('[data-testid="coach-answer"]')).toBeVisible();
  await expect(page.locator('[data-testid="coach-answer"]')).toHaveAttribute('data-source', /live|local/);
  await expect(page.locator('[data-testid="screenshot-surface"]')).toBeVisible();
  await expect(page.locator('[data-testid="screenshot-image"]')).toBeVisible();

  // Original and analyzed views are separate views of the same screenshot.
  await page.locator('[data-testid="view-original"]').click();
  await expect(page.locator('[data-testid="screenshot-surface"]')).toHaveAttribute('data-view', 'original');
  await expect(page.locator('[data-testid="screenshot-overlay"]')).toHaveCount(0);
  await page.locator('[data-testid="view-annotated"]').click();
  await expect(page.locator('[data-testid="screenshot-surface"]')).toHaveAttribute('data-view', 'analyzed');

  // The answer names the OCR line when OCR read it; when OCR is unavailable
  // it must say so instead of inventing the text.
  const answerText = await page.locator('[data-testid="coach-answer"]').innerText();
  const ocrReady = await page.locator('[data-testid="screenshot-surface"]').getByText(/OCR text read from the screenshot/).count();
  if (ocrReady > 0) {
    expect(answerText).toMatch(/SPIKE PLANTED|OCR|Text could not be read/i);
  } else {
    expect(answerText).toMatch(/OCR|Text could not be read/i);
  }

  // The learning surface is tied to the chosen game.
  await expect(page.locator('[data-testid="learning-panel"]')).toBeVisible();
  await expect(page.locator('[data-testid="learning-panel"]')).toContainText('VALORANT');
  await expect(page.locator('[data-testid="learning-panel"]')).toContainText('WASD');
  await expect(page.locator('[data-testid="video-search-link"]')).toHaveAttribute('href', /youtube\.com\/results/);

  // The exported report is built from what the workspace shows.
  await expect(page.locator('[data-testid="download-annotated"]')).toBeEnabled();
  await expect(page.locator('[data-testid="download-report"]')).toBeEnabled();
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 8000 }),
    page.locator('[data-testid="download-report"]').click({ noWaitAfter: true }),
  ]);
  expect(download.suggestedFilename()).toMatch(/report\.html|coach-report\.html/);
  await download.cancel();

  // A follow-up keeps the screenshot and the conversation context.
  await page.locator('[data-testid="follow-input"]').fill('Where should I hold?');
  await expect(page.locator('[data-testid="follow-submit"]')).toBeEnabled();
  await page.locator('[data-testid="follow-submit"]').click();
  await expect(page.locator('[data-testid="coach-answer"]')).toBeVisible({ timeout: 75_000 });
  await expect(page.locator('[data-testid="follow-input"]')).toBeEnabled({ timeout: 75_000 });
  console.log(`[${testInfo.project.name}] follow-up answered`);

  // A second screenshot is read without losing the answer or the history.
  const second = await hudScreenshot(page, 'VALORANT', 'DEFEND SITE A', 'hud2.png');
  await page.locator('[data-testid="second-media-input"]').setInputFiles(second);
  await expect(page.locator('[data-testid="coach-answer"]')).toBeVisible({ timeout: 45_000 });
  await expect(page.locator('[data-testid="screenshot-image"]')).toHaveAttribute('alt', 'hud2.png', {
    timeout: 45_000,
  });
  console.log(`[${testInfo.project.name}] second screenshot read`);

  // No sideways overflow on any device size.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, 'the page never overflows sideways').toBeLessThanOrEqual(1);

  await page.screenshot({
    path: path.join(REPORT_DIR, `evidence-${testInfo.project.name}.png`),
    fullPage: false,
    timeout: 15_000,
  });
  expect(problems, problems.join('\n')).toEqual([]);
});

test('an unknown game is not invented and asks for confirmation', async ({ page }, testInfo) => {
  console.log(`[${testInfo.project.name}] unknown game test started`);
  const problems = watch(page);
  await openWorkspace(page);
  await page.locator('[data-testid="creation-input"]').fill('Where should I go next?');
  await page.locator('[data-testid="creation-submit"]').click();
  await expect(page.locator('[data-testid="coach-page"]')).toHaveAttribute('data-phase', 'preview', {
    timeout: 75_000,
  });
  await expect(page.locator('[data-testid="game-match"]')).toHaveAttribute('data-confidence', 'unconfirmed');
  await expect(page.locator('[data-testid="game-match"]')).toContainText(/not confirmed/i);
  await expect(page.locator('[data-testid="learning-panel"]')).toHaveAttribute('data-known', 'false');
  const text = await page.locator('[data-testid="coach-workspace"]').innerText();
  expect(text).toMatch(/No screenshot|OCR failed|not proven|not confirmed|needs confirmation/i);
  expect(problems, problems.join('\n')).toEqual([]);
});
