/**
 * The learning side of the coach: controls, reference checklist, guides and
 * sources for the game that was actually matched. Nothing here invents a
 * stage: the checklist is the genre's reading checklist and the videos are
 * only the links the live coach found (or a YouTube search link).
 */
import { translateTexts } from '../coach-academy/translate';
import { controlsFor, type TemplateKey } from '../coach-academy/genre';
import type { Translator } from '../coach-academy/strings';
import { familyFromTemplateKey } from './family';
import { youtubeSearchUrl } from './videos';
import type {
  CoachSource,
  GameRecord,
  LearningPlanView,
  VideoGuide,
} from './types';

const FIGHTING_ROWS = [
  { actionKey: 'action.move', keyboard: 'A / D', gamepad: 'Left Stick', touch: 'Joystick' },
  { actionKey: 'action.primary', keyboard: 'J / LMB', gamepad: 'Square / X', touch: 'Light attack' },
  { actionKey: 'action.secondary', keyboard: 'K / RMB', gamepad: 'Triangle / Y', touch: 'Heavy attack' },
  { actionKey: 'action.dodge', keyboard: 'L / Space', gamepad: 'Circle / B', touch: 'Block / Dodge' },
  { actionKey: 'action.abilities', keyboard: 'U / I / O', gamepad: 'R1 / L1 / R2', touch: 'Special buttons' },
  { actionKey: 'action.menu', keyboard: 'Esc', gamepad: 'Options', touch: 'Pause' },
];

function isFa(language: string): boolean {
  return String(language || '').toLowerCase().startsWith('fa');
}

async function maybeTranslate(texts: string[], language: string): Promise<string[]> {
  if (!texts.length) return texts;
  const base = String(language || 'en').toLowerCase().split(/[-_]/)[0];
  // English and Persian reference steps are built in; other languages use
  // the same keyless translation chain as the rest of the page.
  if (!base || base === 'en' || base === 'fa') return texts;
  try {
    return await translateTexts(texts, base);
  } catch {
    return texts;
  }
}

export async function buildLearningPlan(params: {
  game: GameRecord | null;
  templateKey: TemplateKey;
  query: string;
  language: string;
  t: Translator;
  videos: VideoGuide[];
}): Promise<LearningPlanView> {
  const { game, templateKey, query, language, t } = params;
  const family = game?.family || familyFromTemplateKey(templateKey);
  const key = game?.templateKey || family.templateKey;
  const fa = isFa(language);
  const controlsKey = game?.family.controlKind || family.controlKind;
  const rows = controlsKey === 'fighting' ? FIGHTING_ROWS : controlsFor(key);
  const controls = rows.map((row) => ({
    action: t(row.actionKey),
    keyboard: row.keyboard,
    gamepad: row.gamepad,
    touch: row.touch,
  }));

  const descriptionSource = game?.description || family.hudProfile;
  const checklist = family.referenceSteps[fa ? 'fa' : 'en'].slice(0, 4);
  const translated = await maybeTranslate([descriptionSource], language);
  const steps = checklist.map((line) => ({
    title: line,
    detail: '',
  }));

  const sources: CoachSource[] = [];
  if (game) {
    for (const source of game.sources) sources.push(source);
    if (!sources.some((source) => source.url === family.sourceUrl)) {
      sources.push({
        title: fa ? family.sourceLabel : family.sourceLabel,
        url: family.sourceUrl,
        provider: 'Genre reference',
      });
    }
  } else {
    sources.push({
      title: 'AIGAMERIA game catalogue',
      url: '/api/v1/games',
      provider: 'AIGAMERIA',
    });
  }

  const queryText = [game?.name || '', query].filter(Boolean).join(' ').trim() || 'game guide';
  const videoSearchUrl = youtubeSearchUrl(`${queryText} tutorial`, language);
  const imageSearchUrl = `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(`${queryText} map guide`)}`;

  return {
    gameName: game?.name || '',
    gameKnown: Boolean(game),
    templateKey: key,
    description: translated[0] || descriptionSource,
    platforms: game?.platforms || [],
    objectiveVocabulary: (game?.objectiveTerms || family.objectiveTerms).slice(0, 8),
    hudProfile: game?.hudProfile || family.hudProfile,
    beginnerSteps: steps,
    controls,
    videos: params.videos,
    videoSearchUrl,
    imageSearchUrl,
    sources,
    accent: game?.accentHex || '#38bdf8',
  };
}
