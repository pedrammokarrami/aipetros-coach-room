// Mission 07B — new fixtures for the Sports motion/tactical events.
//
// Only ONE new sequence (3 frames, 1280×720) is added, because the original
// Sports fixture has a static ball and therefore cannot test ball movement,
// possession candidates or a scoring candidate across frames.
//
// Source & license (same as the Mission 06 fixtures, recorded again here):
// the pixels are crops of the public sample photos already in
// fixtures/vision/photos (Xenova/transformers.js-docs dataset, licence
// unclear → limitation; the bottle photo used in Mission 06 is not used
// here). They are authored composites with solid HUD rings (green player,
// blue teammate, yellow objective/ball) and plain HUD text, not commercial
// game screenshots. The Ground Truth below is authored in this file BEFORE
// any model runs (annotation methodology: the placed rectangles, ring
// colours, expected classes, expected measured changes and expected event
// kinds are written from the layout, never from a model run). The original
// fixtures and their Ground Truth are untouched.
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('@playwright/test');

const ROOT = path.join(__dirname, '..');
const PHOTOS = path.join(ROOT, 'fixtures', 'vision', 'photos');
const OUT = path.join(ROOT, 'vision-report', '07b');
const FRAMES = path.join(OUT, 'frames');
const WIDTH = 1280;
const HEIGHT = 720;
const RING = 34;
const GAP = 12;

const PERSON_A = { photo: 'city-streets.jpg', crop: [486, 600, 67, 132] };
const PERSON_B = { photo: 'city-streets.jpg', crop: [489, 600, 64, 132] };
const BALL = { photo: 'football-match.jpg', crop: [85, 420, 140, 110] };

function subject(trackKey, gameClass, cocoClasses, source, rect, ring) {
  return { trackKey, gameClass, cocoClasses, photo: source.photo, crop: source.crop, rect, ring };
}

function frames() {
  return [
    {
      id: 'sports-motion-f1',
      filename: 'sports-motion-f1.png',
      background: '#0a1810',
      accent: '#22c55e',
      title: 'FC 27',
      objective: 'GOAL 1 - 0',
      timer: '72:14',
      health: 'STAMINA 80',
      ammo: 'SHOTS 6',
      extra: 'FORMATION 4-3-3',
      subjects: [
        subject('player', 'player', ['person'], PERSON_A, [980, 150, 200, 394], 'green'),
        subject('teammate', 'teammate', ['person'], PERSON_B, [720, 150, 200, 394], 'blue'),
        subject('objective', 'objective', ['sports ball'], BALL, [300, 470, 200, 158], 'yellow'),
      ],
      absentUnknowns: ['weapons', 'vehicles'],
      expectedRules: [],
      expectedKeywords: ['goal 1 - 0'],
      expectedChanges: [],
      expectedEventKinds: [],
      sceneChange: false,
    },
    {
      id: 'sports-motion-f2',
      filename: 'sports-motion-f2.png',
      background: '#0a1810',
      accent: '#22c55e',
      title: 'FC 27',
      objective: 'GOAL 1 - 0',
      timer: '71:58',
      health: 'STAMINA 78',
      ammo: 'SHOTS 7',
      extra: 'FORMATION 4-3-3',
      subjects: [
        subject('player', 'player', ['person'], PERSON_A, [980, 150, 200, 394], 'green'),
        subject('teammate', 'teammate', ['person'], PERSON_B, [640, 150, 200, 394], 'blue'),
        subject('objective', 'objective', ['sports ball'], BALL, [120, 470, 200, 158], 'yellow'),
      ],
      absentUnknowns: ['weapons', 'vehicles'],
      expectedRules: [],
      expectedKeywords: ['goal 1 - 0'],
      expectedChanges: [
        { subject: 'teammate', kinds: ['moved'] },
        { subject: 'objective', kinds: ['moved'] },
      ],
      expectedEventKinds: ['ball_moved', 'teammate_moved'],
      sceneChange: false,
    },
    {
      id: 'sports-motion-f3',
      filename: 'sports-motion-f3.png',
      background: '#0a1810',
      accent: '#22c55e',
      title: 'FC 27',
      objective: 'GOAL 1 - 0',
      timer: '71:41',
      health: 'STAMINA 76',
      ammo: 'SHOTS 8',
      extra: 'FORMATION 4-3-3',
      subjects: [
        subject('player', 'player', ['person'], PERSON_A, [980, 150, 200, 394], 'green'),
        subject('teammate', 'teammate', ['person'], PERSON_B, [640, 150, 200, 394], 'blue'),
        subject('objective', 'objective', ['sports ball'], BALL, [20, 470, 200, 158], 'yellow'),
      ],
      absentUnknowns: ['weapons', 'vehicles'],
      expectedRules: [],
      expectedKeywords: ['goal 1 - 0'],
      expectedChanges: [{ subject: 'objective', kinds: ['moved'] }],
      expectedEventKinds: ['ball_moved', 'scoring_candidate'],
      sceneChange: false,
    },
  ];
}

function normalizeRect(rect) {
  return {
    x: Number((rect[0] / WIDTH).toFixed(4)),
    y: Number((rect[1] / HEIGHT).toFixed(4)),
    w: Number((rect[2] / WIDTH).toFixed(4)),
    h: Number((rect[3] / HEIGHT).toFixed(4)),
  };
}

function dataUrl(file) {
  const ext = path.extname(file).toLowerCase();
  const mime = ext === '.png' ? 'image/png' : 'image/jpeg';
  return `data:${mime};base64,${fs.readFileSync(file).toString('base64')}`;
}

async function main() {
  fs.mkdirSync(FRAMES, { recursive: true });
  const list = frames();
  const photoNames = new Set();
  for (const frame of list) for (const entry of frame.subjects) photoNames.add(entry.photo);
  const photos = {};
  for (const name of photoNames) photos[name] = dataUrl(path.join(PHOTOS, name));

  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT } });
  try {
    await page.setContent('<!doctype html><html><body></body></html>');
    for (const frame of list) {
      const spec = {
        width: WIDTH,
        height: HEIGHT,
        ring: RING,
        gap: GAP,
        background: frame.background,
        accent: frame.accent,
        title: frame.title,
        objective: frame.objective,
        timer: frame.timer,
        health: frame.health,
        ammo: frame.ammo,
        extra: frame.extra,
        subjects: frame.subjects.map((entry) => ({
          rect: entry.rect,
          crop: entry.crop,
          photo: entry.photo,
          ring: entry.ring,
        })),
      };
      const url = await page.evaluate(
        async ({ spec, photos }) => {
          const ringHex = {
            green: '#22c55e',
            blue: '#3b82f6',
            red: '#ef4444',
            cyan: '#06b6d4',
            orange: '#f97316',
            yellow: '#eab308',
          };
          const load = (src) =>
            new Promise((resolve, reject) => {
              const image = new Image();
              image.onload = () => resolve(image);
              image.onerror = () => reject(new Error('photo failed'));
              image.src = src;
            });
          const images = {};
          for (const [name, src] of Object.entries(photos)) images[name] = await load(src);
          const canvas = document.createElement('canvas');
          canvas.width = spec.width;
          canvas.height = spec.height;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = spec.background;
          ctx.fillRect(0, 0, spec.width, spec.height);
          for (const entry of spec.subjects) {
            const [x, y, w, h] = entry.rect;
            const [cx, cy, cw, ch] = entry.crop;
            const tile = document.createElement('canvas');
            tile.width = w;
            tile.height = h;
            tile.getContext('2d').drawImage(images[entry.photo], cx, cy, cw, ch, 0, 0, w, h);
            const ring = ringHex[entry.ring];
            if (ring) {
              ctx.fillStyle = ring;
              ctx.fillRect(
                x - spec.gap - spec.ring,
                y - spec.gap - spec.ring,
                w + 2 * (spec.gap + spec.ring),
                h + 2 * (spec.gap + spec.ring),
              );
            }
            ctx.fillStyle = '#0a1018';
            ctx.fillRect(x - spec.gap, y - spec.gap, w + 2 * spec.gap, h + 2 * spec.gap);
            ctx.drawImage(tile, x, y);
          }
          ctx.textBaseline = 'top';
          ctx.shadowColor = 'rgba(0,0,0,0.9)';
          ctx.shadowBlur = 6;
          ctx.shadowOffsetY = 2;
          const text = (value, x, y, size, color, align) => {
            if (!value) return;
            ctx.font = `900 ${size}px Arial, sans-serif`;
            ctx.fillStyle = color;
            ctx.textAlign = align;
            ctx.fillText(value, x, y);
          };
          text(spec.title, 640, 8, 46, '#ffffff', 'center');
          text(spec.timer, 1262, 16, 32, '#fbbf24', 'right');
          text(spec.objective, 640, 62, 36, spec.accent, 'center');
          text(spec.health, 18, 664, 38, '#fecaca', 'left');
          text(spec.ammo, 1262, 664, 38, '#bae6fd', 'right');
          if (spec.extra) text(spec.extra, 640, 666, 36, '#f8fafc', 'center');
          ctx.shadowBlur = 0;
          return canvas.toDataURL('image/png');
        },
        { spec, photos },
      );
      const base64 = String(url).replace(/^data:image\/png;base64,/, '');
      fs.writeFileSync(path.join(FRAMES, frame.filename), Buffer.from(base64, 'base64'));
      console.log(
        `FRAME ${frame.id} ${frame.subjects.map((entry) => `${entry.gameClass}@${entry.rect.join(',')}`).join(' ')}`,
      );
    }
  } finally {
    await Promise.race([
      browser.close().catch(() => undefined),
      new Promise((resolve) => setTimeout(resolve, 5000)),
    ]);
  }
  const truth = {
    generatedAt: new Date().toISOString(),
    authoredBeforeModelRun: true,
    source: 'crops of fixtures/vision/photos (Xenova/transformers.js-docs dataset, licence unclear → limitation)',
    methodology:
      'Authored composite frames: placed rectangles, solid HUD ring colours (green player, blue teammate, yellow ball/objective) and plain HUD text; the Ground Truth below is written from the layout before any model run, never from model output. Original Mission 06 fixtures and Ground Truth are untouched.',
    frames: list.map((frame) => ({
      id: frame.id,
      genre: 'sports',
      profile: 'sports',
      file: `frames/${frame.filename}`,
      width: WIDTH,
      height: HEIGHT,
      subjects: frame.subjects.map((entry) => ({
        id: `${frame.id}:${entry.trackKey}`,
        trackKey: entry.trackKey,
        gameClass: entry.gameClass,
        cocoClasses: entry.cocoClasses,
        rect: normalizeRect(entry.rect),
        ring: entry.ring,
      })),
      absentUnknowns: frame.absentUnknowns,
      expectedRules: frame.expectedRules,
      expectedKeywords: frame.expectedKeywords,
      expectedChanges: frame.expectedChanges,
      expectedEventKinds: frame.expectedEventKinds,
      sceneChange: frame.sceneChange,
    })),
  };
  fs.writeFileSync(path.join(OUT, 'ground-truth-07b.json'), JSON.stringify(truth, null, 2));
  console.log(`GROUND TRUTH 07B ${truth.frames.length} frames written before any model run`);
}

main().catch((error) => {
  console.error('FIXTURE 07B ERROR', error);
  process.exit(1);
});
