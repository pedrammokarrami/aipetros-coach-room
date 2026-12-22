/**
 * What the live coach receives: the HUD read from the screenshot.
 *
 * The screenshot itself is never uploaded. The page measures every HUD field
 * on the device (objective, health, ammo, timer, score, game identity) with
 * its confidence, source and reading time, and sends that packet with the
 * visitor's question and the last turn. When nothing was read, the packet
 * says so instead of filling the gap with invented values.
 *
 * Two shapes are built from the same fields:
 * - `buildCoachPrompt` is the question that travels to the live coach. The
 *   live service searches the question text, so the visible HUD values, the
 *   question, the reading time and the confidence come first and stay short.
 * - `buildCoachPacket` is the full evidence packet, kept for audits, tests
 *   and the evidence report (bounded to PROMPT_LIMIT characters).
 */
import type { CoachTurn, DetectionKind, GameMatch, ScreenshotRead } from './types';

export const PROMPT_LIMIT = 1900;
export const QUERY_LIMIT = 1500;

export interface HudField {
  kind: DetectionKind | 'game';
  text: string;
  confidence: number;
  source: string;
  at: string;
  confirmed: boolean;
}

const HUD_FIELD_ORDER: DetectionKind[] = [
  'objective',
  'health',
  'ammo',
  'timer',
  'score',
  'minimap',
  'prompt',
  'menu',
  'hud',
];

const RULES =
  'Rules: use only these screen values and known game knowledge; never invent a value, enemy position, door, mission or stage layout; say what was not read; steps must refer to these values.';

function clip(value: string, max: number): string {
  const clean = String(value ?? '').replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, Math.max(1, max - 1)).trim()}…`;
}

function isoTime(value: number): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString();
}

/**
 * The HUD fields measured on the device, in the order a coach reads them.
 * Every field keeps the confidence, source and reading time it was measured
 * with; a field that was not measured is simply absent.
 */
export function hudFieldsOf(read: ScreenshotRead | null, match: GameMatch): HudField[] {
  const at = read ? isoTime(read.createdAt) : '';
  const fields: HudField[] = [];
  if (read) {
    const seen = new Set<string>();
    const detections = [...read.detections].sort(
      (a, b) => HUD_FIELD_ORDER.indexOf(a.kind) - HUD_FIELD_ORDER.indexOf(b.kind),
    );
    for (const entry of detections) {
      if (!HUD_FIELD_ORDER.includes(entry.kind)) continue;
      const text = clip(entry.text || entry.label || '', 64);
      if (!text) continue;
      const key = `${entry.kind}:${text.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      fields.push({
        kind: entry.kind,
        text,
        confidence: Number(Math.max(0, Math.min(1, entry.confidence)).toFixed(2)),
        source: entry.evidence,
        at,
        confirmed: entry.evidence === 'ocr',
      });
      if (fields.length >= 8) break;
    }
  }
  if (match.game && fields.length < 9) {
    fields.push({
      kind: 'game',
      text: clip(match.game.name, 64),
      confidence: Number(Math.max(0, Math.min(1, match.confidence)).toFixed(2)),
      source: match.matchedBy,
      at,
      confirmed: !match.needsConfirmation,
    });
  }
  return fields;
}

function hudState(read: ScreenshotRead | null): { readable: boolean; reason: string } {
  if (!read) return { readable: false, reason: 'no screenshot was uploaded' };
  if (read.ocr.status !== 'native' && read.ocr.status !== 'tesseract') {
    return {
      readable: false,
      reason: `OCR ${read.ocr.status}${read.ocr.error ? `: ${clip(read.ocr.error, 80)}` : ''}`,
    };
  }
  if (read.ocr.lines.length === 0) return { readable: false, reason: 'OCR read no text' };
  return { readable: true, reason: '' };
}

function previousTurn(history: CoachTurn[]): string {
  const turn = history.slice(-1)[0];
  if (!turn) return '';
  return ` Earlier: Q: ${clip(turn.question, 80)} → A: ${clip(
    turn.answer.recommendedAction || turn.answer.currentSituation,
    110,
  )}.`;
}

function fieldDetail(fields: HudField[]): string {
  return fields
    .map(
      (field) =>
        `${field.kind} "${field.text}" (${Math.round(field.confidence * 100)}% ${field.source}${field.confirmed ? '' : ' unconfirmed'})`,
    )
    .join('; ');
}

function ocrSummary(read: ScreenshotRead | null): string {
  if (!read) return 'No screenshot was uploaded.';
  const lines = read.ocr.lines
    .filter((line) => line.confidence >= 0.2)
    .slice(0, 18)
    .map((line) => `"${clip(line.text, 70)}" (${Math.round(line.confidence * 100)}%)`);
  if (lines.length > 0) return lines.join('; ');
  if (read.ocr.status === 'unavailable') return `OCR unavailable: ${read.ocr.error || 'no text read'}`;
  return 'OCR ran and read no text.';
}

function detectionSummary(read: ScreenshotRead | null): string {
  if (!read || read.detections.length === 0) return 'none';
  return read.detections
    .slice(0, 12)
    .map(
      (entry) =>
        `${entry.kind}: "${clip(entry.text || entry.label, 48)}" at x=${Math.round(entry.box.x * 100)}%, y=${Math.round(entry.box.y * 100)}% (${entry.evidence}, ${Math.round(entry.confidence * 100)}%)`,
    )
    .join('; ');
}

/**
 * The question sent to the live coach. The visible HUD values, the visitor's
 * question, the reading time, the confidence range and the game identity
 * (with its confidence) lead, every value carries its kind and confidence,
 * and the rules forbid inventing a value that was not read.
 */
export function buildCoachPrompt(params: {
  question: string;
  language: string;
  gameMatch: GameMatch;
  screenshot: ScreenshotRead | null;
  history: CoachTurn[];
}): string {
  const { question, language, gameMatch, screenshot, history } = params;
  const game = gameMatch.game;
  const gameName = game
    ? `${clip(game.name, 60)} (${gameMatch.needsConfirmation ? 'unconfirmed' : 'confirmed'} ${Math.round(gameMatch.confidence * 100)}%)`
    : 'Game not confirmed — do not guess a game';
  const fields = hudFieldsOf(screenshot, gameMatch).filter((field) => field.kind !== 'game');
  const state = hudState(screenshot);
  const questionText = clip(question || 'What should I do next?', 200);
  const previous = previousTurn(history);
  let lead: string;
  if (state.readable && fields.length > 0) {
    const values = fields
      .map((field) => `${field.text} (${field.kind}, ${Math.round(field.confidence * 100)}%)`)
      .join(', ');
    const at = Array.from(new Set(fields.map((field) => field.at).filter(Boolean))).join(', ');
    const low = Math.round(Math.min(...fields.map((field) => field.confidence)) * 100);
    const high = Math.round(Math.max(...fields.map((field) => field.confidence)) * 100);
    lead =
      `${gameName}: ${values}. Question: ${questionText}${previous} ` +
      `(read ${at || 'no reading time'}, confidence ${low}-${high}%, language ${language}).`;
  } else if (!screenshot) {
    lead =
      `${gameName}: no HUD was read (no screenshot was uploaded). ` +
      `Question: ${questionText}${previous} (language ${language}).`;
  } else {
    lead =
      `${gameName}: no HUD was read (${state.reason}). ` +
      `Question: ${questionText}${previous} (language ${language}).`;
  }
  return clip(`${lead} ${RULES}`, QUERY_LIMIT);
}

/**
 * The full evidence packet: HUD fields with their reading time, confidence
 * and source, the OCR lines, the detected elements with positions and the
 * screen facts. Bounded to PROMPT_LIMIT characters.
 */
export function buildCoachPacket(params: {
  question: string;
  language: string;
  gameMatch: GameMatch;
  screenshot: ScreenshotRead | null;
  history: CoachTurn[];
}): string {
  const { question, language, gameMatch, screenshot, history } = params;
  const game = gameMatch.game;
  const gameLine = game
    ? `${game.name} (${game.family.label}, ${game.id}${gameMatch.needsConfirmation ? ', unconfirmed match' : ', confirmed'})`
    : 'unknown — no game was named or matched; do not guess a game';
  const recent = history
    .slice(-2)
    .map((turn) => `Q: ${clip(turn.question, 110)} → A: ${clip(turn.answer.recommendedAction || turn.answer.currentSituation, 150)}`)
    .join(' | ');
  const fields = hudFieldsOf(screenshot, gameMatch);
  const head = [
    'You are an AI game coach reading a screenshot analysed on the device.',
    `Language: ${language}. Answer in that language.`,
    `Game: ${gameLine}.`,
    `User question: ${clip(question || 'Analyse this screenshot and tell me what to do next.', 280)}`,
    `Previous turns: ${recent || 'none'}`,
    `Screen facts: ${screenshot ? clip(screenshot.facts.join(' '), 320) : 'no screenshot'}`,
    `HUD read at: ${screenshot ? isoTime(screenshot.createdAt) || 'unknown time' : 'no screenshot'}`,
    `HUD fields (confidence, source, confirmation): ${fields.length ? fieldDetail(fields) : 'none read'}`,
    `OCR text read from the screenshot: ${ocrSummary(screenshot)}`,
    `Detected elements (normalised coordinates): ${detectionSummary(screenshot)}`,
    `Objective text read by OCR: ${
      screenshot &&
      (screenshot.ocr.status === 'native' || screenshot.ocr.status === 'tesseract') &&
      screenshot.objectiveText
        ? `"${clip(screenshot.objectiveText, 120)}"`
        : 'not read'
    }`,
  ].join('\n');
  const tail =
    '\nRules: Use only the OCR/detected evidence and known game knowledge. Never invent an enemy position, door, mission name or stage layout the evidence does not show. Do not replace the visible objective with generic sensitivity or settings advice unless the HUD shows it. Give concrete steps that refer to the visible HUD text or region. If the screenshot is insufficient, say exactly what is missing and ask one specific question. Include real sources when available.';
  if (head.length + tail.length <= PROMPT_LIMIT) return `${head}${tail}`;
  const room = PROMPT_LIMIT - tail.length;
  if (room <= 60) return clip(`${head}${tail}`, PROMPT_LIMIT);
  return `${clip(head, room)}${tail}`;
}

export function followUpQuestions(params: {
  question: string;
  gameName: string;
  screenshot: ScreenshotRead | null;
  language: string;
}): string[] {
  const fa = String(params.language || '').toLowerCase().startsWith('fa');
  const out: string[] = [];
  if (params.gameName) {
    if (fa) {
      out.push(`در ${params.gameName} الان دقیقاً کجای مرحله ایستاده‌ای؟`);
      out.push('نام مرحله یا مأموریت یا چیپتر را روی صفحه چه نوشته؟');
    } else {
      out.push(`Where exactly are you standing in ${params.gameName} right now?`);
      out.push('What mission, chapter or stage name is written on screen?');
    }
  } else {
    if (fa) {
      out.push('این اسکرین‌شات از کدام بازی است؟ نام بازی را بنویس.');
      out.push('چه هدفی در این مرحله دنبال می‌کنی؟');
    } else {
      out.push('Which game is this screenshot from? Write its name.');
      out.push('What are you trying to achieve in this level?');
    }
  }
  if (
    params.screenshot &&
    params.screenshot.ocr.status !== 'native' &&
    params.screenshot.ocr.status !== 'tesseract'
  ) {
    out.push(
      fa
        ? 'متن HUD را دستی بنویس یا عکس واضح‌تری بفرست تا متن خوانده شود.'
        : 'Type the HUD text you can see, or upload a clearer screenshot so OCR can read it.',
    );
  } else if (!params.screenshot) {
    out.push(
      fa
        ? 'یک اسکرین‌شات از همان لحظهٔ بازی بفرست تا راهنما به تصویر وصل شود.'
        : 'Upload a screenshot of the moment you are in so the guide is tied to the image.',
    );
  }
  return out.slice(0, 4);
}
