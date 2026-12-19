/**
 * The generated academy page — the live frontend the AI builds in the webview.
 *
 * Every genre template gets its own look and its own section order from the
 * vendored UIX engine's LayoutComposer (palette, typography, layout sections),
 * every word goes through the page translator (so the whole page speaks the
 * visitor's language) and the training carries the categories it belongs to.
 */
import type { ReactNode } from 'react';
import {
  BookOpen,
  Bot,
  Check,
  ExternalLink,
  Film,
  Gamepad2,
  GraduationCap,
  Image as ImageIcon,
  Languages,
  Layers,
  ListChecks,
  RotateCcw,
  ShieldCheck,
  Tag,
  Target,
} from 'lucide-react';
import type { TemplateKey } from './genre';
import type { AcademyModule, AcademyPlan } from './plan';
import type { Translator } from './strings';
import { languageName } from './language';

interface AcademyViewProps {
  plan: AcademyPlan;
  t: Translator;
  onNewRequest?: () => void;
}

/** A dictionary word is read through the live translator; fixed text stays as is. */
function textOf(t: Translator, value: string, key?: string): string {
  if (!key) return value;
  const translated = t(key);
  return translated && translated !== key ? translated : value;
}

type StepStyle = 'compact' | 'card' | 'line' | 'table';

interface GenreLook {
  card: string;
  hero: string;
  bodyFont: string;
  headingFont: string;
  bar: 'start' | 'top' | 'none';
  grid: string;
  step: StepStyle;
  center: boolean;
  heroTitle: string;
  sectionHeading: string;
}

/** One look per genre template, distinct in shape, type and density. */
const LOOKS: Record<TemplateKey, GenreLook> = {
  'fps-shooter': {
    card: 'rounded-lg border border-white/10 bg-[#0a0f16]/92',
    hero: 'rounded-lg',
    bodyFont: 'font-mono-tabular',
    headingFont: 'font-mono-tabular',
    bar: 'start',
    grid: 'grid gap-2 sm:grid-cols-2 xl:grid-cols-3',
    step: 'compact',
    center: false,
    heroTitle: 'mt-2 font-mono-tabular text-[20px] font-bold leading-tight tracking-wide text-white uppercase sm:text-[24px]',
    sectionHeading: 'text-[11px] font-bold tracking-[0.18em] text-slate-300 uppercase',
  },
  'sports-broadcast': {
    card: 'rounded-3xl border border-white/12 bg-[#0c1016]/92',
    hero: 'rounded-3xl',
    bodyFont: '',
    headingFont: '',
    bar: 'top',
    grid: 'flex flex-col gap-4',
    step: 'line',
    center: true,
    heroTitle: 'mt-3 text-[26px] font-extrabold leading-tight text-white sm:text-[36px]',
    sectionHeading: 'text-[13px] font-extrabold tracking-[0.06em] text-slate-200',
  },
  'tactical-strategy': {
    card: 'rounded-xl border border-white/10 bg-[#081018]/90',
    hero: 'rounded-xl',
    bodyFont: '',
    headingFont: '',
    bar: 'start',
    grid: 'grid gap-3 lg:grid-cols-2',
    step: 'card',
    center: false,
    heroTitle: 'mt-3 text-[22px] font-semibold leading-tight text-white sm:text-[28px]',
    sectionHeading: 'text-[13px] font-bold tracking-[0.1em] text-slate-200 uppercase',
  },
  'racing-telemetry': {
    card: 'rounded-xl border border-white/10 bg-[#0a0b0d]/94',
    hero: 'rounded-xl',
    bodyFont: 'font-mono-tabular',
    headingFont: 'font-mono-tabular',
    bar: 'top',
    grid: 'flex flex-col gap-2',
    step: 'table',
    center: false,
    heroTitle: 'mt-2 font-mono-tabular text-[24px] font-bold leading-tight text-white sm:text-[32px]',
    sectionHeading: 'font-mono-tabular text-[11px] font-bold tracking-[0.14em] text-slate-300 uppercase',
  },
  'cinematic-story': {
    card: 'rounded-[26px] border border-white/10 bg-[#0b0a0e]/92',
    hero: 'rounded-[30px]',
    bodyFont: 'font-display',
    headingFont: 'font-display',
    bar: 'none',
    grid: 'flex flex-col gap-3',
    step: 'line',
    center: true,
    heroTitle: 'font-display mt-4 text-[28px] font-medium italic leading-tight text-white sm:text-[40px]',
    sectionHeading: 'font-display text-[15px] font-semibold tracking-[0.04em] text-slate-200',
  },
  'rpg-codex': {
    card: 'rounded-2xl border border-white/12 bg-[#0e0a12]/94',
    hero: 'rounded-2xl',
    bodyFont: 'font-display',
    headingFont: 'font-display',
    bar: 'start',
    grid: 'grid gap-3 lg:grid-cols-2',
    step: 'card',
    center: false,
    heroTitle: 'font-display mt-3 text-[26px] font-semibold leading-tight text-white sm:text-[34px]',
    sectionHeading: 'font-display text-[13px] font-bold tracking-[0.12em] text-slate-200 uppercase',
  },
  'survival-manual': {
    card: 'rounded-md border border-dashed border-white/18 bg-[#0b0d0a]/94',
    hero: 'rounded-md',
    bodyFont: 'font-display',
    headingFont: 'font-display',
    bar: 'start',
    grid: 'flex flex-col gap-2',
    step: 'line',
    center: false,
    heroTitle: 'font-display mt-3 text-[24px] font-semibold leading-tight text-white sm:text-[30px]',
    sectionHeading: 'font-display text-[13px] font-bold tracking-[0.08em] text-slate-200 uppercase',
  },
  'simulation-dashboard': {
    card: 'rounded-md border border-white/10 bg-[#080c10]/95',
    hero: 'rounded-md',
    bodyFont: 'font-mono-tabular',
    headingFont: 'font-mono-tabular',
    bar: 'top',
    grid: 'grid gap-2 sm:grid-cols-2',
    step: 'table',
    center: false,
    heroTitle: 'mt-2 font-mono-tabular text-[22px] font-semibold leading-tight text-white sm:text-[28px]',
    sectionHeading: 'font-mono-tabular text-[11px] font-bold tracking-[0.12em] text-slate-300 uppercase',
  },
};

/** Provider genres (Steam's own words) are shown with the category words. */
const PROVIDER_GENRE_KEYS: Record<string, string> = {
  action: 'cat.action',
  shooter: 'cat.shooter',
  'first-person shooter': 'cat.shooter',
  sports: 'cat.sports',
  football: 'cat.football',
  soccer: 'cat.football',
  racing: 'cat.racing',
  driving: 'cat.driving',
  strategy: 'cat.strategy',
  tactics: 'cat.tactics',
  'role-playing': 'cat.rpg',
  'role-playing games': 'cat.rpg',
  rpg: 'cat.rpg',
  adventure: 'cat.adventure',
  story: 'cat.story',
  puzzle: 'cat.puzzle',
  simulation: 'cat.simulation',
  survival: 'cat.survival',
  indie: 'cat.indie',
  casual: 'cat.casual',
  'massively multiplayer': 'cat.mmo',
  fighting: 'cat.fighting',
  platformer: 'cat.platformer',
};

type SectionKind = 'modules' | 'controls' | 'resources';

function sectionKindOf(type: string): SectionKind | null {
  if (/controller-guide|keyboard-guide|control-interface/.test(type)) return 'controls';
  if (/video-player|video-guide/.test(type)) return 'resources';
  if (
    /step-by-step|instructions|aim-diagram|weapon-training|tactical-map|strategy-map|build-timeline|resource-chart|unit-cards|character-sheet|skill-tree|equipment-gallery|enemy-analysis|mission-card|player-cards|timeline|guide-text|crafting-diagram|resource-map|system-diagram|metric-panels|performance-chart|threat-analysis|telemetry-data|track-diagram|racing-line-diagram|setup-panel|tactical-formation|animated-routes|position-diagram/.test(
      type,
    )
  ) {
    return 'modules';
  }
  return null;
}

function StepRow({
  title,
  detail,
  index,
  accent,
  look,
}: {
  title: string;
  detail: string;
  index: number;
  accent: string;
  look: GenreLook;
}) {
  if (look.step === 'compact') {
    return (
      <li className="flex items-center gap-2 border-b border-white/6 px-1 py-1.5 last:border-b-0">
        <span
          className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[10px] font-bold"
          style={{ backgroundColor: `${accent}22`, color: accent }}
        >
          {index + 1}
        </span>
        <span dir="auto" className="min-w-0 flex-1 truncate text-[11.5px] font-semibold text-slate-100">
          {title}
        </span>
        {detail && (
          <span dir="auto" className="hidden max-w-[45%] truncate text-[10.5px] text-slate-400 sm:block">
            {detail}
          </span>
        )}
      </li>
    );
  }

  if (look.step === 'line') {
    return (
      <li className="flex items-start gap-3 px-1 py-2.5">
        <span
          className="font-mono-tabular shrink-0 text-[15px] font-bold leading-none"
          style={{ color: accent }}
        >
          {String(index + 1).padStart(2, '0')}
        </span>
        <div className="min-w-0 flex-1">
          <p dir="auto" className="text-[13px] font-semibold leading-snug text-slate-100">
            {title}
          </p>
          {detail && (
            <p dir="auto" className="mt-1 text-[11.5px] leading-relaxed text-slate-400">
              {detail}
            </p>
          )}
        </div>
      </li>
    );
  }

  if (look.step === 'table') {
    return (
      <li className="flex items-start gap-2 border-b border-white/8 px-2 py-2 last:border-b-0">
        <span
          className="w-6 shrink-0 font-mono text-[10.5px] font-bold"
          style={{ color: accent }}
        >
          {String(index + 1).padStart(2, '0')}
        </span>
        <span dir="auto" className="w-[38%] shrink-0 text-[11.5px] font-semibold leading-snug text-slate-100">
          {title}
        </span>
        {detail && (
          <span dir="auto" className="min-w-0 flex-1 text-[11px] leading-relaxed text-slate-400">
            {detail}
          </span>
        )}
      </li>
    );
  }

  return (
    <li className="rounded-xl border border-white/8 bg-white/[0.025] px-3 py-2.5">
      <div className="flex items-start gap-2.5">
        <span
          className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[10px] font-bold"
          style={{ backgroundColor: `${accent}22`, color: accent }}
        >
          {index + 1}
        </span>
        <div className="min-w-0">
          <p dir="auto" className="text-[12.5px] font-semibold leading-snug text-slate-100">
            {title}
          </p>
          {detail && (
            <p dir="auto" className="mt-1 text-[11.5px] leading-relaxed text-slate-400">
              {detail}
            </p>
          )}
        </div>
      </div>
    </li>
  );
}

function ModuleCard({
  module,
  index,
  accent,
  t,
  look,
}: {
  module: AcademyModule;
  index: number;
  accent: string;
  t: Translator;
  look: GenreLook;
}) {
  const headingClass =
    look.step === 'compact'
      ? 'text-[13px] font-bold leading-snug text-white'
      : look.step === 'line'
        ? `${look.headingFont} text-[16px] font-semibold leading-snug text-white`
        : `${look.headingFont} text-[14.5px] font-semibold leading-snug text-white`;

  const summaryClass =
    look.step === 'line'
      ? `${look.bodyFont} mt-1.5 text-[13px] leading-relaxed text-slate-400`
      : `${look.bodyFont} mt-1 text-[12px] leading-relaxed text-slate-400`;

  const stepListClass =
    look.step === 'compact'
      ? 'mt-2'
      : look.step === 'line'
        ? 'mt-3 divide-y divide-white/8 border-t border-white/8'
        : look.step === 'table'
          ? 'mt-3 rounded-xl border border-white/8'
          : 'mt-3 space-y-2';

  return (
    <article
      data-testid={`coach-module-${module.id}`}
      data-look={look.step}
      className={`animate-stage-enter relative overflow-hidden ${look.card} p-4`}
    >
      {look.bar === 'start' && (
        <span
          aria-hidden="true"
          className="absolute inset-y-0 start-0 w-[3px]"
          style={{ backgroundColor: accent }}
        />
      )}
      {look.bar === 'top' && (
        <span
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-[3px]"
          style={{ backgroundColor: accent }}
        />
      )}

      <header className={`flex items-start gap-3 ${look.step === 'compact' ? '-mx-1 -mb-0.5 px-1' : ''}`}>
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border text-[11px] font-bold ${
            look.step === 'table' ? 'font-mono-tabular' : ''
          }`}
          style={{ borderColor: `${accent}55`, backgroundColor: `${accent}1a`, color: accent }}
        >
          {String(index + 1).padStart(2, '0')}
        </span>
        <div className="min-w-0">
          <h3 dir="auto" className={headingClass}>
            {textOf(t, module.title, module.titleKey)}
          </h3>
          {(module.summaryKey || module.summary) && (
            <p dir="auto" className={summaryClass}>
              {textOf(t, module.summary, module.summaryKey)}
            </p>
          )}
        </div>
        <span className="ms-auto shrink-0 rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] font-semibold text-slate-300">
          {module.steps.length} {t('plan.steps')}
        </span>
      </header>

      <ol className={stepListClass}>
        {module.steps.map((step, stepIndex) => (
          <StepRow
            key={`${module.id}-${stepIndex}`}
            title={textOf(t, step.title, step.titleKey)}
            detail={textOf(t, step.detail, step.detailKey)}
            index={stepIndex}
            accent={accent}
            look={look}
          />
        ))}
      </ol>
    </article>
  );
}

export function AcademyView({ plan, t, onNewRequest }: AcademyViewProps) {
  const accent = plan.accent;
  const accentSoft = plan.accentSoft;
  const look = LOOKS[plan.templateKey] ?? LOOKS['tactical-strategy'];
  const totalSteps = plan.modules.reduce((sum, module) => sum + module.steps.length, 0);
  const heroTitle = plan.hasGame
    ? `${t('plan.for')} ${plan.gameName}`
    : t('plan.general');
  const genreName = t(`genre.${plan.templateKey}`);

  const chips: string[] = [];
  const addChip = (label: string) => {
    const clean = label.trim();
    if (clean && !chips.includes(clean)) chips.push(clean);
  };
  plan.categoryKeys.forEach((key) => addChip(t(key)));
  plan.providerGenres.forEach((genre) => {
    const mapped = PROVIDER_GENRE_KEYS[genre.toLowerCase()];
    addChip(mapped ? t(mapped) : genre);
  });

  // The training's section order comes from the genre template's own layout.
  const order: SectionKind[] = [];
  plan.layoutSections.forEach((section) => {
    const kind = sectionKindOf(section.type);
    if (kind && !order.includes(kind)) order.push(kind);
  });
  (['modules', 'controls', 'resources'] as SectionKind[]).forEach((kind) => {
    if (!order.includes(kind)) order.push(kind);
  });

  const categorySection = chips.length > 0 ? (
    <section
      key="categories"
      data-testid="coach-categories"
      className={`animate-stage-enter ${look.card} p-4`}
    >
      <h2 className={`flex items-center gap-2 ${look.sectionHeading} ${look.center ? 'justify-center' : ''}`}>
        <Tag className="h-4 w-4" style={{ color: accent }} />
        <span dir="auto">{t('cat.title')}</span>
      </h2>
      <div
        className={`mt-2.5 flex flex-wrap gap-1.5 ${look.center ? 'justify-center' : ''}`}
      >
        {chips.map((label) => (
          <span
            key={label}
            dir="auto"
            className="rounded-full border px-3 py-1.5 text-[11.5px] font-semibold text-slate-100"
            style={{ borderColor: `${accent}55`, backgroundColor: `${accent}1c` }}
          >
            {label}
          </span>
        ))}
      </div>
    </section>
  ) : null;

  const sections: Record<SectionKind, ReactNode> = {
    modules: (
      <section
        key="modules"
        className="flex flex-col gap-3"
        data-testid="coach-modules"
      >
        <h2 className={`flex items-center gap-2 ${look.sectionHeading}`}>
          <ListChecks className="h-4 w-4" style={{ color: accent }} />
          <span dir="auto">{t('plan.general')}</span>
        </h2>
        <div className={look.grid}>
          {plan.modules.map((module, index) => (
            <ModuleCard
              key={module.id}
              module={module}
              index={index}
              accent={accent}
              t={t}
              look={look}
            />
          ))}
        </div>
      </section>
    ),
    controls: (
      <section
        key="controls"
        data-testid="coach-controls"
        className={`animate-stage-enter ${look.card} p-4`}
      >
        <header
          className={`flex flex-wrap items-start justify-between gap-2 ${
            look.center ? 'flex-col items-center text-center' : ''
          }`}
        >
          <div>
            <h2 className={`flex items-center gap-2 ${look.sectionHeading} ${look.center ? 'justify-center' : ''}`}>
              <Gamepad2 className="h-4 w-4" style={{ color: accent }} />
              <span dir="auto">{t('section.controls.title')}</span>
            </h2>
            <p dir="auto" className="mt-1.5 max-w-2xl text-[12px] leading-relaxed text-slate-400">
              {t('section.controls.lead')}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10.5px] font-semibold text-slate-300">
            <span dir="auto">{genreName}</span>
          </span>
        </header>

        <div className="mt-3 overflow-x-auto rounded-xl border border-white/8">
          <table className="w-full min-w-[560px] border-collapse text-start text-[12px]">
            <thead>
              <tr className="bg-white/[0.04] text-[10.5px] font-bold tracking-[0.08em] text-slate-400 uppercase">
                <th className="px-3 py-2 text-start">{t('controls.action')}</th>
                <th className="px-3 py-2 text-start">{t('controls.keyboard')}</th>
                <th className="px-3 py-2 text-start">{t('controls.gamepad')}</th>
                <th className="px-3 py-2 text-start">{t('controls.touch')}</th>
              </tr>
            </thead>
            <tbody>
              {plan.controls.map((row, index) => (
                <tr
                  key={`${row.action}-${index}`}
                  className="border-t border-white/6 odd:bg-white/[0.015]"
                >
                  <td dir="auto" className="px-3 py-2 font-semibold text-slate-100">
                    {textOf(t, row.action, row.actionKey)}
                  </td>
                  <td dir="ltr" className="px-3 py-2 font-mono text-[11.5px] text-slate-300">
                    {row.keyboard}
                  </td>
                  <td dir="ltr" className="px-3 py-2 font-mono text-[11.5px] text-slate-300">
                    {row.gamepad}
                  </td>
                  <td dir="ltr" className="px-3 py-2 font-mono text-[11.5px] text-slate-300">
                    {row.touch}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p dir="auto" className="mt-2 text-[10.5px] text-slate-500">
          {t('section.controls.note')}
        </p>
      </section>
    ),
    resources: (
      <section
        key="resources"
        data-testid="coach-resources"
        className={`animate-stage-enter ${look.card} p-4`}
      >
        <h2 className={`flex items-center gap-2 ${look.sectionHeading} ${look.center ? 'justify-center' : ''}`}>
          <Film className="h-4 w-4" style={{ color: accent }} />
          <span dir="auto">{t('section.resources.title')}</span>
        </h2>
        <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
          {plan.videos.map((link) => (
            <a
              key={link.url}
              dir="ltr"
              href={link.url}
              target="_blank"
              rel="noreferrer noopener"
              data-testid="coach-video-link"
              className="group flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 transition-colors hover:border-white/25 hover:bg-white/[0.06]"
            >
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border"
                style={{ borderColor: `${accent}44`, backgroundColor: `${accent}17`, color: accent }}
              >
                <Film className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span dir="auto" className="block text-[12.5px] font-semibold text-slate-100">
                  {t('section.resources.videos')}
                </span>
                <span dir="ltr" className="block text-[11px] text-slate-400">
                  {link.provider}
                </span>
              </span>
              <ExternalLink className="h-4 w-4 shrink-0 text-slate-400 transition-colors group-hover:text-white" />
            </a>
          ))}
          {plan.images.map((link) => (
            <a
              key={link.url}
              dir="ltr"
              href={link.url}
              target="_blank"
              rel="noreferrer noopener"
              data-testid="coach-image-link"
              className="group flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 transition-colors hover:border-white/25 hover:bg-white/[0.06]"
            >
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border"
                style={{ borderColor: `${accent}44`, backgroundColor: `${accent}17`, color: accent }}
              >
                <ImageIcon className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span dir="auto" className="block text-[12.5px] font-semibold text-slate-100">
                  {t('section.resources.images')}
                </span>
                <span dir="ltr" className="block text-[11px] text-slate-400">
                  {link.provider}
                </span>
              </span>
              <ExternalLink className="h-4 w-4 shrink-0 text-slate-400 transition-colors group-hover:text-white" />
            </a>
          ))}
        </div>
        <p dir="auto" className="mt-2 text-[10.5px] text-slate-500">
          {t('section.resources.note')}
        </p>
      </section>
    ),
  };

  return (
    <article
      data-testid="coach-academy"
      data-template={plan.templateKey}
      data-look={look.step}
      data-sections={plan.layoutSections.map((section) => section.type).join(',')}
      className={`animate-stage-enter flex flex-col gap-4 ${look.bodyFont} ${look.center ? 'text-center' : 'text-start'}`}
    >
      {/* Hero — genre template palette, the game, the goal */}
      <header
        className={`relative overflow-hidden ${look.hero} border border-white/10 p-5 shadow-[0_22px_60px_rgba(0,4,14,0.55)] sm:p-7`}
        style={{
          background: `linear-gradient(140deg, ${accentSoft} 0%, ${plan.primary}e6 48%, ${plan.background}f2 100%)`,
          borderColor: `${accent}55`,
        }}
      >
        {plan.heroImage && (
          <img
            src={plan.heroImage}
            alt=""
            loading="lazy"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-20"
          />
        )}
        {look.bar === 'top' && (
          <span
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-[4px]"
            style={{ backgroundColor: accent }}
          />
        )}
        {look.bar === 'start' && (
          <span
            aria-hidden="true"
            className="absolute inset-y-0 start-0 w-[4px]"
            style={{ backgroundColor: accent }}
          />
        )}

        <div className="relative">
          <div
            className={`flex flex-wrap items-center gap-2 ${look.center ? 'justify-center' : ''}`}
          >
            <span
              className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10.5px] font-bold tracking-[0.12em] uppercase"
              style={{ borderColor: `${accent}66`, backgroundColor: `${accent}1f`, color: accent }}
            >
              <Layers className="h-3.5 w-3.5" />
              <span dir="auto">{genreName}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10.5px] font-semibold text-slate-300">
              <Languages className="h-3.5 w-3.5" />
              {languageName(plan.language)}
            </span>
            <span
              data-testid="coach-hero-badge"
              className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/30 bg-emerald-400/10 px-2.5 py-1 text-[10.5px] font-semibold text-emerald-100"
            >
              <Check className="h-3.5 w-3.5" />
              <span dir="auto">{t('stage.ready')}</span>
            </span>
          </div>

          <h1 dir="auto" className={look.heroTitle}>
            {heroTitle}
          </h1>

          <div
            className="mt-3 rounded-2xl border border-white/10 bg-black/25 px-3.5 py-3"
            data-testid="coach-goal"
          >
            <p className={`flex items-center gap-1.5 text-[10.5px] font-bold tracking-[0.14em] text-slate-400 uppercase ${look.center ? 'justify-center' : ''}`}>
              <Target className="h-3.5 w-3.5" style={{ color: accent }} />
              {t('plan.goal')}
            </p>
            <p dir="auto" className="mt-1.5 text-[13px] leading-relaxed text-slate-100">
              {plan.request}
            </p>
          </div>

          <div
            className={`mt-4 flex flex-wrap items-center gap-2 text-[11px] text-slate-300 ${look.center ? 'justify-center' : ''}`}
          >
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-2.5 py-1.5 font-semibold">
              <BookOpen className="h-3.5 w-3.5" style={{ color: accent }} />
              {plan.modules.length} {t('plan.modules')}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-2.5 py-1.5 font-semibold">
              <ListChecks className="h-3.5 w-3.5" style={{ color: accent }} />
              {totalSteps} {t('plan.steps')}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-2.5 py-1.5 font-semibold">
              <GraduationCap className="h-3.5 w-3.5" style={{ color: accent }} />
              <span dir="auto">{genreName}</span>
            </span>
            <span dir="auto" className="text-[11.5px] text-slate-400">
              {t('plan.ready')}
            </span>
          </div>
        </div>
      </header>

      {/* The categories this training belongs to */}
      {categorySection}

      {/* AI coach answer, when the coach server answered */}
      {plan.coachAnswer && (
        <section
          data-testid="coach-ai-answer"
          className={`animate-stage-enter ${look.card} p-4`}
        >
          <header className={`flex items-center gap-2 ${look.center ? 'justify-center' : ''}`}>
            <span
              className="flex h-8 w-8 items-center justify-center rounded-xl border"
              style={{ borderColor: `${accent}55`, backgroundColor: `${accent}1a`, color: accent }}
            >
              <Bot className="h-4 w-4" />
            </span>
            <h2 className={`${look.sectionHeading} text-[13px] font-bold tracking-[0.1em] text-slate-200 uppercase`}>
              {t('section.coach.title')}
            </h2>
          </header>
          <p dir="auto" className="mt-2.5 text-[13px] leading-relaxed whitespace-pre-line text-slate-100">
            {plan.coachAnswer}
          </p>
        </section>
      )}

      {/* Library lessons from the coach API, when they answered */}
      {plan.library.length > 0 && (
        <section className="flex flex-col gap-3" data-testid="coach-library">
          <h2 className={`flex items-center gap-2 ${look.sectionHeading}`}>
            <BookOpen className="h-4 w-4" style={{ color: accent }} />
            <span dir="auto">{t('section.company.title')}</span>
          </h2>
          <div className={look.grid}>
            {plan.library.map((module, index) => (
              <ModuleCard
                key={module.id}
                module={module}
                index={index}
                accent={accent}
                t={t}
                look={look}
              />
            ))}
          </div>
        </section>
      )}

      {/* The training sections in the genre template's own order */}
      {order.map((kind) => sections[kind])}

      {/* Provider attribution */}
      {plan.sources.length > 0 && (
        <section
          data-testid="coach-sources"
          className={`animate-stage-enter ${look.card} p-4`}
        >
          <h2 className={`flex items-center gap-2 ${look.sectionHeading}`}>
            <ShieldCheck className="h-4 w-4" style={{ color: accent }} />
            <span dir="auto">{t('section.sources.title')}</span>
          </h2>
          <ul className="mt-2.5 flex flex-col gap-1.5">
            {plan.sources.map((source) => (
              <li key={source.url}>
                <a
                  dir="auto"
                  href={source.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex items-center gap-1.5 break-all text-[12px] text-cyan-200 underline decoration-cyan-400/40 underline-offset-2 hover:text-cyan-100"
                >
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                  {source.label}
                </a>
              </li>
            ))}
          </ul>
          <p dir="auto" className="mt-2 text-[10.5px] text-slate-500">
            {t('section.sources.note')}
          </p>
        </section>
      )}

      {/* Footer */}
      <footer className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/8 bg-white/[0.02] px-4 py-3">
        <p dir="auto" className="text-[11px] text-slate-500">
          {t('footer.note')}
        </p>
        {onNewRequest && (
          <button
            type="button"
            onClick={onNewRequest}
            data-testid="coach-new-request-footer"
            className="titanium-btn inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[11.5px] font-semibold text-slate-100"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {t('lock.new')}
          </button>
        )}
      </footer>
    </article>
  );
}

export default AcademyView;
