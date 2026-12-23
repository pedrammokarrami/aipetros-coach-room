/**
 * Parsing the model's structured coach analysis.
 *
 * Models sometimes wrap JSON in a code fence or add a short sentence around
 * it, and some providers use snake_case keys. This parser accepts both,
 * normalises every field to the CoachAnalysis shape, and refuses an empty
 * response instead of filling it with made-up content.
 */
import { MultimodalError, type CoachAnalysis } from './types';

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function pick(record: Record<string, unknown>, ...keys: string[]): unknown {
  for (const key of keys) {
    if (key in record && record[key] !== undefined && record[key] !== null) return record[key];
  }
  return undefined;
}

function asString(value: unknown): string {
  if (typeof value === 'string') return value.replace(/\s+/g, ' ').trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
}

function asStringList(value: unknown, limit = 12): string[] {
  const source = Array.isArray(value) ? value : typeof value === 'string' ? [value] : [];
  const out: string[] = [];
  for (const entry of source) {
    let text = '';
    if (typeof entry === 'string') text = asString(entry);
    else {
      const record = asRecord(entry);
      if (record) {
        text = asString(
          pick(record, 'text', 'value', 'label', 'event', 'claim', 'mistake', 'opportunity', 'step', 'item'),
        );
      }
    }
    if (text && !out.includes(text)) out.push(text);
    if (out.length >= limit) break;
  }
  return out;
}

function asConfidence(value: unknown, fallback = 0.5): number {
  if (typeof value === 'string') {
    const lower = value.trim().toLowerCase();
    if (lower === 'high') return 0.9;
    if (lower === 'medium') return 0.65;
    if (lower === 'low') return 0.3;
    const parsed = Number(lower.replace('%', '').trim());
    if (Number.isFinite(parsed)) {
      return Math.max(0, Math.min(1, parsed > 1 ? parsed / 100 : parsed));
    }
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.max(0, Math.min(1, value > 1 ? value / 100 : value));
  }
  return fallback;
}

function confidenceLabel(value: unknown): CoachAnalysis['confidence'] {
  const score = asConfidence(value, 0.5);
  if (score >= 0.75) return 'high';
  if (score >= 0.45) return 'medium';
  return 'low';
}

function objectList<T>(value: unknown, map: (record: Record<string, unknown>) => T | null, limit = 10): T[] {
  if (!Array.isArray(value)) return [];
  const out: T[] = [];
  for (const entry of value) {
    const record = asRecord(entry);
    if (!record) continue;
    const mapped = map(record);
    if (mapped) out.push(mapped);
    if (out.length >= limit) break;
  }
  return out;
}

/** Find the first balanced JSON object in a model response. */
export function extractJsonObject(text: string): unknown {
  const clean = String(text || '').trim();
  if (!clean) throw new MultimodalError('The model returned an empty response.', 'empty_response');
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(clean);
  const candidates = [fenced ? fenced[1].trim() : '', clean];
  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      const parsed = JSON.parse(candidate) as unknown;
      const record = asRecord(parsed);
      if (record) return record;
    } catch {
      // Fall through to balanced-brace extraction below.
    }
    const start = candidate.indexOf('{');
    if (start < 0) continue;
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let index = start; index < candidate.length; index += 1) {
      const char = candidate[index];
      if (inString) {
        if (escaped) escaped = false;
        else if (char === '\\') escaped = true;
        else if (char === '"') inString = false;
        continue;
      }
      if (char === '"') inString = true;
      else if (char === '{') depth += 1;
      else if (char === '}') {
        depth -= 1;
        if (depth === 0) {
          try {
            const parsed = JSON.parse(candidate.slice(start, index + 1)) as unknown;
            const record = asRecord(parsed);
            if (record) return record;
          } catch {
            // Try another candidate.
          }
          break;
        }
      }
    }
  }
  throw new MultimodalError(
    'The model did not return a valid JSON analysis.',
    'invalid_json',
  );
}

export function normalizeAnalysis(raw: unknown, fallbackLanguage = 'en'): CoachAnalysis {
  const root = asRecord(raw);
  if (!root) throw new MultimodalError('The model response was not an object.', 'invalid_json');
  const nested = asRecord(pick(root, 'analysis', 'result', 'data')) || root;

  const gameRecord = asRecord(pick(nested, 'game')) || {};
  const playerRecord = asRecord(pick(nested, 'player')) || {};
  const teachingRecord = asRecord(pick(nested, 'teaching', 'coachTeaching')) || {};
  const hudRaw = pick(nested, 'hud', 'hud_readings', 'hudReadings');
  const hud = Array.isArray(hudRaw)
    ? hudRaw
        .map((entry) => {
          const record = asRecord(entry);
          if (!record) return null;
          const label = asString(pick(record, 'label', 'name', 'field', 'kind'));
          const value = asString(pick(record, 'value', 'text', 'reading'));
          if (!label && !value) return null;
          return {
            label: label || 'HUD',
            value,
            confidence: asConfidence(pick(record, 'confidence')),
            visible: pick(record, 'visible') !== false,
          };
        })
        .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry))
        .slice(0, 14)
    : [];

  const visibleEvents = objectList(
    pick(nested, 'visibleEvents', 'visible_events', 'events'),
    (record) => {
      const event = asString(pick(record, 'event', 'description', 'change', 'text'));
      if (!event) return null;
      return {
        timestamp: asString(pick(record, 'timestamp', 'time', 'at', 'frame')) || 'now',
        event,
        evidence: asString(pick(record, 'evidence', 'detail', 'basis')),
      };
    },
    14,
  );

  const mistakes = objectList(
    pick(nested, 'mistakes', 'errors'),
    (record) => {
      const mistake = asString(pick(record, 'mistake', 'issue', 'text', 'description'));
      if (!mistake) return null;
      return {
        mistake,
        evidence: asString(pick(record, 'evidence', 'detail', 'basis')),
        impact: asString(pick(record, 'impact', 'result', 'why')),
      };
    },
    8,
  );

  const opportunities = objectList(
    pick(nested, 'opportunities', 'chances'),
    (record) => {
      const opportunity = asString(pick(record, 'opportunity', 'chance', 'text', 'description'));
      if (!opportunity) return null;
      return {
        opportunity,
        evidence: asString(pick(record, 'evidence', 'detail', 'basis')),
        action: asString(pick(record, 'action', 'next', 'recommendation')),
      };
    },
    8,
  );

  const inferences = objectList(
    pick(nested, 'inferences', 'deductions'),
    (record) => {
      const claim = asString(pick(record, 'claim', 'inference', 'text', 'description'));
      if (!claim) return null;
      return {
        claim,
        basis: asString(pick(record, 'basis', 'evidence', 'reason')),
        confidence: asConfidence(pick(record, 'confidence')),
      };
    },
    12,
  );

  const facts = asStringList(pick(nested, 'facts', 'visibleFacts', 'visible_facts'), 16);
  const unknowns = asStringList(pick(nested, 'unknowns', 'uncertainties', 'missing'), 12);
  const steps = asStringList(pick(nested, 'steps', 'nextSteps', 'next_steps'), 10);
  const followUps = asStringList(pick(nested, 'followUps', 'follow_ups', 'questions'), 6);
  const gameName = asString(pick(gameRecord, 'name', 'title', 'game'));
  const gameGenre = asString(pick(gameRecord, 'genre', 'family', 'type'));
  const gameConfidence = asConfidence(pick(gameRecord, 'confidence'), 0);
  const gameEvidence = asStringList(pick(gameRecord, 'evidence', 'cues', 'reasons'), 8);

  const situation = asString(pick(nested, 'situation', 'currentSituation', 'current_situation', 'summary'));
  const recommendedAction = asString(
    pick(nested, 'recommendedAction', 'recommended_action', 'nextAction', 'next_action', 'action'),
  );
  const objective = asString(pick(nested, 'objective', 'goal', 'mission'));
  const environment = asString(pick(nested, 'environment', 'scene', 'map'));
  const playerDescription = asString(pick(playerRecord, 'description', 'character', 'avatar'));
  const playerState = asString(pick(playerRecord, 'state', 'status', 'role'));
  const teachingConcept = asString(pick(teachingRecord, 'concept', 'topic', 'title'));
  const teachingExplanation = asString(pick(teachingRecord, 'explanation', 'why', 'lesson'));
  const teachingDrill = asString(pick(teachingRecord, 'drill', 'practice', 'exercise'));

  const combinedFacts = [...facts];
  for (const item of hud) {
    const line = item.value ? `${item.label}: ${item.value}` : item.label;
    if (line && !combinedFacts.includes(line)) combinedFacts.push(line);
  }

  const analysis: CoachAnalysis = {
    language: asString(pick(nested, 'language', 'lang', 'answer_language')) || fallbackLanguage,
    game: {
      name: gameName,
      genre: gameGenre,
      confidence: gameConfidence,
      evidence: gameEvidence,
    },
    hud,
    player: {
      description: playerDescription,
      state: playerState,
    },
    environment,
    visibleEvents,
    situation,
    mistakes,
    opportunities,
    objective,
    recommendedAction,
    steps,
    teaching: {
      concept: teachingConcept,
      explanation: teachingExplanation,
      drill: teachingDrill,
    },
    facts: combinedFacts.slice(0, 20),
    inferences,
    unknowns,
    confidence: confidenceLabel(pick(nested, 'confidence')),
    followUps,
  };

  const usable =
    Boolean(analysis.situation) ||
    Boolean(analysis.recommendedAction) ||
    analysis.steps.length > 0 ||
    analysis.facts.length > 0 ||
    analysis.visibleEvents.length > 0 ||
    analysis.game.name !== '';
  if (!usable) {
    throw new MultimodalError(
      'The model returned JSON without a usable analysis (no situation, action, steps or visible facts).',
      'empty_analysis',
    );
  }
  return analysis;
}

export function parseCoachAnalysis(text: string, fallbackLanguage = 'en'): CoachAnalysis {
  return normalizeAnalysis(extractJsonObject(text), fallbackLanguage);
}
