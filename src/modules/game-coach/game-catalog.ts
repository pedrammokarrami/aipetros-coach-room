/**
 * Game identity from the live AIGAMERIA catalogue and saved reference rules.
 *
 * The catalogue is the site's own API (`GET /api/v1/games`): it supplies the
 * real game names, platforms, genres and accents, so the picker is never a
 * hardcoded list. The saved rules below only add reading vocabulary (objective
 * and HUD words) and an official source for well-known titles. A game that the
 * catalogue does not contain is never invented: the visitor can name it, and
 * the coach says plainly that it is unverified.
 */
import { fetchGamesCatalog } from '../../services/aigameriaApi';
import { resolveLocalizedText, type GameDefinition, type Language } from '../../types/api';
import { familyForGenre, FAMILY_PROFILES } from './family';
import type { GameMatch, GameRecord } from './types';

interface SavedRule {
  aliases: string[];
  extraObjective?: string[];
  description?: string;
  officialUrl?: string;
  officialLabel?: string;
}

const SAVED_RULES: Record<string, SavedRule> = {
  valorant: {
    aliases: ['valorant', 'والورانت'],
    extraObjective: ['spike planted', 'spike defused', 'spike', 'plant the spike', 'defend the spike', 'site a', 'site b', 'mid', 'a site', 'b site'],
    description: 'Tactical 5v5 hero shooter: attackers plant the Spike, defenders stop the plant or defuse it after the plant.',
    officialUrl: 'https://playvalorant.com/',
    officialLabel: 'VALORANT official site',
  },
  cs2: {
    aliases: ['cs2', 'counter-strike 2', 'counter strike 2', 'کانتر استرایک ۲', 'کانتر استرایک 2'],
    extraObjective: ['bomb planted', 'bomb defused', 'plant the bomb', 'defuse the bomb', 'site a', 'site b', 'ct', 'terrorist'],
    description: 'Tactical 5v5 shooter: one side plants the bomb at a site and the other side stops the plant or defuses it.',
    officialUrl: 'https://www.counter-strike.net/',
    officialLabel: 'Counter-Strike official site',
  },
  warzone: {
    aliases: ['warzone', 'وارزون', 'cod warzone', 'call of duty warzone'],
    extraObjective: ['gulag', 'loadout drop', 'buy station', 'contract', 'safe zone', 'circle', 'recon', 'most wanted'],
    description: 'Battle royale: loot a loadout, complete contracts and stay inside the closing safe zone.',
    officialUrl: 'https://www.callofduty.com/warzone',
    officialLabel: 'Call of Duty: Warzone official site',
  },
  fortnite: {
    aliases: ['fortnite', 'فورتنایت'],
    extraObjective: ['storm', 'safe zone', 'quest', 'eliminations', 'victory royale', 'reboot van', 'vending machine'],
    description: 'Battle royale with building: gather materials, finish quests and stay inside the storm circle.',
    officialUrl: 'https://www.fortnite.com/',
    officialLabel: 'Fortnite official site',
  },
  apex: {
    aliases: ['apex', 'apex legends', 'اپکس', 'اپکس لجندز'],
    extraObjective: ['squads left', 'ring', 'replicator', 'care package', 'survey beacon', 'champion squad'],
    description: 'Squad battle royale: stay in the ring, use survey beacons and survive to the final squads.',
    officialUrl: 'https://www.ea.com/games/apex-legends',
    officialLabel: 'Apex Legends official site',
  },
  'overwatch-2': {
    aliases: ['overwatch 2', 'overwatch', 'اورواچ', 'اورواچ ۲'],
    extraObjective: ['payload', 'push the payload', 'capture the point', 'control', 'checkpoint', 'overtime', 'escort'],
    description: 'Team hero shooter with objective modes: escort the payload, capture and hold the point, or push the robot.',
    officialUrl: 'https://overwatch.blizzard.com/',
    officialLabel: 'Overwatch official site',
  },
  'rainbow-six-siege': {
    aliases: ['rainbow six siege', 'r6', 'r6s', 'رینبو سیکس', 'رینبو'],
    extraObjective: ['defuse', 'plant', 'bomb', 'hostage', 'biohazard', 'secure area', 'reinforce', 'breach', 'droning'],
    description: 'Tactical 5v5 round shooter: breach or reinforce, use drones and gadgets, and complete the site objective.',
    officialUrl: 'https://www.ubisoft.com/en-us/game/rainbow-six/siege',
    officialLabel: 'Rainbow Six Siege official site',
  },
  lol: {
    aliases: ['league of legends', 'lol', 'لیگ افسانه', 'لیگ اف لجندز'],
    extraObjective: ['nexus', 'tower', 'inhibitor', 'baron', 'dragon herald', 'dragon', 'rift herald', 'turret', 'base'],
    description: '5v5 MOBA: push lanes, take towers and objectives, and destroy the enemy nexus.',
    officialUrl: 'https://www.leagueoflegends.com/',
    officialLabel: 'League of Legends official site',
  },
  dota2: {
    aliases: ['dota 2', 'dota2', 'دوتا', 'دوتا ۲'],
    extraObjective: ['ancient', 'roshan', 'tower', 'barracks', 'rune', 'bounty rune', 'lotus', 'tormentor'],
    description: '5v5 MOBA: control lanes and map objectives, take buildings, and destroy the enemy Ancient.',
    officialUrl: 'https://www.dota2.com/',
    officialLabel: 'Dota 2 official site',
  },
  minecraft: {
    aliases: ['minecraft', 'ماینکرافت'],
    extraObjective: ['craft', 'mine', 'build', 'survival', 'shelter', 'nether', 'end portal', 'stronghold', 'village'],
    description: 'Sandbox survival with crafting: gather blocks, craft tools, build a shelter and follow the world objective.',
    officialUrl: 'https://www.minecraft.net/',
    officialLabel: 'Minecraft official site',
  },
  'gta-v': {
    aliases: ['gta v', 'gta 5', 'gta', 'grand theft auto v', 'جی تی ای', 'جی تی ای ۵'],
    extraObjective: ['wanted level', 'heist', 'mission', 'deliver', 'steal', 'escape', 'checkpoint', 'waypoint'],
    description: 'Open-world crime action: follow mission and waypoint markers, deliver objectives, and avoid gaining wanted stars.',
    officialUrl: 'https://www.rockstargames.com/gta-v',
    officialLabel: 'Grand Theft Auto V official site',
  },
  'elden-ring': {
    aliases: ['elden ring', 'الدن رینگ', 'الدن'],
    extraObjective: ['grace', 'site of grace', 'boss', 'great rune', 'stele', 'map fragment', 'summoning pool'],
    description: 'Open-world action RPG: follow Sites of Grace, unlock map fragments, and prepare for bosses.',
    officialUrl: 'https://en.wikipedia.org/wiki/Elden_Ring',
    officialLabel: 'Elden Ring — reference',
  },
  'ea-fc-26': {
    aliases: ['ea fc 26', 'fc 26', 'fc26', 'fifa 26', 'اف سی ۲۶', 'فیفا'],
    extraObjective: ['goal', 'kick off', 'penalty', 'corner', 'free kick', 'formation', 'tactic'],
    description: 'Football simulation: attack, defend and set tactics on the pitch.',
    officialUrl: 'https://www.ea.com/games/ea-sports-fc',
    officialLabel: 'EA SPORTS FC official site',
  },
  fc27: {
    aliases: ['ea fc 27', 'fc 27', 'fc27', 'اف سی ۲۷'],
    extraObjective: ['goal', 'kick off', 'penalty', 'corner', 'free kick', 'formation', 'tactic'],
    description: 'Football simulation: attack, defend and set tactics on the pitch.',
    officialUrl: 'https://www.ea.com/games/ea-sports-fc',
    officialLabel: 'EA SPORTS FC official site',
  },
  'rocket-league': {
    aliases: ['rocket league', 'راکت لیگ'],
    extraObjective: ['kickoff', 'boost', 'ball cam', 'goal', 'aerial', 'rotation'],
    description: 'Car football: control boost, rotate with your team and score in the opponent goal.',
    officialUrl: 'https://www.rocketleague.com/',
    officialLabel: 'Rocket League official site',
  },
  'gran-turismo-7': {
    aliases: ['gran turismo 7', 'gran turismo', 'گرن توریسمو'],
    extraObjective: ['lap', 'sector', 'pit', 'tyre', 'fuel', 'license', 'menu book'],
    description: 'Racing simulation: follow the circuit, manage tyres and fuel, and complete licence or menu-book goals.',
    officialUrl: 'https://www.gran-turismo.com/',
    officialLabel: 'Gran Turismo official site',
  },
  'the-witcher-3': {
    aliases: ['witcher 3', 'the witcher 3', 'ویچر'],
    extraObjective: ['quest', 'contract', 'sign', 'potion', 'oils', 'tracker', 'horse'],
    description: 'Open-world action RPG: track quests, prepare oils and potions, and read enemy weaknesses.',
    officialUrl: 'https://thewitcher.com/',
    officialLabel: 'The Witcher official site',
  },
  'cyberpunk': {
    aliases: ['cyberpunk 2077', 'cyberpunk', 'سایبرپانک'],
    extraObjective: ['gig', 'quest', 'scanner', 'quickhack', 'waypoint', 'district'],
    description: 'Open-world action RPG: scan, quickhack, and follow the quest or gig objective.',
    officialUrl: 'https://www.cyberpunk.net/',
    officialLabel: 'Cyberpunk 2077 official site',
  },
  'baldur-s-gate-3': {
    aliases: ['baldur gate 3', "baldur's gate 3", 'bg3', 'بالدرز گیت'],
    extraObjective: ['turn', 'action', 'bonus action', 'spell slot', 'reaction', 'rest', 'save'],
    description: 'Turn-based CRPG: use actions, bonus actions and spell slots, and read the turn order.',
    officialUrl: 'https://baldursgate3.game/',
    officialLabel: "Baldur's Gate 3 official site",
  },
};

const FALLBACK_GAMES: Array<{ id: string; name: string; genre: string; realm: string; accent: string }> = [
  { id: 'valorant', name: 'VALORANT', genre: 'shooter', realm: 'shooter', accent: '#ff4655' },
  { id: 'cs2', name: 'CS2', genre: 'shooter', realm: 'shooter', accent: '#38bdf8' },
  { id: 'warzone', name: 'Warzone', genre: 'battle_royale', realm: 'shooter', accent: '#f59e0b' },
  { id: 'fortnite', name: 'Fortnite', genre: 'battle_royale', realm: 'shooter', accent: '#9b6cff' },
  { id: 'apex', name: 'Apex Legends', genre: 'battle_royale', realm: 'shooter', accent: '#da292a' },
  { id: 'overwatch-2', name: 'Overwatch 2', genre: 'hero_shooter', realm: 'shooter', accent: '#f99e1a' },
  { id: 'lol', name: 'League of Legends', genre: 'moba', realm: 'strategy', accent: '#c8aa6e' },
  { id: 'dota2', name: 'Dota 2', genre: 'moba', realm: 'strategy', accent: '#c23c2a' },
  { id: 'minecraft', name: 'Minecraft', genre: 'sandbox', realm: 'story', accent: '#7bd94a' },
  { id: 'gta-v', name: 'Grand Theft Auto V', genre: 'sandbox', realm: 'story', accent: '#a3e635' },
  { id: 'elden-ring', name: 'Elden Ring', genre: 'rpg', realm: 'story', accent: '#d9b45e' },
  { id: 'fc27', name: 'FC 27', genre: 'sports', realm: 'sports', accent: '#22c55e' },
  { id: 'rocket-league', name: 'Rocket League', genre: 'racing', realm: 'story', accent: '#2a8cff' },
  { id: 'gran-turismo-7', name: 'Gran Turismo 7', genre: 'racing_sim', realm: 'sports_court', accent: '#38bdf8' },
];

function cleanHex(value: unknown, fallback: string): string {
  const text = String(value ?? '').trim();
  return /^#[0-9a-f]{3,8}$/i.test(text) ? text : fallback;
}

function savedRuleFor(id: string, name: string): SavedRule | undefined {
  const direct = SAVED_RULES[id];
  if (direct) return direct;
  const lower = name.toLowerCase();
  for (const [key, rule] of Object.entries(SAVED_RULES)) {
    if (key === lower || rule.aliases.some((alias) => alias.toLowerCase() === lower)) return rule;
  }
  return undefined;
}

function buildRecord(parts: {
  id: string;
  name: string;
  shortName?: string;
  genre: string;
  realm: string;
  platforms: string[];
  accentHex: string;
  ratingLabel?: string;
  ratingValue?: number;
  catalogue: boolean;
}): GameRecord {
  const family = familyForGenre(parts.genre, parts.realm) || FAMILY_PROFILES['tactical-strategy'];
  const rule = savedRuleFor(parts.id, parts.name);
  const sources: GameRecord['sources'] = [
    {
      title: 'AIGAMERIA game catalogue',
      url: '/api/v1/games',
      provider: 'AIGAMERIA',
    },
  ];
  if (rule?.officialUrl && /^https?:\/\//i.test(rule.officialUrl)) {
    sources.unshift({
      title: rule.officialLabel || `${parts.name} — official source`,
      url: rule.officialUrl,
      provider: 'Official',
    });
  }
  return {
    id: parts.id,
    name: parts.name,
    shortName: parts.shortName || parts.name.slice(0, 12),
    aliases: Array.from(new Set([parts.name.toLowerCase(), ...(rule?.aliases || [])])),
    family,
    templateKey: family.templateKey,
    platforms: parts.platforms,
    accentHex: cleanHex(parts.accentHex, '#38bdf8'),
    genre: parts.genre || 'unknown',
    realm: parts.realm || '',
    ratingLabel: parts.ratingLabel || '',
    ratingValue: typeof parts.ratingValue === 'number' ? parts.ratingValue : 0,
    catalogue: parts.catalogue,
    objectiveTerms: Array.from(new Set([...family.objectiveTerms, ...(rule?.extraObjective || [])])),
    hudTerms: family.hudTerms,
    hudProfile: family.hudProfile,
    hintText: rule?.description || family.hudProfile,
    heroImage: null,
    sources,
    description:
      rule?.description ||
      `${parts.name} is listed in the AIGAMERIA catalogue under the ${family.label.toLowerCase()} family.`,
  };
}

export function recordFromCatalogueGame(game: GameDefinition, language: Language): GameRecord {
  const name = resolveLocalizedText(game.name, language) || game.id;
  return buildRecord({
    id: game.id,
    name,
    shortName: game.shortName,
    genre: String(game.genre || game.category || ''),
    realm: String(game.realm || ''),
    platforms: Array.isArray(game.platforms) ? game.platforms : [],
    accentHex: game.accentHex,
    ratingLabel: game.ratingLabel,
    ratingValue: game.ratingValue,
    catalogue: true,
  });
}

export function fallbackRecords(): GameRecord[] {
  return FALLBACK_GAMES.map((game) =>
    buildRecord({
      id: game.id,
      name: game.name,
      genre: game.genre,
      realm: game.realm,
      platforms: ['pc'],
      accentHex: game.accent,
      catalogue: false,
    }),
  );
}

export interface CatalogueState {
  games: GameRecord[];
  categories: Array<{ id: string; label: string }>;
  available: boolean;
  error: string;
}

/**
 * Loads the real catalogue. A failed catalogue falls back to the saved
 * reference list, marked `available: false` so the UI can say so.
 */
export async function loadCatalogue(language: Language, signal?: AbortSignal): Promise<CatalogueState> {
  try {
    const response = await fetchGamesCatalog(language, undefined, signal);
    if (response && response.games.length > 0) {
      const games = response.games.map((game) => recordFromCatalogueGame(game, language));
      return {
        games,
        categories: response.categories.map((category) => ({
          id: String(category.id),
          label: resolveLocalizedText(category.label, language) || String(category.id),
        })),
        available: true,
        error: '',
      };
    }
    return {
      games: fallbackRecords(),
      categories: [],
      available: false,
      error: 'The catalogue answered with no games; the saved reference list is shown.',
    };
  } catch (error) {
    return {
      games: fallbackRecords(),
      categories: [],
      available: false,
      error: error instanceof Error ? error.message : 'The catalogue could not be loaded.',
    };
  }
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function containsAlias(text: string, alias: string): boolean {
  const clean = alias.trim().toLowerCase();
  if (clean.length < 2) return false;
  const pattern = new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRegex(clean)}($|[^\\p{L}\\p{N}])`, 'iu');
  return pattern.test(text);
}

function scoreText(text: string, game: GameRecord): { score: number; matched: string } {
  if (!text.trim()) return { score: 0, matched: '' };
  const lower = text.toLowerCase();
  let score = 0;
  let matched = '';
  const names = [game.name.toLowerCase(), game.shortName.toLowerCase(), ...game.aliases]
    .filter((value, index, list) => value.length >= 2 && list.indexOf(value) === index)
    .sort((a, b) => b.length - a.length);
  for (const alias of names) {
    if (!containsAlias(lower, alias)) continue;
    const weight = alias.length >= 5 ? 3 : alias.length >= 3 ? 2 : 1;
    if (weight > score) matched = alias;
    score += weight;
  }
  return { score, matched };
}

export interface IdentifyInput {
  text?: string;
  ocrText?: string;
  selectedGame?: GameRecord | null;
  selectedName?: string;
  catalogue: GameRecord[];
}

/**
 * Identifies a game only from real signals: an explicit selection, words the
 * visitor wrote, or OCR text read from the screenshot. It never guesses from
 * colour or pixels alone; a weak or close match asks for confirmation.
 */
export function identifyGame(input: IdentifyInput): GameMatch {
  const all = input.catalogue.length ? input.catalogue : fallbackRecords();
  const byId = (needle: string) =>
    all.find(
      (game) =>
        game.id === needle ||
        game.name.toLowerCase() === needle.toLowerCase() ||
        game.aliases.some((alias) => alias.toLowerCase() === needle.toLowerCase()),
    ) || null;

  if (input.selectedGame) {
    const found = byId(input.selectedGame.id) || input.selectedGame;
    return {
      game: found,
      confidence: 0.98,
      reason: `Selected by the visitor: ${found.name}.`,
      candidates: [found],
      needsConfirmation: false,
      matchedBy: 'selection',
    };
  }
  if (input.selectedName && input.selectedName.trim()) {
    const found = byId(input.selectedName.trim());
    if (found) {
      return {
        game: found,
        confidence: 0.95,
        reason: `Chosen from the catalogue: ${found.name}.`,
        candidates: [found],
        needsConfirmation: false,
        matchedBy: 'selection',
      };
    }
    return {
      game: null,
      confidence: 0.2,
      reason: `The game name "${input.selectedName.trim()}" is not in the catalogue; it is unverified.`,
      candidates: [],
      needsConfirmation: true,
      matchedBy: 'none',
    };
  }

  const text = String(input.text || '');
  const ocrText = String(input.ocrText || '');
  const textScores = all
    .map((game) => ({ game, ...scoreText(text, game) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || b.matched.length - a.matched.length);
  const ocrScores = all
    .map((game) => ({ game, ...scoreText(ocrText, game) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || b.matched.length - a.matched.length);

  const bestText = textScores[0];
  const bestOcr = ocrScores[0];
  if (!bestText && !bestOcr) {
    return {
      game: null,
      confidence: 0,
      reason: 'No game name was found in your words or in the OCR text; choose the game to confirm it.',
      candidates: [],
      needsConfirmation: true,
      matchedBy: 'none',
    };
  }

  const chosen = bestText && (!bestOcr || bestText.score >= bestOcr.score) ? bestText : bestOcr;
  const method = chosen === bestText ? 'text' : 'ocr';
  const runnerUp = (chosen === bestText ? textScores[1] : ocrScores[1]) || (chosen === bestText ? ocrScores[0] : textScores[0]);
  const confidence = Math.min(0.95, 0.44 + chosen.score * 0.11);
  const close = Boolean(runnerUp && chosen.score - runnerUp.score <= 1 && runnerUp.game.id !== chosen.game.id);
  const candidates = [chosen, ...(runnerUp ? [runnerUp] : [])]
    .filter((entry, index, list) => list.findIndex((other) => other.game.id === entry.game.id) === index)
    .slice(0, 3)
    .map((entry) => entry.game);
  return {
    game: chosen.game,
    confidence: close ? Math.min(confidence, 0.68) : confidence,
    reason: `Matched from ${method === 'ocr' ? 'OCR text' : 'your message'}: "${chosen.matched}" → ${chosen.game.name}.`,
    candidates,
    needsConfirmation: close || confidence < 0.62 || !chosen.game.catalogue,
    matchedBy: method,
  };
}

export function gameFromTextOrCatalogue(
  name: string,
  catalogue: GameRecord[],
): GameRecord | null {
  const clean = name.trim();
  if (!clean) return null;
  const match = identifyGame({ selectedName: clean, catalogue });
  if (match.game) return match.game;
  const family = familyForGenre(clean) || FAMILY_PROFILES['tactical-strategy'];
  return buildRecord({
    id: clean.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    name: clean,
    genre: family.key,
    realm: '',
    platforms: [],
    accentHex: '#38bdf8',
    catalogue: false,
  });
}

export { FALLBACK_GAMES };
