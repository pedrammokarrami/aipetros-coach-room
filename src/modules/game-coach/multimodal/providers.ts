/**
 * Provider adapters for the multimodal coach.
 *
 * Every adapter sends the same system prompt and user prompt plus the actual
 * image/video content to the provider and returns the model's raw text and
 * usage. Video uses native video input when the provider/model supports it;
 * otherwise the minimal chronological frame sequence is sent.
 */
import { orderedFrames, supportsNativeVideo } from './config';
import { MultimodalError, type MultimodalConfig, type MultimodalUsage, type VisualInput } from './types';

export interface ProviderCallParams {
  config: MultimodalConfig;
  system: string;
  user: string;
  visual: VisualInput;
  question: string;
  language: string;
  gameName?: string;
  previousTurns?: Array<{ question: string; answer: string }>;
  auxiliaryHud?: string;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
}

export interface ProviderCallResult {
  text: string;
  usage?: MultimodalUsage;
  endpoint: string;
  provider: string;
  model: string;
  raw: unknown;
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function contentFromOpenAi(raw: unknown): string {
  const record = asRecord(raw);
  if (!record) return '';
  const choices = Array.isArray(record.choices) ? record.choices : [];
  const first = asRecord(choices[0]);
  const message = asRecord(first?.message);
  const content = message?.content;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === 'string') return part;
        const rec = asRecord(part);
        return rec ? String(rec.text ?? '') : '';
      })
      .join('');
  }
  if (typeof record.output_text === 'string') return record.output_text;
  if (typeof record.text === 'string') return record.text;
  return '';
}

function usageFromOpenAi(raw: unknown): MultimodalUsage | undefined {
  const record = asRecord(raw);
  const usage = asRecord(record?.usage);
  if (!usage) return undefined;
  const promptTokens = Number(usage.prompt_tokens ?? usage.input_tokens ?? 0) || undefined;
  const completionTokens = Number(usage.completion_tokens ?? usage.output_tokens ?? 0) || undefined;
  const totalTokens = Number(usage.total_tokens ?? 0) || undefined;
  if (!promptTokens && !completionTokens && !totalTokens) return undefined;
  return { promptTokens, completionTokens, totalTokens, raw: usage };
}

function usageFromGemini(raw: unknown): MultimodalUsage | undefined {
  const record = asRecord(raw);
  const usage = asRecord(record?.usageMetadata);
  if (!usage) return undefined;
  const promptTokens = Number(usage.promptTokenCount ?? 0) || undefined;
  const completionTokens = Number(usage.candidatesTokenCount ?? 0) || undefined;
  const totalTokens = Number(usage.totalTokenCount ?? 0) || undefined;
  if (!promptTokens && !completionTokens && !totalTokens) return undefined;
  return { promptTokens, completionTokens, totalTokens, raw: usage };
}

function parseDataUrl(dataUrl: string): { mimeType: string; data: string } {
  const match = /^data:([^;,]+)?(?:;[^,]*)?;base64,([\s\S]*)$/i.exec(dataUrl);
  if (!match) {
    throw new MultimodalError('Media must be a base64 data URL for this provider.', 'invalid_media');
  }
  return { mimeType: match[1] || 'application/octet-stream', data: match[2] };
}

function chatCompletionsUrl(baseUrl: string): string {
  const clean = baseUrl.trim().replace(/\/+$/, '');
  if (/\/chat\/completions$/i.test(clean)) return clean;
  if (/\/v1$/i.test(clean)) return `${clean}/chat/completions`;
  return `${clean}/v1/chat/completions`;
}

function openAiContentParts(visual: VisualInput, provider: string, model: string): Array<Record<string, unknown>> {
  const parts: Array<Record<string, unknown>> = [];
  if (visual.kind === 'image' && visual.dataUrl) {
    parts.push({ type: 'image_url', image_url: { url: visual.dataUrl } });
    return parts;
  }
  const native =
    visual.kind === 'video' &&
    Boolean(visual.nativeVideo && visual.dataUrl && supportsNativeVideo(provider, model));
  if (native && visual.dataUrl) {
    parts.push({ type: 'video_url', video_url: { url: visual.dataUrl } });
    return parts;
  }
  const frames = orderedFrames(visual);
  if (frames.length > 0) {
    frames.forEach((frame, index) => {
      const stamp =
        typeof frame.timestampSec === 'number'
          ? `${frame.timestampSec.toFixed(2)}s`
          : frame.label || `frame ${index + 1}`;
      parts.push({ type: 'text', text: `Frame ${index + 1}/${frames.length} at ${stamp}:` });
      parts.push({ type: 'image_url', image_url: { url: frame.dataUrl } });
    });
    return parts;
  }
  if (visual.dataUrl) {
    parts.push({ type: 'video_url', video_url: { url: visual.dataUrl } });
    return parts;
  }
  throw new MultimodalError('The uploaded video has no video data or frames.', 'invalid_media');
}

function geminiParts(visual: VisualInput, provider: string, model: string): Array<Record<string, unknown>> {
  const parts: Array<Record<string, unknown>> = [];
  if (visual.kind === 'image' && visual.dataUrl) {
    const parsed = parseDataUrl(visual.dataUrl);
    parts.push({ inlineData: { mimeType: parsed.mimeType, data: parsed.data } });
    return parts;
  }
  const native =
    visual.kind === 'video' &&
    Boolean(visual.nativeVideo && visual.dataUrl && supportsNativeVideo(provider, model));
  if (native && visual.dataUrl) {
    const parsed = parseDataUrl(visual.dataUrl);
    parts.push({ inlineData: { mimeType: parsed.mimeType, data: parsed.data } });
    return parts;
  }
  const frames = orderedFrames(visual);
  if (frames.length > 0) {
    frames.forEach((frame, index) => {
      const stamp =
        typeof frame.timestampSec === 'number'
          ? `${frame.timestampSec.toFixed(2)}s`
          : frame.label || `frame ${index + 1}`;
      const parsed = parseDataUrl(frame.dataUrl);
      parts.push({ text: `Frame ${index + 1}/${frames.length} at ${stamp}:` });
      parts.push({ inlineData: { mimeType: parsed.mimeType, data: parsed.data } });
    });
    return parts;
  }
  throw new MultimodalError('The uploaded video has no video data or frames.', 'invalid_media');
}

function fetchJson(
  fetchImpl: typeof fetch,
  url: string,
  init: RequestInit,
  timeoutMs: number,
  external?: AbortSignal,
): Promise<{ status: number; body: unknown; text: string; elapsedMs: number }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  if (external) {
    if (external.aborted) controller.abort();
    else external.addEventListener('abort', onAbort, { once: true });
  }
  const started = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return (async () => {
    try {
      const response = await fetchImpl(url, { ...init, signal: controller.signal });
      const text = await response.text();
      const elapsed = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - started);
      let body: unknown = null;
      try {
        body = text ? (JSON.parse(text) as unknown) : null;
      } catch {
        body = null;
      }
      return { status: response.status, body, text, elapsedMs: elapsed };
    } catch (error) {
      if (external?.aborted) throw new DOMException('Aborted', 'AbortError');
      if (controller.signal.aborted) {
        throw new MultimodalError(`Multimodal request timed out after ${timeoutMs} ms.`, 'timeout', 504);
      }
      throw error;
    } finally {
      clearTimeout(timer);
      if (external) external.removeEventListener('abort', onAbort);
    }
  })();
}

function errorMessage(body: unknown, text: string): string {
  const record = asRecord(body);
  const nested = asRecord(record?.error);
  return String(
    nested?.message ||
      record?.error ||
      record?.detail ||
      record?.message ||
      (text || '').slice(0, 240) ||
      'upstream provider error',
  );
}

async function callOpenAiCompatible(params: ProviderCallParams): Promise<ProviderCallResult> {
  const { config, visual, system, user } = params;
  const fetchImpl = params.fetchImpl || fetch;
  const isPollinations = config.provider === 'pollinations';
  const base = config.baseUrl || (isPollinations ? 'https://gen.pollinations.ai/v1' : '');
  if (!base) {
    throw new MultimodalError('No base URL is configured for the OpenAI-compatible provider.', 'config');
  }
  const model = config.model || (isPollinations ? 'google/gemini-3.8-flash' : '');
  if (!model) {
    throw new MultimodalError('No multimodal model is configured.', 'config');
  }
  const parts = openAiContentParts(visual, config.provider, model);
  const body: Record<string, unknown> = {
    model,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: [{ type: 'text', text: user }, ...parts] },
    ],
    temperature: config.temperature,
    max_tokens: config.maxOutputTokens,
    stream: false,
  };
  // NVIDIA Nemotron Omni emits chain-of-thought by default; the coach parser
  // needs the JSON answer without a visible reasoning trace.
  if (/nemotron-3-nano-omni/i.test(model)) {
    body.top_k = 1;
    body.chat_template_kwargs = { enable_thinking: false };
  }
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  if (config.apiKey) headers.Authorization = `Bearer ${config.apiKey}`;
  const endpoint = chatCompletionsUrl(base);
  throwIfAborted(params.signal);
  const result = await fetchJson(
    fetchImpl,
    endpoint,
    { method: 'POST', headers, body: JSON.stringify(body) },
    config.timeoutMs,
    params.signal,
  );
  if (result.status < 200 || result.status >= 300) {
    throw new MultimodalError(
      `Provider ${config.provider} returned HTTP ${result.status}: ${errorMessage(result.body, result.text)}`,
      'provider_error',
      result.status,
    );
  }
  const text = contentFromOpenAi(result.body);
  if (!text.trim()) {
    throw new MultimodalError(
      `Provider ${config.provider} returned an empty answer: ${errorMessage(result.body, result.text)}`,
      'empty_response',
    );
  }
  return {
    text,
    usage: usageFromOpenAi(result.body),
    endpoint,
    provider: config.provider,
    model,
    raw: result.body,
  };
}

async function callGemini(params: ProviderCallParams): Promise<ProviderCallResult> {
  const { config, system, user, visual } = params;
  const fetchImpl = params.fetchImpl || fetch;
  if (!config.apiKey) {
    throw new MultimodalError('The Gemini provider needs an API key.', 'config');
  }
  const model = config.model || 'gemini-3.8-flash';
  const base = (config.baseUrl || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/+$/, '');
  const endpoint = `${base}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(
    config.apiKey,
  )}`;
  const body = {
    systemInstruction: { parts: [{ text: system }] },
    contents: [
      {
        role: 'user',
        parts: [{ text: user }, ...geminiParts(visual, 'gemini', model)],
      },
    ],
    generationConfig: {
      temperature: config.temperature,
      maxOutputTokens: config.maxOutputTokens,
      responseMimeType: 'application/json',
    },
  };
  throwIfAborted(params.signal);
  const result = await fetchJson(
    fetchImpl,
    endpoint,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
    },
    config.timeoutMs,
    params.signal,
  );
  if (result.status < 200 || result.status >= 300) {
    throw new MultimodalError(
      `Gemini returned HTTP ${result.status}: ${errorMessage(result.body, result.text)}`,
      'provider_error',
      result.status,
    );
  }
  const record = asRecord(result.body);
  const candidates = Array.isArray(record?.candidates) ? record.candidates : [];
  const content = asRecord(asRecord(candidates[0])?.content);
  const parts = Array.isArray(content?.parts) ? content.parts : [];
  const text = parts
    .map((part) => asRecord(part)?.text)
    .filter((value): value is string => typeof value === 'string')
    .join('');
  if (!text.trim()) {
    const block = errorMessage(record?.promptFeedback, result.text);
    throw new MultimodalError(`Gemini returned an empty answer: ${block}`, 'empty_response');
  }
  return {
    text,
    usage: usageFromGemini(result.body),
    endpoint,
    provider: 'gemini',
    model,
    raw: result.body,
  };
}

function proxyBody(params: ProviderCallParams): Record<string, unknown> {
  const { config, visual, question, language, gameName, previousTurns, auxiliaryHud } = params;
  const body: Record<string, unknown> = {
    question,
    language,
    game: gameName || undefined,
    history: previousTurns || [],
    auxiliary_hud: auxiliaryHud || undefined,
    media: {
      kind: visual.kind,
      name: visual.name,
      mime_type: visual.mimeType,
      data_url: visual.dataUrl || undefined,
      frames: orderedFrames(visual).map((frame) => ({
        data_url: frame.dataUrl,
        timestamp_sec: frame.timestampSec,
        label: frame.label,
      })),
      native_video: Boolean(visual.nativeVideo),
      duration_sec: visual.durationSec,
      width: visual.width,
      height: visual.height,
    },
  };
  if (config.provider !== 'proxy') body.provider = config.provider;
  if (config.model) body.model = config.model;
  return body;
}

async function callProxy(params: ProviderCallParams): Promise<ProviderCallResult> {
  const { config } = params;
  const fetchImpl = params.fetchImpl || fetch;
  const urls = config.proxyUrls && config.proxyUrls.length ? config.proxyUrls : [];
  if (!urls.length) {
    throw new MultimodalError('No multimodal proxy endpoint is configured.', 'config');
  }
  const body = JSON.stringify(proxyBody(params));
  throwIfAborted(params.signal);
  return new Promise<ProviderCallResult>((resolve, reject) => {
    let settled = false;
    let failed = 0;
    let lastError: unknown = null;
    const controllers: Array<() => void> = [];
    const finish = (value: ProviderCallResult) => {
      if (settled) return;
      settled = true;
      for (const stop of controllers) stop();
      resolve(value);
    };
    const fail = (error: unknown) => {
      lastError = error;
      failed += 1;
      if (failed >= urls.length && !settled) {
        settled = true;
        reject(
          lastError instanceof MultimodalError
            ? lastError
            : new MultimodalError(String((lastError as Error)?.message || lastError), 'proxy_error'),
        );
      }
    };
    for (const url of urls) {
      const local = new AbortController();
      controllers.push(() => local.abort());
      const onExternal = () => local.abort();
      if (params.signal) {
        if (params.signal.aborted) {
          fail(new DOMException('Aborted', 'AbortError'));
          continue;
        }
        params.signal.addEventListener('abort', onExternal, { once: true });
      }
      (async () => {
        try {
          const result = await fetchJson(
            fetchImpl,
            url,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
              body,
            },
            config.timeoutMs,
            local.signal,
          );
          params.signal?.removeEventListener('abort', onExternal);
          if (params.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
          if (result.status < 200 || result.status >= 300) {
            throw new MultimodalError(
              `Coach proxy ${url} returned HTTP ${result.status}: ${errorMessage(result.body, result.text)}`,
              'proxy_error',
              result.status,
            );
          }
          const outer = asRecord(result.body);
          const data = asRecord(outer?.data);
          const inner = data && (data.analysis || data.markdown || data.provider) ? data : outer;
          if (!inner) throw new MultimodalError('The coach proxy returned an empty body.', 'empty_response');
          const analysis = asRecord(inner.analysis);
          const text = analysis
            ? JSON.stringify(analysis)
            : typeof inner.markdown === 'string'
              ? inner.markdown
              : JSON.stringify(inner);
          const usageRecord = asRecord(inner.usage);
          const usage: MultimodalUsage | undefined = usageRecord
            ? {
                promptTokens:
                  Number(usageRecord.prompt_tokens ?? usageRecord.promptTokens ?? 0) || undefined,
                completionTokens:
                  Number(usageRecord.completion_tokens ?? usageRecord.completionTokens ?? 0) ||
                  undefined,
                totalTokens:
                  Number(usageRecord.total_tokens ?? usageRecord.totalTokens ?? 0) || undefined,
                raw: usageRecord,
              }
            : undefined;
          return finish({
            text,
            usage,
            endpoint: url,
            provider: String(inner.provider || 'proxy'),
            model: String(inner.model || config.model || 'proxy'),
            raw: inner,
          });
        } catch (error) {
          params.signal?.removeEventListener('abort', onExternal);
          fail(error);
        }
      })();
    }
  });
}

export async function callMultimodalProvider(params: ProviderCallParams): Promise<ProviderCallResult> {
  if (params.config.provider === 'proxy') return callProxy(params);
  if (params.config.provider === 'gemini') return callGemini(params);
  return callOpenAiCompatible(params);
}
