// Generates the vision fixture frames (1280×720 PNG) from real public photos
// and writes the independent ground truth BEFORE any model runs.
//
// Every frame is an authored composite: real photos (fixtures/vision/photos)
// are cropped tightly around a subject, placed at a known rectangle with a
// solid HUD ring border (green player, blue teammate, red enemy, cyan health
// item, orange ammo pickup, yellow objective) and HUD text drawn as plain
// bold words. The ring is a visual cue authored by this fixture, not a claim
// about any real game; the photos are not commercial game screenshots.
//
// Ground truth lists the placed subjects (game class, COCO class, rectangle),
// the classes that are absent (and must stay unknown), the expected changes
// across frames, the expected OCR/vision conflict and the expected decision
// rule ids and words. The model is not invoked here.
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('@playwright/test');

const ROOT = path.join(__dirname, '..');
const PHOTOS = path.join(ROOT, 'fixtures', 'vision', 'photos');
const OUT = path.join(ROOT, 'vision-report');
const FRAMES = path.join(OUT, 'frames');
const WIDTH = 1280;
const HEIGHT = 720;
const RING = 34;
const GAP = 12;

const PERSON_A = { photo: 'city-streets.jpg', crop: [486, 600, 67, 132] };
const PERSON_B = { photo: 'city-streets.jpg', crop: [489, 600, 64, 132] };
const CAR = { photo: 'city-streets.jpg', crop: [559, 473, 241, 125] };
const BUS = { photo: 'airport.jpg', crop: [374, 196, 82, 71] };
const BOTTLE = { photo: 'bottle.jpg', crop: [93, 43, 335, 1153] };
const CAT = { photo: 'cats.jpg', crop: [11, 57, 306, 414] };
const BALL = { photo: 'football-match.jpg', crop: [85, 420, 140, 110] };

function subject(trackKey, gameClass, cocoClasses, source, rect, ring) {
  return { trackKey, gameClass, cocoClasses, photo: source.photo, crop: source.crop, rect, ring };
}

function frames() {
  const fpsHud = { accent: '#ff4655', background: '#0a1018' };
  const racingHud = { accent: '#38bdf8', background: '#0b1220' };
  const rpgHud = { accent: '#d9b45e', background: '#12100b' };
  const sportsHud = { accent: '#22c55e', background: '#0a1810' };
  const strategyHud = { accent: '#c23c2a', background: '#1a0f0c' };
  const survivalHud = { accent: '#7bd94a', background: '#11170d' };
  return [
    // FPS: player, enemy, health item; HUD says two enemies while vision sees one.
    {
      id: 'fps-f1', genre: 'fps', filename: 'fps-f1.png',
      ...fpsHud, title: 'VALORANT', objective: 'SPIKE PLANTED', timer: '1:45',
      enemies: 'ENEMIES 5', health: 'HEALTH 100', ammo: 'AMMO 30 / 90',
      subjects: [
        subject('player', 'player', ['person'], PERSON_A, [60, 170, 240, 470], 'green'),
        subject('enemy', 'enemy', ['person'], PERSON_B, [900, 170, 240, 470], 'red'),
        subject('health', 'health-item', ['bottle'], BOTTLE, [580, 170, 136, 470], 'cyan'),
      ],
      absentUnknowns: ['weapons', 'vehicles', 'environment'],
      expectedRules: ['vision-enemy-close', 'vision-health-item'],
      expectedKeywords: ['enemy', 'health item'],
      expectedChanges: [],
      conflict: { key: 'visibleEnemies', ocr: '5 enemies', vision: 1 },
      sceneChange: false,
    },
    {
      id: 'fps-f2', genre: 'fps', filename: 'fps-f2.png',
      ...fpsHud, title: 'VALORANT', objective: 'SPIKE PLANTED', timer: '1:32',
      health: 'HEALTH 78', ammo: 'AMMO 18 / 90',
      subjects: [
        subject('player', 'player', ['person'], PERSON_A, [60, 170, 240, 470], 'green'),
        subject('enemy', 'enemy', ['person'], PERSON_B, [760, 170, 240, 470], 'red'),
      ],
      absentUnknowns: ['weapons', 'vehicles', 'environment'],
      expectedRules: ['vision-enemy-close'],
      expectedKeywords: ['enemy'],
      expectedChanges: [{ subject: 'enemy', kinds: ['moved'] }],
      conflict: null,
      sceneChange: false,
    },
    {
      id: 'fps-f3', genre: 'fps', filename: 'fps-f3.png',
      ...fpsHud, title: 'VALORANT', objective: 'SPIKE PLANTED', timer: '0:40',
      health: 'HEALTH 22', ammo: 'AMMO 4 / 90',
      subjects: [
        subject('player', 'player', ['person'], PERSON_A, [60, 170, 240, 470], 'green'),
        subject('health', 'health-item', ['bottle'], BOTTLE, [580, 170, 136, 470], 'cyan'),
      ],
      absentUnknowns: ['weapons', 'vehicles', 'environment'],
      expectedRules: ['vision-enemy-exited', 'vision-health-item'],
      expectedKeywords: ['health item', 'enemy'],
      expectedChanges: [{ subject: 'enemy', kinds: ['occluded', 'disappeared', 'exited'] }],
      conflict: null,
      sceneChange: false,
    },
    // Racing: vehicle detection and movement.
    {
      id: 'racing-f1', genre: 'racing', filename: 'racing-f1.png',
      ...racingHud, title: 'Gran Turismo 7', objective: 'LAP 3 / 5 POSITION 2', timer: '1:45',
      health: 'KM/H 182', ammo: 'FUEL 62%',
      subjects: [
        subject('car', 'vehicle', ['car'], CAR, [60, 300, 360, 187], 'none'),
        subject('bus', 'vehicle', ['bus'], BUS, [850, 240, 300, 260], 'none'),
      ],
      absentUnknowns: ['weapons', 'player'],
      expectedRules: ['vision-vehicle'],
      expectedKeywords: ['vehicle'],
      expectedChanges: [],
      conflict: null,
      sceneChange: false,
    },
    {
      id: 'racing-f2', genre: 'racing', filename: 'racing-f2.png',
      ...racingHud, title: 'Gran Turismo 7', objective: 'LAP 3 / 5 POSITION 2', timer: '1:32',
      health: 'KM/H 176', ammo: 'FUEL 55%',
      subjects: [
        subject('car', 'vehicle', ['car'], CAR, [200, 300, 360, 187], 'none'),
      ],
      absentUnknowns: ['weapons', 'player'],
      expectedRules: ['vision-vehicle'],
      expectedKeywords: ['vehicle'],
      expectedChanges: [{ subject: 'vehicle', kinds: ['moved'] }],
      conflict: null,
      sceneChange: false,
    },
    {
      id: 'racing-f3', genre: 'racing', filename: 'racing-f3.png',
      ...racingHud, title: 'Gran Turismo 7', objective: 'LAP 4 / 5 POSITION 1', timer: '1:10',
      health: 'KM/H 190', ammo: 'FUEL 41%',
      subjects: [
        subject('bus', 'vehicle', ['bus'], BUS, [850, 240, 300, 260], 'none'),
      ],
      absentUnknowns: ['weapons', 'player'],
      expectedRules: ['vision-vehicle'],
      expectedKeywords: ['vehicle'],
      expectedChanges: [{ subject: 'vehicle', kinds: ['occluded', 'disappeared', 'exited'] }],
      conflict: null,
      sceneChange: false,
    },
    // RPG: player, health item, environment object.
    {
      id: 'rpg-f1', genre: 'rpg', filename: 'rpg-f1.png',
      ...rpgHud, title: 'Elden Ring', objective: 'DEFEAT THE BOSS', timer: '1:45',
      health: 'HP 340', ammo: 'FLASK 3', extra: 'FP 120',
      subjects: [
        subject('player', 'player', ['person'], PERSON_A, [60, 170, 240, 470], 'green'),
        subject('health', 'health-item', ['bottle'], BOTTLE, [580, 170, 136, 470], 'cyan'),
        subject('cat', 'environment-object', ['cat'], CAT, [940, 220, 250, 338], 'none'),
      ],
      absentUnknowns: ['weapons', 'vehicles'],
      expectedRules: ['vision-health-item'],
      expectedKeywords: ['health item', 'defeat the boss'],
      expectedChanges: [],
      conflict: null,
      sceneChange: false,
    },
    {
      id: 'rpg-f2', genre: 'rpg', filename: 'rpg-f2.png',
      ...rpgHud, title: 'Elden Ring', objective: 'DEFEAT THE BOSS', timer: '1:30',
      health: 'HP 290', ammo: 'FLASK 2', extra: 'FP 96',
      subjects: [
        subject('player', 'player', ['person'], PERSON_A, [60, 170, 240, 470], 'green'),
        subject('cat', 'environment-object', ['cat'], CAT, [850, 220, 250, 338], 'none'),
      ],
      absentUnknowns: ['weapons', 'vehicles'],
      expectedRules: [],
      expectedKeywords: ['defeat the boss'],
      expectedChanges: [{ subject: 'environment', kinds: ['moved'] }],
      conflict: null,
      sceneChange: false,
    },
    {
      id: 'rpg-f3', genre: 'rpg', filename: 'rpg-f3.png',
      ...rpgHud, title: 'Elden Ring', objective: 'DEFEAT THE BOSS', timer: '1:12',
      health: 'HP 210', ammo: 'FLASK 1', extra: 'FP 64',
      subjects: [
        subject('player', 'player', ['person'], PERSON_A, [60, 170, 240, 470], 'green'),
        subject('health', 'health-item', ['bottle'], BOTTLE, [580, 170, 136, 470], 'cyan'),
      ],
      absentUnknowns: ['weapons', 'vehicles'],
      expectedRules: ['vision-health-item'],
      expectedKeywords: ['health item', 'defeat the boss'],
      expectedChanges: [{ subject: 'environment', kinds: ['occluded', 'disappeared', 'exited'] }],
      conflict: null,
      sceneChange: false,
    },
    // Sports: player, teammate, objective (sports ball with a yellow ring).
    {
      id: 'sports-f1', genre: 'sports', filename: 'sports-f1.png',
      ...sportsHud, title: 'FC 27', objective: 'GOAL 1 - 0', timer: '72:14',
      health: 'STAMINA 80', ammo: 'SHOTS 6', extra: 'FORMATION 4-3-3',
      subjects: [
        subject('player', 'player', ['person'], PERSON_A, [60, 170, 240, 470], 'green'),
        subject('teammate', 'teammate', ['person'], PERSON_B, [900, 170, 240, 470], 'blue'),
        subject('objective', 'objective', ['sports ball'], BALL, [480, 300, 300, 236], 'yellow'),
      ],
      absentUnknowns: ['weapons', 'vehicles'],
      expectedRules: [],
      expectedKeywords: ['goal 1 - 0'],
      expectedChanges: [],
      conflict: null,
      sceneChange: false,
    },
    {
      id: 'sports-f2', genre: 'sports', filename: 'sports-f2.png',
      ...sportsHud, title: 'FC 27', objective: 'GOAL 1 - 0', timer: '71:02',
      health: 'STAMINA 66', ammo: 'SHOTS 8', extra: 'FORMATION 4-3-3',
      subjects: [
        subject('player', 'player', ['person'], PERSON_A, [60, 170, 240, 470], 'green'),
        subject('teammate', 'teammate', ['person'], PERSON_B, [760, 170, 240, 470], 'blue'),
        subject('objective', 'objective', ['sports ball'], BALL, [480, 300, 300, 236], 'yellow'),
      ],
      absentUnknowns: ['weapons', 'vehicles'],
      expectedRules: [],
      expectedKeywords: ['goal 1 - 0'],
      expectedChanges: [{ subject: 'teammate', kinds: ['moved'] }],
      conflict: null,
      sceneChange: false,
    },
    {
      id: 'sports-f3', genre: 'sports', filename: 'sports-f3.png',
      ...sportsHud, title: 'FC 27', objective: 'GOAL 1 - 0', timer: '69:48',
      health: 'STAMINA 54', ammo: 'SHOTS 11', extra: 'FORMATION 4-4-2',
      subjects: [
        subject('player', 'player', ['person'], PERSON_A, [60, 170, 240, 470], 'green'),
        subject('objective', 'objective', ['sports ball'], BALL, [480, 300, 300, 236], 'yellow'),
      ],
      absentUnknowns: ['weapons', 'vehicles'],
      expectedRules: [],
      expectedKeywords: ['goal 1 - 0'],
      expectedChanges: [{ subject: 'teammate', kinds: ['occluded', 'disappeared', 'exited'] }],
      conflict: null,
      sceneChange: false,
    },
    // Strategy: two enemies close, then one moves, then none are detected.
    {
      id: 'strategy-f1', genre: 'strategy', filename: 'strategy-f1.png',
      ...strategyHud, title: 'Dota 2', objective: 'DESTROY THE ANCIENT', timer: '3:20',
      health: 'GOLD 1240', ammo: 'LEVEL 12',
      subjects: [
        subject('player', 'player', ['person'], PERSON_A, [50, 180, 220, 432], 'green'),
        subject('enemy1', 'enemy', ['person'], PERSON_B, [420, 180, 200, 394], 'red'),
        subject('enemy2', 'enemy', ['person'], PERSON_A, [760, 180, 200, 394], 'red'),
      ],
      absentUnknowns: ['weapons', 'vehicles'],
      expectedRules: ['vision-enemy-close'],
      expectedKeywords: ['2 enemies'],
      expectedChanges: [],
      conflict: null,
      sceneChange: false,
    },
    {
      id: 'strategy-f2', genre: 'strategy', filename: 'strategy-f2.png',
      ...strategyHud, title: 'Dota 2', objective: 'DESTROY THE ANCIENT', timer: '3:02',
      health: 'GOLD 1380', ammo: 'LEVEL 13',
      subjects: [
        subject('player', 'player', ['person'], PERSON_A, [50, 180, 220, 432], 'green'),
        subject('enemy1', 'enemy', ['person'], PERSON_B, [560, 180, 200, 394], 'red'),
      ],
      absentUnknowns: ['weapons', 'vehicles'],
      expectedRules: ['vision-enemy-close'],
      expectedKeywords: ['enemy'],
      expectedChanges: [{ subject: 'enemy', kinds: ['moved'] }],
      conflict: null,
      sceneChange: false,
    },
    {
      id: 'strategy-f3', genre: 'strategy', filename: 'strategy-f3.png',
      ...strategyHud, title: 'Dota 2', objective: 'DESTROY THE ANCIENT', timer: '2:44',
      health: 'GOLD 1520', ammo: 'LEVEL 14',
      subjects: [
        subject('player', 'player', ['person'], PERSON_A, [50, 180, 220, 432], 'green'),
      ],
      absentUnknowns: ['weapons', 'vehicles'],
      expectedRules: [],
      expectedKeywords: ['destroy the ancient'],
      expectedChanges: [{ subject: 'enemy', kinds: ['occluded', 'disappeared', 'exited'] }],
      conflict: null,
      sceneChange: false,
    },
    // Survival: enemy at night, then a health item; environment object gone.
    {
      id: 'survival-f1', genre: 'survival', filename: 'survival-f1.png',
      ...survivalHud, title: 'Minecraft', objective: 'BUILD SHELTER', timer: '1:45',
      health: 'HEALTH 20', ammo: 'HUNGER 6', extra: 'DAY 3',
      subjects: [
        subject('player', 'player', ['person'], PERSON_A, [60, 170, 240, 470], 'green'),
        subject('enemy', 'enemy', ['person'], PERSON_B, [900, 170, 240, 470], 'red'),
        subject('cat', 'environment-object', ['cat'], CAT, [560, 220, 220, 298], 'none'),
      ],
      absentUnknowns: ['weapons', 'vehicles'],
      expectedRules: ['vision-enemy-close'],
      expectedKeywords: ['enemy'],
      expectedChanges: [],
      conflict: null,
      sceneChange: false,
    },
    {
      id: 'survival-f2', genre: 'survival', filename: 'survival-f2.png',
      ...survivalHud, title: 'Minecraft', objective: 'BUILD SHELTER', timer: '1:30',
      health: 'HEALTH 16', ammo: 'HUNGER 5', extra: 'DAY 3',
      subjects: [
        subject('player', 'player', ['person'], PERSON_A, [60, 170, 240, 470], 'green'),
        subject('enemy', 'enemy', ['person'], PERSON_B, [760, 170, 240, 470], 'red'),
        subject('cat', 'environment-object', ['cat'], CAT, [560, 220, 220, 298], 'none'),
      ],
      absentUnknowns: ['weapons', 'vehicles'],
      expectedRules: ['vision-enemy-close'],
      expectedKeywords: ['enemy'],
      expectedChanges: [{ subject: 'enemy', kinds: ['moved'] }],
      conflict: null,
      sceneChange: false,
    },
    {
      id: 'survival-f3', genre: 'survival', filename: 'survival-f3.png',
      ...survivalHud, title: 'Minecraft', objective: 'BUILD SHELTER', timer: '1:12',
      health: 'HEALTH 12', ammo: 'HUNGER 3', extra: 'DAY 4',
      subjects: [
        subject('player', 'player', ['person'], PERSON_A, [60, 170, 240, 470], 'green'),
        subject('health', 'health-item', ['bottle'], BOTTLE, [580, 170, 136, 470], 'cyan'),
      ],
      absentUnknowns: ['weapons', 'vehicles'],
      expectedRules: ['vision-health-item', 'vision-enemy-exited'],
      expectedKeywords: ['health item', 'enemy'],
      expectedChanges: [
        { subject: 'enemy', kinds: ['occluded', 'disappeared', 'exited'] },
        { subject: 'environment', kinds: ['occluded', 'disappeared', 'exited'] },
      ],
      conflict: null,
      sceneChange: false,
    },
    // Scene change: the same objects with a completely different background.
    {
      id: 'scene-f1', genre: 'scene', filename: 'scene-f1.png',
      ...fpsHud, title: 'VALORANT', objective: 'SPIKE PLANTED', timer: '1:00',
      health: 'HEALTH 100', ammo: 'AMMO 30 / 90',
      subjects: [
        subject('player', 'player', ['person'], PERSON_A, [60, 170, 240, 470], 'green'),
      ],
      absentUnknowns: ['weapons', 'vehicles', 'environment'],
      expectedRules: [],
      expectedKeywords: ['spike planted'],
      expectedChanges: [],
      conflict: null,
      sceneChange: false,
    },
    {
      id: 'scene-f2', genre: 'scene', filename: 'scene-f2.png',
      accent: '#ff4655', background: '#c9ced6', title: 'VALORANT', objective: 'SPIKE PLANTED',
      timer: '0:58', health: 'HEALTH 100', ammo: 'AMMO 30 / 90',
      subjects: [
        subject('player', 'player', ['person'], PERSON_A, [60, 170, 240, 470], 'green'),
      ],
      absentUnknowns: ['weapons', 'vehicles', 'environment'],
      expectedRules: [],
      expectedKeywords: ['scene'],
      expectedChanges: [{ subject: 'scene', kinds: ['environment-change'] }],
      conflict: null,
      sceneChange: true,
    },
    // Low-confidence scenario: a car photo that also yields weak detections.
    {
      id: 'lowconfidence-f1', genre: 'lowconfidence', filename: 'lowconfidence-f1.png',
      ...racingHud, title: 'Gran Turismo 7', objective: 'LAP 3 / 5 POSITION 2', timer: '1:45',
      health: 'KM/H 182', ammo: 'FUEL 62%',
      subjects: [
        subject('car', 'vehicle', ['car'], CAR, [60, 300, 360, 187], 'none'),
      ],
      absentUnknowns: ['weapons', 'player'],
      expectedRules: ['vision-vehicle'],
      expectedKeywords: ['vehicle'],
      expectedChanges: [],
      conflict: null,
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

function groundTruth(list) {
  return {
    generatedAt: new Date().toISOString(),
    authoredBeforeModelRun: true,
    note: 'Independent ground truth: subjects placed by the fixture generator, before the detector runs. Ring colours and HUD text are authored cues, not claims about a real game; photos are public sample images.',
    frames: list.map((frame) => ({
      id: frame.id,
      genre: frame.genre,
      file: `frames/${frame.filename}`,
      width: WIDTH,
      height: HEIGHT,
      background: frame.background,
      hud: {
        title: frame.title,
        objective: frame.objective,
        timer: frame.timer,
        enemies: frame.enemies || '',
        health: frame.health,
        ammo: frame.ammo,
        extra: frame.extra || '',
      },
      subjects: frame.subjects.map((entry) => ({
        id: `${frame.id}:${entry.trackKey}`,
        trackKey: entry.trackKey,
        gameClass: entry.gameClass,
        cocoClasses: entry.cocoClasses,
        rect: normalizeRect(entry.rect),
        ring: entry.ring,
        photo: entry.photo,
        crop: entry.crop,
      })),
      absentUnknowns: frame.absentUnknowns,
      expectedRules: frame.expectedRules,
      expectedKeywords: frame.expectedKeywords,
      expectedChanges: frame.expectedChanges,
      conflict: frame.conflict,
      sceneChange: frame.sceneChange,
    })),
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
        enemies: frame.enemies || '',
        health: frame.health,
        ammo: frame.ammo,
        extra: frame.extra || '',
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
              image.onerror = () => reject(new Error(`photo failed to load (${src.slice(0, 40)})`));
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
            const tileCtx = tile.getContext('2d');
            tileCtx.drawImage(images[entry.photo], cx, cy, cw, ch, 0, 0, w, h);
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
          if (spec.enemies) text(spec.enemies, 18, 18, 34, '#f8fafc', 'left');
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
      const buffer = Buffer.from(base64, 'base64');
      fs.writeFileSync(path.join(FRAMES, frame.filename), buffer);
      console.log(
        `FRAME ${frame.id} ${frame.genre} ${buffer.length} bytes subjects=${frame.subjects.map((entry) => `${entry.gameClass}@${entry.rect.join(',')}`).join(' ')}`,
      );
    }
  } finally {
    await Promise.race([
      browser.close().catch(() => undefined),
      new Promise((resolve) => setTimeout(resolve, 5000)),
    ]);
  }
  const truth = groundTruth(list);
  fs.writeFileSync(path.join(OUT, 'ground-truth.json'), JSON.stringify(truth, null, 2));
  console.log(
    `GROUND TRUTH ${truth.frames.length} frames written before any model run: ${path.join(OUT, 'ground-truth.json')}`,
  );
}

main().catch((error) => {
  console.error('FIXTURE ERROR', error);
  process.exit(1);
});
