/**
 * Turns the locked request into the coach's generated academy page.
 *
 * The heavy lifting is the vendored Petros UIX engine (Aipetros-ui-generetor):
 * it reads the request for the game, the style and the goal, composes the
 * genre's layout template and builds the educational sections. Around it this
 * module adds the full training program the visitor needs (every module in
 * the visitor's language), the input layout of the style, live search links
 * for videos and visual guides, and — when the coach's own server and
 * library answer — the AI answer and the library lessons. Nothing is
 * fabricated: a provider that does not answer is simply left out.
 */

import { UIXEngine } from './generator/engine/UIXEngine.js';
import { LayoutComposer } from './generator/engine/LayoutComposer.js';
import {
  fetchCoachTopic,
  fetchGameDetail,
  fetchGamesCatalog,
  resolveApiUrl,
} from '../../services/aigameriaApi';
import {
  resolveLocalizedText,
  type Language,
} from '../../types/api';
import { controlsFor, refineIntent, templateKeyFor, type TemplateKey } from './genre';
import type { Translator } from './strings';
import { translateTexts } from './translate';
import { isRtlLanguage, normalizeLanguage } from './language';

export type StageId = 'understanding' | 'discovery' | 'visual' | 'coach' | 'ready';
export type StageStatus = 'pending' | 'running' | 'done';

export interface AcademyStep {
  title: string;
  detail: string;
  titleKey?: string;
  detailKey?: string;
}

export interface AcademyModule {
  id: string;
  title: string;
  summary: string;
  titleKey?: string;
  summaryKey?: string;
  steps: AcademyStep[];
}

export interface AcademyLink {
  title: string;
  url: string;
  provider: string;
}

export interface AcademyControl {
  action: string;
  actionKey?: string;
  keyboard: string;
  gamepad: string;
  touch: string;
}

export interface AcademyLayoutSection {
  id: string;
  type: string;
  height: string;
}

export interface AcademyPlan {
  language: string;
  dir: 'rtl' | 'ltr';
  request: string;
  gameName: string;
  hasGame: boolean;
  goal: string;
  templateKey: TemplateKey;
  templateName: string;
  accent: string;
  accentSoft: string;
  primary: string;
  background: string;
  typography: { heading: string; body: string };
  layoutSections: AcademyLayoutSection[];
  categoryKeys: string[];
  providerGenres: string[];
  intentType: string;
  heroImage: string | null;
  modules: AcademyModule[];
  controls: AcademyControl[];
  videos: AcademyLink[];
  images: AcademyLink[];
  sources: Array<{ label: string; url: string }>;
  coachAnswer: string;
  library: AcademyModule[];
}

/** The categories each genre template's training belongs to (dictionary keys). */
const TEMPLATE_CATEGORY_KEYS: Record<TemplateKey, string[]> = {
  'fps-shooter': ['cat.shooter', 'cat.action', 'cat.aim'],
  'sports-broadcast': ['cat.sports', 'cat.football', 'cat.tactics'],
  'tactical-strategy': ['cat.strategy', 'cat.tactics', 'cat.moba'],
  'racing-telemetry': ['cat.racing', 'cat.driving'],
  'cinematic-story': ['cat.story', 'cat.adventure', 'cat.puzzle'],
  'rpg-codex': ['cat.rpg', 'cat.build', 'cat.skills'],
  'survival-manual': ['cat.survival', 'cat.crafting', 'cat.resources'],
  'simulation-dashboard': ['cat.simulation', 'cat.management'],
};

interface EngineState {
  gameName?: string | null;
  genre?: string | null;
  gameMetadata?: Record<string, unknown> | null;
  intent?: { type?: string; topic?: string; objective?: string } | null;
  discoveredResources?: { videos?: unknown[]; maps?: unknown[]; sources?: unknown[] } | null;
  layout?: { name?: string } | null;
  errors?: string[];
}

const INTENT_TYPES = new Set([
  'boss-guide',
  'mission',
  'control-training',
  'strategy',
  'build',
  'resource',
  'competitive',
  'tutorial',
]);

function makeSteps(t: Translator, prefix: string, count: number): AcademyStep[] {
  const steps: AcademyStep[] = [];
  for (let index = 1; index <= count; index += 1) {
    const titleKey = `${prefix}.s${index}.t`;
    const detailKey = `${prefix}.s${index}.d`;
    const title = t(titleKey);
    if (!title || title === titleKey) continue;
    const detail = t(detailKey);
    steps.push({
      title,
      detail: detail === detailKey ? '' : detail,
      titleKey,
      detailKey,
    });
  }
  return steps;
}

function moduleOf(
  t: Translator,
  id: string,
  titleKey: string,
  summaryKey: string,
  steps: AcademyStep[],
): AcademyModule {
  return {
    id,
    title: t(titleKey),
    summary: t(summaryKey),
    titleKey,
    summaryKey,
    steps,
  };
}

function buildModules(t: Translator, intentType: string): AcademyModule[] {
  return [
    moduleOf(t, 'fundamentals', 'mod.fund.title', 'mod.fund.summary', makeSteps(t, 'mod.fund', 4)),
    moduleOf(t, 'controls', 'mod.ctrl.title', 'mod.ctrl.summary', makeSteps(t, 'mod.ctrl', 3)),
    moduleOf(
      t,
      `focus-${intentType}`,
      `intent.${intentType}.title`,
      `intent.${intentType}.summary`,
      makeSteps(t, `intent.${intentType}`, 4),
    ),
    moduleOf(t, 'practice', 'mod.practice.title', 'mod.practice.summary', makeSteps(t, 'mod.practice', 4)),
    moduleOf(t, 'mistakes', 'mod.mistakes.title', 'mod.mistakes.summary', makeSteps(t, 'mod.mistakes', 4)),
  ];
}

function collectSources(state: EngineState | null): Array<{ label: string; url: string }> {
  const raw = Array.isArray(state?.discoveredResources?.sources)
    ? (state?.discoveredResources?.sources as unknown[])
    : [];
  const meta = state?.gameMetadata as Record<string, unknown> | null | undefined;
  const metaSources = meta && Array.isArray(meta.sources) ? (meta.sources as unknown[]) : [];
  const seen = new Set<string>();
  const out: Array<{ label: string; url: string }> = [];
  for (const entry of [...raw, ...metaSources]) {
    if (!entry || typeof entry !== 'object') continue;
    const rec = entry as Record<string, unknown>;
    const url = typeof rec.url === 'string' ? rec.url.trim() : '';
    const label =
      (typeof rec.label === 'string' && rec.label.trim()) ||
      (typeof rec.providerId === 'string' && rec.providerId.trim()) ||
      '';
    if (!/^https?:\/\//i.test(url) || seen.has(url)) continue;
    seen.add(url);
    out.push({ label: label || url, url });
  }
  return out.slice(0, 8);
}

function heroImageOf(state: EngineState | null): string | null {
  const meta = state?.gameMetadata as Record<string, unknown> | null | undefined;
  const image = typeof meta?.headerImage === 'string' ? meta.headerImage.trim() : '';
  return /^https:\/\//i.test(image) ? image : null;
}

async function fetchCoachAnswer(
  request: string,
  gameName: string,
  language: string,
): Promise<string> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    const response = await fetch(resolveApiUrl('/api/coach'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        prompt: request,
        gameId: '',
        gameName,
        skillTitle: '',
        language,
      }),
      signal: controller.signal,
    }).finally(() => clearTimeout(timer));
    if (!response.ok) return '';
    const type = response.headers.get('content-type') || '';
    if (!type.includes('application/json')) return '';
    const data = (await response.json()) as Record<string, unknown>;
    return typeof data?.reply === 'string' ? data.reply.trim() : '';
  } catch {
    return '';
  }
}

async function fetchLibraryLessons(
  request: string,
  language: string,
): Promise<AcademyModule[]> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 3500);
  const signal = controller.signal;
  try {
    const catalog = await fetchGamesCatalog(language as Language, undefined, signal);
    if (!catalog || catalog.games.length === 0) return [];
    const lower = request.toLowerCase();
    const matched =
      catalog.games.find((game) => {
        const name = resolveLocalizedText(game.name, language as Language).toLowerCase();
        return name.length > 1 && lower.includes(name);
      }) ||
      catalog.games.find((game) => {
        const category = String(game.category || '').toLowerCase();
        return category.length > 1 && lower.includes(category);
      }) ||
      null;
    if (!matched) return [];

    const detail = await fetchGameDetail(
      matched.id,
      language as Language,
      undefined,
      signal,
      matched,
    );
    const skills = detail?.skills ?? [];
    const skill =
      skills.find((entry) => {
        const title = resolveLocalizedText(entry.title, language as Language).toLowerCase();
        return title.length > 3 && lower.includes(title);
      }) || skills[0];
    if (!skill) return [];

    const topic = await fetchCoachTopic(matched.id, skill.id, language as Language, undefined, signal);
    const steps: AcademyStep[] = (topic?.coachingSteps ?? [])
      .map((step) => ({
        title: resolveLocalizedText(step.title, language as Language),
        detail: resolveLocalizedText(step.detail, language as Language),
      }))
      .filter((step) => step.title || step.detail);
    if (steps.length === 0) return [];

    return [
      {
        id: `library-${skill.id}`,
        title:
          resolveLocalizedText(skill.title, language as Language) ||
          resolveLocalizedText(matched.name, language as Language),
        summary: resolveLocalizedText(skill.summary, language as Language),
        steps,
      },
    ];
  } catch {
    return [];
  } finally {
    window.clearTimeout(timer);
  }
}

export interface GenerateOptions {
  request: string;
  language: string;
  t: Translator;
  onStage?: (id: StageId, status: StageStatus, detail?: string) => void;
  /** The game matched from the screenshot or the catalogue, when known. */
  gameName?: string;
  /** A live answer already fetched by the coach workspace. */
  coachAnswer?: string;
  /** Additional real sources already fetched by the coach workspace. */
  sources?: Array<{ label: string; url: string }>;
  /** Real YouTube guides already discovered by the coach workspace. */
  videoGuides?: Array<{ title: string; url: string; provider?: string }>;
  /** Skip the legacy `/api/coach` and catalogue fetches. */
  skipNetwork?: boolean;
}

export async function generateAcademyPlan({
  request,
  language,
  t,
  onStage,
  gameName,
  coachAnswer: providedCoachAnswer,
  sources: providedSources,
  videoGuides: providedVideos,
  skipNetwork,
}: GenerateOptions): Promise<AcademyPlan> {
  const lang = normalizeLanguage(language);
  const cleanRequest = request.trim();

  const engine = new UIXEngine();

  engine.on('generation:start', () => {
    onStage?.('understanding', 'running');
  });
  engine.on('understanding:game-detected', (payload: { gameName?: string; genre?: string }) => {
    const bits: string[] = [];
    if (payload?.gameName) bits.push(`${t('stage.game')}: ${payload.gameName}`);
    if (payload?.genre) bits.push(`${t('stage.genre')}: ${payload.genre}`);
    if (bits.length) onStage?.('understanding', 'running', bits.join(' · '));
  });
  engine.on('stage:understanding:complete', (state: EngineState) => {
    const bits: string[] = [];
    if (state?.gameName) bits.push(`${t('stage.game')}: ${state.gameName}`);
    if (state?.genre) bits.push(`${t('stage.genre')}: ${state.genre}`);
    onStage?.('understanding', 'done', bits.join(' · '));
    onStage?.('discovery', 'running');
  });
  engine.on('stage:discovery:complete', (state: EngineState) => {
    const count = Array.isArray(state?.discoveredResources?.sources)
      ? (state?.discoveredResources?.sources as unknown[]).length
      : 0;
    onStage?.('discovery', 'done', count > 0 ? `${count}` : undefined);
    onStage?.('visual', 'running');
  });
  engine.on('visual:template-selected', (payload: { template?: string; sections?: number }) => {
    if (payload?.template) onStage?.('visual', 'running', String(payload.template));
  });
  engine.on('stage:visual:complete', (state: EngineState) => {
    onStage?.('visual', 'done', state?.layout?.name ? String(state.layout.name) : undefined);
    onStage?.('coach', 'running');
  });
  engine.on('stage:coach:complete', (state: EngineState) => {
    const sections = Array.isArray((state as { educationalContent?: { sections?: unknown[] } })?.educationalContent?.sections)
      ? ((state as { educationalContent?: { sections?: unknown[] } }).educationalContent?.sections as unknown[]).length
      : 0;
    onStage?.('coach', 'done', sections > 0 ? `${sections}` : undefined);
    onStage?.('ready', 'running');
  });
  engine.on('generation:complete', () => {
    onStage?.('ready', 'done');
  });

  let state: EngineState | null = null;
  if (skipNetwork) {
    // The workspace already identified the game and screenshot; the training
    // plan is composed from that context without asking the external stores
    // again (which a browser page cannot read cross-origin in anyway).
    const localIntent = refineIntent('tutorial', cleanRequest);
    const localTemplate = templateKeyFor('', cleanRequest, localIntent);
    state = {
      gameName: String(gameName || '').trim() || null,
      genre: localTemplate,
      gameMetadata: {
        providerId: String(gameName || '').trim() ? 'catalogue' : 'request',
        genres: [],
      },
      intent: { type: localIntent, topic: '', objective: cleanRequest },
      discoveredResources: { videos: [], maps: [], sources: [] },
      layout: { name: localTemplate },
      errors: [],
    };
  } else {
    try {
      state = (await engine.generate(cleanRequest)) as unknown as EngineState;
    } catch {
      state = null;
    }
  }

  const meta = (state?.gameMetadata ?? null) as Record<string, unknown> | null;
  const providerId = meta && typeof meta.providerId === 'string' ? meta.providerId : '';
  const stateGame =
    state?.gameName && providerId !== 'request' ? String(state.gameName).trim() : '';
  const foundGame = String(gameName || '').trim() || stateGame;

  let intentType = refineIntent(state?.intent?.type || 'tutorial', cleanRequest);
  if (!INTENT_TYPES.has(intentType)) intentType = 'tutorial';

  const templateKey = templateKeyFor(String(state?.genre || ''), cleanRequest, intentType);
  const composer = new LayoutComposer();
  const layout = composer.compose(templateKey, { type: intentType }, {}) as {
    name: string;
    colors: { accent: string; primary: string; background: string };
    typography: { heading: string; body: string };
    sections: Array<{ id: string; type: string; height: string }>;
  };

  const accent = /^#[0-9a-f]{3,8}$/i.test(String(layout?.colors?.accent || ''))
    ? String(layout.colors.accent)
    : '#38bdf8';
  const primary = /^#[0-9a-f]{3,8}$/i.test(String(layout?.colors?.primary || ''))
    ? String(layout.colors.primary)
    : '#0d1117';
  const background = /^#[0-9a-f]{3,8}$/i.test(String(layout?.colors?.background || ''))
    ? String(layout.colors.background)
    : '#010409';
  const typography = {
    heading:
      typeof layout?.typography?.heading === 'string' && layout.typography.heading
        ? layout.typography.heading
        : 'sans-serif',
    body:
      typeof layout?.typography?.body === 'string' && layout.typography.body
        ? layout.typography.body
        : 'sans-serif',
  };
  const layoutSections: AcademyLayoutSection[] = Array.isArray(layout?.sections)
    ? layout.sections
        .map((section) => ({
          id: String(section?.id ?? ''),
          type: String(section?.type ?? ''),
          height: String(section?.height ?? 'medium'),
        }))
        .filter((section) => section.id && section.type)
    : [];

  // The categories this training belongs to: the template's own categories
  // plus the genres the provider returned for the game (raw provider data).
  const categoryKeys = TEMPLATE_CATEGORY_KEYS[templateKey] ?? [];
  const providerGenres = Array.isArray(meta?.genres)
    ? Array.from(
        new Set(
          (meta.genres as unknown[])
            .map((genre) => (typeof genre === 'string' ? genre.trim() : ''))
            .filter((genre) => genre.length > 0),
        ),
      ).slice(0, 4)
    : [];

  const query = [cleanRequest, foundGame].filter(Boolean).join(' ').trim();
  const videos: AcademyLink[] = providedVideos?.length
    ? providedVideos.map((video) => ({
        title: video.title,
        url: video.url,
        provider: video.provider || 'YouTube',
      }))
    : [
        {
          title: t('section.resources.videos'),
          url: `https://www.youtube.com/results?search_query=${encodeURIComponent(`${query} tutorial`)}`,
          provider: 'YouTube',
        },
      ];
  const images: AcademyLink[] = [
    {
      title: t('section.resources.images'),
      url: `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(`${query} guide map`)}`,
      provider: 'Google',
    },
  ];

  const [coachFetched, library] = await Promise.all([
    skipNetwork || providedCoachAnswer !== undefined
      ? Promise.resolve(providedCoachAnswer ?? '')
      : fetchCoachAnswer(cleanRequest, foundGame, lang),
    skipNetwork ? Promise.resolve([] as AcademyModule[]) : fetchLibraryLessons(cleanRequest, lang),
  ]);
  let coachAnswer = coachFetched;
  if (coachAnswer && lang !== 'en' && lang !== 'fa') {
    try {
      const [translated] = await translateTexts([coachAnswer], lang);
      if (translated) coachAnswer = translated;
    } catch {
      // Keep the answer as the server wrote it.
    }
  }
  const controls: AcademyControl[] = controlsFor(templateKey).map((row) => ({
    action: t(row.actionKey),
    actionKey: row.actionKey,
    keyboard: row.keyboard,
    gamepad: row.gamepad,
    touch: row.touch,
  }));

  const modules = buildModules(t, intentType);
  const baseSources = collectSources(state);
  const mergedSources = [...(providedSources || []), ...baseSources];
  const seenSources = new Set<string>();
  const sources = mergedSources.filter((source) => {
    if (!source.url || seenSources.has(source.url)) return false;
    seenSources.add(source.url);
    return true;
  });

  return {
    language: lang,
    dir: isRtlLanguage(lang) ? 'rtl' : 'ltr',
    request: cleanRequest,
    gameName: foundGame,
    hasGame: Boolean(foundGame),
    goal: cleanRequest,
    templateKey,
    templateName: t(`genre.${templateKey}`),
    accent,
    accentSoft: `${accent}33`,
    primary,
    background,
    typography,
    layoutSections,
    categoryKeys,
    providerGenres,
    intentType,
    heroImage: heroImageOf(state),
    modules,
    controls,
    videos,
    images,
    sources,
    coachAnswer,
    library,
  };
}
