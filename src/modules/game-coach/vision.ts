/**
 * Visual Intelligence Engine.
 *
 * A real object detector (RT-DETRv2 r18vd, Apache-2.0, int8 ONNX, 21 MB) runs
 * locally in the browser through transformers.js (ONNX Runtime Web, WASM, no
 * image leaves the device). The detector's COCO classes are mapped to game
 * classes; a coloured HUD ring around an object (sampled from the frame's own
 * pixels) tells player, teammate, enemy, health item, ammo pickup and
 * objective apart. A detection without a clear ring keeps the neutral class
 * ('person', 'interactive-object'), a low-confidence detection is flagged and
 * never drives a decision, and when the model cannot run the frame is marked
 * unavailable with its error: no detection is invented.
 *
 * The model files are served from /models/onnx-community/rtdetr_v2_r18vd-ONNX
 * when present (the CI workflow downloads them) and otherwise come from the
 * public Hugging Face hub; only the public weights are downloaded, the frame
 * itself is never uploaded.
 */
import type {
  GameStateField,
  GenreProfileKey,
  ProfileSelection,
  Rect,
  RuntimeRead,
  SceneChangeEvent,
  SecondaryModelRead,
  SportsSummary,
  TacticalEvent,
  VisionClass,
  VisionDetection,
  VisionFrameResult,
  VisionTrack,
} from './types';
import {
  REGION_DIFF_OCCLUDED,
  SCENE_CHANGE_DIFF,
  TRACK_CENTER_MAX,
  TRACK_IOU_MIN,
  TRACK_MAX_MISSED,
  TRACK_MOVE_MIN,
  applyFrameTracking as applyTracking,
  frameDifference as frameDiffRgba,
  intersectionOverMin,
  rectIou,
  regionDifference as regionDiffRgba,
} from './tracking';
import { GENRE_PROFILES, profileConfig, selectGenreProfile } from './profiles';
import { buildTacticalEvents } from './events';
import { readSportsScene } from './sports';
import {
  SECONDARY_MAX_GAP,
  chooseExecutionBackend,
  decideSecondaryRun,
  detectRuntimeCapabilities,
  disableWebGpuForFallback,
  type ExecutionBackend,
  type ExecutionPreference,
  type RuntimeCapabilities,
} from './runtime';

export const VISION_MODEL_ID = 'onnx-community/rtdetr_v2_r18vd-ONNX';
export const VISION_MODEL_LABEL = 'rtdetr-v2-r18vd-int8';
export const VISION_MODEL_LICENSE = 'Apache-2.0';
export const VISION_MODEL_SIZE_MB = 21;
export const SECONDARY_MODEL_ID = 'Xenova/yolos-tiny';
export const SECONDARY_MODEL_LABEL = 'yolos-tiny-int8';
export const SECONDARY_MODEL_LICENSE = 'Apache-2.0';
export const SECONDARY_MODEL_BYTES = 9_661_148;
export const VISION_SCRIPT_URL =
  'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js';
export const VISION_WASM_PATH =
  'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/';
export const VISION_LOCAL_SCRIPT_URL = '/vendor/transformers.min.js';
export const VISION_LOCAL_WASM_PATH = '/vendor/';
export const VISION_MODEL_CACHE_NAME = 'aipetros-vision-models-v1';

export const RELIABLE_CONFIDENCE = 0.55;
export const HIGH_CONFIDENCE = 0.65;
export const MARKER_RELIABLE = 0.6;
export const DEFAULT_THRESHOLD = 0.35;
export const NMS_IOU = 0.45;
export const NMS_CONTAINMENT = 0.6;
export const CONFIRM_FRAMES = 2;

/** Configurable thresholds for the vision pipeline (Mission 07A). */
export interface VisionConfig {
  threshold: number;
  reliableConfidence: number;
  highConfidence: number;
  markerReliable: number;
  nmsIou: number;
  nmsContainment: number;
  confirmFrames: number;
  trackIouMin: number;
  trackCenterMax: number;
  trackMoveMin: number;
  regionDiffOccluded: number;
  sceneChangeDiff: number;
  maxMissed: number;
}

export const DEFAULT_VISION_CONFIG: VisionConfig = {
  threshold: DEFAULT_THRESHOLD,
  reliableConfidence: RELIABLE_CONFIDENCE,
  highConfidence: HIGH_CONFIDENCE,
  markerReliable: MARKER_RELIABLE,
  nmsIou: NMS_IOU,
  nmsContainment: NMS_CONTAINMENT,
  confirmFrames: CONFIRM_FRAMES,
  trackIouMin: TRACK_IOU_MIN,
  trackCenterMax: TRACK_CENTER_MAX,
  trackMoveMin: TRACK_MOVE_MIN,
  regionDiffOccluded: REGION_DIFF_OCCLUDED,
  sceneChangeDiff: SCENE_CHANGE_DIFF,
  maxMissed: TRACK_MAX_MISSED,
};

const UNIT_KEYS: Array<keyof VisionConfig> = [
  'threshold',
  'reliableConfidence',
  'highConfidence',
  'markerReliable',
  'nmsIou',
  'nmsContainment',
  'trackIouMin',
  'trackCenterMax',
  'trackMoveMin',
  'regionDiffOccluded',
  'sceneChangeDiff',
];

let activeConfig: VisionConfig = { ...DEFAULT_VISION_CONFIG };

function mergeConfig(base: VisionConfig, partial?: Partial<VisionConfig>): VisionConfig {
  const merged: VisionConfig = { ...base };
  if (!partial) return merged;
  for (const key of Object.keys(merged) as Array<keyof VisionConfig>) {
    const raw = partial[key];
    if (raw === undefined || raw === null) continue;
    const value = Number(raw);
    if (!Number.isFinite(value)) continue;
    if (UNIT_KEYS.includes(key)) merged[key] = Math.max(0, Math.min(1, value));
    else merged[key] = Math.max(1, Math.min(20, Math.round(value)));
  }
  return merged;
}

/** Sets the active thresholds (clamped) and returns the whole config. */
export function setVisionConfig(partial: Partial<VisionConfig>): VisionConfig {
  activeConfig = mergeConfig(activeConfig, partial);
  return { ...activeConfig };
}

export function getVisionConfig(): VisionConfig {
  return { ...activeConfig };
}

export function resetVisionConfig(): VisionConfig {
  activeConfig = { ...DEFAULT_VISION_CONFIG };
  return { ...activeConfig };
}

let activeProfileKey: GenreProfileKey = 'generic';

export function setActiveGenreProfile(key: GenreProfileKey): void {
  activeProfileKey = GENRE_PROFILES[key] ? key : 'generic';
}

export function getActiveGenreProfile(): GenreProfileKey {
  return activeProfileKey;
}

export function resetActiveGenreProfile(): void {
  activeProfileKey = 'generic';
}

export type MarkerName =
  | 'player'
  | 'teammate'
  | 'enemy'
  | 'health-item'
  | 'ammo-pickup'
  | 'objective';

export type MarkerColor = 'red' | 'orange' | 'yellow' | 'green' | 'cyan' | 'blue';

const COLOR_TO_MARKER: Record<MarkerColor, MarkerName> = {
  red: 'enemy',
  blue: 'teammate',
  green: 'player',
  cyan: 'health-item',
  orange: 'ammo-pickup',
  yellow: 'objective',
};

const VEHICLE_CLASSES = ['car', 'bicycle', 'motorbike', 'bus', 'train', 'truck', 'aeroplane', 'boat'];
const WEAPON_CLASSES = ['knife', 'baseball bat', 'scissors'];
const PICKUP_CLASSES = ['bottle', 'backpack', 'handbag', 'suitcase', 'cup', 'wine glass'];
const INTERACTIVE_CLASSES = [
  'cell phone', 'laptop', 'remote', 'keyboard', 'mouse', 'book', 'umbrella', 'frisbee',
];
const ENVIRONMENT_CLASSES = [
  'traffic light', 'stop sign', 'bench', 'chair', 'sofa', 'pottedplant', 'bed',
  'diningtable', 'tvmonitor', 'clock', 'vase', 'fire hydrant', 'parking meter',
];

/** Classifies one RGB pixel into a saturated marker colour family. */
export function classifyPixelColor(r: number, g: number, b: number): MarkerColor | null {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const value = max / 255;
  const saturation = max > 0 ? (max - min) / max : 0;
  if (value < 0.35 || saturation < 0.45) return null;
  let hue = 0;
  const delta = max - min;
  if (delta > 0) {
    if (max === r) hue = ((g - b) / delta + (g < b ? 6 : 0)) * 60;
    else if (max === g) hue = ((b - r) / delta + 2) * 60;
    else hue = ((r - g) / delta + 4) * 60;
  }
  if (hue < 15 || hue >= 340) return 'red';
  if (hue < 40) return 'orange';
  if (hue < 70) return 'yellow';
  if (hue < 165) return 'green';
  if (hue < 205) return 'cyan';
  if (hue < 265) return 'blue';
  return null;
}

/**
 * Samples the ring around a box and resolves the HUD marker colour. The band
 * runs from the box edge out to 8% of the frame; only saturated pixels count,
 * so a dark scene background does not win. Returns null when no colour covers
 * at least 4% of the band.
 */
export function sampleMarkerFromPixels(
  pixels: Uint8ClampedArray | number[],
  width: number,
  height: number,
  box: Rect,
): { marker: MarkerName; color: MarkerColor; confidence: number; coverage: number } | null {
  if (!width || !height || pixels.length < width * height * 4) return null;
  const pad = 0.08;
  const x0 = Math.max(0, Math.floor((box.x - pad) * width));
  const y0 = Math.max(0, Math.floor((box.y - pad) * height));
  const x1 = Math.min(width, Math.ceil((box.x + box.w + pad) * width));
  const y1 = Math.min(height, Math.ceil((box.y + box.h + pad) * height));
  const ix0 = Math.max(0, Math.floor(box.x * width));
  const iy0 = Math.max(0, Math.floor(box.y * height));
  const ix1 = Math.min(width, Math.ceil((box.x + box.w) * width));
  const iy1 = Math.min(height, Math.ceil((box.y + box.h) * height));
  if (x1 <= x0 || y1 <= y0) return null;
  const counts: Record<MarkerColor, number> = {
    red: 0, orange: 0, yellow: 0, green: 0, cyan: 0, blue: 0,
  };
  let sampled = 0;
  let colored = 0;
  for (let y = y0; y < y1; y += 2) {
    for (let x = x0; x < x1; x += 2) {
      if (x >= ix0 && x < ix1 && y >= iy0 && y < iy1) continue;
      const i = (y * width + x) * 4;
      sampled += 1;
      const color = classifyPixelColor(pixels[i], pixels[i + 1], pixels[i + 2]);
      if (!color) continue;
      counts[color] += 1;
      colored += 1;
    }
  }
  if (sampled === 0 || colored === 0) return null;
  const coverage = colored / sampled;
  if (coverage < 0.04) return null;
  const sorted = (Object.entries(counts) as Array<[MarkerColor, number]>).sort((a, b) => b[1] - a[1]);
  const [topColor, topCount] = sorted[0];
  const second = sorted[1] ? sorted[1][1] : 0;
  const share = topCount / colored;
  if (share < 0.55 || topCount < second * 1.4) return null;
  const confidence = Number(Math.min(1, share * (0.55 + Math.min(1, coverage / 0.14) * 0.45)).toFixed(2));
  if (confidence < 0.3) return null;
  return { marker: COLOR_TO_MARKER[topColor], color: topColor, confidence, coverage: Number(coverage.toFixed(3)) };
}

/**
 * Maps a COCO class + resolved marker to a game class. A person keeps the
 * neutral class when the ring is missing or weak; a pickup needs its ring to
 * say whether it is a health item or an ammo pickup.
 */
export function resolveGameClass(
  cocoLabel: string,
  marker: MarkerName | null,
  overrides?: Record<string, VisionClass>,
): VisionClass {
  const label = String(cocoLabel || '').toLowerCase().trim();
  if (overrides && overrides[label]) return overrides[label];
  if (label === 'person') {
    if (marker === 'player' || marker === 'teammate' || marker === 'enemy') return marker;
    return 'person';
  }
  if (VEHICLE_CLASSES.includes(label)) return 'vehicle';
  if (WEAPON_CLASSES.includes(label)) return 'weapon';
  if (PICKUP_CLASSES.includes(label)) {
    if (marker === 'health-item' || marker === 'ammo-pickup') return marker;
    return 'interactive-object';
  }
  if (label === 'sports ball') {
    return marker === 'objective' ? 'objective' : 'interactive-object';
  }
  if (ENVIRONMENT_CLASSES.includes(label)) return 'environment-object';
  if (INTERACTIVE_CLASSES.includes(label)) return 'interactive-object';
  return 'environment-object';
}

interface RawModelDetection {
  label?: string;
  score?: number;
  box?: { xmin?: number; ymin?: number; xmax?: number; ymax?: number };
}

/** Turns the detector's raw output into normalised VisionDetections. */
export function mapModelDetections(
  raw: RawModelDetection[],
  params: {
    frameIndex: number;
    timestamp: string;
    width: number;
    height: number;
    pixels?: Uint8ClampedArray | number[] | null;
    classOverrides?: Record<string, VisionClass>;
  },
): VisionDetection[] {
  const out: VisionDetection[] = [];
  const width = Math.max(1, params.width);
  const height = Math.max(1, params.height);
  for (const entry of raw) {
    const label = String(entry.label || '').toLowerCase().trim();
    const score = Number(entry.score ?? 0);
    const box = entry.box || {};
    if (!label || !Number.isFinite(score)) continue;
    const xmin = Number(box.xmin ?? 0);
    const ymin = Number(box.ymin ?? 0);
    const xmax = Number(box.xmax ?? 0);
    const ymax = Number(box.ymax ?? 0);
    if (xmax <= xmin || ymax <= ymin) continue;
    const norm: Rect = {
      x: Number(Math.max(0, Math.min(1, xmin / width)).toFixed(4)),
      y: Number(Math.max(0, Math.min(1, ymin / height)).toFixed(4)),
      w: Number(Math.max(0, Math.min(1, (xmax - xmin) / width)).toFixed(4)),
      h: Number(Math.max(0, Math.min(1, (ymax - ymin) / height)).toFixed(4)),
    };
    const markerSample =
      params.pixels && params.pixels.length >= width * height * 4
        ? sampleMarkerFromPixels(params.pixels, width, height, norm)
        : null;
    const marker =
      markerSample && markerSample.confidence >= MARKER_RELIABLE ? markerSample.marker : null;
    const className = resolveGameClass(label, marker, params.classOverrides);
    const clipped =
      norm.x <= 0.005 || norm.y <= 0.005 || norm.x + norm.w >= 0.995 || norm.y + norm.h >= 0.995;
    const reliableMarker = Boolean(markerSample && markerSample.confidence >= MARKER_RELIABLE);
    out.push({
      id: `det-${params.frameIndex}-${out.length + 1}`,
      className,
      cocoClass: label,
      box: norm,
      confidence: Number(Math.max(0, Math.min(1, score)).toFixed(3)),
      timestamp: params.timestamp,
      trackId: null,
      source: 'model',
      model: VISION_MODEL_LABEL,
      visibility: clipped ? 'partial' : 'visible',
      frameIndex: params.frameIndex,
      verified: reliableMarker,
      marker: reliableMarker && markerSample ? `${markerSample.marker}@${markerSample.confidence}` : undefined,
    });
  }
  return out;
}

function nmsRank(detection: VisionDetection, classRankBoost?: Record<string, number>): number {
  const boost =
    classRankBoost?.[String(detection.cocoClass || '').toLowerCase()] ??
    classRankBoost?.[detection.className] ??
    0;
  return detection.confidence + (detection.verified ? 0.25 : 0) + boost;
}

export interface NmsOptions {
  iouThreshold?: number;
  containmentThreshold?: number;
  classRankBoost?: Record<string, number>;
  classNms?: Record<string, { iou: number; containment: number }>;
}

export interface NmsResult {
  kept: VisionDetection[];
  removed: VisionDetection[];
}

/**
 * Non-Maximum Suppression over overlapping regions. A lower-ranked
 * detection (lower confidence; a ring-verified detection ranks above an
 * unverified one; a profile may add a per-class rank boost) is removed when
 * it overlaps a kept detection by IoU or when one box sits inside the other
 * (intersection over the smaller area). Class-agnostic on purpose: the same
 * object must not survive twice under two COCO classes or twice under one.
 * Thresholds and per-class overrides are configurable; a threshold of 1
 * disables that criterion.
 */
export function nonMaxSuppression(
  detections: VisionDetection[],
  options: NmsOptions = {},
): NmsResult {
  const config = getVisionConfig();
  const iouThreshold = options.iouThreshold ?? config.nmsIou;
  const containmentThreshold = options.containmentThreshold ?? config.nmsContainment;
  const classRankBoost = options.classRankBoost;
  const classNms = options.classNms;
  const order = detections
    .map((detection, index) => ({ detection, index }))
    .sort((a, b) => nmsRank(b.detection, classRankBoost) - nmsRank(a.detection, classRankBoost) || a.index - b.index);
  const kept: VisionDetection[] = [];
  const removed: VisionDetection[] = [];
  for (const entry of order) {
    const box = entry.detection.box;
    const candidateClasses = [
      String(entry.detection.cocoClass || '').toLowerCase(),
      entry.detection.className,
    ];
    const suppressed = kept.some((other) => {
      const otherClasses = [String(other.cocoClass || '').toLowerCase(), other.className];
      let override: { iou: number; containment: number } | null = null;
      for (const key of [...candidateClasses, ...otherClasses]) {
        if (classNms && classNms[key]) {
          override = classNms[key];
          break;
        }
      }
      const iouMin = override ? override.iou : iouThreshold;
      const containmentMin = override ? override.containment : containmentThreshold;
      return (
        rectIou(other.box, box) >= iouMin ||
        intersectionOverMin(other.box, box) >= containmentMin
      );
    });
    if (suppressed) removed.push(entry.detection);
    else kept.push(entry.detection);
  }
  return { kept, removed };
}

/**
 * Whether one detection is strong enough to drive a decision. A single
 * low-confidence detection is a candidate only; a high-confidence or
 * corroborated detection can be used. A detection that is not yet confirmed
 * over frames (confirmed === false) is a candidate too. The active genre
 * profile may lower the reliable threshold for a specific object class (for
 * example a ring-verified sports ball), while neutral classes stay
 * candidates.
 */
export function isReliableDetection(detection: VisionDetection): boolean {
  const config = activeConfig;
  const profile = profileConfig(activeProfileKey);
  if (detection.confirmed === false) return false;
  if (detection.visibility === 'unknown') return false;
  if (detection.className === 'person' || detection.className === 'interactive-object') return false;
  const coco = String(detection.cocoClass || '').toLowerCase();
  const classMin =
    profile.detection.classReliable[coco] ?? profile.detection.classReliable[detection.className];
  const minConfidence =
    classMin !== undefined ? Math.min(config.reliableConfidence, classMin) : config.reliableConfidence;
  if (detection.confidence < minConfidence) return false;
  const classHigh =
    (profile.detection.classHigh && (profile.detection.classHigh[coco] ?? profile.detection.classHigh[detection.className])) ??
    config.highConfidence;
  return detection.verified || detection.confidence >= classHigh;
}

/** State fields derived from the visual summary, with source and confidence. */
export function visionStateFields(params: {
  status: 'ready' | 'unavailable';
  detections: VisionDetection[];
  tracks: VisionTrack[];
  changes: SceneChangeEvent[];
  timestamp: string;
  model: string;
}): GameStateField[] {
  const { status, detections, tracks, changes, timestamp, model } = params;
  if (status !== 'ready') return [];
  const fields: GameStateField[] = [];
  const present = detections.filter((detection) => detection.confirmed !== false);
  const reliable = present.filter(isReliableDetection);
  const push = (
    key: GameStateField['key'],
    value: string,
    confidence: number,
    source: GameStateField['source'],
    verified: boolean,
  ) => {
    if (!value) return;
    fields.push({
      key,
      value,
      confidence: Number(Math.max(0, Math.min(1, confidence)).toFixed(2)),
      source,
      at: timestamp,
      confirmed: true,
      verified,
    });
  };
  const byClass = (className: VisionClass) => present.filter((d) => d.className === className);
  const reliableOf = (className: VisionClass) => reliable.filter((d) => d.className === className);
  void reliableOf;
  const bestConfidence = (list: VisionDetection[]) =>
    list.length ? Math.max(...list.map((d) => d.confidence)) : 0;
  const trackVerified = (list: VisionDetection[]) =>
    list.some((d) => {
      const track = tracks.find((t) => t.id === d.trackId);
      return Boolean(track && track.seenFrames >= 2);
    });

  const players = byClass('player');
  if (players.length) {
    const track = players.map((d) => tracks.find((t) => t.id === d.trackId)).find(Boolean);
    push(
      'player',
      `player detected (${players.length}, track ${players[0].trackId || 'none'}${track ? ` seen ${track.seenFrames}f` : ''})`,
      bestConfidence(players),
      'vision',
      trackVerified(players),
    );
  }
  const enemies = byClass('enemy');
  if (enemies.length) {
    push(
      'visibleEnemies',
      `${enemies.length} enemy detected by vision (${enemies.map((d) => d.trackId || 'untracked').join(', ')})`,
      bestConfidence(enemies),
      'vision',
      trackVerified(enemies),
    );
  }
  const teammates = byClass('teammate');
  if (teammates.length) {
    push(
      'visibleTeammates',
      `${teammates.length} teammate detected by vision (${teammates.map((d) => d.trackId || 'untracked').join(', ')})`,
      bestConfidence(teammates),
      'vision',
      trackVerified(teammates),
    );
  }
  const weapons = byClass('weapon');
  if (weapons.length) {
    push('weapons', `weapon detected (${weapons.map((d) => d.cocoClass).join(', ')})`, bestConfidence(weapons), 'vision', trackVerified(weapons));
  }
  const pickups = [...byClass('health-item'), ...byClass('ammo-pickup')];
  if (pickups.length) {
    push(
      'pickups',
      pickups.map((d) => `${d.className} (${d.cocoClass})`).join('; '),
      bestConfidence(pickups),
      'vision',
      trackVerified(pickups),
    );
  }
  const vehicles = byClass('vehicle');
  if (vehicles.length) {
    push(
      'vehicles',
      `vehicle detected (${vehicles.map((d) => d.cocoClass).join(', ')})`,
      bestConfidence(vehicles),
      'vision',
      trackVerified(vehicles),
    );
  }
  const objectives = byClass('objective');
  if (objectives.length) {
    push('objective', `objective object detected by vision (${objectives.map((d) => d.cocoClass).join(', ')})`, bestConfidence(objectives), 'vision', trackVerified(objectives));
  }
  const environment = byClass('environment-object');
  if (environment.length) {
    push(
      'environment',
      environment.map((d) => d.cocoClass).join(', '),
      bestConfidence(environment),
      'vision',
      trackVerified(environment),
    );
  }
  const moved = tracks.filter(
    (track) =>
      track.confirmed !== false && track.displacement >= 0.04 && track.seenFrames >= 2,
  );
  if (moved.length) {
    push(
      'tracking',
      moved
        .slice(0, 4)
        .map(
          (track) =>
            `${track.className} ${track.id} moved dx=${track.movement?.dx ?? 0} dy=${track.movement?.dy ?? 0} over ${track.seenFrames}f`,
        )
        .join('; '),
      Math.max(...moved.map((track) => (track.movement?.speed ?? 0) > 0 ? 0.7 : 0.4)),
      'tracking',
      true,
    );
  }
  const events = changes.filter((event) => event.kind === 'entered' || event.kind === 'exited' || event.kind === 'occluded' || event.kind === 'environment-change');
  if (events.length) {
    push(
      'temporal',
      events.map((event) => `${event.kind}:${event.subject}`).join('; '),
      Math.max(...events.map((event) => event.confidence)),
      'temporal',
      true,
    );
  }
  void model;
  return fields.slice(0, 10);
}

type DetectorFn = (
  input: unknown,
  options?: { threshold?: number; percentage?: boolean },
) => Promise<RawModelDetection[]>;

interface TransformersModule {
  env: Record<string, unknown>;
  pipeline: (
    task: string,
    model: string,
    options?: Record<string, unknown>,
  ) => Promise<DetectorFn>;
}

interface DetectorLoad {
  detector: DetectorFn;
  loadMs: number;
  backend: ExecutionBackend;
  requested: ExecutionPreference;
  fallback: boolean;
  fallbackError?: string;
  reason: string;
}

interface ModelCacheState {
  enabled: boolean;
  hits: number;
  misses: number;
  stores: number;
}

const modelCacheState: ModelCacheState = { enabled: false, hits: 0, misses: 0, stores: 0 };
let fetchWrapped = false;
let localRuntime = false;

/** Serves local /models and /vendor assets from Cache Storage first. */
function installModelCache(): void {
  if (typeof window === 'undefined' || fetchWrapped) return;
  if (typeof caches === 'undefined') return;
  const baseFetch = window.fetch.bind(window);
  const cacheable = (url: string): boolean => {
    try {
      const parsed = new URL(url, window.location.href);
      if (parsed.origin !== window.location.origin) return false;
      return parsed.pathname.startsWith('/models/') || parsed.pathname.startsWith('/vendor/');
    } catch {
      return false;
    }
  };
  window.fetch = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url =
      typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const method = (init?.method || (input instanceof Request ? input.method : 'GET')).toUpperCase();
    const range = input instanceof Request ? input.headers.get('range') : null;
    if (method !== 'GET' || range || !cacheable(url)) return baseFetch(input, init);
    try {
      const key = new URL(url, window.location.href).href;
      const cache = await caches.open(VISION_MODEL_CACHE_NAME);
      const hit = await cache.match(key);
      if (hit) {
        modelCacheState.hits += 1;
        return hit.clone();
      }
      modelCacheState.misses += 1;
      const response = await baseFetch(input, init);
      if (response && response.ok) {
        try {
          await cache.put(key, response.clone());
          modelCacheState.stores += 1;
        } catch {
          // A full or private cache is not fatal: the response is still used.
        }
      }
      return response;
    } catch {
      return baseFetch(input, init);
    }
  }) as typeof window.fetch;
  fetchWrapped = true;
  modelCacheState.enabled = true;
}

export function visionCacheStats(): ModelCacheState {
  return { ...modelCacheState };
}

export async function clearVisionModelCache(): Promise<void> {
  if (typeof caches === 'undefined') return;
  try {
    await caches.delete(VISION_MODEL_CACHE_NAME);
  } catch {
    // Nothing to clear or the cache API is unavailable.
  }
}

async function configureTransformers(module: TransformersModule, local: boolean): Promise<void> {
  try {
    const env = module.env as {
      allowRemoteModels?: boolean;
      allowLocalModels?: boolean;
      localModelPath?: string;
      backends?: { onnx?: { wasm?: { wasmPaths?: string } } };
    };
    env.allowLocalModels = true;
    env.allowRemoteModels = true;
    env.localModelPath = '/models/';
    if (env.backends?.onnx?.wasm) {
      env.backends.onnx.wasm.wasmPaths = local ? VISION_LOCAL_WASM_PATH : VISION_WASM_PATH;
    }
  } catch {
    // Env may be read-only in a future build; defaults still work.
  }
}

let importer: Promise<TransformersModule | null> | null = null;
let freshImporter: Promise<TransformersModule | null> | null = null;
let detectorPromise: Promise<DetectorLoad | null> | null = null;
let lastError = '';
let activeExecutionPreference: ExecutionPreference = 'auto';
let runtimeCapabilitiesPromise: Promise<RuntimeCapabilities> | null = null;

export function setExecutionPreference(preference: ExecutionPreference): void {
  activeExecutionPreference = preference;
}

export function getExecutionPreference(): ExecutionPreference {
  return activeExecutionPreference;
}

export function detectVisionRuntimeCapabilities(): Promise<RuntimeCapabilities> {
  if (!runtimeCapabilitiesPromise) runtimeCapabilitiesPromise = detectRuntimeCapabilities();
  return runtimeCapabilitiesPromise;
}

async function importTransformers(fresh: boolean): Promise<TransformersModule> {
  installModelCache();
  const suffix = fresh ? '?runtime=wasm-fallback' : '';
  const attempts = [
    { url: `${VISION_LOCAL_SCRIPT_URL}${suffix}`, local: true },
    { url: `${VISION_SCRIPT_URL}${suffix}`, local: false },
  ];
  if (fresh) {
    attempts.push(
      { url: VISION_LOCAL_SCRIPT_URL, local: true },
      { url: VISION_SCRIPT_URL, local: false },
    );
  }
  let firstError = '';
  for (const attempt of attempts) {
    try {
      const module = (await import(/* @vite-ignore */ attempt.url)) as unknown as TransformersModule;
      localRuntime = attempt.local;
      await configureTransformers(module, attempt.local);
      return module;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (!firstError) firstError = message;
    }
  }
  throw new Error(firstError || 'transformers.js could not be imported');
}

async function loadTransformers(fresh = false): Promise<TransformersModule | null> {
  if (typeof window === 'undefined') return null;
  if (fresh) {
    if (!freshImporter) {
      freshImporter = importTransformers(true).catch((error) => {
        lastError = error instanceof Error ? error.message : String(error);
        freshImporter = null;
        return null;
      });
    }
    return freshImporter;
  }
  if (!importer) {
    importer = importTransformers(false).catch((error) => {
      lastError = error instanceof Error ? error.message : String(error);
      importer = null;
      return null;
    });
  }
  return importer;
}

async function detectWithBackend(
  module: TransformersModule,
  modelId: string,
  backend: ExecutionBackend,
): Promise<DetectorFn> {
  const timeoutMs = backend === 'webgpu' ? 25_000 : 60_000;
  return Promise.race([
    module.pipeline('object-detection', modelId, {
      dtype: 'q8',
      device: backend,
    }),
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error(`the detector load timed out after ${timeoutMs / 1000}s (${backend})`)), timeoutMs),
    ),
  ]);
}

async function recoverOnWasm(modelId: string, cause: string): Promise<DetectorLoad | null> {
  disableWebGpuForFallback();
  const module = (await loadTransformers(true)) || (await loadTransformers());
  if (!module) return null;
  const started = performance.now();
  const detector = await detectWithBackend(module, modelId, 'wasm');
  return {
    detector,
    loadMs: Math.round(performance.now() - started),
    backend: 'wasm',
    requested: activeExecutionPreference,
    fallback: true,
    fallbackError: cause,
    reason: 'WebGPU inference failed; recovered with the WASM CPU fallback',
  };
}

async function createDetector(modelId: string): Promise<DetectorLoad | null> {
  const module = await loadTransformers();
  if (!module) return null;
  const capabilities = await detectVisionRuntimeCapabilities();
  const choice = chooseExecutionBackend(activeExecutionPreference, capabilities);
  const started = performance.now();
  try {
    const detector = await detectWithBackend(module, modelId, choice.backend);
    return {
      detector,
      loadMs: Math.round(performance.now() - started),
      backend: choice.backend,
      requested: choice.requested,
      fallback: choice.fallback,
      reason: choice.reason,
    };
  } catch (error) {
    const firstError = error instanceof Error ? error.message : String(error);
    if (choice.backend === 'webgpu') {
      try {
        disableWebGpuForFallback();
        const fallbackModule = await loadTransformers(true);
        const detector = await detectWithBackend(fallbackModule || module, modelId, 'wasm');
        return {
          detector,
          loadMs: Math.round(performance.now() - started),
          backend: 'wasm',
          requested: choice.requested,
          fallback: true,
          fallbackError: firstError,
          reason: 'WebGPU initialization failed; recovered with the WASM CPU fallback',
        };
      } catch (fallbackError) {
        const message = fallbackError instanceof Error ? fallbackError.message : String(fallbackError);
        throw new Error(`${firstError}; WASM fallback also failed: ${message}`);
      }
    }
    throw error;
  }
}

/** Loads the detector once per page; returns null and sets lastError on failure. */
export async function loadVisionDetector(): Promise<DetectorLoad | null> {
  if (detectorPromise) return detectorPromise;
  detectorPromise = (async () => {
    try {
      const loaded = await createDetector(VISION_MODEL_ID);
      if (!loaded) return null;
      lastError = '';
      return loaded;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
      detectorPromise = null;
      return null;
    }
  })();
  return detectorPromise;
}

export function visionLastError(): string {
  return lastError;
}

let secondaryPromise: Promise<DetectorLoad | null> | null = null;
let secondaryError = '';
let primaryRuntime: DetectorLoad | null = null;
let secondaryRuntime: DetectorLoad | null = null;

/** Loads the secondary detector once per page; harmless when unavailable. */
export async function loadSecondaryDetector(): Promise<DetectorLoad | null> {
  if (secondaryPromise) return secondaryPromise;
  secondaryPromise = (async () => {
    try {
      const loaded = await createDetector(SECONDARY_MODEL_ID);
      if (!loaded) {
        secondaryError = lastError || 'transformers.js could not be loaded';
        return null;
      }
      secondaryError = '';
      return loaded;
    } catch (error) {
      secondaryError = error instanceof Error ? error.message : String(error);
      secondaryPromise = null;
      return null;
    }
  })();
  return secondaryPromise;
}

export function secondaryLastError(): string {
  return secondaryError;
}

interface SchedulerState {
  lastSecondaryFrame: number;
  lastProfile: GenreProfileKey | '';
  runs: number;
  skips: number;
  lastAccepted: number;
  lastSkipReason: string;
}

const schedulerState: SchedulerState = {
  lastSecondaryFrame: -1,
  lastProfile: '',
  runs: 0,
  skips: 0,
  lastAccepted: 0,
  lastSkipReason: '',
};

export function resetVisionScheduler(): void {
  schedulerState.lastSecondaryFrame = -1;
  schedulerState.lastProfile = '';
  schedulerState.runs = 0;
  schedulerState.skips = 0;
  schedulerState.lastAccepted = 0;
  schedulerState.lastSkipReason = '';
}

export function visionSchedulerStats(): {
  runs: number;
  skips: number;
  lastSecondaryFrame: number;
  lastSkipReason: string;
} {
  return {
    runs: schedulerState.runs,
    skips: schedulerState.skips,
    lastSecondaryFrame: schedulerState.lastSecondaryFrame,
    lastSkipReason: schedulerState.lastSkipReason,
  };
}

async function runDetector(
  detector: DetectorFn,
  canvas: HTMLCanvasElement,
  threshold: number,
): Promise<RawModelDetection[]> {
  const options = { threshold, percentage: false };
  try {
    const output = await Promise.race([
      detector(canvas, options),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('the detector timed out after 25s')), 25_000),
      ),
    ]);
    return Array.isArray(output) ? output : [];
  } catch (canvasError) {
    // Some ONNX builds only accept an image URL; a data URL is the fallback.
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    const output = await Promise.race([
      detector(dataUrl, options),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('the detector timed out after 25s')), 25_000),
      ),
    ]);
    void canvasError;
    return Array.isArray(output) ? output : [];
  }
}

interface FrameMetrics {
  health?: number | null;
  ammo?: number | null;
  reserve?: number | null;
  fuel?: number | null;
  gold?: number | null;
  level?: number | null;
}

export interface VisualFrameRead {
  result: VisionFrameResult;
  pixels: Uint8ClampedArray | null;
}

/**
 * Reads one frame: runs the real primary detector on the canvas, then the
 * profile's secondary detector when one is configured (Sports uses
 * yolos-tiny for the ball and persons; a secondary failure is recorded and
 * the primary detections still work). Detections are mapped with the marker
 * classifier, profile-aware NMS removes duplicates, the tracker keeps stable
 * ids, the Sports pipeline reads its entities and the profile's tactical
 * events are interpreted from measured values only. When the primary model
 * cannot run the result is honestly unavailable, with tracks carried over
 * and no digits invented.
 */
export async function readVisualFrame(params: {
  canvas: HTMLCanvasElement;
  frameIndex: number;
  timestamp: string;
  threshold?: number;
  config?: Partial<VisionConfig>;
  profile?: ProfileSelection;
  secondaryEnabled?: boolean;
  ocrLines?: Array<{ text: string; confidence: number }>;
  metrics?: FrameMetrics | null;
  previousMetrics?: FrameMetrics | null;
  previousTracks?: VisionTrack[];
  previousPixels?: Uint8ClampedArray | null;
  previousWidth?: number;
  previousHeight?: number;
}): Promise<VisualFrameRead> {
  const { canvas, frameIndex, timestamp } = params;
  const config = mergeConfig(activeConfig, params.config);
  const selection = params.profile || selectGenreProfile({});
  const profileKey = selection.profile;
  const profile = profileConfig(profileKey);
  activeProfileKey = profileKey;
  const width = canvas.width;
  const height = canvas.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D | null;
  const imageData = ctx ? ctx.getImageData(0, 0, width, height) : null;
  const pixels = imageData ? imageData.data : null;
  const readMemory = () => {
    const memory = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
    return memory ? Number((memory.usedJSHeapSize / (1024 * 1024)).toFixed(1)) : null;
  };
  const memoryMb = readMemory();
  const threshold = params.threshold ?? Math.min(config.threshold, profile.detection.threshold);

  const previousPixels = params.previousPixels || null;
  const sameSize =
    Boolean(previousPixels) &&
    params.previousWidth === width &&
    params.previousHeight === height &&
    previousPixels!.length === width * height * 4;
  let frameDiff = 0;
  if (sameSize && pixels) {
    frameDiff = frameDiffRgba(previousPixels!, pixels);
  }
  const regionDiff =
    sameSize && pixels
      ? (box: Rect) => regionDiffRgba(previousPixels!, pixels, width, height, box)
      : undefined;

  const base = {
    frameIndex,
    timestamp,
    model: VISION_MODEL_LABEL,
    modelLicense: VISION_MODEL_LICENSE,
    frameDiff: Number(frameDiff.toFixed(4)),
    sceneChange: frameIndex > 0 && frameDiff >= config.sceneChangeDiff,
    memoryMb,
    profile: selection,
  };

  let loaded = await loadVisionDetector();
  if (!loaded) {
    return unavailableFrame(base, params.previousTracks || [], lastError || 'the detector could not be loaded', pixels);
  }
  primaryRuntime = loaded;
  let raw: RawModelDetection[] = [];
  const started = performance.now();
  try {
    raw = await runDetector(loaded.detector, canvas, threshold);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (loaded.backend === 'webgpu') {
      try {
        const recovered = await recoverOnWasm(VISION_MODEL_ID, message);
        if (recovered) {
          loaded = recovered;
          primaryRuntime = recovered;
          detectorPromise = Promise.resolve(recovered);
          raw = await runDetector(recovered.detector, canvas, threshold);
        } else {
          lastError = message;
          return unavailableFrame(base, params.previousTracks || [], message, pixels);
        }
      } catch (fallbackError) {
        const failure = fallbackError instanceof Error ? fallbackError.message : String(fallbackError);
        lastError = `${message}; WASM fallback failed: ${failure}`;
        return unavailableFrame(base, params.previousTracks || [], lastError, pixels);
      }
    } else {
      lastError = message;
      return unavailableFrame(base, params.previousTracks || [], message, pixels);
    }
  }
  const latencyMs = Math.round(performance.now() - started);
  const mapped = mapModelDetections(raw, {
    frameIndex,
    timestamp,
    width,
    height,
    pixels,
    classOverrides: profile.detection.classOverrides,
  });
  const secondaryInfo = (): Pick<
    SecondaryModelRead,
    'backend' | 'fallback' | 'fallbackError' | 'loadMs'
  > =>
    secondaryRuntime
      ? {
          backend: secondaryRuntime.backend,
          fallback: secondaryRuntime.fallback,
          fallbackError: secondaryRuntime.fallbackError,
          loadMs: secondaryRuntime.loadMs,
        }
      : {};
  let secondaryRead: SecondaryModelRead = {
    id: SECONDARY_MODEL_ID,
    label: SECONDARY_MODEL_LABEL,
    license: SECONDARY_MODEL_LICENSE,
    status: 'disabled',
    detections: 0,
    accepted: 0,
    rejected: 0,
    ran: false,
    scheduled: Boolean(profile.secondary.model && params.secondaryEnabled !== false),
    ...secondaryInfo(),
  };
  let secondaryDetections: VisionDetection[] = [];
  if (!profile.secondary.model) {
    secondaryRead.skipReason = 'no specialized detector is configured for this genre profile';
  } else if (params.secondaryEnabled === false) {
    secondaryRead.skipReason = 'the visitor turned the specialized detector off';
  } else {
    const previewNms = nonMaxSuppression(mapped, {
      iouThreshold: profile.detection.nmsIou,
      containmentThreshold: profile.detection.nmsContainment,
      classRankBoost: profile.detection.classRankBoost,
      classNms: profile.detection.classNms,
    });
    const schedule = decideSecondaryRun({
      enabled: true,
      profile: profileKey,
      frameIndex,
      sceneChange: base.sceneChange,
      detections: previewNms.kept,
      tracks: params.previousTracks || [],
      lastSecondaryFrame: schedulerState.lastSecondaryFrame,
      lastProfile: schedulerState.lastProfile,
      expectedClasses: profile.secondary.classes,
      reliableConfidence: config.reliableConfidence,
      maxGap: SECONDARY_MAX_GAP,
    });
    if (!schedule.run) {
      schedulerState.skips += 1;
      schedulerState.lastSkipReason = schedule.reason;
      const skippedStatus = secondaryRuntime
        ? 'ready'
        : secondaryError
          ? 'unavailable'
          : 'disabled';
      secondaryRead = {
        ...secondaryRead,
        status: skippedStatus,
        error:
          skippedStatus === 'unavailable'
            ? secondaryError || 'the secondary detector could not be loaded'
            : undefined,
        latencyMs: 0,
        scheduled: false,
        skipReason: schedule.reason,
      };
    } else {
      schedulerState.lastSecondaryFrame = frameIndex;
      schedulerState.runs += 1;
      const loadedSecondary = await loadSecondaryDetector();
      if (!loadedSecondary) {
        schedulerState.lastAccepted = 0;
        secondaryRead = {
          ...secondaryRead,
          status: 'unavailable',
          error: secondaryLastError() || 'the secondary detector could not be loaded',
          scheduled: true,
          skipReason: 'the specialized detector could not be loaded; primary detections remain in use',
        };
      } else {
        secondaryRuntime = loadedSecondary;
        const secondaryStarted = performance.now();
        try {
          const secondaryRaw = await runDetector(
            loadedSecondary.detector,
            canvas,
            profile.detection.threshold,
          );
          const secondaryLatency = Math.round(performance.now() - secondaryStarted);
          const mappedSecondary = mapModelDetections(secondaryRaw, {
            frameIndex,
            timestamp,
            width,
            height,
            pixels,
            classOverrides: profile.detection.classOverrides,
          });
          const wanted = profile.secondary.classes.map((entry) => entry.toLowerCase());
          // A neutral person from the secondary model (no ring colour) is a
          // low-confidence duplicate of the primary detector; keep the variants
          // that carry a game class (for Sports the ball/objective and the
          // ring-classified players/teammates) and let NMS remove duplicates.
          const accepted = mappedSecondary.filter(
            (detection) =>
              wanted.includes(String(detection.cocoClass || '').toLowerCase()) &&
              detection.className !== 'person',
          );
          secondaryDetections = accepted.map((detection) => ({
            ...detection,
            model: SECONDARY_MODEL_LABEL,
          }));
          schedulerState.lastAccepted = accepted.length;
          secondaryRead = {
            id: SECONDARY_MODEL_ID,
            label: SECONDARY_MODEL_LABEL,
            license: SECONDARY_MODEL_LICENSE,
            status: 'ready',
            ...secondaryInfo(),
            latencyMs: secondaryLatency,
            detections: mappedSecondary.length,
            accepted: accepted.length,
            rejected: mappedSecondary.length - accepted.length,
            ran: true,
            scheduled: true,
          };
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          secondaryRead = {
            ...secondaryRead,
            status: 'unavailable',
            error: message,
            latencyMs: Math.round(performance.now() - secondaryStarted),
            ran: true,
            scheduled: true,
          };
        }
      }
    }
  }
  schedulerState.lastProfile = profileKey;
  const allMapped = [...mapped, ...secondaryDetections];
  const nms = nonMaxSuppression(allMapped, {
    iouThreshold: profile.detection.nmsIou,
    containmentThreshold: profile.detection.nmsContainment,
    classRankBoost: profile.detection.classRankBoost,
    classNms: profile.detection.classNms,
  });
  const detections = nms.kept.map((detection, index) => ({
    ...detection,
    id: `det-${frameIndex}-${index + 1}`,
  }));
  const update = applyTracking({
    previousTracks: params.previousTracks || [],
    detections,
    frameIndex,
    timestamp,
    frameDiff: base.frameDiff,
    regionDiff,
    trackIouMin: profile.detection.trackIouMin ?? config.trackIouMin,
    trackCenterMax: profile.detection.trackCenterMax ?? config.trackCenterMax,
    trackMoveMin: profile.detection.trackMoveMin,
    regionDiffOccluded: config.regionDiffOccluded,
    maxMissed: config.maxMissed,
    confirmFrames: profile.detection.confirmFrames,
    duplicateIouMin: profile.detection.nmsIou,
    duplicateContainment: profile.detection.nmsContainment,
    sceneChangeThreshold: config.sceneChangeDiff,
  });
  const sports =
    profileKey === 'sports'
      ? readSportsScene({
          detections,
          tracks: update.tracks,
          changes: update.changes,
          frameIndex,
          timestamp,
          currentHealth: params.metrics?.health ?? null,
          previousHealth: params.previousMetrics?.health ?? null,
        })
      : undefined;
  const events = buildTacticalEvents({
    profile: profileKey,
    detections,
    tracks: update.tracks,
    changes: update.changes,
    frameIndex,
    timestamp,
    ocrLines: params.ocrLines,
    metrics: params.metrics,
    previousMetrics: params.previousMetrics,
    sports: sports || null,
    sportsEnabled: profileKey === 'sports',
  });
  const totalLatencyMs = latencyMs + (secondaryRead.latencyMs || 0);
  const finalMemory = readMemory();
  const capabilities = await detectVisionRuntimeCapabilities();
  const runtime: RuntimeRead = {
    backend: loaded.backend,
    requested: loaded.requested,
    fallback: loaded.fallback,
    reason: loaded.reason,
    fallbackError: loaded.fallbackError,
    webgpuAvailable: capabilities.webgpu,
    wasmAvailable: capabilities.wasm,
    threads: capabilities.threads,
    scheduler: {
      runs: schedulerState.runs,
      skips: schedulerState.skips,
      lastSecondaryFrame: schedulerState.lastSecondaryFrame,
      lastSkipReason: schedulerState.lastSkipReason,
    },
    cache: {
      ...visionCacheStats(),
      localRuntime,
    },
  };
  return {
    pixels,
    result: {
      ...base,
      memoryMb: finalMemory ?? memoryMb,
      status: 'ready',
      latencyMs,
      totalLatencyMs,
      loadMs: loaded.loadMs,
      rawCount: mapped.length + (secondaryRead.detections || 0),
      suppressedCount: nms.removed.length,
      detections,
      tracks: update.tracks,
      changes: update.changes,
      secondary: secondaryRead,
      events,
      sports,
      runtime,
    },
  };
}

function unavailableFrame(
  base: {
    frameIndex: number;
    timestamp: string;
    model: string;
    modelLicense: string;
    frameDiff: number;
    sceneChange: boolean;
    memoryMb: number | null;
    profile?: ProfileSelection;
  },
  previousTracks: VisionTrack[],
  error: string,
  pixels: Uint8ClampedArray | null,
): VisualFrameRead {
  return {
    pixels,
    result: {
      ...base,
      status: 'unavailable',
      error,
      latencyMs: 0,
      detections: [],
      tracks: previousTracks.map((track) => ({
        ...track,
        state: track.state === 'exited' ? 'exited' : 'lost',
      })),
      changes: [],
    },
  };
}
