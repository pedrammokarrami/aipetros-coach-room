import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import {
  normalizeRuntimeConfig,
  type HologramRuntimeConfig,
} from './src/modules/hologram/utils/hologramConfig';
import { registerV1RoutesWithFallback } from './server/v1Fallback';
import { registerMediaCacheRoutes } from './server/mediaCache';
import { registerDomainRouters } from './server/domainRouter';
import { registerGameriaRoutes } from './serverGameriaRoutes';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const VIDEO_CACHE_TTL_SECONDS = 3600; // 1 hour: a cached video record is dropped an hour after it was cached
const ALLOWED_GEMINI_VOICES = new Set(['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr']);

interface CachedMediaRecord {
  gameId: string;
  skillId: string;
  title: string;
  url: string;
  kind: string;
  cachedAt: number;
  expiresAt: number;
}

interface ChatHistoryItem {
  role: 'user' | 'model';
  text: string;
}

const serverVideoCache = new Map<string, CachedMediaRecord>();

// Expired video records are dropped on their own, so nothing lingers after its hour.
const videoCacheSweep = setInterval(() => {
  const now = Date.now();
  for (const [key, record] of serverVideoCache) {
    if (now >= record.expiresAt) serverVideoCache.delete(key);
  }
}, 60 * 1000);
if (typeof videoCacheSweep.unref === 'function') videoCacheSweep.unref();

function createGeminiClient(apiVersion?: string): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    ...(apiVersion ? { apiVersion } : {}),
    httpOptions: {
      ...(apiVersion ? { apiVersion } : {}),
      headers: { 'User-Agent': 'aistudio-build' },
    },
  });
}

// Petros Token Pools: the Aigameria AI pool (OpenAI-compatible). When
// PETROS_BASE_URL + PETROS_API_KEY are set it answers first, with Gemini as
// the fallback. Existing sites keep working unchanged without these values.
const PETROS_BASE = String(process.env.PETROS_BASE_URL || '').trim().replace(/\/+$/, '');
const PETROS_KEY = String(process.env.PETROS_API_KEY || '').trim();
const PETROS_MODEL = String(process.env.PETROS_MODEL || 'petros-auto').trim() || 'petros-auto';

function petrosEnabled(): boolean {
  return Boolean(PETROS_BASE && PETROS_KEY);
}

function petrosEndpoint(): string {
  if (/\/chat\/completions$/i.test(PETROS_BASE)) return PETROS_BASE;
  if (/\/v1$/i.test(PETROS_BASE)) return `${PETROS_BASE}/chat/completions`;
  return `${PETROS_BASE}/v1/chat/completions`;
}

async function petrosChat(options: {
  system: string;
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  maxTokens?: number;
  temperature?: number;
}): Promise<string> {
  const response = await fetch(petrosEndpoint(), {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${PETROS_KEY}`,
    },
    body: JSON.stringify({
      model: PETROS_MODEL,
      messages: [{ role: 'system', content: options.system }, ...options.messages],
      temperature: options.temperature ?? 0.4,
      max_tokens: options.maxTokens ?? 512,
    }),
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`Petros Token Pools answered ${response.status}: ${text.slice(0, 200)}`);
  }
  let payload: { choices?: Array<{ message?: { content?: unknown } }> };
  try {
    payload = JSON.parse(text);
  } catch {
    throw new Error('Petros Token Pools answered without JSON.');
  }
  const content = payload?.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim()) {
    throw new Error('Petros Token Pools answered without text.');
  }
  return content.trim();
}

function isRtlScript(text: string): 'fa' | 'ar' | null {
  const arabicScript = text.match(/[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/g);
  if (!arabicScript || arabicScript.length === 0) return null;
  const persianSpecific = text.match(/[پچژگکی]/g);
  if (persianSpecific && persianSpecific.length > 0) return 'fa';
  if (/(مرحبا|أهلا|كيف|شكرا|العربية)/u.test(text)) return 'ar';
  return 'fa';
}

function buildInitialHologramConfig(): HologramRuntimeConfig {
  return normalizeRuntimeConfig({
    glbUrl: process.env.HOLOGRAM_GLB_URL || '/models/avatar.glb',
    backgroundUrl: process.env.HOLOGRAM_BG_URL || null,
    voice: {
      language: process.env.VOICE_LANGUAGE || 'auto',
      persianRegister: process.env.VOICE_PERSIAN_REGISTER || 'natural_spoken',
      gender: process.env.VOICE_GENDER || 'male',
      age: process.env.VOICE_AGE || 'middle_aged',
      tone: process.env.VOICE_TONE || 'tactical_serious',
      presetId: process.env.VOICE_PRESET || 'vanguard-ops',
      voiceName: process.env.VOICE_GEMINI_NAME || 'Fenrir',
      pitch: process.env.VOICE_PITCH ? Number(process.env.VOICE_PITCH) : 0.96,
      speed: process.env.VOICE_SPEED ? Number(process.env.VOICE_SPEED) : 1.0,
      expressiveness: process.env.VOICE_EXPRESSIVENESS ? Number(process.env.VOICE_EXPRESSIVENESS) : 0.62,
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  let hologramConfig: HologramRuntimeConfig = buildInitialHologramConfig();

  registerDomainRouters(app);
  registerGameriaRoutes(app);

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, app: 'AIGAMERIA', videoCacheTtlSeconds: VIDEO_CACHE_TTL_SECONDS });
  });

  // Safe header check for external explorer URLs (prevents blank white CSP-blocked iframes)
  app.get('/api/check-embed', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return res.status(400).json({ embeddable: false, reason: 'invalid-url' });
    }
    if (parsed.protocol !== 'https:') {
      return res.status(400).json({ embeddable: false, reason: 'https-only' });
    }
    const host = parsed.hostname.toLowerCase();
    // Block localhost, IP literals, and internal hostnames (SSRF defense)
    if (
      host === 'localhost' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^\d+\.\d+\.\d+\.\d+$/.test(host) ||
      host.includes(':')
    ) {
      return res.status(400).json({ embeddable: false, reason: 'disallowed-host' });
    }
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3500);
      const upstream = await fetch(parsed.toString(), {
        method: 'HEAD',
        redirect: 'follow',
        signal: controller.signal,
      });
      clearTimeout(timeout);

      const xfo = (upstream.headers.get('x-frame-options') || '').toLowerCase();
      const csp = (upstream.headers.get('content-security-policy') || '').toLowerCase();
      const frameAncestorsMatch = csp.match(/frame-ancestors\s+([^;]+)/i);
      const frameAncestors = frameAncestorsMatch ? frameAncestorsMatch[1].trim() : '';

      if (xfo.includes('deny') || xfo.includes('sameorigin')) {
        return res.json({ embeddable: false, reason: `X-Frame-Options: ${xfo}` });
      }
      if (
        frameAncestors &&
        (frameAncestors.includes("'none'") ||
          frameAncestors.includes("'self'") ||
          !frameAncestors.includes('*'))
      ) {
        return res.json({ embeddable: false, reason: `CSP frame-ancestors: ${frameAncestors}` });
      }
      return res.json({ embeddable: true });
    } catch {
      return res.json({ embeddable: false, reason: 'probe-unreachable' });
    }
  });

  const v1Upstream =
    process.env.AIGAMERIA_API_UPSTREAM ||
    process.env.UPSTREAM_API_BASE_URL ||
    'http://127.0.0.1:8090';
  registerV1RoutesWithFallback(app, v1Upstream);
  registerMediaCacheRoutes(app);
  registerDomainRouters(app);

  app.get('/api/video-cache/:gameId/:skillId', (req, res) => {
    const key = `${String(req.params.gameId).toLowerCase()}::${String(req.params.skillId).toLowerCase()}`;
    const record = serverVideoCache.get(key);
    const now = Date.now();
    if (!record || now >= record.expiresAt) {
      if (record) serverVideoCache.delete(key);
      return res.status(404).json({ ok: false, error: 'Cache miss or expired' });
    }
    const remainingSec = Math.max(0, Math.floor((record.expiresAt - now) / 1000));
    res.setHeader('Cache-Control', `public, max-age=${remainingSec}`);
    return res.json({ ok: true, ttlSeconds: VIDEO_CACHE_TTL_SECONDS, remainingSeconds: remainingSec, record });
  });

  app.post('/api/video-cache', (req, res) => {
    const { gameId, skillId, title, url, kind } = req.body ?? {};
    if (typeof gameId !== 'string' || typeof skillId !== 'string' || typeof title !== 'string' || typeof url !== 'string') {
      return res.status(400).json({ ok: false, error: 'Invalid video cache payload.' });
    }
    const now = Date.now();
    const record: CachedMediaRecord = {
      gameId: gameId.trim().toLowerCase(),
      skillId: skillId.trim().toLowerCase(),
      title: title.trim().slice(0, 160),
      url: url.trim().slice(0, 2000),
      kind: typeof kind === 'string' ? kind : 'native',
      cachedAt: now,
      expiresAt: now + VIDEO_CACHE_TTL_SECONDS * 1000,
    };
    serverVideoCache.set(`${record.gameId}::${record.skillId}`, record);
    res.setHeader('Cache-Control', `public, max-age=${VIDEO_CACHE_TTL_SECONDS}`);
    return res.json({ ok: true, ttlSeconds: VIDEO_CACHE_TTL_SECONDS, record });
  });

  app.get('/api/config', (_req, res) => {
    const clientGlbUrl =
      hologramConfig.glbUrl && /^https?:\/\//i.test(hologramConfig.glbUrl)
        ? '/api/glb'
        : hologramConfig.glbUrl;
    res.json({ ...hologramConfig, glbUrl: clientGlbUrl });
  });

  app.post('/api/config', (req, res) => {
    const incoming = req.body && typeof req.body === 'object' ? req.body : {};
    hologramConfig = normalizeRuntimeConfig({
      glbUrl: 'glbUrl' in incoming ? incoming.glbUrl : hologramConfig.glbUrl,
      backgroundUrl: 'backgroundUrl' in incoming ? incoming.backgroundUrl : hologramConfig.backgroundUrl,
      voice: {
        ...hologramConfig.voice,
        ...(incoming.voice && typeof incoming.voice === 'object' ? incoming.voice : {}),
      },
    });
    res.json({ ok: true, config: hologramConfig });
  });

  app.get('/api/glb', async (_req, res) => {
    if (!hologramConfig.glbUrl || !/^https?:\/\//i.test(hologramConfig.glbUrl)) {
      return res.status(404).json({ error: 'No remote GLB model URL is configured.' });
    }
    try {
      const upstream = await fetch(hologramConfig.glbUrl);
      if (!upstream.ok) return res.status(502).json({ error: `Upstream GLB fetch failed (${upstream.status}).` });
      const arrayBuf = await upstream.arrayBuffer();
      res.setHeader('Content-Type', upstream.headers.get('content-type') || 'model/gltf-binary');
      res.setHeader('Cache-Control', 'public, max-age=300');
      return res.send(Buffer.from(arrayBuf));
    } catch (err) {
      return res.status(502).json({ error: err instanceof Error ? err.message : 'Failed to fetch GLB model.' });
    }
  });

  app.post('/api/chat', async (req, res) => {
    try {
      const rawMessage = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
      if (!rawMessage) return res.status(400).json({ error: 'Message cannot be empty.' });
      const detectedRtl = isRtlScript(rawMessage);
      const requestedLang = typeof req.body?.targetLang === 'string' ? req.body.targetLang : 'en';
      const preferredLang = detectedRtl || (requestedLang !== 'en' ? requestedLang : 'en');
      const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];
      const history: ChatHistoryItem[] = rawHistory
        .slice(-10)
        .filter(
          (item: unknown): item is ChatHistoryItem =>
            typeof item === 'object' &&
            item !== null &&
            ((item as ChatHistoryItem).role === 'user' || (item as ChatHistoryItem).role === 'model') &&
            typeof (item as ChatHistoryItem).text === 'string' &&
            (item as ChatHistoryItem).text.trim().length > 0,
        );
      const systemInstruction =
        (typeof req.body?.systemPrompt === 'string' && req.body.systemPrompt.trim().length > 20
          ? req.body.systemPrompt.trim().slice(0, 2200)
          : null) ??
        [
          'You are AVA, the tactical 3D holographic gaming coach inside AIGAMERIA.',
          'Keep every reply concise (1 to 3 short sentences, under 55 words), plain prose.',
          preferredLang === 'fa'
            ? 'Respond naturally in fluent modern Persian (RTL).'
            : 'Respond naturally in crisp English.',
        ].join(' ');
      let responseText = '';
      let provider = 'fallback';
      if (petrosEnabled()) {
        try {
          responseText = await petrosChat({
            system: systemInstruction,
            messages: [
              ...history.map((t) => ({
                role: (t.role === 'model' ? 'assistant' : 'user') as 'user' | 'assistant',
                content: t.text,
              })),
              { role: 'user' as const, content: rawMessage },
            ],
            maxTokens: 320,
            temperature: 0.5,
          });
          provider = 'petros';
        } catch (petrosError) {
          if (!createGeminiClient()) throw petrosError;
        }
      }
      if (!responseText) {
        const ai = createGeminiClient();
        if (!ai) {
          const reply =
            preferredLang === 'fa'
              ? `متوجه شدم: «${rawMessage.slice(0, 60)}». برای اجرای دقیق‌تر، قدم بعدی را با تمرکز بر زمان‌بندی و زاویه حرکت شروع می‌کنیم.`
              : `Got it — for "${rawMessage.slice(0, 60)}", lock your primary angle first, keep your timing steady, and execute on the opening window.`;
          return res.json({ reply, lang: preferredLang, dir: preferredLang === 'fa' || preferredLang === 'ar' ? 'rtl' : 'ltr', provider });
        }
        const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: [
            ...history.map((t) => ({ role: t.role, parts: [{ text: t.text }] })),
            { role: 'user' as const, parts: [{ text: rawMessage }] },
          ],
          config: { systemInstruction, thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } },
        });
        responseText = response.text ?? '';
        provider = 'gemini';
      }
      responseText = responseText.replace(/[*_`#]/g, '').trim();
      const replyLang = isRtlScript(responseText) ?? preferredLang;
      return res.json({ reply: responseText, lang: replyLang, dir: replyLang === 'fa' || replyLang === 'ar' ? 'rtl' : 'ltr', provider });
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to generate reply.' });
    }
  });

  app.post('/api/tts', async (req, res) => {
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    const lang = req.body?.lang === 'fa' ? 'fa' : 'en';
    const rawVoice = typeof req.body?.voiceName === 'string' ? req.body.voiceName : 'Kore';
    const voiceName = ALLOWED_GEMINI_VOICES.has(rawVoice) ? rawVoice : 'Kore';
    if (!text) return res.status(400).json({ error: 'Text is required.' });

    // 1. Prefer free open-source Piper TTS HTTP service if configured (e.g. http://127.0.0.1:5000)
    const piperUrl = process.env.PIPER_TTS_URL?.trim();
    if (piperUrl) {
      try {
        const piperRes = await fetch(piperUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, lang }),
        });
        if (piperRes.ok) {
          const wavBuf = Buffer.from(await piperRes.arrayBuffer());
          if (wavBuf.length > 44) {
            return res.json({
              audioBase64: wavBuf.toString('base64'),
              mimeType: 'audio/wav',
              mode: 'audio',
              engine: 'piper',
            });
          }
        }
      } catch {
        // Fall through to Gemini TTS or honest speechSynthesis fallback
      }
    }

    // 2. Optional Gemini TTS if GEMINI_API_KEY is present
    try {
      const ai = createGeminiClient('v1beta');
      if (ai) {
        const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash-preview-tts',
          contents: [{ role: 'user', parts: [{ text }] }],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } },
          },
        });
        const inlineData = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
        if (inlineData?.data) {
          return res.json({
            audioBase64: inlineData.data,
            mimeType: inlineData.mimeType || 'audio/wav',
            mode: 'audio',
            engine: 'gemini-tts',
          });
        }
      }
    } catch {
      // Fall through to browser SpeechSynthesis
    }
    return res.json({
      audioBase64: null,
      mode: 'speechSynthesis',
      reason: 'Server Piper TTS is not configured on this host; using browser SpeechSynthesis.',
    });
  });

  app.post('/api/coach', async (req, res) => {
    const { prompt, gameId, gameName, skillTitle, language } = req.body ?? {};
    if (typeof prompt !== 'string' || !prompt.trim()) {
      return res.status(400).json({ ok: false, error: 'A tactical prompt is required.' });
    }
    const lang = language === 'fa' ? 'fa' : 'en';
    const systemInstruction = `You are AVA, tactical coach for ${String(gameName ?? gameId ?? 'Game')} (${String(skillTitle ?? '')}). ${lang === 'fa' ? 'Respond in Persian.' : 'Respond in English.'} Keep it under 75 words.`;
    try {
      let reply = '';
      let provider = 'fallback';
      if (petrosEnabled()) {
        try {
          reply = await petrosChat({
            system: systemInstruction,
            messages: [{ role: 'user', content: prompt.trim() }],
            maxTokens: 220,
            temperature: 0.3,
          });
          provider = 'petros';
        } catch (petrosError) {
          if (!createGeminiClient()) throw petrosError;
        }
      }
      if (!reply) {
        const ai = createGeminiClient();
        if (!ai) {
          reply =
            lang === 'fa'
              ? `برای ${String(skillTitle ?? 'مهارت فعال')}: ابتدا زاویه امن را تثبیت کنید و سپس با هماهنگی تیم حرکت بعدی را اجرا کنید.`
              : `For ${String(skillTitle ?? 'this skill')}: stabilize your primary angle first, sync utility timing, and trade immediately with your teammate.`;
          return res.json({ ok: true, reply, gameId, language: lang, provider });
        }
        const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: prompt.trim(),
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        });
        reply = response.text?.trim() || '';
        provider = 'gemini';
      }
      return res.json({ ok: true, reply, gameId, language: lang, provider });
    } catch (error) {
      return res.status(502).json({ ok: false, error: error instanceof Error ? error.message : 'Coach unavailable.' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({ server: { middlewareMode: true }, appType: 'spa' });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) res.sendFile(indexFile);
      else res.status(404).send('Build output not found.');
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AIGAMERIA server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start AIGAMERIA server:', err);
  process.exit(1);
});
