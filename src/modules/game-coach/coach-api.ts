/**
 * Calling the real AIGAMERIA coach backend.
 *
 * The site has two live faces of the same FastAPI coach (`/aigameria-ask/` on
 * 8080 and `/aigameria-ai/` on 8095). Both are asked at once and the first
 * valid answer wins; the other request is aborted. When both fail or time out
 * the caller gets `null` and builds an honest local reading instead.
 */
export interface LiveCoachPayload {
  endpoint: string;
  elapsedMs: number;
  markdown: string;
  structured: {
    game: string;
    topic: string;
    summary: string;
    steps: string[];
    loadout_or_settings: string[];
    pro_tips: string[];
    sources: Array<{ title: string; url: string }>;
    language: string;
  };
  raw: unknown;
}

const ENDPOINTS = ['/aigameria-ask/api/v1/ask', '/aigameria-ai/api/v1/ask'];
const DEFAULT_TIMEOUT_MS = 36_000;

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function stringList(value: unknown, limit = 14): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) => (typeof entry === 'string' ? entry.trim() : ''))
    .filter((entry) => entry.length > 0)
    .slice(0, limit);
}

function validSources(value: unknown): Array<{ title: string; url: string }> {
  if (!Array.isArray(value)) return [];
  const out: Array<{ title: string; url: string }> = [];
  const seen = new Set<string>();
  for (const entry of value) {
    const rec = asRecord(entry);
    if (!rec) continue;
    const url = String(rec.url ?? '').trim();
    if (!/^https?:\/\//i.test(url) || seen.has(url)) continue;
    seen.add(url);
    const title = String(rec.title ?? '').trim() || url;
    out.push({ title: title.slice(0, 220), url });
  }
  return out.slice(0, 8);
}

export function parseLiveAskResponse(raw: unknown, endpoint: string, elapsedMs: number): LiveCoachPayload | null {
  const outer = asRecord(raw);
  if (!outer) return null;
  const dataRec = asRecord(outer.data);
  const inner =
    dataRec && ('structured' in dataRec || 'markdown' in dataRec) ? dataRec : outer;
  const structuredRaw = asRecord(inner.structured) || {};
  const sources = validSources(structuredRaw.sources ?? inner.sources);
  const markdown = typeof inner.markdown === 'string' ? inner.markdown.trim() : '';
  const structured = {
    game: String(structuredRaw.game ?? '').trim(),
    topic: String(structuredRaw.topic ?? '').trim(),
    summary: String(structuredRaw.summary ?? '').trim(),
    steps: stringList(structuredRaw.steps),
    loadout_or_settings: stringList(
      structuredRaw.loadout_or_settings ?? structuredRaw.loadoutOrSettings,
    ),
    pro_tips: stringList(structuredRaw.pro_tips ?? structuredRaw.proTips),
    sources,
    language: String(structuredRaw.language ?? inner.answer_language ?? '').trim(),
  };
  if (!markdown && !structured.summary && structured.steps.length === 0) return null;
  return {
    endpoint,
    elapsedMs,
    markdown,
    structured,
    raw: inner,
  };
}

async function askOne(
  endpoint: string,
  body: Record<string, unknown>,
  timeoutMs: number,
  external?: AbortSignal,
): Promise<LiveCoachPayload> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  if (external) {
    if (external.aborted) controller.abort();
    else external.addEventListener('abort', onAbort, { once: true });
  }
  const started = typeof performance !== 'undefined' ? performance.now() : Date.now();
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const type = response.headers.get('content-type') || '';
    if (!type.includes('application/json')) {
      throw new Error('not JSON');
    }
    const raw = (await response.json()) as unknown;
    const elapsed = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - started);
    const parsed = parseLiveAskResponse(raw, endpoint, elapsed);
    if (!parsed) throw new Error('the answer had no usable fields');
    return parsed;
  } finally {
    clearTimeout(timer);
    if (external) external.removeEventListener('abort', onAbort);
  }
}

function endpointsFor(baseUrl?: string): string[] {
  const base = String(baseUrl || '').trim().replace(/\/+$/, '');
  if (base) {
    return [`${base}/aigameria-ask/api/v1/ask`, `${base}/aigameria-ai/api/v1/ask`];
  }
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env || {};
  const custom = String(env.VITE_COACH_ASK_URL || '').trim();
  return custom ? [custom, ...ENDPOINTS] : [...ENDPOINTS];
}

/**
 * Races the two live coach endpoints. A first valid answer wins at once;
 * `null` means every endpoint failed, never that an answer was made up.
 * `baseUrl` is only for a test on another origin; the page itself uses
 * its own origin. `retries` repeats a failing endpoint before it gives up.
 */
export async function askLiveCoach(params: {
  question: string;
  game?: string;
  topic?: string;
  language: string;
  timeoutMs?: number;
  retries?: number;
  baseUrl?: string;
  onAttempt?: (endpoint: string, attempt: number) => void;
  signal?: AbortSignal;
}): Promise<LiveCoachPayload | null> {
  const endpoints = endpointsFor(params.baseUrl);
  const body: Record<string, unknown> = {
    question: params.question,
    game: params.game || undefined,
    topic: params.topic || undefined,
    language: params.language,
    include_sources: true,
    use_cache: true,
  };
  const timeoutMs = params.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const retries = Math.max(0, Math.min(3, Math.floor(params.retries ?? 0)));
  throwIfAborted(params.signal);
  return new Promise<LiveCoachPayload | null>((resolve) => {
    let settled = false;
    let failed = 0;
    const controllers: Array<() => void> = [];
    const finish = (payload: LiveCoachPayload | null) => {
      if (settled) return;
      settled = true;
      for (const stop of controllers) stop();
      resolve(payload);
    };
    const runEndpoint = async (endpoint: string): Promise<LiveCoachPayload> => {
      let lastError: unknown = new Error('the endpoint did not answer');
      for (let attempt = 0; attempt <= retries; attempt += 1) {
        if (settled) throw lastError;
        params.onAttempt?.(endpoint, attempt);
        try {
          return await askOne(endpoint, body, timeoutMs, params.signal);
        } catch (error) {
          lastError = error;
        }
      }
      throw lastError;
    };
    for (const endpoint of endpoints) {
      const controller = new AbortController();
      controllers.push(() => controller.abort());
      runEndpoint(endpoint)
        .then((payload) => {
          if (!settled) finish(payload);
        })
        .catch(() => {
          failed += 1;
          if (failed >= endpoints.length && !settled) finish(null);
        });
    }
  });
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }
}
