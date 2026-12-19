import type {
  PracticeFeedbackEntry,
  PracticeJudgement,
  SequenceEvent,
  TrainerMode,
} from '../types/trainer';

interface CalloutBadgeProps {
  activeEvents: SequenceEvent[];
  currentTimeMs: number;
  mode: TrainerMode;
  practiceFeedback: PracticeFeedbackEntry | null;
  hidden?: boolean;
}

function getJudgementStyle(judgement: PracticeJudgement): {
  dotColor: string;
  badgeClass: string;
  label: string;
} {
  switch (judgement) {
    case 'perfect':
      return {
        dotColor: '#34d399',
        badgeClass: 'border-emerald-400/50 text-emerald-200',
        label: 'PERFECT',
      };
    case 'good':
      return {
        dotColor: '#38bdf8',
        badgeClass: 'border-sky-400/50 text-sky-200',
        label: 'GOOD',
      };
    case 'early':
      return {
        dotColor: '#fbbf24',
        badgeClass: 'border-amber-400/50 text-amber-200',
        label: 'TOO EARLY',
      };
    case 'late':
      return {
        dotColor: '#fb923c',
        badgeClass: 'border-orange-400/60 text-orange-200',
        label: 'TOO LATE',
      };
    case 'wrong':
      return {
        dotColor: '#f43f5e',
        badgeClass: 'border-rose-400/60 text-rose-200',
        label: 'WRONG BUTTON',
      };
    case 'missed':
      return {
        dotColor: '#f43f5e',
        badgeClass: 'border-rose-400/60 text-rose-200',
        label: 'MISSED',
      };
  }
}

const TRIGGER_IDS = new Set([
  'BTN_L2',
  'BTN_R2',
  'BTN_LT',
  'BTN_RT',
  'BTN_L1',
  'BTN_R1',
  'BTN_LB',
  'BTN_RB',
]);

function formatHold(ms: number): string {
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${Math.round(ms)}ms`;
}

/**
 * Live instructional callout: names the button, its hold duration and a progress
 * ring / trigger pressure bar so a beginner can read exactly what to press, in
 * what order, for how long, and how deep a trigger travels.
 */
export function CalloutBadge({
  activeEvents,
  currentTimeMs,
  mode,
  practiceFeedback,
  hidden = false,
}: CalloutBadgeProps) {
  const showPracticeFeedback = mode === 'practice' && practiceFeedback !== null;
  const primary = activeEvents[0];
  const secondaryCount = activeEvents.length - 1;
  const isVisible = !hidden && (showPracticeFeedback || activeEvents.length > 0);

  const feedbackStyle = practiceFeedback
    ? getJudgementStyle(practiceFeedback.judgement)
    : null;

  const holdMs = primary ? Math.max(1, primary.end_ms - primary.start_ms) : 0;
  const elapsedMs = primary
    ? Math.min(holdMs, Math.max(0, currentTimeMs - primary.start_ms))
    : 0;
  const progress = holdMs > 0 ? elapsedMs / holdMs : 0;
  const isHold = holdMs > 450;
  const isTrigger = primary ? TRIGGER_IDS.has(primary.target_mesh) : false;
  const actionWord = isTrigger ? 'PRESS' : isHold ? 'HOLD' : 'TAP';

  const ringR = 17;
  const circumference = 2 * Math.PI * ringR;

  return (
    <div
      aria-live="polite"
      data-testid="callout-badge"
      data-active={isVisible ? 'true' : 'false'}
      data-judgement={showPracticeFeedback ? practiceFeedback?.judgement : ''}
      className={`absolute top-[72px] sm:top-[82px] inset-x-0 z-20 flex justify-center px-3 pointer-events-none transition-all duration-200 ease-out ${
        isVisible
          ? 'opacity-100 translate-y-0 scale-100'
          : 'opacity-0 -translate-y-2 scale-95'
      }`}
    >
      {showPracticeFeedback && practiceFeedback && feedbackStyle ? (
        <div
          className={`vision-glass rounded-2xl px-4 py-2.5 max-w-[min(780px,94vw)] flex items-center gap-3 border ${feedbackStyle.badgeClass}`}
        >
          <span
            className="w-2.5 h-2.5 rounded-full shrink-0"
            style={{
              backgroundColor: feedbackStyle.dotColor,
              boxShadow: `0 0 10px ${feedbackStyle.dotColor}88`,
            }}
            aria-hidden="true"
          />
          <span className="text-xs sm:text-sm font-semibold text-white whitespace-nowrap">
            {practiceFeedback.message}
          </span>
          {practiceFeedback.expectedLabel &&
            practiceFeedback.judgement !== 'missed' && (
              <>
                <span className="hidden sm:inline text-slate-500 shrink-0" aria-hidden="true">
                  ·
                </span>
                <span className="hidden sm:inline text-xs text-slate-300 truncate max-w-[300px]">
                  {practiceFeedback.expectedLabel}
                </span>
              </>
            )}
        </div>
      ) : (
        primary && (
          <div className="vision-glass rounded-2xl px-3.5 sm:px-4 py-2 max-w-[min(820px,95vw)] flex items-center gap-3">
            {/* Hold-progress ring, tinted by the active button colour */}
            <span className="relative flex h-11 w-11 shrink-0 items-center justify-center">
              <svg
                viewBox="0 0 40 40"
                className="absolute inset-0 h-full w-full -rotate-90"
                aria-hidden="true"
              >
                <circle
                  cx="20"
                  cy="20"
                  r={ringR}
                  fill="none"
                  stroke="rgba(255,255,255,0.14)"
                  strokeWidth="3"
                />
                <circle
                  cx="20"
                  cy="20"
                  r={ringR}
                  fill="none"
                  stroke={primary.color}
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={circumference * (1 - progress)}
                  style={{ filter: `drop-shadow(0 0 4px ${primary.color}88)` }}
                />
              </svg>
              <span
                className="font-mono-tabular text-[10px] font-bold"
                style={{ color: primary.color }}
              >
                {Math.round(progress * 100)}
              </span>
            </span>

            <div className="min-w-0 flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span
                  className="rounded-md px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.12em]"
                  style={{
                    color: primary.color,
                    background: `${primary.color}1f`,
                    border: `1px solid ${primary.color}44`,
                  }}
                >
                  {actionWord}
                </span>
                <span className="text-xs sm:text-sm font-semibold text-white whitespace-nowrap">
                  {primary.label.replace(/\s*\(.*\)$/, '')}
                </span>
                <span className="font-mono-tabular text-[10px] text-slate-400 shrink-0">
                  {formatHold(holdMs)}
                </span>
                {secondaryCount > 0 && (
                  <span className="text-[10px] text-slate-400 shrink-0">
                    +{secondaryCount}
                  </span>
                )}
              </div>

              {primary.description && isTrigger && (
                <p className="text-[10px] sm:text-[11px] text-slate-300/85 truncate max-w-[54vw] sm:max-w-[430px]">
                  {primary.description}
                </p>
              )}

              {/* Trigger pressure depth */}
              {isTrigger && (
                <div className="flex items-center gap-2">
                  <span className="text-[9px] uppercase tracking-[0.14em] text-slate-500">
                    Pressure
                  </span>
                  <span className="relative h-1.5 w-24 sm:w-32 overflow-hidden rounded-full bg-white/10">
                    <span
                      className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-100"
                      style={{
                        width: `${Math.round(progress * 100)}%`,
                        background: `linear-gradient(90deg, ${primary.color}99, ${primary.color})`,
                      }}
                    />
                    <span
                      className="absolute inset-y-0 w-px bg-white/60"
                      style={{ left: '55%' }}
                      aria-hidden="true"
                    />
                  </span>
                  <span className="text-[9px] text-slate-500">
                    {progress < 0.55 ? 'half-press' : 'full press'}
                  </span>
                </div>
              )}
            </div>
          </div>
        )
      )}
    </div>
  );
}
