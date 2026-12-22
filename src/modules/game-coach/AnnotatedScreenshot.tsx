/**
 * The screenshot surface: the original image and the annotated image are two
 * separate views of the same original file. Every marker is positioned with
 * percentages of the original image, so it stays on the same pixel in every
 * viewport and in the exported PNG.
 */
import { useState } from 'react';
import {
  AlertCircle,
  Camera,
  Download,
  Eye,
  FileText,
  Image as ImageIcon,
  ScanLine,
} from 'lucide-react';
import type { Translator } from '../coach-academy/strings';
import type { Annotation, ScreenshotRead } from './types';

interface AnnotatedScreenshotProps {
  read: ScreenshotRead;
  annotations: Annotation[];
  language: string;
  t: Translator;
  busy?: boolean;
  onDownloadPng: () => void;
  onDownloadReport: () => void;
}

function routeAngle(annotation: Annotation, aspect: number): number {
  if (!annotation.point || !annotation.to) return 0;
  const dx = (annotation.to.x - annotation.point.x) * (aspect || 1);
  const dy = annotation.to.y - annotation.point.y;
  return (Math.atan2(dy, dx) * 180) / Math.PI;
}

export function AnnotatedScreenshot({
  read,
  annotations,
  language,
  t,
  busy,
  onDownloadPng,
  onDownloadReport,
}: AnnotatedScreenshotProps) {
  const [view, setView] = useState<'analyzed' | 'original'>('analyzed');
  const boxes = annotations.filter((annotation) => annotation.box);
  const routes = annotations.filter((annotation) => annotation.point && annotation.to);

  return (
    <section
      data-testid="screenshot-surface"
      data-view={view}
      dir="ltr"
      className="flex flex-col gap-3 rounded-3xl border border-white/10 bg-[#070c15]/92 p-3 sm:p-4"
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-2.5 py-1 text-[10px] font-bold tracking-[0.12em] text-cyan-100 uppercase">
            <Camera className="h-3.5 w-3.5" />
            <span dir="auto">{read.readable ? t('screenshot.read') : t('screenshot.unreadable')}</span>
          </span>
        </div>
        <div
          role="group"
          className="flex shrink-0 rounded-full border border-white/12 bg-white/[0.04] p-1"
        >
          <button
            type="button"
            data-testid="view-original"
            aria-pressed={view === 'original'}
            onClick={() => setView('original')}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold transition-colors ${
              view === 'original' ? 'bg-white/15 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <ImageIcon className="h-3.5 w-3.5" />
            <span dir="auto">{t('screenshot.original')}</span>
          </button>
          <button
            type="button"
            data-testid="view-annotated"
            aria-pressed={view === 'analyzed'}
            onClick={() => setView('analyzed')}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold transition-colors ${
              view === 'analyzed' ? 'bg-cyan-400/20 text-cyan-50' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <ScanLine className="h-3.5 w-3.5" />
            <span dir="auto">{t('screenshot.annotated')}</span>
          </button>
        </div>
      </header>

      {read.readable && read.width > 0 && read.height > 0 ? (
        <div
          data-testid="screenshot-frame"
          className="relative mx-auto w-full overflow-hidden rounded-2xl border border-white/12 bg-black"
          style={{ aspectRatio: `${read.width} / ${read.height}` }}
        >
          <img
            data-testid="screenshot-image"
            src={read.previewUrl}
            alt={read.name}
            className="block h-full w-full object-contain"
          />
          {view === 'analyzed' && annotations.length > 0 && (
            <div
              data-testid="screenshot-overlay"
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
            >
              <svg
                className="absolute inset-0 h-full w-full"
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
              >
                {boxes.map((annotation) =>
                  annotation.box ? (
                    <rect
                      key={`rect-${annotation.id}`}
                      x={annotation.box.x * 100}
                      y={annotation.box.y * 100}
                      width={annotation.box.w * 100}
                      height={annotation.box.h * 100}
                      rx={1}
                      fill={`${annotation.color}22`}
                      stroke={annotation.color}
                      strokeWidth={2}
                      strokeDasharray={annotation.dashed ? '4 3' : undefined}
                      vectorEffect="non-scaling-stroke"
                    />
                  ) : null,
                )}
                {routes.map((annotation) =>
                  annotation.point && annotation.to ? (
                    <line
                      key={`line-${annotation.id}`}
                      x1={annotation.point.x * 100}
                      y1={annotation.point.y * 100}
                      x2={annotation.to.x * 100}
                      y2={annotation.to.y * 100}
                      stroke={annotation.color}
                      strokeWidth={2}
                      strokeDasharray="5 4"
                      vectorEffect="non-scaling-stroke"
                    />
                  ) : null,
                )}
              </svg>
              {boxes.map((annotation) =>
                annotation.box ? (
                  <span
                    key={`badge-${annotation.id}`}
                    data-testid="annotation-marker"
                    data-kind={annotation.kind}
                    className="absolute flex h-5 w-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-[10px] font-extrabold text-[#03050a] shadow-[0_2px_10px_rgba(0,0,0,0.5)]"
                    style={{
                      left: `${annotation.box.x * 100}%`,
                      top: `${annotation.box.y * 100}%`,
                      backgroundColor: annotation.color,
                    }}
                  >
                    {annotation.number}
                  </span>
                ) : null,
              )}
              {boxes.map((annotation) =>
                annotation.box ? (
                  <span
                    key={`label-${annotation.id}`}
                    dir="auto"
                    className="absolute max-w-[58%] truncate rounded-md border bg-[#03070e]/90 px-1.5 py-0.5 text-[9.5px] font-bold text-slate-100 shadow-lg backdrop-blur-sm"
                    style={{
                      left: `${Math.min(92, Math.max(1, annotation.box.x * 100))}%`,
                      top:
                        annotation.box.y < 0.12
                          ? `${Math.min(94, (annotation.box.y + annotation.box.h) * 100 + 1)}%`
                          : `${Math.max(1, annotation.box.y * 100 - 4)}%`,
                      borderColor: `${annotation.color}99`,
                    }}
                  >
                    {annotation.number}. {annotation.label}
                  </span>
                ) : null,
              )}
              {routes.map((annotation) =>
                annotation.point && annotation.to ? (
                  <span
                    key={`head-${annotation.id}`}
                    className="absolute h-0 w-0"
                    style={{
                      left: `${annotation.to.x * 100}%`,
                      top: `${annotation.to.y * 100}%`,
                      transform: `translate(-50%, -50%) rotate(${routeAngle(annotation, read.aspect)}deg)`,
                    }}
                  >
                    <span
                      className="block h-0 w-0"
                      style={{
                        borderTop: '5px solid transparent',
                        borderBottom: '5px solid transparent',
                        borderLeft: `10px solid ${annotation.color}`,
                        transform: 'translateX(-4px)',
                      }}
                    />
                  </span>
                ) : null,
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="flex min-h-[180px] flex-col items-center justify-center gap-2 rounded-2xl border border-white/10 bg-black/40 p-6 text-center">
          <AlertCircle className="h-6 w-6 text-amber-300" />
          <p dir="auto" className="text-[12px] leading-relaxed text-slate-300">
            {read.facts[0] || t('screenshot.unreadable')}
          </p>
        </div>
      )}

      <p dir="auto" className="text-[10.5px] leading-relaxed text-slate-400">
        {t(view === 'original' ? 'screenshot.originalNote' : 'screenshot.annotatedNote')}
      </p>
      {view === 'analyzed' && annotations.length === 0 && (
        <p dir="auto" className="rounded-xl border border-amber-300/20 bg-amber-400/[0.06] px-3 py-2 text-[11px] text-amber-100">
          {t('screenshot.noMarkers')}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          data-testid="download-annotated"
          disabled={busy || !read.readable}
          onClick={onDownloadPng}
          className="titanium-btn inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[11.5px] font-semibold text-slate-100 disabled:opacity-40"
        >
          <Download className="h-3.5 w-3.5" />
          <span dir="auto">{busy ? t('screenshot.downloading') : t('screenshot.downloadPng')}</span>
        </button>
        <button
          type="button"
          data-testid="download-report"
          disabled={busy}
          onClick={onDownloadReport}
          className="titanium-btn inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[11.5px] font-semibold text-slate-100 disabled:opacity-40"
        >
          <FileText className="h-3.5 w-3.5" />
          <span dir="auto">{t('screenshot.downloadReport')}</span>
        </button>
      </div>

      <details className="rounded-2xl border border-white/10 bg-white/[0.02] px-3 py-2" open={annotations.length > 0 && annotations.length <= 4}>
        <summary className="flex cursor-pointer items-center gap-2 text-[11.5px] font-semibold text-slate-200">
          <Eye className="h-3.5 w-3.5 text-cyan-300" />
          <span dir="auto">{t('screenshot.markers')} · {annotations.length}</span>
        </summary>
        {annotations.length > 0 ? (
          <ol className="mt-2 flex flex-col gap-1.5">
            {annotations.map((annotation) => (
              <li key={annotation.id} className="flex items-start gap-2 text-[11px]">
                <span
                  className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] font-bold text-[#03050a]"
                  style={{ backgroundColor: annotation.color }}
                >
                  {annotation.number}
                </span>
                <span className="min-w-0">
                  <span dir="auto" className="font-semibold text-slate-100">{annotation.label}</span>
                  <span dir="auto" className="block leading-relaxed text-slate-400">{annotation.detail}</span>
                  <span className="mt-0.5 inline-flex items-center gap-1 rounded-md border border-white/10 px-1.5 py-0.5 text-[9.5px] font-semibold text-slate-400">
                    {t('screenshot.evidence')}: {annotation.evidence} · {Math.round(annotation.confidence * 100)}%
                  </span>
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p dir="auto" className="mt-2 text-[11px] text-slate-400">{t('screenshot.noMarkers')}</p>
        )}
      </details>

      <details className="rounded-2xl border border-white/10 bg-white/[0.02] px-3 py-2">
        <summary className="flex cursor-pointer items-center gap-2 text-[11.5px] font-semibold text-slate-200">
          <ScanLine className="h-3.5 w-3.5 text-cyan-300" />
          <span dir="auto">
            {t('screenshot.ocrTitle')} · {read.ocr.lines.length} {t('screenshot.ocrLines')}
          </span>
        </summary>
        {read.ocr.lines.length > 0 ? (
          <ul className="mt-2 flex flex-col gap-1">
            {read.ocr.lines.map((line) => (
              <li
                key={line.id}
                dir="auto"
                className="flex items-center justify-between gap-2 rounded-lg border border-white/8 bg-black/25 px-2.5 py-1.5 text-[11px] text-slate-200"
              >
                <span className="min-w-0 break-words">{line.text}</span>
                <span className="shrink-0 rounded-md bg-cyan-400/10 px-1.5 py-0.5 text-[9.5px] font-semibold text-cyan-200">
                  {Math.round(line.confidence * 100)}%
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p dir="auto" className="mt-2 text-[11px] leading-relaxed text-slate-400">
            {read.ocr.status === 'unavailable'
              ? `${t('screenshot.ocrUnavailable')} ${read.ocr.error || ''}`.trim()
              : t('screenshot.ocrEmpty')}
          </p>
        )}
      </details>

      <details className="rounded-2xl border border-white/10 bg-white/[0.02] px-3 py-2" open>
        <summary className="flex cursor-pointer items-center gap-2 text-[11.5px] font-semibold text-slate-200">
          <Eye className="h-3.5 w-3.5 text-cyan-300" />
          <span dir="auto">{t('screenshot.facts')}</span>
        </summary>
        <ul className="mt-2 flex flex-col gap-1">
          {read.facts.map((fact, index) => (
            <li key={`${index}-${fact}`} dir="auto" className="text-[11px] leading-relaxed text-slate-300">
              · {fact}
            </li>
          ))}
        </ul>
      </details>
      <span className="sr-only">{language}</span>
    </section>
  );
}
