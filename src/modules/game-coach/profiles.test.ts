import test from 'node:test';
import assert from 'node:assert/strict';
import { fallbackRecords } from './game-catalog';
import { FALLBACK_PALETTE } from './screenshot';
import { readGameState, normalizeObjectiveText } from './state';
import {
  GENRE_PROFILES,
  PROFILE_ORDER,
  profileConfig,
  selectGenreProfile,
} from './profiles';
import {
  nonMaxSuppression,
  isReliableDetection,
  resetActiveGenreProfile,
  setActiveGenreProfile,
  getActiveGenreProfile,
  DEFAULT_VISION_CONFIG,
} from './vision';
import { readSportsScene } from './sports';
import { buildTacticalEvents } from './events';
import type {
  GameMatch,
  GameRecord,
  Rect,
  SceneChangeEvent,
  ScreenshotRead,
  VisionClass,
  VisionDetection,
  VisionTrack,
} from './types';

const T0 = '2026-01-01T00:00:00.000Z';
const records = fallbackRecords();
function game(id: string): GameRecord {
  return records.find((entry) => entry.id === id) as GameRecord;
}

function det(
  id: string,
  className: VisionClass,
  box: Rect,
  confidence: number,
  extra: Partial<VisionDetection> = {},
): VisionDetection {
  return {
    id,
    className,
    cocoClass: className === 'vehicle' ? 'car' : className === 'objective' ? 'sports ball' : 'person',
    box,
    confidence,
    timestamp: T0,
    trackId: null,
    source: 'model',
    model: 'rtdetr-v2-r18vd-int8',
    visibility: 'visible',
    frameIndex: 0,
    verified: false,
    ...extra,
  };
}

function track(
  id: string,
  className: VisionClass,
  frames: Array<{ frame: number; box: Rect }>,
  extra: Partial<VisionTrack> = {},
): VisionTrack {
  const first = frames[0];
  const last = frames[frames.length - 1];
  const fc = { x: first.box.x + first.box.w / 2, y: first.box.y + first.box.h / 2 };
  const lc = { x: last.box.x + last.box.w / 2, y: last.box.y + last.box.h / 2 };
  const dx = Number((lc.x - fc.x).toFixed(4));
  const dy = Number((lc.y - fc.y).toFixed(4));
  const span = Math.max(1, last.frame - first.frame);
  return {
    id,
    className,
    firstFrame: first.frame,
    lastFrame: last.frame,
    frames: frames.map((entry) => ({
      frame: entry.frame,
      box: entry.box,
      confidence: 0.9,
      timestamp: T0,
    })),
    state: 'active',
    missed: 0,
    seenFrames: frames.length,
    continuity: 1,
    displacement: Number(Math.hypot(dx, dy).toFixed(4)),
    movement: frames.length >= 2 ? { dx, dy, speed: Number((Math.hypot(dx, dy) / span).toFixed(4)) } : null,
    confirmed: true,
    ...extra,
  };
}

test('the genre profile is selected deterministically from measured evidence and falls back safely', () => {
  assert.equal(selectGenreProfile({ game: game('valorant') }).profile, 'fps');
  assert.equal(selectGenreProfile({ game: game('gran-turismo-7') }).profile, 'racing');
  assert.equal(selectGenreProfile({ game: game('fc27') }).profile, 'sports');
  assert.equal(selectGenreProfile({ game: game('dota2') }).profile, 'moba');
  assert.equal(selectGenreProfile({ game: game('elden-ring') }).profile, 'third-person-action');
  const minecraft = selectGenreProfile({ game: game('minecraft') });
  assert.equal(minecraft.profile, 'generic');
  assert.equal(minecraft.fallback, true);

  const empty = selectGenreProfile({});
  assert.equal(empty.profile, 'generic');
  assert.equal(empty.fallback, true);
  assert.equal(empty.confidence, 0);
  assert.equal(empty.candidates.length, 0);

  const ocrRacing = selectGenreProfile({ ocrLines: ['LAP 3 / 5 POSITION 2', 'KM/H 182', 'FUEL 62%'] });
  assert.equal(ocrRacing.profile, 'racing');
  assert.equal(ocrRacing.fallback, false);
  assert.ok(ocrRacing.confidence > 0.5);
  assert.ok(ocrRacing.evidence.some((signal) => signal.source === 'ocr'));

  const unverifiedBall = selectGenreProfile({
    detections: [{ className: 'interactive-object', cocoClass: 'sports ball', verified: false, confidence: 0.4 }],
  });
  assert.equal(unverifiedBall.profile, 'generic');
  const verifiedBall = selectGenreProfile({
    detections: [{ className: 'objective', cocoClass: 'sports ball', verified: true, confidence: 0.6 }],
  });
  assert.equal(verifiedBall.profile, 'sports');

  const first = selectGenreProfile({ ocrLines: ['GOAL 1 - 0', 'KICK OFF'] });
  const second = selectGenreProfile({ ocrLines: ['GOAL 1 - 0', 'KICK OFF'] });
  assert.deepEqual(first, second);
  assert.equal(first.profile, 'sports');
});

test('every genre profile has its own configuration and the generic profile keeps Mission 07A defaults', () => {
  assert.equal(PROFILE_ORDER[PROFILE_ORDER.length - 1], 'generic');
  assert.equal(PROFILE_ORDER.length, 9);
  const generic = profileConfig('generic');
  assert.equal(generic.detection.nmsIou, DEFAULT_VISION_CONFIG.nmsIou);
  assert.equal(generic.detection.nmsContainment, DEFAULT_VISION_CONFIG.nmsContainment);
  assert.equal(generic.detection.confirmFrames, DEFAULT_VISION_CONFIG.confirmFrames);
  assert.equal(generic.detection.reliableConfidence, DEFAULT_VISION_CONFIG.reliableConfidence);
  assert.equal(generic.secondary.model, null);

  const sports = profileConfig('sports');
  assert.equal(sports.secondary.model, 'yolos-tiny');
  assert.ok(sports.secondary.classes.includes('sports ball'));
  assert.equal(sports.detection.classReliable['sports ball'], 0.2);
  assert.ok((sports.detection.classRankBoost['sports ball'] || 0) > 0);
  const strategies = new Set(Object.values(GENRE_PROFILES).map((profile) => profile.eventStrategy));
  assert.equal(strategies.size, 9, 'each profile has its own event strategy');
});

test('object-specific confidence and profile NMS options change reliability and suppression only where configured', () => {
  try {
    resetActiveGenreProfile();
    const ball = det('ball', 'objective', { x: 0.4, y: 0.3, w: 0.1, h: 0.1 }, 0.25, {
      cocoClass: 'sports ball',
      verified: true,
    });
    assert.equal(isReliableDetection(ball), false, 'generic keeps the 0.55 reliable threshold');
    setActiveGenreProfile('sports');
    assert.equal(getActiveGenreProfile(), 'sports');
    assert.equal(isReliableDetection(ball), true, 'sports accepts a ring-verified ball at 0.25');
    const unverified = { ...ball, verified: false };
    assert.equal(isReliableDetection(unverified), false);
    resetActiveGenreProfile();
    assert.equal(isReliableDetection(ball), false);

    const bus = det('bus', 'vehicle', { x: 0.4, y: 0.3, w: 0.2, h: 0.2 }, 0.964, { cocoClass: 'bus' });
    const car = det('car', 'vehicle', { x: 0.41, y: 0.31, w: 0.2, h: 0.2 }, 0.97, { cocoClass: 'car' });
    const plain = nonMaxSuppression([bus, car]);
    assert.equal(plain.kept.length, 1);
    assert.equal(plain.kept[0].cocoClass, 'car');
    const boosted = nonMaxSuppression([bus, car], {
      classRankBoost: profileConfig('racing').detection.classRankBoost,
    });
    assert.equal(boosted.kept.length, 1);
    assert.equal(boosted.kept[0].cocoClass, 'bus');

    const ballA = det('b1', 'objective', { x: 0.3, y: 0.3, w: 0.2, h: 0.2 }, 0.6, {
      cocoClass: 'sports ball',
      verified: true,
    });
    const ballB = det('b2', 'objective', { x: 0.39, y: 0.3, w: 0.2, h: 0.2 }, 0.55, {
      cocoClass: 'sports ball',
      verified: true,
    });
    const defaultNms = nonMaxSuppression([ballA, ballB]);
    assert.equal(defaultNms.kept.length, 2);
    const profileNms = nonMaxSuppression([ballA, ballB], {
      classNms: profileConfig('sports').detection.classNms,
    });
    assert.equal(profileNms.kept.length, 1);
  } finally {
    resetActiveGenreProfile();
  }
});

test('the objective text is normalized from OCR spacing without rewriting words', () => {
  assert.equal(normalizeObjectiveText('GOAL1-0'), 'GOAL 1 - 0');
  assert.equal(normalizeObjectiveText('GOAL 1 - 0'), 'GOAL 1 - 0');
  assert.equal(normalizeObjectiveText('SPIKE PLANTED'), 'SPIKE PLANTED');
  assert.equal(normalizeObjectiveText('DESTROY THE ANCIENT'), 'DESTROY THE ANCIENT');
  assert.equal(normalizeObjectiveText('  LAP  3 / 5  '), 'LAP 3 / 5');
  assert.equal(normalizeObjectiveText(''), '');
});

test('the sports pipeline reads the ball, players, possession candidate and ball movement from boxes only', () => {
  const ball = det('b1', 'objective', { x: 0.7, y: 0.3, w: 0.1, h: 0.1 }, 0.6, {
    cocoClass: 'sports ball',
    verified: true,
    trackId: 'trk-3',
  });
  const mate = det('p1', 'teammate', { x: 0.72, y: 0.2, w: 0.2, h: 0.5 }, 0.9, {
    verified: true,
    trackId: 'trk-2',
  });
  const player = det('p2', 'player', { x: 0.05, y: 0.2, w: 0.2, h: 0.5 }, 0.9, {
    verified: true,
    trackId: 'trk-1',
  });
  const ballTrack = track(
    'trk-3',
    'objective',
    [
      { frame: 0, box: { x: 0.7, y: 0.3, w: 0.1, h: 0.1 } },
      { frame: 1, box: { x: 0.7, y: 0.3, w: 0.1, h: 0.1 } },
    ],
  );
  const mateTrack = track('trk-2', 'teammate', [
    { frame: 0, box: { x: 0.72, y: 0.2, w: 0.2, h: 0.5 } },
    { frame: 1, box: { x: 0.72, y: 0.2, w: 0.2, h: 0.5 } },
  ]);
  const summary = readSportsScene({
    detections: [ball, mate, player],
    tracks: [ballTrack, mateTrack],
    changes: [],
    frameIndex: 1,
    timestamp: T0,
  });
  assert.equal(summary.ballVisible, true);
  assert.equal(summary.ballMoved, false);
  assert.equal(summary.ballTrackId, 'trk-3');
  assert.equal(summary.players, 1);
  assert.equal(summary.teammates, 1);
  assert.equal(summary.opponents, 0);
  assert.ok(summary.possession);
  assert.equal(summary.possession?.team, 'teammate');
  assert.equal(summary.possession?.candidate, true);
  assert.ok(summary.possession?.evidence.includes('possession is not proven'));
  assert.ok(summary.events.some((event) => event.kind === 'possession_candidate' && event.status === 'candidate'));
  assert.equal(summary.scoringCandidate, false);
  assert.ok(summary.goalZone.includes('not visible'));
  assert.ok(summary.fieldBoundary.includes('not detected'));

  const movingBall = track('trk-3', 'objective', [
    { frame: 0, box: { x: 0.05, y: 0.4, w: 0.08, h: 0.08 } },
    { frame: 1, box: { x: 0.08, y: 0.4, w: 0.08, h: 0.08 } },
  ]);
  const moved = readSportsScene({
    detections: [det('b2', 'objective', { x: 0.08, y: 0.4, w: 0.08, h: 0.08 }, 0.6, { verified: true, trackId: 'trk-3' })],
    tracks: [movingBall],
    changes: [],
    frameIndex: 1,
    timestamp: T0,
  });
  assert.equal(moved.ballMoved, true);
  assert.ok(moved.events.some((event) => event.kind === 'ball_moved' && event.status === 'confirmed'));
});

test('tactical events carry frame, confidence, source, evidence and uncertainty status per profile', () => {
  const sceneChange: SceneChangeEvent = {
    kind: 'environment-change',
    subject: 'scene',
    detail: 'frame difference 0.400 reaches the 0.22 scene-change threshold',
    confidence: 0.9,
    timestamp: T0,
    frameIndex: 1,
  };

  const racingEvents = buildTacticalEvents({
    profile: 'racing',
    detections: [],
    tracks: [
      track('trk-1', 'vehicle', [
        { frame: 0, box: { x: 0.2, y: 0.3, w: 0.2, h: 0.2 } },
        { frame: 1, box: { x: 0.35, y: 0.3, w: 0.2, h: 0.2 } },
      ]),
      track('trk-2', 'vehicle', [
        { frame: 0, box: { x: 0.3, y: 0.3, w: 0.2, h: 0.2 } },
        { frame: 1, box: { x: 0.28, y: 0.3, w: 0.2, h: 0.2 } },
      ]),
    ],
    changes: [],
    frameIndex: 1,
    timestamp: T0,
    ocrLines: [
      { text: 'LAP 3 / 5 POSITION 2', confidence: 0.85 },
      { text: 'FUEL 18%', confidence: 0.8 },
    ],
  });
  assert.ok(racingEvents.some((event) => event.kind === 'vehicle_moved' && event.status === 'confirmed'));
  assert.ok(racingEvents.some((event) => event.kind === 'relative_position_change' && event.status === 'confirmed'));
  assert.ok(racingEvents.some((event) => event.kind === 'overtake_candidate' && event.status === 'candidate'));
  assert.ok(racingEvents.some((event) => event.kind === 'lap_progress' && event.source === 'ocr'));
  assert.ok(racingEvents.some((event) => event.kind === 'fuel_low' && event.status === 'candidate'));
  for (const event of racingEvents) {
    assert.equal(event.frameIndex, 1);
    assert.equal(event.timestamp, T0);
    assert.ok(event.confidence >= 0 && event.confidence <= 1);
    assert.ok(event.evidence.length > 0);
    assert.ok(event.source);
    assert.ok(event.status === 'confirmed' || event.status === 'candidate');
  }

  const fpsEvents = buildTacticalEvents({
    profile: 'fps',
    detections: [
      det('e1', 'enemy', { x: 0.4, y: 0.1, w: 0.2, h: 0.5 }, 0.9, { verified: true, trackId: 'trk-1' }),
    ],
    tracks: [],
    changes: [
      {
        kind: 'occluded',
        subject: 'enemy trk-1',
        detail: 'no detection while region changed',
        confidence: 0.6,
        timestamp: T0,
        frameIndex: 1,
      },
    ],
    frameIndex: 1,
    timestamp: T0,
    metrics: { health: 70, ammo: 4, reserve: 90 },
    previousMetrics: { health: 100, ammo: 30, reserve: 90 },
  });
  assert.ok(fpsEvents.some((event) => event.kind === 'enemy_close' && event.status === 'confirmed'));
  assert.ok(fpsEvents.some((event) => event.kind === 'threat_candidate' && event.status === 'candidate'));
  assert.ok(fpsEvents.some((event) => event.kind === 'enemy_exited' && event.status === 'confirmed'));
  assert.ok(fpsEvents.some((event) => event.kind === 'damage_candidate' && event.status === 'candidate'));
  assert.ok(fpsEvents.some((event) => event.kind === 'elimination_candidate' && event.status === 'candidate'));
  assert.ok(fpsEvents.some((event) => event.kind === 'hud_ammo_low' && event.status === 'candidate'));

  const moabaEvents = buildTacticalEvents({
    profile: 'moba',
    detections: [],
    tracks: [
      track('trk-1', 'teammate', [
        { frame: 0, box: { x: 0.3, y: 0.3, w: 0.1, h: 0.2 } },
        { frame: 1, box: { x: 0.38, y: 0.3, w: 0.1, h: 0.2 } },
      ]),
      track('trk-2', 'teammate', [
        { frame: 0, box: { x: 0.35, y: 0.3, w: 0.1, h: 0.2 } },
        { frame: 1, box: { x: 0.4, y: 0.3, w: 0.1, h: 0.2 } },
      ]),
    ],
    changes: [],
    frameIndex: 1,
    timestamp: T0,
    ocrLines: [{ text: 'GOLD 1240 LEVEL 12', confidence: 0.8 }],
  });
  assert.ok(moabaEvents.some((event) => event.kind === 'unit_moved' && event.status === 'confirmed'));
  assert.ok(moabaEvents.some((event) => event.kind === 'team_group_candidate' && event.status === 'candidate'));
  assert.ok(moabaEvents.some((event) => event.kind === 'resource_read' && event.source === 'ocr'));

  const actionEvents = buildTacticalEvents({
    profile: 'third-person-action',
    detections: [
      det('p1', 'player', { x: 0.4, y: 0.2, w: 0.2, h: 0.5 }, 0.9, { verified: true, trackId: 'trk-1' }),
      det('e1', 'enemy', { x: 0.55, y: 0.2, w: 0.2, h: 0.5 }, 0.9, { verified: true, trackId: 'trk-2' }),
    ],
    tracks: [
      track('trk-1', 'player', [
        { frame: 0, box: { x: 0.3, y: 0.2, w: 0.2, h: 0.5 } },
        { frame: 1, box: { x: 0.4, y: 0.2, w: 0.2, h: 0.5 } },
      ]),
      track('trk-2', 'enemy', [
        { frame: 0, box: { x: 0.55, y: 0.2, w: 0.2, h: 0.5 } },
        { frame: 1, box: { x: 0.55, y: 0.2, w: 0.2, h: 0.5 } },
      ]),
    ],
    changes: [sceneChange],
    frameIndex: 1,
    timestamp: T0,
    metrics: { health: 40 },
    previousMetrics: { health: 80 },
  });
  assert.ok(actionEvents.some((event) => event.kind === 'scene_transition' && event.status === 'confirmed'));
  assert.ok(actionEvents.some((event) => event.kind === 'opponent_close' && event.status === 'confirmed'));
  assert.ok(actionEvents.some((event) => event.kind === 'health_changed' && event.status === 'confirmed'));
  assert.ok(actionEvents.some((event) => event.kind === 'attack_candidate' && event.status === 'candidate'));
  assert.ok(actionEvents.some((event) => event.kind === 'damage_candidate' && event.status === 'candidate'));
});

test('Game State carries the profile and events, and the normalized objective reaches the HUD field', () => {
  const gameRef = game('fc27');
  const match: GameMatch = {
    game: gameRef,
    confidence: 0.9,
    reason: 'Matched from OCR text',
    candidates: [gameRef],
    needsConfirmation: false,
    matchedBy: 'ocr',
  };
  const read: ScreenshotRead = {
    id: 'shot',
    name: 'shot.png',
    kind: 'image',
    width: 1280,
    height: 720,
    aspect: 1.777,
    orientation: 'landscape',
    readable: true,
    brightness: 0.2,
    saturation: 0.4,
    contrast: 0.4,
    colors: ['#112233'],
    palette: FALLBACK_PALETTE,
    hints: [],
    ocr: {
      status: 'tesseract',
      engine: 'Tesseract.js',
      lines: [
        { id: 'l0', text: 'FC 27', confidence: 0.9, box: { x: 0.4, y: 0.05, w: 0.2, h: 0.05 } },
        { id: 'l1', text: 'GOAL1-0', confidence: 0.85, box: { x: 0.4, y: 0.1, w: 0.2, h: 0.05 } },
      ],
    },
    detections: [],
    hudCandidates: [],
    objectiveText: 'GOAL1-0',
    keywords: [],
    facts: [],
    previewUrl: 'blob:local',
    createdAt: Date.UTC(2026, 11, 22, 15, 50, 0),
  };
  const profile = selectGenreProfile({ game: gameRef, ocrLines: ['FC 27', 'GOAL1-0'] });
  assert.equal(profile.profile, 'sports');
  const vision = {
    frameIndex: 0,
    timestamp: T0,
    status: 'ready' as const,
    model: 'rtdetr-v2-r18vd-int8',
    modelLicense: 'Apache-2.0',
    latencyMs: 100,
    detections: [],
    tracks: [],
    changes: [],
    frameDiff: 0,
    sceneChange: false,
    profile,
    events: [],
  };
  const state = readGameState(read, match, vision);
  assert.equal(state.fields.find((field) => field.key === 'objective')?.value, 'GOAL 1 - 0');
  assert.equal(state.vision?.profile?.profile, 'sports');
  assert.ok(Array.isArray(state.vision?.events));
});
