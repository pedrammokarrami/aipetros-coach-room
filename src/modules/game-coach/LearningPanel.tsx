/**
 * The learning surface: what this game's HUD usually means, the controls
 * table of its family, the checklist to read first, and real video guides
 * (embedded when the live coach returned a YouTube URL, otherwise a search
 * link). A game that is not confirmed is labelled as a genre reference.
 */
import { useEffect, useState } from 'react';
import {
  BookOpen,
  ExternalLink,
  Film,
  Gamepad2,
  Layers,
  ListChecks,
  Play,
  Search,
  ShieldCheck,
  Target,
} from 'lucide-react';
import type { Translator } from '../coach-academy/strings';
import type { LearningPlanView } from './types';

interface LearningPanelProps {
  learning: LearningPlanView;
  t: Translator;
}

export function LearningPanel({ learning, t }: LearningPanelProps) {
  const [activeVideo, setActiveVideo] = useState(0);
  const videosKey = learning.videos.map((video) => video.id).join(',');
  useEffect(() => {
    setActiveVideo(0);
  }, [videosKey]);

  const video = learning.videos[Math.min(activeVideo, Math.max(0, learning.videos.length - 1))] || null;

  return (
    <section
      data-testid="learning-panel"
      data-known={learning.gameKnown ? 'true' : 'false'}
      dir="auto"
      className="flex flex-col gap-3"
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-2.5 py-1 text-[10px] font-bold tracking-[0.12em] text-cyan-100 uppercase">
          <BookOpen className="h-3.5 w-3.5" />
          <span dir="auto">{t('learning.title')}</span>
        </span>
        {learning.platforms.length > 0 && (
          <span className="flex flex-wrap items-center gap-1.5">
            <Layers className="h-3.5 w-3.5 text-slate-400" />
            {learning.platforms.map((platform) => (
              <span
                key={platform}
                dir="ltr"
                className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[9.5px] font-bold tracking-wide text-slate-300 uppercase"
              >
                {platform}
              </span>
            ))}
          </span>
        )}
      </header>

      {!learning.gameKnown && (
        <p className="rounded-2xl border border-amber-300/25 bg-amber-400/[0.06] px-3 py-2 text-[11.5px] leading-relaxed text-amber-100">
          {t('learning.gameUnknown')}
        </p>
      )}

      <section className="rounded-2xl border border-white/10 bg-white/[0.025] p-3.5">
        <h3 className="flex items-center gap-2 text-[11px] font-bold tracking-[0.12em] text-slate-200 uppercase">
          <ShieldCheck className="h-3.5 w-3.5" style={{ color: learning.accent }} />
          <span dir="auto">{learning.gameName || t('learning.unverified')} · {t('learning.reference')}</span>
        </h3>
        <p dir="auto" className="mt-2 text-[12px] leading-relaxed text-slate-200">{learning.description}</p>
        <p dir="auto" className="mt-2 text-[11px] leading-relaxed text-slate-400">{learning.hudProfile}</p>
      </section>

      {learning.objectiveVocabulary.length > 0 && (
        <section className="rounded-2xl border border-white/10 bg-white/[0.025] p-3.5">
          <h3 className="flex items-center gap-2 text-[11px] font-bold tracking-[0.12em] text-slate-200 uppercase">
            <Target className="h-3.5 w-3.5" style={{ color: learning.accent }} />
            <span dir="auto">{t('learning.objectiveWords')}</span>
          </h3>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {learning.objectiveVocabulary.map((word) => (
              <span
                key={word}
                dir="auto"
                className="rounded-full border px-2.5 py-1 text-[10.5px] font-semibold text-slate-100"
                style={{
                  borderColor: `${learning.accent}55`,
                  backgroundColor: `${learning.accent}18`,
                }}
              >
                {word}
              </span>
            ))}
          </div>
        </section>
      )}

      {learning.beginnerSteps.length > 0 && (
        <section className="rounded-2xl border border-white/10 bg-white/[0.025] p-3.5">
          <h3 className="flex items-center gap-2 text-[11px] font-bold tracking-[0.12em] text-slate-200 uppercase">
            <ListChecks className="h-3.5 w-3.5" style={{ color: learning.accent }} />
            <span dir="auto">{t('learning.checklist')}</span>
          </h3>
          <ol className="mt-2 flex flex-col gap-2">
            {learning.beginnerSteps.map((step, index) => (
              <li key={`${index}-${step.title}`} className="flex items-start gap-2.5">
                <span
                  className="flex h-5 w-5 shrink-0 items-center justify-center rounded-lg text-[10px] font-bold"
                  style={{ backgroundColor: `${learning.accent}22`, color: learning.accent }}
                >
                  {index + 1}
                </span>
                <span dir="auto" className="min-w-0 text-[12px] leading-relaxed text-slate-100">{step.title}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section className="rounded-2xl border border-white/10 bg-white/[0.025] p-3.5">
        <h3 className="flex items-center gap-2 text-[11px] font-bold tracking-[0.12em] text-slate-200 uppercase">
          <Gamepad2 className="h-3.5 w-3.5" style={{ color: learning.accent }} />
          <span dir="auto">{t('learning.controls')}</span>
        </h3>
        <div className="mt-2 overflow-x-auto rounded-xl border border-white/8">
          <table className="w-full min-w-[520px] border-collapse text-start text-[11.5px]">
            <thead>
              <tr className="bg-white/[0.04] text-[10px] font-bold tracking-[0.08em] text-slate-400 uppercase">
                <th className="px-3 py-2 text-start">{t('controls.action')}</th>
                <th className="px-3 py-2 text-start">{t('controls.keyboard')}</th>
                <th className="px-3 py-2 text-start">{t('controls.gamepad')}</th>
                <th className="px-3 py-2 text-start">{t('controls.touch')}</th>
              </tr>
            </thead>
            <tbody>
              {learning.controls.map((row, index) => (
                <tr key={`${row.action}-${index}`} className="border-t border-white/6 odd:bg-white/[0.015]">
                  <td dir="auto" className="px-3 py-2 font-semibold text-slate-100">{row.action}</td>
                  <td dir="ltr" className="px-3 py-2 font-mono text-[11px] text-slate-300">{row.keyboard}</td>
                  <td dir="ltr" className="px-3 py-2 font-mono text-[11px] text-slate-300">{row.gamepad}</td>
                  <td dir="ltr" className="px-3 py-2 font-mono text-[11px] text-slate-300">{row.touch}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-2xl border border-white/10 bg-white/[0.025] p-3.5">
        <h3 className="flex items-center gap-2 text-[11px] font-bold tracking-[0.12em] text-slate-200 uppercase">
          <Film className="h-3.5 w-3.5" style={{ color: learning.accent }} />
          <span dir="auto">{t('learning.videos')}</span>
        </h3>
        {learning.videos.length > 0 && video ? (
          <div className="mt-2 flex flex-col gap-2">
            <div
              data-testid="video-guide-embed"
              className="relative w-full overflow-hidden rounded-xl border border-white/10 bg-black"
              style={{ aspectRatio: '16 / 9' }}
            >
              <iframe
                title={video.title}
                src={`${video.embedUrl}?rel=0&modestbranding=1`}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
                className="h-full w-full border-0"
              />
            </div>
            <p dir="auto" className="text-[11px] font-semibold text-slate-200">{video.title}</p>
            <div className="flex flex-wrap gap-1.5">
              {learning.videos.map((entry, index) => (
                <button
                  key={entry.id}
                  type="button"
                  data-testid="video-guide-option"
                  aria-pressed={index === activeVideo}
                  onClick={() => setActiveVideo(index)}
                  dir="auto"
                  className={`inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10.5px] font-semibold transition-colors ${
                    index === activeVideo
                      ? 'border-cyan-300/45 bg-cyan-400/15 text-cyan-50'
                      : 'border-white/12 bg-white/[0.03] text-slate-300 hover:text-white'
                  }`}
                >
                  <Play className="h-3 w-3 shrink-0" />
                  <span className="truncate">{entry.title}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <p dir="auto" className="mt-2 text-[11.5px] leading-relaxed text-slate-400">
            {t('learning.videosEmpty')}
          </p>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <a
            data-testid="video-search-link"
            href={learning.videoSearchUrl}
            target="_blank"
            rel="noreferrer noopener"
            className="titanium-btn inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[11px] font-semibold text-slate-100"
          >
            <Film className="h-3.5 w-3.5" />
            <span dir="auto">{t('learning.openYouTube')}</span>
            <ExternalLink className="h-3 w-3" />
          </a>
          <a
            data-testid="image-search-link"
            href={learning.imageSearchUrl}
            target="_blank"
            rel="noreferrer noopener"
            className="titanium-btn inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[11px] font-semibold text-slate-100"
          >
            <Search className="h-3.5 w-3.5" />
            <span dir="auto">{t('learning.openImages')}</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </section>

      {learning.sources.length > 0 && (
        <section className="rounded-2xl border border-white/10 bg-white/[0.025] p-3.5">
          <h3 className="flex items-center gap-2 text-[11px] font-bold tracking-[0.12em] text-slate-200 uppercase">
            <ShieldCheck className="h-3.5 w-3.5" style={{ color: learning.accent }} />
            <span dir="auto">{t('learning.sources')}</span>
          </h3>
          <ul className="mt-2 flex flex-col gap-1.5">
            {learning.sources.map((source) => (
              <li key={source.url}>
                <a
                  href={source.url}
                  target={source.url.startsWith('/') ? undefined : '_blank'}
                  rel="noreferrer noopener"
                  dir="auto"
                  className="inline-flex items-center gap-1.5 break-all text-[11.5px] text-cyan-200 underline decoration-cyan-400/40 underline-offset-2 hover:text-cyan-100"
                >
                  <ExternalLink className="h-3 w-3 shrink-0" />
                  {source.title}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </section>
  );
}
