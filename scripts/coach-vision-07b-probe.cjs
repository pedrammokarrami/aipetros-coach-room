// Mission 07B diagnostic probe (read-only): prints what the current pipeline
// and candidate real models actually see on the Sports fixture frames and on
// the real football photo ball crop. It is not a benchmark and changes no GT.
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('@playwright/test');

const BASE_URL = (process.env.COACH_URL || 'http://127.0.0.1:4173').replace(/\/+$/, '');
const ROOT = path.join(__dirname, '..');
const REPORT_ROOT = path.join(ROOT, 'vision-report');
const PHOTOS = path.join(ROOT, 'fixtures', 'vision', 'photos');
const SCRIPT_URL = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js';
const MODELS = ['onnx-community/rtdetr_v2_r18vd-ONNX', 'Xenova/yolos-tiny'];

function dataUrl(file, mime) {
  return `data:${mime};base64,${fs.readFileSync(file).toString('base64')}`;
}

async function runVision(page, ids, threshold, tag) {
  const before = String(
    (await page.locator('[data-testid="vision-frames-json"]').textContent()) || '',
  );
  await page.fill('[data-testid="vision-threshold"]', String(threshold));
  await page.setInputFiles(
    '[data-testid="vision-files"]',
    ids.map((id) => path.join(REPORT_ROOT, 'frames', `${id}.png`)),
  );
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
    { total: ids.length, prev: before },
    { timeout: 300000 },
  );
  const frames = JSON.parse(
    String((await page.locator('[data-testid="vision-frames-json"]').textContent()) || '[]'),
  );
  for (const frame of frames) {
    console.log(
      `PROBE ${tag} FRAME ${frame.name} status=${frame.result.status} raw=${frame.result.rawCount} suppressed=${frame.result.suppressedCount} detections=${frame.result.detections.length}`,
    );
    for (const det of frame.result.detections) {
      console.log(
        `PROBE ${tag} DET frame=${frame.frameIndex} class=${det.className} coco=${det.cocoClass} score=${det.confidence} verified=${det.verified} marker=${det.marker || '-'} track=${det.trackId || '-'} vis=${det.visibility} box=${JSON.stringify(det.box)}`,
      );
    }
    console.log(
      `PROBE ${tag} DECISION frame=${frame.frameIndex} rules=${JSON.stringify(frame.decision.ruleIds)} action=${JSON.stringify(frame.decision.action)} conflicts=${JSON.stringify((frame.after.conflicts || []).map((c) => c.key))}`,
    );
  }
}

async function main() {
  fs.mkdirSync(path.join(REPORT_ROOT, 'probe-07b'), { recursive: true });
  const sportsFrames = ['sports-f1', 'sports-f2', 'sports-f3'].map((id) => ({
    id,
    url: dataUrl(path.join(REPORT_ROOT, 'frames', `${id}.png`), 'image/png'),
  }));
  const rawPhotos = [
    {
      id: 'football-full',
      url: dataUrl(path.join(PHOTOS, 'football-match.jpg'), 'image/jpeg'),
    },
    {
      id: 'football-ball-crop',
      url: dataUrl(path.join(PHOTOS, 'football-match.jpg'), 'image/jpeg'),
      crop: [85, 420, 140, 110],
    },
  ];
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', (error) => console.log('PROBE pageerror', error.message.slice(0, 300)));
    page.on('console', (message) => {
      if (message.type() === 'error') console.log('PROBE console', message.text().slice(0, 300));
    });
    await page.goto(`${BASE_URL}/?vision=1`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForSelector('[data-testid="vision-lab"]', { timeout: 30000 });
    await runVision(page, ['sports-f1', 'sports-f2', 'sports-f3'], 0.35, 'app35');
    await runVision(page, ['sports-f1', 'sports-f2', 'sports-f3'], 0.05, 'app05');

    const raw = await page.evaluate(
      async ({ models, frames, photos, scriptUrl }) => {
        let t;
        try {
          t = await import(scriptUrl);
        } catch (error) {
          return { error: `import: ${String(error && error.message ? error.message : error)}`, results: [] };
        }
        try {
          t.env.allowRemoteModels = false;
          t.env.allowLocalModels = true;
          t.env.localModelPath = '/models/';
          t.env.backends.onnx.wasm.wasmPaths =
            'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/';
        } catch {}
        const loadImage = (src) =>
          new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = () => reject(new Error('image failed'));
            img.src = src;
          });
        const results = [];
        for (const model of models) {
          let detector;
          const started = performance.now();
          try {
            detector = await Promise.race([
              t.pipeline('object-detection', model, { dtype: 'q8' }),
              new Promise((_, reject) => setTimeout(() => reject(new Error('load timeout 90s')), 90000)),
            ]);
          } catch (error) {
            results.push({
              model,
              error: String(error && error.message ? error.message : error),
            });
            continue;
          }
          const loadMs = Math.round(performance.now() - started);
          results.push({ model, loadMs, outputs: [] });
          const target = results[results.length - 1];
          const inputs = [
            ...frames.map((frame) => ({ id: frame.id, url: frame.url, crop: null })),
            ...photos,
          ];
          for (const item of inputs) {
            try {
              let input = item.url;
              if (item.crop) {
                const img = await loadImage(item.url);
                const [x, y, w, h] = item.crop;
                const canvas = document.createElement('canvas');
                canvas.width = Math.max(64, Math.round(w));
                canvas.height = Math.max(64, Math.round(h));
                canvas.getContext('2d').drawImage(img, x, y, w, h, 0, 0, canvas.width, canvas.height);
                input = canvas.toDataURL('image/jpeg', 0.92);
              }
              const t0 = performance.now();
              const out = await Promise.race([
                detector(input, { threshold: 0.01, percentage: false }),
                new Promise((_, reject) => setTimeout(() => reject(new Error('infer timeout 60s')), 60000)),
              ]);
              const ms = Math.round(performance.now() - t0);
              const list = (Array.isArray(out) ? out : [])
                .map((entry) => ({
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
                }))
                .sort((a, b) => b.score - a.score)
                .slice(0, 25);
              target.outputs.push({ id: item.id, ms, count: Array.isArray(out) ? out.length : 0, list });
            } catch (error) {
              target.outputs.push({
                id: item.id,
                error: String(error && error.message ? error.message : error),
              });
            }
          }
        }
        const memory = performance.memory
          ? Math.round(performance.memory.usedJSHeapSize / (1024 * 1024))
          : null;
        return { error: null, results, memoryMb: memory };
      },
      { models: MODELS, frames: sportsFrames, photos: rawPhotos, scriptUrl: SCRIPT_URL },
    );
    console.log(`PROBE raw error=${raw.error} memoryMb=${raw.memoryMb}`);
    for (const model of raw.results || []) {
      if (model.error) {
        console.log(`PROBE raw model=${model.model} ERROR=${model.error}`);
        continue;
      }
      console.log(`PROBE raw model=${model.model} loadMs=${model.loadMs}`);
      for (const output of model.outputs || []) {
        if (output.error) {
          console.log(`PROBE raw ${model.model} ${output.id} ERROR=${output.error}`);
          continue;
        }
        console.log(
          `PROBE raw ${model.model} ${output.id} ${output.ms}ms count=${output.count} top=${JSON.stringify(output.list)}`,
        );
      }
    }
    fs.writeFileSync(
      path.join(REPORT_ROOT, 'probe-07b', 'probe-07b.json'),
      JSON.stringify(raw, null, 2),
    );
  } finally {
    await Promise.race([
      browser.close().catch(() => undefined),
      new Promise((resolve) => setTimeout(resolve, 6000)),
    ]);
  }
}

main().catch((error) => {
  console.log('PROBE 07B ERROR', String(error && error.stack ? error.stack : error).slice(0, 600));
});
