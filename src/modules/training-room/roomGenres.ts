/**
 * Room genres — Sport, Story, Strategy, Shooter and Racing.
 *
 * A genre never changes the room's geometry: it re-dresses the same studio with
 * a different colour/light palette and a different set of wall posters, so the
 * three stations stay exactly where the coaching session expects them.
 */
import * as THREE from 'three';

export type RoomGenre = 'sport' | 'story' | 'strategy' | 'shooter' | 'racing';

export const ROOM_GENRES: RoomGenre[] = ['sport', 'story', 'strategy', 'shooter', 'racing'];

export interface GenrePoster {
  title: string;
  subtitle: string;
}

export interface GenreTheme {
  id: RoomGenre;
  label: string;
  tagline: string;
  /** Room breathing colour behind everything. */
  bg: number;
  wallTint: number;
  floorTint: number;
  /** Holographic accent used by the strips, trims and poster rules. */
  accent: number;
  keyLight: number;
  rimLight: number;
  ambient: number;
  /** Real game art shown in the room's photo frames. */
  posterUrls: string[];
  posters: GenrePoster[];
}

export const GENRE_THEMES: Record<RoomGenre, GenreTheme> = {
  sport: {
    id: 'sport',
    label: 'Sport',
    tagline: 'Match-day film room',
    bg: 0x0a0f0c,
    wallTint: 0x1f2a22,
    floorTint: 0x1a2019,
    accent: 0x4ade80,
    keyLight: 0xfff3d6,
    rimLight: 0x34d399,
    ambient: 0xa8a08c,
    posterUrls: [
      '/posters/sport/hoops.jpg',
      '/posters/sport/stadium.jpg',
      '/posters/sport/pitch.jpg',
    ],
    posters: [
      { title: 'Reading the Pick & Roll', subtitle: 'Spacing · timing · finish' },
      { title: 'Pressing Triggers', subtitle: 'Regain shape after the turnover' },
      { title: 'Set-Piece Routes', subtitle: 'Runners, blocks and second balls' },
    ],
  },
  story: {
    id: 'story',
    label: 'Story',
    tagline: 'Narrative design studio',
    bg: 0x100b16,
    wallTint: 0x271f31,
    floorTint: 0x1e1824,
    accent: 0xc084fc,
    keyLight: 0xffe8c8,
    rimLight: 0xa855f7,
    ambient: 0xa89a9e,
    posterUrls: [
      '/posters/story/war-room.jpg',
      '/posters/story/arcane.jpg',
      '/posters/story/ring.jpg',
    ],
    posters: [
      { title: 'Three-Act Structure', subtitle: 'Setup · confrontation · resolution' },
      { title: 'Character Wants vs Needs', subtitle: 'Pressure that forces the change' },
      { title: 'Quest Design Loops', subtitle: 'Hook, escalation, payoff' },
    ],
  },
  strategy: {
    id: 'strategy',
    label: 'Strategy',
    tagline: 'Command & tactics board',
    bg: 0x080c11,
    wallTint: 0x1b2229,
    floorTint: 0x171c22,
    accent: 0x38bdf8,
    keyLight: 0xfff4e0,
    rimLight: 0x8b5cf6,
    ambient: 0x9fa6b2,
    posterUrls: [
      '/posters/strategy/objective-pit.jpg',
      '/posters/strategy/bunker.jpg',
      '/posters/strategy/tactical-world.jpg',
    ],
    posters: [
      { title: 'Economy & Tempo', subtitle: 'When to fight, when to farm' },
      { title: 'Map Control Layers', subtitle: 'Vision, rotations, flanks' },
      { title: 'Fog of War Reading', subtitle: 'Inferring intent from information' },
    ],
  },
  shooter: {
    id: 'shooter',
    label: 'Shooter',
    tagline: 'Aim & recoil lab',
    bg: 0x110c09,
    wallTint: 0x2a2018,
    floorTint: 0x211915,
    accent: 0xfb923c,
    keyLight: 0xfff0dc,
    rimLight: 0xf97316,
    ambient: 0xab9a8c,
    posterUrls: [
      '/posters/shooter/ascent.jpg',
      '/posters/shooter/smoke.jpg',
      '/posters/shooter/sniper.jpg',
    ],
    posters: [
      { title: 'Crosshair Placement', subtitle: 'Pre-aim the angle, not the wall' },
      { title: 'Recoil Compensation', subtitle: 'Pattern, pull-down, reset' },
      { title: 'Peek & Clear', subtitle: 'Shoulder, swing, trade' },
    ],
  },
  racing: {
    id: 'racing',
    label: 'Racing',
    tagline: 'Telemetry & line study',
    bg: 0x10100a,
    wallTint: 0x292617,
    floorTint: 0x201d12,
    accent: 0xfacc15,
    keyLight: 0xfff8de,
    rimLight: 0x38bdf8,
    ambient: 0xaba78c,
    posterUrls: [
      '/posters/racing/paddock.jpg',
      '/posters/racing/keyart.jpg',
      '/posters/racing/weapon-studio.jpg',
    ],
    posters: [
      { title: 'The Racing Line', subtitle: 'Entry · apex · exit' },
      { title: 'Brake & Throttle Trace', subtitle: 'Trail braking into the apex' },
      { title: 'Tyre & Fuel Windows', subtitle: 'Stint planning under pressure' },
    ],
  },
};

const posterCache = new Map<string, THREE.CanvasTexture>();

function hex(value: number): string {
  return `#${value.toString(16).padStart(6, '0')}`;
}

/** Procedural wall poster for a genre (no asset download, tiny VRAM cost). */
export function posterTexture(genre: RoomGenre, index: number): THREE.CanvasTexture {
  const cacheKey = `${genre}-${index}`;
  const cached = posterCache.get(cacheKey);
  if (cached) return cached;

  const theme = GENRE_THEMES[genre];
  const poster = theme.posters[index % theme.posters.length];
  const width = 384;
  const height = 544;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas context unavailable');

  // Deep tinted paper.
  const base = ctx.createLinearGradient(0, 0, width, height);
  base.addColorStop(0, hex(theme.bg));
  base.addColorStop(0.55, '#070b11');
  base.addColorStop(1, '#03060a');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, width, height);

  // Genre-specific line art.
  ctx.save();
  ctx.strokeStyle = `${hex(theme.accent)}55`;
  ctx.lineWidth = 2;
  if (genre === 'sport') {
    ctx.beginPath();
    ctx.arc(width / 2, 300, 132, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(width / 2, 168);
    ctx.lineTo(width / 2, 432);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(width / 2, 300, 52, 0, Math.PI * 2);
    ctx.stroke();
  } else if (genre === 'story') {
    for (let i = 0; i < 9; i += 1) {
      ctx.beginPath();
      ctx.moveTo(48, 190 + i * 26);
      ctx.bezierCurveTo(150, 150 + i * 26, 234, 230 + i * 26, 336, 190 + i * 26);
      ctx.stroke();
    }
  } else if (genre === 'strategy') {
    for (let x = 48; x <= width - 48; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 170);
      ctx.lineTo(x, 434);
      ctx.stroke();
    }
    for (let y = 170; y <= 434; y += 44) {
      ctx.beginPath();
      ctx.moveTo(48, y);
      ctx.lineTo(width - 48, y);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(150, 236, 9, 0, Math.PI * 2);
    ctx.arc(268, 330, 9, 0, Math.PI * 2);
    ctx.stroke();
  } else if (genre === 'shooter') {
    ctx.beginPath();
    ctx.arc(width / 2, 300, 96, 0, Math.PI * 2);
    ctx.stroke();
    for (const [dx, dy] of [
      [0, -1],
      [0, 1],
      [-1, 0],
      [1, 0],
    ] as const) {
      ctx.beginPath();
      ctx.moveTo(width / 2 + dx * 66, 300 + dy * 66);
      ctx.lineTo(width / 2 + dx * 124, 300 + dy * 124);
      ctx.stroke();
    }
  } else {
    for (let i = 0; i < 14; i += 1) {
      ctx.beginPath();
      ctx.moveTo(36, 190 + i * 19);
      ctx.quadraticCurveTo(width / 2, 250 + i * 26, width - 36, 170 + i * 19);
      ctx.stroke();
    }
  }
  ctx.restore();

  // Accent rule + genre word.
  ctx.fillStyle = hex(theme.accent);
  ctx.fillRect(40, 66, 84, 6);
  ctx.font = '700 44px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = '#f4f8fc';
  ctx.fillText(theme.label.toUpperCase(), 40, 132);

  // Poster title, wrapped by hand so it stays inside the frame.
  ctx.font = '700 34px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  const words = poster.title.split(' ');
  let line = '';
  let y = 372;
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > width - 80 && line) {
      ctx.fillText(line, 40, y);
      line = word;
      y += 42;
    } else {
      line = next;
    }
  }
  ctx.fillText(line, 40, y);

  ctx.font = '500 20px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = 'rgba(226,236,255,0.72)';
  ctx.fillText(poster.subtitle, 40, height - 74);

  ctx.font = '600 15px "IBM Plex Mono", ui-monospace, monospace';
  ctx.fillStyle = `${hex(theme.accent)}cc`;
  ctx.fillText(`AIGAMERIA · ${theme.tagline.toUpperCase()}`, 40, height - 40);

  // Fine print grain so it reads as printed paper, not a flat fill.
  for (let i = 0; i < 1400; i += 1) {
    ctx.fillStyle = `rgba(255,255,255,${0.01 + Math.random() * 0.03})`;
    ctx.fillRect(Math.random() * width, Math.random() * height, 1.2, 1.2);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  posterCache.set(cacheKey, texture);
  return texture;
}
