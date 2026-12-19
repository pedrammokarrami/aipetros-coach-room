/**
 * The coach page — one message, then the webview.
 *
 * 1. Landing — the Anaglyph-3D word sits in the middle of the page; its text
 *    is the coach API's welcome message when the API answers (otherwise
 *    "DEPTH-3D").
 * 2. Ask — the word moves up to the top and the visitor writes one message
 *    (text, and/or a photo or video) with the send button.
 * 3. After sending — the composer is gone (the visitor can send one message
 *    only) and a webview opens from the bottom, where the coaching frontend
 *    is built live by the Petros UIX engine (Aipetros-ui-generetor) inside
 *    the visitor's own language.
 */
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import { ArrowUp, Image as ImageIcon, Sparkles, Video, X } from 'lucide-react';
import { AcademyView } from './AcademyView';
import {
  generateAcademyPlan,
  type AcademyPlan,
  type StageId,
  type StageStatus,
} from './plan';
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

type Phase = 'landing' | 'ask';

interface StageState {
  id: StageId;
  status: StageStatus;
  detail?: string;
}

interface CoachAttachment {
  id: string;
  name: string;
  kind: 'image' | 'video';
  url: string;
}

const STAGE_IDS: StageId[] = ['understanding', 'discovery', 'visual', 'coach', 'ready'];
const MAX_ATTACHMENTS = 6;

function initialStages(): StageState[] {
  return STAGE_IDS.map((id) => ({ id, status: 'pending' as StageStatus }));
}

function initialState(): Record<string, string> {
  const lang = deviceLanguage();
  return builtInTable(lang) || EN;
}

function releaseAttachment(item: CoachAttachment): void {
  try {
    URL.revokeObjectURL(item.url);
  } catch {
    // Already released.
  }
}

export function CoachAcademy() {
  const [phase, setPhase] = useState<Phase>('landing');
  const [language, setLanguage] = useState<string>(() => deviceLanguage());
  const [table, setTable] = useState<Record<string, string>>(initialState);
  const [text, setText] = useState('');
  const [pending, setPending] = useState<CoachAttachment[]>([]);
  const [sent, setSent] = useState(false);
  const [stages, setStages] = useState<StageState[]>(initialStages);
  const [plan, setPlan] = useState<AcademyPlan | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const runId = useRef(0);
  const langRun = useRef(0);
  const pendingRef = useRef<CoachAttachment[]>([]);

  useEffect(() => {
    pendingRef.current = pending;
  }, [pending]);

  useEffect(
    () => () => {
      pendingRef.current.forEach(releaseAttachment);
    },
    [],
  );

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

  const enterAsk = useCallback(() => {
    setPhase('ask');
  }, []);

  // The landing moves on by itself, or at a tap/Enter.
  useEffect(() => {
    if (phase !== 'landing') return;
    const timer = window.setTimeout(() => setPhase('ask'), 2800);
    return () => window.clearTimeout(timer);
  }, [phase]);

  useEffect(() => {
    if (phase !== 'ask' || sent) return;
    const timer = window.setTimeout(() => inputRef.current?.focus(), 120);
    return () => window.clearTimeout(timer);
  }, [phase, sent]);

  const addFiles = useCallback(
    (input: HTMLInputElement, kind: 'image' | 'video') => {
      const list = input.files;
      if (!list || list.length === 0) return;
      const created: CoachAttachment[] = [];
      Array.from(list)
        .slice(0, MAX_ATTACHMENTS)
        .forEach((file) => {
          const okType = kind === 'video'
            ? file.type.startsWith('video/')
            : file.type.startsWith('image/');
          if (!okType) return;
          try {
            created.push({
              id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
              name: file.name.slice(0, 120),
              kind,
              url: URL.createObjectURL(file),
            });
          } catch {
            // A blocked object URL skips this file.
          }
        });
      input.value = '';
      if (created.length === 0) return;
      setPending((previous) => {
        const room = Math.max(0, MAX_ATTACHMENTS - previous.length);
        if (room === 0) {
          created.forEach(releaseAttachment);
          return previous;
        }
        const kept = created.slice(0, room);
        created.slice(room).forEach(releaseAttachment);
        return [...previous, ...kept];
      });
      setError('');
    },
    [],
  );

  const removeAttachment = useCallback((item: CoachAttachment) => {
    releaseAttachment(item);
    setPending((previous) => previous.filter((entry) => entry.id !== item.id));
  }, []);

  const handleImageChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      addFiles(event.target, 'image');
    },
    [addFiles],
  );

  const handleVideoChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      addFiles(event.target, 'video');
    },
    [addFiles],
  );

  // The visitor sends one message; the webview opens below it from then on.
  const handleSend = useCallback(
    (event?: FormEvent<HTMLFormElement>) => {
      event?.preventDefault();
      if (phase !== 'ask' || sent || busy) return;
      const typed = text.trim();
      if (!typed && pending.length === 0) {
        setError('chat.empty');
        return;
      }

      const run = runId.current + 1;
      runId.current = run;
      setError('');

      const lang = typed ? detectLanguage(typed) : language;
      if (typed && lang !== language) switchLanguage(lang);
      // A photo/video on its own is the question, in the page's language.
      const requestText = typed || t('chat.attachmentQuestion');

      pending.forEach(releaseAttachment);
      setPending([]);
      setText('');
      setSent(true);
      setBusy(true);
      setPlan(null);
      setStages(initialStages());

      void (async () => {
        const translator = tableTranslator(builtInTable(lang) || EN, EN);
        const onStage = (id: StageId, status: StageStatus, detail?: string) => {
          if (runId.current !== run) return;
          setStages((previous) =>
            previous.map((stage) =>
              stage.id === id
                ? { ...stage, status, detail: detail ?? stage.detail }
                : stage,
            ),
          );
        };

        try {
          const generation = generateAcademyPlan({
            request: requestText,
            language: lang,
            t: translator,
            onStage,
          });
          const guard = new Promise<null>((resolve) =>
            window.setTimeout(() => resolve(null), 22000),
          );
          const result = await Promise.race([generation, guard]);
          if (runId.current !== run) return;
          if (!result) {
            setError('error.title');
            return;
          }
          setPlan(result);
        } catch {
          if (runId.current !== run) return;
          setError('error.title');
        } finally {
          if (runId.current === run) setBusy(false);
        }
      })();
    },
    [phase, sent, busy, text, pending, language, t, switchLanguage],
  );

  const rtl = isRtlLanguage(language);

  return (
    <div
      data-testid="coach-page"
      data-phase={phase}
      data-language={language}
      data-sent={sent ? 'true' : 'false'}
      dir={rtl ? 'rtl' : 'ltr'}
      lang={language}
      className={`relative flex h-[100dvh] w-screen flex-col overflow-hidden bg-[#04070b] text-slate-100 antialiased ${rtl ? 'font-bilingual-rtl' : 'font-bilingual-ltr'}`}
    >
      <div aria-hidden="true" className="raw-silk-veil pointer-events-none absolute inset-0" />

      {/* Top bar */}
      <header className="safe-top relative z-30 flex flex-none items-center justify-between gap-2 px-3 pb-2 pt-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-cyan-400/30 bg-cyan-500/10 text-cyan-200">
            <Sparkles className="h-4 w-4" />
          </span>
          <span className="flex min-w-0 flex-col leading-tight">
            <span className="text-[10px] font-bold tracking-[0.3em] text-cyan-300/90">
              AIGAMERIA
            </span>
            <span dir="auto" className="truncate text-[12.5px] font-semibold text-white">
              {t('brandSub')}
            </span>
          </span>
        </div>

        <span
          data-testid="coach-language-badge"
          className="flex shrink-0 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10.5px] font-semibold text-slate-300"
        >
          {languageName(language)}
        </span>
      </header>

      {/* Screen 1 — the entry */}
      {phase === 'landing' && (
        <section
          data-testid="coach-landing"
          className="animate-stage-enter relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center gap-4 px-6 text-center"
        >
          <h1
            dir="auto"
            className="font-display max-w-2xl text-[30px] leading-tight font-semibold text-white sm:text-[44px]"
          >
            {t('landing.title')}
          </h1>
          <p dir="auto" className="max-w-md text-[14px] leading-relaxed text-slate-300 sm:text-[15px]">
            {t('landing.lead')}
          </p>
          <button
            type="button"
            data-testid="coach-enter"
            onClick={enterAsk}
            className="titanium-btn-primary inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-[14px] font-bold text-white transition-transform active:scale-[0.98]"
          >
            <Sparkles className="h-4 w-4" />
            <span dir="auto">{t('landing.enter')}</span>
          </button>
          <p dir="auto" className="text-[11px] text-slate-500">{t('landing.hint')}</p>
        </section>
      )}

      {/* Screen 2 — one message; then the webview opens below */}
      {phase === 'ask' && (
        <main
          data-testid="coach-ask"
          className="relative z-10 flex min-h-0 flex-1 flex-col"
        >
          {!sent ? (
            <section className="mx-auto flex w-full max-w-2xl min-h-0 flex-1 items-center justify-center px-3 pb-6 sm:px-6">
              <form
                onSubmit={handleSend}
                data-testid="coach-composer"
                className="vision-glass flex w-full flex-col gap-2 rounded-3xl p-2.5 sm:p-3"
              >
                {pending.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {pending.map((item) => (
                      <div
                        key={item.id}
                        className="relative h-16 w-16 overflow-hidden rounded-xl border border-white/12 bg-black/40"
                      >
                        {item.kind === 'video' ? (
                          <video
                            src={item.url}
                            muted
                            playsInline
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <img
                            src={item.url}
                            alt={item.name}
                            className="h-full w-full object-cover"
                          />
                        )}
                        <button
                          type="button"
                          data-testid={`coach-remove-${item.id}`}
                          aria-label={t('chat.remove')}
                          onClick={() => removeAttachment(item)}
                          className="absolute end-1 top-1 flex h-5 w-5 items-center justify-center rounded-full border border-white/20 bg-black/70 text-slate-100"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {error && (
                  <p
                    role="alert"
                    data-testid="coach-error"
                    dir="auto"
                    className="px-2 text-[11.5px] font-semibold text-rose-300"
                  >
                    {t(error)}
                  </p>
                )}

                <div className="flex items-end gap-1.5 rounded-[24px] border border-white/12 bg-black/30 p-1.5 focus-within:border-cyan-400/45">
                  <input
                    id="coach-image-input"
                    data-testid="coach-image-input"
                    type="file"
                    accept="image/*"
                    multiple
                    className="sr-only"
                    onChange={handleImageChange}
                  />
                  <label
                    htmlFor="coach-image-input"
                    aria-label={t('chat.attachImage')}
                    title={t('chat.attachImage')}
                    className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
                  >
                    <ImageIcon className="h-5 w-5" />
                  </label>

                  <input
                    id="coach-video-input"
                    data-testid="coach-video-input"
                    type="file"
                    accept="video/*"
                    multiple
                    className="sr-only"
                    onChange={handleVideoChange}
                  />
                  <label
                    htmlFor="coach-video-input"
                    aria-label={t('chat.attachVideo')}
                    title={t('chat.attachVideo')}
                    className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
                  >
                    <Video className="h-5 w-5" />
                  </label>

                  <textarea
                    id="coach-input"
                    ref={inputRef}
                    data-testid="coach-input"
                    value={text}
                    onChange={(event) => {
                      setText(event.target.value);
                      if (error) setError('');
                    }}
                    rows={1}
                    dir="auto"
                    placeholder={t('chat.placeholder')}
                    className="max-h-32 min-h-[40px] flex-1 resize-none bg-transparent px-1 py-2.5 text-[13.5px] leading-snug text-slate-100 outline-none placeholder:text-slate-500"
                  />

                  <button
                    type="submit"
                    data-testid="coach-send"
                    disabled={busy || (!text.trim() && pending.length === 0)}
                    aria-label={t('chat.send')}
                    title={t('chat.send')}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-cyan-400 text-slate-950 shadow-[0_6px_18px_rgba(56,189,248,0.35)] transition-transform active:scale-95 disabled:opacity-40"
                  >
                    <ArrowUp className="h-5 w-5" />
                  </button>
                </div>

                <p dir="auto" className="px-2 text-[10.5px] text-slate-500">
                  {t('chat.hint')}
                </p>
              </form>
            </section>
          ) : (
            /* Screen 3 — the webview opens from the bottom, live frontend */
            <section
              data-testid="coach-webview"
              className="mx-auto flex min-h-0 w-full max-w-4xl flex-1 flex-col px-2 pb-3 sm:px-4"
            >
              <div
                data-testid="coach-box"
                className="coach-box flex min-h-0 flex-1 flex-col overflow-hidden rounded-3xl border border-white/10 bg-[#070d18]/88 shadow-[0_22px_60px_rgba(0,4,14,0.55)]"
              >
                {/* the webview's own light bar */}
                <div className="flex flex-none items-center justify-between gap-2 border-b border-white/8 bg-white/[0.03] px-3 py-2">
                  <span aria-hidden="true" className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-rose-400/70" />
                    <span className="h-2 w-2 rounded-full bg-amber-300/70" />
                    <span className="h-2 w-2 rounded-full bg-emerald-400/70" />
                  </span>
                  <span
                    dir="auto"
                    className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-300"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
                    {t('box.title')}
                  </span>
                  <span className="hidden font-mono text-[9.5px] text-slate-500 sm:inline">
                    /coach/academy
                  </span>
                </div>

                <div className="studio-scroll min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
                  {!plan && (
                    <div
                      data-testid="coach-progress"
                      aria-busy={busy ? 'true' : 'false'}
                    >
                      <div className="flex items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-cyan-400/30 bg-cyan-500/10">
                          <span className="h-4 w-4 animate-spin rounded-full border-2 border-cyan-300/25 border-t-cyan-300" />
                        </span>
                        <div className="min-w-0">
                          <p dir="auto" className="text-[13px] font-semibold text-white">
                            {t('ai.receiving')}
                          </p>
                          <p dir="auto" className="text-[11px] leading-relaxed text-slate-400">
                            {t('ai.receiving.lead')}
                          </p>
                        </div>
                      </div>

                      <ol className="mt-3 space-y-1.5">
                        {stages.map((stage) => {
                          const label = t(`stage.${stage.id}`);
                          const active = stage.status === 'running';
                          const done = stage.status === 'done';
                          return (
                            <li
                              key={stage.id}
                              data-testid={`coach-stage-${stage.id}`}
                              data-status={stage.status}
                              className={`flex items-start gap-2.5 rounded-xl border px-3 py-2 ${
                                done
                                  ? 'border-emerald-300/25 bg-emerald-400/[0.06]'
                                  : active
                                    ? 'border-cyan-400/35 bg-cyan-500/[0.08]'
                                    : 'border-white/8 bg-white/[0.02]'
                              }`}
                            >
                              <span
                                className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                                  done
                                    ? 'border-emerald-300/50 bg-emerald-400/20 text-emerald-200'
                                    : active
                                      ? 'border-cyan-300/50 bg-cyan-400/15 text-cyan-200'
                                      : 'border-white/15 text-slate-500'
                                }`}
                              >
                                {done ? (
                                  <span className="h-2 w-2 rounded-full bg-emerald-300" />
                                ) : active ? (
                                  <span className="h-2.5 w-2.5 animate-spin rounded-full border-[1.5px] border-cyan-200/30 border-t-cyan-100" />
                                ) : (
                                  <span className="h-1.5 w-1.5 rounded-full bg-slate-500" />
                                )}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="flex flex-wrap items-center gap-2">
                                  <span
                                    dir="auto"
                                    className={`text-[12.5px] font-semibold ${
                                      done || active ? 'text-slate-100' : 'text-slate-400'
                                    }`}
                                  >
                                    {label}
                                  </span>
                                  <span
                                    dir="auto"
                                    className="rounded-md border border-white/10 bg-white/[0.03] px-1.5 py-0.5 text-[9.5px] font-semibold tracking-wide text-slate-400 uppercase"
                                  >
                                    {t(`stage.${stage.status}`)}
                                  </span>
                                </span>
                                {stage.detail && (
                                  <span dir="auto" className="mt-0.5 block truncate text-[11px] text-slate-400">
                                    {stage.detail}
                                  </span>
                                )}
                              </span>
                            </li>
                          );
                        })}
                      </ol>

                      {error && (
                        <p
                          role="alert"
                          dir="auto"
                          className="mt-2 text-[11.5px] font-semibold text-rose-300"
                        >
                          {t(error)}
                        </p>
                      )}
                    </div>
                  )}

                  {plan && <AcademyView plan={plan} t={t} />}
                </div>
              </div>
            </section>
          )}
        </main>
      )}
    </div>
  );
}

export default CoachAcademy;
