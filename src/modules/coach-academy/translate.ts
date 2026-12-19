/**
 * Keyless translation for the generated coach UI.
 *
 * The coach page speaks every language the visitor types in, so the page's
 * generated text is translated on the visitor's device through public,
 * keyless endpoints (the same free chain the coach API uses). Results are
 * cached in memory and in localStorage so a repeated visit is instant.
 * When no endpoint answers, the original string is kept — nothing is ever
 * invented.
 */

const SOURCE = 'en';
const STORAGE_PREFIX = 'aipetros.coach.i18n.v1.';
const REQUEST_TIMEOUT_MS = 3500;
const TOTAL_BUDGET_MS = 5500;
const CHUNK_SIZE = 24;

const memory = new Map<string, string>();

function langKey(target: string): string {
  return String(target || 'en').trim().toLowerCase().split(/[-_]/)[0] || 'en';
}

function storageAvailable(): boolean {
  try {
    return typeof localStorage !== 'undefined';
  } catch {
    return false;
  }
}

function readStored(target: string): Record<string, string> {
  if (!storageAvailable()) return {};
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + target);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, string>)
      : {};
  } catch {
    return {};
  }
}

function writeStored(target: string, map: Record<string, string>): void {
  if (!storageAvailable()) return;
  try {
    const entries = Object.entries(map).slice(-600);
    localStorage.setItem(STORAGE_PREFIX + target, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // A full or blocked storage keeps the in-memory cache only.
  }
}

async function fetchWithTimeout(url: string): Promise<Response | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json, text/plain, */*' },
      signal: controller.signal,
    });
    return response.ok ? response : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function googleTranslate(text: string, target: string): Promise<string> {
  const url =
    'https://translate.googleapis.com/translate_a/single?client=gtx' +
    `&sl=${encodeURIComponent(SOURCE)}&tl=${encodeURIComponent(target)}&dt=t&q=${encodeURIComponent(text)}`;
  const response = await fetchWithTimeout(url);
  if (!response) return '';
  const payload = (await response.json()) as unknown;
  if (!Array.isArray(payload) || !Array.isArray(payload[0])) return '';
  const out = (payload[0] as unknown[])
    .map((part) => (Array.isArray(part) && typeof part[0] === 'string' ? (part[0] as string) : ''))
    .join('');
  return out.trim();
}

async function simplyTranslate(text: string, target: string): Promise<string> {
  const url =
    'https://simplytranslate.org/api/translate/?engine=google' +
    `&from=${encodeURIComponent(SOURCE)}&to=${encodeURIComponent(target)}&text=${encodeURIComponent(text)}`;
  const response = await fetchWithTimeout(url);
  if (!response) return '';
  const payload = (await response.json()) as Record<string, unknown>;
  return typeof payload?.['translated-text'] === 'string'
    ? (payload['translated-text'] as string).trim()
    : '';
}

async function lingvaTranslate(text: string, target: string): Promise<string> {
  const url = `https://lingva.ml/api/v1/${encodeURIComponent(SOURCE)}/${encodeURIComponent(target)}/${encodeURIComponent(text)}`;
  const response = await fetchWithTimeout(url);
  if (!response) return '';
  const payload = (await response.json()) as Record<string, unknown>;
  return typeof payload?.translation === 'string' ? (payload.translation as string).trim() : '';
}

async function myMemoryTranslate(text: string, target: string): Promise<string> {
  const url =
    'https://api.mymemory.translated.net/get?q=' +
    `${encodeURIComponent(text)}&langpair=${encodeURIComponent(SOURCE)}%7C${encodeURIComponent(target)}`;
  const response = await fetchWithTimeout(url);
  if (!response) return '';
  const payload = (await response.json()) as Record<string, unknown>;
  const data = payload?.responseData as Record<string, unknown> | undefined;
  const translated = typeof data?.translatedText === 'string' ? data.translatedText.trim() : '';
  if (!translated || /MYMEMORY WARNING/i.test(translated)) return '';
  return translated;
}

const ENGINES: Array<(text: string, target: string) => Promise<string>> = [
  googleTranslate,
  simplyTranslate,
  lingvaTranslate,
  myMemoryTranslate,
];

async function translateOne(
  text: string,
  target: string,
  deadline: number,
): Promise<string> {
  for (const engine of ENGINES) {
    if (Date.now() >= deadline) break;
    try {
      const remaining = Math.max(500, Math.min(REQUEST_TIMEOUT_MS, deadline - Date.now()));
      const translated = await withTimeout(engine(text, target), remaining);
      if (translated) return translated;
    } catch {
      // The next keyless endpoint gets the same string.
    }
  }
  return '';
}

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([
    work,
    new Promise<null>((resolve) => setTimeout(() => resolve(null), ms)),
  ]);
}

async function translateChunk(
  texts: string[],
  target: string,
  deadline: number,
): Promise<string[]> {
  // One request per chunk: newline-separated lines survive the Google endpoint;
  // a line count that does not match falls back to one string at a time,
  // never past the total budget so the page never waits on the network.
  const joined = texts.join('\n');
  if (joined.length <= 3500 && Date.now() < deadline - 600) {
    try {
      const batch = await withTimeout(googleTranslate(joined, target), Math.min(2500, deadline - Date.now()));
      if (batch) {
        const lines = batch.split('\n').map((line) => line.trim());
        if (lines.length === texts.length && lines.every((line) => line.length > 0)) {
          return lines;
        }
      }
    } catch {
      // fall through to per-string translation
    }
  }
  const out: string[] = [];
  for (const text of texts) {
    if (Date.now() >= deadline) {
      out.push('');
      continue;
    }
    out.push(await translateOne(text, target, deadline));
  }
  return out;
}

/**
 * Translate English strings into the target language, keeping placeholders
 * untouched. Returns one string per input, in the same order.
 */
export async function translateTexts(
  texts: string[],
  targetLanguage: string,
): Promise<string[]> {
  const target = langKey(targetLanguage);
  if (!texts.length) return [];
  if (target === 'en' || target === SOURCE) return [...texts];

  const stored = readStored(target);
  const cache = new Map<string, string>(Object.entries(stored));
  for (const [key, value] of memory.entries()) {
    if (key.startsWith(`${target}|`)) cache.set(key.slice(target.length + 1), value);
  }

  const missing: string[] = [];
  const seen = new Set<string>();
  for (const text of texts) {
    const clean = String(text ?? '');
    if (!clean.trim()) continue;
    if (cache.has(clean) || seen.has(clean)) continue;
    seen.add(clean);
    missing.push(clean);
  }

  if (missing.length) {
    const translated = new Map<string, string>();
    const deadline = Date.now() + TOTAL_BUDGET_MS;
    for (let index = 0; index < missing.length; index += CHUNK_SIZE) {
      if (Date.now() >= deadline) break;
      const chunk = missing.slice(index, index + CHUNK_SIZE);
      const result = await translateChunk(chunk, target, deadline);
      chunk.forEach((source, position) => {
        const value = result[position];
        if (value) translated.set(source, value);
      });
    }
    for (const [source, value] of translated.entries()) {
      cache.set(source, value);
      memory.set(`${target}|${source}`, value);
    }
    const nextStored: Record<string, string> = { ...stored };
    for (const [source, value] of translated.entries()) nextStored[source] = value;
    writeStored(target, nextStored);
  }

  return texts.map((text) => {
    const clean = String(text ?? '');
    return cache.get(clean) ?? clean;
  });
}
