/**
 * The Petros Coach multimodal prompt.
 *
 * The prompt is written for a vision/video model that receives the actual
 * uploaded media. It asks for one strict JSON object that detects the game
 * and genre, reads HUD/player/environment, lists visible events (with
 * timestamps for video), analyses the situation, names mistakes and
 * opportunities, recommends the next action, teaches the player, and keeps
 * visible facts separate from inference and unknowns.
 */
import type { VisualInput } from './types';

export const MULTIMODAL_PROMPT_VERSION = 'petros-coach-multimodal-v1';

export const COACH_ANALYSIS_SCHEMA = `{
  "language": "BCP-47 code of the answer language",
  "game": {"name": "", "genre": "", "confidence": 0.0, "evidence": [""]},
  "hud": [{"label": "", "value": "", "confidence": 0.0, "visible": true}],
  "player": {"description": "", "state": ""},
  "environment": "",
  "visibleEvents": [{"timestamp": "0.0s / frame N / now", "event": "", "evidence": ""}],
  "situation": "",
  "mistakes": [{"mistake": "", "evidence": "", "impact": ""}],
  "opportunities": [{"opportunity": "", "evidence": "", "action": ""}],
  "objective": "",
  "recommendedAction": "",
  "steps": [""],
  "teaching": {"concept": "", "explanation": "", "drill": ""},
  "facts": [""],
  "inferences": [{"claim": "", "basis": "", "confidence": 0.0}],
  "unknowns": [""],
  "confidence": "high",
  "followUps": [""]
}`;

export const COACH_SYSTEM_PROMPT = `You are Petros Coach, a world-class esports and video-game coach.
You receive an uploaded screenshot/photo or a gameplay video/frame sequence, plus the player's question, known game context and previous conversation.

Your only source of visual truth is the attached media. Read the actual image or video frames carefully before answering.

What you must do:
1. Identify the game and genre when possible; list the visual cues you used. If the game cannot be identified, say so and lower the confidence instead of guessing.
2. Read the HUD, player character, weapons/items, objective, counters and environment that are actually visible. Never invent a HUD value, enemy position, map name, door, mission or event that the media does not show.
3. For a video or a frame sequence, follow the frames in chronological order, cite timestamps or frame indices, and describe only changes that are visible between frames.
4. Analyse the current situation: what is happening, what matters right now, and what is uncertain.
5. Identify concrete mistakes and missed opportunities, each tied to visible evidence.
6. Recommend the next action and an ordered step-by-step plan that a player can execute from this state.
7. Teach at the player's level: explain the concept, why it matters, and a short drill or practice habit.
8. Separate visible facts from inferences from unknowns. Put only directly visible/legible things in "facts"; put deductions in "inferences" with their basis and confidence; put what the media does not prove in "unknowns".
9. Answer in the user's requested language (use the language code given by the user message).
10. If the media is not a game screenshot, is too small/blurry, or does not show enough to coach, say that honestly in situation/unknowns and suggest what to upload next.

Output format:
Return ONLY one valid JSON object matching the requested schema. No markdown fences, no prose before or after the JSON. Use empty strings/arrays for fields that do not apply. Keep every string concise and concrete.`;

export interface CoachPromptInput {
  question: string;
  language: string;
  languageName?: string;
  gameName?: string;
  gameGenre?: string;
  previousTurns?: Array<{ question: string; answer: string }>;
  auxiliaryHud?: string;
  visual: VisualInput;
  promptVersion?: string;
}

function clip(value: string, max: number): string {
  const clean = String(value || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).trim()}…`;
}

export function buildCoachUserPrompt(input: CoachPromptInput): string {
  const { question, language, gameName, gameGenre, previousTurns, auxiliaryHud, visual } = input;
  const lines: string[] = [];
  lines.push(`Prompt version: ${input.promptVersion || MULTIMODAL_PROMPT_VERSION}`);
  lines.push(`Answer language: ${language}${input.languageName ? ` (${input.languageName})` : ''}`);
  if (gameName) lines.push(`Known game context: ${clip(gameName, 120)}${gameGenre ? ` — ${clip(gameGenre, 80)}` : ''}`);
  else lines.push('Known game context: not selected by the user; detect it from the media if possible.');
  lines.push(`Player question: ${clip(question || 'Analyse this media and tell me what to do next.', 800)}`);
  const turns = (previousTurns || []).slice(-2);
  if (turns.length) {
    lines.push('Previous conversation:');
    for (const turn of turns) {
      lines.push(`- Q: ${clip(turn.question, 160)} | A: ${clip(turn.answer, 220)}`);
    }
  } else {
    lines.push('Previous conversation: none.');
  }
  lines.push(
    `Media: ${visual.kind} "${clip(visual.name || 'upload', 120)}" (${visual.mimeType || 'unknown type'}` +
      `${visual.width && visual.height ? `, ${visual.width}x${visual.height}` : ''}` +
      `${typeof visual.durationSec === 'number' ? `, ${visual.durationSec.toFixed(1)}s` : ''}` +
      `).`,
  );
  if (visual.kind === 'video') {
    if (visual.nativeVideo && visual.dataUrl) {
      lines.push('A native video file is attached. Watch it as a video and cite timestamps for events.');
    } else {
      const frames = visual.frames || [];
      lines.push(
        `The video was sampled into ${frames.length} frame(s) in chronological order; each frame is preceded by its timestamp. Reason across the whole sequence, not just the last frame.`,
      );
    }
  }
  if (auxiliaryHud && auxiliaryHud.trim()) {
    lines.push(
      `Optional local OCR/pixel context (auxiliary only, may be wrong; the media is the primary truth): ${clip(auxiliaryHud, 1200)}`,
    );
  }
  lines.push('Return only the JSON object matching this schema:');
  lines.push(COACH_ANALYSIS_SCHEMA);
  return lines.join('\n');
}

export function buildCoachPromptPair(input: CoachPromptInput): {
  system: string;
  user: string;
  version: string;
} {
  return {
    system: COACH_SYSTEM_PROMPT,
    user: buildCoachUserPrompt(input),
    version: input.promptVersion || MULTIMODAL_PROMPT_VERSION,
  };
}
