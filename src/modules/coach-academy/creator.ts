/**
 * The creation engine behind the cinematic coach page.
 *
 * Pipeline:
 * 1. `planCreation` reads the request with the vendored IntentClassifier and
 *    the local intent reading, choosing the scene, the template and the topic.
 * 2. `validatePlan` writes the plan as original UIX Maker blocks and checks
 *    them with the original `validateBlock` catalog.
 * 3. A scene renderer draws a complete self-contained HTML/CSS/JS creation
 *    (football tactics, pause menu, racing garage, tactical map, inventory,
 *    noir menu, gaming website, character sheet, playable racer, website,
 *    image, experience, concept or explainer).
 * 4. The result previews in a sandboxed iframe with no network at all.
 *
 * Everything is composed locally in demo mode: nothing here pretends that a
 * remote AI model generated it.
 */
import { planCreation, type CreationIntent, type ScenarioId } from './maker/classify';
import { designFor } from './maker/templates';
import { validatePlan } from './maker/blocks';
import { documentHtml, pick, type Palette, type SceneOutput } from './maker/core';
import { renderFootball } from './maker/scenes/football';
import { renderPause } from './maker/scenes/pause';
import { renderGarage } from './maker/scenes/garage';
import { renderTacticalMap } from './maker/scenes/tacticalMap';
import { renderTacticalBoard } from './maker/scenes/tacticalBoard';
import { renderWeaponIntel } from './maker/scenes/weaponIntel';
import { renderMissionGuide } from './maker/scenes/missionGuide';
import { renderStrategyMap } from './maker/scenes/strategyMap';
import { renderGameComparison } from './maker/scenes/gameComparison';
import { renderGamingTutorial } from './maker/scenes/gamingTutorial';
import { renderInventory } from './maker/scenes/inventory';
import { renderNoir } from './maker/scenes/noir';
import { renderGamingWebsite } from './maker/scenes/gamingWebsite';
import { renderCharacter } from './maker/scenes/character';
import { renderTactical } from './maker/scenes/tactical';
import { renderRacingGame } from './maker/scenes/racing';
import {
  renderConceptBoard,
  renderExperience,
  renderGameMenu,
  renderGenericWebsite,
  renderImagePoster,
  renderExplainer,
} from './maker/scenes/misc';
import type { Translator } from './strings';
import { isRtlLanguage, normalizeLanguage } from './language';
import {
  MEDIA_INSIGHTS_CSS,
  mediaInsightsHtml,
  mediaPalette,
  type MediaAnalysis,
} from './media';

export type CreationKind = 'website' | 'image' | 'interface' | 'experience' | 'concept' | 'explainer';
export type CreationStageId = 'understanding' | 'scene' | 'materialize' | 'ready';
export type CreationStatus = 'pending' | 'running' | 'done';
export type { CreationIntent, ScenarioId };

export interface CreationResult {
  id: string;
  kind: CreationKind;
  title: string;
  language: string;
  dir: 'rtl' | 'ltr';
  html: string;
  accent: string;
  analysis: MediaAnalysis | null;
  demo: true;
}

export interface CreateRequest {
  request: string;
  language: string;
  t: Translator;
  onStage?: (id: CreationStageId, status: CreationStatus) => void;
  media?: MediaAnalysis | null;
}

export function classifyCreation(request: string, language = 'en'): CreationKind {
  const text = request.toLowerCase();
  if (/\b(explain|what\s+is|how\s+does|why\s+(is|do|does))\b|توضیح\s*بده|چیست/i.test(text) && !/\b(create|design|build|make|generate)\b|بساز|طراحی/i.test(text)) {
    return 'explainer';
  }
  if (/\b(image|picture|poster|illustration|artwork)\b|تصویر|عکس|پوستر/i.test(text)) return 'image';
  if (/\b(character|mascot)\b|شخصیت|کاراکتر/i.test(text)) return 'image';
  if (/\b(game|gaming|interface|menu|hud|map|inventory|garage|tactics|formation)\b|بازی|رابط|منو|نقشه|گاراژ|تاکتیک|آرایش/i.test(text)) {
    return /\b(experience|animation|playable)\b|تجربه|انیمیشن/i.test(text) ? 'experience' : 'interface';
  }
  if (/\b(experience|interactive|html|css)\b|تجربه|تعاملی/i.test(text)) return 'experience';
  if (/\b(concept|mood\s*board|visual\s+direction)\b|کانسپت|مودبورد|مفهوم/i.test(text)) return 'concept';
  if (/\b(website|site|landing|page)\b|سایت|وب\s?سایت|صفحه|لندینگ/i.test(text)) return 'website';
  return language === 'fa' ? 'concept' : 'website';
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

interface SceneModule {
  palette: Palette;
  output: SceneOutput;
}

// A game's own palette tints the output where the title is recognised. The
// scene keeps its genre layout; these tokens swap the accent, glow and surface
// colours so the surface reads as that game's world.
const GAME_THEMES: Record<string, Partial<Palette>> = {
  'Counter-Strike 2': { accent: '#c8ff3d', accent2: '#38bdf8', bg: '#060a08', surface: '#0c1310', surface2: '#13201a' },
  'EA FC / FIFA': { accent: '#3ee07f', accent2: '#ffb020', bg: '#04100a', surface: '#091b11', surface2: '#0e2719' },
  'Grand Theft Auto': { accent: '#a3e635', accent2: '#ffd166', bg: '#07090c', surface: '#11161d', surface2: '#19212b' },
  'Need for Speed': { accent: '#ff3b30', accent2: '#ffb020', bg: '#09090b', surface: '#131316', surface2: '#1c1c21' },
  'Tomb Raider': { accent: '#e0b45c', accent2: '#3fb8a6', bg: '#06100e', surface: '#0c1a17', surface2: '#132724' },
  'Max Payne': { accent: '#e6c15a', accent2: '#c0392b', bg: '#080808', surface: '#121213', surface2: '#1b1b1d' },
  Minecraft: { accent: '#7bd94a', accent2: '#c79050', bg: '#0b120a', surface: '#152013', surface2: '#1f2e1b' },
  Valorant: { accent: '#ff4655', accent2: '#20e3d2', bg: '#0f1218', surface: '#171c24', surface2: '#222a34' },
  Fortnite: { accent: '#9b6cff', accent2: '#38bdf8', bg: '#0b0a18', surface: '#15122a', surface2: '#211c3c' },
  'League of Legends': { accent: '#c8aa6e', accent2: '#0ac8b9', bg: '#070d18', surface: '#0d1828', surface2: '#15263c' },
  'Dota 2': { accent: '#c23c2a', accent2: '#e5b35a', bg: '#0d0907', surface: '#1a1210', surface2: '#271c18' },
  'Cyberpunk 2077': { accent: '#fcee0a', accent2: '#00f0ff', bg: '#0d0a07', surface: '#181208', surface2: '#241d0e' },
  'Elden Ring': { accent: '#d9b45e', accent2: '#7a8cff', bg: '#090805', surface: '#15120c', surface2: '#211c14' },
  'Overwatch 2': { accent: '#f99e1a', accent2: '#40a9e0', bg: '#0a0d12', surface: '#121821', surface2: '#1b2330' },
  'Apex Legends': { accent: '#da292a', accent2: '#f2f2f2', bg: '#0b0b0b', surface: '#151515', surface2: '#202020' },
  'Rocket League': { accent: '#2a8cff', accent2: '#ff7a1a', bg: '#070b12', surface: '#0d1520', surface2: '#152130' },
  Forza: { accent: '#ff7a1a', accent2: '#38bdf8', bg: '#0a0c10', surface: '#12161e', surface2: '#1b2230' },
  'Genshin Impact': { accent: '#7dd3fc', accent2: '#f0c46a', bg: '#0b1018', surface: '#131c2a', surface2: '#1c293c' },
};

function renderScene(
  scenario: ScenarioId,
  plan: Awaited<ReturnType<typeof planCreation>>,
  design: ReturnType<typeof designFor>,
): SceneModule {
  const renderers: Record<string, () => SceneModule> = {
    'football-tactics': () => renderFootball(plan, design) as SceneModule,
    'tactical-command': () => renderTactical(plan, design) as SceneModule,
    'pause-menu': () => renderPause(plan, design) as SceneModule,
    'racing-garage': () => renderGarage(plan, design) as SceneModule,
    'tactical-map': () => renderTacticalMap(plan, design) as SceneModule,
    'tactical-board': () => renderTacticalBoard(plan, design) as SceneModule,
    'shooter-tactics': () => renderTacticalBoard(plan, design) as SceneModule,
    'weapon-intel': () => renderWeaponIntel(plan, design) as SceneModule,
    'mission-guide': () => renderMissionGuide(plan, design) as SceneModule,
    'strategy-map': () => renderStrategyMap(plan, design) as SceneModule,
    'game-comparison': () => renderGameComparison(plan, design) as SceneModule,
    'gaming-tutorial': () => renderGamingTutorial(plan, design) as SceneModule,
    inventory: () => renderInventory(plan, design) as SceneModule,
    'noir-menu': () => renderNoir(plan, design) as SceneModule,
    'gaming-website': () => renderGamingWebsite(plan, design) as SceneModule,
    'game-menu': () => renderGameMenu(plan, design) as SceneModule,
    'character-sheet': () => renderCharacter(plan, design) as SceneModule,
    'racing-game': () => renderRacingGame(plan, design) as SceneModule,
    'image-poster': () => renderImagePoster(plan, design) as SceneModule,
    experience: () => renderExperience(plan, design) as SceneModule,
    'concept-board': () => renderConceptBoard(plan, design) as SceneModule,
    explainer: () => renderExplainer(plan, design) as SceneModule,
    'generic-website': () => renderGenericWebsite(plan, design) as SceneModule,
  };
  const render = renderers[scenario] || renderers['generic-website'];
  return render();
}

export async function createCreation({
  request,
  language,
  t,
  onStage,
  media,
}: CreateRequest): Promise<CreationResult> {
  const clean = request.trim();
  const lang = normalizeLanguage(language);
  const dir: 'rtl' | 'ltr' = isRtlLanguage(lang) ? 'rtl' : 'ltr';
  const analyzed = media ?? null;

  onStage?.('understanding', 'running');
  const plan = await planCreation(clean, lang);
  // The plan must satisfy the original UIX Maker block catalog before it is
  // rendered. A validation failure never blocks the page: the scene still
  // renders, and the error stays available for diagnostics.
  const errors = validatePlan(plan);
  onStage?.('understanding', 'done');

  onStage?.('scene', 'running');
  const design = designFor(plan.templateKey, plan.isFa);
  const scene = renderScene(plan.scenario, plan, design);
  const basePalette: Palette = { ...scene.palette, ...(GAME_THEMES[plan.game] || {}) };
  // The photo or video was read first; the colours it shows lead the answer's
  // palette instead of the scene's own colours.
  const palette: Palette = analyzed && analyzed.readable
    ? { ...basePalette, ...mediaPalette(analyzed) }
    : basePalette;
  onStage?.('scene', 'done');

  onStage?.('materialize', 'running');
  const insight = analyzed ? mediaInsightsHtml(analyzed, t) : '';
  const html = documentHtml({
    lang,
    dir,
    title: `${plan.title} · ${t('brandSub')}`,
    creation: plan.scenario,
    palette,
    design,
    css: analyzed ? `${scene.output.css}\n${MEDIA_INSIGHTS_CSS}` : scene.output.css,
    body: analyzed ? `${insight}\n${scene.output.body}` : scene.output.body,
    script: scene.output.script,
  });
  await wait(420);
  onStage?.('materialize', 'done');

  onStage?.('ready', 'running');
  await wait(220);
  onStage?.('ready', 'done');

  if (errors.length && typeof console !== 'undefined') {
    console.warn('[UIX Maker] block validation:', errors.join('; '));
  }

  return {
    id: `${plan.scenario}-${plan.seed.toString(36)}`,
    kind: plan.kind as CreationKind,
    title: plan.title || pick(plan.isFa, 'Gaming creation', 'ساختهٔ گیمینگ'),
    language: lang,
    dir,
    html,
    accent: palette.accent,
    analysis: analyzed,
    demo: true,
  };
}
