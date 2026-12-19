import type { ReactNode } from 'react';
import { ArrowUp, Crosshair, Move, Sparkles, Zap } from 'lucide-react';
import type { DeviceType, SequenceEvent } from '../types/trainer';

interface PlatformControlBarProps {
  device: DeviceType;
  activeEvents: SequenceEvent[];
}

/**
 * Platform-authentic control prompt strips.
 * Each console gets its own visual language — PlayStation dark-glass symbols,
 * Xbox coloured face buttons, physical PC keycaps and an iOS 27 liquid-glass dock.
 */
export function PlatformControlBar({ device, activeEvents }: PlatformControlBarProps) {
  const activeIds = new Set(activeEvents.map((event) => event.target_mesh));
  const isActive = (id: string) => activeIds.has(id);

  return (
    <div
      data-testid={`platform-control-bar-${device}`}
      aria-label={`${device} control prompts`}
      className="pointer-events-none select-none"
    >
      {device === 'ps5' && <PlaystationPrompts isActive={isActive} />}
      {device === 'xbox' && <XboxPrompts isActive={isActive} />}
      {device === 'pc' && <PcPrompts isActive={isActive} />}
      {device === 'ipad' && <IosPrompts isActive={isActive} />}
    </div>
  );
}

type ActiveFn = (id: string) => boolean;

/* ------------------------------------------------------------------ *
 * PlayStation 5 — dark glass badges with authentic symbols
 * ------------------------------------------------------------------ */

const PS_FACE = [
  { id: 'BTN_TRIANGLE', glyph: '△', color: '#4ade80', label: 'Triangle' },
  { id: 'BTN_CIRCLE', glyph: '○', color: '#f87171', label: 'Circle' },
  { id: 'BTN_CROSS', glyph: '✕', color: '#60a5fa', label: 'Cross' },
  { id: 'BTN_SQUARE', glyph: '□', color: '#f472b6', label: 'Square' },
];

function PsBadge({
  id,
  label,
  active,
  children,
  tone = 'neutral',
}: {
  id: string;
  label: string;
  active: boolean;
  children: ReactNode;
  tone?: 'neutral' | 'shoulder' | 'trigger';
}) {
  return (
    <span
      title={label}
      aria-label={label}
      aria-pressed={active}
      className={`inline-flex shrink-0 items-center justify-center gap-1 rounded-full border text-[11px] font-semibold transition-all duration-150 ${
        tone === 'shoulder' ? 'h-6 px-2.5' : tone === 'trigger' ? 'h-7 rounded-[13px] px-3' : 'h-7 w-7'
      } ${
        active
          ? 'border-white/40 bg-white/[0.22] text-white shadow-[0_0_14px_rgba(255,255,255,0.22)] scale-105'
          : 'border-white/[0.12] bg-white/[0.05] text-slate-300'
      }`}
    >
      {children}
    </span>
  );
}

function PlaystationPrompts({ isActive }: { isActive: ActiveFn }) {
  return (
    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
      <span className="shrink-0 inline-flex h-5 w-5 items-center justify-center" aria-hidden="true">
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden="true">
          <circle cx="12" cy="5.5" r="2.1" />
          <circle cx="18" cy="12" r="2.1" />
          <circle cx="12" cy="18.5" r="2.1" />
          <circle cx="6" cy="12" r="2.1" />
        </svg>
      </span>
      <div className="flex shrink-0 items-center gap-1.5">
        {PS_FACE.map((face) => {
          const active = isActive(face.id);
          return (
            <PsBadge key={face.id} id={face.id} label={face.label} active={active}>
              <span
                className="text-[15px] leading-none"
                style={{ color: active ? '#ffffff' : face.color }}
              >
                {face.glyph}
              </span>
            </PsBadge>
          );
        })}
      </div>

      <span className="mx-0.5 h-4 w-px shrink-0 bg-white/10" aria-hidden="true" />

      <div className="flex shrink-0 items-center gap-1.5">
        <PsBadge id="BTN_L1" label="L1 bumper" active={isActive('BTN_L1')} tone="shoulder">
          L1
        </PsBadge>
        <PsBadge id="BTN_R1" label="R1 bumper" active={isActive('BTN_R1')} tone="shoulder">
          R1
        </PsBadge>
        <PsBadge id="BTN_L2" label="L2 adaptive trigger" active={isActive('BTN_L2')} tone="trigger">
          <span className="font-mono text-[10px]">L2</span>
          <TriggerMeter active={isActive('BTN_L2')} />
        </PsBadge>
        <PsBadge id="BTN_R2" label="R2 adaptive trigger" active={isActive('BTN_R2')} tone="trigger">
          <span className="font-mono text-[10px]">R2</span>
          <TriggerMeter active={isActive('BTN_R2')} />
        </PsBadge>
      </div>

      <span className="mx-0.5 h-4 w-px shrink-0 bg-white/10" aria-hidden="true" />

      <div className="flex shrink-0 items-center gap-1.5">
        <DPadGlyph isActive={isActive} />
        <div className="flex items-center gap-1">
          <StickBadge id="BTN_L3" label="L3" ring="#38bdf8" active={isActive('BTN_L3')} />
          <StickBadge id="BTN_R3" label="R3" ring="#38bdf8" active={isActive('BTN_R3')} />
        </div>
      </div>

      <span className="mx-0.5 h-4 w-px shrink-0 bg-white/10" aria-hidden="true" />

      <div className="flex shrink-0 items-center gap-1.5">
        <PsBadge id="BTN_TOUCHPAD" label="Touchpad" active={isActive('BTN_TOUCHPAD')} tone="shoulder">
          Touchpad
        </PsBadge>
        <PsBadge id="BTN_PS" label="PlayStation button" active={isActive('BTN_PS')}>
          <span className="text-[9px] tracking-tight">PS</span>
        </PsBadge>
        <PsBadge id="BTN_OPTIONS" label="Options" active={isActive('BTN_OPTIONS')}>
          <span className="text-[10px]">≡</span>
        </PsBadge>
        <PsBadge id="BTN_SHARE" label="Create" active={isActive('BTN_SHARE')}>
          <span className="text-[10px]">✂</span>
        </PsBadge>
      </div>
    </div>
  );
}

function TriggerMeter({ active }: { active: boolean }) {
  return (
    <span
      aria-hidden="true"
      className="ml-0.5 flex h-3 w-1.5 flex-col justify-end overflow-hidden rounded-full bg-white/15"
    >
      <span
        className="w-full rounded-full transition-all duration-150"
        style={{ height: active ? '100%' : '35%', background: active ? '#f0abfc' : '#94a3b8' }}
      />
    </span>
  );
}

function DPadGlyph({ isActive }: { isActive: ActiveFn }) {
  const cls = (id: string) =>
    `flex h-[7px] w-[7px] items-center justify-center rounded-[2px] transition-colors ${
      isActive(id) ? 'bg-white' : 'bg-white/30'
    }`;
  return (
    <span
      title="D-Pad"
      aria-label="D-Pad"
      className="grid h-7 w-7 shrink-0 grid-cols-3 grid-rows-3 place-items-center rounded-full border border-white/[0.12] bg-white/[0.05]"
    >
      <span className="col-start-2 row-start-1">
        <span className={cls('BTN_DPAD_UP')} />
      </span>
      <span className="col-start-1 row-start-2">
        <span className={cls('BTN_DPAD_LEFT')} />
      </span>
      <span className="col-start-2 row-start-2">
        <span className="h-[5px] w-[5px] rounded-full bg-white/20" />
      </span>
      <span className="col-start-3 row-start-2">
        <span className={cls('BTN_DPAD_RIGHT')} />
      </span>
      <span className="col-start-2 row-start-3">
        <span className={cls('BTN_DPAD_DOWN')} />
      </span>
    </span>
  );
}

function StickBadge({
  id,
  label,
  ring,
  active,
}: {
  id: string;
  label: string;
  ring: string;
  active: boolean;
}) {
  return (
    <span
      title={label}
      aria-label={label}
      className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-[9px] font-semibold transition-all duration-150 ${
        active
          ? 'border-white/40 bg-white/[0.2] text-white scale-105'
          : 'border-white/[0.12] bg-white/[0.04] text-slate-400'
      }`}
      style={{ boxShadow: active ? `0 0 12px ${ring}55, inset 0 0 0 2px ${ring}66` : 'none' }}
    >
      {label}
    </span>
  );
}

/* ------------------------------------------------------------------ *
 * Xbox Series X|S — coloured face buttons & curved triggers
 * ------------------------------------------------------------------ */

const XBOX_FACE = [
  { id: 'BTN_Y', letter: 'Y', color: '#eab308' },
  { id: 'BTN_X', letter: 'X', color: '#3b82f6' },
  { id: 'BTN_B', letter: 'B', color: '#ef4444' },
  { id: 'BTN_A', letter: 'A', color: '#22c55e' },
];

function XboxPrompts({ isActive }: { isActive: ActiveFn }) {
  return (
    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
      <span className="shrink-0 text-[9px] font-semibold uppercase tracking-[0.16em] text-[#52b043]/80">
        Face
      </span>
      <div className="flex shrink-0 items-center gap-1.5">
        {XBOX_FACE.map((face) => {
          const active = isActive(face.id);
          return (
            <span
              key={face.id}
              title={`${face.letter} button`}
              aria-label={`${face.letter} button`}
              className={`inline-flex h-7 w-7 items-center justify-center rounded-full border-2 text-[13px] font-bold transition-all duration-150 ${
                active ? 'scale-110 text-slate-950' : 'text-white'
              }`}
              style={{
                borderColor: face.color,
                backgroundColor: active ? face.color : 'rgba(255,255,255,0.06)',
                boxShadow: active ? `0 0 16px ${face.color}99` : 'none',
              }}
            >
              {face.letter}
            </span>
          );
        })}
      </div>

      <span className="mx-0.5 h-4 w-px shrink-0 bg-white/10" aria-hidden="true" />

      <div className="flex shrink-0 items-center gap-1.5">
        {(['LB', 'RB'] as const).map((bumper) => {
          const id = bumper === 'LB' ? 'BTN_LB' : 'BTN_RB';
          const active = isActive(id);
          return (
            <span
              key={bumper}
              title={`${bumper} bumper`}
              className={`inline-flex h-6 w-9 items-center justify-center rounded-md border text-[10px] font-semibold transition-all ${
                active
                  ? 'border-white/40 bg-white/[0.22] text-white'
                  : 'border-white/[0.12] bg-white/[0.05] text-slate-300'
              }`}
            >
              {bumper}
            </span>
          );
        })}
        {(['LT', 'RT'] as const).map((trigger) => {
          const id = trigger === 'LT' ? 'BTN_LT' : 'BTN_RT';
          const active = isActive(id);
          return (
            <span
              key={trigger}
              title={`${trigger} trigger`}
              className={`relative inline-flex h-7 w-11 items-center justify-center overflow-hidden rounded-b-[14px] rounded-t-md border text-[10px] font-semibold transition-all ${
                active
                  ? 'border-emerald-300/50 text-white'
                  : 'border-white/[0.12] text-slate-300'
              }`}
            >
              <span
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 transition-all duration-150"
                style={{
                  height: active ? '100%' : '24%',
                  background: 'linear-gradient(180deg, rgba(82,176,67,0.55), rgba(82,176,67,0.18))',
                }}
              />
              <span className="relative">{trigger}</span>
            </span>
          );
        })}
      </div>

      <span className="mx-0.5 h-4 w-px shrink-0 bg-white/10" aria-hidden="true" />

      <div className="flex shrink-0 items-center gap-1.5">
        <DPadGlyph isActive={isActive} />
        <StickBadge id="BTN_LS" label="LS" ring="#52b043" active={isActive('BTN_LS')} />
        <StickBadge id="BTN_RS" label="RS" ring="#52b043" active={isActive('BTN_RS')} />
      </div>

      <span className="mx-0.5 h-4 w-px shrink-0 bg-white/10" aria-hidden="true" />

      <div className="flex shrink-0 items-center gap-1.5">
        <span
          title="Xbox button"
          className={`inline-flex h-7 w-7 items-center justify-center rounded-full border-2 text-[10px] font-bold transition-all ${
            isActive('BTN_XBOX')
              ? 'border-[#52b043] bg-[#52b043] text-slate-950 shadow-[0_0_16px_rgba(82,176,67,0.6)]'
              : 'border-[#52b043]/70 text-[#7ed321]'
          }`}
        >
          ⊗
        </span>
        <span
          title="View"
          className={`inline-flex h-7 w-7 items-center justify-center rounded-full border text-[10px] transition-colors ${
            isActive('BTN_VIEW')
              ? 'border-white/40 bg-white/[0.22] text-white'
              : 'border-white/[0.12] text-slate-300'
          }`}
        >
          ◫
        </span>
        <span
          title="Menu"
          className={`inline-flex h-7 w-7 items-center justify-center rounded-full border text-[10px] transition-colors ${
            isActive('BTN_MENU')
              ? 'border-white/40 bg-white/[0.22] text-white'
              : 'border-white/[0.12] text-slate-300'
          }`}
        >
          ☰
        </span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * PC — physical keycaps + mouse silhouette
 * ------------------------------------------------------------------ */

function Keycap({
  id,
  label,
  wide,
  isActive,
}: {
  id: string;
  label: string;
  wide?: boolean;
  isActive: ActiveFn;
}) {
  const active = isActive(id);
  return (
    <span
      title={`${label} key`}
      aria-label={`${label} key`}
      className={`relative inline-flex shrink-0 items-center justify-center rounded-[6px] border font-mono text-[10px] font-semibold uppercase transition-all duration-100 ${
        wide ? 'h-7 px-4' : 'h-7 w-7'
      } ${
        active
          ? 'translate-y-[2px] border-sky-300/60 text-white'
          : 'border-white/[0.14] text-slate-300'
      }`}
      style={{
        background: active
          ? 'linear-gradient(180deg, #1e3a5f 0%, #16324f 100%)'
          : 'linear-gradient(180deg, rgba(255,255,255,0.12) 0%, rgba(255,255,255,0.04) 60%, rgba(0,0,0,0.28) 100%)',
        boxShadow: active
          ? 'inset 0 1px 0 rgba(255,255,255,0.3), 0 0 14px rgba(56,189,248,0.45)'
          : 'inset 0 1px 0 rgba(255,255,255,0.22), inset 0 -2px 0 rgba(0,0,0,0.45), 0 2px 3px rgba(0,0,0,0.35)',
      }}
    >
      {label}
    </span>
  );
}

function PcPrompts({ isActive }: { isActive: ActiveFn }) {
  return (
    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
      <span className="shrink-0 text-[9px] font-semibold uppercase tracking-[0.16em] text-violet-300/70">
        WASD
      </span>
      <div className="grid shrink-0 grid-cols-3 grid-rows-2 gap-1">
        <span className="col-start-2 row-start-1">
          <Keycap id="KEY_W" label="W" isActive={isActive} />
        </span>
        <span className="col-start-1 row-start-2">
          <Keycap id="KEY_A" label="A" isActive={isActive} />
        </span>
        <span className="col-start-2 row-start-2">
          <Keycap id="KEY_S" label="S" isActive={isActive} />
        </span>
        <span className="col-start-3 row-start-2">
          <Keycap id="KEY_D" label="D" isActive={isActive} />
        </span>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <Keycap id="KEY_SHIFT" label="Shift" wide isActive={isActive} />
        <Keycap id="KEY_CTRL" label="Ctrl" wide isActive={isActive} />
        <Keycap id="KEY_SPACE" label="Space" wide isActive={isActive} />
      </div>

      <span className="mx-0.5 h-4 w-px shrink-0 bg-white/10" aria-hidden="true" />

      <div className="flex shrink-0 items-center gap-1">
        <Keycap id="KEY_E" label="E" isActive={isActive} />
        <Keycap id="KEY_R" label="R" isActive={isActive} />
        <Keycap id="KEY_Q" label="Q" isActive={isActive} />
        <Keycap id="KEY_F" label="F" isActive={isActive} />
        <span className="mx-0.5 h-4 w-px bg-white/10" aria-hidden="true" />
        {['KEY_1', 'KEY_2', 'KEY_3', 'KEY_4'].map((id, index) => (
          <Keycap key={id} id={id} label={String(index + 1)} isActive={isActive} />
        ))}
      </div>

      <span className="mx-0.5 h-4 w-px shrink-0 bg-white/10" aria-hidden="true" />

      <MouseGlyph isActive={isActive} />
    </div>
  );
}

function MouseGlyph({ isActive }: { isActive: ActiveFn }) {
  const lmb = isActive('BTN_LMB');
  const rmb = isActive('BTN_RMB');
  const mmb = isActive('BTN_MMB');
  const side1 = isActive('BTN_SIDE_1');
  const side2 = isActive('BTN_SIDE_2');
  const chip = (active: boolean, label: string) => (
    <span
      className={`rounded-[5px] border px-1.5 py-[1px] text-[9px] font-semibold uppercase tracking-wide transition-colors ${
        active
          ? 'border-sky-300/70 bg-sky-400/25 text-white'
          : 'border-white/[0.12] bg-white/[0.04] text-slate-400'
      }`}
    >
      {label}
    </span>
  );
  return (
    <div className="flex shrink-0 items-center gap-2">
      <div
        className="relative h-12 w-9 rounded-[15px_15px_11px_11px] border border-white/20 bg-white/[0.05]"
        title="Gaming mouse"
        aria-label="Gaming mouse"
      >
        <span
          className="absolute left-0 top-0 h-[45%] w-1/2 rounded-tl-[15px] border-r border-white/15 transition-colors"
          style={{ background: lmb ? 'rgba(56,189,248,0.55)' : 'rgba(255,255,255,0.06)' }}
        />
        <span
          className="absolute right-0 top-0 h-[45%] w-1/2 rounded-tr-[15px] transition-colors"
          style={{ background: rmb ? 'rgba(56,189,248,0.55)' : 'rgba(255,255,255,0.06)' }}
        />
        <span
          className="absolute left-1/2 top-2 h-3.5 w-[3px] -translate-x-1/2 rounded-full transition-colors"
          style={{ background: mmb ? '#7dd3fc' : 'rgba(255,255,255,0.35)' }}
        />
        <span
          className="absolute -left-[3px] top-[24px] h-2.5 w-[3px] rounded-full transition-colors"
          style={{ background: side1 ? '#7dd3fc' : 'rgba(255,255,255,0.25)' }}
        />
        <span
          className="absolute -left-[3px] top-[34px] h-2.5 w-[3px] rounded-full transition-colors"
          style={{ background: side2 ? '#7dd3fc' : 'rgba(255,255,255,0.25)' }}
        />
      </div>
      <div className="flex flex-col items-start gap-[3px]">
        <div className="flex gap-1">
          {chip(lmb, 'LMB')}
          {chip(rmb, 'RMB')}
        </div>
        <div className="flex gap-1">
          {chip(mmb, 'Scroll')}
          {chip(side1 || side2, 'M4/5')}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * iOS 27 — liquid glass pills with SF-style icons
 * ------------------------------------------------------------------ */

const IOS_ACTIONS = [
  { id: 'TOUCH_MOVE', label: 'Move', Icon: Move },
  { id: 'TOUCH_AIM', label: 'Aim', Icon: Crosshair },
  { id: 'TOUCH_FIRE', label: 'Fire', Icon: Zap },
  { id: 'TOUCH_JUMP', label: 'Jump', Icon: ArrowUp },
  { id: 'TOUCH_ULT', label: 'Ultimate', Icon: Sparkles },
];

function IosPrompts({ isActive }: { isActive: ActiveFn }) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
      <span className="shrink-0 text-[9px] font-semibold uppercase tracking-[0.16em] text-cyan-200/60">
        Touch
      </span>
      {IOS_ACTIONS.map(({ id, label, Icon }) => {
        const active = isActive(id);
        return (
          <span
            key={id}
            title={label}
            aria-label={label}
            className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[11px] font-medium transition-all duration-200 ${
              active ? 'scale-105 text-white' : 'text-white/75'
            }`}
            style={{
              background: active
                ? 'linear-gradient(180deg, rgba(255,255,255,0.34) 0%, rgba(255,255,255,0.16) 100%)'
                : 'linear-gradient(180deg, rgba(255,255,255,0.12) 0%, rgba(255,255,255,0.05) 100%)',
              borderColor: active ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.18)',
              boxShadow: active
                ? 'inset 0 1px 0 rgba(255,255,255,0.5), 0 8px 22px -8px rgba(34,211,238,0.55)'
                : 'inset 0 1px 0 rgba(255,255,255,0.24), 0 6px 16px -10px rgba(0,0,0,0.7)',
            }}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{label}</span>
          </span>
        );
      })}
      <span className="ml-1 inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.07] px-3 text-[10px] text-white/70">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" aria-hidden="true" />
        Haptic Touch
      </span>
    </div>
  );
}
