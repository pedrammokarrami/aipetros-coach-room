/**
 * Provider and model selection for the multimodal coach.
 *
 * The same request can go through the same-origin proxy (the production path,
 * where the API key stays on the server) or directly to a provider for local
 * development and tests. Every provider/model can be switched with a runtime
 * override, a Vite env variable or the localStorage entry without touching
 * the coach code.
 */
import type {
  MultimodalConfig,
  MultimodalCostEstimate,
  MultimodalModelOption,
  MultimodalProviderId,
  MultimodalUsage,
  VisualInput,
} from './types';

/**
 * Evaluated models, with the catalogue prices read on 2026-12-23.
 * Prices are a comparison aid, not a billing guarantee; verify the provider's
 * current catalogue before committing to a volume.
 */
export const MULTIMODAL_MODELS: MultimodalModelOption[] = [
  {
    id: 'pollinations:google/gemini-3.8-flash',
    provider: 'pollinations',
    model: 'google/gemini-3.8-flash',
    title: 'Gemini 3.8 Flash (Pollinations)',
    input: ['text', 'image', 'audio', 'video'],
    nativeVideo: true,
    paidOnly: true,
    pricing: {
      currency: 'pollen',
      promptTextPer1M: 0.75,
      promptImagePer1M: 0.75,
      promptVideoPer1M: 0.75,
      completionPer1M: 3.75,
    },
    contextTokens: 1048576,
    notes:
      'Native image and video understanding. Strongest tactical reasoning in the evaluated set; about 10x the price of GPT-6 Luna.',
  },
  {
    id: 'pollinations:openai/gpt-6-luna',
    provider: 'pollinations',
    model: 'openai/gpt-6-luna',
    title: 'GPT-6 Luna (Pollinations)',
    input: ['text', 'image'],
    nativeVideo: false,
    paidOnly: false,
    pricing: {
      currency: 'pollen',
      promptTextPer1M: 0.075,
      promptImagePer1M: 0.075,
      completionPer1M: 0.375,
    },
    contextTokens: 1048576,
    notes:
      'Cheapest evaluated image model. Good for fast HUD/screenshot checks; video needs extracted frames.',
  },
  {
    id: 'pollinations:deepseek/deepseek-v4.1-flash-1017',
    provider: 'pollinations',
    model: 'deepseek/deepseek-v4.1-flash-1017',
    title: 'DeepSeek V4.1 Flash 1017 (Pollinations)',
    input: ['text', 'image'],
    nativeVideo: false,
    paidOnly: false,
    pricing: {
      currency: 'pollen',
      promptTextPer1M: 0.15,
      promptImagePer1M: 0.15,
      completionPer1M: 0.6,
    },
    notes: 'Low-cost vision option; frames only for video.',
  },
  {
    id: 'pollinations:inclusionai/ling-3.0-flash-vl',
    provider: 'pollinations',
    model: 'inclusionai/ling-3.0-flash-vl',
    title: 'Ling 3.0 Flash VL (Pollinations)',
    input: ['text', 'image', 'video'],
    nativeVideo: true,
    paidOnly: true,
    pricing: {
      currency: 'pollen',
      promptTextPer1M: 0.06,
      promptImagePer1M: 0.06,
      promptVideoPer1M: 0.06,
      completionPer1M: 0.18,
    },
    notes: 'Cheapest native-video option in the catalogue; smaller model than Gemini 3.8 Flash.',
  },
  {
    id: 'gemini:gemini-2.5-flash',
    provider: 'gemini',
    model: 'gemini-2.5-flash',
    title: 'Gemini 2.5 Flash (Google AI Studio)',
    input: ['text', 'image', 'audio', 'video'],
    nativeVideo: true,
    pricing: {
      currency: 'USD',
      promptTextPer1M: 0.3,
      promptImagePer1M: 0.3,
      promptVideoPer1M: 0.3,
      completionPer1M: 2.5,
    },
    contextTokens: 1048576,
    notes:
      'Direct Google API with native video. Free tier is available; listed unit prices are approximate and should be checked on the current pricing page.',
  },
];

export const PROXY_ENDPOINTS = [
  '/aigameria-ask/api/v1/coach/analyze',
  '/aigameria-ai/api/v1/coach/analyze',
];

const DEFAULT_CONFIG: MultimodalConfig = {
  provider: 'proxy',
  model: '',
  proxyUrls: PROXY_ENDPOINTS,
  timeoutMs: 45_000,
  maxFrames: 6,
  maxImageSide: 1600,
  maxVideoFrameSide: 1024,
  maxNativeVideoBytes: 12 * 1024 * 1024,
  temperature: 0.2,
  maxOutputTokens: 2200,
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function stringValue(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function numberValue(value: unknown, fallback: number): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function modelId(provider: string, model: string): string {
  return `${provider}:${model}`;
}

export function findModelOption(
  provider: string,
  model: string,
): MultimodalModelOption | undefined {
  const cleanProvider = stringValue(provider) || 'proxy';
  const cleanModel = stringValue(model);
  if (!cleanModel) return undefined;
  return (
    MULTIMODAL_MODELS.find((entry) => entry.provider === cleanProvider && entry.model === cleanModel) ||
    MULTIMODAL_MODELS.find((entry) => entry.model === cleanModel)
  );
}

export function defaultModelFor(provider: MultimodalProviderId): string {
  if (provider === 'pollinations') return 'google/gemini-3.8-flash';
  if (provider === 'gemini') return 'gemini-2.5-flash';
  return '';
}

export function supportsNativeVideo(provider: string, model: string): boolean {
  if (provider === 'gemini') return true;
  const option = findModelOption(provider, model);
  if (option) return option.nativeVideo;
  const lower = stringValue(model).toLowerCase();
  return /gemini|qwen3\.8|ling-.*vl|video/.test(lower);
}

function envConfig(): Record<string, unknown> {
  const env =
    ((import.meta as unknown as { env?: Record<string, string | undefined> }).env || {}) as Record<
      string,
      string | undefined
    >;
  const out: Record<string, unknown> = {};
  if (env.VITE_COACH_MULTIMODAL_PROVIDER) out.provider = env.VITE_COACH_MULTIMODAL_PROVIDER;
  if (env.VITE_COACH_MULTIMODAL_MODEL) out.model = env.VITE_COACH_MULTIMODAL_MODEL;
  if (env.VITE_COACH_MULTIMODAL_API_KEY) out.apiKey = env.VITE_COACH_MULTIMODAL_API_KEY;
  if (env.VITE_COACH_MULTIMODAL_BASE_URL) out.baseUrl = env.VITE_COACH_MULTIMODAL_BASE_URL;
  if (env.VITE_COACH_MULTIMODAL_PROXY_URL) {
    out.proxyUrls = env.VITE_COACH_MULTIMODAL_PROXY_URL.split(',')
      .map((value) => value.trim())
      .filter(Boolean);
  }
  return out;
}

function storageConfig(): Record<string, unknown> {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem('aigameria.coach.multimodal');
    if (!raw) return {};
    return asRecord(JSON.parse(raw)) || {};
  } catch {
    return {};
  }
}

function globalConfig(): Record<string, unknown> {
  const host = globalThis as unknown as { __AIGAMERIA_MULTIMODAL_CONFIG__?: unknown };
  return asRecord(host.__AIGAMERIA_MULTIMODAL_CONFIG__) || {};
}

function providerOf(value: unknown, fallback: MultimodalProviderId): MultimodalProviderId {
  const clean = stringValue(value).toLowerCase();
  if (
    clean === 'proxy' ||
    clean === 'pollinations' ||
    clean === 'gemini' ||
    clean === 'openai-compatible'
  ) {
    return clean;
  }
  return fallback;
}

export function resolveMultimodalConfig(
  override?: Partial<MultimodalConfig> | Record<string, unknown>,
): MultimodalConfig {
  const merged: Record<string, unknown> = {
    ...DEFAULT_CONFIG,
    ...globalConfig(),
    ...storageConfig(),
    ...envConfig(),
    ...(override ? (override as Record<string, unknown>) : {}),
  };
  const provider = providerOf(merged.provider, DEFAULT_CONFIG.provider);
  let model = stringValue(merged.model);
  if (!model && provider !== 'proxy' && provider !== 'openai-compatible') {
    model = defaultModelFor(provider);
  }
  const proxyUrls = Array.isArray(merged.proxyUrls)
    ? merged.proxyUrls.map((value) => stringValue(value)).filter(Boolean)
    : DEFAULT_CONFIG.proxyUrls;
  return {
    provider,
    model,
    apiKey: stringValue(merged.apiKey) || undefined,
    baseUrl: stringValue(merged.baseUrl) || undefined,
    proxyUrls: proxyUrls && proxyUrls.length ? proxyUrls : DEFAULT_CONFIG.proxyUrls,
    timeoutMs: numberValue(merged.timeoutMs, DEFAULT_CONFIG.timeoutMs),
    maxFrames: numberValue(merged.maxFrames, DEFAULT_CONFIG.maxFrames),
    maxImageSide: numberValue(merged.maxImageSide, DEFAULT_CONFIG.maxImageSide),
    maxVideoFrameSide: numberValue(merged.maxVideoFrameSide, DEFAULT_CONFIG.maxVideoFrameSide),
    maxNativeVideoBytes: numberValue(merged.maxNativeVideoBytes, DEFAULT_CONFIG.maxNativeVideoBytes),
    temperature:
      typeof merged.temperature === 'number' && Number.isFinite(merged.temperature)
        ? merged.temperature
        : DEFAULT_CONFIG.temperature,
    maxOutputTokens: numberValue(merged.maxOutputTokens, DEFAULT_CONFIG.maxOutputTokens),
  };
}

/** Ordered frames: chronological when timestamps exist, otherwise the given order. */
export function orderedFrames(visual: VisualInput) {
  const frames = Array.isArray(visual.frames) ? visual.frames.filter((frame) => frame && frame.dataUrl) : [];
  const allTimed = frames.length > 1 && frames.every((frame) => typeof frame.timestampSec === 'number');
  if (!allTimed) return frames;
  return [...frames].sort((a, b) => (a.timestampSec || 0) - (b.timestampSec || 0));
}

/**
 * Estimate the cost of one analysis from the reported token usage.
 * Without usage the estimate is absent rather than invented.
 */
export function estimateCost(
  provider: string,
  model: string,
  usage: MultimodalUsage | undefined,
): MultimodalCostEstimate | undefined {
  const option = findModelOption(provider, model);
  const pricing = option?.pricing;
  if (!pricing) return undefined;
  if (!usage || (!usage.promptTokens && !usage.completionTokens && !usage.totalTokens)) {
    return {
      currency: pricing.currency,
      note: 'The provider did not return token usage; cost is not estimated.',
    };
  }
  const promptTokens = usage.promptTokens || 0;
  const completionTokens = usage.completionTokens || 0;
  const promptPrice =
    pricing.promptImagePer1M ?? pricing.promptTextPer1M ?? pricing.promptVideoPer1M ?? 0;
  const completionPrice = pricing.completionPer1M ?? 0;
  const amount =
    (promptTokens / 1_000_000) * promptPrice +
    (completionTokens / 1_000_000) * completionPrice;
  const note =
    pricing.currency === 'pollen'
      ? 'Estimated in Pollinations pollen units from the model catalogue prices; verify current rates.'
      : 'Estimated from the provider price table; verify current rates.';
  return {
    amount: Number(amount.toFixed(8)),
    currency: pricing.currency,
    note,
  };
}

export function hasDirectCredentials(config: MultimodalConfig): boolean {
  if (config.provider === 'proxy') return Boolean(config.proxyUrls?.length);
  if (config.provider === 'openai-compatible') {
    return Boolean(config.baseUrl && config.model);
  }
  return Boolean(config.apiKey);
}
