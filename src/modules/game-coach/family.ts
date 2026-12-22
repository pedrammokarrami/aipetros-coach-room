/**
 * Genre families: what the coach needs to know before it reads a screenshot.
 *
 * The catalogue (GET /api/v1/games) names the game and its genre. This module
 * turns that genre into one family of reading rules: which objective words to
 * look for in OCR, which HUD areas the family normally has, and which
 * reference steps apply when a live answer is unavailable. None of this is a
 * stage map: a family never claims to know where an enemy or a door is.
 */
import type { FamilyKey, FamilyProfile } from './types';

export const FAMILY_PROFILES: Record<FamilyKey, FamilyProfile> = {
  'fps-shooter': {
    key: 'fps-shooter',
    label: 'Shooter / FPS',
    labelFa: 'شوتر / تیرانداز',
    templateKey: 'fps-shooter',
    controlKind: 'fps-shooter',
    genres: [
      'fps',
      'shooter',
      'battle_royale',
      'extraction_shooter',
      'hero_shooter',
      'tactical_shooter',
      'tactical_fps',
      'looter_shooter',
      'coop_shooter',
      'survival_fps',
      'arena_fps',
      'sci_fi_fps',
      'zombie_shooter',
      'destruction_shooter',
      'moba_shooter',
      'vehicle_combat',
      'sniper',
    ],
    objectiveTerms: [
      'objective',
      'mission',
      'target',
      'attack',
      'defend',
      'plant',
      'defuse',
      'spike',
      'bomb',
      'capture',
      'escort',
      'hold',
      'secure',
      'eliminate',
      'survive',
      'extract',
      'rescue',
      'destroy',
      'reach',
      'checkpoint',
      'goal',
      'wave',
      'zone',
      'site a',
      'site b',
      'ct', 't',
      'هدف', 'ماموریت', 'مأموریت', 'نابودی', 'دفاع', 'حمل', 'نجات', 'بمب', 'اشغال', 'پاکسازی', 'زنده بمان', 'پایگاه',
    ],
    hudTerms: [
      'ammo', 'health', 'hp', 'armor', 'shield', 'kill', 'kills', 'death', 'deaths',
      'round', 'score', 'money', 'credits', 'objective', 'timer', 'time', 'radar',
      'minimap', 'compass', 'reload', 'weapon', 'mag', 'ammo', 'revive', 'down',
      'spectate', 'eliminated', 'surviving', 'squads left', 'players left', 'zone',
      'storm', 'circle', 'spike planted', 'bomb planted', 'planted', 'defuse',
      'جان', 'سلامتی', 'مهمات', 'زره', 'سپر', 'کشته', 'دور', 'امتیاز', 'پول', 'زمان',
      'نقشه', 'فشنگ', 'اسلحه', 'بمب', 'نجات', 'حذف', 'بازمانده',
    ],
    hudProfile: 'Shooters normally put health/armour and ammo near the bottom corners, the compass or round timer at the top, the team/score bar at the top, and a radar or mini-map in a corner.',
    checkFirst: [
      'Check the round timer, score or players-left counter at the top of the screen.',
      'Read the health/armour and ammo figures at the bottom before moving.',
      'Look for an objective line such as plant, defuse, capture or extract.',
      'Check the mini-map or compass for the direction the HUD is showing.',
    ],
    referenceSteps: {
      en: [
        'Read the objective line and timer from the HUD before pressing forward.',
        'Check your health and ammo in the bottom corners; reload or heal before entering a contested area.',
        'Use the compass or mini-map visible on screen to choose one route, then hold cover while you check it.',
        'Clear the nearest danger first, then move toward the objective shown by the HUD.',
      ],
      fa: [
        'اول خط هدف و زمان‌سنج را از HUD بخوان و بعد جلو برو.',
        'جان و مهماتت را در گوشه‌های پایین صفحه چک کن؛ قبل از ورود به منطقهٔ درگیری شارژ یا درمان کن.',
        'از قطب‌نما یا مینی‌مپ روی صفحه برای انتخاب یک مسیر استفاده کن و کنار پناه بررسی کن.',
        'اول نزدیک‌ترین خطر را پاک کن، بعد به سمت هدفی که HUD نشان می‌دهد حرکت کن.',
      ],
    },
    alternative: {
      en: 'If the direct route is covered, hold cover, watch the HUD timer, and take a wider route after the next reload.',
      fa: 'اگر مسیر مستقیم پوشیده است، پشت پناه بمان، زمان‌سنج HUD را ببین و بعد از شارژ بعدی مسیر بازتر را برو.',
    },
    sourceUrl: 'https://en.wikipedia.org/wiki/Shooter_game',
    sourceLabel: 'Shooter game — genre reference',
  },
  'sports-broadcast': {
    key: 'sports-broadcast',
    label: 'Sports',
    labelFa: 'ورزشی',
    templateKey: 'sports-broadcast',
    controlKind: 'sports-broadcast',
    genres: ['sports', 'sports_court', 'sports_football_us', 'sports_hockey', 'sports_golf', 'sports_wrestling', 'party_royale'],
    objectiveTerms: [
      'goal', 'score', 'win', 'match', 'round', 'penalty', 'corner', 'free kick', 'offside',
      'shoot', 'pass', 'tackle', 'possession', 'time', 'half', 'full time', 'extra time',
      'هدف', 'گل', 'امتیاز', 'برد', 'مسابقه', 'ضربه', 'پاس', 'پنالتی', 'کرنر', 'نیمه',
    ],
    hudTerms: [
      'score', 'goal', 'time', 'half', 'stamina', 'foul', 'offside', 'substitution',
      'formation', 'possession', 'shot', 'shots', 'passes', 'accuracy', 'clock',
      'امتیاز', 'گل', 'زمان', 'نیمه', 'استقامت', 'خطا', 'آفساید', 'تعویض', 'آرایش',
    ],
    hudProfile: 'Sports games normally keep the score and clock along the top, the mini-map or radar at a corner, and player indicators above or beside the controlled player.',
    checkFirst: [
      'Read the score and clock at the top of the screen.',
      'Check the mini-map or radar for the position of the ball and players.',
      'Look for a player indicator or stamina bar above the controlled player.',
      'Read any on-screen prompt for pass, shoot or tactic controls.',
    ],
    referenceSteps: {
      en: [
        'Check the score and clock before choosing whether to attack or hold possession.',
        'Use the mini-map and player indicators to find open space.',
        'Keep the ball or possession moving away from pressure before committing to a final action.',
        'Use the on-screen control prompt for the current player before pressing a new action.',
      ],
      fa: [
        'قبل از انتخاب حمله یا حفظ توپ، امتیاز و زمان را چک کن.',
        'از مینی‌مپ و نشانگر بازیکن‌ها برای پیدا کردن فضای خالی استفاده کن.',
        'توپ یا مالکیت را از زیر فشار بیرون ببر و بعد برای حرکت نهایی تصمیم بگیر.',
        'قبل از زدن دکمهٔ جدید، راهنمای کنترل بازیکن فعلی را روی صفحه بخوان.',
      ],
    },
    alternative: {
      en: 'If the direct attack is crowded, keep possession, switch the play through the open side, and wait for the defence to step out.',
      fa: 'اگر حملهٔ مستقیم بسته است، توپ را نگه دار، از سمت باز تغییر مسیر بده و منتظر بمان دفاع جلو بیاید.',
    },
    sourceUrl: 'https://en.wikipedia.org/wiki/Sports_game',
    sourceLabel: 'Sports game — genre reference',
  },
  'tactical-strategy': {
    key: 'tactical-strategy',
    label: 'Strategy / MOBA',
    labelFa: 'استراتژی / MOBA',
    templateKey: 'tactical-strategy',
    controlKind: 'tactical-strategy',
    genres: ['strategy', 'moba', 'moba_shooter', 'rts', '4x_strategy', 'grand_strategy', 'classic_strategy', 'city_builder', 'turn_based', 'auto_battler', 'card_game', 'mobile_strategy', 'mobile_moba', 'deckbuilder', 'roguelike_deckbuilder', 'poker_roguelike'],
    objectiveTerms: [
      'objective', 'capture', 'defend', 'destroy', 'build', 'upgrade', 'research', 'recruit',
      'resource', 'gold', 'supply', 'territory', 'base', 'nexus', 'tower', 'core', 'win',
      'mission', 'goal', 'turn', 'wave', 'هدف', 'اشغال', 'ساخت', 'نابودی', 'دفاع', 'منبع', 'پایگاه', 'نوبت', 'موج',
    ],
    hudTerms: [
      'gold', 'minerals', 'wood', 'food', 'supply', 'population', 'food', 'energy', 'mana',
      'cooldown', 'level', 'xp', 'research', 'turn', 'resources', 'units', 'workers', 'population',
      'زمان', 'سطح', 'طلا', 'منابع', 'جمعیت', 'نوبت', 'ساخت', 'واحد', 'ساختمان',
    ],
    hudProfile: 'Strategy games normally keep resources along the top, a mini-map in a corner, the selected unit or building panel at the bottom, and control groups along the side.',
    checkFirst: [
      'Read the resource counters and turn/timer at the top of the screen.',
      'Check the mini-map for unexplored areas and immediate threats.',
      'Inspect the selected unit or building panel at the bottom before commanding it.',
      'Read the objective or mission line before spending resources.',
    ],
    referenceSteps: {
      en: [
        'Read the objective and resource counters before spending anything.',
        'Check the mini-map and your base for an immediate threat.',
        'Select the unit or building the HUD has highlighted and confirm its order.',
        'Take one objective at a time and keep a reserve of the resource the HUD shows is low.',
      ],
      fa: [
        'قبل از خرج کردن هر چیزی، هدف و شمارنده‌های منابع را بخوان.',
        'مینی‌مپ و پایگاهت را برای تهدید نزدیک چک کن.',
        'واحد یا ساختمانی که HUD مشخص کرده را انتخاب کن و دستورش را تأیید کن.',
        'هر بار یک هدف را بگیر و از منبعی که HUD کم نشان می‌دهد ذخیره نگه دار.',
      ],
    },
    alternative: {
      en: 'If the enemy is stronger at the current objective, defend your base, build economy or defence first, and attack after the next reinforcement.',
      fa: 'اگر دشمن در هدف فعلی قوی‌تر است، از پایگاهت دفاع کن، اول اقتصاد یا دفاع را بساز و بعد از تقویت بعدی حمله کن.',
    },
    sourceUrl: 'https://en.wikipedia.org/wiki/Strategy_game',
    sourceLabel: 'Strategy game — genre reference',
  },
  'racing-telemetry': {
    key: 'racing-telemetry',
    label: 'Racing',
    labelFa: 'مسابقه‌ای / رانندگی',
    templateKey: 'racing-telemetry',
    controlKind: 'racing-telemetry',
    genres: ['racing', 'racing_sim', 'kart_racing'],
    objectiveTerms: [
      'lap', 'position', 'race', 'finish', 'checkpoint', 'sector', 'pit', 'tyre', 'tire',
      'fuel', 'drift', 'overtake', 'final lap', 'last lap', 'goal', 'target time',
      'لیپ', 'دور', 'مسابقه', 'پایان', 'چک‌پوینت', 'پیت', 'لاستیک', 'سوخت', 'سبقت',
    ],
    hudTerms: [
      'km/h', 'mph', 'rpm', 'gear', 'lap', 'position', 'time', 'lap time', 'delta',
      'best', 'last', 'fuel', 'tyre', 'tire', 'weather', 'track', 'drs', 'ers', 'nitro',
      'سرعت', 'دنده', 'دور', 'زمان', 'بنزین', 'لاستیک', 'مسیر', 'رتبه',
    ],
    hudProfile: 'Racing games normally show the speed and gear near a bottom corner, lap/position/time at the top, the track mini-map on one side, and tyre/fuel telemetry near the speed.',
    checkFirst: [
      'Read the lap counter, position and lap time at the top of the screen.',
      'Check the speed and gear readout before braking or accelerating.',
      'Look at the track mini-map for the next corner or sector.',
      'Check the tyre, fuel or damage panel before pushing the pace.',
    ],
    referenceSteps: {
      en: [
        'Read the lap time and position before changing your pace.',
        'Check the track mini-map for the next corner and your braking point.',
        'Use the speed/gear readout and tyre or fuel panel to decide whether to push or save the car.',
        'Hold one clean lap before raising the pace, and keep the racing line shown on the mini-map.',
      ],
      fa: [
        'قبل از تغییر سرعت، زمان لیپ و رتبه را بخوان.',
        'از مینی‌مپ مسیر برای پیچ بعدی و نقطهٔ ترمز استفاده کن.',
        'با سرعت/دنده و پنل لاستیک یا سوخت تصمیم بگیر فشار بیاوری یا ماشین را نگه داری.',
        'اول یک لیپ تمیز بزن و بعد سرعت را بالا ببر و خط مسابقهٔ روی مینی‌مپ را نگه دار.',
      ],
    },
    alternative: {
      en: 'If the current pace is losing time, brake earlier, protect the tyres or fuel, and attack on the straight shown by the mini-map.',
      fa: 'اگر سرعت فعلی زمان از دست می‌دهد، زودتر ترمز کن، از لاستیک یا سوخت محافظت کن و در راستای مستقیمی که مینی‌مپ نشان می‌دهد حمله کن.',
    },
    sourceUrl: 'https://en.wikipedia.org/wiki/Racing_game',
    sourceLabel: 'Racing game — genre reference',
  },
  'cinematic-story': {
    key: 'cinematic-story',
    label: 'Story / Adventure',
    labelFa: 'داستانی / ماجراجویی',
    templateKey: 'cinematic-story',
    controlKind: 'cinematic-story',
    genres: ['story', 'adventure', 'action_adventure', 'open_world', 'pirate_adventure', 'coop_adventure', 'metroidvania', 'platformer', 'puzzle', 'psychological_horror', 'survival_horror', 'sci_fi_horror', 'horror', 'coop_horror'],
    objectiveTerms: [
      'objective', 'find', 'reach', 'follow', 'investigate', 'search', 'rescue', 'escape',
      'enter', 'open', 'unlock', 'talk', 'collect', 'return', 'investigate', 'clue', 'key',
      'هدف', 'پیدا', 'برس', 'دنبال', 'تحقیق', 'جستجو', 'نجات', 'فرار', 'ورود', 'باز', 'کلید', 'نشان',
    ],
    hudTerms: [
      'objective', 'quest', 'chapter', 'health', 'stamina', 'ammo', 'inventory', 'interact',
      'prompt', 'clue', 'map', 'journal', 'case', 'evidence', 'checkpoint', 'saved',
      'هدف', 'مأموریت', 'فصل', 'جان', 'استقامت', 'مهمات', 'کوله', 'تعامل', 'نقشه', 'دفترچه', 'ذخیره',
    ],
    hudProfile: 'Story games normally show the objective or chapter title in a corner, a health or stamina bar near the character, and an interaction prompt close to the centre.',
    checkFirst: [
      'Read the objective or chapter line in the corner of the screen.',
      'Check the interaction prompt near the centre for the next action.',
      'Read the health or stamina bar before moving into a new area.',
      'Check the map or journal prompt for the current route.',
    ],
    referenceSteps: {
      en: [
        'Read the objective line and note the exact place it names before moving on.',
        'Use the interaction prompt visible on screen before entering a new area or room.',
        'Check health or stamina, then approach the objective from cover or from a safe angle.',
        'After the objective updates, read the new line before continuing.',
      ],
      fa: [
        'خط هدف را بخوان و دقیقاً نام مکانی که گفته را قبل از ادامه یادداشت کن.',
        'قبل از ورود به منطقه یا اتاق تازه، راهنمای تعامل روی صفحه را استفاده کن.',
        'جان یا استقامت را چک کن، بعد از پناه یا زاویهٔ امن به سمت هدف برو.',
        'بعد از تغییر هدف، خط جدید را قبل از ادامه بخوان.',
      ],
    },
    alternative: {
      en: 'If the direct path is blocked or too dangerous, retreat to the last checkpoint, check the map or journal, and approach the objective from another side.',
      fa: 'اگر مسیر مستقیم بسته یا خطرناک است، به آخرین چک‌پوینت برگرد، نقشه یا دفترچه را چک کن و از سمت دیگر به هدف نزدیک شو.',
    },
    sourceUrl: 'https://en.wikipedia.org/wiki/Adventure_game',
    sourceLabel: 'Adventure game — genre reference',
  },
  'rpg-codex': {
    key: 'rpg-codex',
    label: 'RPG',
    labelFa: 'نقش‌آفرینی',
    templateKey: 'rpg-codex',
    controlKind: 'rpg-codex',
    genres: ['rpg', 'action_rpg', 'jrpg', 'crpg', 'mmorpg', 'open_world_rpg', 'fantasy_rpg', 'sci_fi_rpg', 'soulslike', 'roguelike', 'turn_based_rpg', 'survival_rpg', 'mecha_action', 'action'],
    objectiveTerms: [
      'quest', 'objective', 'defeat', 'boss', 'speak', 'talk', 'find', 'collect', 'deliver',
      'explore', 'unlock', 'open', 'investigate', 'rest', 'prepare', 'enter', 'clear',
      'هدف', 'مأموریت', 'باس', 'صحبت', 'پیدا', 'جمع', 'برسان', 'کاوش', 'باز', 'تحقیق', 'استراحت', 'آماده',
    ],
    hudTerms: [
      'level', 'hp', 'health', 'mana', 'stamina', 'focus', 'xp', 'gold', 'flask', 'potion',
      'quest', 'objective', 'map', 'inventory', 'equipment', 'skill', 'cooldown', 'weight',
      'سطح', 'جان', 'مانا', 'استقامت', 'تجربه', 'طلا', 'نقشه', 'کوله', 'تجهیزات', 'مهارت',
    ],
    hudProfile: 'RPGs normally keep the health/mana bar and item flask at a bottom corner, the quest or objective text in a top corner, and the compass or mini-map along the top or in a corner.',
    checkFirst: [
      'Read the health/mana/stamina bars and the flask or potion count.',
      'Read the quest or objective text in the top corner.',
      'Check the compass, map or tracker for the next marker.',
      'Check the equipment or skill cooldown shown before starting a fight.',
    ],
    referenceSteps: {
      en: [
        'Read the quest/objective line and the health, mana or stamina figures before moving.',
        'Check the flask, potion or heal count and the equipped skill before starting a fight.',
        'Use the compass or map marker to choose one route and keep an escape route open.',
        'Fight one group at a time, read the enemy attack, and use the skill the HUD shows is ready.',
      ],
      fa: [
        'قبل از حرکت، خط مأموریت و جان، مانا یا استقامت را بخوان.',
        'قبل از شروع جنگ، تعداد فلاسک/معجون و مهارت مجهز را چک کن.',
        'از قطب‌نما یا نشانگر نقشه یک مسیر انتخاب کن و راه فرار را باز نگه دار.',
        'هر بار با یک گروه بجنگ، حملهٔ دشمن را بخوان و از مهارتی که HUD آماده نشان می‌دهد استفاده کن.',
      ],
    },
    alternative: {
      en: 'If the fight is too heavy, retreat to a safe spot, heal, change the equipped skill or weapon, and return after the cooldown resets.',
      fa: 'اگر جنگ سنگین است، به جای امن برگرد، درمان کن، مهارت یا اسلحهٔ مجهز را عوض کن و بعد از تمام شدن کول‌داون برگرد.',
    },
    sourceUrl: 'https://en.wikipedia.org/wiki/Role-playing_game',
    sourceLabel: 'Role-playing game — genre reference',
  },
  'survival-manual': {
    key: 'survival-manual',
    label: 'Survival / Crafting',
    labelFa: 'بقا / ساخت‌وساز',
    templateKey: 'survival-manual',
    controlKind: 'survival-manual',
    genres: ['survival', 'survival_crafting', 'viking_survival', 'survival_adventure', 'survival_mmo', 'metaverse_sandbox', 'sandbox', '2d_sandbox', 'crafting'],
    objectiveTerms: [
      'survive', 'gather', 'collect', 'craft', 'build', 'shelter', 'find', 'escape',
      'cook', 'repair', 'fix', 'scavenge', 'loot', 'eat', 'drink', 'rest', 'night',
      'زنده بمان', 'جمع', 'ساخت', 'پناه', 'پیدا', 'فرار', 'بساز', 'تعمیر', 'غارت', 'بخور', 'شب',
    ],
    hudTerms: [
      'health', 'hunger', 'thirst', 'stamina', 'temperature', 'durability', 'inventory',
      'hotbar', 'day', 'night', 'time', 'craft', 'build', 'weight', 'oxygen', 'fuel',
      'جان', 'گرسنگی', 'تشنگی', 'استقامت', 'دما', 'کوله', 'هات‌بار', 'روز', 'شب', 'زمان', 'ساخت',
    ],
    hudProfile: 'Survival games normally keep health, hunger and thirst near a bottom corner, the hotbar along the bottom, and the day/time or temperature at a top corner.',
    checkFirst: [
      'Read health, hunger, thirst and temperature/stamina before leaving shelter.',
      'Check the hotbar for the right tool or food before moving.',
      'Read the day/time or objective line to know whether night is coming.',
      'Check the crafting prompt or inventory for the next tool you need.',
    ],
    referenceSteps: {
      en: [
        'Read the health, hunger, thirst and temperature bars before leaving your shelter.',
        'Check the hotbar and inventory for a tool, food or bandage you can use now.',
        'Gather only what the objective needs, and return before the day/night timer turns.',
        'Craft or repair the tool before entering a new area, and keep one escape route open.',
      ],
      fa: [
        'قبل از ترک پناه، جان، گرسنگی، تشنگی و دما را بخوان.',
        'هات‌بار و کوله را برای ابزار، غذا یا باندی که همین حالا لازم داری چک کن.',
        'فقط چیزی را جمع کن که هدف می‌خواهد و قبل از عوض شدن زمان روز/شب برگرد.',
        'قبل از ورود به منطقهٔ تازه ابزار را بساز یا تعمیر کن و یک راه فرار باز نگه دار.',
      ],
    },
    alternative: {
      en: 'If the area is too dangerous at night, stay in shelter, eat and repair first, and move out when the day timer starts again.',
      fa: 'اگر منطقه در شب خطرناک است، در پناه بمان، اول غذا بخور و تعمیر کن و وقتی زمان روز دوباره شروع شد بیرون برو.',
    },
    sourceUrl: 'https://en.wikipedia.org/wiki/Survival_game',
    sourceLabel: 'Survival game — genre reference',
  },
  'simulation-dashboard': {
    key: 'simulation-dashboard',
    label: 'Simulation / Management',
    labelFa: 'شبیه‌سازی / مدیریت',
    templateKey: 'simulation-dashboard',
    controlKind: 'simulation-dashboard',
    genres: ['simulation', 'life_sim', 'simulation', 'management', 'tycoon', 'farming', 'space_exploration', 'vehicle_sim'],
    objectiveTerms: [
      'objective', 'goal', 'build', 'upgrade', 'expand', 'deliver', 'produce', 'manage',
      'repair', 'assign', 'plan', 'research', 'buy', 'sell', 'profit', 'target',
      'هدف', 'ساخت', 'ارتقا', 'توسعه', 'تحویل', 'تولید', 'مدیریت', 'تعمیر', 'برنامه', 'خرید', 'فروش', 'سود',
    ],
    hudTerms: [
      'money', 'budget', 'income', 'expenses', 'power', 'water', 'population', 'happiness',
      'production', 'storage', 'time', 'date', 'speed', 'research', 'level', 'workers',
      'پول', 'بودجه', 'درآمد', 'هزینه', 'برق', 'آب', 'جمعیت', 'شادی', 'تولید', 'انبار', 'زمان', 'سطح',
    ],
    hudProfile: 'Simulation games normally put budget/population/production counters along the top or side, the selected object panel at the bottom, and the objective or time in a top corner.',
    checkFirst: [
      'Read the budget, population or production counters at the top or side.',
      'Check the objective/time line in the top corner.',
      'Inspect the selected object panel at the bottom before placing or upgrading it.',
      'Check whether power, water or another service is marked as short or disconnected.',
    ],
    referenceSteps: {
      en: [
        'Read the budget and the objective/time line before spending money.',
        'Check the service counters for a shortage or warning marked by the HUD.',
        'Select the building or object already placed and read its own panel before upgrading.',
        'Make one change at a time and watch the counters before starting the next build.',
      ],
      fa: [
        'قبل از خرج کردن پول، بودجه و خط هدف/زمان را بخوان.',
        'شمارنده‌های خدمات را برای کمبود یا هشداری که HUD نشان می‌دهد چک کن.',
        'ساختمان یا شیء ساخته‌شده را انتخاب کن و قبل از ارتقا پنل خودش را بخوان.',
        'هر بار یک تغییر بده و قبل از ساخت بعدی شمارنده‌ها را ببین.',
      ],
    },
    alternative: {
      en: 'If a service warning is growing, pause new spending, repair or reconnect the marked service, and upgrade only after the counters recover.',
      fa: 'اگر هشدار یک خدمت بیشتر می‌شود، خرج جدید را متوقف کن، خدمت مشخص‌شده را تعمیر یا وصل کن و فقط بعد از برگشت شمارنده‌ها ارتقا بده.',
    },
    sourceUrl: 'https://en.wikipedia.org/wiki/Simulation_video_game',
    sourceLabel: 'Simulation game — genre reference',
  },
  fighting: {
    key: 'fighting',
    label: 'Fighting',
    labelFa: 'مبارزه‌ای',
    templateKey: 'sports-broadcast',
    controlKind: 'fighting',
    genres: ['fighting', 'arena_fighter', 'platform_fighter', 'martial_arts'],
    objectiveTerms: [
      'round', 'ko', 'finish', 'win', 'combo', 'counter', 'block', 'parry', 'super', 'special',
      'دور', 'برد', 'کمبو', 'ضدحمله', 'بلاک', 'پری', 'فینیشر',
    ],
    hudTerms: [
      'health', 'super', 'meter', 'round', 'timer', 'combo', 'hit', 'damage', 'drive', 'gauge',
      'جان', 'سوپر', 'نوار', 'دور', 'زمان', 'کمبو', 'ضربه', 'آسیب', 'گیج',
    ],
    hudProfile: 'Fighting games normally keep the health bars and super/drive meter along the top or bottom, and the round timer at the top centre.',
    checkFirst: [
      'Read both health bars and the round timer at the top.',
      'Check your super/drive meter before spending it.',
      'Look for the hit/advantage indicator or combo counter on screen.',
    ],
    referenceSteps: {
      en: [
        'Read the round timer and both health bars before choosing to attack or block.',
        'Check your super or drive meter and keep enough to punish the opponent’s next move.',
        'Block one attack, watch the opponent recover, then use the combo your HUD shows is ready.',
        'Play one round at a time; after a lost round, change your opening move.',
      ],
      fa: [
        'قبل از انتخاب حمله یا بلاک، زمان دور و هر دو نوار جان را بخوان.',
        'نوار سوپر یا درایو را چک کن و مقدار کافی برای مجازات حرکت بعدی حریف نگه دار.',
        'یک حمله را بلاک کن، برگشت حریف را ببین و بعد کمبویی که HUD آماده نشان می‌دهد را بزن.',
        'هر بار یک دور بازی کن؛ بعد از دور باخته حرکت آغازینت را عوض کن.',
      ],
    },
    alternative: {
      en: 'If the opponent keeps attacking first, block and wait for the recovery frame, then counter with a shorter combo.',
      fa: 'اگر حریف اول حمله می‌کند، بلاک کن و منتظر فریم برگشت بمان، بعد با کمبوی کوتاه‌تر جواب بده.',
    },
    sourceUrl: 'https://en.wikipedia.org/wiki/Fighting_game',
    sourceLabel: 'Fighting game — genre reference',
  },
};

export const FAMILY_KEYS = Object.keys(FAMILY_PROFILES) as FamilyKey[];

/** The family a catalogue genre belongs to; unknown genres stay honest. */
export function familyForGenre(rawGenre: string, realm = ''): FamilyProfile | null {
  const genre = `${rawGenre ?? ''}`.toLowerCase().trim();
  const value = `${genre} ${`${realm ?? ''}`.toLowerCase()}`.trim();
  if (!value) return null;
  const matchFamily = (text: string): FamilyProfile | null => {
    if (!text) return null;
    for (const profile of Object.values(FAMILY_PROFILES)) {
      if (profile.genres.some((entry) => text.includes(entry))) return profile;
    }
    if (/fight|martial/.test(text)) return FAMILY_PROFILES.fighting;
    if (/rac|drive|kart/.test(text)) return FAMILY_PROFILES['racing-telemetry'];
    if (/sport|football|soccer|basket|tennis|hockey|golf|wrestl/.test(text)) return FAMILY_PROFILES['sports-broadcast'];
    if (/shoot|fps|gun|warfare|battle.?royale/.test(text)) return FAMILY_PROFILES['fps-shooter'];
    if (/strateg|moba|rts|build|tacti|card|4x/.test(text)) return FAMILY_PROFILES['tactical-strategy'];
    if (/rpg|role|souls|roguelike/.test(text)) return FAMILY_PROFILES['rpg-codex'];
    if (/surviv|craft|sandbox|mine/.test(text)) return FAMILY_PROFILES['survival-manual'];
    if (/sim|tycoon|farm|life|manage/.test(text)) return FAMILY_PROFILES['simulation-dashboard'];
    if (/story|adventure|action|horror|puzzle|platform/.test(text)) return FAMILY_PROFILES['cinematic-story'];
    return null;
  };
  // The game's own genre decides before the realm word ("sandbox story" is a
  // survival game, not a story game).
  return matchFamily(genre) || matchFamily(value);
}

export function familyFromTemplateKey(templateKey: string): FamilyProfile {
  for (const profile of Object.values(FAMILY_PROFILES)) {
    if (profile.templateKey === templateKey) return profile;
  }
  return FAMILY_PROFILES['tactical-strategy'];
}

export function familyLabel(profile: FamilyProfile, language: string): string {
  return String(language || '').toLowerCase().startsWith('fa') ? profile.labelFa : profile.label;
}
