/**
 * AIGAMERIA AI Game Coach.
 *
 * 1. Entry: one glass core floats at the centre of the screen.
 * 2. Touch it: the core wakes and the game-coach workspace rises beneath it.
 * 3. Ask: write a question, choose the game (or let the catalogue match it),
 *    and attach a screenshot of the level. The screenshot is read on the
 *    device (pixels + OCR), matched against the game catalogue, annotated,
 *    and sent as an evidence packet to the live coach. The answer comes back
 *    in ten sections tied to that screenshot.
 * 4. Learn: the game reference, controls, checklist, real YouTube guides and
 *    the training plan stay in the same workspace. A follow-up keeps the
 *    screenshot and the conversation context; a second screenshot keeps the
 *    same conversation while the new image is read.
 */
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { ArrowUp, Maximize2, Minimize2, Paperclip, Sparkles, X } from 'lucide-react';
import { createCreation } from './creator';
import {
  CHROME_KEYS,
  EN,
  builtInTable,
  loadTable,
  tableTranslator,
  type Translator,
} from './strings';
import {
  detectLanguage,
  deviceLanguage,
  isRtlLanguage,
  languageName,
  normalizeLanguage,
} from './language';
import { generateAcademyPlan, type AcademyPlan } from './plan';
import { mediaKindOf } from './media';
import {
  identifyGame,
  loadCatalogue,
  type CatalogueState,
} from '../game-coach/game-catalog';
import {
  readScreenshotFile,
  reclassifyScreenshot,
  releaseScreenshot,
} from '../game-coach/screenshot';
import { buildAnnotations } from '../game-coach/annotations';
import { buildCoachAnswer } from '../game-coach/answer';
import { resolveMultimodalConfig, supportsNativeVideo } from '../game-coach/multimodal/config';
import { prepareVisualInput } from '../game-coach/multimodal/media';
import type { VisualInput } from '../game-coach/multimodal/types';
import { buildLearningPlan } from '../game-coach/learning';
import { discoverVideoGuides } from '../game-coach/videos';
import {
  annotatedPngName,
  downloadBlob,
  renderAnnotatedPng,
  reportHtml,
} from '../game-coach/export';
import { GameCoachWorkspace } from '../game-coach/GameCoachWorkspace';
import type {
  Annotation,
  CoachAnswer,
  CoachTurn,
  GameMatch,
  GameRecord,
  LearningPlanView,
  ScreenshotRead,
} from '../game-coach/types';

type Phase = 'idle' | 'awakening' | 'workspace' | 'creating' | 'preview';
type CreationStageId = 'understanding' | 'scene' | 'materialize' | 'ready';
type CreationStatus = 'pending' | 'running' | 'done';

interface StageState {
  id: CreationStageId;
  status: CreationStatus;
}

interface AttachedMedia {
  id: string;
  file: File;
  kind: 'image' | 'video';
  name: string;
  url: string;
}

const STAGE_IDS: CreationStageId[] = ['understanding', 'scene', 'materialize', 'ready'];
const STAGE_KEYS: Record<CreationStageId, string> = {
  understanding: 'create.stage.understanding',
  scene: 'create.stage.scene',
  materialize: 'create.stage.materialize',
  ready: 'create.stage.ready',
};
const CHIP_KEYS: string[] = [
  'workspace.chip.website',
  'workspace.chip.image',
  'workspace.chip.interface',
  'workspace.chip.experience',
  'workspace.chip.concept',
];
const SPARKS = Array.from({ length: 10 }, (_, index) => ({
  left: `${((index * 37 + 11) % 92) + 4}%`,
  top: `${((index * 53 + 18) % 86) + 8}%`,
  delay: `${(index * 0.9).toFixed(2)}s`,
  duration: `${7 + (index % 5) * 1.5}s`,
}));
const EMPTY_CATALOGUE: CatalogueState = {
  games: [],
  categories: [],
  available: false,
  error: '',
};

function initialStages(): StageState[] {
  return STAGE_IDS.map((id) => ({ id, status: 'pending' as CreationStatus }));
}

function initialState(): Record<string, string> {
  return builtInTable(deviceLanguage()) || EN;
}

function ocrTextOf(read: ScreenshotRead | null): string {
  return read?.ocr.lines.map((line) => line.text).join('\n') || '';
}

export function CoachAcademy() {
  const [phase, setPhase] = useState<Phase>('idle');
  const [language, setLanguage] = useState<string>(() => deviceLanguage());
  const [table, setTable] = useState<Record<string, string>>(initialState);
  const [request, setRequest] = useState('');
  const [stages, setStages] = useState<StageState[]>(initialStages);
  const [expanded, setExpanded] = useState(false);
  const [error, setError] = useState('');
  const [media, setMedia] = useState<AttachedMedia | null>(null);
  const [read, setRead] = useState<ScreenshotRead | null>(null);
  const [reading, setReading] = useState(false);
  const [catalogue, setCatalogue] = useState<CatalogueState>(EMPTY_CATALOGUE);
  const [catalogueLoading, setCatalogueLoading] = useState(true);
  const [selectedGameId, setSelectedGameId] = useState('');
  const [customGameName, setCustomGameName] = useState('');
  const [match, setMatch] = useState<GameMatch>({
    game: null,
    confidence: 0,
    reason: '',
    candidates: [],
    needsConfirmation: false,
    matchedBy: 'none',
  });
  const [answer, setAnswer] = useState<CoachAnswer | null>(null);
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [learning, setLearning] = useState<LearningPlanView | null>(null);
  const [academy, setAcademy] = useState<AcademyPlan | null>(null);
  const [creationHtml, setCreationHtml] = useState<string | null>(null);
  const [turns, setTurns] = useState<CoachTurn[]>([]);
  const [followBusy, setFollowBusy] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const mediaInputRef = useRef<HTMLInputElement | null>(null);
  const runId = useRef(0);
  const followRun = useRef(0);
  const mediaRun = useRef(0);
  const langRun = useRef(0);
  const catalogueRun = useRef(0);
  const classifiedGameId = useRef<string | null>(null);
  const pendingReadRef = useRef<{ mediaId: string; promise: Promise<ScreenshotRead> } | null>(null);
  const readRef = useRef<ScreenshotRead | null>(null);
  const mediaRef = useRef<AttachedMedia | null>(null);
  const visualRef = useRef<VisualInput | null>(null);
  const visualMediaIdRef = useRef<string>('');
  readRef.current = read;
  mediaRef.current = media;

  const t = useMemo<Translator>(() => tableTranslator(table, EN), [table]);

  const switchLanguage = useCallback((next: string) => {
    langRun.current += 1;
    const id = langRun.current;
    setLanguage(next);
    const built = builtInTable(next);
    if (built) {
      setTable(built);
      return;
    }
    setTable(EN);
    void (async () => {
      const chrome = await loadTable(next, CHROME_KEYS);
      if (langRun.current !== id) return;
      setTable({ ...EN, ...chrome });
      const full = await loadTable(next);
      if (langRun.current !== id) return;
      setTable(full);
    })();
  }, []);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.title = `AI Petros — ${t('brandSub')}`;
    }
  }, [t]);

  useEffect(() => {
    const id = catalogueRun.current + 1;
    catalogueRun.current = id;
    setCatalogueLoading(true);
    void loadCatalogue(language).then((state) => {
      if (catalogueRun.current !== id) return;
      setCatalogue(state);
      setCatalogueLoading(false);
    });
  }, [language]);

  useEffect(() => {
    const base = normalizeLanguage(deviceLanguage());
    if (builtInTable(base)) return;
    const id = langRun.current + 1;
    langRun.current = id;
    void (async () => {
      const chrome = await loadTable(base, CHROME_KEYS);
      if (langRun.current !== id) return;
      setTable({ ...EN, ...chrome });
    })();
  }, []);

  useEffect(
    () => () => {
      releaseScreenshot(readRef.current);
      if (mediaRef.current?.url) URL.revokeObjectURL(mediaRef.current.url);
    },
    [],
  );

  const selectedGame = useMemo<GameRecord | null>(() => {
    if (!selectedGameId) return null;
    return catalogue.games.find((game) => game.id === selectedGameId) || null;
  }, [selectedGameId, catalogue.games]);

  const autoMatch = useMemo<GameMatch>(
    () =>
      identifyGame({
        text: request,
        ocrText: ocrTextOf(read),
        selectedGame,
        selectedName: customGameName,
        catalogue: catalogue.games,
      }),
    [request, read, selectedGame, customGameName, catalogue.games],
  );

  const autoGame = autoMatch.game;
  const autoGameId = autoGame?.id || '';
  useEffect(() => {
    if (classifiedGameId.current === autoGameId) return;
    classifiedGameId.current = autoGameId;
    setRead((previous) => (previous ? reclassifyScreenshot(previous, autoGame) : previous));
  }, [autoGameId, autoGame]);

  const activate = useCallback(() => {
    if (phase !== 'idle') return;
    setPhase('awakening');
  }, [phase]);

  useEffect(() => {
    if (phase !== 'awakening') return;
    const timer = window.setTimeout(() => setPhase('workspace'), 680);
    return () => window.clearTimeout(timer);
  }, [phase]);

  useEffect(() => {
    if (phase !== 'workspace') return;
    const timer = window.setTimeout(() => inputRef.current?.focus(), 640);
    return () => window.clearTimeout(timer);
  }, [phase]);

  const clearMedia = useCallback(() => {
    mediaRun.current += 1;
    pendingReadRef.current = null;
    visualRef.current = null;
    visualMediaIdRef.current = '';
    if (mediaRef.current?.url) URL.revokeObjectURL(mediaRef.current.url);
    releaseScreenshot(readRef.current);
    classifiedGameId.current = null;
    setMedia(null);
    setRead(null);
    setReading(false);
    if (mediaInputRef.current) mediaInputRef.current.value = '';
  }, []);

  const attachFile = useCallback(
    (file: File | null | undefined) => {
      if (!file) return;
      const kind = mediaKindOf(file);
      if (!kind) {
        setError('media.unsupported');
        return;
      }
      const url = URL.createObjectURL(file);
      const mediaId = `${Date.now()}-${file.name}`;
      const run = mediaRun.current + 1;
      mediaRun.current = run;
      setError('');
      if (mediaRef.current?.url) URL.revokeObjectURL(mediaRef.current.url);
      visualRef.current = null;
      visualMediaIdRef.current = '';
      setMedia({ id: mediaId, file, kind, name: file.name, url });
      setReading(true);

      const promise = readScreenshotFile(file, {
        language,
        game: autoMatch.game,
      }).then((result) => {
        if (mediaRun.current !== run) {
          releaseScreenshot(result);
          return result;
        }
        setRead((previous) => {
          if (previous) releaseScreenshot(previous);
          return result;
        });
        setReading(false);
        setMedia((previous) => {
          if (previous?.url) URL.revokeObjectURL(previous.url);
          return previous ? { ...previous, url: '' } : previous;
        });
        pendingReadRef.current = null;
        return result;
      });
      pendingReadRef.current = { mediaId, promise };
      void promise.catch(() => {
        if (mediaRun.current !== run) return;
        setReading(false);
        pendingReadRef.current = null;
        setError('media.unreadable');
      });
    },
    [language, autoMatch.game],
  );

  const ensureVisual = useCallback(async (): Promise<VisualInput | null> => {
    const current = mediaRef.current;
    if (!current) return null;
    if (visualRef.current && visualMediaIdRef.current === current.id) return visualRef.current;
    const config = resolveMultimodalConfig();
    const native =
      config.provider !== 'proxy' &&
      supportsNativeVideo(config.provider, config.model);
    try {
      const prepared = await prepareVisualInput(current.file, {
        config,
        preferNativeVideo: native,
        provider: config.provider,
        model: config.model,
      });
      if (mediaRef.current?.id !== current.id) return prepared;
      visualRef.current = prepared;
      visualMediaIdRef.current = current.id;
      return prepared;
    } catch {
      return null;
    }
  }, []);

  const closePreview = useCallback(() => {
    runId.current += 1;
    followRun.current += 1;
    setPhase('workspace');
    setError('');
    setExpanded(false);
    setStages(initialStages());
    setFollowBusy(false);
    setDownloading(false);
    clearMedia();
    setRequest('');
    window.setTimeout(() => inputRef.current?.focus(), 480);
  }, [clearMedia]);

  useEffect(() => {
    if (phase !== 'preview') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      if (expanded) {
        setExpanded(false);
        return;
      }
      closePreview();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, expanded, closePreview]);

  const setStage = useCallback(
    (run: number, id: CreationStageId, status: CreationStatus) => {
      if (runId.current !== run) return;
      setStages((previous) =>
        previous.map((stage) => (stage.id === id ? { ...stage, status } : stage)),
      );
    },
    [],
  );

  const submit = useCallback(
    (event?: FormEvent<HTMLFormElement>) => {
      event?.preventDefault();
      if (phase !== 'workspace') return;
      const clean = request.trim();
      if (!clean && !media && !read) {
        setError('workspace.empty');
        return;
      }

      const run = runId.current + 1;
      runId.current = run;
      setError('');
      const lang = clean ? detectLanguage(clean) : language;
      if (lang !== language) switchLanguage(lang);
      const translator = tableTranslator(builtInTable(lang) || EN, EN);
      const prompt = clean || translator('media.request');

      setPhase('creating');
      setStages(initialStages());
      setAnswer(null);
      setLearning(null);
      setAcademy(null);
      setCreationHtml(null);
      setAnnotations([]);
      setExpanded(false);

      void (async () => {
        try {
          setStage(run, 'understanding', 'running');
          let currentRead = readRef.current;
          if (mediaRef.current) {
            if (pendingReadRef.current) {
              try {
                currentRead = await pendingReadRef.current.promise;
              } catch {
                currentRead = readRef.current;
              }
            }
            if (!currentRead) {
              currentRead = await readScreenshotFile(mediaRef.current.file, {
                language: lang,
                game: autoMatch.game,
              });
              if (runId.current !== run) {
                releaseScreenshot(currentRead);
                return;
              }
              setRead((previous) => {
                if (previous) releaseScreenshot(previous);
                return currentRead as ScreenshotRead;
              });
              setReading(false);
            }
          }
          if (runId.current !== run) return;

          const selected = selectedGameId
            ? catalogue.games.find((game) => game.id === selectedGameId) || null
            : null;
          let currentMatch = identifyGame({
            text: prompt,
            ocrText: ocrTextOf(currentRead),
            selectedGame: selected,
            selectedName: customGameName,
            catalogue: catalogue.games,
          });
          if (currentRead) {
            currentRead = reclassifyScreenshot(currentRead, currentMatch.game);
            classifiedGameId.current = currentMatch.game?.id || '';
          }
          if (runId.current !== run) return;
          setRead(currentRead);
          setMatch(currentMatch);
          setStage(run, 'understanding', 'done');
          setStage(run, 'scene', 'running');
          const visual = await ensureVisual();
          if (runId.current !== run) return;
          setStage(run, 'scene', 'done');
          setStage(run, 'materialize', 'running');

          const result = await buildCoachAnswer({
            question: prompt,
            language: lang,
            gameMatch: currentMatch,
            screenshot: currentRead,
            visual,
            history: turns,
            onProgress: () => setStage(run, 'materialize', 'running'),
          });
          if (runId.current !== run) return;
          setAnswer(result);
          setAnnotations(buildAnnotations(currentRead, lang));
          setStage(run, 'materialize', 'done');
          setStage(run, 'ready', 'running');

          const [learningPlan, academyPlan, creationResult] = await Promise.all([
            buildLearningPlan({
              game: currentMatch.game,
              templateKey: currentMatch.game?.templateKey || result.templateKey,
              query: prompt,
              language: lang,
              t: translator,
              videos: result.videoGuides,
            }),
            generateAcademyPlan({
              request: [prompt, currentMatch.game?.name].filter(Boolean).join(' '),
              language: lang,
              t: translator,
              gameName: currentMatch.game?.name || '',
              coachAnswer: result.source !== 'local' ? result.markdown || undefined : undefined,
              sources: result.sources.map((source) => ({ label: source.title, url: source.url })),
              videoGuides: result.videoGuides.map((video) => ({
                title: video.title,
                url: video.url,
                provider: video.provider,
              })),
              skipNetwork: true,
            }).catch(() => null),
            createCreation({
              request: [prompt, currentMatch.game?.name].filter(Boolean).join(' '),
              language: lang,
              t: translator,
            }).catch(() => null),
          ]);
          if (runId.current !== run) return;
          setLearning(learningPlan);
          setAcademy(academyPlan);
          setCreationHtml(creationResult?.html || null);
          const turn: CoachTurn = {
            id: `turn-${Date.now()}`,
            question: prompt,
            screenshotId: currentRead?.id || null,
            screenshotName: currentRead?.name || null,
            answeredAt: Date.now(),
            answer: result,
            state: result.state || null,
          };
          setTurns((previous) => [...previous, turn]);
          setStage(run, 'ready', 'done');
          setPhase('preview');

          if (result.videoGuides.length === 0) {
            void discoverVideoGuides({
              gameName: currentMatch.game?.name || '',
              question: prompt,
              language: lang,
            })
              .then((videos) => {
                if (!videos.length || runId.current !== run) return;
                setAnswer((previous) => (previous ? { ...previous, videoGuides: videos } : previous));
                setLearning((previous) => (previous ? { ...previous, videos } : previous));
                setTurns((previous) =>
                  previous.map((entry, index) =>
                    index === previous.length - 1
                      ? { ...entry, answer: { ...entry.answer, videoGuides: videos } }
                      : entry,
                  ),
                );
              })
              .catch(() => undefined);
          }
        } catch {
          if (runId.current !== run) return;
          setError('create.error');
          setStages(initialStages());
          setPhase('workspace');
        }
      })();
    },
    [
      phase,
      request,
      media,
      read,
      language,
      autoMatch.game,
      selectedGameId,
      catalogue.games,
      customGameName,
      turns,
      switchLanguage,
      setStage,
      ensureVisual,
    ],
  );

  const runQuestion = useCallback(
    async (
      questionText: string,
      options: { replaceLast?: boolean; overrideMatch?: GameMatch } = {},
    ) => {
      if (phase !== 'preview' || !answer || followBusy) return;
      const clean = questionText.trim();
      if (!clean) return;
      const run = followRun.current + 1;
      followRun.current = run;
      const lang = detectLanguage(clean) || language;
      if (lang !== language) switchLanguage(lang);
      const translator = tableTranslator(builtInTable(lang) || EN, EN);
      setFollowBusy(true);
      setError('');
      try {
        const selected = selectedGameId
          ? catalogue.games.find((game) => game.id === selectedGameId) || null
          : null;
        const currentMatch =
          options.overrideMatch ||
          identifyGame({
            text: clean,
            ocrText: ocrTextOf(readRef.current),
            selectedGame: selected,
            selectedName: customGameName,
            catalogue: catalogue.games,
          });
        let currentRead = readRef.current;
        if (currentRead && currentMatch.game?.id !== classifiedGameId.current) {
          currentRead = reclassifyScreenshot(currentRead, currentMatch.game);
          classifiedGameId.current = currentMatch.game?.id || null;
          setRead(currentRead);
        }
        setMatch(currentMatch);
        const visual = await ensureVisual();
        if (followRun.current !== run) return;
        const nextAnswer = await buildCoachAnswer({
          question: clean,
          language: lang,
          gameMatch: currentMatch,
          screenshot: currentRead,
          visual,
          history: turns,
        });
        if (followRun.current !== run) return;
        const nextLearning = await buildLearningPlan({
          game: currentMatch.game,
          templateKey: currentMatch.game?.templateKey || nextAnswer.templateKey,
          query: clean,
          language: lang,
          t: translator,
          videos: nextAnswer.videoGuides,
        });
        if (followRun.current !== run) return;
        setAnswer(nextAnswer);
        setAnnotations(buildAnnotations(currentRead, lang));
        setLearning(nextLearning);
        const turn: CoachTurn = {
          id: `turn-${Date.now()}`,
          question: clean,
          screenshotId: currentRead?.id || null,
          screenshotName: currentRead?.name || null,
          answeredAt: Date.now(),
          answer: nextAnswer,
          state: nextAnswer.state || null,
        };
        setTurns((previous) => {
          if (options.replaceLast && previous.length > 0) {
            return [...previous.slice(0, -1), { ...turn, id: previous[previous.length - 1].id }];
          }
          return [...previous, turn];
        });
        if (nextAnswer.videoGuides.length === 0) {
          void discoverVideoGuides({
            gameName: currentMatch.game?.name || '',
            question: clean,
            language: lang,
          })
            .then((videos) => {
              if (!videos.length || followRun.current !== run) return;
              setAnswer((previous) => (previous ? { ...previous, videoGuides: videos } : previous));
              setLearning((previous) => (previous ? { ...previous, videos } : previous));
            })
            .catch(() => undefined);
        }
      } catch {
        if (followRun.current === run) setError('answer.failed');
      } finally {
        if (followRun.current === run) setFollowBusy(false);
      }
    },
    [
      phase,
      answer,
      followBusy,
      language,
      selectedGameId,
      catalogue.games,
      customGameName,
      turns,
      switchLanguage,
      ensureVisual,
    ],
  );

  const confirmGame = useCallback(
    (game: GameRecord) => {
      setSelectedGameId(game.id);
      setCustomGameName('');
      const overrideMatch: GameMatch = {
        game,
        confidence: 0.98,
        reason: `Selected by the visitor: ${game.name}.`,
        candidates: [game],
        needsConfirmation: false,
        matchedBy: 'selection',
      };
      const lastQuestion =
        turns[turns.length - 1]?.question || request.trim() || t('media.request');
      void runQuestion(lastQuestion, { replaceLast: true, overrideMatch });
    },
    [turns, request, t, runQuestion],
  );

  const handleDownloadPng = useCallback(async () => {
    if (!read || !answer) return;
    setDownloading(true);
    try {
      const blob = await renderAnnotatedPng(read, annotations);
      downloadBlob(blob, annotatedPngName(read));
    } catch {
      setError('screenshot.unreadable');
    } finally {
      setDownloading(false);
    }
  }, [read, answer, annotations]);

  const handleDownloadReport = useCallback(() => {
    if (!answer) return;
    const html = reportHtml({
      read,
      answer,
      annotations,
      game: match.game,
      t,
    });
    const name = read ? annotatedPngName(read).replace('.png', '-report.html') : 'coach-report.html';
    downloadBlob(new Blob([html], { type: 'text/html;charset=utf-8' }), name);
  }, [read, answer, annotations, match.game, t]);

  const docked = phase !== 'idle' && phase !== 'awakening';
  const doneStages = stages.filter((stage) => stage.status === 'done').length;
  const fill = Math.round((doneStages / STAGE_IDS.length) * 100);
  const rtl = isRtlLanguage(language);
  const busy = followBusy || reading || downloading;
  const screenshotChipUrl = read?.previewUrl || media?.url || '';

  return (
    <div
      data-testid="coach-page"
      data-phase={phase}
      data-language={language}
      dir={rtl ? 'rtl' : 'ltr'}
      lang={language}
      className={`coach-page relative h-[100dvh] w-screen overflow-hidden bg-[#03050a] text-slate-100 antialiased select-none ${rtl ? 'font-bilingual-rtl' : 'font-bilingual-ltr'}`}
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
        <span className="aurora aurora-a" />
        <span className="aurora aurora-b" />
        <span className="aurora aurora-c" />
        <span className="holo-grid" />
        <span className="grain" />
        {SPARKS.map((spark, index) => (
          <span
            key={index}
            className="spark"
            style={{
              left: spark.left,
              top: spark.top,
              animationDelay: spark.delay,
              animationDuration: spark.duration,
            }}
          />
        ))}
      </div>

      <header className="pointer-events-none absolute inset-x-0 top-0 z-40 flex items-center justify-between gap-3 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6">
        <div className="pointer-events-auto flex min-w-0 items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-cyan-400/30 bg-cyan-500/10 text-cyan-200">
            <Sparkles className="h-4 w-4" />
          </span>
          <span className="flex min-w-0 flex-col leading-tight">
            <span className="text-[9.5px] font-bold tracking-[0.3em] text-cyan-300/85">
              AIGAMERIA
            </span>
            <span dir="auto" className="truncate text-[12px] font-semibold text-white/90">
              {t('coach.brand')}
            </span>
          </span>
        </div>

        <span
          data-testid="language-badge"
          className="pointer-events-auto shrink-0 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10px] font-semibold text-slate-300"
        >
          {languageName(language)}
        </span>
      </header>

      <div
        data-testid="core-dock"
        data-docked={docked ? 'true' : 'false'}
        className={`core-dock ${docked ? 'is-docked' : ''}`}
      >
        <button
          type="button"
          data-testid="creation-core"
          aria-label={t('core.aria')}
          onClick={activate}
          disabled={phase !== 'idle'}
          className={`core ${phase === 'awakening' || phase === 'creating' ? 'is-awake' : ''}`}
        >
          <span className="core-halo" aria-hidden="true" />
          <span className="core-orbit o1" aria-hidden="true" />
          <span className="core-orbit o2" aria-hidden="true" />
          <span className="core-orbit o3" aria-hidden="true" />
          <span className="core-shell" aria-hidden="true">
            <span className="core-crystal" aria-hidden="true" />
            <span className="core-glint" aria-hidden="true" />
          </span>
          <span className="core-shard s1" aria-hidden="true" />
          <span className="core-shard s2" aria-hidden="true" />
          <span className="core-shard s3" aria-hidden="true" />
          <span className="core-shard s4" aria-hidden="true" />
          <span className="core-burst" aria-hidden="true" />
        </button>
        {phase === 'idle' && (
          <p data-testid="core-hint" dir="auto" className="core-hint">
            {t('core.hint')}
          </p>
        )}
      </div>

      <section
        data-testid="workspace"
        data-open={docked ? 'true' : 'false'}
        className={`workspace ${docked ? 'is-open' : ''}`}
      >
        <div className="workspace-sheet studio-scroll">
          {phase === 'workspace' && (
            <form
              onSubmit={submit}
              data-testid="creation-form"
              className="animate-stage-enter flex flex-col gap-3"
            >
              <header className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-2.5 py-1 text-[10px] font-bold tracking-[0.12em] text-cyan-100 uppercase">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span dir="auto">{t('engine.badge')}</span>
                </span>
                <span dir="auto" className="text-[10.5px] text-slate-400">
                  {t('engine.standby')}
                </span>
              </header>

              <label htmlFor="creation-input" className="block">
                <span dir="auto" className="block text-[13px] font-semibold text-slate-100">
                  {t('workspace.title')}
                </span>
                <textarea
                  id="creation-input"
                  ref={inputRef}
                  data-testid="creation-input"
                  value={request}
                  onChange={(event) => {
                    setRequest(event.target.value);
                    if (error) setError('');
                  }}
                  rows={3}
                  dir="auto"
                  placeholder={t('workspace.placeholder')}
                  className="mt-2 w-full resize-none rounded-2xl border border-white/12 bg-black/35 px-3.5 py-3 text-[13.5px] leading-relaxed text-slate-100 outline-none placeholder:text-slate-500 focus:border-cyan-400/45"
                />
              </label>

              <div className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-white/[0.025] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="game-select" className="text-[11px] font-bold tracking-[0.1em] text-slate-200 uppercase">
                    {t('game.select')}
                  </label>
                  {autoMatch.game && (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/25 bg-cyan-500/[0.08] px-2.5 py-1 text-[10px] font-semibold text-cyan-100">
                      {t(autoMatch.needsConfirmation ? 'game.needsConfirm' : 'game.confirmed')} · {autoMatch.game.name}
                    </span>
                  )}
                </div>
                <select
                  id="game-select"
                  data-testid="game-select"
                  value={selectedGameId}
                  onChange={(event) => {
                    setSelectedGameId(event.target.value);
                    setCustomGameName('');
                    setError('');
                  }}
                  className="w-full rounded-xl border border-white/12 bg-black/45 px-3 py-2.5 text-[12px] text-slate-100 outline-none focus:border-cyan-400/45"
                >
                  <option value="">{t('game.auto')}</option>
                  {catalogue.games.map((game) => (
                    <option key={game.id} value={game.id}>
                      {game.name}
                      {game.catalogue ? '' : ` · ${t('game.unverified')}`}
                    </option>
                  ))}
                </select>
                <input
                  data-testid="game-custom"
                  value={customGameName}
                  onChange={(event) => {
                    setCustomGameName(event.target.value);
                    setSelectedGameId('');
                  }}
                  dir="auto"
                  placeholder={t('game.customPlaceholder')}
                  className="w-full rounded-xl border border-white/10 bg-black/35 px-3 py-2 text-[11.5px] text-slate-100 outline-none placeholder:text-slate-500 focus:border-cyan-400/40"
                />
                {catalogueLoading ? (
                  <span dir="auto" className="text-[10.5px] text-slate-400">{t('game.loading')}</span>
                ) : !catalogue.available ? (
                  <span dir="auto" className="text-[10.5px] text-amber-200">{t('game.catalogueUnavailable')}</span>
                ) : null}
                {autoMatch.game && autoMatch.needsConfirmation && autoMatch.candidates.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-bold tracking-[0.1em] text-slate-400 uppercase">
                      {t('game.candidates')}:
                    </span>
                    {autoMatch.candidates.map((candidate) => (
                      <button
                        key={candidate.id}
                        type="button"
                        onClick={() => {
                          setSelectedGameId(candidate.id);
                          setCustomGameName('');
                        }}
                        className="rounded-full border border-cyan-400/30 bg-cyan-500/10 px-2.5 py-1 text-[10.5px] font-semibold text-cyan-100 hover:bg-cyan-500/20"
                      >
                        {candidate.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-2">
                <div className="-mx-0.5 flex flex-wrap items-center gap-2 px-0.5">
                  <input
                    ref={mediaInputRef}
                    type="file"
                    accept="image/*,video/*"
                    data-testid="media-input"
                    aria-label={t('media.addAria')}
                    className="sr-only"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      attachFile(file);
                      event.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    data-testid="media-add"
                    aria-label={t('media.addAria')}
                    onClick={() => mediaInputRef.current?.click()}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-cyan-400/35 bg-cyan-500/10 px-3 py-1.5 text-[11.5px] font-semibold text-cyan-100 transition-colors hover:bg-cyan-500/20 hover:text-white"
                  >
                    <Paperclip className="h-3.5 w-3.5" />
                    <span dir="auto">{t('media.add')}</span>
                  </button>
                  {(media || read) && (
                    <div
                      data-testid="media-chip"
                      data-kind={media?.kind || read?.kind || 'image'}
                      className="flex min-w-0 items-center gap-2 rounded-2xl border border-white/12 bg-white/[0.04] p-1 pe-2"
                    >
                      {screenshotChipUrl ? (
                        <img
                          src={screenshotChipUrl}
                          alt=""
                          className="h-8 w-8 shrink-0 rounded-xl object-cover"
                        />
                      ) : (
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/10 text-cyan-200">
                          <Paperclip className="h-3.5 w-3.5" />
                        </span>
                      )}
                      <span className="flex min-w-0 flex-col leading-tight">
                        <span className="text-[9.5px] font-bold tracking-[0.1em] text-cyan-200 uppercase">
                          {t((media?.kind || read?.kind) === 'video' ? 'media.video' : 'media.image')}
                        </span>
                        <span dir="auto" className="max-w-[130px] truncate text-[11px] text-slate-200">
                          {media?.name || read?.name || ''}
                        </span>
                      </span>
                      <button
                        type="button"
                        data-testid="media-remove"
                        aria-label={t('media.remove')}
                        onClick={clearMedia}
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-white/12 bg-white/[0.04] text-slate-300 transition-colors hover:bg-white/[0.12] hover:text-white"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  )}
                </div>
                <p dir="auto" className="text-[10.5px] leading-relaxed text-slate-400">
                  {t('screenshot.hint')}
                </p>
                {(media || read) && (
                  <div
                    data-testid="media-analysis"
                    data-ready={read && !reading ? 'true' : 'false'}
                    data-kind={media?.kind || read?.kind || 'image'}
                    data-readable={read ? (read.readable ? 'true' : 'false') : 'false'}
                    data-ocr-status={read?.ocr.status || 'not-run'}
                    data-ocr-engine={read?.ocr.engine || 'none'}
                    data-ocr-lines={read ? read.ocr.lines.length : 0}
                    data-ocr-text={
                      read
                        ? read.ocr.lines
                            .slice(0, 6)
                            .map((line) => line.text)
                            .join(' | ')
                            .slice(0, 400)
                        : ''
                    }
                    data-detections={read ? read.detections.length : 0}
                    data-width={read ? read.width : 0}
                    data-height={read ? read.height : 0}
                    className="flex flex-col gap-1.5 rounded-2xl border border-cyan-400/25 bg-cyan-500/[0.05] px-3 py-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span dir="auto" className="text-[10px] font-bold tracking-[0.12em] text-cyan-200 uppercase">
                        {t('media.insight.title')}
                      </span>
                      <span data-testid="media-status" dir="auto" className="text-[10px] font-semibold text-slate-300">
                        {reading
                          ? t('screenshot.reading')
                          : read
                            ? t(read.readable ? 'screenshot.read' : 'screenshot.unreadable')
                            : t('media.unreadable')}
                      </span>
                    </div>
                    {read && (
                      <>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] font-semibold text-slate-200">
                            {read.width}×{read.height}
                          </span>
                          <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] font-semibold text-slate-200">
                            {t(`media.bright.${read.brightness < 0.28 ? 'night' : read.brightness > 0.68 ? 'day' : 'mixed'}`)}
                          </span>
                          <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] font-semibold text-slate-200">
                            OCR {read.ocr.lines.length}
                          </span>
                          <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] font-semibold text-slate-200">
                            {t('screenshot.markers')} {read.detections.length}
                          </span>
                        </div>
                        {read.ocr.lines.length > 0 && (
                          <p dir="auto" className="line-clamp-2 text-[10.5px] text-slate-300">
                            {read.ocr.lines.slice(0, 3).map((line) => `"${line.text}"`).join(' · ')}
                          </p>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>

              <div className="-mx-0.5 flex flex-wrap gap-1.5 px-0.5 pb-0.5">
                {CHIP_KEYS.map((key) => (
                  <button
                    key={key}
                    type="button"
                    data-testid={`creation-chip-${key.split('.').pop()}`}
                    onClick={() => {
                      setRequest(t(key));
                      setError('');
                      inputRef.current?.focus();
                    }}
                    className="shrink-0 rounded-full border border-white/12 bg-white/[0.04] px-3 py-1.5 text-[11.5px] font-semibold text-slate-200 transition-colors hover:border-cyan-400/45 hover:bg-cyan-500/10 hover:text-white"
                  >
                    <span dir="auto">{t(key)}</span>
                  </button>
                ))}
              </div>

              {error && (
                <p
                  role="alert"
                  data-testid="creation-error"
                  dir="auto"
                  className="text-[11.5px] font-semibold text-rose-300"
                >
                  {t(error)}
                </p>
              )}

              <div className="flex items-center justify-between gap-3">
                <span dir="auto" className="max-w-[52%] text-[10px] leading-relaxed text-slate-500">
                  {t('preview.local')}
                </span>
                <button
                  type="submit"
                  data-testid="creation-submit"
                  disabled={!request.trim() && !media && !read}
                  className="titanium-btn-primary inline-flex shrink-0 items-center gap-2 rounded-2xl px-5 py-2.5 text-[13px] font-bold text-white transition-transform active:scale-[0.98] disabled:opacity-40"
                >
                  <ArrowUp className="h-4 w-4" />
                  <span dir="auto">{t('workspace.create')}</span>
                </button>
              </div>
            </form>
          )}

          {phase === 'creating' && (
            <div
              data-testid="creation-progress"
              aria-busy="true"
              className="animate-stage-enter flex flex-col gap-3"
            >
              <header className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/35 bg-cyan-500/[0.12] px-2.5 py-1 text-[10px] font-bold tracking-[0.12em] text-cyan-100 uppercase">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span dir="auto">{t('engine.badge')}</span>
                </span>
                <span dir="auto" className="text-[10.5px] font-semibold text-cyan-200">
                  {t('engine.active')}
                </span>
              </header>

              <p dir="auto" className="line-clamp-2 text-[12.5px] leading-relaxed text-slate-300">
                {request.trim() || t('media.request')}
              </p>

              <div className="beam" aria-hidden="true">
                <span className="beam-fill" style={{ width: `${Math.max(8, fill)}%` }} />
              </div>

              <ol className="grid gap-1.5">
                {stages.map((stage) => {
                  const running = stage.status === 'running';
                  const finished = stage.status === 'done';
                  return (
                    <li
                      key={stage.id}
                      data-testid={`creation-stage-${stage.id}`}
                      data-status={stage.status}
                      className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 ${
                        finished
                          ? 'border-emerald-300/25 bg-emerald-400/[0.06]'
                          : running
                            ? 'border-cyan-400/35 bg-cyan-500/[0.08]'
                            : 'border-white/8 bg-white/[0.02]'
                      }`}
                    >
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                          finished
                            ? 'border-emerald-300/50 bg-emerald-400/20'
                            : running
                              ? 'border-cyan-300/50 bg-cyan-400/15'
                              : 'border-white/15'
                        }`}
                      >
                        {finished ? (
                          <span className="h-2 w-2 rounded-full bg-emerald-300" />
                        ) : running ? (
                          <span className="h-2.5 w-2.5 animate-spin rounded-full border-[1.5px] border-cyan-200/30 border-t-cyan-100" />
                        ) : (
                          <span className="h-1.5 w-1.5 rounded-full bg-slate-500" />
                        )}
                      </span>
                      <span
                        dir="auto"
                        className={`text-[12px] font-semibold ${
                          finished || running ? 'text-slate-100' : 'text-slate-500'
                        }`}
                      >
                        {t(STAGE_KEYS[stage.id])}
                      </span>
                      <span
                        dir="auto"
                        className="ms-auto rounded-md border border-white/10 bg-white/[0.03] px-1.5 py-0.5 text-[9.5px] font-semibold tracking-wide text-slate-400 uppercase"
                      >
                        {t(`stage.${stage.status}`)}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}

          {phase === 'preview' && answer && learning && (
            <div
              data-testid="creation-preview"
              data-expanded={expanded ? 'true' : 'false'}
              className="preview-shell animate-stage-enter flex h-full min-h-0 flex-col"
            >
              <header className="preview-bar">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold tracking-[0.12em] uppercase"
                    style={{
                      borderColor: `${learning.accent}66`,
                      backgroundColor: `${learning.accent}1f`,
                      color: learning.accent,
                    }}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span dir="auto">{match.game?.name || t('game.unknown')}</span>
                  </span>
                  <span dir="auto" className="truncate text-[12.5px] font-semibold text-white">
                    {t('preview.title')}
                  </span>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    data-testid="preview-expand"
                    aria-pressed={expanded}
                    aria-label={t(expanded ? 'preview.collapse' : 'preview.expand')}
                    title={t(expanded ? 'preview.collapse' : 'preview.expand')}
                    onClick={() => setExpanded((value) => !value)}
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-white/[0.05] text-slate-200 transition-colors hover:bg-white/[0.12] hover:text-white"
                  >
                    {expanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                  </button>
                  <button
                    type="button"
                    data-testid="preview-close"
                    aria-label={t('preview.close')}
                    title={t('preview.close')}
                    onClick={closePreview}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/[0.05] text-slate-200 transition-colors hover:bg-white/[0.12] hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </header>

              <div className="min-h-0 flex-1">
                <GameCoachWorkspace
                  read={read}
                  match={match}
                  answer={answer}
                  annotations={annotations}
                  learning={learning}
                  academy={academy}
                  turns={turns}
                  t={t}
                  language={language}
                  busy={busy}
                  creationHtml={creationHtml}
                  reading={reading}
                  onAttachFile={attachFile}
                  onFollowUp={(question) => void runQuestion(question)}
                  onConfirmGame={confirmGame}
                  onDownloadPng={() => void handleDownloadPng()}
                  onDownloadReport={handleDownloadReport}
                />
              </div>

              <footer className="preview-foot">
                <span dir="auto" className="text-[10.5px] leading-relaxed text-slate-400">
                  {t('preview.local')}
                </span>
                <button
                  type="button"
                  data-testid="preview-new"
                  onClick={closePreview}
                  className="titanium-btn inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[11.5px] font-semibold text-slate-100"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span dir="auto">{t('preview.new')}</span>
                </button>
              </footer>
            </div>
          )}
        </div>
      </section>

      <p className="sr-only" aria-live="polite">
        {phase === 'idle'
          ? t('core.hint')
          : phase === 'awakening' || phase === 'creating'
            ? t('engine.active')
            : phase === 'preview' && answer
              ? `${t('preview.title')} — ${answer.gameName || t('game.unknown')}`
              : t('workspace.title')}
      </p>
    </div>
  );
}

export default CoachAcademy;
