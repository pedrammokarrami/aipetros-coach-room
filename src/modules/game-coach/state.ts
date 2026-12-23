/**
 * Game State Intelligence: the measured state of the game at one screenshot.
 *
 * Every field is read from the OCR lines the page measured on this device.
 * The raw OCR text is kept as the value, with its own confidence, source and
 * reading time; numbers are parsed from that same text for the tactical
 * reasoning. A field that was not read is absent and listed in `unknowns`:
 * nothing here fills a gap with an invented value.
 *
 * Ready open-source projects were reviewed before writing this module:
 * `osztenkurden/csgogsi` (MIT, typed match state and gameplay events from
 * CS2/CS:GO Game State Integration) and `ShaunLWM/node-csgo-gsi` (MIT, GSI
 * parser) gave the typed-state shape; `thisismudith/Valorant_OCR_API` (MIT,
 * HUD OCR overlay) and `Hussbyte101/pixel-hearts-overlay` (MIT, reads only
 * the on-screen HUD) confirmed that OCR from the frame is the right source
 * when the game exposes no integration. They are game-specific and need a
 * server or a running game, so the browser-only coach keeps its own small
 * parser and adds no dependency.
 */
import type {
  CoachTurn,
  DecisionReview,
  GameMatch,
  GameRecord,
  GameState,
  GameStateField,
  GameStateKey,
  GameStateMetrics,
  Rect,
  ScreenshotRead,
  StateChange,
  StateConflict,
  VisionDetection,
  VisionFrameResult,
  VisionSummary,
} from './types';
import { isReliableDetection, visionStateFields } from './vision';

const RESOURCE_NAMES = [
  'ammo',
  'fuel',
  'gear',
  'stamina',
  'hunger',
  'flask',
  'fp',
  'gold',
  'level',
  'mana',
  'xp',
  'money',
  'credits',
  'oxygen',
  'wood',
  'food',
  'km/h',
];

interface NamedNumber {
  name: string;
  raw: string;
  current: number;
  max: number | null;
  percent: boolean;
}

function clean(value: string): string {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

function clip(value: string, max: number): string {
  const text = clean(value);
  if (text.length <= max) return text;
  return `${text.slice(0, Math.max(1, max - 1)).trim()}…`;
}

/**
 * Normalises OCR spacing in an objective line read from the HUD: a letter
 * glued to a digit gets a space, and a digit-dash-digit score gets spaces
 * ("GOAL1-0" → "GOAL 1 - 0"). Words are not rewritten or invented.
 */
export function normalizeObjectiveText(value: string): string {
  let text = clean(value);
  text = text.replace(/([A-Za-z])(\d)/g, '$1 $2');
  text = text.replace(/(\d)([A-Za-z])/g, '$1 $2');
  text = text.replace(/(\d)\s*[-–—]\s*(\d)/g, '$1 - $2');
  return text.replace(/\s+/g, ' ').trim();
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function isoTime(value: number): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString();
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function findNumbers(line: string, names: string[]): NamedNumber[] {
  const out: NamedNumber[] = [];
  const used: Array<[number, number]> = [];
  for (const name of names) {
    const pattern = new RegExp(
      `(?:^|[^\\p{L}\\p{N}])(${escapeRegex(name)})\\s*[:=\\-]?\\s*(\\d{1,5})(?:\\s*\\/\\s*(\\d{1,5}))?(\\s*%)?`,
      'giu',
    );
    for (const match of line.matchAll(pattern)) {
      const start = match.index ?? 0;
      const end = start + match[0].length;
      if (used.some(([a, b]) => start < b && end > a)) continue;
      used.push([start, end]);
      out.push({
        name: name.toLowerCase(),
        raw: clean(match[0]).replace(/^[^\p{L}\p{N}]+/u, ''),
        current: Number(match[2]),
        max: match[3] !== undefined ? Number(match[3]) : null,
        percent: Boolean(match[4]),
      });
    }
  }
  return out;
}

function findReverseNumber(line: string, names: string[]): NamedNumber | null {
  for (const name of names) {
    const pattern = new RegExp(
      `(?:^|[^\\p{L}\\p{N}])(\\d{1,5})\\s*(${escapeRegex(name)})(?=$|[^\\p{L}\\p{N}])`,
      'iu',
    );
    const match = line.match(pattern);
    if (!match) continue;
    return {
      name: name.toLowerCase(),
      raw: clean(match[0]).replace(/^[^\p{L}\p{N}]+/u, ''),
      current: Number(match[1]),
      max: null,
      percent: false,
    };
  }
  return null;
}

function parseTimer(line: string): { raw: string; seconds: number } | null {
  const match = line.match(/(?:^|[^\p{L}\p{N}])(\d{1,2}):(\d{2})(?=$|[^\p{L}\p{N}])/u);
  if (!match) return null;
  const minutes = Number(match[1]);
  const seconds = Number(match[2]);
  if (seconds > 59) return null;
  return { raw: `${match[1]}:${match[2]}`, seconds: minutes * 60 + seconds };
}

function parseScore(line: string): { raw: string; left: number; right: number | null } | null {
  const match = line.match(
    /(?:score|goals?|kills|rounds?|points?)\s*[:=\-]?\s*(\d{1,3})(?:\s*[-:]\s*(\d{1,3}))?/iu,
  );
  if (!match) return null;
  return {
    raw: clean(match[0]),
    left: Number(match[1]),
    right: match[2] !== undefined ? Number(match[2]) : null,
  };
}

function parseCount(line: string, names: RegExp): { raw: string; count: number } | null {
  const match = line.match(names);
  if (!match) return null;
  return { raw: clean(match[0]), count: Number(match[1]) };
}

function smallHealthScale(game: GameRecord | null): boolean {
  const key = game?.family.key || '';
  return key === 'fps-shooter' || key === 'fighting';
}

function healthStatus(metrics: GameStateMetrics, game: GameRecord | null): string {
  const health = metrics.health;
  if (!health) return '';
  const value = health.current;
  if (health.max && health.max > 0) {
    const ratio = value / health.max;
    if (ratio <= 0.25) return `critical health (${value} / ${health.max})`;
    if (ratio <= 0.5) return `low health (${value} / ${health.max})`;
    return `health ${value} / ${health.max}`;
  }
  if (smallHealthScale(game) && value <= 100) {
    if (value <= 25) return `critical health (${value})`;
    if (value <= 50) return `low health (${value})`;
    return `health ${value}`;
  }
  return `health ${value} (maximum not read)`;
}

function ammoStatus(metrics: GameStateMetrics): string {
  const ammo = metrics.ammo;
  if (!ammo) return '';
  const reserve = ammo.reserve !== null ? ` / ${ammo.reserve}` : '';
  if (ammo.current === 0) return `no ammo loaded (${ammo.current}${reserve})`;
  if (ammo.current <= 5) return `low ammo (${ammo.current}${reserve})`;
  return `ammo ${ammo.current}${reserve}`;
}

/**
 * Reads the measured state from the OCR lines of one screenshot and, when a
 * visual frame reading is given, from the vision detections, tracks and
 * temporal changes too. Only measured values enter the state; every field
 * keeps its source, confidence and timestamp, an OCR/vision conflict is
 * recorded without one replacing the other, and every missing field is named
 * in `unknowns`.
 */
export function readGameState(
  read: ScreenshotRead | null,
  match: GameMatch,
  vision?: VisionFrameResult | null,
): GameState {
  const nowIso = new Date().toISOString();
  const readAt = read ? isoTime(read.createdAt) || nowIso : nowIso;
  const fields: GameStateField[] = [];
  const metrics: GameStateMetrics = { counters: {} };
  const unknowns: string[] = [];
  const seen = new Set<string>();
  const ocrReadable = Boolean(
    read &&
      (read.ocr.status === 'native' || read.ocr.status === 'tesseract') &&
      read.ocr.lines.length > 0,
  );
  if (!read) unknowns.push('no-screenshot');
  else if (!ocrReadable) unknowns.push(read.ocr.status === 'unavailable' ? 'ocr-unavailable' : 'ocr-empty');

  const push = (
    key: GameStateKey,
    value: string,
    confidence: number,
    source: GameStateField['source'],
    box?: Rect,
  ) => {
    const text = clip(value, 80);
    if (!text) return;
    const id = `${key}:${text.toLowerCase()}`;
    if (seen.has(id)) return;
    seen.add(id);
    fields.push({
      key,
      value: text,
      confidence: Number(clamp01(confidence).toFixed(2)),
      source,
      at: readAt,
      confirmed: source === 'ocr' || source === 'game-match' ? true : source === 'derived',
      box,
    });
  };

  if (read && ocrReadable) {
    for (const line of read.ocr.lines) {
      const text = clean(line.text);
      if (!text) continue;
      const confidence = clamp01(line.confidence);
      const box = line.box || undefined;

      const health = findNumbers(text, ['health', 'hp'])[0] || findReverseNumber(text, ['health', 'hp']);
      if (health) {
        push('health', health.raw, confidence, 'ocr', box);
        if (!metrics.health) metrics.health = { current: health.current, max: health.max };
      }

      for (const resource of findNumbers(text, RESOURCE_NAMES)) {
        push('resources', resource.raw, confidence, 'ocr', box);
        if (resource.name === 'ammo' && !metrics.ammo) {
          metrics.ammo = { current: resource.current, reserve: resource.max };
        }
        if (metrics.counters[resource.name] === undefined) {
          metrics.counters[resource.name] = resource.current;
        }
      }

      const timer = parseTimer(text);
      if (timer) {
        push('timer', timer.raw, confidence, 'ocr', box);
        if (metrics.timerSeconds === undefined) metrics.timerSeconds = timer.seconds;
      }

      const score = parseScore(text);
      if (score) {
        push('score', normalizeObjectiveText(score.raw), confidence, 'ocr', box);
        if (!metrics.score) metrics.score = { left: score.left, right: score.right };
      }

      const enemies = parseCount(
        text,
        /(?:enemies|enemy|hostiles?|opponents?)\s*[:=\-]?\s*(\d{1,2})/iu,
      );
      if (enemies) {
        push('visibleEnemies', enemies.raw, confidence, 'ocr', box);
        if (metrics.enemies === undefined) metrics.enemies = enemies.count;
      }
      const teammates = parseCount(
        text,
        /(?:teammates?|allies|ally)\s*[:=\-]?\s*(\d{1,2})/iu,
      );
      if (teammates) {
        push('visibleTeammates', teammates.raw, confidence, 'ocr', box);
        if (metrics.teammates === undefined) metrics.teammates = teammates.count;
      }
    }

    if (read.objectiveText) {
      const rawObjective = clean(read.objectiveText);
      const objective = normalizeObjectiveText(read.objectiveText);
      const sourceLine = read.ocr.lines.find((line) => {
        const text = clean(line.text).toLowerCase();
        return (
          text.includes(rawObjective.toLowerCase()) ||
          normalizeObjectiveText(line.text).toLowerCase().includes(objective.toLowerCase())
        );
      });
      push(
        'objective',
        objective,
        sourceLine?.confidence ?? 0.6,
        'ocr',
        sourceLine?.box || undefined,
      );
    }
  } else if (read && read.objectiveText) {
    // OCR unavailable: an objective is only kept when the page read it.
    push('objective', normalizeObjectiveText(read.objectiveText), 0.6, 'ocr');
  }

  const status = clean([healthStatus(metrics, match.game), ammoStatus(metrics)].filter(Boolean).join('; '));
  if (status) {
    const inputs = [metrics.health ? 1 : 0, metrics.ammo ? 1 : 0].filter(Boolean).length;
    const confidences = fields
      .filter((field) => field.key === 'health' || field.key === 'resources')
      .map((field) => field.confidence);
    push(
      'playerStatus',
      status,
      inputs > 0 ? Math.min(...confidences) : 0.5,
      'derived',
    );
  }

  if (match.game) {
    push('game', match.game.name, match.confidence, 'game-match');
  }

  const conflicts: StateConflict[] = [];
  let visionSummary: VisionSummary | undefined;
  let visionFieldKeys = new Set<GameStateKey>();
  let visionReliableKeys = new Set<GameStateKey>();
  if (vision) {
    visionSummary = {
      status: vision.status,
      model: vision.model,
      modelLicense: vision.modelLicense,
      error: vision.error,
      frameIndex: vision.frameIndex,
      timestamp: vision.timestamp,
      latencyMs: vision.latencyMs,
      memoryMb: vision.memoryMb ?? null,
      detections: vision.detections,
      tracks: vision.tracks,
      changes: vision.changes,
      frameDiff: vision.frameDiff,
      sceneChange: vision.sceneChange,
      profile: vision.profile,
      events: vision.events,
      sports: vision.sports,
      secondary: vision.secondary,
      runtime: vision.runtime,
    };
    if (vision.status === 'ready') {
      const vFields = visionStateFields({
        status: vision.status,
        detections: vision.detections,
        tracks: vision.tracks,
        changes: vision.changes,
        timestamp: vision.timestamp,
        model: vision.model,
      });
      for (const field of vFields) {
        const id = `${field.key}:${field.value.toLowerCase()}`;
        if (seen.has(id)) continue;
        seen.add(id);
        fields.push(field);
        visionFieldKeys.add(field.key);
      }
      const enemyDetections: VisionDetection[] = vision.detections.filter(
        (detection) => detection.className === 'enemy' && isReliableDetection(detection),
      );
      const teammateDetections: VisionDetection[] = vision.detections.filter(
        (detection) => detection.className === 'teammate' && isReliableDetection(detection),
      );
      const reliableDetections = vision.detections.filter(isReliableDetection);
      const reliableKeys = new Set<GameStateKey>();
      if (reliableDetections.some((detection) => detection.className === 'weapon')) {
        reliableKeys.add('weapons');
      }
      if (
        reliableDetections.some(
          (detection) =>
            detection.className === 'health-item' || detection.className === 'ammo-pickup',
        )
      ) {
        reliableKeys.add('pickups');
      }
      if (reliableDetections.some((detection) => detection.className === 'vehicle')) {
        reliableKeys.add('vehicles');
      }
      if (reliableDetections.some((detection) => detection.className === 'player')) {
        reliableKeys.add('player');
      }
      if (reliableDetections.some((detection) => detection.className === 'environment-object')) {
        reliableKeys.add('environment');
      }
      visionReliableKeys = reliableKeys;
      if (metrics.enemies !== undefined && metrics.enemies !== enemyDetections.length) {
        conflicts.push({
          key: 'visibleEnemies',
          ocr: `${metrics.enemies} enemies`,
          vision: `${enemyDetections.length} enemies`,
          note: 'OCR and vision disagree on the enemy count; both values are kept and neither replaces the other.',
        });
      }
      if (metrics.teammates !== undefined && metrics.teammates !== teammateDetections.length) {
        conflicts.push({
          key: 'visibleTeammates',
          ocr: `${metrics.teammates} teammates`,
          vision: `${teammateDetections.length} teammates`,
          note: 'OCR and vision disagree on the teammate count; both values are kept and neither replaces the other.',
        });
      }
    }
  }

  const keys = new Set(fields.map((field) => field.key));
  if (!keys.has('objective')) unknowns.push('objective');
  if (!keys.has('health')) unknowns.push('health');
  if (!keys.has('resources')) unknowns.push('ammo');
  if (!keys.has('timer')) unknowns.push('timer');
  if (!keys.has('score')) unknowns.push('score');
  if (!keys.has('visibleEnemies')) unknowns.push('visibleEnemies');
  if (!keys.has('visibleTeammates')) unknowns.push('visibleTeammates');
  if (!match.game) unknowns.push('game');
  else if (match.needsConfirmation) unknowns.push('game-unconfirmed');
  if (vision) {
    if (vision.status === 'ready') {
      // A class stays unknown unless a reliable detection backs it; a
      // low-confidence candidate is shown with its confidence but does not
      // turn the unknown into a known value.
      if (!visionReliableKeys.has('weapons')) unknowns.push('weapons');
      if (!visionReliableKeys.has('pickups')) unknowns.push('pickups');
      if (!visionReliableKeys.has('vehicles')) unknowns.push('vehicles');
      if (!visionReliableKeys.has('player')) unknowns.push('player');
      if (!visionReliableKeys.has('environment')) unknowns.push('environment');
    } else {
      unknowns.push('vision-unavailable');
    }
  }

  const summary = clip(
    fields
      .filter((field) => field.key !== 'game')
      .map((field) => `${field.key}: ${field.value}`)
      .join('; '),
    520,
  );
  const hudFields = fields.filter((field) => field.source === 'ocr' || field.source === 'derived');
  let confidence: GameState['confidence'] = 'low';
  if (ocrReadable && hudFields.length > 0) confidence = 'medium';
  if (vision?.status === 'ready' && visionFieldKeys.size > 0 && confidence === 'low') {
    confidence = 'medium';
  }
  if (
    ocrReadable &&
    match.game &&
    !match.needsConfirmation &&
    keys.has('objective') &&
    hudFields.filter((field) => field.source === 'ocr').length >= 3 &&
    hudFields.every((field) => field.confidence >= 0.6)
  ) {
    confidence = 'high';
  }

  return {
    fields,
    metrics,
    readAt,
    summary: summary || 'no HUD field was read',
    confidence,
    unknowns,
    gameName: match.game?.name || '',
    vision: visionSummary,
    conflicts,
  };
}

export function stateSummary(state: GameState | null | undefined): string {
  if (!state) return 'no HUD field was read';
  return state.summary || 'no HUD field was read';
}

/** Compares the previously read state with the new one, field by field. */
export function compareStates(
  previous: GameState | null | undefined,
  current: GameState | null | undefined,
): StateChange[] {
  if (!previous || !current) return [];
  const changes: StateChange[] = [];
  const keys: GameStateKey[] = [
    'game',
    'objective',
    'health',
    'resources',
    'timer',
    'score',
    'playerStatus',
    'visibleEnemies',
    'visibleTeammates',
  ];
  for (const key of keys) {
    const before = previous.fields
      .filter((field) => field.key === key)
      .map((field) => field.value)
      .join('; ');
    const after = current.fields
      .filter((field) => field.key === key)
      .map((field) => field.value)
      .join('; ');
    if (!before && !after) continue;
    if (before && after && before.toLowerCase() === after.toLowerCase()) continue;
    let delta: string | undefined;
    if (key === 'health' && previous.metrics.health && current.metrics.health) {
      const diff = current.metrics.health.current - previous.metrics.health.current;
      if (diff !== 0) delta = `${diff > 0 ? '+' : ''}${diff}`;
    }
    if (
      key === 'timer' &&
      previous.metrics.timerSeconds !== undefined &&
      current.metrics.timerSeconds !== undefined
    ) {
      const diff = current.metrics.timerSeconds - previous.metrics.timerSeconds;
      if (diff !== 0) delta = `${diff > 0 ? '+' : ''}${diff}s`;
    }
    if (key === 'score' && previous.metrics.score && current.metrics.score) {
      const beforeScore = `${previous.metrics.score.left}-${previous.metrics.score.right ?? '?'}`;
      const afterScore = `${current.metrics.score.left}-${current.metrics.score.right ?? '?'}`;
      delta = `${beforeScore} → ${afterScore}`;
    }
    changes.push({
      key,
      before: before || 'not read',
      after: after || 'not read',
      kind: !before ? 'appeared' : !after ? 'disappeared' : 'changed',
      delta,
      at: current.readAt,
    });
  }
  return changes;
}

function isFa(language: string): boolean {
  return String(language || '').toLowerCase().startsWith('fa');
}

function pick(language: string, en: string, fa: string): string {
  return isFa(language) ? fa : en;
}

/**
 * Reviews the previous coach decision against the new screenshot. It only
 * states what the two HUD readings prove: a changed value or a state the
 * image cannot verify. It never claims a decision succeeded without evidence.
 */
export function reviewDecision(params: {
  previousTurn: CoachTurn | null | undefined;
  previousState: GameState | null | undefined;
  currentState: GameState;
  changes: StateChange[];
  language: string;
}): DecisionReview | null {
  const { previousTurn, previousState, currentState, changes, language } = params;
  if (!previousTurn || !previousState) return null;
  const previousAction = clean(
    previousTurn.answer.recommendedAction || previousTurn.answer.currentSituation || '',
  );
  if (!previousAction) return null;
  const relevant = changes.filter((change) =>
    ['health', 'resources', 'objective', 'score', 'timer', 'playerStatus'].includes(change.key),
  );
  const evidence = relevant.map(
    (change) => `${change.key}: ${change.before} → ${change.after}${change.delta ? ` (${change.delta})` : ''}`,
  );
  if (relevant.length === 0) {
    return {
      previousAction,
      observation: pick(
        language,
        'The HUD fields read the same as the previous screenshot, so the result of the previous decision cannot be verified from this image.',
        'فیلدهای HUD مثل اسکرین‌شات قبلی خوانده شدند، پس نتیجهٔ تصمیم قبلی از این تصویر قابل‌تأیید نیست.',
      ),
      evidence: [`previous state: ${stateSummary(previousState)}`, `current state: ${stateSummary(currentState)}`],
      verified: false,
    };
  }
  const summary = relevant
    .map((change) =>
      pick(
        language,
        `${change.key} went from "${change.before}" to "${change.after}"${change.delta ? ` (${change.delta})` : ''}`,
        `${change.key} از «${change.before}» به «${change.after}» تغییر کرد${change.delta ? ` (${change.delta})` : ''}`,
      ),
    )
    .join('; ');
  return {
    previousAction,
    observation: pick(
      language,
      `Since the previous screenshot: ${summary}. The previous decision was "${clip(previousAction, 140)}"; judge it only from this new HUD and re-plan when the visible state changed.`,
      `از اسکرین‌شات قبلی: ${summary}. تصمیم قبلی «${clip(previousAction, 140)}» بود؛ فقط از HUD جدید دربارهٔ آن قضاوت کن و وقتی وضعیت قابل‌مشاهده عوض شد دوباره برنامه بریز.`,
    ),
    evidence,
    verified: true,
  };
}
