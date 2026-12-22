// Model probe: runs the real RT-DETRv2 object detector in Chromium on the
// candidate fixture photos and prints what it actually detects.
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('@playwright/test');

const ROOT = path.join(__dirname, '..');
const PHOTOS = path.join(ROOT, 'fixtures', 'vision', 'photos');
const PUBLIC = path.join(ROOT, 'public');
const OUT = path.join(ROOT, 'vision-report');
const SCRIPT_URL = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js';
const MODEL = 'onnx-community/rtdetr_v2_r18vd-ONNX';

const MIME = {
  '.html': 'text/html',
  '.json': 'application/json',
  '.onnx': 'application/octet-stream',
  '.js': 'application/javascript',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
};

function servePublic() {
  return new Promise((resolve) => {
    const server = http.createServer((request, response) => {
      const urlPath = decodeURIComponent((request.url || '/').split('?')[0]);
      const file = urlPath === '/' ? null : path.join(PUBLIC, urlPath);
      if (!file) {
        response.writeHead(200, { 'Content-Type': 'text/html' });
        response.end('<!doctype html><html><body></body></html>');
        return;
      }
      if (!file.startsWith(PUBLIC) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        response.writeHead(404, { 'Content-Type': 'text/plain' });
        response.end('not found');
        return;
      }
      response.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(response);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

function dataUrl(file) {
  const ext = path.extname(file).toLowerCase();
  const mime = ext === '.png' ? 'image/png' : 'image/jpeg';
  return `data:${mime};base64,${fs.readFileSync(file).toString('base64')}`;
}

const CANDIDATES = [
  { id: 'football-full', file: 'football-match.jpg' },
  { id: 'football-messi', file: 'football-match.jpg', crop: [400, 30, 300, 500] },
  { id: 'football-ball', file: 'football-match.jpg', crop: [85, 420, 140, 110] },
  { id: 'football-runner', file: 'football-match.jpg', crop: [110, 0, 330, 500] },
  { id: 'young-man-full', file: 'young-man-car.jpg' },
  { id: 'young-man-person', file: 'young-man-car.jpg', crop: [320, 70, 560, 1380] },
  { id: 'young-man-car', file: 'young-man-car.jpg', crop: [0, 420, 760, 760] },
  { id: 'ryan-full', file: 'ryan-gosling.jpg' },
  { id: 'ryan-person', file: 'ryan-gosling.jpg', crop: [140, 60, 720, 1440] },
  { id: 'ryan-bag', file: 'ryan-gosling.jpg', crop: [230, 860, 230, 360] },
  { id: 'woman-full', file: 'woman.jpg' },
  { id: 'woman-person', file: 'woman.jpg', crop: [300, 200, 1300, 2200] },
  { id: 'city-full', file: 'city-streets.jpg' },
  { id: 'city-blue-car', file: 'city-streets.jpg', crop: [540, 450, 260, 160] },
  { id: 'city-traffic-light', file: 'city-streets.jpg', crop: [440, 60, 130, 150] },
  { id: 'city-bike', file: 'city-streets.jpg', crop: [430, 600, 260, 180] },
  { id: 'city-courier', file: 'city-streets.jpg', crop: [460, 600, 180, 200] },
  { id: 'airport-full', file: 'airport.jpg' },
  { id: 'airport-worker', file: 'airport.jpg', crop: [190, 230, 80, 90] },
  { id: 'airport-bus', file: 'airport.jpg', crop: [360, 180, 130, 120] },
  { id: 'bottle-full', file: 'bottle.jpg' },
  { id: 'bottle-crop', file: 'bottle.jpg', crop: [70, 20, 380, 1200] },
  { id: 'house-full', file: 'house.jpg' },
  { id: 'cats-full', file: 'cats.jpg' },
];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { server, port } = await servePublic();
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('console', (message) => {
    if (message.type() === 'error') console.log('console:', message.text().slice(0, 300));
  });
  page.on('pageerror', (error) => console.log('pageerror:', error.message.slice(0, 300)));
  const result = { checkedAt: new Date().toISOString(), scriptUrl: SCRIPT_URL, model: MODEL, candidates: [], error: null };
  try {
    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'domcontentloaded' });
    const payload = CANDIDATES.map((candidate) => ({
      id: candidate.id,
      url: dataUrl(path.join(PHOTOS, candidate.file)),
      crop: candidate.crop || null,
    }));
    const run = await page.evaluate(
      async ({ payload, model, scriptUrl }) => {
        let t;
        try {
          t = await import(scriptUrl);
        } catch (error) {
          return { error: `import: ${String(error && error.message ? error.message : error)}`, loadMs: 0, results: [] };
        }
        try {
          t.env.allowRemoteModels = false;
          t.env.allowLocalModels = true;
          t.env.localModelPath = '/models/';
          t.env.backends.onnx.wasm.wasmPaths = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/';
        } catch {}
        const started = performance.now();
        let detector;
        try {
          detector = await t.pipeline('object-detection', model, { dtype: 'q8' });
        } catch (error) {
          return { error: `pipeline: ${String(error && error.message ? error.message : error)}`, loadMs: 0, results: [] };
        }
        const loadMs = Math.round(performance.now() - started);
        const results = [];
        for (const item of payload) {
          try {
            let input = item.url;
            if (item.crop) {
              const img = new Image();
              img.src = item.url;
              await img.decode();
              const [x, y, w, h] = item.crop;
              const canvas = document.createElement('canvas');
              canvas.width = Math.max(64, Math.round(w));
              canvas.height = Math.max(64, Math.round(h));
              const ctx = canvas.getContext('2d');
              ctx.drawImage(img, x, y, w, h, 0, 0, canvas.width, canvas.height);
              input = canvas.toDataURL('image/jpeg', 0.92);
            }
            const t0 = performance.now();
            const out = await detector(input, { threshold: 0.25, percentage: false });
            const ms = Math.round(performance.now() - t0);
            const list = (Array.isArray(out) ? out : []).map((entry) => ({
              label: entry.label,
              score: Number(Number(entry.score || 0).toFixed(3)),
              box: entry.box
                ? {
                    xmin: Math.round(entry.box.xmin),
                    ymin: Math.round(entry.box.ymin),
                    xmax: Math.round(entry.box.xmax),
                    ymax: Math.round(entry.box.ymax),
                  }
                : null,
            }));
            results.push({ id: item.id, ms, detections: list });
          } catch (error) {
            results.push({ id: item.id, error: String(error && error.message ? error.message : error) });
          }
        }
        const memory = performance.memory
          ? Math.round(performance.memory.usedJSHeapSize / (1024 * 1024))
          : null;
        return { error: null, loadMs, results, memoryMb: memory };
      },
      { payload, model: MODEL, scriptUrl: SCRIPT_URL },
    );
    result.loadMs = run.loadMs;
    result.memoryMb = run.memoryMb || null;
    result.error = run.error || null;
    result.results = run.results || [];
    for (const entry of run.results || []) {
      console.log(`PROBE ${entry.id} ${entry.error ? `ERROR ${entry.error}` : `${entry.ms}ms ${JSON.stringify(entry.detections)}`}`);
    }
    console.log(`PROBE loadMs=${result.loadMs} memoryMb=${result.memoryMb} error=${result.error}`);
  } catch (error) {
    result.error = String(error && error.stack ? error.stack : error);
    console.log('PROBE FAILED', result.error.slice(0, 600));
  } finally {
    await Promise.race([browser.close().catch(() => undefined), new Promise((resolve) => setTimeout(resolve, 5000))]);
    server.close();
  }
  fs.writeFileSync(path.join(OUT, 'probe-report.json'), JSON.stringify(result, null, 2));
  process.exit(result.error ? 1 : 0);
})().catch((error) => {
  console.error('PROBE ERROR', error);
  process.exit(1);
});
