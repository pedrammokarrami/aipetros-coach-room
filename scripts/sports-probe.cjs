// Mission 07B diagnostic probe (read-only): prints what the current app
// pipeline and candidate real models actually see on the Sports and Racing
// fixture frames and on the real football photo ball crop. It changes no GT.
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('@playwright/test');

const BASE_URL = (process.env.COACH_URL || 'http://127.0.0.1:4173').replace(/\/+$/, '');
const ROOT = path.join(__dirname, '..');
const REPORT_ROOT = path.join(ROOT, 'vision-report');
const PHOTOS = path.join(ROOT, 'fixtures', 'vision', 'photos');
const SCRIPT_URL = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js';
const MODELS = [
  'onnx-community/rtdetr_v2_r18vd-ONNX',
  'Xenova/yolos-tiny',
  'Xenova/detr-resnet-50',
];

function dataUrl(file, mime) {
  return `data:${mime};base64,${fs.readFileSync(file).toString('base64')}`;
}

async function main() {
  fs.mkdirSync(path.join(REPORT_ROOT, 'probe-07b'), { recursive: true });
  const frameIds = [
    'sports-f1',
    'sports-f2',
    'sports-f3',
    'racing-f1',
    'racing-f2',
    'racing-f3',
  ];
  const frames = frameIds.map((id) => ({
    id,
    url: dataUrl(path.join(REPORT_ROOT, 'frames', `${id}.png`), 'image/png'),
  }));
  const photos = [
    { id: 'football-ball-crop', url: dataUrl(path.join(PHOTOS, 'football-match.jpg'), 'image/jpeg'), crop: [85, 420, 140, 110] },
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
            console.log(`PROBE raw ${model} LOAD-ERROR ${results[results.length - 1].error}`);
            continue;
          }
          const loadMs = Math.round(performance.now() - started);
          const target = { model, loadMs, outputs: [] };
          results.push(target);
          console.log(`PROBE raw ${model} loaded loadMs=${loadMs}`);
          const inputs = [...frames, ...photos];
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
                new Promise((_, reject) => setTimeout(() => reject(new Error('infer timeout 45s')), 45000)),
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
                .slice(0, 18);
              target.outputs.push({ id: item.id, ms, count: Array.isArray(out) ? out.length : 0, list });
              console.log(
                `PROBE raw ${model} ${item.id} ${ms}ms count=${target.outputs[target.outputs.length - 1].count} ${JSON.stringify(list.map((e) => `${e.label}:${e.score}@${e.box ? `${e.box.xmin},${e.box.ymin},${e.box.xmax},${e.box.ymax}` : '-'}`))}`,
              );
            } catch (error) {
              const message = String(error && error.message ? error.message : error);
              target.outputs.push({ id: item.id, error: message });
              console.log(`PROBE raw ${model} ${item.id} ERROR=${message}`);
            }
          }
        }
        const memory = performance.memory
          ? Math.round(performance.memory.usedJSHeapSize / (1024 * 1024))
          : null;
        return { error: null, results, memoryMb: memory };
      },
      { models: MODELS, frames, photos, scriptUrl: SCRIPT_URL },
    );
    console.log(`PROBE raw done error=${raw.error} memoryMb=${raw.memoryMb}`);
    for (const model of raw.results || []) {
      if (model.error) {
        console.log(`PROBE raw ${model.model} ERROR ${model.error}`);
        continue;
      }
      console.log(`PROBE raw ${model.model} loadMs=${model.loadMs}`);
      for (const output of model.outputs || []) {
        if (output.error) {
          console.log(`PROBE raw ${model.model} ${output.id} ERROR=${output.error}`);
          continue;
        }
        console.log(
          `PROBE raw ${model.model} ${output.id} ms=${output.ms} count=${output.count} ${JSON.stringify(
            (output.list || []).map(
              (entry) =>
                `${entry.label}:${entry.score}@${entry.box ? `${entry.box.xmin},${entry.box.ymin},${entry.box.xmax},${entry.box.ymax}` : '-'}`,
            ),
          )}`,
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
