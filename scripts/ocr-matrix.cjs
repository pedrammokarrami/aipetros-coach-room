// Probe which Tesseract.js version and launch mode can run OCR in Chromium.
// Every combination reads the same canvas with clear game HUD text and reports
// the text, confidence, time and every page error.
const { chromium } = require('@playwright/test');

const VERSIONS = ['5.1.1', '5.0.5', '4.1.4'];
const MODES = ['headless-shell', 'new-headless'];

function log(message) {
  console.log(message);
}

async function probe(browser, version, mode) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setContent('<!doctype html><html><body style="margin:0"></body></html>');
  try {
    const script = `https://cdn.jsdelivr.net/npm/tesseract.js@${version}/dist/tesseract.min.js`;
    await page.evaluate(async (src) => {
      const loaded = await new Promise((resolve, reject) => {
        const tag = document.createElement('script');
        tag.src = src;
        tag.onload = () => resolve(true);
        tag.onerror = () => reject(new Error('script load failed'));
        document.head.appendChild(tag);
      });
      return loaded;
    }, script);
    const result = await page.evaluate(async () => {
      const started = performance.now();
      const canvas = document.createElement('canvas');
      canvas.width = 900;
      canvas.height = 320;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#081018';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 56px Arial';
      ctx.fillText('VALORANT', 30, 80);
      ctx.fillStyle = '#fbbf24';
      ctx.fillText('SPIKE PLANTED', 30, 160);
      ctx.fillStyle = '#7dd3fc';
      ctx.fillText('HEALTH 100  AMMO 30 / 90  1:45', 30, 250);
      try {
        const worker = await Promise.race([
          window.Tesseract.createWorker('eng'),
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error('createWorker timeout 20s')), 20000),
          ),
        ]);
        let out;
        try {
          out = await Promise.race([
            worker.recognize(canvas),
            new Promise((_, reject) =>
              setTimeout(() => reject(new Error('recognize timeout 20s')), 20000),
            ),
          ]);
        } finally {
          await Promise.race([
            worker.terminate().catch(() => undefined),
            new Promise((resolve) => setTimeout(resolve, 3000)),
          ]);
        }
        return {
          ok: true,
          elapsedMs: Math.round(performance.now() - started),
          text: String(out && out.data && out.data.text || ''),
          confidence: Number(out && out.data && out.data.confidence || 0),
          lines: Array.isArray(out && out.data && out.data.lines) ? out.data.lines.length : 0,
        };
      } catch (error) {
        return {
          ok: false,
          elapsedMs: Math.round(performance.now() - started),
          text: '',
          error: String(error && error.stack || error),
        };
      }
    });
    return { version, mode, ...result, pageErrors: errors.slice(0, 8), pageErrorCount: errors.length };
  } catch (error) {
    return {
      version,
      mode,
      ok: false,
      text: '',
      error: String(error && error.stack || error),
      pageErrors: errors.slice(0, 8),
      pageErrorCount: errors.length,
    };
  } finally {
    await Promise.race([
      page.close().catch(() => undefined),
      new Promise((resolve) => setTimeout(resolve, 3000)),
    ]);
  }
}

(async () => {
  const results = [];
  for (const mode of MODES) {
    const browser = await chromium.launch(
      mode === 'new-headless' ? { channel: 'chromium' } : {},
    );
    try {
      for (const version of VERSIONS) {
        const result = await probe(browser, version, mode);
        results.push(result);
        log(JSON.stringify(result));
      }
    } finally {
      await Promise.race([
        browser.close().catch(() => undefined),
        new Promise((resolve) => setTimeout(resolve, 6000)),
      ]);
    }
  }
  const passed = results.filter((result) => result.ok && /VALORANT|SPIKE|HEALTH|AMMO/.test(result.text));
  log(`OCR_MATRIX passed=${passed.length}/${results.length}`);
  process.exit(passed.length > 0 ? 0 : 1);
})().catch((error) => {
  console.error('OCR_MATRIX ERROR', error);
  process.exit(1);
});
