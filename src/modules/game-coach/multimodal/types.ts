/**
 * Types for the multimodal AI coach.
 *
 * The uploaded screenshot, photo or gameplay video is sent to a vision /
 * video-capable AI model together with the Petros Coach prompt. The model
 * returns one structured analysis that separates what is visible from what
 * is inferred and what is unknown. Local OCR and pixel readings are optional
 * auxiliary context only; they never replace the model's reading.
 */
export type MultimodalProviderId = 'proxy' | 'pollinations' | 'gemini' | 'openai-compatible';

export type MultimodalInputKind = 'image' | 'video';

export interface MultimodalFrame {
  dataUrl: string;
  /** Seconds from the start of the video, when known. */
  timestampSec?: number;
  label?: string;
}

export interface VisualInput {
  kind: MultimodalInputKind;
  name: string;
  mimeType: string;
  dataUrl?: string;
  frames?: MultimodalFrame[];
  nativeVideo?: boolean;
  width?: number;
  height?: number;
  durationSec?: number;
  sizeBytes?: number;
  preparedBy?: 'browser' | 'node' | 'test';
}

export interface MultimodalModelPricing {
  currency: string;
  promptTextPer1M?: number;
  promptImagePer1M?: number;
  promptVideoPer1M?: number;
  completionPer1M?: number;
}

export interface MultimodalModelOption {
  id: string;
  provider: MultimodalProviderId;
  model: string;
  title: string;
  input: Array<'text' | 'image' | 'audio' | 'video'>;
  nativeVideo: boolean;
  paidOnly?: boolean;
  pricing?: MultimodalModelPricing;
  contextTokens?: number;
  notes?: string;
}

export interface MultimodalConfig {
  provider: MultimodalProviderId;
  model: string;
  apiKey?: string;
  baseUrl?: string;
  proxyUrls?: string[];
  timeoutMs: number;
  maxFrames: number;
  maxImageSide: number;
  maxVideoFrameSide: number;
  maxNativeVideoBytes: number;
  temperature: number;
  maxOutputTokens: number;
}

export interface CoachHudObservation {
  label: string;
  value: string;
  confidence: number;
  visible: boolean;
}

export interface CoachMistake {
  mistake: string;
  evidence: string;
  impact: string;
}

export interface CoachOpportunity {
  opportunity: string;
  evidence: string;
  action: string;
}

export interface CoachInference {
  claim: string;
  basis: string;
  confidence: number;
}

export interface CoachVisibleEvent {
  timestamp: string;
  event: string;
  evidence: string;
}

export interface CoachTeaching {
  concept: string;
  explanation: string;
  drill: string;
}

export interface CoachAnalysis {
  language: string;
  game: {
    name: string;
    genre: string;
    confidence: number;
    evidence: string[];
  };
  hud: CoachHudObservation[];
  player: {
    description: string;
    state: string;
  };
  environment: string;
  visibleEvents: CoachVisibleEvent[];
  situation: string;
  mistakes: CoachMistake[];
  opportunities: CoachOpportunity[];
  objective: string;
  recommendedAction: string;
  steps: string[];
  teaching: CoachTeaching;
  facts: string[];
  inferences: CoachInference[];
  unknowns: string[];
  confidence: 'high' | 'medium' | 'low';
  followUps: string[];
}

export interface MultimodalUsage {
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  raw?: unknown;
}

export interface MultimodalCostEstimate {
  amount?: number;
  currency: string;
  note: string;
}

export interface MultimodalTelemetry {
  provider: string;
  model: string;
  endpoint: string;
  elapsedMs: number;
  usage?: MultimodalUsage;
  cost?: MultimodalCostEstimate;
  inputKind: MultimodalInputKind;
  frameCount: number;
  nativeVideo: boolean;
  usedVideo: boolean;
}

export interface MultimodalAnalysisResult {
  analysis: CoachAnalysis;
  markdown: string;
  telemetry: MultimodalTelemetry;
}

export class MultimodalError extends Error {
  readonly code: string;
  readonly status?: number;

  constructor(message: string, code = 'multimodal_error', status?: number) {
    super(message);
    this.name = 'MultimodalError';
    this.code = code;
    this.status = status;
  }
}
