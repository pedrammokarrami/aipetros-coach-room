/**
 * The Game Coach workspace: the annotated screenshot, the structured answer,
 * the conversation context and the game learning surface, in one adaptive
 * layout. On desktop the screenshot stays beside the guide; on a phone every
 * section stacks and scrolls inside the workspace.
 */
import { useRef } from 'react';
import {
  BookOpen,
  Check,
  ChevronDown,
  ExternalLink,
  Gamepad2,
  History,
  Layers,
  Paperclip,
  Sparkles,
  Target,
} from 'lucide-react';
import type { AcademyPlan } from '../coach-academy/plan';
import AcademyView from '../coach-academy/AcademyView';
import type { Translator } from '../coach-academy/strings';
import { AnnotatedScreenshot } from './AnnotatedScreenshot';
import { AnswerPanel } from './AnswerPanel';
import { LearningPanel } from './LearningPanel';
import type {
  Annotation,
  CoachAnswer,
  CoachTurn,
  GameMatch,
  GameRecord,
  LearningPlanView,
  ScreenshotRead,
} from './types';

interface GameCoachWorkspaceProps {
  read: ScreenshotRead | null;
  match: GameMatch;
  answer: CoachAnswer;
  annotations: Annotation[];
  learning: LearningPlanView;
  academy: AcademyPlan | null;
  turns: CoachTurn[];
  t: Translator;
  language: string;
  busy: boolean;
  reading: boolean;
  creationHtml?: string | null;
  onAttachFile: (file: File | null | undefined) => void;
  onFollowUp: (question: string) => void;
  onConfirmGame: (game: GameRecord) => void;
  onDownloadPng: () => void;
  onDownloadReport: () => void;
}

export function GameCoachWorkspace({
  read,
  match,
  answer,
  annotations,
  learning,
  academy,
  turns,
  t,
  language,
  busy,
  reading,
  creationHtml,
  onAttachFile,
  onFollowUp,
  onConfirmGame,
  onDownloadPng,
  onDownloadReport,
}: GameCoachWorkspaceProps) {
  const previousTurns = turns.slice(0, -1);
  const game = match.game;
  const secondInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <div
      data-testid="coach-workspace"
      dir="auto"
      className="studio-scroll h-full overflow-y-auto overflow-x-hidden"
      style={{ background: 'linear-gradient(180deg, rgba(6,10,18,0.98), rgba(3,5,10,1))' }}
    >
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 p-3 pb-24 sm:p-5">
        <header
          data-testid="game-match"
          data-confidence={match.confidence >= 0.62 ? 'confirmed' : 'unconfirmed'}
          className="flex flex-col gap-2 rounded-3xl border border-white/10 bg-[#070c15]/90 p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className="inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] font-bold tracking-[0.08em] uppercase"
              style={{
                borderColor: `${learning.accent}66`,
                backgroundColor: `${learning.accent}18`,
                color: learning.accent,
              }}
            >
              <Gamepad2 className="h-4 w-4" />
              <span className="normal-case">{game ? game.name : t('game.unknown')}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10px] font-semibold text-slate-300">
              {read ? t('answer.screenshotBound') : t('answer.noScreenshot')}
            </span>
          </div>
          <p dir="auto" className="text-[11.5px] leading-relaxed text-slate-400">{match.reason}</p>
          {game && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/25 bg-emerald-400/10 px-2.5 py-1 text-[10px] font-semibold text-emerald-100">
                {match.needsConfirmation ? <Target className="h-3 w-3" /> : <Check className="h-3 w-3" />}
                {t(match.needsConfirmation ? 'game.needsConfirm' : 'game.confirmed')}
              </span>
              <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10px] font-semibold text-slate-300">
                {game.family.label} · {game.genre}
              </span>
              {game.catalogue && (
                <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10px] font-semibold text-slate-300">
                  <Layers className="h-3 w-3" />
                  {t('game.catalogueSource')}
                </span>
              )}
            </div>
          )}
          {match.needsConfirmation && match.candidates.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-bold tracking-[0.1em] text-slate-400 uppercase">
                {t('game.candidates')}:
              </span>
              {match.candidates.map((candidate) => (
                <button
                  key={candidate.id}
                  type="button"
                  data-testid="confirm-game-candidate"
                  disabled={busy}
                  onClick={() => onConfirmGame(candidate)}
                  className="rounded-full border border-cyan-400/30 bg-cyan-500/10 px-2.5 py-1 text-[10.5px] font-semibold text-cyan-100 transition-colors hover:bg-cyan-500/20 disabled:opacity-40"
                >
                  {candidate.name}
                </button>
              ))}
            </div>
          )}
        </header>

        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.04fr)_minmax(0,0.96fr)]">
          <div className="flex min-w-0 flex-col gap-4">
            {read && (
              <AnnotatedScreenshot
                read={read}
                annotations={annotations}
                language={language}
                t={t}
                busy={busy}
                onDownloadPng={onDownloadPng}
                onDownloadReport={onDownloadReport}
              />
            )}
            {!read && (
              <section className="rounded-3xl border border-white/10 bg-[#070c15]/92 p-4">
                <p dir="auto" className="text-[12px] leading-relaxed text-slate-300">
                  {t('answer.noScreenshot')}
                </p>
              </section>
            )}
            <LearningPanel learning={learning} t={t} />
          </div>

          <div className="flex min-w-0 flex-col gap-4">
            <AnswerPanel answer={answer} t={t} busy={busy} onFollowUp={onFollowUp} />

            {previousTurns.length > 0 && (
              <details className="rounded-2xl border border-white/10 bg-white/[0.025] p-3.5">
                <summary className="flex cursor-pointer items-center gap-2 text-[11px] font-bold tracking-[0.12em] text-slate-200 uppercase">
                  <History className="h-3.5 w-3.5 text-cyan-300" />
                  <span dir="auto">{t('answer.transcript')} · {turns.length}</span>
                  <ChevronDown className="ms-auto h-3.5 w-3.5 text-slate-400" />
                </summary>
                <ol className="mt-2 flex flex-col gap-2">
                  {previousTurns.map((turn, index) => (
                    <li key={turn.id} className="rounded-xl border border-white/8 bg-black/25 px-3 py-2">
                      <p className="flex flex-wrap items-center gap-2 text-[10px] font-bold tracking-[0.08em] text-slate-400 uppercase">
                        {t('answer.turn')} {index + 1}
                        {turn.screenshotName && (
                          <span className="rounded-md border border-white/10 px-1.5 py-0.5 text-[9.5px] normal-case">
                            {turn.screenshotName}
                          </span>
                        )}
                      </p>
                      <p dir="auto" className="mt-1 text-[11.5px] font-semibold text-slate-100">
                        {t('answer.you')}: {turn.question || t('media.request')}
                      </p>
                      <p dir="auto" className="mt-1 text-[11px] leading-relaxed text-slate-400">
                        {t('answer.coach')}: {turn.answer.recommendedAction}
                      </p>
                    </li>
                  ))}
                </ol>
              </details>
            )}

            <form
              data-testid="follow-form"
              className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-white/[0.03] p-3"
              onSubmit={(event) => {
                event.preventDefault();
                const form = event.currentTarget;
                const input = form.elements.namedItem('follow') as HTMLTextAreaElement | null;
                const value = input?.value.trim() || '';
                if (!value || busy) return;
                onFollowUp(value);
                if (input) input.value = '';
              }}
            >
              <label htmlFor="follow-input" className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-[0.1em] text-cyan-200 uppercase">
                <Sparkles className="h-3.5 w-3.5" />
                {t('answer.followUps')}
              </label>
              <div className="flex items-center justify-end gap-2">
                <input
                  ref={secondInputRef}
                  id="second-media-input"
                  type="file"
                  accept="image/*,video/*"
                  data-testid="second-media-input"
                  className="sr-only"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    onAttachFile(file);
                    event.target.value = '';
                  }}
                />
                <button
                  type="button"
                  data-testid="media-add-second"
                  disabled={reading}
                  onClick={() => secondInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-2.5 py-1 text-[10px] font-semibold text-cyan-100 transition-colors hover:bg-cyan-500/20 disabled:opacity-50"
                >
                  <Paperclip className="h-3 w-3" />
                  <span dir="auto">{reading ? t('screenshot.reading') : t('screenshot.add')}</span>
                </button>
              </div>
              <textarea
                id="follow-input"
                name="follow"
                data-testid="follow-input"
                rows={2}
                dir="auto"
                disabled={busy}
                placeholder={t('answer.followPlaceholder')}
                className="w-full resize-none rounded-xl border border-white/12 bg-black/35 px-3 py-2.5 text-[12px] leading-relaxed text-slate-100 outline-none placeholder:text-slate-500 focus:border-cyan-400/45 disabled:opacity-50"
              />
              <button
                type="submit"
                data-testid="follow-submit"
                disabled={busy}
                className="titanium-btn-primary inline-flex shrink-0 items-center justify-center gap-1.5 self-end rounded-xl px-4 py-2 text-[11.5px] font-bold text-white disabled:opacity-40"
              >
                {t('answer.followSend')}
              </button>
            </form>
          </div>
        </div>

        <details
          data-testid="training-plan"
          className="rounded-3xl border border-white/10 bg-[#070c15]/92 p-3.5"
        >
          <summary className="flex cursor-pointer items-center gap-2 text-[11.5px] font-bold tracking-[0.1em] text-slate-100 uppercase">
            <BookOpen className="h-4 w-4 text-cyan-300" />
            <span dir="auto">{t('learning.trainingPlan')}</span>
            <span className="ms-auto text-[10px] font-semibold normal-case text-slate-400">
              {academy ? `${academy.modules.length} ${t('plan.modules')} · ${academy.controls.length}` : ''}
            </span>
          </summary>
          {academy && (
            <div className="mt-3">
              <AcademyView plan={academy} t={t} />
            </div>
          )}
          {creationHtml && (
            <details
              data-testid="training-preview-details"
              className="mt-3 rounded-2xl border border-white/10 bg-black/25 p-2"
            >
              <summary className="cursor-pointer text-[11px] font-semibold text-slate-300">
                {t('workspace.trainingPreview')}
              </summary>
              <div className="mt-2 overflow-hidden rounded-xl border border-cyan-400/20 bg-black">
                <iframe
                  data-testid="creation-iframe"
                  title={t('preview.iframe')}
                  sandbox="allow-scripts"
                  referrerPolicy="no-referrer"
                  srcDoc={creationHtml}
                  scrolling="auto"
                  className="h-[420px] w-full border-0 bg-[#03060b]"
                />
              </div>
              <p dir="auto" className="mt-2 text-[10.5px] text-slate-400">{t('workspace.previewNote')}</p>
            </details>
          )}
        </details>

        <footer className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/8 bg-white/[0.02] px-3 py-2.5">
          <p dir="auto" className="text-[10.5px] leading-relaxed text-slate-500">
            {t(
              answer.source === 'multimodal'
                ? 'answer.multimodal'
                : answer.source === 'live'
                  ? 'answer.live'
                  : 'answer.local',
            )}
          </p>
          <a
            href="https://aigameria.com/"
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-slate-400 hover:text-slate-200"
          >
            AIGAMERIA
            <ExternalLink className="h-3 w-3" />
          </a>
        </footer>
      </div>
    </div>
  );
}
