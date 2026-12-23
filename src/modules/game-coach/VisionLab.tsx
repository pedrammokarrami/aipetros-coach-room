/**
 * Vision Lab: the Visual Intelligence workspace.
 *
 * Pick one or more game frames (images). Each frame is read in the browser:
 * OCR reads the HUD text on this device, the real RT-DETRv2 detector
 * (Apache-2.0, int8 ONNX, 21 MB, transformers.js on WASM) finds its objects,
 * a coloured HUD ring around an object classifies player / teammate / enemy /
 * health item / ammo pickup / objective, and the tracker keeps a stable id
 * across frames and records movement, occlusion and scene changes. The Game
 * State combines OCR + vision + tracking; conflicts are kept side by side and
 * nothing is invented when the model cannot run.
 *
 * Only the public model weights are downloaded (from /models/ or the public
 * Hugging Face hub); the frames themselves never leave the browser.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { fallbackRecords, identifyGame } from './game-catalog';
import { readScreenshotFile, reclassifyScreenshot, releaseScreenshot } from './screenshot';
import { readGameState } from './state';
import { planTactics } from './tactics';
import type { TacticalPlan } from './tactics';
import { GENRE_PROFILES, selectGenreProfile } from './profiles';
import type {
  GameState,
  GenreProfileKey,
  ProfileSelection,
  Rect,
  SceneChangeEvent,
  ScreenshotRead,
  VisionClass,
  VisionDetection,
  VisionFrameResult,
  VisionTrack,
} from './types';
import {
  CONFIRM_FRAMES,
  DEFAULT_THRESHOLD,
  NMS_CONTAINMENT,
  NMS_IOU,
  RELIABLE_CONFIDENCE,
  VISION_MODEL_LABEL,
  VISION_MODEL_LICENSE,
  VISION_MODEL_SIZE_MB,
  isReliableDetection,
  readVisualFrame,
  resetVisionScheduler,
  setActiveGenreProfile,
  setVisionConfig,
  visionLastError,
} from './vision';
import { resetOcrBuffers } from './ocr';

const MAX_SIDE = 1280;
const FRAME_LANGUAGE = 'en';

const CLASS_COLOR: Record<VisionClass, string> = {
  player: '#22c55e',
  teammate: '#3b82f6',
  enemy: '#ef4444',
  person: '#94a3b8',
  weapon: '#f472b6',
  'health-item': '#06b6d4',
  'ammo-pickup': '#f97316',
  'interactive-object': '#a78bfa',
  objective: '#eab308',
  vehicle: '#38bdf8',
  'environment-object': '#64748b',
};

interface PlanSnapshot {
  action: string;
  reason: string;
  assessment: string;
  ruleIds: string[];
  unknowns: string[];
  confidence: 'high' | 'medium' | 'low';
  risks: string[];
  priorities: string[];
}

interface StateSnapshot {
  fields: GameState['fields'];
  metrics: GameState['metrics'];
  readAt: string;
  summary: string;
  confidence: GameState['confidence'];
  unknowns: string[];
  gameName: string;
  conflicts: NonNullable<GameState['conflicts']>;
  visionStatus: string;
  visionModel: string;
  visionLatencyMs: number | null;
  visionMemoryMb: number | null;
  sceneChange: boolean;
  frameDiff: number;
  profile: string;
  profileConfidence: number;
  profileFallback: boolean;
  events: number;
  secondaryStatus: string;
  runtimeBackend: string;
  runtimeFallback: boolean;
  secondaryRan: boolean;
  schedulerRuns: number;
  schedulerSkips: number;
  cacheHits: number;
  cacheMisses: number;
  cacheStores: number;
}

interface FrameOutcome {
  frameIndex: number;
  name: string;
  timestamp: string;
  previewUrl: string;
  ocrLines: { text: string; confidence: number }[];
  result: VisionFrameResult;
  before: GameState;
  after: GameState;
  decision: PlanSnapshot;
  beforeDecision: PlanSnapshot;
  processingMs: number;
  peakMemoryMb: number | null;
}

function snapshotPlan(plan: TacticalPlan): PlanSnapshot {
  return {
    action: plan.bestAction,
    reason: plan.reason,
    assessment: plan.assessment,
    ruleIds: plan.ruleIds,
    unknowns: plan.unknowns,
    confidence: plan.confidence,
    risks: plan.risks,
    priorities: plan.priorities,
  };
}

function snapshotState(state: GameState): StateSnapshot {
  return {
    fields: state.fields,
    metrics: state.metrics,
    readAt: state.readAt,
    summary: state.summary,
    confidence: state.confidence,
    unknowns: state.unknowns,
    gameName: state.gameName,
    conflicts: state.conflicts || [],
    visionStatus: state.vision?.status || 'none',
    visionModel: state.vision?.model || '',
    visionLatencyMs: state.vision ? state.vision.latencyMs : null,
    visionMemoryMb: state.vision?.memoryMb ?? null,
    sceneChange: Boolean(state.vision?.sceneChange),
    frameDiff: state.vision?.frameDiff ?? 0,
    profile: state.vision?.profile?.profile || 'none',
    profileConfidence: state.vision?.profile?.confidence ?? 0,
    profileFallback: Boolean(state.vision?.profile?.fallback),
    events: (state.vision?.events || []).length,
    secondaryStatus: state.vision?.secondary?.status || 'none',
    runtimeBackend: state.vision?.runtime?.backend || 'none',
    runtimeFallback: Boolean(state.vision?.runtime?.fallback),
    secondaryRan: Boolean(state.vision?.secondary?.ran),
    schedulerRuns: state.vision?.runtime?.scheduler.runs ?? 0,
    schedulerSkips: state.vision?.runtime?.scheduler.skips ?? 0,
    cacheHits: state.vision?.runtime?.cache.hits ?? 0,
    cacheMisses: state.vision?.runtime?.cache.misses ?? 0,
    cacheStores: state.vision?.runtime?.cache.stores ?? 0,
  };
}

function outcomeJson(outcome: FrameOutcome) {
  return {
    frameIndex: outcome.frameIndex,
    name: outcome.name,
    timestamp: outcome.timestamp,
    processingMs: outcome.processingMs,
    peakMemoryMb: outcome.peakMemoryMb,
    result: outcome.result,
    ocrLines: outcome.ocrLines,
    before: snapshotState(outcome.before),
    after: snapshotState(outcome.after),
    decision: outcome.decision,
    beforeDecision: outcome.beforeDecision,
  };
}

function lowConfidenceOf(outcome: FrameOutcome): VisionDetection[] {
  const detections = outcome.after.vision?.detections || outcome.result.detections || [];
  return detections.filter((detection) => !isReliableDetection(detection));
}

function pct(value: number): string {
  return `${Math.round(value * 100)}%`;
}

function boxStyle(box: Rect): { left: string; top: string; width: string; height: string } {
  return {
    left: `${box.x * 100}%`,
    top: `${box.y * 100}%`,
    width: `${box.w * 100}%`,
    height: `${box.h * 100}%`,
  };
}

function failedFrame(
  frameIndex: number,
  timestamp: string,
  error: string,
  previousTracks: VisionTrack[],
): VisionFrameResult {
  return {
    frameIndex,
    timestamp,
    status: 'unavailable',
    error,
    model: VISION_MODEL_LABEL,
    modelLicense: VISION_MODEL_LICENSE,
    latencyMs: 0,
    detections: [],
    tracks: previousTracks.map((track) => ({
      ...track,
      state: track.state === 'exited' ? ('exited' as const) : ('lost' as const),
    })),
    changes: [],
    frameDiff: 0,
    sceneChange: false,
    memoryMb: null,
  };
}

export default function VisionLab() {
  const [files, setFiles] = useState<File[]>([]);
  const [threshold, setThreshold] = useState(String(DEFAULT_THRESHOLD));
  const [iouThreshold, setIouThreshold] = useState(String(NMS_IOU));
  const [reliableConfidence, setReliableConfidence] = useState(String(RELIABLE_CONFIDENCE));
  const [confirmFrames, setConfirmFrames] = useState(String(CONFIRM_FRAMES));
  const [profileOverride, setProfileOverride] = useState('auto');
  const [secondaryEnabled, setSecondaryEnabled] = useState('on');
  const [busy, setBusy] = useState(false);
  const [outcomes, setOutcomes] = useState<FrameOutcome[]>([]);
  const [currentIndex, setCurrentIndex] = useState(-1);
  const thresholdRef = useRef(String(DEFAULT_THRESHOLD));
  const iouRef = useRef(String(NMS_IOU));
  const reliableRef = useRef(String(RELIABLE_CONFIDENCE));
  const confirmRef = useRef(String(CONFIRM_FRAMES));
  const profileRef = useRef('auto');
  const secondaryRef = useRef('on');
  const runRef = useRef(0);
  const previewsRef = useRef<string[]>([]);

  useEffect(
    () => () => {
      runRef.current += 1;
      for (const url of previewsRef.current) URL.revokeObjectURL(url);
      previewsRef.current = [];
    },
    [],
  );

  const runFrames = async (selected: File[], requested?: number) => {
    if (selected.length === 0) return;
    const run = runRef.current + 1;
    runRef.current = run;
    for (const url of previewsRef.current) URL.revokeObjectURL(url);
    previewsRef.current = [];
    resetVisionScheduler();
    resetOcrBuffers();
    const parsed = requested !== undefined ? requested : Number(thresholdRef.current);
    const limit = Number.isFinite(parsed)
      ? Math.min(0.9, Math.max(0.05, parsed))
      : DEFAULT_THRESHOLD;
    setVisionConfig({
      threshold: limit,
      nmsIou: Number(iouRef.current),
      nmsContainment: Number(iouRef.current) >= 1 ? 1 : NMS_CONTAINMENT,
      reliableConfidence: Number(reliableRef.current),
      confirmFrames: Number(confirmRef.current),
    });
    setBusy(true);
    setCurrentIndex(-1);
    setOutcomes([]);
    const catalogue = fallbackRecords();
    const collected: FrameOutcome[] = [];
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const forceProfile = profileRef.current as GenreProfileKey | 'auto';
    const secondaryOn = secondaryRef.current !== 'off';
    let previousTracks: VisionTrack[] = [];
    let previousPixels: Uint8ClampedArray | null = null;
    let previousWidth = 0;
    let previousHeight = 0;
    let previousMetrics: {
      health: number | null;
      ammo: number | null;
      reserve: number | null;
      fuel: number | null;
      gold: number | null;
      level: number | null;
    } | null = null;
    let peakMemoryMb = 0;
    const heapNow = (): number | null => {
      const memory = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
      if (!memory) return null;
      const value = Number((memory.usedJSHeapSize / (1024 * 1024)).toFixed(1));
      if (value > peakMemoryMb) peakMemoryMb = value;
      return value;
    };
    for (let index = 0; index < selected.length; index += 1) {
      if (runRef.current !== run) break;
      const file = selected[index];
      const timestamp = new Date().toISOString();
      const frameStarted = performance.now();
      try {
        const bitmap = await createImageBitmap(file);
        const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height, 1));
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        ctx?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        bitmap.close();
        let read: ScreenshotRead | null = null;
        try {
          read = await readScreenshotFile(file, { language: FRAME_LANGUAGE });
        } catch {
          read = null;
        }
        if (runRef.current !== run) {
          if (read) releaseScreenshot(read);
          break;
        }
        const ocrText = read ? read.ocr.lines.map((line) => line.text).join('\n') : '';
        const match = identifyGame({
          text: '',
          ocrText,
          selectedGame: null,
          selectedName: '',
          catalogue,
        });
        if (read && match.game) read = reclassifyScreenshot(read, match.game);
        const before = readGameState(read, match);
        const beforePlan = planTactics({
          state: before,
          game: match.game,
          gameMatch: match,
          language: FRAME_LANGUAGE,
        });
        const ocrLineInputs = read
          ? read.ocr.lines.map((line) => ({ text: line.text, confidence: line.confidence }))
          : [];
        let selection: ProfileSelection = selectGenreProfile({
          game: match.game,
          ocrLines: ocrLineInputs.map((line) => line.text),
        });
        if (forceProfile !== 'auto' && GENRE_PROFILES[forceProfile]) {
          const forced = GENRE_PROFILES[forceProfile];
          selection = {
            ...selection,
            profile: forceProfile,
            label: forced.label,
            labelFa: forced.labelFa,
            confidence: 1,
            reason: `profile selected by the visitor: ${forceProfile}`,
            fallback: forceProfile === 'generic',
          };
        }
        setActiveGenreProfile(selection.profile);
        const metricsInput = {
          health: before.metrics.health?.current ?? null,
          ammo: before.metrics.ammo?.current ?? null,
          reserve: before.metrics.ammo?.reserve ?? null,
          fuel: before.metrics.counters['fuel'] ?? null,
          gold: before.metrics.counters['gold'] ?? null,
          level: before.metrics.counters['level'] ?? null,
        };
        const visual = await readVisualFrame({
          canvas,
          frameIndex: index,
          timestamp,
          threshold: limit === DEFAULT_THRESHOLD ? undefined : limit,
          profile: selection,
          secondaryEnabled: secondaryOn,
          ocrLines: ocrLineInputs,
          metrics: metricsInput,
          previousMetrics,
          previousTracks,
          previousPixels,
          previousWidth,
          previousHeight,
        });
        previousTracks = visual.result.tracks;
        previousPixels = visual.pixels;
        previousWidth = canvas.width;
        previousHeight = canvas.height;
        previousMetrics = metricsInput;
        const after = readGameState(read, match, visual.result);
        const plan = planTactics({
          state: after,
          game: match.game,
          gameMatch: match,
          language: FRAME_LANGUAGE,
        });
        const ocrLines = ocrLineInputs;
        const previewUrl = URL.createObjectURL(file);
        previewsRef.current.push(previewUrl);
        if (read) releaseScreenshot(read);
        if (runRef.current !== run) break;
        heapNow();
        collected.push({
          frameIndex: index,
          name: file.name,
          timestamp,
          previewUrl,
          ocrLines,
          result: visual.result,
          before,
          after,
          decision: snapshotPlan(plan),
          beforeDecision: snapshotPlan(beforePlan),
          processingMs: Math.round(performance.now() - frameStarted),
          peakMemoryMb: peakMemoryMb || null,
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        const failed = failedFrame(index, timestamp, message, previousTracks);
        const match = identifyGame({
          text: '',
          ocrText: '',
          selectedGame: null,
          selectedName: '',
          catalogue,
        });
        const empty = readGameState(null, match);
        const emptyPlan = planTactics({
          state: empty,
          game: match.game,
          gameMatch: match,
          language: FRAME_LANGUAGE,
        });
        const afterFailed = readGameState(null, match, failed);
        const previewUrl = URL.createObjectURL(file);
        previewsRef.current.push(previewUrl);
        heapNow();
        collected.push({
          frameIndex: index,
          name: file.name,
          timestamp,
          previewUrl,
          ocrLines: [],
          result: failed,
          before: empty,
          after: afterFailed,
          decision: snapshotPlan(emptyPlan),
          beforeDecision: snapshotPlan(emptyPlan),
          processingMs: Math.round(performance.now() - frameStarted),
          peakMemoryMb: peakMemoryMb || null,
        });
      }
      if (runRef.current !== run) break;
      setOutcomes([...collected]);
      setCurrentIndex(index);
    }
    if (runRef.current === run) setBusy(false);
  };

  const last = outcomes.length > 0 ? outcomes[outcomes.length - 1] : null;
  const lastRuntime = last ? last.result.runtime || null : null;
  const status = busy ? 'loading' : last ? last.result.status : 'idle';
  const framesJson = useMemo(() => JSON.stringify(outcomes.map(outcomeJson), null, 2), [outcomes]);
  const lastJson = useMemo(
    () => (last ? JSON.stringify(outcomeJson(last), null, 2) : ''),
    [last],
  );
  const decisionJson = useMemo(() => {
    if (!last) return '';
    return JSON.stringify(
      {
        ...last.decision,
        lowConfidence: lowConfidenceOf(last).map((detection) => ({
          className: detection.className,
          cocoClass: detection.cocoClass,
          confidence: detection.confidence,
        })),
      },
      null,
      2,
    );
  }, [last]);
  const errorText = last
    ? last.result.status === 'unavailable'
      ? last.result.error || visionLastError() || 'the detector could not run on this frame'
      : ''
    : '';
  const detections = last ? last.result.detections : [];
  const tracks = last ? last.result.tracks : [];
  const changes: SceneChangeEvent[] = last ? last.result.changes : [];

  return (
    <main
      data-testid="vision-lab"
      data-busy={String(busy)}
      data-frames={outcomes.length}
      data-status={status}
      dir="ltr"
      className="min-h-screen bg-[#050a12] px-4 py-6 text-slate-100 sm:px-6"
    >
      <div className="mx-auto flex max-w-5xl flex-col gap-5">
        <header className="flex flex-col gap-2">
          <span className="text-[11px] font-bold tracking-[0.18em] text-cyan-300 uppercase">
            AIGAMERIA · Visual Intelligence Lab
          </span>
          <h1 className="text-2xl font-black sm:text-3xl">Visual Game Understanding</h1>
          <p className="max-w-3xl text-sm leading-6 text-slate-300">
            Pick game frames. OCR reads the HUD on this device, the local detector finds objects,
            coloured HUD rings classify player, teammate, enemy, health item, ammo pickup and
            objective, and the tracker follows objects across frames. Every value keeps its source,
            confidence and time; a missing object stays unknown and low-confidence detections never
            drive the decision.
          </p>
          <p className="text-[11px] text-slate-400">
            {VISION_MODEL_LABEL} · {VISION_MODEL_LICENSE} · {VISION_MODEL_SIZE_MB} MB · runs in the
            browser, frames are not uploaded
          </p>
        </header>

        <section className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-[#0a1320]/90 p-4">
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex min-w-0 flex-1 flex-col gap-1 text-[11px] font-bold tracking-[0.12em] text-slate-400 uppercase">
              Frames
              <input
                type="file"
                multiple
                accept="image/png,image/jpeg,image/webp"
                data-testid="vision-files"
                className="w-full min-w-0 rounded-lg border border-white/10 bg-[#060c15] px-2 py-2 text-xs font-normal tracking-normal text-slate-200 normal-case"
                onChange={(event) => {
                  const list = Array.from(event.target.files || []);
                  setFiles(list);
                  if (list.length > 0) void runFrames(list);
                }}
              />
            </label>
            <label className="flex w-32 flex-col gap-1 text-[11px] font-bold tracking-[0.12em] text-slate-400 uppercase">
              Threshold
              <input
                type="number"
                min={0.05}
                max={0.9}
                step={0.05}
                data-testid="vision-threshold"
                value={threshold}
                className="w-full rounded-lg border border-white/10 bg-[#060c15] px-2 py-2 text-xs font-normal tracking-normal text-slate-200 normal-case"
                onChange={(event) => {
                  setThreshold(event.target.value);
                  thresholdRef.current = event.target.value;
                }}
              />
            </label>
            <label className="flex w-28 flex-col gap-1 text-[11px] font-bold tracking-[0.12em] text-slate-400 uppercase">
              NMS IoU
              <input
                type="number"
                min={0.05}
                max={1}
                step={0.05}
                data-testid="vision-iou"
                value={iouThreshold}
                className="w-full rounded-lg border border-white/10 bg-[#060c15] px-2 py-2 text-xs font-normal tracking-normal text-slate-200 normal-case"
                onChange={(event) => {
                  setIouThreshold(event.target.value);
                  iouRef.current = event.target.value;
                }}
              />
            </label>
            <label className="flex w-28 flex-col gap-1 text-[11px] font-bold tracking-[0.12em] text-slate-400 uppercase">
              Reliable
              <input
                type="number"
                min={0.05}
                max={0.95}
                step={0.05}
                data-testid="vision-reliable"
                value={reliableConfidence}
                className="w-full rounded-lg border border-white/10 bg-[#060c15] px-2 py-2 text-xs font-normal tracking-normal text-slate-200 normal-case"
                onChange={(event) => {
                  setReliableConfidence(event.target.value);
                  reliableRef.current = event.target.value;
                }}
              />
            </label>
            <label className="flex w-24 flex-col gap-1 text-[11px] font-bold tracking-[0.12em] text-slate-400 uppercase">
              Confirm
              <input
                type="number"
                min={1}
                max={10}
                step={1}
                data-testid="vision-confirm"
                value={confirmFrames}
                className="w-full rounded-lg border border-white/10 bg-[#060c15] px-2 py-2 text-xs font-normal tracking-normal text-slate-200 normal-case"
                onChange={(event) => {
                  setConfirmFrames(event.target.value);
                  confirmRef.current = event.target.value;
                }}
              />
            </label>
            <label className="flex w-40 flex-col gap-1 text-[11px] font-bold tracking-[0.12em] text-slate-400 uppercase">
              Profile
              <select
                data-testid="vision-profile"
                value={profileOverride}
                className="w-full rounded-lg border border-white/10 bg-[#060c15] px-2 py-2 text-xs font-normal tracking-normal text-slate-200 normal-case"
                onChange={(event) => {
                  setProfileOverride(event.target.value);
                  profileRef.current = event.target.value;
                }}
              >
                <option value="auto">auto (from evidence)</option>
                {(Object.keys(GENRE_PROFILES) as GenreProfileKey[]).map((key) => (
                  <option key={key} value={key}>
                    {GENRE_PROFILES[key].label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex w-32 flex-col gap-1 text-[11px] font-bold tracking-[0.12em] text-slate-400 uppercase">
              Specialized
              <select
                data-testid="vision-specialized"
                value={secondaryEnabled}
                className="w-full rounded-lg border border-white/10 bg-[#060c15] px-2 py-2 text-xs font-normal tracking-normal text-slate-200 normal-case"
                onChange={(event) => {
                  setSecondaryEnabled(event.target.value);
                  secondaryRef.current = event.target.value;
                }}
              >
                <option value="on">on</option>
                <option value="off">off</option>
              </select>
            </label>
            <button
              type="button"
              data-testid="vision-run"
              disabled={busy || files.length === 0}
              className="rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-4 py-2 text-xs font-bold text-cyan-100 disabled:opacity-50"
              onClick={() => void runFrames(files, Number(thresholdRef.current))}
            >
              {busy ? 'Reading frames…' : 'Run visual intelligence'}
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              data-testid="vision-status"
              data-status={status}
              data-model={VISION_MODEL_LABEL}
              data-latency={last && last.result.status === 'ready' ? last.result.latencyMs : ''}
              data-load-ms={last?.result.loadMs ?? ''}
              data-memory={last?.result.memoryMb ?? ''}
              data-frame-diff={last ? last.result.frameDiff : ''}
              data-scene-change={last ? String(last.result.sceneChange) : ''}
              data-detections={detections.length}
              data-tracks={tracks.length}
              data-changes={changes.length}
              data-raw={last?.result.rawCount ?? ''}
              data-suppressed={last?.result.suppressedCount ?? ''}
              data-nms-iou={iouThreshold}
              data-profile={last?.result.profile?.profile || 'none'}
              data-secondary={last?.result.secondary?.status || 'none'}
              data-total-latency={last?.result.totalLatencyMs ?? ''}
              data-events={(last?.result.events || []).length}
              className={
                status === 'ready'
                  ? 'rounded-full border border-emerald-400/40 bg-emerald-500/10 px-3 py-1 font-bold text-emerald-200'
                  : status === 'unavailable'
                    ? 'rounded-full border border-amber-400/40 bg-amber-500/10 px-3 py-1 font-bold text-amber-200'
                    : 'rounded-full border border-white/10 bg-white/5 px-3 py-1 font-bold text-slate-300'
              }
            >
              {status}
              {last ? ` · ${last.result.model} · frame ${last.frameIndex + 1}/${outcomes.length}` : ''}
              {last && last.result.status === 'ready'
                ? ` · ${last.result.latencyMs} ms · ${last.result.memoryMb ?? '-'} MB`
                : ''}
            </span>
            {last && last.result.status === 'ready' && last.result.loadMs ? (
              <span className="text-slate-400">model load {last.result.loadMs} ms</span>
            ) : null}
            {last && lastRuntime ? (
              <span
                data-testid="vision-runtime"
                data-backend={lastRuntime.backend}
                data-requested={lastRuntime.requested}
                data-fallback={String(lastRuntime.fallback)}
                data-fallback-error={lastRuntime.fallbackError || ''}
                data-webgpu={String(lastRuntime.webgpuAvailable)}
                data-wasm={String(lastRuntime.wasmAvailable)}
                data-threads={String(lastRuntime.threads)}
                data-scheduler-runs={lastRuntime.scheduler.runs}
                data-scheduler-skips={lastRuntime.scheduler.skips}
                data-cache-enabled={String(lastRuntime.cache.enabled)}
                data-cache-hits={lastRuntime.cache.hits}
                data-cache-misses={lastRuntime.cache.misses}
                data-cache-stores={lastRuntime.cache.stores}
                data-local-runtime={String(Boolean(lastRuntime.cache.localRuntime))}
                data-secondary-ran={String(Boolean(last.result.secondary?.ran))}
                className="rounded-full border border-violet-400/30 bg-violet-500/10 px-3 py-1 font-semibold text-violet-100"
              >
                runtime {lastRuntime.backend}
                {lastRuntime.fallback ? ' (fallback)' : ''}
                {lastRuntime.cache.enabled
                  ? ` · cache ${lastRuntime.cache.hits}/${lastRuntime.cache.misses}`
                  : ''}
                {` · specialized ${lastRuntime.scheduler.runs} run / ${lastRuntime.scheduler.skips} skip`}
                {last.result.secondary?.skipReason ? ` · ${last.result.secondary.skipReason}` : ''}
              </span>
            ) : null}
            {errorText ? (
              <span data-testid="vision-error" className="font-semibold text-amber-200">
                {errorText}
              </span>
            ) : null}
            {currentIndex >= 0 && outcomes.length > 0 ? (
              <span className="text-slate-400">
                frame {currentIndex + 1} of {outcomes.length}
              </span>
            ) : null}
          </div>
          {outcomes.length > 1 ? (
            <div className="flex flex-wrap gap-1.5">
              {outcomes.map((outcome) => (
                <span
                  key={outcome.frameIndex}
                  data-testid="vision-frame-chip"
                  data-status={outcome.result.status}
                  data-scene-change={String(outcome.result.sceneChange)}
                  data-frame-diff={outcome.result.frameDiff}
                  className="rounded-md border border-white/10 bg-white/5 px-2 py-1 text-[10px] text-slate-300"
                >
                  #{outcome.frameIndex + 1} {outcome.result.status}
                </span>
              ))}
            </div>
          ) : null}
        </section>

        {last ? (
          <section className="grid gap-4 lg:grid-cols-[1.25fr_1fr]">
            <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-[#0a1320]/90 p-4">
              <h2 className="text-sm font-black tracking-[0.08em] text-slate-200 uppercase">
                Annotated frame
              </h2>
              <div
                data-testid="vision-preview"
                className="relative mx-auto w-full overflow-hidden rounded-xl border border-white/10 bg-black"
                style={{ aspectRatio: '16 / 9' }}
              >
                <img
                  src={last.previewUrl}
                  alt={last.name}
                  className="block h-full w-full object-fill"
                />
                <div className="pointer-events-none absolute inset-0">
                  {detections.map((detection) => (
                    <div
                      key={detection.id}
                      data-testid="vision-box"
                      data-class={detection.className}
                      className="absolute border-2"
                      style={{
                        ...boxStyle(detection.box),
                        borderColor: CLASS_COLOR[detection.className] || '#94a3b8',
                        opacity: isReliableDetection(detection) ? 1 : 0.55,
                      }}
                    >
                      <span
                        className="absolute left-0 top-0 -translate-y-full whitespace-nowrap bg-black/80 px-1 text-[9px] font-bold"
                        style={{ color: CLASS_COLOR[detection.className] || '#94a3b8' }}
                      >
                        {detection.className} {pct(detection.confidence)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap gap-2 text-[11px] text-slate-400">
                <span>frame diff {last.result.frameDiff}</span>
                <span>
                  scene change {last.result.sceneChange ? 'yes' : 'no'}
                </span>
                <span>
                  OCR lines {last.ocrLines.length}
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-[#0a1320]/90 p-4">
              <h2 className="text-sm font-black tracking-[0.08em] text-slate-200 uppercase">
                Tactical intelligence
              </h2>
              <div
                data-testid="vision-action"
                className="rounded-xl border border-cyan-400/25 bg-cyan-500/[0.06] p-3 text-sm font-semibold leading-6 text-cyan-50"
              >
                {last.decision.action}
              </div>
              <p data-testid="vision-reason" className="text-xs leading-5 text-slate-300">
                {last.decision.reason}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {last.decision.ruleIds.map((ruleId) => (
                  <span
                    key={ruleId}
                    data-testid="vision-rule"
                    className="rounded-md border border-white/10 bg-white/5 px-2 py-1 text-[10px] font-semibold text-slate-300"
                  >
                    {ruleId}
                  </span>
                ))}
              </div>
              <ul className="flex list-disc flex-col gap-1 pl-4 text-[11px] leading-5 text-slate-400">
                {last.decision.unknowns.map((line, index) => (
                  <li key={`unknown-${index}`} data-testid="vision-unknown">
                    {line}
                  </li>
                ))}
              </ul>
            </div>
          </section>
        ) : null}

        <section className="grid gap-4 lg:grid-cols-2">
          <div className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-[#0a1320]/90 p-4">
            <h2 className="text-sm font-black tracking-[0.08em] text-slate-200 uppercase">
              Detections ({detections.length})
            </h2>
            <ul data-testid="vision-detections" className="flex flex-col gap-1.5">
              {detections.map((detection) => (
                <li
                  key={detection.id}
                  data-testid="vision-detection"
                  data-class={detection.className}
                  data-coco={detection.cocoClass}
                  data-confidence={detection.confidence}
                  data-reliable={String(isReliableDetection(detection))}
                  data-track={detection.trackId || ''}
                  data-source={detection.source}
                  data-model={detection.model}
                  data-verified={String(detection.verified)}
                  data-visibility={detection.visibility}
                  data-marker={detection.marker || ''}
                  data-frame={detection.frameIndex}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[11px]"
                >
                  <span className="font-semibold" style={{ color: CLASS_COLOR[detection.className] }}>
                    {detection.className}
                  </span>
                  <span className="text-slate-400">{detection.cocoClass}</span>
                  <span className="text-slate-300">{pct(detection.confidence)}</span>
                  <span className="text-slate-400">{detection.trackId || 'untracked'}</span>
                  <span className="text-slate-500">
                    {isReliableDetection(detection) ? 'reliable' : 'candidate'}
                    {detection.marker ? ` · ${detection.marker}` : ''}
                  </span>
                </li>
              ))}
            </ul>
            {detections.length === 0 ? (
              <p className="text-[11px] text-slate-500">
                {last && last.result.status === 'ready'
                  ? 'The model ran on this frame and detected no object.'
                  : 'No detection is shown: the model did not run or no frame was read.'}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-[#0a1320]/90 p-4">
            <h2 className="text-sm font-black tracking-[0.08em] text-slate-200 uppercase">
              Tracks ({tracks.length})
            </h2>
            <ul data-testid="vision-tracks" className="flex flex-col gap-1.5">
              {tracks.map((track) => (
                <li
                  key={track.id}
                  data-testid="vision-track"
                  data-track-id={track.id}
                  data-class={track.className}
                  data-state={track.state}
                  data-seen={track.seenFrames}
                  data-displacement={track.displacement}
                  data-continuity={track.continuity}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[11px]"
                >
                  <span className="font-semibold">{track.id}</span>
                  <span className="text-slate-400">{track.className}</span>
                  <span className="text-slate-300">{track.state}</span>
                  <span className="text-slate-400">seen {track.seenFrames}</span>
                  <span className="text-slate-500">
                    displacement {Math.round(track.displacement * 100)}%
                    {track.movement
                      ? ` · dx ${track.movement.dx} dy ${track.movement.dy}`
                      : ''}
                  </span>
                </li>
              ))}
            </ul>
            {tracks.length === 0 ? (
              <p className="text-[11px] text-slate-500">No tracked object yet.</p>
            ) : null}
          </div>
        </section>

        <section className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-[#0a1320]/90 p-4">
          <h2 className="text-sm font-black tracking-[0.08em] text-slate-200 uppercase">
            Temporal changes ({changes.length})
          </h2>
          <ul data-testid="vision-changes" className="flex flex-col gap-1.5">
            {changes.map((change, index) => (
              <li
                key={`${change.kind}-${change.subject}-${index}`}
                data-testid="vision-change"
                data-kind={change.kind}
                data-subject={change.subject}
                data-frame={change.frameIndex}
                className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[11px]"
              >
                <span className="font-semibold text-slate-200">{change.kind}</span>{' '}
                <span className="text-slate-400">{change.subject}</span>
                <span className="block text-[10px] text-slate-500">{change.detail}</span>
              </li>
            ))}
          </ul>
          {changes.length === 0 ? (
            <p className="text-[11px] text-slate-500">No change was measured on this frame.</p>
          ) : null}
        </section>

        {last ? (
          <section className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-[#0a1320]/90 p-4">
            <h2 className="text-sm font-black tracking-[0.08em] text-slate-200 uppercase">
              Genre profile & tactical events
            </h2>
            <p
              data-testid="vision-profile-badge"
              data-profile={last.result.profile?.profile || 'none'}
              data-confidence={last.result.profile?.confidence ?? 0}
              data-fallback={String(Boolean(last.result.profile?.fallback))}
              className="rounded-xl border border-violet-400/25 bg-violet-500/[0.06] p-3 text-xs leading-5 text-violet-50"
            >
              {last.result.profile
                ? `${last.result.profile.label} · confidence ${Math.round(last.result.profile.confidence * 100)}%${last.result.profile.fallback ? ' · fallback' : ''} — ${last.result.profile.reason}`
                : 'no genre profile was selected'}
            </p>
            {(last.result.profile?.evidence || []).length ? (
              <div className="flex flex-wrap gap-1.5">
                {(last.result.profile?.evidence || []).map((signal, index) => (
                  <span
                    key={`profile-signal-${index}`}
                    data-testid="vision-profile-signal"
                    data-source={signal.source}
                    data-score={signal.score}
                    className="rounded-md border border-white/10 bg-white/5 px-2 py-1 text-[10px] text-slate-300"
                  >
                    {signal.source}: {signal.detail} (+{signal.score})
                  </span>
                ))}
              </div>
            ) : null}
            {last.result.secondary ? (
              <p
                data-testid="vision-secondary"
                data-status={last.result.secondary.status}
                data-model={last.result.secondary.label}
                className="text-[11px] text-slate-400"
              >
                specialized detector {last.result.secondary.label} ({last.result.secondary.license}):{' '}
                {last.result.secondary.status}
                {last.result.secondary.accepted !== undefined
                  ? ` · accepted ${last.result.secondary.accepted}/${last.result.secondary.detections}`
                  : ''}
                {last.result.secondary.error ? ` · ${last.result.secondary.error}` : ''}
              </p>
            ) : null}
            <ul data-testid="vision-events" className="flex flex-col gap-1.5">
              {(last.result.events || []).map((event) => (
                <li
                  key={event.id}
                  data-testid="vision-event"
                  data-kind={event.kind}
                  data-status={event.status}
                  data-source={event.source}
                  data-confidence={event.confidence}
                  data-frame={event.frameIndex}
                  className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[11px]"
                >
                  <span className="font-semibold text-slate-200">{event.kind}</span>{' '}
                  <span className="text-slate-400">{event.subject}</span>{' '}
                  <span className="text-slate-500">
                    · {event.status} · {Math.round(event.confidence * 100)}% · {event.source}
                  </span>
                  <span className="block text-[10px] text-slate-500">{event.detail}</span>
                </li>
              ))}
            </ul>
            {(last.result.events || []).length === 0 ? (
              <p className="text-[11px] text-slate-500">No tactical event was recognized on this frame.</p>
            ) : null}
            {last.result.sports ? (
              <div
                data-testid="vision-sports"
                data-ball-visible={String(last.result.sports.ballVisible)}
                data-ball-moved={String(last.result.sports.ballMoved)}
                data-possession={
                  last.result.sports.possession
                    ? `${last.result.sports.possession.team}:${last.result.sports.possession.confidence}`
                    : 'none'
                }
                data-scoring-candidate={String(last.result.sports.scoringCandidate)}
                className="rounded-xl border border-emerald-400/20 bg-emerald-500/[0.05] p-3 text-[11px] leading-5 text-emerald-50"
              >
                <p>
                  ball: {last.result.sports.ballVisible ? 'visible' : 'not detected'}
                  {last.result.sports.ballTrackId ? ` (${last.result.sports.ballTrackId})` : ''} · moved:{' '}
                  {last.result.sports.ballMoved ? 'yes' : 'no'} · players {last.result.sports.players} ·
                  teammates {last.result.sports.teammates} · opponents {last.result.sports.opponents}
                </p>
                <p>
                  possession candidate:{' '}
                  {last.result.sports.possession
                    ? `${last.result.sports.possession.team} (${Math.round(last.result.sports.possession.confidence * 100)}%) — ${last.result.sports.possession.evidence}`
                    : 'none'}
                </p>
                <p>
                  scoring candidate: {last.result.sports.scoringCandidate ? 'yes' : 'no'} · goal zone:{' '}
                  {last.result.sports.goalZone} · field boundary: {last.result.sports.fieldBoundary}
                </p>
              </div>
            ) : null}
          </section>
        ) : null}

        <section className="grid gap-4 lg:grid-cols-2">
          <div className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-[#0a1320]/90 p-4">
            <h2 className="text-sm font-black tracking-[0.08em] text-slate-200 uppercase">
              Game State with vision (after)
            </h2>
            <pre
              data-testid="vision-state-json"
              className="max-h-80 overflow-auto rounded-xl bg-black/60 p-3 text-[10px] leading-4 text-slate-300"
            >
              {last ? JSON.stringify(snapshotState(last.after), null, 2) : ''}
            </pre>
          </div>
          <div className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-[#0a1320]/90 p-4">
            <h2 className="text-sm font-black tracking-[0.08em] text-slate-200 uppercase">
              Game State without vision (before)
            </h2>
            <pre
              data-testid="vision-ocr-state-json"
              className="max-h-80 overflow-auto rounded-xl bg-black/60 p-3 text-[10px] leading-4 text-slate-300"
            >
              {last ? JSON.stringify(snapshotState(last.before), null, 2) : ''}
            </pre>
          </div>
        </section>

        <section className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-[#0a1320]/90 p-4">
          <h2 className="text-sm font-black tracking-[0.08em] text-slate-200 uppercase">
            Decision (JSON)
          </h2>
          <pre
            data-testid="vision-decision-json"
            className="max-h-80 overflow-auto rounded-xl bg-black/60 p-3 text-[10px] leading-4 text-slate-300"
          >
            {decisionJson}
          </pre>
          <details>
            <summary className="cursor-pointer text-[11px] font-semibold text-slate-400">
              All frames and last frame (JSON for evidence)
            </summary>
            <pre
              data-testid="vision-frames-json"
              className="mt-2 max-h-96 overflow-auto rounded-xl bg-black/60 p-3 text-[10px] leading-4 text-slate-400"
            >
              {framesJson}
            </pre>
            <pre
              data-testid="vision-last-json"
              className="mt-2 max-h-96 overflow-auto rounded-xl bg-black/60 p-3 text-[10px] leading-4 text-slate-400"
            >
              {lastJson}
            </pre>
          </details>
        </section>
      </div>
    </main>
  );
}
