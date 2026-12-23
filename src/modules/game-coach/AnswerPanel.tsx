/**
 * The structured answer: the ten sections the mission asks for, in order.
 * Each section is labelled and the sources are clickable; nothing is shown
 * as a fact unless the answer carried it with its evidence.
 */
import { useState, type ReactNode } from 'react';
import {
  AlertCircle,
  Bot,
  Check,
  Copy,
  ExternalLink,
  Eye,
  Lightbulb,
  ListChecks,
  ShieldCheck,
  Target,
  Wrench,
} from 'lucide-react';
import type { Translator } from '../coach-academy/strings';
import { answerAsText } from './answer';
import type { CoachAnswer } from './types';

interface AnswerPanelProps {
  answer: CoachAnswer;
  t: Translator;
  busy?: boolean;
  onFollowUp: (question: string) => void;
}

function Section({
  title,
  icon,
  tone = 'cyan',
  children,
}: {
  title: string;
  icon: ReactNode;
  tone?: 'cyan' | 'amber' | 'emerald' | 'slate';
  children: ReactNode;
}) {
  const toneClass: Record<string, string> = {
    cyan: 'border-cyan-400/20 bg-cyan-500/[0.04]',
    amber: 'border-amber-300/25 bg-amber-400/[0.05]',
    emerald: 'border-emerald-300/20 bg-emerald-400/[0.04]',
    slate: 'border-white/10 bg-white/[0.025]',
  };
  return (
    <section className={`rounded-2xl border p-3.5 ${toneClass[tone]}`}>
      <h3 className="flex items-center gap-2 text-[11px] font-bold tracking-[0.12em] text-slate-200 uppercase">
        {icon}
        <span dir="auto">{title}</span>
      </h3>
      <div className="mt-2">{children}</div>
    </section>
  );
}

export function AnswerPanel({ answer, t, busy, onFollowUp }: AnswerPanelProps) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(answerAsText(answer));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section
      data-testid="coach-answer"
      data-source={answer.source}
      data-confidence={answer.confidence}
      data-state-fields={answer.state?.fields
        .map((field) => `${field.key}=${field.value} [${Math.round(field.confidence * 100)}% ${field.source}]`)
        .join('; ') || ''}
      data-state-changes={answer.changes?.length || 0}
      data-decision={answer.decision?.ruleIds.join(',') || 'none'}
      dir="auto"
      className="flex flex-col gap-3"
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-2.5 py-1 text-[10px] font-bold tracking-[0.12em] text-cyan-100 uppercase">
            <Bot className="h-3.5 w-3.5" />
            <span dir="auto">
              {t(
                answer.source === 'multimodal'
                  ? 'answer.multimodal'
                  : answer.source === 'live'
                    ? 'answer.live'
                    : 'answer.local',
              )}
            </span>
          </span>
          {answer.multimodal && (
            <span
              data-testid="answer-model"
              className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10px] font-semibold text-slate-300"
            >
              {answer.multimodal.provider}/{answer.multimodal.model} · {answer.multimodal.elapsedMs}ms
            </span>
          )}
          <span
            data-testid="answer-confidence"
            className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold ${
              answer.confidence === 'high'
                ? 'border-emerald-300/30 bg-emerald-400/10 text-emerald-100'
                : answer.confidence === 'medium'
                  ? 'border-amber-300/30 bg-amber-400/10 text-amber-100'
                  : 'border-rose-300/30 bg-rose-400/10 text-rose-100'
            }`}
          >
            {t(`answer.confidence.${answer.confidence}`)}
          </span>
          <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10px] font-semibold text-slate-300">
            {answer.gameName || t('game.unknown')}
          </span>
        </div>
        <button
          type="button"
          data-testid="copy-guide"
          disabled={busy}
          onClick={() => void copy()}
          className="titanium-btn inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[10.5px] font-semibold text-slate-100 disabled:opacity-40"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
          <span dir="auto">{copied ? t('answer.copied') : t('answer.copy')}</span>
        </button>
      </header>

      <Section title={t('answer.whatISee')} icon={<Eye className="h-3.5 w-3.5 text-cyan-300" />}>
        <ul className="flex flex-col gap-1.5">
          {answer.whatISee.map((line) => (
            <li key={line} dir="auto" className="text-[12px] leading-relaxed text-slate-200">
              · {line}
            </li>
          ))}
        </ul>
      </Section>

      {answer.analysis && answer.analysis.inferences.length > 0 && (
        <Section title={t('answer.inferences')} icon={<Lightbulb className="h-3.5 w-3.5 text-amber-300" />} tone="slate">
          <ul className="flex flex-col gap-1.5">
            {answer.analysis.inferences.map((entry) => (
              <li key={`${entry.claim}-${entry.basis}`} dir="auto" className="text-[11.5px] leading-relaxed text-slate-300">
                · {entry.claim}
                {entry.basis ? ` — ${entry.basis}` : ''} ({Math.round(entry.confidence * 100)}%)
              </li>
            ))}
          </ul>
        </Section>
      )}

      {answer.analysis &&
        (answer.analysis.teaching.concept || answer.analysis.teaching.explanation || answer.analysis.teaching.drill) && (
          <Section title={t('answer.teaching')} icon={<Lightbulb className="h-3.5 w-3.5 text-cyan-300" />} tone="cyan">
            {answer.analysis.teaching.concept && (
              <p dir="auto" className="text-[12px] font-semibold text-white">{answer.analysis.teaching.concept}</p>
            )}
            {answer.analysis.teaching.explanation && (
              <p dir="auto" className="mt-1 text-[12px] leading-relaxed text-slate-100">{answer.analysis.teaching.explanation}</p>
            )}
            {answer.analysis.teaching.drill && (
              <p dir="auto" className="mt-1.5 text-[11.5px] leading-relaxed text-cyan-100">{answer.analysis.teaching.drill}</p>
            )}
          </Section>
        )}

      <Section title={t('answer.situation')} icon={<Target className="h-3.5 w-3.5 text-cyan-300" />}>
        <p dir="auto" className="text-[12.5px] leading-relaxed text-slate-100">{answer.currentSituation}</p>
      </Section>

      <Section title={t('answer.objective')} icon={<Target className="h-3.5 w-3.5 text-amber-300" />} tone="amber">
        <p dir="auto" className="text-[12.5px] leading-relaxed text-slate-100">{answer.objective}</p>
      </Section>

      <Section title={t('answer.problem')} icon={<AlertCircle className="h-3.5 w-3.5 text-amber-300" />} tone="amber">
        <p data-testid="answer-problem" dir="auto" className="text-[12.5px] leading-relaxed text-slate-100">{answer.problem}</p>
      </Section>

      <Section title={t('answer.action')} icon={<Wrench className="h-3.5 w-3.5 text-emerald-300" />} tone="emerald">
        <p data-testid="answer-action" dir="auto" className="text-[13px] leading-relaxed font-semibold text-white">{answer.recommendedAction}</p>
      </Section>

      <Section title={t('answer.steps')} icon={<ListChecks className="h-3.5 w-3.5 text-cyan-300" />}>
        <ol className="flex flex-col gap-2">
          {answer.steps.map((step, index) => (
            <li key={`${index}-${step}`} data-testid="answer-step" className="flex items-start gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-lg bg-cyan-400/15 text-[10px] font-bold text-cyan-200">
                {index + 1}
              </span>
              <span dir="auto" className="min-w-0 text-[12px] leading-relaxed text-slate-100">{step}</span>
            </li>
          ))}
        </ol>
      </Section>

      <Section title={t('answer.warnings')} icon={<AlertCircle className="h-3.5 w-3.5 text-amber-300" />} tone="amber">
        <ul className="flex flex-col gap-1.5">
          {answer.warnings.map((warning) => (
            <li key={warning} dir="auto" className="text-[12px] leading-relaxed text-amber-50">
              · {warning}
            </li>
          ))}
        </ul>
      </Section>

      <Section title={t('answer.alternative')} icon={<ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />}>
        <p dir="auto" className="text-[12px] leading-relaxed text-slate-100">{answer.alternative}</p>
      </Section>

      {answer.uncertainties.length > 0 && (
        <Section title={t('answer.uncertainties')} icon={<AlertCircle className="h-3.5 w-3.5 text-slate-300" />} tone="slate">
          <ul className="flex flex-col gap-1.5">
            {answer.uncertainties.map((line) => (
              <li key={line} dir="auto" className="text-[11.5px] leading-relaxed text-slate-300">
                · {line}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {answer.sources.length > 0 && (
        <Section title={t('answer.sources')} icon={<ExternalLink className="h-3.5 w-3.5 text-cyan-300" />} tone="slate">
          <ul className="flex flex-col gap-1.5">
            {answer.sources.map((source) => (
              <li key={source.url} className="flex flex-wrap items-center gap-2">
                <a
                  href={source.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  dir="auto"
                  className="inline-flex min-w-0 items-center gap-1.5 break-all text-[11.5px] text-cyan-200 underline decoration-cyan-400/40 underline-offset-2 hover:text-cyan-100"
                >
                  <ExternalLink className="h-3 w-3 shrink-0" />
                  {source.title}
                </a>
                {source.provider && (
                  <span className="rounded-md border border-white/10 bg-white/[0.03] px-1.5 py-0.5 text-[9.5px] font-semibold text-slate-400">
                    {source.provider}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {answer.followUps.length > 0 && (
        <Section title={t('answer.followUps')} icon={<Bot className="h-3.5 w-3.5 text-cyan-300" />} tone="slate">
          <div className="flex flex-wrap gap-1.5">
            {answer.followUps.map((question) => (
              <button
                key={question}
                type="button"
                data-testid="follow-up-chip"
                disabled={busy}
                onClick={() => onFollowUp(question)}
                dir="auto"
                className="rounded-full border border-cyan-400/25 bg-cyan-500/[0.08] px-3 py-1.5 text-[11px] font-semibold text-cyan-100 transition-colors hover:bg-cyan-500/20 disabled:opacity-40"
              >
                {question}
              </button>
            ))}
          </div>
        </Section>
      )}
    </section>
  );
}
