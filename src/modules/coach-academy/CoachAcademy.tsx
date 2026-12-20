/**
 * The coach page — a cinematic creation machine, not a chatbot.
 *
 * 1. Entry: one futuristic core floats at the centre of the screen.
 * 2. Touch it: the core flashes, its orbits spin, its energy bursts, then it
 *    travels up to the top and a futuristic glass workspace rises beneath it
 *    with a spring.
 * 3. Create: the visitor describes a website, an image, a game interface, an
 *    HTML/CSS experience or a visual concept; the engine runs, the interface
 *    reacts, and the result materialises in a live preview inside a safe,
 *    isolated iframe (srcDoc, no scripts, no network).
 * 4. Close the preview and start another creation.
 *
 * The creation engine is the local Petros UIX engine (Aipetros-ui-generetor);
 * the page never pretends a remote AI model made the result.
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
import {
  createCreation,
  type CreationResult,
  type CreationStageId,
  type CreationStatus,
} from './creator';
import {
  analyzeMediaFile,
  mediaKindOf,
  readMedia,
  type MediaAnalysis,
  type MediaKind,
} from './media';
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

type Phase = 'idle' | 'awakening' | 'workspace' | 'creating' | 'preview';

interface StageState {
  id: CreationStageId;
  status: CreationStatus;
}

interface AttachedMedia {
  id: string;
  file: File;
  kind: MediaKind;
  name: string;
  url: string;
}

function MediaReadingView({
  analysis,
  t,
}: {
  analysis: MediaAnalysis;
  t: Translator;
}) {
  const reading = readMedia(analysis, t);
  const facts = [
    reading.kindLabel,
    reading.sizeLabel,
    reading.lengthLabel,
    reading.brightnessLabel,
    reading.motionLabel,
  ].filter(Boolean);
  return (
    <>
      {facts.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {facts.map((fact) => (
            <span
              key={fact}
              className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10.5px] font-semibold text-slate-200"
            >
              {fact}
            </span>
          ))}
          {reading.colors.length > 0 && (
            <span
              data-testid="media-swatches"
              aria-label={t('media.insight.colors')}
              className="ms-auto inline-flex gap-1"
            >
              {reading.colors.map((color) => (
                <span
                  key={color}
                  title={color}
                  className="h-4 w-4 rounded-md border border-white/20"
                  style={{ backgroundColor: color }}
                />
              ))}
            </span>
          )}
        </div>
      )}
      {reading.hints.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {reading.hints.map((hint) => (
            <span
              key={hint}
              className="rounded-full border border-cyan-400/30 bg-cyan-500/10 px-2 py-0.5 text-[10px] font-semibold text-cyan-100"
            >
              {hint}
            </span>
          ))}
        </div>
      )}
    </>
  );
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

function initialStages(): StageState[] {
  return STAGE_IDS.map((id) => ({ id, status: 'pending' as CreationStatus }));
}

function initialState(): Record<string, string> {
  const lang = deviceLanguage();
  return builtInTable(lang) || EN;
}

export function CoachAcademy() {
  const [phase, setPhase] = useState<Phase>('idle');
  const [language, setLanguage] = useState<string>(() => deviceLanguage());
  const [table, setTable] = useState<Record<string, string>>(initialState);
  const [request, setRequest] = useState('');
  const [stages, setStages] = useState<StageState[]>(initialStages);
  const [creation, setCreation] = useState<CreationResult | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [error, setError] = useState('');
  const [media, setMedia] = useState<AttachedMedia | null>(null);
  const [analysis, setAnalysis] = useState<MediaAnalysis | null>(null);
  const [analyzing, setAnalyzing] = useState(false);

  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const mediaInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRun = useRef(0);
  const mediaUrl = useRef('');
  const runId = useRef(0);
  const langRun = useRef(0);

  const t = useMemo<Translator>(() => tableTranslator(table, EN), [table]);

  // Speaks a language: built-in tables at once, others through device
  // translation in the background; the older translation never overwrites.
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

  // The tab title speaks the page language too.
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.title = `AI Petros — ${t('brandSub')}`;
    }
  }, [t]);

  // A photo or video is read before the answer: the reading stays on the page
  // and travels with the creation. Leaving the page releases its preview URL.
  const clearMedia = useCallback(() => {
    mediaRun.current += 1;
    if (mediaUrl.current) {
      URL.revokeObjectURL(mediaUrl.current);
      mediaUrl.current = '';
    }
    setMedia(null);
    setAnalysis(null);
    setAnalyzing(false);
    if (mediaInputRef.current) mediaInputRef.current.value = '';
  }, []);

  useEffect(
    () => () => {
      if (mediaUrl.current) URL.revokeObjectURL(mediaUrl.current);
    },
    [],
  );

  const attachMedia = useCallback((file: File | null | undefined) => {
    if (!file) return;
    const kind = mediaKindOf(file);
    if (!kind) {
      setError('media.unsupported');
      return;
    }
    if (mediaUrl.current) URL.revokeObjectURL(mediaUrl.current);
    const url = URL.createObjectURL(file);
    mediaUrl.current = url;
    mediaRun.current += 1;
    const run = mediaRun.current;
    setMedia({
      id: `${Date.now()}-${file.name}`,
      file,
      kind,
      name: file.name,
      url,
    });
    setAnalysis(null);
    setAnalyzing(true);
    setError('');
    void (async () => {
      try {
        const result = await analyzeMediaFile(file);
        if (mediaRun.current !== run) return;
        setAnalysis(result);
      } catch {
        if (mediaRun.current !== run) return;
        setAnalysis(null);
      } finally {
        if (mediaRun.current === run) setAnalyzing(false);
      }
    })();
  }, []);

  // A device language with no built-in table is translated once on open so
  // even the first screen speaks the visitor's language.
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

  const activate = useCallback(() => {
    if (phase !== 'idle') return;
    setPhase('awakening');
  }, [phase]);

  // The core reacts for a moment, then docks up and the workspace rises.
  useEffect(() => {
    if (phase !== 'awakening') return;
    const timer = window.setTimeout(() => setPhase('workspace'), 680);
    return () => window.clearTimeout(timer);
  }, [phase]);

  // The prompt takes the focus once the workspace is open.
  useEffect(() => {
    if (phase !== 'workspace') return;
    const timer = window.setTimeout(() => inputRef.current?.focus(), 640);
    return () => window.clearTimeout(timer);
  }, [phase]);

  const closePreview = useCallback(() => {
    runId.current += 1;
    setCreation(null);
    setError('');
    setExpanded(false);
    setStages(initialStages());
    setRequest('');
    clearMedia();
    setPhase('workspace');
    window.setTimeout(() => inputRef.current?.focus(), 480);
  }, [clearMedia]);

  // Esc leaves the expanded preview first, then closes the live preview.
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

  const submit = useCallback(
    (event?: FormEvent<HTMLFormElement>) => {
      event?.preventDefault();
      if (phase !== 'workspace') return;
      const clean = request.trim();
      if (!clean && !media) {
        setError('workspace.empty');
        return;
      }

      const run = runId.current + 1;
      runId.current = run;
      setError('');

      const lang = clean ? detectLanguage(clean) : language;
      if (lang !== language) switchLanguage(lang);

      setPhase('creating');
      setStages(initialStages());
      setCreation(null);

      const translator = tableTranslator(builtInTable(lang) || EN, EN);
      const prompt = clean || translator('media.request');
      const onStage = (id: CreationStageId, status: CreationStatus) => {
        if (runId.current !== run) return;
        setStages((previous) =>
          previous.map((stage) => (stage.id === id ? { ...stage, status } : stage)),
        );
      };

      void (async () => {
        try {
          // A photo or video is read before the answer. When the reading is not
          // ready yet it is awaited here, while the request stage is shown.
          let reading = analysis;
          if (media && (!reading || analyzing)) {
            onStage('understanding', 'running');
            reading = await analyzeMediaFile(media.file);
            if (runId.current !== run) return;
            setAnalysis(reading);
            setAnalyzing(false);
          }
          const result = await createCreation({
            request: prompt,
            language: lang,
            t: translator,
            onStage,
            media: reading,
          });
          if (runId.current !== run) return;
          setCreation(result);
          setPhase('preview');
        } catch {
          if (runId.current !== run) return;
          setError('create.error');
          setStages(initialStages());
          setPhase('workspace');
        }
      })();
    },
    [phase, request, media, analysis, analyzing, language, switchLanguage],
  );

  const docked = phase !== 'idle' && phase !== 'awakening';
  const doneStages = stages.filter((stage) => stage.status === 'done').length;
  const fill = Math.round((doneStages / STAGE_IDS.length) * 100);
  const rtl = isRtlLanguage(language);

  return (
    <div
      data-testid="coach-page"
      data-phase={phase}
      data-language={language}
      dir={rtl ? 'rtl' : 'ltr'}
      lang={language}
      className={`coach-page relative h-[100dvh] w-screen overflow-hidden bg-[#03050a] text-slate-100 antialiased select-none ${rtl ? 'font-bilingual-rtl' : 'font-bilingual-ltr'}`}
    >
      {/* Layered environment: aurora light, a holo floor, grain and sparks */}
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

      {/* Minimal top bar */}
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
              {t('brandSub')}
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

      {/* The creation core: the one object at the centre of the entry screen */}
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

      {/* The futuristic glass workspace that rises beneath the core */}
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

              {/* A photo or video of the game: attached, then read before the answer */}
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
                      attachMedia(file);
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
                  {media && (
                    <div
                      data-testid="media-chip"
                      data-kind={media.kind}
                      className="flex min-w-0 items-center gap-2 rounded-2xl border border-white/12 bg-white/[0.04] p-1 pe-2"
                    >
                      {media.kind === 'image' ? (
                        <img
                          src={media.url}
                          alt=""
                          className="h-8 w-8 shrink-0 rounded-xl object-cover"
                        />
                      ) : (
                        <video
                          src={media.url}
                          muted
                          playsInline
                          className="h-8 w-8 shrink-0 rounded-xl object-cover"
                        />
                      )}
                      <span className="flex min-w-0 flex-col leading-tight">
                        <span className="text-[9.5px] font-bold tracking-[0.1em] text-cyan-200 uppercase">
                          {t(media.kind === 'video' ? 'media.video' : 'media.image')}
                        </span>
                        <span dir="auto" className="max-w-[130px] truncate text-[11px] text-slate-200">
                          {media.name}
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
                {media && (
                  <div
                    data-testid="media-analysis"
                    data-ready={analysis && !analyzing ? 'true' : 'false'}
                    data-kind={media.kind}
                    data-readable={analysis ? (analysis.readable ? 'true' : 'false') : 'false'}
                    className="flex flex-col gap-2 rounded-2xl border border-cyan-400/25 bg-cyan-500/[0.05] px-3 py-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        dir="auto"
                        className="text-[10px] font-bold tracking-[0.12em] text-cyan-200 uppercase"
                      >
                        {t('media.insight.title')}
                      </span>
                      <span
                        data-testid="media-status"
                        dir="auto"
                        className="text-[10px] font-semibold text-slate-300"
                      >
                        {analyzing
                          ? t('media.analysing')
                          : analysis
                            ? t(analysis.readable ? 'media.analysed' : 'media.unreadable')
                            : t('media.unreadable')}
                      </span>
                    </div>
                    {analysis && <MediaReadingView analysis={analysis} t={t} />}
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
                  disabled={!request.trim() && !media}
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

              {media && analysis && (
                <div
                  data-testid="creating-analysis"
                  data-readable={analysis.readable ? 'true' : 'false'}
                  className="flex flex-col gap-2 rounded-2xl border border-cyan-400/25 bg-cyan-500/[0.05] px-3 py-2"
                >
                  <span
                    dir="auto"
                    className="text-[10px] font-bold tracking-[0.12em] text-cyan-200 uppercase"
                  >
                    {t(analysis.readable ? 'media.insight.before' : 'media.unreadable')}
                  </span>
                  <MediaReadingView analysis={analysis} t={t} />
                </div>
              )}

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

          {phase === 'preview' && creation && (
            <div
              data-testid="creation-preview"
              data-expanded={expanded ? 'true' : 'false'}
              className="preview-shell animate-stage-enter"
            >
              <header className="preview-bar">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold tracking-[0.12em] uppercase"
                    style={{
                      borderColor: `${creation.accent}66`,
                      backgroundColor: `${creation.accent}1f`,
                      color: creation.accent,
                    }}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span dir="auto">{creation.title}</span>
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

              {creation.analysis && (
                <div
                  data-testid="preview-analysis"
                  data-readable={creation.analysis.readable ? 'true' : 'false'}
                  className="mx-2.5 mb-2 flex shrink-0 flex-col gap-2 rounded-2xl border border-cyan-400/25 bg-cyan-500/[0.06] px-3 py-2 sm:mx-4"
                >
                  <span
                    dir="auto"
                    className="text-[10px] font-bold tracking-[0.12em] text-cyan-200 uppercase"
                  >
                    {t(
                      creation.analysis.readable
                        ? 'media.insight.before'
                        : 'media.unreadable',
                    )}
                  </span>
                  <MediaReadingView analysis={creation.analysis} t={t} />
                </div>
              )}

              <div className="preview-frame">
                <iframe
                  data-testid="creation-iframe"
                  title={t('preview.iframe')}
                  sandbox="allow-scripts"
                  referrerPolicy="no-referrer"
                  srcDoc={creation.html}
                  scrolling="auto"
                  className="h-full w-full border-0 bg-[#03060b]"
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
          : phase === 'awakening'
            ? t('engine.active')
            : phase === 'creating'
              ? t('engine.active')
              : phase === 'preview' && creation
                ? `${t('preview.title')} — ${creation.title}`
                : t('workspace.title')}
      </p>
    </div>
  );
}

export default CoachAcademy;
