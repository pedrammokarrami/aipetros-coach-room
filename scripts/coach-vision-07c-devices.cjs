// Mission 07C — browser-emulated device matrix (Playwright 1.66 with
// Chromium 161, Firefox 162 and WebKit 27). Physical devices are NOT TESTED.
const fs = require('node:fs');
const path = require('node:path');
const { chromium, firefox, webkit, devices } = require('@playwright/test');
const b = require('./coach-vision-07b.cjs');

const BASE_URL = (process.env.COACH_URL || 'http://127.0.0.1:4173').replace(/\/+$/, '');
const ROOT = path.join(__dirname, '..');
const REPORT_ROOT = path.join(ROOT, 'vision-report');
const REPORT_DIR = path.join(REPORT_ROOT, '07c');

function deviceProfile(name) {
  if (devices[name]) return { profile: name, options: { ...devices[name] }, fallback: false };
  if (name === 'iPhone SE') {
    return {
      profile: 'iPhone SE (viewport emulation)',
      options: {
        viewport: { width: 375, height: 667 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
        userAgent:
          'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
      },
      fallback: true,
    };
  }
  if (name.startsWith('iPhone')) {
    return {
      profile: `${name} (viewport emulation)`,
      options: {
        viewport: { width: 393, height: 852 },
        deviceScaleFactor: 3,
        isMobile: true,
        hasTouch: true,
        userAgent:
          'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
      },
      fallback: true,
    };
  }
  if (name === 'Pixel 5') {
    return {
      profile: 'Pixel 5 (viewport emulation)',
      options: {
        viewport: { width: 393, height: 851 },
        deviceScaleFactor: 2.75,
        isMobile: true,
        hasTouch: true,
        userAgent:
          'Mozilla/5.0 (Linux; Android 13; Pixel 5) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
      },
      fallback: true,
    };
  }
  return { profile: name, options: { viewport: { width: 1280, height: 800 } }, fallback: true };
}

async function main() {
  const truth = JSON.parse(fs.readFileSync(path.join(REPORT_ROOT, 'ground-truth.json'), 'utf8'));
  const motionTruth = JSON.parse(fs.readFileSync(path.join(REPORT_ROOT, '07b', 'ground-truth-07b.json'), 'utf8'));
  const sportsPath = path.join(REPORT_ROOT, truth.frames.find((frame) => frame.genre === 'sports').file);
  const configs = [
    { id: 'desktop-chromium', browserName: 'chromium', engine: chromium, device: 'desktop', options: { viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false } },
    { id: 'android-chrome-emulation', browserName: 'chromium', engine: chromium, device: 'Pixel 5', options: deviceProfile('Pixel 5').options },
    { id: 'ios-safari-emulation-iphone15', browserName: 'webkit', engine: webkit, device: 'iPhone 15', options: deviceProfile('iPhone 15').options },
    { id: 'ios-safari-emulation-iphone-se', browserName: 'webkit', engine: webkit, device: 'iPhone SE', options: deviceProfile('iPhone SE').options },
    { id: 'desktop-firefox', browserName: 'firefox', engine: firefox, device: 'desktop', options: { viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false } },
  ];
  const results = [];
  for (const config of configs) {
    const notes = [];
    const entry = {
      id: config.id,
      browserName: config.browserName,
      engineVersion: '',
      device: config.device,
      kind: 'browser emulation in CI (Playwright device descriptor / viewport)',
      physicalDevice: false,
      status: 'FAIL',
      checks: {},
      runtime: null,
      error: '',
    };
    let browser = null;
    try {
      browser = await config.engine.launch();
      entry.engineVersion = String(browser.version ? browser.version() : '');
      const context = await browser.newContext(config.options);
      const page = await context.newPage();
      page.on('pageerror', (error) => notes.push(`pageerror: ${error.message}`));
      await page.goto(`${BASE_URL}/?vision=1`, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await page.waitForSelector('[data-testid="vision-lab"]', { timeout: 30000 });
      const frames = await b.runPass(page, [sportsPath], {
        threshold: b.THRESHOLD,
        profile: 'auto',
        specialized: 'on',
      });
      const last = frames[frames.length - 1] || { result: {} };
      const runtime = last.result ? last.result.runtime : null;
      entry.runtime = runtime;
      entry.checks = {
        'page loaded': true,
        'frame is ready': last.result.status === 'ready',
        'detections exist': (last.result.detections || []).length > 0,
        'runtime backend reported': Boolean(runtime && runtime.backend),
        'no uncaught page error': notes.filter((line) => line.startsWith('pageerror')).length === 0,
      };
      entry.pageErrors = notes.filter((line) => line.startsWith('pageerror'));
      entry.status = Object.values(entry.checks).every(Boolean) ? 'PASS' : 'FAIL';
      entry.frameLatencyMs = last.result.totalLatencyMs ?? last.result.latencyMs ?? null;
      entry.modelLoadMs = last.result.loadMs ?? null;
      entry.secondary = last.result.secondary || null;
      entry.userAgent = await page.evaluate(() => navigator.userAgent).catch(() => '');
      entry.viewport = await page.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight })).catch(() => null);
      await page.screenshot({ path: path.join(REPORT_DIR, 'screenshots', `07c-device-${config.id}.png`), timeout: 20000 }).catch(() => undefined);
    } catch (error) {
      entry.error = error instanceof Error ? error.message : String(error);
      entry.status = 'FAIL';
      entry.pageErrors = notes;
    } finally {
      if (browser) await Promise.race([browser.close().catch(() => undefined), new Promise((resolve) => setTimeout(resolve, 5000))]);
    }
    console.log(`${new Date().toISOString()} 07C DEVICE ${entry.id} ${entry.status} ${entry.browserName} ${entry.device} ${entry.error}`);
    results.push(entry);
  }
  const devicesReport = {
    generatedAt: new Date().toISOString(),
    playwrightVersion: (() => {
      try {
        return require('@playwright/test/package.json').version;
      } catch {
        return '';
      }
    })(),
    tests: results,
    physicalDevices: [
      { id: 'physical-iphone', platform: 'iOS Safari / PWA', status: 'NOT TESTED', reason: 'No physical iPhone is available in this CI environment' },
      { id: 'physical-android', platform: 'Android Chrome', status: 'NOT TESTED', reason: 'No physical Android device is available in this CI environment' },
      { id: 'physical-webgpu', platform: 'WebGPU hardware', status: 'NOT TESTED', reason: 'CI Chromium is CPU/WASM; real WebGPU hardware was not available' },
    ],
    viewportMotionTruthFrames: motionTruth.frames.length,
  };
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  fs.writeFileSync(path.join(REPORT_DIR, 'devices.json'), JSON.stringify(devicesReport, null, 2));
  console.log(`07C DEVICES ${JSON.stringify(results.map((entry) => ({ id: entry.id, browser: entry.browserName, device: entry.device, engine: entry.engineVersion, status: entry.status, error: entry.error })))}`);
}

main().catch((error) => {
  console.error('07C DEVICES ERROR', error);
  process.exit(1);
});
