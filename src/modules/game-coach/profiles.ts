/**
 * Genre profiles (Mission 07B).
 *
 * A profile selects the detection, NMS, tracking, confirmation and event
 * strategy for one kind of game. The profile is chosen from measured
 * evidence only (the matched game's family/genre, OCR words and, when
 * present, the verified detections). When the evidence is not sufficient the
 * selection falls back to `generic`, which keeps the Mission 07A behaviour
 * unchanged. No profile is forced without evidence; every selection lists
 * its evidence and a confidence, and the choice is deterministic.
 */
import type {
  GameRecord,
  GenreProfileKey,
  ProfileSelection,
  ProfileSignal,
  VisionClass,
} from './types';

export interface GenreProfileConfig {
  key: GenreProfileKey;
  label: string;
  labelFa: string;
  detection: {
    threshold: number;
    reliableConfidence: number;
    highConfidence: number;
    nmsIou: number;
    nmsContainment: number;
    confirmFrames: number;
    trackMoveMin: number;
    trackIouMin?: number;
    trackCenterMax?: number;
    /** Object-specific reliable confidence (by COCO class, lowercase). */
    classReliable: Record<string, number>;
    /** Object-specific high confidence (by COCO class, lowercase). */
    classHigh?: Record<string, number>;
    /** Rank boost used by NMS for this profile (by COCO class). */
    classRankBoost: Record<string, number>;
    /** Per-class NMS override (by COCO class). */
    classNms: Record<string, { iou: number; containment: number }>;
    /** Profile-specific COCO → game class mapping (by COCO class). */
    classOverrides?: Record<string, VisionClass>;
  };
  secondary: {
    model: 'yolos-tiny' | null;
    classes: string[];
  };
  expectedClasses: VisionClass[];
  eventStrategy: string;
}

export const PROFILE_ORDER: GenreProfileKey[] = [
  'sports',
  'racing',
  'fps',
  'third-person-action',
  'moba',
  'strategy',
  'platformer',
  'fighting',
  'generic',
];

const GENERIC_DETECTION: GenreProfileConfig['detection'] = {
  threshold: 0.35,
  reliableConfidence: 0.55,
  highConfidence: 0.65,
  nmsIou: 0.45,
  nmsContainment: 0.6,
  confirmFrames: 2,
  trackMoveMin: 0.04,
  classReliable: {},
  classRankBoost: {},
  classNms: {},
};

export const GENRE_PROFILES: Record<GenreProfileKey, GenreProfileConfig> = {
  generic: {
    key: 'generic',
    label: 'Generic / Unknown',
    labelFa: 'عمومی / نامشخص',
    detection: { ...GENERIC_DETECTION },
    secondary: { model: null, classes: [] },
    expectedClasses: [
      'player', 'enemy', 'teammate', 'person', 'weapon', 'health-item',
      'ammo-pickup', 'interactive-object', 'objective', 'vehicle', 'environment-object',
    ],
    eventStrategy: 'measured changes only (Mission 07A behaviour)',
  },
  sports: {
    key: 'sports',
    label: 'Sports',
    labelFa: 'ورزشی',
    detection: {
      threshold: 0.25,
      reliableConfidence: 0.55,
      highConfidence: 0.65,
      nmsIou: 0.4,
      nmsContainment: 0.5,
      confirmFrames: 2,
      trackMoveMin: 0.03,
      trackIouMin: 0.12,
      trackCenterMax: 0.24,
      classReliable: { 'sports ball': 0.2 },
      classHigh: { 'sports ball': 0.4 },
      classRankBoost: { 'sports ball': 0.35, person: 0.05 },
      classNms: { 'sports ball': { iou: 0.3, containment: 0.45 } },
      classOverrides: { 'sports ball': 'objective' },
    },
    secondary: { model: 'yolos-tiny', classes: ['sports ball', 'person'] },
    expectedClasses: ['player', 'enemy', 'teammate', 'person', 'objective', 'interactive-object', 'environment-object'],
    eventStrategy: 'sports: ball and player tracks, ball/player movement, possession candidate, scoring candidate',
  },
  racing: {
    key: 'racing',
    label: 'Racing',
    labelFa: 'مسابقه‌ای',
    detection: {
      ...GENERIC_DETECTION,
      classRankBoost: { bus: 0.12, car: 0.06, truck: 0.06 },
    },
    secondary: { model: null, classes: [] },
    expectedClasses: ['vehicle', 'environment-object', 'interactive-object', 'person'],
    eventStrategy: 'racing: vehicle tracks, relative position change, overtaking candidate, lap/fuel HUD progress',
  },
  fps: {
    key: 'fps',
    label: 'FPS / Shooter',
    labelFa: 'شوتر اول‌شخص',
    detection: { ...GENERIC_DETECTION },
    secondary: { model: null, classes: [] },
    expectedClasses: [
      'player', 'enemy', 'teammate', 'person', 'weapon', 'health-item',
      'ammo-pickup', 'objective', 'environment-object', 'interactive-object',
    ],
    eventStrategy: 'fps: enemy/player candidates, weapon and HUD indicators, crosshair-relative threat candidates, damage/elimination candidates',
  },
  'third-person-action': {
    key: 'third-person-action',
    label: 'Third-person action',
    labelFa: 'اکشن سوم‌شخص',
    detection: { ...GENERIC_DETECTION },
    secondary: { model: null, classes: [] },
    expectedClasses: ['player', 'enemy', 'teammate', 'person', 'weapon', 'health-item', 'objective', 'environment-object'],
    eventStrategy: 'character/opponent tracks, health/status changes, attack and movement candidates, scene transitions',
  },
  moba: {
    key: 'moba',
    label: 'MOBA',
    labelFa: 'موبا',
    detection: { ...GENERIC_DETECTION },
    secondary: { model: null, classes: [] },
    expectedClasses: ['player', 'enemy', 'teammate', 'person', 'objective', 'environment-object', 'interactive-object'],
    eventStrategy: 'unit/character tracks, team grouping, objective and HUD awareness, health-bar association when a bar is detected',
  },
  strategy: {
    key: 'strategy',
    label: 'Strategy / RTS',
    labelFa: 'استراتژی / RTS',
    detection: { ...GENERIC_DETECTION },
    secondary: { model: null, classes: [] },
    expectedClasses: ['player', 'enemy', 'teammate', 'person', 'objective', 'environment-object', 'interactive-object'],
    eventStrategy: 'unit/character tracks, team grouping, objective and resource HUD awareness',
  },
  platformer: {
    key: 'platformer',
    label: 'Platformer',
    labelFa: 'پلتفرمر',
    detection: { ...GENERIC_DETECTION },
    secondary: { model: null, classes: [] },
    expectedClasses: ['player', 'enemy', 'teammate', 'person', 'objective', 'environment-object', 'interactive-object'],
    eventStrategy: 'character/opponent tracks, movement candidates, scene transitions',
  },
  fighting: {
    key: 'fighting',
    label: 'Fighting',
    labelFa: 'مبارزه‌ای',
    detection: { ...GENERIC_DETECTION },
    secondary: { model: null, classes: [] },
    expectedClasses: ['player', 'enemy', 'person', 'health-item', 'environment-object'],
    eventStrategy: 'character/opponent tracks, health/status changes, attack candidates, round HUD awareness',
  },
};

const FAMILY_TO_PROFILE: Record<string, GenreProfileKey> = {
  'fps-shooter': 'fps',
  'racing-telemetry': 'racing',
  'sports-broadcast': 'sports',
  'tactical-strategy': 'strategy',
  'rpg-codex': 'third-person-action',
  'cinematic-story': 'third-person-action',
  'fighting': 'fighting',
};

const GENRE_TO_PROFILE: Record<string, GenreProfileKey> = {
  fps: 'fps',
  shooter: 'fps',
  battle_royale: 'fps',
  extraction_shooter: 'fps',
  hero_shooter: 'fps',
  tactical_shooter: 'fps',
  tactical_fps: 'fps',
  looter_shooter: 'fps',
  coop_shooter: 'fps',
  survival_fps: 'fps',
  arena_fps: 'fps',
  sci_fi_fps: 'fps',
  zombie_shooter: 'fps',
  destruction_shooter: 'fps',
  moba_shooter: 'fps',
  vehicle_combat: 'fps',
  sniper: 'fps',
  racing: 'racing',
  racing_sim: 'racing',
  sports: 'sports',
  sports_court: 'sports',
  sports_football_us: 'sports',
  sports_hockey: 'sports',
  sports_golf: 'sports',
  sports_wrestling: 'sports',
  party_royale: 'sports',
  moba: 'moba',
  strategy: 'strategy',
  rts: 'strategy',
  real_time_strategy: 'strategy',
  turn_based_strategy: 'strategy',
  tower_defense: 'strategy',
  tactics: 'strategy',
  '4x': 'strategy',
  fighting: 'fighting',
  fighter: 'fighting',
  platformer: 'platformer',
  platform: 'platformer',
  rpg: 'third-person-action',
  action_rpg: 'third-person-action',
  arpg: 'third-person-action',
  action_adventure: 'third-person-action',
  open_world: 'third-person-action',
  action: 'third-person-action',
  adventure: 'third-person-action',
  hack_and_slash: 'third-person-action',
  soulslike: 'third-person-action',
};

interface Cue {
  pattern: RegExp;
  weight: number;
}

const OCR_CUES: Record<GenreProfileKey, Cue[]> = {
  sports: [
    { pattern: /\bgoals?\b/i, weight: 1.5 },
    { pattern: /\bkick[\s-]?off\b/i, weight: 1.5 },
    { pattern: /\bpenalt(y|ies)\b/i, weight: 1.5 },
    { pattern: /\boffside\b/i, weight: 1.5 },
    { pattern: /\bformation\b/i, weight: 1.2 },
    { pattern: /\bstamina\b/i, weight: 1 },
    { pattern: /\bshots?\b/i, weight: 0.8 },
  ],
  racing: [
    { pattern: /\blap\b/i, weight: 1.5 },
    { pattern: /\bgear\b/i, weight: 1.2 },
    { pattern: /\bfuel\b/i, weight: 1.2 },
    { pattern: /\bkm\s*\/\s*h\b/i, weight: 1.5 },
    { pattern: /\bpit\b/i, weight: 1 },
    { pattern: /\b(position|pos)\s*\d/i, weight: 1.2 },
    { pattern: /\b(tyre|tire)\b/i, weight: 1 },
  ],
  fps: [
    { pattern: /\bspike\b/i, weight: 1.5 },
    { pattern: /\bplanted\b/i, weight: 1.2 },
    { pattern: /\bdefus(e|ing)\b/i, weight: 1.2 },
    { pattern: /\bammo\b/i, weight: 1 },
    { pattern: /\benem(y|ies)\b/i, weight: 1.2 },
    { pattern: /\bhostiles?\b/i, weight: 1.2 },
    { pattern: /\bround\b/i, weight: 0.8 },
  ],
  'third-person-action': [
    { pattern: /\bflask\b/i, weight: 1.2 },
    { pattern: /\bgrace\b/i, weight: 1.2 },
    { pattern: /\bboss\b/i, weight: 1.2 },
    { pattern: /\bsouls?\b/i, weight: 1 },
  ],
  moba: [
    { pattern: /\bgold\b/i, weight: 1.2 },
    { pattern: /\bminions?\b/i, weight: 1.5 },
    { pattern: /\bnexus\b/i, weight: 1.5 },
    { pattern: /\bancient\b/i, weight: 1.5 },
    { pattern: /\broshan\b/i, weight: 1.5 },
    { pattern: /\bbaron\b/i, weight: 1.5 },
    { pattern: /\blevel\b/i, weight: 0.8 },
  ],
  strategy: [
    { pattern: /\bwood\b/i, weight: 1.2 },
    { pattern: /\bfood\b/i, weight: 1.2 },
    { pattern: /\bpopulation\b/i, weight: 1.5 },
    { pattern: /\bresources?\b/i, weight: 1 },
    { pattern: /\bgold\b/i, weight: 0.8 },
  ],
  platformer: [
    { pattern: /\blives\b/i, weight: 1.2 },
    { pattern: /\bcoins?\b/i, weight: 1.2 },
    { pattern: /\brings?\b/i, weight: 0.8 },
  ],
  fighting: [
    { pattern: /\bcombo\b/i, weight: 1.2 },
    { pattern: /\bsuper\s+meter\b/i, weight: 1.5 },
    { pattern: /\bround\s+\d/i, weight: 1 },
  ],
  generic: [],
};

const DETECTION_CUES: Array<{ profile: GenreProfileKey; coco: string; weight: number; label: string }> = [
  { profile: 'sports', coco: 'sports ball', weight: 2, label: 'a sports ball was detected' },
  { profile: 'racing', coco: 'car', weight: 0.5, label: 'a car was detected' },
  { profile: 'racing', coco: 'bus', weight: 0.5, label: 'a bus was detected' },
];

export const PROFILE_SELECTION_THRESHOLD = 2;

export function profileConfig(key: GenreProfileKey): GenreProfileConfig {
  return GENRE_PROFILES[key] || GENRE_PROFILES.generic;
}

function cleanLines(lines: string[] | undefined): string {
  // OCR sometimes glues words and digits ("GOAL1-0", "LAP3/5"); a space is
  // inserted for cue matching only, no word is rewritten or invented.
  return (lines || [])
    .join(' ')
    .replace(/([A-Za-z])(\d)/g, '$1 $2')
    .replace(/(\d)([A-Za-z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Selects the genre profile deterministically from the available evidence.
 * Returns `generic` with `fallback: true` when the top score does not reach
 * the selection threshold.
 */
export function selectGenreProfile(input: {
  game?: GameRecord | null;
  ocrLines?: string[];
  detections?: Array<{ className: string; cocoClass: string; verified?: boolean; confidence: number }>;
}): ProfileSelection {
  const scores: Record<GenreProfileKey, number> = {
    sports: 0, racing: 0, fps: 0, 'third-person-action': 0, moba: 0,
    strategy: 0, platformer: 0, fighting: 0, generic: 0,
  };
  const evidence: ProfileSignal[] = [];
  const game = input.game || null;
  if (game) {
    const genreKey = String(game.genre || '').toLowerCase();
    const genreProfile = GENRE_TO_PROFILE[genreKey];
    if (genreProfile) {
      scores[genreProfile] += 3;
      evidence.push({
        source: 'game-match',
        detail: `matched game "${game.name}" genre "${genreKey}" → ${genreProfile}`,
        score: 3,
      });
    } else {
      const familyKey = (game.family && game.family.key) || '';
      const familyProfile = FAMILY_TO_PROFILE[familyKey];
      if (familyProfile) {
        scores[familyProfile] += 2.5;
        evidence.push({
          source: 'game-match',
          detail: `matched game "${game.name}" family "${familyKey}" → ${familyProfile}`,
          score: 2.5,
        });
      }
    }
  }
  const text = cleanLines(input.ocrLines);
  if (text) {
    for (const profile of PROFILE_ORDER) {
      for (const cue of OCR_CUES[profile] || []) {
        const match = text.match(cue.pattern);
        if (!match) continue;
        scores[profile] += cue.weight;
        evidence.push({
          source: 'ocr',
          detail: `OCR text "${match[0]}" supports ${profile}`,
          score: cue.weight,
        });
      }
    }
  }
  for (const det of input.detections || []) {
    const coco = String(det.cocoClass || '').toLowerCase();
    const className = String(det.className || '');
    for (const cue of DETECTION_CUES) {
      if (cue.coco !== coco) continue;
      if (cue.profile === 'sports' && !(className === 'objective' || det.verified)) continue;
      const weight = cue.weight + (cue.profile === 'sports' && det.verified ? 0.5 : 0);
      scores[cue.profile] += weight;
      evidence.push({ source: 'detection', detail: cue.label, score: weight });
    }
  }
  const candidates = PROFILE_ORDER.filter((key) => key !== 'generic' && scores[key] > 0)
    .map((profile) => ({ profile, score: Number(scores[profile].toFixed(2)) }))
    .sort((a, b) => b.score - a.score || PROFILE_ORDER.indexOf(a.profile) - PROFILE_ORDER.indexOf(b.profile));
  const top = candidates[0];
  if (!top || top.score < PROFILE_SELECTION_THRESHOLD) {
    return {
      profile: 'generic',
      label: GENRE_PROFILES.generic.label,
      labelFa: GENRE_PROFILES.generic.labelFa,
      confidence: 0,
      reason: 'no sufficient evidence for a genre profile; generic profile selected (fallback)',
      evidence,
      candidates,
      fallback: true,
    };
  }
  const config = GENRE_PROFILES[top.profile];
  return {
    profile: top.profile,
    label: config.label,
    labelFa: config.labelFa,
    confidence: Number(Math.min(0.95, 0.4 + top.score * 0.08).toFixed(2)),
    reason: `selected from measured evidence (${top.score} points): ${evidence
      .filter((entry) => entry.detail.includes(top.profile) || entry.source === 'detection')
      .map((entry) => entry.detail)
      .slice(0, 3)
      .join('; ')}`,
    evidence,
    candidates,
    fallback: false,
  };
}
