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
  demo: true;
}

export interface CreateRequest {
  request: string;
  language: string;
  t: Translator;
  onStage?: (id: CreationStageId, status: CreationStatus) => void;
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
}: CreateRequest): Promise<CreationResult> {
  const clean = request.trim();
  const lang = normalizeLanguage(language);
  const dir: 'rtl' | 'ltr' = isRtlLanguage(lang) ? 'rtl' : 'ltr';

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
  onStage?.('scene', 'done');

  onStage?.('materialize', 'running');
  const html = documentHtml({
    lang,
    dir,
    title: `${plan.title} · ${t('brandSub')}`,
    creation: plan.scenario,
    palette: scene.palette,
    design,
    css: scene.output.css,
    body: scene.output.body,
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
    accent: scene.palette.accent,
    demo: true,
  };
}
