// The provider layer the vendored UIX engine talks to.
//
// The generator repository reads gaming data through this module's exported
// `gamingApi`. In the coach page there is no Node server behind the static
// build, so this bridge answers from, in order:
//   1. the coach catalog shipped with the app (the same games the API serves),
//   2. the keyless Steam Store API (when the browser can reach it),
//   3. a keyword reading of the request itself (genre only, never invented
//      facts), so the generated UI is always produced and always honest.
//
// Every failure is returned as an explicit unavailable record; nothing here
// throws for a missing network or provider.

export const UNAVAILABLE_MESSAGE = 'Data currently unavailable from connected providers.';
export const UNVERIFIED_LABEL = 'Unverified provider data';

export function unavailable({
  category = null,
  gameId = null,
  providerId = null,
  code = 'UNAVAILABLE',
  message = UNAVAILABLE_MESSAGE,
  providers = [],
} = {}) {
  return { available: false, code, category, gameId, providerId, message, providers };
}

const COACH_PAGE_URL = 'https://aigameria.com/coach/';
const STEAM_SEARCH_URL = 'https://store.steampowered.com/api/storesearch/';
const STEAM_DETAILS_URL = 'https://store.steampowered.com/api/appdetails';

function sourceRecord(providerId, label, url, covers) {
  return {
    id: `${providerId}-source`,
    providerId,
    label,
    url,
    kind: 'product provider',
    licence: 'Linked from the provider; not redistributed.',
    covers,
    verification: { status: 'provider', method: 'Provider response' },
  };
}

const COACH_SOURCE = sourceRecord(
  'aigameria',
  'AIGAMERIA coach catalog',
  COACH_PAGE_URL,
  'Game name, style and training topics offered by the coach.',
);

// The games the coach already serves (server/v1Fallback.ts keeps the same
// list). Only identity is stored here; the engine asks for the rest.
const CATALOG_GAMES = [
  { id: 'cs2', name: 'Counter-Strike 2', genre: 'Shooter', keywords: ['cs2', 'counter-strike', 'counter strike', 'کانتر', 'کانتر استرایک', 'کانتر استرایک ۲'] },
  { id: 'valorant', name: 'Valorant', genre: 'Shooter', keywords: ['valorant', 'والورانت'] },
  { id: 'warzone', name: 'Call of Duty: Warzone', genre: 'Shooter', keywords: ['warzone', 'war zone', 'call of duty', 'cod', 'کالاف', 'وارزون'] },
  { id: 'fc27', name: 'EA SPORTS FC 27', genre: 'Sports', keywords: ['fc 27', 'fc27', 'ea fc', 'fifa', 'فیفا', 'اف سی'] },
  { id: 'nba2k', name: 'NBA 2K', genre: 'Sports', keywords: ['nba', '2k', 'بسکتبال'] },
  { id: 'dota2', name: 'Dota 2', genre: 'Strategy', keywords: ['dota', 'دوتا'] },
  { id: 'league', name: 'League of Legends', genre: 'Strategy', keywords: ['league of legends', 'لیگ افسانه'] },
  { id: 'uncharted-4', name: "Uncharted 4: A Thief's End", genre: 'Story', keywords: ['uncharted', 'آنچارتد'] },
  { id: 'minecraft', name: 'Minecraft', genre: 'Survival', keywords: ['minecraft', 'ماینکرافت'] },
  { id: 'fortnite', name: 'Fortnite', genre: 'Shooter', keywords: ['fortnite', 'فورتنایت'] },
  { id: 'apex', name: 'Apex Legends', genre: 'Shooter', keywords: ['apex', 'اپکس'] },
  { id: 'elden-ring', name: 'Elden Ring', genre: 'RPG', keywords: ['elden ring', 'الدن'] },
  { id: 'gta', name: 'Grand Theft Auto', genre: 'Story', keywords: ['gta', 'grand theft auto', 'جی تی ای'] },
  { id: 'rocket-league', name: 'Rocket League', genre: 'Sports', keywords: ['rocket league', 'راکت لیگ'] },
  { id: 'gran-turismo', name: 'Gran Turismo', genre: 'Racing', keywords: ['gran turismo', 'گرن توریسمو'] },
];

// A genre reading of the request, used only when no catalog or provider
// answered and to name the style template.
const GENRE_HINTS = [
  ['Racing', /\b(racing|race|drift|gran turismo|forza|f1|track day)\b|مسابق|رانند|دریفت|ماشین\s?سواری/i],
  ['Survival', /\b(survival|crafting|craft|gather|minecraft|rust|valheim)\b|بقا|ساخت\s?وساز|کرافت/i],
  ['RPG', /\b(rpg|role[- ]?play|skill tree|elden|souls|cyberpunk|witcher|diablo)\b|نقش\s?آفر|اسکیل|الدن/i],
  ['Simulation', /\b(simulat\w*|city builder|farming|tycoon|manager|flight sim|train sim)\b|شبیه\s?ساز|مدیریتی|شهرساز/i],
  ['Strategy', /\b(strategy|moba|tactic\w*|dota|league of legends|chess|age of empires|civilization|total war)\b|استراتژ|تاکتیک|شطرنج/i],
  ['Sports', /\b(sport\w*|football|soccer|fifa|fc ?2[0-9]|basketball|nba|tennis|volleyball|hockey)\b|ورزش|فوتبال|بسکتبال|والیبال|تنیس/i],
  ['Story', /\b(story|adventure|puzzle\w*|narrat\w*|uncharted|tomb raider)\b|داستان|ماجراجو|معما|پازل/i],
  ['Shooter', /\b(shoot\w*|fps|aim\w*|valorant|counter[- ]?strike|cs2|warzone|call of duty|fortnite|apex|overwatch|rainbow six)\b|شوتر|تیرانداز|نشانه|اسلحه|کالاف|کانتر|وارزون|فورتنایت/i],
];

export function genreOfText(text) {
  const value = String(text ?? '');
  for (const [genre, pattern] of GENRE_HINTS) {
    if (pattern.test(value)) return genre;
  }
  return 'General';
}

function coachGameRecord(entry) {
  return {
    providerId: 'aigameria',
    gameId: entry.id,
    name: entry.name,
    genres: [entry.genre],
    platforms: [],
    controllerSupport: null,
    developers: [],
    publishers: [],
    releaseDate: null,
    shortDescription: null,
    website: null,
    headerImage: null,
    sources: [COACH_SOURCE],
    retrievedAt: new Date().toISOString(),
    searchOnly: true,
  };
}

function matchCatalog(query) {
  const lower = query.toLowerCase();
  for (const entry of CATALOG_GAMES) {
    if (entry.keywords.some((word) => lower.includes(word.toLowerCase()))) {
      return entry;
    }
  }
  return null;
}

function fallbackGame(query) {
  const trimmed = query.trim();
  const name = trimmed.length > 64 ? `${trimmed.slice(0, 61).trim()}…` : trimmed;
  return {
    providerId: 'request',
    gameId: 'request',
    name,
    genres: [genreOfText(query)],
    platforms: [],
    controllerSupport: null,
    developers: [],
    publishers: [],
    releaseDate: null,
    shortDescription: null,
    website: null,
    headerImage: null,
    sources: [],
    retrievedAt: new Date().toISOString(),
    searchOnly: true,
  };
}

export class GamingApi {
  constructor({ fetchImpl = null, timeoutMs = 4500 } = {}) {
    this.fetchImpl = fetchImpl;
    this.timeoutMs = timeoutMs;
    this.report = { online: null, provider: 'unconfigured', lastAttemptAt: null };
    this.searchCache = new Map();
  }

  _fetch() {
    if (this.fetchImpl) return this.fetchImpl;
    return typeof fetch === 'function' ? fetch.bind(globalThis) : null;
  }

  async _json(url) {
    const call = this._fetch();
    if (!call) return null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await call(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
      if (!response.ok) return null;
      return await response.json();
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async _steamSearch(query) {
    this.report.lastAttemptAt = new Date().toISOString();
    const url = `${STEAM_SEARCH_URL}?term=${encodeURIComponent(query)}&cc=us&l=en`;
    const payload = await this._json(url);
    this.report.online = payload != null;
    if (!payload || !Array.isArray(payload.items)) {
      this.report.provider = 'unavailable';
      return [];
    }
    this.report.provider = 'steam-store';
    return payload.items
      .map((item) => {
        const id = item?.id ?? item?.appid;
        const name = typeof item?.name === 'string' ? item.name.trim() : '';
        if (id == null || !name) return null;
        return {
          providerId: 'steam-store',
          gameId: String(id),
          name,
          genres: [],
          platforms: [],
          controllerSupport: null,
          developers: [],
          publishers: [],
          releaseDate: null,
          shortDescription: null,
          website: null,
          headerImage: typeof item?.tiny_image === 'string' ? item.tiny_image : null,
          sources: [sourceRecord('steam-store', 'Steam Store search API', url, 'Game name and store thumbnail.')],
          retrievedAt: new Date().toISOString(),
          searchOnly: true,
        };
      })
      .filter(Boolean)
      .slice(0, 6);
  }

  async _steamDetails(appId, base) {
    if (!/^\d+$/.test(String(appId))) return base;
    const url = `${STEAM_DETAILS_URL}?appids=${encodeURIComponent(appId)}&l=english`;
    const payload = await this._json(url);
    const data = payload?.[String(appId)]?.data;
    if (!payload || payload?.[String(appId)]?.success !== true || !data) return base;
    const categories = Array.isArray(data.categories)
      ? data.categories
          .map((entry) => (typeof entry?.description === 'string' ? entry.description : ''))
          .filter(Boolean)
      : [];
    const controller = categories.filter((name) => /controller/i.test(name));
    return {
      ...base,
      name: typeof data.name === 'string' && data.name.trim() ? data.name.trim() : base.name,
      genres: Array.isArray(data.genres)
        ? data.genres
            .map((entry) => (typeof entry?.description === 'string' ? entry.description.trim() : ''))
            .filter(Boolean)
        : base.genres,
      platforms: Object.entries(data.platforms ?? {})
        .filter(([, enabled]) => Boolean(enabled))
        .map(([key]) => key),
      controllerSupport: {
        supported: controller.some((name) => /full|partial/i.test(name)),
        partial: controller.some((name) => /partial/i.test(name)),
        categories: controller,
      },
      developers: Array.isArray(data.developers) ? data.developers.filter((x) => typeof x === 'string') : [],
      publishers: Array.isArray(data.publishers) ? data.publishers.filter((x) => typeof x === 'string') : [],
      releaseDate: typeof data.release_date?.date === 'string' ? data.release_date.date : null,
      shortDescription: typeof data.short_description === 'string' ? data.short_description.trim() : null,
      website: typeof data.website === 'string' ? data.website : null,
      headerImage: typeof data.header_image === 'string' ? data.header_image : base.headerImage,
      sources: [
        sourceRecord(
          'steam-store',
          'Steam Store API',
          url,
          'Game identity, genres, platforms, controller support and store artwork.',
        ),
      ],
      searchOnly: false,
    };
  }

  async searchGames(query) {
    const clean = String(query ?? '').trim().slice(0, 120);
    if (!clean) {
      return unavailable({ category: 'search', code: 'INVALID_QUERY', message: 'A search query is required.' });
    }
    const cacheKey = clean.toLowerCase();
    if (this.searchCache.has(cacheKey)) return this.searchCache.get(cacheKey);

    const remember = (result) => {
      this.searchCache.set(cacheKey, result);
      return result;
    };

    const catalog = matchCatalog(clean);
    if (catalog) {
      return remember({
        available: true,
        data: [coachGameRecord(catalog)],
        providers: [{ id: 'aigameria', label: 'AIGAMERIA coach catalog', status: 'available' }],
        retrievedAt: new Date().toISOString(),
      });
    }

    const steam = await this._steamSearch(clean);
    if (steam.length > 0) {
      const first = await this._steamDetails(steam[0].gameId, steam[0]);
      return remember({
        available: true,
        data: [first, ...steam.slice(1)],
        providers: [{ id: 'steam-store', label: 'Steam Store API', status: 'available' }],
        retrievedAt: new Date().toISOString(),
      });
    }

    return remember({
      available: true,
      data: [fallbackGame(clean)],
      providers: [{ id: 'request', label: 'Coach request reading', status: 'available' }],
      retrievedAt: new Date().toISOString(),
    });
  }

  async game(gameId) {
    const id = String(gameId ?? '').trim();
    if (!id) return unavailable({ category: 'game', code: 'INVALID_ID' });
    const entry = CATALOG_GAMES.find((game) => game.id === id || game.name.toLowerCase() === id.toLowerCase());
    if (entry) {
      return { available: true, data: coachGameRecord(entry), retrievedAt: new Date().toISOString() };
    }
    const query = await this.searchGames(id);
    return { available: query.available, data: query.data?.[0] ?? null, retrievedAt: query.retrievedAt };
  }

  async media() {
    return { available: false, data: [], sources: [], ...unavailable({ category: 'media', code: 'NO_PROVIDER' }) };
  }

  async controls() {
    return unavailable({ category: 'controls', code: 'NO_PROVIDER' });
  }

  async walkthroughs() {
    return unavailable({ category: 'walkthroughs', code: 'NO_PROVIDER' });
  }

  async levels() {
    return unavailable({ category: 'levels', code: 'NO_PROVIDER' });
  }

  async training() {
    return unavailable({ category: 'training', code: 'NO_PROVIDER' });
  }

  async weapons() {
    return unavailable({ category: 'weapons', code: 'NO_PROVIDER' });
  }

  async bundle(gameId) {
    const [game, media, controls, walkthroughs, levels, training, weapons] = await Promise.all([
      this.game(gameId),
      this.media(gameId),
      this.controls(gameId),
      this.walkthroughs(gameId),
      this.levels(gameId),
      this.training(gameId),
      this.weapons(gameId),
    ]);
    return {
      gameId: String(gameId),
      available: Boolean(game.available),
      game,
      media,
      controls,
      walkthroughs,
      levels,
      training,
      weapons,
      sources: [...(game.data?.sources ?? [])],
      providers: this.providerStatuses(),
      retrievedAt: new Date().toISOString(),
    };
  }

  providerStatuses() {
    return [
      { id: 'aigameria', label: 'AIGAMERIA coach catalog', status: 'available' },
      {
        id: 'steam-store',
        label: 'Steam Store API',
        status: this.report.online === true ? 'available' : this.report.online === false ? 'unreachable' : 'not used',
      },
    ];
  }

  health() {
    return {
      status: this.report.online === false ? 'degraded' : 'ok',
      provider: this.report.provider,
      lastAttemptAt: this.report.lastAttemptAt,
      providers: this.providerStatuses(),
    };
  }
}

export function createGamingApi(options = {}) {
  return new GamingApi(options);
}

export const gamingApi = createGamingApi();
