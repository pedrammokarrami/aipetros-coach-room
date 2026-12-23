/**
 * End-to-end call: uploaded media + Petros Coach prompt → multimodal provider →
 * strict structured analysis → coach answer sections.
 *
 * This module never invents an answer. When the provider fails, times out or
 * returns unusable JSON it throws MultimodalError; the caller decides whether
 * to show an honest local fallback.
 */
import { analysisToMarkdown } from './answer';
import { estimateCost, orderedFrames, resolveMultimodalConfig, supportsNativeVideo } from './config';
import { parseCoachAnalysis } from './parse';
import { buildCoachPromptPair } from './prompt';
import { callMultimodalProvider } from './providers';
import {
  MultimodalError,
  type MultimodalAnalysisResult,
  type MultimodalConfig,
  type VisualInput,
} from './types';

export interface AnalyzeWithMultimodalParams {
  visual: VisualInput;
  question: string;
  language: string;
  languageName?: string;
  gameName?: string;
  gameGenre?: string;
  previousTurns?: Array<{ question: string; answer: string }>;
  auxiliaryHud?: string;
  config?: Partial<MultimodalConfig> | Record<string, unknown>;
  signal?: AbortSignal;
  onProgress?: (label: string) => void;
  fetchImpl?: typeof fetch;
}

function now(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

export async function analyzeWithMultimodalAi(
  params: AnalyzeWithMultimodalParams,
): Promise<MultimodalAnalysisResult> {
  const config = resolveMultimodalConfig(params.config);
  const visual = params.visual;
  const frames = orderedFrames(visual);
  if (visual.kind === 'image' && !visual.dataUrl) {
    throw new MultimodalError('The image has no data to send.', 'invalid_media');
  }
  if (visual.kind === 'video' && !visual.dataUrl && frames.length === 0) {
    throw new MultimodalError('The video has no file or frames to send.', 'invalid_media');
  }
  const prompt = buildCoachPromptPair({
    question: params.question,
    language: params.language,
    languageName: params.languageName,
    gameName: params.gameName,
    gameGenre: params.gameGenre,
    previousTurns: params.previousTurns,
    auxiliaryHud: params.auxiliaryHud,
    visual,
  });
  params.onProgress?.('multimodal');
  const started = now();
  const providerResult = await callMultimodalProvider({
    config,
    system: prompt.system,
    user: prompt.user,
    visual,
    question: params.question,
    language: params.language,
    gameName: params.gameName,
    previousTurns: params.previousTurns,
    auxiliaryHud: params.auxiliaryHud,
    signal: params.signal,
    fetchImpl: params.fetchImpl,
  });
  const elapsedMs = Math.max(0, Math.round(now() - started));
  const analysis = parseCoachAnalysis(providerResult.text, params.language);
  const usedVideo = Boolean(
    visual.kind === 'video' &&
      visual.nativeVideo &&
      visual.dataUrl &&
      supportsNativeVideo(providerResult.provider, providerResult.model),
  );
  const usage = providerResult.usage;
  const cost = estimateCost(providerResult.provider, providerResult.model, usage);
  return {
    analysis,
    markdown: analysisToMarkdown(analysis),
    telemetry: {
      provider: providerResult.provider,
      model: providerResult.model,
      endpoint: providerResult.endpoint,
      elapsedMs,
      usage,
      cost,
      inputKind: visual.kind,
      frameCount: frames.length,
      nativeVideo: Boolean(visual.nativeVideo),
      usedVideo,
    },
  };
}
