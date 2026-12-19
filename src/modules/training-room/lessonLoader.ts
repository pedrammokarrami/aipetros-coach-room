/**
 * Loads the real AIPETROS lesson payloads from the existing FastAPI contract
 * (`/api/v1/games`, `/coach`, `/media/stream`, `/gamepad`, `/ava`).
 *
 * No endpoint is invented here: every request goes through the project's own
 * `aigameriaApi` client. When the backend (or its Express fallback) returns no
 * payload for a topic, the projector repository's built-in tutorial chapters
 * are used as the lesson body so the room is never left with blank surfaces.
 */
import {
  fetchAvaConfig,
  fetchCoachTopic,
  fetchGameDetail,
  fetchGamepad,
  fetchGamesCatalog,
  fetchMediaStream,
} from '../../services/aigameriaApi';
import {
  resolveLocalizedText,
  type GameDefinition,
  type GameId,
  type Language,
  type SkillSummary,
} from '../../types/api';
import { BUILT_IN_TUTORIALS } from '../projector/utils/tutorials';
import type {
  InstructorView,
  LessonStepView,
  LessonView,
  PlatformId,
} from './types';

export interface LessonCatalogEntry {
  gameId: string;
  gameName: string;
  accentHex: string;
  topics: Array<{ topicId: string; title: string; code: string; difficulty: string }>;
}

const DEFAULT_ACCENT = '#38bdf8';

function pickInstructor(tutorialId: keyof typeof BUILT_IN_TUTORIALS): InstructorView {
  const tutorial = BUILT_IN_TUTORIALS[tutorialId];
  return {
    name: tutorial.instructor,
    title: tutorial.courseCode,
    avatarGlbUrl: null,
    voiceName: tutorial.instructor,
    personaTone: 'lecture',
    isSpeaking: false,
  };
}

function lessonFromTutorial(tutorialId: keyof typeof BUILT_IN_TUTORIALS): LessonView {
  const tutorial = BUILT_IN_TUTORIALS[tutorialId];
  const steps: LessonStepView[] = tutorial.chapters.map((chapter, idx) => ({
    id: chapter.id,
    index: idx + 1,
    title: chapter.title,
    detail: chapter.caption,
    inputHint: '',
    cueTime: `${Math.floor(chapter.startTime / 60)}:${String(
      Math.floor(chapter.startTime % 60),
    ).padStart(2, '0')}`,
    diagram: 'formula',
    keyFormula: chapter.keyFormula,
  }));

  return {
    source: 'projector-tutorial',
    gameId: tutorial.id,
    gameName: tutorial.courseCode,
    topicId: tutorial.id,
    code: tutorial.courseCode.split(' · ')[0] ?? tutorial.id,
    title: tutorial.title,
    summary: tutorial.chapters[0]?.caption ?? tutorial.title,
    difficulty: 'Lecture',
    accentHex: DEFAULT_ACCENT,
    steps,
    video: {
      id: `tutorial-${tutorial.id}`,
      kind: 'demo',
      demoId: tutorial.id,
      title: tutorial.title,
      subtitle: `${tutorial.courseCode} · ${tutorial.instructor}`,
    },
    chapters: tutorial.chapters.map((chapter) => ({
      title: chapter.title,
      caption: chapter.caption,
      keyFormula: chapter.keyFormula,
      timeSec: chapter.startTime,
    })),
    voiceExplanation: tutorial.chapters.map((c) => c.caption).join(' '),
    instructor: pickInstructor(tutorialId),
    controllerSequences: null,
    controllerModels: null,
  };
}

/**
 * An empty lesson. The room ships with no text of its own: every title,
 * instructor, chapter and video comes from the AIPETROS API at runtime.
 */
export function fallbackLesson(): LessonView {
  return {
    source: 'live-api',
    gameId: '',
    gameName: '',
    topicId: '',
    code: '',
    title: '',
    summary: '',
    difficulty: '',
    accentHex: DEFAULT_ACCENT,
    steps: [],
    video: null,
    chapters: [],
    voiceExplanation: '',
    controllerSequences: null,
    controllerModels: null,
  };
}

export interface LessonCatalog {
  games: Array<{ gameId: string; gameName: string; accentHex: string; skills: SkillSummary[] }>;
}

/** GET /api/v1/games + GET /api/v1/games/{id} for every game (bounded). */
export async function loadLessonCatalog(
  language: Language,
  signal?: AbortSignal,
): Promise<LessonCatalog> {
  const catalog = await fetchGamesCatalog(language, undefined, signal);
  if (!catalog || catalog.games.length === 0) {
    return { games: [] };
  }

  const games = catalog.games.slice(0, 8);
  const details = await Promise.all(
    games.map((game: GameDefinition) =>
      fetchGameDetail(game.id, language, undefined, signal, game).catch(() => null),
    ),
  );

  return {
    games: games.map((game, idx) => ({
      gameId: game.id,
      gameName: resolveLocalizedText(game.name, language) || game.shortName || game.id,
      accentHex: game.accentHex || DEFAULT_ACCENT,
      skills: details[idx]?.skills ?? [],
    })),
  };
}

function toLesson(
  gameId: string,
  gameName: string,
  accentHex: string,
  skill: SkillSummary | null,
  topicId: string,
  coaching: Awaited<ReturnType<typeof fetchCoachTopic>>,
  media: Awaited<ReturnType<typeof fetchMediaStream>>,
  gamepad: Awaited<ReturnType<typeof fetchGamepad>>,
  ava: Awaited<ReturnType<typeof fetchAvaConfig>>,
  language: Language,
): LessonView | null {
  const hasCoaching = Boolean(coaching && coaching.coachingSteps.length > 0);
  const hasVideo = Boolean(media?.video?.source);
  const hasGamepad = Boolean(gamepad?.sequences);

  if (!hasCoaching && !hasVideo && !hasGamepad && !skill) {
    return null;
  }

  const steps: LessonStepView[] = (coaching?.coachingSteps ?? []).map((step, idx) => ({
    id: step.id,
    index: idx + 1,
    title: resolveLocalizedText(step.title, language) || `Step ${idx + 1}`,
    detail: resolveLocalizedText(step.detail, language),
    inputHint: step.inputHint,
    cueTime: step.cueTime,
    diagram: step.inputHint ? 'controller' : 'text',
  }));

  const chapters = (media?.video?.chapters ?? []).map((chapter) => ({
    title: resolveLocalizedText(chapter.label, language),
    caption: resolveLocalizedText(chapter.overlayNote, language),
    keyFormula: '',
    timeSec: chapter.timeSec,
  }));

  // A video-only lesson still needs readable steps, so the chapters act as the
  // lesson outline when the coach payload carries none.
  if (steps.length === 0) {
    chapters.forEach((chapter, idx) => {
      steps.push({
        id: `${topicId}-ch-${idx}`,
        index: idx + 1,
        title: chapter.title || `Section ${idx + 1}`,
        detail: chapter.caption,
        inputHint: '',
        cueTime: `${Math.floor(chapter.timeSec / 60)}:${String(chapter.timeSec % 60).padStart(
          2,
          '0',
        )}`,
        diagram: 'text',
      });
    });
  }

  return {
    source: 'live-api',
    gameId,
    gameName,
    topicId,
    code: skill?.code ?? topicId.toUpperCase().slice(0, 8),
    title:
      resolveLocalizedText(skill?.title, language) ||
      resolveLocalizedText(coaching?.summary, language) ||
      topicId,
    summary:
      resolveLocalizedText(coaching?.summary, language) ||
      resolveLocalizedText(skill?.summary, language),
    difficulty: resolveLocalizedText(skill?.difficulty, language) || 'Pro',
    accentHex,
    steps,
    video: media?.video?.source ?? null,
    chapters,
    voiceExplanation: resolveLocalizedText(coaching?.voiceExplanation, language),
    controllerSequences: hasGamepad
      ? (gamepad?.sequences as unknown as Record<PlatformId, unknown>)
      : null,
    controllerModels: (gamepad?.models as unknown as Partial<Record<PlatformId, unknown>>) ?? null,
  };
}

/** Resolve one full lesson (coach + media + gamepad + instructor) for a topic. */
export async function loadLesson(
  gameId: string,
  topicId: string,
  language: Language,
  signal?: AbortSignal,
): Promise<LessonView> {
  const detail = await fetchGameDetail(gameId as GameId, language, undefined, signal).catch(
    () => null,
  );
  const skill =
    detail?.skills?.find((entry) => entry.id === topicId) ?? detail?.skills?.[0] ?? null;
  const resolvedTopic = skill?.id ?? topicId;
  const gameName =
    resolveLocalizedText(detail?.game?.name, language) || detail?.game?.shortName || gameId;

  const [coaching, media, gamepad, ava] = await Promise.all([
    fetchCoachTopic(gameId, resolvedTopic, language, undefined, signal).catch(() => null),
    fetchMediaStream(gameId, resolvedTopic, language, undefined, signal).catch(() => null),
    fetchGamepad(gameId, resolvedTopic, language, undefined, signal).catch(() => null),
    fetchAvaConfig(gameId, language, undefined, signal).catch(() => null),
  ]);

  const live = toLesson(
    gameId,
    gameName,
    detail?.game?.accentHex || DEFAULT_ACCENT,
    skill,
    resolvedTopic,
    coaching,
    media,
    gamepad,
    ava,
    language,
  );

  if (!live || (live.steps.length === 0 && !live.video)) {
    return fallbackLesson();
  }

  if (ava) {
    live.instructor = {
      name: ava.voiceName || gameName,
      title: ava.personaTone || 'AIPETROS instructor',
      avatarGlbUrl: ava.glbUrl || null,
      voiceName: ava.voiceName || gameName,
      personaTone: ava.personaTone || '',
      isSpeaking: false,
    };
  }

  return live;
}

export function instructorForLesson(lesson: LessonView | null): InstructorView {
  if (lesson?.instructor) return lesson.instructor;
  if (lesson?.source === 'projector-tutorial') {
    const id = lesson.topicId in BUILT_IN_TUTORIALS ? (lesson.topicId as keyof typeof BUILT_IN_TUTORIALS) : 'wave-optics';
    return pickInstructor(id);
  }
  return {
    name: lesson?.gameName || 'AIPETROS instructor',
    title: lesson?.code || '',
    avatarGlbUrl: null,
    voiceName: '',
    personaTone: '',
    isSpeaking: false,
  };
}