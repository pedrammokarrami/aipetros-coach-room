/**
 * The reading of OCR words: which ones are an objective, a counter, a timer
 * or a prompt. Every classification carries the word that matched as its
 * evidence, so the UI can show why a line was marked.
 */
import type { Detection, DetectionKind, GameRecord, OcrLine } from './types';

export interface SignalMatch {
  kind: DetectionKind;
  matched: string;
  confidence: number;
  label: string;
  detail: string;
}

const DEFAULT_OBJECTIVE_WORDS = [
  'objective', 'mission', 'goal', 'target', 'defend', 'attack', 'capture', 'escort',
  'protect', 'rescue', 'destroy', 'survive', 'escape', 'extract', 'deliver', 'reach',
  'complete', 'return', 'follow', 'investigate', 'hold', 'secure', 'eliminate', 'find',
  'plant', 'defuse', 'spike planted', 'bomb planted',
  'هدف', 'مأموریت', 'ماموریت', 'نابودی', 'دفاع', 'حمل', 'نجات', 'فرار', 'پیدا', 'جمع', 'برسان', 'محافظت', 'پاکسازی', 'اشغال',
];

const MENU_WORDS = [
  'play', 'start', 'continue', 'resume', 'options', 'settings', 'difficulty', 'inventory',
  'equipment', 'loadout', 'shop', 'store', 'pause', 'quit', 'exit', 'back', 'select',
  'confirm', 'cancel', 'new game', 'load game', 'save game', 'main menu', 'multiplayer',
  'بازی', 'شروع', 'ادامه', 'تنظیمات', 'گزینه', 'کوله', 'تجهیزات', 'فروشگاه', 'توقف', 'خروج',
];

const PROMPT_WORDS = [
  'press', 'hold', 'click', 'tap', 'open', 'interact', 'use', 'talk', 'pick up', 'grab',
  'pull', 'push', 'enter', 'plant', 'defuse', 'revive', 'reload',
  'بزن', 'نگه دار', 'کلیک', 'باز کن', 'تعامل', 'استفاده', 'صحبت', 'بردار', 'بکش', 'فشار بده', 'وارد شو',
];

const HUD_WORDS = [
  'ammo', 'health', 'hp', 'armor', 'shield', 'kill', 'kills', 'deaths', 'round', 'score',
  'money', 'credits', 'timer', 'time', 'radar', 'minimap', 'compass', 'reload', 'weapon',
  'gold', 'mana', 'stamina', 'xp', 'level', 'lap', 'position', 'speed', 'gear', 'rpm',
  'bar', 'meter', 'combo', 'damage', 'gas', 'oxygen', 'hunger', 'thirst', 'population',
  'supply', 'minerals', 'wood', 'food', 'energy', 'cooldown', 'flask', 'potion', 'focus',
  'جان', 'سلامتی', 'مهمات', 'زره', 'سپر', 'کشته', 'دور', 'امتیاز', 'پول', 'زمان', 'نقشه',
  'طلا', 'مانا', 'استقامت', 'سطح', 'سرعت', 'دنده', 'جمعیت', 'منبع', 'سکه', 'نوار', 'کمبو',
];

function clean(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function hasWord(text: string, word: string): boolean {
  const cleanWord = clean(word).toLowerCase();
  if (!cleanWord) return false;
  const escaped = cleanWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}($|[^\\p{L}\\p{N}])`, 'iu').test(text);
}

function clampConfidence(value: number): number {
  return Math.max(0.3, Math.min(0.96, value));
}

export function classifyOcrText(
  rawText: string,
  game: GameRecord | null,
  baseConfidence = 0.7,
): SignalMatch | null {
  const text = clean(rawText);
  if (!text) return null;
  // Match with spacing normalised ("GOAL1-0" → "GOAL 1 - 0"); the displayed
  // reading keeps the original OCR words.
  const spaced = text
    .replace(/([A-Za-z])(\d)/g, '$1 $2')
    .replace(/(\d)([A-Za-z])/g, '$1 $2');
  const lower = spaced.toLowerCase();
  const objectiveWords = Array.from(
    new Set([...(game?.objectiveTerms || []), ...DEFAULT_OBJECTIVE_WORDS]),
  ).sort((a, b) => b.length - a.length);
  for (const word of objectiveWords) {
    if (!hasWord(lower, word)) continue;
    return {
      kind: 'objective',
      matched: word,
      confidence: clampConfidence(Math.max(baseConfidence, 0.68)),
      label: 'Objective text (OCR)',
      detail: `OCR read "${text}"; it contains the objective word "${word}".`,
    };
  }
  if (/\b(?:\d{1,2}:)?\d{1,2}:\d{2}\b/.test(spaced)) {
    const matched = (spaced.match(/\b(?:\d{1,2}:)?\d{1,2}:\d{2}\b/) || ['time'])[0];
    return {
      kind: 'timer',
      matched,
      confidence: clampConfidence(baseConfidence),
      label: 'Timer / clock (OCR)',
      detail: `OCR read a time value "${matched}" in "${text}".`,
    };
  }
  if (/\b(hp|health)\b\s*[:=\-]?\s*\d{1,4}\b|\b\d{1,4}\s*(hp|health)\b/i.test(spaced)) {
    const matched = (spaced.match(/\b(?:hp|health)\b\s*[:=\-]?\s*\d{1,4}|\b\d{1,4}\s*(?:hp|health)\b/i) || ['health'])[0];
    return {
      kind: 'health',
      matched,
      confidence: clampConfidence(baseConfidence),
      label: 'Health value (OCR)',
      detail: `OCR read a health value: "${matched}".`,
    };
  }
  if (/\b(ammo|mag|magazine|bullets)\b\s*[:=\-]?\s*\d{1,4}\b|\b\d{1,4}\s*\/\s*\d{1,4}\b/i.test(spaced)) {
    const matched = (spaced.match(/\b(?:ammo|mag|magazine|bullets)\b\s*[:=\-]?\s*\d{1,4}|\b\d{1,4}\s*\/\s*\d{1,4}\b/i) || ['ammo'])[0];
    return {
      kind: 'ammo',
      matched,
      confidence: clampConfidence(baseConfidence),
      label: 'Ammo / magazine value (OCR)',
      detail: `OCR read an ammo value: "${matched}".`,
    };
  }
  if (/\b\d{1,3}\s*[-:]\s*\d{1,3}\b/.test(spaced) || /\b(score|kills|gold|money)\b\s*[:=\-]?\s*\d{1,7}\b/i.test(spaced)) {
    const matched = (spaced.match(/\b\d{1,3}\s*[-:]\s*\d{1,3}\b|\b(?:score|kills|gold|money)\b\s*[:=\-]?\s*\d{1,7}\b/i) || ['score'])[0];
    return {
      kind: 'score',
      matched,
      confidence: clampConfidence(baseConfidence),
      label: 'Score / counter (OCR)',
      detail: `OCR read a score or counter: "${matched}".`,
    };
  }
  for (const word of PROMPT_WORDS) {
    if (!hasWord(lower, word)) continue;
    if (/\b(e|f|space|enter|use|interact)\b|press|hold|click|tap/i.test(lower) || text.length <= 42) {
      return {
        kind: 'prompt',
        matched: word,
        confidence: clampConfidence(baseConfidence * 0.95),
        label: 'Interaction prompt (OCR)',
        detail: `OCR read "${text}"; it contains the interaction word "${word}".`,
      };
    }
  }
  for (const word of MENU_WORDS) {
    if (!hasWord(lower, word)) continue;
    return {
      kind: 'menu',
      matched: word,
      confidence: clampConfidence(baseConfidence * 0.9),
      label: 'Menu text (OCR)',
      detail: `OCR read "${text}"; it contains the menu word "${word}".`,
    };
  }
  const hudWords = Array.from(new Set([...(game?.hudTerms || []), ...HUD_WORDS])).sort(
    (a, b) => b.length - a.length,
  );
  for (const word of hudWords) {
    if (!hasWord(lower, word)) continue;
    return {
      kind: /map|radar|مینی|نقشه/i.test(word) ? 'minimap' : 'hud',
      matched: word,
      confidence: clampConfidence(baseConfidence * 0.85),
      label: 'HUD text (OCR)',
      detail: `OCR read "${text}"; it contains the HUD word "${word}".`,
    };
  }
  return null;
}

export function ocrDetections(lines: OcrLine[], game: GameRecord | null): Detection[] {
  const out: Detection[] = [];
  for (const line of lines) {
    if (!line.box || line.text.length < 2) continue;
    const match = classifyOcrText(line.text, game, line.confidence);
    if (!match) continue;
    out.push({
      id: `ocr-${out.length + 1}`,
      kind: match.kind,
      box: line.box,
      label: match.label,
      detail: match.detail,
      confidence: Math.min(0.96, match.confidence),
      evidence: 'ocr',
      text: line.text,
    });
  }
  return out.slice(0, 18);
}

export function objectiveLineOf(lines: OcrLine[], game: GameRecord | null): string {
  const detection = ocrDetections(lines, game).find((entry) => entry.kind === 'objective');
  return detection?.text || '';
}

export function keywordsOf(lines: OcrLine[], game: GameRecord | null): string[] {
  const words = new Set<string>();
  for (const line of lines) {
    const match = classifyOcrText(line.text, game, line.confidence);
    if (match) words.add(match.matched);
  }
  return Array.from(words).slice(0, 16);
}
