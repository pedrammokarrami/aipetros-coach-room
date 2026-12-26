/**
 * Reading the request before generating.
 *
 * The original IntentClassifier classifies the goal (boss guide, mission,
 * controls, strategy, build, resource, tutorial). On top of it this module
 * separates what the visitor wants to see: an explanation, a visual design, an
 * interactive interface, a playable game or a complete website, and which
 * scene fits the words. Never every request is treated as a text page.
 */
import { IntentClassifier } from '../generator/vendor/src/engine/IntentClassifier.js';
import { refineIntent, templateKeyFor } from '../genre';
import type { TemplateKey } from '../genre';
import { hashOf, pick } from './core';

export type CreationKind = 'website' | 'image' | 'interface' | 'experience' | 'concept' | 'explainer';

export type CreationIntent = 'explanation' | 'visual-design' | 'interface' | 'playable-game' | 'website' | 'experience';

export type ScenarioId =
  | 'football-tactics'
  | 'tactical-command'
  | 'shooter-tactics'
  | 'weapon-intel'
  | 'mission-guide'
  | 'strategy-map'
  | 'game-comparison'
  | 'gaming-tutorial'
  | 'coach-lesson'
  | 'pause-menu'
  | 'racing-garage'
  | 'tactical-map'
  | 'inventory'
  | 'noir-menu'
  | 'gaming-website'
  | 'game-menu'
  | 'character-sheet'
  | 'racing-game'
  | 'generic-website'
  | 'image-poster'
  | 'experience'
  | 'concept-board'
  | 'explainer';

export interface CreationPlan {
  request: string;
  language: string;
  isFa: boolean;
  scenario: ScenarioId;
  kind: CreationKind;
  intent: CreationIntent;
  templateKey: TemplateKey;
  engineTemplate: TemplateKey;
  engineIntent: string;
  topic: string;
  game: string;
  title: string;
  seed: number;
}

const CREATION_VERB = /\b(create|design|build|make|generate|generate|prototype|develop|draw)\b|بساز|بسازید|طراحی|درست\s*کن|تولید\s*کن|بکش/i;
const COACH_QUESTION = /\b(how\s+(to|do|can|should|would)\b|how\s+do\s+you|teach\s+me|show\s+me\s+how|help\s+me|explain\s+how)\b|چطوری|چطور|چگونه|چه\s*طور|یاد\s*بده|آموزش\s*بده|نحوهٔ?|راهنمایی\s*کن/i;
const COACH_MECHANIC = /\b(press|pressing|dribble|dribbling|shoot|shooting|finish|finishing|pass|passing|defend|defending|tackle|jockey|drift|drifting|aim|aiming|crosshair|headshot|recoil|spray|combo|parry|dodge|boss|craft|crafting|build|redstone|rotate|rotation|position|positioning)\b|پرس|دریبل|شوت|ضربه|پاس|دفاع|تکل|دریفت|نشانه|هدشات|اسپری|کمبو|جاخالی|پری|باس|ساخت|کرافت|روتیشن|پوزیشن/i;
const EXPLAIN_WORDS = /\b(explain|what\s+is|what\s+are|what\s+does|how\s+does|how\s+do|why\s+(is|do|does)|tell\s+me\s+about)\b|توضیح\s*بده|چیست|چیه|چگونه|چطور|چرا|یعنی\s*چی/i;
const IMAGE_WORDS = /\b(image|picture|poster|illustration|artwork|wallpaper|key\s*art)\b|تصویر|عکس|پوستر|طرح\s*گرافیکی/i;
const NOT_IMAGE = /\b(interface|website|web\s*site|editor|menu|inventory|screen|hud|page)\b|رابط|وب\s?سایت|منو|اینونتوری/i;

const SCENARIOS: Array<{
  id: ScenarioId;
  label: [string, string];
  pattern: RegExp;
}> = [
  {
    id: 'character-sheet',
    label: ['Character Profile', 'پروفایل شخصیت'],
    pattern: /\b(character\s+(design|sheet|concept|creator|art|guide|profile)|game\s+character|hero\s+concept|mascot\s+design)\b|(طراحی|راهنمای|پروفایل|معرفی)\s*شخصیت|شخصیت\s*(بازی|قهرمان)|کاراکتر\s*(بازی|قهرمان)|کانسپت\s*شخصیت/i,
  },
  {
    id: 'weapon-intel',
    label: ['Weapon Intelligence', 'اطلاعات اسلحه'],
    pattern: /\b(weapon\s+(analysis|intelligence|guide|profile|stats)|gun\s+(analysis|guide)|rifle\s+(analysis|guide)|loadout\s+analysis|weapon\s+compare)\b|تحلیل\s*(اسلحه|سلاح)|راهنمای\s*(اسلحه|سلاح|تفنگ)|(اسلحه|سلاح|تفنگ)(\s*(تحلیل|راهنما|مشخصات))?|weapon/i,
  },
  {
    id: 'game-comparison',
    label: ['Gaming Comparison', 'مقایسهٔ بازی‌ها'],
    pattern: /\b(game\s+comparison|compare\s+(two\s+)?games?|games?\s+comparison|versus|game\s+vs\s+game|comparison\s+table)\b|مقایسه\s*(بازی|گیمینگ)|مقایسهٔ?\s*بازی|مقایسه|compare/i,
  },
  {
    id: 'strategy-map',
    label: ['Strategy Blueprint', 'نقشهٔ استراتژی'],
    pattern: /\b(strategy\s+(map|blueprint|guide|plan|analysis)|game\s+strategy|strategy\s+game|sports?\s+strategy)\b|نقشهٔ?\s*استراتژی|استراتژی|برنامه\s*استراتژی|نقشه\s*استراتژی/i,
  },
  {
    id: 'mission-guide',
    label: ['Mission Intelligence', 'اطلاعات مأموریت'],
    pattern: /\b(mission\s+(guide|briefing|intelligence|walkthrough|plan)|walkthrough|mission\s+route)\b|راهنمای\s*مأموریت|شرح\s*مأموریت|مأموریت|مرحله|کمپین/i,
  },
  {
    id: 'gaming-tutorial',
    label: ['Interactive Tutorial', 'آموزش تعاملی'],
    pattern: /\b(interactive\s+tutorial|gaming\s+tutorial|game\s+tutorial|tutorial|teach\s+me|how\s+to\s+play|step\s+by\s+step\s+guide)\b|آموزش\s*(تعاملی|بازی|گیمینگ)?|آموزش|راهنمای\s*آموزشی/i,
  },
  {
    id: 'shooter-tactics',
    label: ['Tactical Analysis', 'تحلیل تاکتیکی'],
    pattern: /\b(shooter\s+tactics?|fps\s+tactics?|tactical\s+board|attack\s+route|route\s+plan|map\s+and\s+route|shooter\s+map|tactics?\s+of\s+a?\s*shooter)\b|تاکتیک\s*(یک\s*)?(بازی\s*)?شوتر|شوتر\s*تاکتیک|نقشه\s*(و|با)\s*مسیر|مسیر\s*حمله|نقاط\s*(حمله|دفاع)|تخته\s*تاکتیکی/i,
  },
  {
    id: 'tactical-map',
    label: ['Tactical Map', 'نقشهٔ تاکتیکی'],
    pattern: /\b(counter[\s-]*strike|\bcs2\b|\bcs:?go\b|cs\s*2|tactical\s+map|strike\s+map|game\s+map|world\s+map|map\s+screen|minimap|callout(s)?\s+map|utility\s+lineups?)\b|کانتر\s*استرایک|نقشه\s*تاکتیکی|نقشه\s*کانتر|نقشه\s*بازی|نقشه\s*جهان/i,
  },
  {
    id: 'football-tactics',
    label: ['Tactical Analysis', 'تحلیل تاکتیکی'],
    pattern: /\b(fifa|fc\s?2[0-9]|football|soccer|formation|4-3-3|4-4-2|3-5-2|4-2-3-1|sports?|basketball|volleyball|nba)\b|فوتبال|فوتبالی|ورزشی|ورزش\s*(تیمی|گروهی)|آرایش\s*(تیم|فوتبال)|ترکیب\s*(تیم|فوتبال|بارسا|رئال|باشگاه)|ترکیب|بارسا|رئال|لیورپول|تاکتیک\s*فوتبال|استراتژی.*ورزشی/i,
  },
  {
    id: 'pause-menu',
    label: ['Game pause menu', 'منوی توقف بازی'],
    pattern: /\b(gta|grand\s+theft\s+auto|pause\s+menu|paused\s+game)\b|منوی\s*توقف|منوی\s*پاز|مکث\s*بازی/i,
  },
  {
    id: 'racing-garage',
    label: ['Racing garage', 'گاراژ مسابقه'],
    pattern: /\b(need\s+for\s+speed|\bnfs\b|racing\s+garage|car\s+garage|garage|tuning\s+shop)\b|گاراژ|تونینگ|گاراژ\s*ماشین|نیاز\s*فور\s*اسپید/i,
  },
  {
    id: 'racing-game',
    label: ['Playable racing game', 'بازی مسابقه‌ای قابل بازی'],
    pattern: /\b(racing\s+game|race\s+game|driving\s+game|car\s+game|racing\s+prototype)\b|بازی\s*مسابقه|بازی\s*رانندگی|بازی\s*ماشین|مسابقه\s*ماشین/i,
  },
  {
    id: 'inventory',
    label: ['Game inventory interface', 'رابط کوله‌پشتی بازی'],
    pattern: /\b(tomb\s+raider|inventory\s+(interface|screen|system|ui)|inventory|backpack\s+screen|loadout\s+screen)\b|اینونتوری|کوله‌پشتی|کوله\s?پشتی|انبار\s*تجهیزات|تومب\s*ریدر/i,
  },
  {
    id: 'noir-menu',
    label: ['Noir game menu', 'منوی بازی نوآر'],
    pattern: /\b(max\s+payne|noir\s+menu|noir\s+game\s+menu|bullet\s+time\s+menu)\b|مکس\s*پین|منوی\s*نوآر|منوی\s*سیاه/i,
  },
  {
    id: 'gaming-website',
    label: ['Gaming Experience', 'تجربهٔ گیمینگ'],
    pattern: /\b(gaming\s+website|game\s+website|gaming\s+site|game\s+site|esports\s+(website|site|platform)|gaming\s+platform|gaming\s+landing)\b|وب\s?سایت\s*(بازی|گیمینگ)|سایت\s*گیمینگ|سایت\s*بازی|پلتفرم\s*گیمینگ/i,
  },
  {
    id: 'tactical-command',
    label: ['Strategy Blueprint', 'نقشهٔ استراتژی'],
    pattern: /\b(tactics?\s+(interface|screen|editor|board|hud)|game\s+tactics?|tactical\s+(interface|strategy|command|screen|hud)|strategy\s+(interface|game)|squad\s+tactics|command\s+screen)\b|رابط\s*تاکتیکی|صفحه\s*تاکتیک|تاکتیک\s*بازی|استراتژی\s*بازی|فرمان\s*تاکتیکی/i,
  },
  {
    id: 'game-menu',
    label: ['Game menu interface', 'رابط منوی بازی'],
    pattern: /\b(game\s+menu|main\s+menu|start\s+menu|game\s+interface|game\s+ui|game\s+hud|hud\s+interface|game\s+start\s+screen)\b|منوی\s*بازی|منوی\s*اصلی|رابط\s*بازی|رابط\s*کاربری\s*بازی|صفحه\s*بازی/i,
  },
];

const TEMPLATE_FOR: Record<ScenarioId, TemplateKey> = {
  'football-tactics': 'sports-broadcast',
  'tactical-command': 'tactical-strategy',
  'shooter-tactics': 'fps-shooter',
  'weapon-intel': 'fps-shooter',
  'mission-guide': 'tactical-strategy',
  'strategy-map': 'tactical-strategy',
  'game-comparison': 'cinematic-story',
  'gaming-tutorial': 'simulation-dashboard',
  'coach-lesson': 'simulation-dashboard',
  'pause-menu': 'simulation-dashboard',
  'racing-garage': 'racing-telemetry',
  'tactical-map': 'fps-shooter',
  inventory: 'cinematic-story',
  'noir-menu': 'cinematic-story',
  'gaming-website': 'fps-shooter',
  'game-menu': 'cinematic-story',
  'character-sheet': 'rpg-codex',
  'racing-game': 'racing-telemetry',
  'generic-website': 'cinematic-story',
  'image-poster': 'cinematic-story',
  experience: 'simulation-dashboard',
  'concept-board': 'rpg-codex',
  explainer: 'tactical-strategy',
};

const KIND_FOR: Record<ScenarioId, CreationKind> = {
  'football-tactics': 'interface',
  'tactical-command': 'interface',
  'shooter-tactics': 'interface',
  'weapon-intel': 'interface',
  'mission-guide': 'interface',
  'strategy-map': 'interface',
  'game-comparison': 'interface',
  'gaming-tutorial': 'interface',
  'pause-menu': 'interface',
  'racing-garage': 'interface',
  'tactical-map': 'interface',
  inventory: 'interface',
  'noir-menu': 'interface',
  'gaming-website': 'interface',
  'game-menu': 'interface',
  'character-sheet': 'interface',
  'racing-game': 'experience',
  'generic-website': 'interface',
  'image-poster': 'image',
  experience: 'experience',
  'concept-board': 'concept',
  explainer: 'explainer',
  'coach-lesson': 'interface',
};

const INTENT_FOR: Record<ScenarioId, CreationIntent> = {
  'football-tactics': 'interface',
  'tactical-command': 'interface',
  'shooter-tactics': 'interface',
  'weapon-intel': 'interface',
  'mission-guide': 'interface',
  'strategy-map': 'interface',
  'game-comparison': 'interface',
  'gaming-tutorial': 'interface',
  'pause-menu': 'interface',
  'racing-garage': 'interface',
  'tactical-map': 'interface',
  inventory: 'interface',
  'noir-menu': 'interface',
  'gaming-website': 'interface',
  'game-menu': 'interface',
  'character-sheet': 'interface',
  'racing-game': 'playable-game',
  'generic-website': 'interface',
  'image-poster': 'visual-design',
  experience: 'experience',
  'concept-board': 'visual-design',
  explainer: 'explanation',
  'coach-lesson': 'interface',
};

const GAME_NAMES: Array<[RegExp, string]> = [
  [/\b(fifa|fc\s?2[0-9]|ea\s+fc)\b|فیفا/i, 'EA FC / FIFA'],
  [/\b(counter[\s-]*strike|\bcs2\b|\bcs:?go\b)\b|کانتر\s*استرایک|کانتر\s*۲/i, 'Counter-Strike 2'],
  [/\b(gta|grand\s+theft\s+auto)\b|جی\s*تی\s*ای/i, 'Grand Theft Auto'],
  [/\b(need\s+for\s+speed|\bnfs\b)\b|نید\s*فور\s*اسپید|نیدفوراسپید/i, 'Need for Speed'],
  [/\btomb\s+raider\b|تومب\s*ریدر/i, 'Tomb Raider'],
  [/\bmax\s+payne\b|مکس\s*پین/i, 'Max Payne'],
  [/\bminecraft\b|ماین\s*کرفت/i, 'Minecraft'],
  [/\bvalorant\b|والورانت/i, 'Valorant'],
  [/\bfortnite\b|فورتنایت/i, 'Fortnite'],
  [/\b(league\s+of\s+legends|lol)\b|لیگ\s*آو\s*لجندز|لیگ\s*افسانه/i, 'League of Legends'],
  [/\bdota\s?2\b|دوتا\s*۲|دوتا\s*2/i, 'Dota 2'],
  [/\bcyberpunk\b|سایبرپانک/i, 'Cyberpunk 2077'],
  [/\b(elden\s+ring|dark\s+souls)\b|الدن\s*رینگ|دارک\s*سولز/i, 'Elden Ring'],
  [/\boverwatch\b|اورواچ/i, 'Overwatch 2'],
  [/\bapex\s+legends\b|ایپکس/i, 'Apex Legends'],
  [/\brocket\s+league\b|راکت\s*لیگ/i, 'Rocket League'],
  [/\bforza\b|فورتزا/i, 'Forza'],
  [/\b(genshin\s+impact|roblox)\b|جینشین/i, 'Genshin Impact'],
];

function cleanTopic(request: string, isFa: boolean): string {
  let text = request.trim();
  text = text
    .replace(/^(please\s+)?(create|make|design|build|generate|develop|draw|show\s+me|عین\s+این)\s+/i, '')
    .replace(/^(لطفاً\s+)?(یک|یه)?\s*(رابط|منوی|وب\s?سایت|سایت|تصویر|تجربه|کانسپت|صفحه|طراحی|بساز|بسازید)\s*/i, '')
    .replace(/^(a|an|the|my)\s+/i, '')
    .replace(/\b(please|for me|in html and css|with html and css)\b/gi, '')
    .replace(/\b(website|web\s*site|landing\s*page|web\s*page|site|page)\b(\s+(for|about|of))?/gi, '')
    .replace(/\b(for|about|of|on|my)\s+/gi, '')
    .replace(/(وب\s?سایت|وب‌سایت|سایت|صفحه|لندینگ)(\s*(برای|دربارهٔ|درباره|از))?/g, '')
    .replace(/^برای\s+/g, '')
    .replace(/\s*(بساز|بسازید|طراحی کن|درست کن|تولید کن)\s*$/g, '')
    .replace(/[.!?]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) text = pick(isFa, 'your idea', 'ایدهٔ تو');
  return text.length > 64 ? `${text.slice(0, 61)}…` : text;
}

function scenarioFor(request: string): ScenarioId | null {
  const text = request.toLowerCase();
  if (IMAGE_WORDS.test(text) && !NOT_IMAGE.test(text) && !/\b(interface|menu|garage|inventory|editor)\b/i.test(text)) {
    return 'image-poster';
  }
  for (const entry of SCENARIOS) {
    if (entry.pattern.test(text)) return entry.id;
  }
  const websiteWords = /\b(website|web\s*site|landing\s*page|web\s*page|site|landing)\b|وب[\s\u200c-]?سایت|سایت|لندینگ/i.test(text);
  const interfaceWords = /\b(interface|editor|menu|garage|inventory|hud|screen|app)\b|رابط|ویرایشگر|منو|گاراژ|اینونتوری|کوله[\s\u200c-]?پشتی/i.test(text);
  if (websiteWords && !interfaceWords) {
    if (/\b(gaming|game|esports|gamer)\b|گیمینگ|گیم\b|بازی/i.test(text)) return 'gaming-website';
    return 'generic-website';
  }
  if (/\b(gaming|esports|gamer|game\s+news)\b|گیمینگ|گیم/i.test(text)) return 'gaming-website';
  if (/\b(experience|html|css|interactive|animation|scene)\b|تجربه|تعاملی|انیمیشن/i.test(text) && CREATION_VERB.test(text)) {
    return 'experience';
  }
  if (/\b(concept|mood\s*board|visual\s+direction|mood)\b|کانسپت|مودبورد|مفهوم/i.test(text)) return 'concept-board';
  if (/\b(game|gaming)\b|بازی/i.test(text) && CREATION_VERB.test(text)) return 'game-menu';
  if (/\b(website|web\s*site|landing|web\s*page|site)\b|وب\s?سایت|سایت|لندینگ|صفحه/i.test(text)) return 'generic-website';
  return null;
}

export async function planCreation(request: string, language: string): Promise<CreationPlan> {
  const isFa = language === 'fa';
  const clean = request.trim();
  const text = clean.toLowerCase();

  let engineType = 'tutorial';
  let engineTopic = '';
  try {
    const analysis = await new IntentClassifier().classify(clean, { gameName: 'game' });
    engineType = String(analysis?.type || 'tutorial');
    engineTopic = String(analysis?.topic || '');
  } catch {
    engineType = 'tutorial';
  }
  const engineIntent = refineIntent(engineType, clean);
  const engineTemplate = templateKeyFor('', clean, engineIntent);

  const gameEntry = GAME_NAMES.find(([pattern]) => pattern.test(text));
  const game = gameEntry ? gameEntry[1] : '';

  let scenario: ScenarioId | null = null;
  if (EXPLAIN_WORDS.test(text) && !CREATION_VERB.test(text)) {
    scenario = 'explainer';
  } else {
    scenario = scenarioFor(clean);
  }
  if (!scenario) scenario = game ? 'game-menu' : 'generic-website';

  // A question about how to do something in a game is a coach lesson: a clip,
  // a coach script in that game's words and an annotated visual guide. A
  // creation verb keeps the request as a creation ("make me a FIFA editor").
  const asksHow = COACH_QUESTION.test(text);
  const asksMechanic = COACH_MECHANIC.test(text);
  if (asksHow && !CREATION_VERB.test(text) && (game || asksMechanic)) {
    scenario = 'coach-lesson';
  }

  // A question phrased with a creation verb ("how to create a tactics board")
  // stays an interface, but a plain question becomes a visual explainer.
  if (
    scenario === 'generic-website' &&
    EXPLAIN_WORDS.test(text) &&
    !/\b(website|site|landing|page|وب\s?سایت|سایت)\b/i.test(text)
  ) {
    scenario = 'explainer';
  }

  const entry = SCENARIOS.find((item) => item.id === scenario);
  const kind = KIND_FOR[scenario];
  const intent = INTENT_FOR[scenario];
  const mapped = TEMPLATE_FOR[scenario];
  const templateKey: TemplateKey =
    scenario === 'generic-website' || scenario === 'experience' || scenario === 'concept-board' || scenario === 'explainer' || scenario === 'image-poster' || scenario === 'coach-lesson'
      ? (engineTemplate || mapped)
      : mapped;
  const topic = engineTopic && engineTopic.length > 3 && engineTopic !== 'General strategy'
    ? cleanTopic(engineTopic, isFa)
    : cleanTopic(clean, isFa);
  let title = entry ? pick(isFa, entry.label[0], entry.label[1]) : pick(isFa, 'Gaming Experience', 'تجربهٔ گیمینگ');
  if (scenario === 'football-tactics' && /(strategy|استراتژی)/.test(text)) {
    title = pick(isFa, 'Strategy Blueprint', 'نقشهٔ استراتژی');
  }
  if (scenario === 'character-sheet') title = pick(isFa, 'Character Profile', 'پروفایل شخصیت');
  if (scenario === 'generic-website' || scenario === 'gaming-website') title = pick(isFa, 'Gaming Experience', 'تجربهٔ گیمینگ');
  if (scenario === 'coach-lesson') title = pick(isFa, 'Coach Lesson', 'درس مربی');

  return {
    request: clean,
    language,
    isFa,
    scenario,
    kind,
    intent,
    templateKey,
    engineTemplate,
    engineIntent,
    topic,
    game,
    title,
    seed: hashOf(`${clean}|${language}|${scenario}`),
  };
}
