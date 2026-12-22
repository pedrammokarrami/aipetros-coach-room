/**
 * The evidence packet sent to the live coach.
 *
 * The screenshot itself is never uploaded: only what the page measured on the
 * device (OCR lines, HUD candidates, screen facts) travels, together with the
 * visitor's question and the last turns. The prompt tells the coach to tie
 * every step to that evidence and to say when the evidence is not enough.
 */
import type { CoachTurn, GameMatch, ScreenshotRead } from './types';

export const PROMPT_LIMIT = 1900;

function clip(value: string, max: number): string {
  const clean = String(value ?? '').replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, Math.max(1, max - 1)).trim()}…`;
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

export function buildCoachPrompt(params: {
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
  const head = [
    'You are an AI game coach reading a screenshot analysed on the device.',
    `Language: ${language}. Answer in that language.`,
    `Game: ${gameLine}.`,
    `User question: ${clip(question || 'Analyse this screenshot and tell me what to do next.', 280)}`,
    `Previous turns: ${recent || 'none'}`,
    `Screen facts: ${screenshot ? clip(screenshot.facts.join(' '), 320) : 'no screenshot'}`,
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
  const room = PROMPT_LIMIT - head.length - tail.length;
  if (room <= 60) return clip(`${head}${tail}`, PROMPT_LIMIT);
  return `${head}${tail}`;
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
