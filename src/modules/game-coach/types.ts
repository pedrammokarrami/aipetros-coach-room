/**
 * The shapes of the Game Intelligence workspace.
 *
 * Coordinates in every box and point are normalised to the original screenshot
 * (0..1 relative to its width and height), so an annotation stays on the same
 * pixel in a phone preview, a desktop preview and the exported PNG.
 */
import type { GameDefinition, Language } from '../../types/api';
import type { Palette } from '../coach-academy/maker/core';
import type { MediaHint } from '../coach-academy/media';
import type { TemplateKey } from '../coach-academy/genre';
import type { CoachAnalysis, MultimodalTelemetry, VisualInput } from './multimodal/types';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Point {
  x: number;
  y: number;
}

export type OcrStatus = 'native' | 'tesseract' | 'unavailable' | 'not-run';

export interface OcrLine {
  id: string;
  text: string;
  confidence: number;
  box: Rect | null;
}

export interface OcrOutcome {
  status: OcrStatus;
  engine: string;
  lines: OcrLine[];
  error?: string;
}

export type DetectionKind =
  | 'objective'
  | 'hud'
  | 'minimap'
  | 'score'
  | 'timer'
  | 'health'
  | 'ammo'
  | 'menu'
  | 'prompt'
  | 'candidate';

export type EvidenceKind = 'ocr' | 'pixel' | 'knowledge' | 'geometry';

export interface Detection {
  id: string;
  kind: DetectionKind;
  box: Rect;
  label: string;
  detail: string;
  confidence: number;
  evidence: EvidenceKind;
  text?: string;
  score?: number;
}

export type FamilyKey =
  | 'fps-shooter'
  | 'sports-broadcast'
  | 'tactical-strategy'
  | 'racing-telemetry'
  | 'cinematic-story'
  | 'rpg-codex'
  | 'survival-manual'
  | 'simulation-dashboard'
  | 'fighting';

export interface FamilyProfile {
  key: FamilyKey;
  label: string;
  labelFa: string;
  templateKey: TemplateKey;
  controlKind: FamilyKey;
  genres: string[];
  objectiveTerms: string[];
  hudTerms: string[];
  hudProfile: string;
  checkFirst: string[];
  referenceSteps: { en: string[]; fa: string[] };
  alternative: { en: string; fa: string };
  sourceUrl: string;
  sourceLabel: string;
}

export interface GameRecord {
  id: string;
  name: string;
  shortName: string;
  aliases: string[];
  family: FamilyProfile;
  templateKey: TemplateKey;
  platforms: string[];
  accentHex: string;
  genre: string;
  realm: string;
  ratingLabel: string;
  ratingValue: number;
  catalogue: boolean;
  objectiveTerms: string[];
  hudTerms: string[];
  hudProfile: string;
  hintText: string;
  heroImage: string | null;
  sources: { title: string; url: string; provider: string }[];
  description: string;
}

export interface GameMatch {
  game: GameRecord | null;
  confidence: number;
  reason: string;
  candidates: GameRecord[];
  needsConfirmation: boolean;
  matchedBy: 'selection' | 'text' | 'ocr' | 'catalogue' | 'none';
}

export interface ScreenshotRead {
  id: string;
  name: string;
  kind: 'image' | 'video-frame';
  width: number;
  height: number;
  aspect: number;
  orientation: 'landscape' | 'portrait' | 'square';
  readable: boolean;
  brightness: number;
  saturation: number;
  contrast: number;
  colors: string[];
  palette: Palette;
  hints: MediaHint[];
  ocr: OcrOutcome;
  detections: Detection[];
  hudCandidates: Detection[];
  objectiveText: string;
  keywords: string[];
  facts: string[];
  previewUrl: string;
  createdAt: number;
}

export type AnnotationKind = DetectionKind | 'route' | 'reference';

export interface Annotation {
  id: string;
  kind: AnnotationKind;
  number: number;
  box?: Rect;
  point?: Point;
  to?: Point;
  label: string;
  detail: string;
  confidence: number;
  evidence: EvidenceKind;
  color: string;
  dashed?: boolean;
}

export interface CoachSource {
  title: string;
  url: string;
  provider?: string;
}

export interface VideoGuide {
  id: string;
  title: string;
  url: string;
  embedUrl: string;
  provider: 'YouTube';
  thumbnail: string;
}

export type VisionClass =
  | 'player'
  | 'enemy'
  | 'teammate'
  | 'person'
  | 'weapon'
  | 'health-item'
  | 'ammo-pickup'
  | 'interactive-object'
  | 'objective'
  | 'vehicle'
  | 'environment-object';

export type VisionVisibility = 'visible' | 'partial' | 'occluded' | 'unknown';

export interface VisionDetection {
  id: string;
  className: VisionClass;
  cocoClass: string;
  box: Rect;
  confidence: number;
  timestamp: string;
  trackId: string | null;
  source: 'model' | 'cue';
  model: string;
  visibility: VisionVisibility;
  frameIndex: number;
  /** Confirmed by a second signal (marker cue or persistence across frames). */
  verified: boolean;
  marker?: string;
  /** Multi-frame confirmation: false when the detection is still tentative. */
  confirmed?: boolean;
}

export interface VisionTrackFrame {
  frame: number;
  box: Rect;
  confidence: number;
  timestamp: string;
}

export interface VisionTrack {
  id: string;
  className: VisionClass;
  firstFrame: number;
  lastFrame: number;
  frames: VisionTrackFrame[];
  state: 'active' | 'occluded' | 'lost' | 'exited';
  missed: number;
  seenFrames: number;
  continuity: number;
  displacement: number;
  movement: { dx: number; dy: number; speed: number } | null;
  /** Multi-frame confirmation: false while the track is still tentative. */
  confirmed?: boolean;
}

export type SceneChangeKind =
  | 'entered'
  | 'exited'
  | 'moved'
  | 'occluded'
  | 'disappeared'
  | 'environment-change';

export interface SceneChangeEvent {
  kind: SceneChangeKind;
  subject: string;
  detail: string;
  confidence: number;
  timestamp: string;
  frameIndex: number;
}

export type GenreProfileKey =
  | 'sports'
  | 'racing'
  | 'fps'
  | 'third-person-action'
  | 'moba'
  | 'strategy'
  | 'platformer'
  | 'fighting'
  | 'generic';

export interface ProfileSignal {
  source: 'game-match' | 'ocr' | 'detection' | 'hud' | 'scene';
  detail: string;
  score: number;
}

export interface ProfileSelection {
  profile: GenreProfileKey;
  label: string;
  labelFa: string;
  confidence: number;
  reason: string;
  evidence: ProfileSignal[];
  candidates: Array<{ profile: GenreProfileKey; score: number }>;
  fallback: boolean;
}

export interface TacticalEvent {
  id: string;
  profile: GenreProfileKey;
  kind: string;
  subject: string;
  detail: string;
  confidence: number;
  frameIndex: number;
  timestamp: string;
  source: 'model' | 'tracking' | 'ocr' | 'temporal';
  status: 'confirmed' | 'candidate';
  evidence: string[];
}

export interface SportsSummary {
  ballTrackId: string | null;
  ballVisible: boolean;
  ballMoved: boolean;
  players: number;
  teammates: number;
  opponents: number;
  possession: {
    team: 'teammate' | 'enemy' | 'unknown';
    candidate: true;
    confidence: number;
    evidence: string;
  } | null;
  scoringCandidate: boolean;
  goalZone: string;
  fieldBoundary: string;
  events: TacticalEvent[];
}

export interface SecondaryModelRead {
  id: string;
  label: string;
  license: string;
  status: 'disabled' | 'ready' | 'unavailable';
  error?: string;
  loadMs?: number;
  latencyMs?: number;
  detections: number;
  accepted: number;
  rejected: number;
  /** Whether the secondary detector actually ran on this frame (Mission 07C). */
  ran?: boolean;
  /** Whether the scheduler requested the secondary detector for this frame. */
  scheduled?: boolean;
  /** Why the scheduler skipped the secondary detector on this frame. */
  skipReason?: string;
  backend?: 'webgpu' | 'wasm';
  fallback?: boolean;
  fallbackError?: string;
}

export interface RuntimeRead {
  backend: 'webgpu' | 'wasm';
  requested: 'auto' | 'webgpu' | 'wasm';
  fallback: boolean;
  reason: string;
  fallbackError?: string;
  webgpuAvailable: boolean;
  wasmAvailable: boolean;
  threads: boolean;
  scheduler: {
    runs: number;
    skips: number;
    lastSecondaryFrame: number;
    lastSkipReason: string;
  };
  cache: {
    enabled: boolean;
    hits: number;
    misses: number;
    stores: number;
    localRuntime?: boolean;
  };
}

export interface VisionFrameResult {
  frameIndex: number;
  timestamp: string;
  status: 'ready' | 'unavailable';
  error?: string;
  model: string;
  modelLicense: string;
  latencyMs: number;
  totalLatencyMs?: number;
  loadMs?: number;
  rawCount?: number;
  suppressedCount?: number;
  detections: VisionDetection[];
  tracks: VisionTrack[];
  changes: SceneChangeEvent[];
  frameDiff: number;
  sceneChange: boolean;
  memoryMb?: number | null;
  profile?: ProfileSelection;
  events?: TacticalEvent[];
  sports?: SportsSummary;
  secondary?: SecondaryModelRead;
  runtime?: RuntimeRead;
}

export interface StateConflict {
  key: string;
  ocr: string;
  vision: string;
  note: string;
}

export interface VisionSummary {
  status: 'ready' | 'unavailable';
  model: string;
  modelLicense: string;
  error?: string;
  frameIndex: number;
  timestamp: string;
  latencyMs: number;
  memoryMb?: number | null;
  detections: VisionDetection[];
  tracks: VisionTrack[];
  changes: SceneChangeEvent[];
  frameDiff: number;
  sceneChange: boolean;
  profile?: ProfileSelection;
  events?: TacticalEvent[];
  sports?: SportsSummary;
  secondary?: SecondaryModelRead;
  runtime?: RuntimeRead;
}

export interface VisionInputFrame {
  imageData?: ImageData | null;
  width?: number;
  height?: number;
}

export type GameStateKey =
  | 'game'
  | 'objective'
  | 'health'
  | 'resources'
  | 'timer'
  | 'score'
  | 'playerStatus'
  | 'visibleEnemies'
  | 'visibleTeammates'
  | 'player'
  | 'weapons'
  | 'pickups'
  | 'vehicles'
  | 'environment'
  | 'tracking'
  | 'temporal';

export interface GameStateField {
  key: GameStateKey;
  value: string;
  confidence: number;
  source: 'ocr' | 'pixel' | 'game-match' | 'derived' | 'vision' | 'tracking' | 'temporal';
  at: string;
  confirmed: boolean;
  verified?: boolean;
  box?: Rect;
}

export interface GameStateMetrics {
  health?: { current: number; max: number | null };
  ammo?: { current: number; reserve: number | null };
  timerSeconds?: number;
  score?: { left: number; right: number | null };
  counters: Record<string, number>;
  enemies?: number;
  teammates?: number;
}

/** The measured state of the game at one screenshot, with its evidence. */
export interface GameState {
  fields: GameStateField[];
  metrics: GameStateMetrics;
  readAt: string;
  summary: string;
  confidence: 'high' | 'medium' | 'low';
  unknowns: string[];
  gameName: string;
  vision?: VisionSummary;
  conflicts?: StateConflict[];
}

export interface StateChange {
  key: GameStateKey;
  before: string;
  after: string;
  kind: 'changed' | 'appeared' | 'disappeared';
  delta?: string;
  at: string;
}

export interface DecisionReview {
  previousAction: string;
  observation: string;
  evidence: string[];
  verified: boolean;
}

export interface TacticalDecision {
  from: 'tactical';
  action: string;
  reason: string;
  evidence: string[];
  ruleIds: string[];
  risks: string[];
  priorities: string[];
  confidence: 'high' | 'medium' | 'low';
}

export interface CoachAnswer {
  source: 'multimodal' | 'live' | 'local';
  language: string;
  gameName: string;
  gameId: string;
  templateKey: TemplateKey;
  whatISee: string[];
  currentSituation: string;
  objective: string;
  problem: string;
  recommendedAction: string;
  steps: string[];
  warnings: string[];
  alternative: string;
  sources: CoachSource[];
  evidence: string[];
  confidence: 'high' | 'medium' | 'low';
  uncertainties: string[];
  followUps: string[];
  videoGuides: VideoGuide[];
  markdown: string;
  state?: GameState;
  changes?: StateChange[];
  review?: DecisionReview;
  decision?: TacticalDecision;
  multimodal?: MultimodalTelemetry;
  analysis?: CoachAnalysis;
  rawStructured?: {
    summary?: string;
    steps?: string[];
    loadout_or_settings?: string[];
    pro_tips?: string[];
  };
}

export interface CoachTurn {
  id: string;
  question: string;
  screenshotId: string | null;
  screenshotName: string | null;
  answeredAt: number;
  answer: CoachAnswer;
  state?: GameState | null;
}

export interface CoachRequestContext {
  question: string;
  language: Language;
  selectedGame: GameRecord | null;
  screenshot: ScreenshotRead | null;
  visual?: VisualInput | null;
  catalogue: GameDefinition[];
  history: CoachTurn[];
  signal?: AbortSignal;
  onProgress?: (label: string) => void;
}

export interface LearningPlanView {
  gameName: string;
  gameKnown: boolean;
  templateKey: TemplateKey;
  description: string;
  platforms: string[];
  objectiveVocabulary: string[];
  hudProfile: string;
  beginnerSteps: Array<{ title: string; detail: string }>;
  controls: Array<{ action: string; keyboard: string; gamepad: string; touch: string }>;
  videos: VideoGuide[];
  videoSearchUrl: string;
  imageSearchUrl: string;
  sources: CoachSource[];
  accent: string;
}
