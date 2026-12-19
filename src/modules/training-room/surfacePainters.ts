/**
 * Live canvas painters for the two physical display surfaces:
 *  - the motorised projection screen (16:9)
 *  - the interactive whiteboard (16:9 readable surface)
 *
 * Both are repainted from the shared lesson context only; the 3D room is never
 * rebuilt to change content.
 */
import * as THREE from 'three';
import { DEVICE_BUTTONS, DEVICE_PLATFORMS } from '../gamepad/data/devices';
import type { LessonView, PlatformId, ProjectorState } from './types';

const ACCENT_FALLBACK = '#38bdf8';

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const value = Number.parseInt(full, 16);
  if (Number.isNaN(value)) return `rgba(56,189,248,${alpha})`;
  const r = (value >> 16) & 255;
  const g = (value >> 8) & 255;
  const b = value & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export interface ScreenPaintInput {
  lesson: LessonView | null;
  stepIndex: number;
  projectorState: ProjectorState;
  instructorName: string;
  instructorTitle: string;
  isSpeaking: boolean;
  elapsedSec: number;
  durationSec: number;
  bootProgress: number;
}

export interface BoardPaintInput {
  lesson: LessonView | null;
  stepIndex: number;
  platform: PlatformId;
  activeButtonIds: string[];
  highlight: string | null;
  image: HTMLImageElement | null;
}

export class ScreenSurface {
  readonly canvas: HTMLCanvasElement;
  readonly texture: THREE.CanvasTexture;

  private readonly ctx: CanvasRenderingContext2D;

  constructor(width = 1024, height = 576) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = width;
    this.canvas.height = height;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('Screen surface 2D context unavailable');
    this.ctx = ctx;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    this.paint({
      lesson: null,
      stepIndex: 0,
      projectorState: 'OFF',
      instructorName: '',
      instructorTitle: '',
      isSpeaking: false,
      elapsedSec: 0,
      durationSec: 0,
      bootProgress: 0,
    });
  }

  paint(input: ScreenPaintInput): void {
    const { ctx, canvas } = this;
    const w = canvas.width;
    const h = canvas.height;
    const accent = input.lesson?.accentHex || ACCENT_FALLBACK;

    ctx.clearRect(0, 0, w, h);

    if (input.projectorState === 'OFF' || input.projectorState === 'POWERING_OFF') {
      const off = ctx.createLinearGradient(0, 0, w, h);
      off.addColorStop(0, '#0a0d13');
      off.addColorStop(1, '#05070a');
      ctx.fillStyle = off;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(120,150,180,0.14)';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, w - 2, h - 2);
      ctx.fillStyle = 'rgba(160,180,200,0.28)';
      ctx.font = '600 22px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PROJECTION SURFACE', w / 2, h / 2);
      this.texture.needsUpdate = true;
      return;
    }

    // Projected image background.
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#0b1622');
    bg.addColorStop(0.55, '#091019');
    bg.addColorStop(1, '#050a10');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Faint teaching grid.
    ctx.strokeStyle = 'rgba(90,140,180,0.07)';
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Ambient accent bloom.
    const bloom = ctx.createRadialGradient(w * 0.22, h * 0.1, 20, w * 0.22, h * 0.1, h);
    bloom.addColorStop(0, hexToRgba(accent, 0.24));
    bloom.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bloom;
    ctx.fillRect(0, 0, w, h);

    if (input.projectorState === 'POWERING_ON') {
      const p = Math.min(1, Math.max(0, input.bootProgress));
      ctx.fillStyle = 'rgba(4,8,12,0.72)';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = hexToRgba(accent, 0.9);
      ctx.fillRect(w * 0.2, h / 2 - 3, w * 0.6 * p, 6);
      ctx.fillStyle = 'rgba(220,235,245,0.8)';
      ctx.font = '600 20px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('CALIBRATING OPTICS', w / 2, h / 2 - 26);
      this.texture.needsUpdate = true;
      return;
    }

    if (!input.lesson) {
      ctx.fillStyle = 'rgba(190,210,225,0.62)';
      ctx.font = '500 24px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('WAITING FOR LESSON DATA', w / 2, h / 2);
      this.texture.needsUpdate = true;
      return;
    }

    const lesson = input.lesson;
    const step = lesson.steps[Math.min(input.stepIndex, Math.max(0, lesson.steps.length - 1))];
    const pad = 56;

    // Header
    ctx.textAlign = 'left';
    ctx.fillStyle = hexToRgba(accent, 0.95);
    ctx.font = '700 18px ui-sans-serif, system-ui, sans-serif';
    ctx.fillText(`${(lesson.code || 'AIPETROS').toUpperCase()}  ·  ${lesson.gameName.toUpperCase()}`, pad, 64);

    ctx.fillStyle = 'rgba(233,242,250,0.96)';
    ctx.font = '700 40px ui-serif, Georgia, serif';
    const titleLines = wrapText(ctx, lesson.title, w - pad * 2 - 250).slice(0, 2);
    titleLines.forEach((line, idx) => {
      ctx.fillText(line, pad, 118 + idx * 46);
    });

    // Divider
    ctx.strokeStyle = hexToRgba(accent, 0.5);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pad, 178);
    ctx.lineTo(w - pad - 236, 178);
    ctx.stroke();

    // Current step body
    if (step) {
      ctx.fillStyle = hexToRgba(accent, 0.95);
      ctx.font = '700 62px ui-sans-serif, system-ui, sans-serif';
      ctx.fillText(String(step.index).padStart(2, '0'), pad, 254);

      ctx.fillStyle = 'rgba(238,246,252,0.98)';
      ctx.font = '600 30px ui-sans-serif, system-ui, sans-serif';
      const stepTitle = wrapText(ctx, step.title, w - pad * 2 - 60).slice(0, 2);
      stepTitle.forEach((line, idx) => {
        ctx.fillText(line, pad + 84, 240 + idx * 36);
      });

      ctx.fillStyle = 'rgba(196,214,228,0.86)';
      ctx.font = '400 23px ui-sans-serif, system-ui, sans-serif';
      const body = wrapText(ctx, step.detail || lesson.summary, w - pad * 2 - 260).slice(0, 5);
      body.forEach((line, idx) => {
        ctx.fillText(line, pad, 320 + idx * 34);
      });

      if (step.inputHint) {
        ctx.fillStyle = hexToRgba(accent, 0.16);
        roundRect(ctx, pad, 466, 300, 44, 12);
        ctx.fill();
        ctx.strokeStyle = hexToRgba(accent, 0.55);
        ctx.lineWidth = 1.5;
        roundRect(ctx, pad, 466, 300, 44, 12);
        ctx.stroke();
        ctx.fillStyle = 'rgba(226,244,255,0.95)';
        ctx.font = '600 19px ui-monospace, SFMono-Regular, monospace';
        ctx.fillText(step.inputHint.slice(0, 26), pad + 16, 495);
      } else if (step.keyFormula) {
        ctx.fillStyle = hexToRgba(accent, 0.14);
        roundRect(ctx, pad, 462, w - pad * 2 - 260, 52, 12);
        ctx.fill();
        ctx.fillStyle = 'rgba(224,242,255,0.94)';
        ctx.font = '500 20px ui-monospace, SFMono-Regular, monospace';
        ctx.fillText(step.keyFormula.slice(0, 44), pad + 16, 496);
      }
    }

    // Instructor panel (right column)
    const panelX = w - pad - 214;
    ctx.fillStyle = 'rgba(10,20,30,0.72)';
    roundRect(ctx, panelX, 96, 214, 306, 18);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,180,220,0.22)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, panelX, 96, 214, 306, 18);
    ctx.stroke();

    // Avatar silhouette placeholder driven by the AVA config identity.
    const grad = ctx.createLinearGradient(panelX, 110, panelX + 214, 250);
    grad.addColorStop(0, hexToRgba(accent, 0.55));
    grad.addColorStop(1, 'rgba(12,32,50,0.2)');
    ctx.fillStyle = grad;
    roundRect(ctx, panelX + 18, 116, 178, 158, 14);
    ctx.fill();

    ctx.fillStyle = 'rgba(8,16,26,0.55)';
    ctx.beginPath();
    ctx.arc(panelX + 107, 176, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(panelX + 63, 268);
    ctx.quadraticCurveTo(panelX + 107, 214, panelX + 151, 268);
    ctx.closePath();
    ctx.fill();

    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(236,246,255,0.96)';
    ctx.font = '600 19px ui-sans-serif, system-ui, sans-serif';
    ctx.fillText((input.instructorName || 'Instructor').slice(0, 22), panelX + 107, 306);
    ctx.fillStyle = 'rgba(176,200,218,0.8)';
    ctx.font = '400 14px ui-sans-serif, system-ui, sans-serif';
    ctx.fillText((input.instructorTitle || 'AIPETROS faculty').slice(0, 28), panelX + 107, 328);

    // Speaking waveform (driven by the real narration state).
    const bars = 13;
    for (let i = 0; i < bars; i += 1) {
      const phase = (input.elapsedSec * 6 + i * 0.7) % Math.PI;
      const amp = input.isSpeaking || input.projectorState === 'PLAYING_LESSON'
        ? 6 + Math.abs(Math.sin(phase)) * 26
        : 4;
      ctx.fillStyle = hexToRgba(accent, 0.85);
      roundRect(ctx, panelX + 26 + i * 13, 356 - amp / 2, 6, amp, 3);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(170,196,214,0.78)';
    ctx.font = '500 12px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText(
      input.projectorState === 'PAUSED' ? 'PAUSED' : input.isSpeaking ? 'SPEAKING' : 'LIVE',
      panelX + 107,
      390,
    );

    // Footer: step dots + progress
    ctx.textAlign = 'left';
    const total = Math.round(input.durationSec);
    ctx.fillStyle = 'rgba(150,180,200,0.72)';
    ctx.font = '500 16px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText(
      `${Math.floor(input.elapsedSec / 60)}:${String(Math.floor(input.elapsedSec % 60)).padStart(2, '0')} / ${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`,
      pad,
      528,
    );

    const trackX = pad + 130;
    const trackW = w - pad * 2 - 260;
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    roundRect(ctx, trackX, 518, trackW, 6, 3);
    ctx.fill();
    const progress = input.durationSec > 0 ? Math.min(1, input.elapsedSec / input.durationSec) : 0;
    ctx.fillStyle = hexToRgba(accent, 0.9);
    roundRect(ctx, trackX, 518, Math.max(6, trackW * progress), 6, 3);
    ctx.fill();

    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(160,190,210,0.8)';
    ctx.font = '600 15px ui-sans-serif, system-ui, sans-serif';
    ctx.fillText(
      `STEP ${Math.min(input.stepIndex + 1, lesson.steps.length)} / ${lesson.steps.length}`,
      w - pad,
      528,
    );

    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.texture.dispose();
  }
}

function drawControllerDiagram(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  platform: PlatformId,
  activeIds: string[],
  accent: string,
): void {
  const cx = x + w / 2;
  const cy = y + h / 2;
  ctx.save();
  ctx.translate(cx, cy);
  const scale = Math.min(w / 400, h / 260);
  ctx.scale(scale, scale);

  // Body with grips.
  ctx.fillStyle = 'rgba(24,34,46,0.96)';
  ctx.strokeStyle = 'rgba(140,180,210,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-150, -46);
  ctx.quadraticCurveTo(-96, -70, -40, -58);
  ctx.quadraticCurveTo(0, -46, 40, -58);
  ctx.quadraticCurveTo(96, -70, 150, -46);
  ctx.quadraticCurveTo(176, 22, 120, 70);
  ctx.quadraticCurveTo(84, 96, 62, 40);
  ctx.quadraticCurveTo(24, 4, -24, 4);
  ctx.quadraticCurveTo(-62, 4, -62, 40);
  ctx.quadraticCurveTo(-84, 96, -120, 70);
  ctx.quadraticCurveTo(-176, 22, -150, -46);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  const isPs = platform === 'ps5';
  const isXbox = platform === 'xbox';
  const isPc = platform === 'pc';
  const isMobile = platform === 'ipad';

  const activeSet = new Set(activeIds.map((id) => id.toLowerCase()));
  const isActive = (ids: string[]): boolean => ids.some((id) => activeSet.has(id));

  const faceLabels = isXbox ? ['Y', 'B', 'A', 'X'] : ['△', '○', '✕', '□'];
  const facePositions: Array<[number, number]> = [
    [104, -22],
    [138, 8],
    [104, 38],
    [70, 8],
  ];

  facePositions.forEach(([bx, by], idx) => {
    const id = isXbox
      ? ['y', 'b', 'a', 'x'][idx]
      : ['triangle', 'circle', 'cross', 'square'][idx];
    const lit = isActive([id, `btn_${id}`]);
    ctx.beginPath();
    ctx.arc(bx, by, 17, 0, Math.PI * 2);
    ctx.fillStyle = lit ? hexToRgba(accent, 0.85) : 'rgba(40,54,70,0.95)';
    ctx.fill();
    ctx.strokeStyle = lit ? 'rgba(255,255,255,0.9)' : 'rgba(150,180,205,0.45)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = lit ? '#04121c' : 'rgba(220,236,248,0.92)';
    ctx.font = '700 16px ui-sans-serif, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(faceLabels[idx], bx, by + 1);
  });
  ctx.textBaseline = 'alphabetic';

  // D-pad / left stick cluster.
  if (isPc || isMobile) {
    ctx.strokeStyle = 'rgba(140,180,210,0.45)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, -150, 40, 200, 54, 8);
    ctx.stroke();
    ctx.fillStyle = 'rgba(200,220,236,0.8)';
    ctx.font = '600 13px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(isPc ? 'W A S D  +  MOUSE' : 'TOUCH HUD', -50, 72);
  } else {
    ctx.beginPath();
    ctx.arc(-104, 12, 24, 0, Math.PI * 2);
    ctx.fillStyle = isActive(['l3', 'ls']) ? hexToRgba(accent, 0.8) : 'rgba(38,52,68,0.95)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(150,180,205,0.45)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // D-pad cross.
    const dx = -104;
    const dy = -46;
    ctx.fillStyle = isActive(['dpad_up', 'dpad_down', 'dpad_left', 'dpad_right', 'dpad'])
      ? hexToRgba(accent, 0.8)
      : 'rgba(44,58,74,0.95)';
    ctx.fillRect(dx - 7, dy - 20, 14, 40);
    ctx.fillRect(dx - 20, dy - 7, 40, 14);
  }

  // Bumpers / triggers.
  const lb = isActive(['l1', 'lb', 'lt']);
  const rb = isActive(['r1', 'rb', 'rt']);
  ctx.fillStyle = lb ? hexToRgba(accent, 0.85) : 'rgba(36,48,62,0.95)';
  roundRect(ctx, -152, -74, 92, 18, 9);
  ctx.fill();
  ctx.fillStyle = rb ? hexToRgba(accent, 0.85) : 'rgba(36,48,62,0.95)';
  roundRect(ctx, 60, -74, 92, 18, 9);
  ctx.fill();
  ctx.fillStyle = 'rgba(206,224,238,0.9)';
  ctx.font = '600 12px ui-monospace, SFMono-Regular, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(isXbox ? 'LB' : isPs ? 'L1' : 'LMB', -106, -61);
  ctx.fillText(isXbox ? 'RB' : isPs ? 'R1' : 'RMB', 106, -61);

  ctx.restore();
}

export class BoardSurface {
  readonly canvas: HTMLCanvasElement;
  readonly texture: THREE.CanvasTexture;

  private readonly ctx: CanvasRenderingContext2D;

  constructor(width = 1280, height = 720) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = width;
    this.canvas.height = height;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('Whiteboard surface 2D context unavailable');
    this.ctx = ctx;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    this.paint({
      lesson: null,
      stepIndex: 0,
      platform: 'ps5',
      activeButtonIds: [],
      highlight: null,
      image: null,
    });
  }

  paint(input: BoardPaintInput): void {
    const { ctx, canvas } = this;
    const w = canvas.width;
    const h = canvas.height;
    const lesson = input.lesson;
    const accent = lesson?.accentHex || ACCENT_FALLBACK;

    // Enamel white surface with a soft sheen.
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#f6f9fc');
    bg.addColorStop(0.7, '#eef4f9');
    bg.addColorStop(1, '#e4edf5');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(20,50,80,0.05)';
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    if (!lesson) {
      ctx.fillStyle = 'rgba(24,42,60,0.42)';
      ctx.font = '600 30px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Tap the board to load the active lesson', w / 2, h / 2);
      this.texture.needsUpdate = true;
      return;
    }

    const pad = 52;
    const step = lesson.steps[Math.min(input.stepIndex, Math.max(0, lesson.steps.length - 1))];

    // Heading
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(18,38,58,0.55)';
    ctx.font = '700 17px ui-sans-serif, system-ui, sans-serif';
    ctx.fillText(
      `${(lesson.code || 'LESSON').toUpperCase()} · ${lesson.gameName.toUpperCase()} · ${lesson.difficulty.toUpperCase()}`,
      pad,
      56,
    );

    ctx.fillStyle = '#0d1c2b';
    ctx.font = '700 38px ui-serif, Georgia, serif';
    const heading = wrapText(ctx, step ? step.title : lesson.title, w - pad * 2 - 300).slice(0, 2);
    heading.forEach((line, idx) => ctx.fillText(line, pad, 108 + idx * 44));

    ctx.strokeStyle = hexToRgba(accent, 0.85);
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(pad, 176);
    ctx.lineTo(pad + 132, 176);
    ctx.stroke();

    // Left column: ordered lesson steps.
    let y = 220;
    const columnW = w - pad * 2 - 340;
    ctx.font = '500 21px ui-sans-serif, system-ui, sans-serif';
    lesson.steps.slice(0, 6).forEach((item, idx) => {
      const isCurrent = idx === input.stepIndex;
      if (y > h - 96) return;
      if (isCurrent) {
        ctx.fillStyle = hexToRgba(accent, 0.12);
        roundRect(ctx, pad - 14, y - 26, columnW + 44, 58, 10);
        ctx.fill();
        ctx.strokeStyle = hexToRgba(accent, 0.5);
        ctx.lineWidth = 1.5;
        roundRect(ctx, pad - 14, y - 26, columnW + 44, 58, 10);
        ctx.stroke();
      }
      ctx.fillStyle = isCurrent ? hexToRgba(accent, 0.95) : 'rgba(30,60,90,0.42)';
      ctx.font = '700 20px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(String(idx + 1).padStart(2, '0'), pad, y);
      ctx.fillStyle = isCurrent ? '#0d1c2b' : 'rgba(26,48,68,0.68)';
      ctx.font = isCurrent
        ? '600 22px ui-sans-serif, system-ui, sans-serif'
        : '500 20px ui-sans-serif, system-ui, sans-serif';
      const line = wrapText(ctx, item.title, columnW - 34)[0] ?? item.title;
      ctx.fillText(line, pad + 42, y);
      y += idx === input.stepIndex ? 82 : 62;
    });

    // Right column: diagram card or lesson image.
    const cardX = w - pad - 306;
    const cardY = 210;
    const cardW = 306;
    const cardH = 330;
    ctx.fillStyle = 'rgba(12,32,50,0.06)';
    roundRect(ctx, cardX, cardY, cardW, cardH, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(20,50,80,0.16)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, cardX, cardY, cardW, cardH, 16);
    ctx.stroke();

    const platformLabel =
      DEVICE_PLATFORMS.find((entry) => entry.id === input.platform)?.brandName ?? 'Controller';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(18,40,60,0.72)';
    ctx.font = '700 15px ui-sans-serif, system-ui, sans-serif';
    ctx.fillText(platformLabel.toUpperCase(), cardX + cardW / 2, cardY + 30);

    if (input.image && input.image.complete && input.image.naturalWidth > 0) {
      const boxW = cardW - 28;
      const boxH = cardH - 92;
      const ratio = input.image.naturalWidth / input.image.naturalHeight;
      let drawW = boxW;
      let drawH = drawW / ratio;
      if (drawH > boxH) {
        drawH = boxH;
        drawW = drawH * ratio;
      }
      ctx.drawImage(
        input.image,
        cardX + (cardW - drawW) / 2,
        cardY + 46 + (boxH - drawH) / 2,
        drawW,
        drawH,
      );
    } else {
      drawControllerDiagram(
        ctx,
        cardX + 12,
        cardY + 46,
        cardW - 24,
        cardH - 108,
        input.platform,
        [
          ...input.activeButtonIds,
          ...(step?.inputHint ? [step.inputHint.toLowerCase()] : []),
        ],
        accent,
      );
    }

    // Active button legend for the current sequence.
    const buttons = DEVICE_BUTTONS[input.platform] ?? [];
    let legendY = cardY + cardH - 44;
    ctx.textAlign = 'left';
    buttons.slice(0, 4).forEach((button, idx) => {
      const lit = input.activeButtonIds.some((id) => id.toLowerCase() === button.id.toLowerCase());
      ctx.fillStyle = lit ? hexToRgba(accent, 0.9) : 'rgba(20,50,80,0.18)';
      roundRect(ctx, cardX + 16 + idx * 72, legendY, 62, 26, 8);
      ctx.fill();
      ctx.fillStyle = lit ? '#04121c' : 'rgba(24,48,70,0.8)';
      ctx.font = '600 12px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(button.label.slice(0, 9), cardX + 47 + idx * 72, legendY + 17);
    });

    // Footer
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(18,40,60,0.5)';
    ctx.font = '500 15px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText(
      `AIPETROS · STEP ${Math.min(input.stepIndex + 1, lesson.steps.length)} OF ${lesson.steps.length}`,
      pad,
      h - 38,
    );
    if (input.highlight) {
      ctx.textAlign = 'right';
      ctx.fillStyle = hexToRgba(accent, 0.9);
      ctx.font = '600 15px ui-sans-serif, system-ui, sans-serif';
      ctx.fillText(input.highlight.slice(0, 48), w - pad, h - 38);
    }

    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.texture.dispose();
  }
}