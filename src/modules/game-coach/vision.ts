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
  Rect,
  SceneChangeEvent,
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

export const VISION_MODEL_ID = 'onnx-community/rtdetr_v2_r18vd-ONNX';
export const VISION_MODEL_LABEL = 'rtdetr-v2-r18vd-int8';
export const VISION_MODEL_LICENSE = 'Apache-2.0';
export const VISION_MODEL_SIZE_MB = 21;
export const VISION_SCRIPT_URL =
  'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js';
export const VISION_WASM_PATH =
  'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/';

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
): VisionClass {
  const label = String(cocoLabel || '').toLowerCase().trim();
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
    const className = resolveGameClass(label, marker);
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

function nmsRank(detection: VisionDetection): number {
  return detection.confidence + (detection.verified ? 0.25 : 0);
}

export interface NmsOptions {
  iouThreshold?: number;
  containmentThreshold?: number;
}

export interface NmsResult {
  kept: VisionDetection[];
  removed: VisionDetection[];
}

/**
 * Non-Maximum Suppression over overlapping regions. A lower-ranked
 * detection (lower confidence; a ring-verified detection ranks above an
 * unverified one) is removed when it overlaps a kept detection by IoU or
 * when one box sits inside the other (intersection over the smaller area).
 * Class-agnostic on purpose: the same object must not survive twice under
 * two COCO classes or twice under one. Thresholds are configurable; a
 * threshold of 1 disables that criterion.
 */
export function nonMaxSuppression(
  detections: VisionDetection[],
  options: NmsOptions = {},
): NmsResult {
  const config = getVisionConfig();
  const iouThreshold = options.iouThreshold ?? config.nmsIou;
  const containmentThreshold = options.containmentThreshold ?? config.nmsContainment;
  const order = detections
    .map((detection, index) => ({ detection, index }))
    .sort((a, b) => nmsRank(b.detection) - nmsRank(a.detection) || a.index - b.index);
  const kept: VisionDetection[] = [];
  const removed: VisionDetection[] = [];
  for (const entry of order) {
    const box = entry.detection.box;
    const suppressed = kept.some(
      (other) =>
        rectIou(other.box, box) >= iouThreshold ||
        intersectionOverMin(other.box, box) >= containmentThreshold,
    );
    if (suppressed) removed.push(entry.detection);
    else kept.push(entry.detection);
  }
  return { kept, removed };
}

/**
 * Whether one detection is strong enough to drive a decision. A single
 * low-confidence detection is a candidate only; a high-confidence or
 * corroborated detection can be used. A detection that is not yet confirmed
 * over frames (confirmed === false) is a candidate too.
 */
export function isReliableDetection(detection: VisionDetection): boolean {
  const config = activeConfig;
  if (detection.confirmed === false) return false;
  if (detection.confidence < config.reliableConfidence) return false;
  if (detection.visibility === 'unknown') return false;
  if (detection.className === 'person' || detection.className === 'interactive-object') return false;
  return detection.verified || detection.confidence >= config.highConfidence;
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

let importer: Promise<TransformersModule | null> | null = null;
let detectorPromise: Promise<{ detector: DetectorFn; loadMs: number } | null> | null = null;
let lastError = '';

async function loadTransformers(): Promise<TransformersModule | null> {
  if (typeof window === 'undefined') return null;
  if (!importer) {
    importer = (async () => {
      const module = (await import(/* @vite-ignore */ VISION_SCRIPT_URL)) as unknown as TransformersModule;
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
        if (env.backends?.onnx?.wasm) env.backends.onnx.wasm.wasmPaths = VISION_WASM_PATH;
      } catch {
        // Env may be read-only in a future build; defaults still work.
      }
      return module;
    })().catch((error) => {
      lastError = error instanceof Error ? error.message : String(error);
      importer = null;
      return null;
    });
  }
  return importer;
}

/** Loads the detector once per page; returns null and sets lastError on failure. */
export async function loadVisionDetector(): Promise<{ detector: DetectorFn; loadMs: number } | null> {
  if (detectorPromise) return detectorPromise;
  detectorPromise = (async () => {
    const module = await loadTransformers();
    if (!module) return null;
    const started = performance.now();
    try {
      const detector = await Promise.race([
        module.pipeline('object-detection', VISION_MODEL_ID, { dtype: 'q8' }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('the detector load timed out after 60s')), 60_000),
        ),
      ]);
      const loadMs = Math.round(performance.now() - started);
      lastError = '';
      return { detector, loadMs };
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

export interface VisualFrameRead {
  result: VisionFrameResult;
  pixels: Uint8ClampedArray | null;
}

/**
 * Reads one frame: runs the real detector on the canvas, maps detections
 * with the marker classifier, diffs pixels against the previous frame and
 * updates tracks and scene changes. When the model cannot run the result is
 * honestly unavailable, with tracks carried over and no digits invented.
 */
export async function readVisualFrame(params: {
  canvas: HTMLCanvasElement;
  frameIndex: number;
  timestamp: string;
  threshold?: number;
  config?: Partial<VisionConfig>;
  previousTracks?: VisionTrack[];
  previousPixels?: Uint8ClampedArray | null;
  previousWidth?: number;
  previousHeight?: number;
}): Promise<VisualFrameRead> {
  const { canvas, frameIndex, timestamp } = params;
  const config = mergeConfig(activeConfig, params.config);
  const width = canvas.width;
  const height = canvas.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D | null;
  const imageData = ctx ? ctx.getImageData(0, 0, width, height) : null;
  const pixels = imageData ? imageData.data : null;
  const memory = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
  const memoryMb = memory ? Number((memory.usedJSHeapSize / (1024 * 1024)).toFixed(1)) : null;
  const threshold = params.threshold ?? config.threshold;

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
  };

  const loaded = await loadVisionDetector();
  if (!loaded) {
    return unavailableFrame(base, params.previousTracks || [], lastError || 'the detector could not be loaded', pixels);
  }
  let raw: RawModelDetection[] = [];
  const started = performance.now();
  try {
    const options = { threshold, percentage: false };
    let output: RawModelDetection[];
    try {
      output = await Promise.race([
        loaded.detector(canvas, options),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('the detector timed out after 25s')), 25_000),
        ),
      ]);
    } catch (canvasError) {
      // Some ONNX builds only accept an image URL; a data URL is the fallback.
      const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
      output = await Promise.race([
        loaded.detector(dataUrl, options),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('the detector timed out after 25s')), 25_000),
        ),
      ]);
      void canvasError;
    }
    raw = Array.isArray(output) ? output : [];
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    lastError = message;
    return unavailableFrame(base, params.previousTracks || [], message, pixels);
  }
  const latencyMs = Math.round(performance.now() - started);
  const mapped = mapModelDetections(raw, {
    frameIndex,
    timestamp,
    width,
    height,
    pixels,
  });
  const nms = nonMaxSuppression(mapped, {
    iouThreshold: config.nmsIou,
    containmentThreshold: config.nmsContainment,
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
    trackIouMin: config.trackIouMin,
    trackCenterMax: config.trackCenterMax,
    trackMoveMin: config.trackMoveMin,
    regionDiffOccluded: config.regionDiffOccluded,
    maxMissed: config.maxMissed,
    confirmFrames: config.confirmFrames,
    duplicateIouMin: config.nmsIou,
    duplicateContainment: config.nmsContainment,
    sceneChangeThreshold: config.sceneChangeDiff,
  });
  return {
    pixels,
    result: {
      ...base,
      status: 'ready',
      latencyMs,
      loadMs: loaded.loadMs,
      rawCount: mapped.length,
      suppressedCount: nms.removed.length,
      detections,
      tracks: update.tracks,
      changes: update.changes,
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
