// A short diagnostic walk of the built coach page. It logs each step to
// stdout so a frozen page or a waiting request is visible in the job log.
const { chromium } = require('@playwright/test');

function log(message) {
  console.log(`${new Date().toISOString()} ${message}`);
}

(async () => {
  log('launch chromium');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on('console', (message) => log(`console ${message.type()}: ${message.text()}`));
  page.on('pageerror', (error) => log(`pageerror: ${error.message}`));
  page.on('request', (request) => {
    if (/api|aigameria-ask|aigameria-ai|tessdata|jsdelivr/.test(request.url())) {
      log(`request ${request.method()} ${request.url()}`);
    }
  });
  page.on('requestfailed', (request) => {
    if (/api|aigameria-ask|aigameria-ai|tessdata|jsdelivr/.test(request.url())) {
      log(`requestfailed ${request.url()} ${request.failure()?.errorText}`);
    }
  });

  log('goto');
  await page.goto('http://127.0.0.1:4173/', { timeout: 15000 });
  log(`title ${await page.title()}`);
  log('click core');
  await page.locator('[data-testid="creation-core"]').click({ timeout: 5000 });
  log('wait workspace');
  await page.waitForFunction(
    () => document.querySelector('[data-testid="coach-page"]')?.getAttribute('data-phase') === 'workspace',
    null,
    { timeout: 10000 },
  );
  log('fill question');
  await page.locator('[data-testid="creation-input"]').fill('What should I do next?', { timeout: 5000 });
  log('select game');
  await page.locator('[data-testid="game-select"]').selectOption('valorant', { timeout: 5000 });
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Z4ZkAAAAASUVORK5CYII=',
    'base64',
  );
  log('set file');
  await page
    .locator('[data-testid="media-input"]')
    .setInputFiles({ name: 'shot.png', mimeType: 'image/png', buffer: png });
  log('wait media ready');
  await page.waitForFunction(
    () => document.querySelector('[data-testid="media-analysis"]')?.getAttribute('data-ready') === 'true',
    null,
    { timeout: 35000 },
  );
  log('submit');
  await page.locator('[data-testid="creation-submit"]').click({ timeout: 5000 });
  log('wait preview');
  await page.waitForFunction(
    () => document.querySelector('[data-testid="coach-page"]')?.getAttribute('data-phase') === 'preview',
    null,
    { timeout: 45000 },
  );
  log('preview reached');
  const text = await page.evaluate(() => document.body.innerText.slice(0, 220));
  log(`body: ${text.replace(/\s+/g, ' ')}`);
  log('done');
  await browser.close();
})().catch((error) => {
  console.error('DIAG ERROR', error);
  process.exit(1);
});
