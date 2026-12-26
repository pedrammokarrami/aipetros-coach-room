/**
 * Coach Lesson — the three-feature answer for a game question.
 *
 * 1. A generated gameplay clip: an animated scene of the exact situation the
 *    visitor asked about, with play/pause, slow motion, a chaptered timeline
 *    and the matching button pressed on screen for the platform they pick.
 *    It is a generated simulation and says so; it never pretends to be
 *    recorded footage of the game.
 * 2. A coach explanation in that game's own words: four steps written in the
 *    game's vocabulary and tone, each tied to a moment of the clip, with the
 *    controller chord for PlayStation, Xbox or keyboard and mouse.
 * 3. An annotated visual guide: still frames of the same situation with
 *    arrows, zones and labels, each opening in a zoomable lightbox.
 *
 * The whole surface takes the game's palette (creator.ts merges GAME_THEMES)
 * and the game's lexicon, so a FIFA answer does not look or sound like an
 * Elden Ring one.
 */
import type { CreationPlan } from '../classify';
import type { DesignSystem, Palette, SceneOutput } from '../core';
import { esc, icon, pick } from '../core';

export interface SceneResult {
  palette: Palette;
  output: SceneOutput;
}

type Platform = 'ps' | 'xbox' | 'pc';
type Archetype = 'pitch' | 'tactical' | 'street' | 'track' | 'block' | 'arena';

interface Mechanic {
  id: string;
  pattern: RegExp;
  name: [string, string];
  /** One controller chord per chapter, per platform. */
  inputs: Array<Record<Platform, string[]>>;
  chapters: Array<{ title: [string, string]; body: [string, string] }>;
}

interface GameProfile {
  archetype: Archetype;
  platform: Platform;
  /** How the coach talks in this game. */
  voice: [string, string];
  /** The game's own words, shown as the lexicon strip. */
  lexicon: Array<[string, string]>;
}

const PALETTE: Palette = {
  bg: '#070a10',
  surface: '#101620',
  surface2: '#18202c',
  ink: '#eef3fb',
  muted: '#93a3b8',
  accent: '#38bdf8',
  accent2: '#f59e0b',
  line: 'rgba(255,255,255,.1)',
};

const GAMES: Record<string, GameProfile> = {
  'EA FC / FIFA': {
    archetype: 'pitch',
    platform: 'ps',
    voice: [
      'Coach voice: keep your shape first — then press as a unit, never alone.',
      'لحن مربی: اول شکل تیمت را نگه دار، بعد گروهی پرس کن؛ هیچ‌وقت تنها نرو.',
    ],
    lexicon: [
      ['second-man press', 'پرس بازیکن دوم'],
      ['jockey', 'جاکی (کنترل فاصله)'],
      ['off-ball run', 'دویدن بدون توپ'],
      ['first-time finish', 'ضربهٔ اول'],
      ['passing lane', 'مسیر پاس'],
    ],
  },
  'Counter-Strike 2': {
    archetype: 'tactical',
    platform: 'pc',
    voice: [
      'Coach voice: crosshair first, then the angle — never the other way round.',
      'لحن مربی: اول نشانه، بعد زاویه؛ هیچ‌وقت برعکس.',
    ],
    lexicon: [
      ['crosshair placement', 'قرارگیری نشانه'],
      ['counter-strafe', 'کانتر-استرِیف'],
      ['trade', 'ترید (پوشش هم‌تیمی)'],
      ['utility', 'یوتیلیتی'],
      ['off-angle', 'زاویهٔ غیرمنتظره'],
    ],
  },
  'Grand Theft Auto': {
    archetype: 'street',
    platform: 'ps',
    voice: [
      'Coach voice: the street punishes rushing — scout the block, then move.',
      'لحن مربی: خیابان به عجله جریمه می‌دهد؛ اول بلوک را ببین، بعد حرکت کن.',
    ],
    lexicon: [
      ['heat', 'گرمی پلیس'],
      ['cover', 'سنگر'],
      ['getaway route', 'مسیر فرار'],
      ['wanted level', 'سطح تعقیب'],
      ['drive-by', 'تیراندازی از ماشین'],
    ],
  },
  'Need for Speed': {
    archetype: 'track',
    platform: 'ps',
    voice: [
      'Coach voice: smooth is fast — the throttle is a dial, not a switch.',
      'لحن مربی: نرم بودن یعنی سرعت؛ گاز یک پیچ تنظیم است، نه کلید.',
    ],
    lexicon: [
      ['drafting', 'رفتن در سایهٔ هوا (درافت)'],
      ['nitrous', 'نیترو'],
      ['racing line', 'خط مسابقه'],
      ['apex', 'اپکس'],
      ['traction', 'چسبندگی'],
    ],
  },
  Forza: {
    archetype: 'track',
    platform: 'xbox',
    voice: [
      'Coach voice: brake before the turn, power after the apex.',
      'لحن مربی: قبل از پیچ ترمز کن، بعد از اپکس گاز بده.',
    ],
    lexicon: [
      ['trail braking', 'ترمز دنباله‌دار'],
      ['racing line', 'خط مسابقه'],
      ['draft', 'درافت'],
      ['downforce', 'نیروی رو به پایین'],
      ['lap delta', 'اختلاف زمان دور'],
    ],
  },
  Valorant: {
    archetype: 'tactical',
    platform: 'pc',
    voice: [
      'Coach voice: hold the angle, make them swing into your crosshair.',
      'لحن مربی: زاویه را نگه دار، بگذار خودشان بیایند روی نشانهٔ تو.',
    ],
    lexicon: [
      ['one-tap', 'وان-تپ'],
      ['pre-aim', 'پیش‌نشانه'],
      ['spike control', 'کنترل اسپایک'],
      ['site take', 'گرفتن سایت'],
      ['peek advantage', 'برتری پیک'],
    ],
  },
  Fortnite: {
    archetype: 'block',
    platform: 'ps',
    voice: [
      'Coach voice: build one wall, take the shot, reset — do not build a castle.',
      'لحن مربی: یک دیوار بساز، شلیک کن، ریست کن؛ قلعه نساز.',
    ],
    lexicon: [
      ['piece control', 'کنترل قطعه'],
      ['edit play', 'ادیت‌پلی'],
      ['box fight', 'نبرد جعبه‌ای'],
      ['high ground', 'ارتفاع'],
      ['mats', 'متریال‌ها'],
    ],
  },
  Minecraft: {
    archetype: 'block',
    platform: 'pc',
    voice: [
      'Coach voice: light first, then the grid — a dark build is a lost build.',
      'لحن مربی: اول نور، بعد گرید؛ ساختِ تاریک، ساختِ ازدست‌رفته است.',
    ],
    lexicon: [
      ['tick', 'تیک'],
      ['spawn-proofing', 'ضد اسپاون'],
      ['redstone clock', 'ساعت ردستون'],
      ['chunk', 'چانک'],
      ['hotbar', 'هات‌بار'],
    ],
  },
  'League of Legends': {
    archetype: 'arena',
    platform: 'pc',
    voice: [
      'Coach voice: the wave decides the fight — play the wave first.',
      'لحن مربی: موج مینیون‌ها نبرد را تعیین می‌کند؛ اول موج را بازی کن.',
    ],
    lexicon: [
      ['freeze', 'فریز کردن لاین'],
      ['trade window', 'پنجرهٔ ترید'],
      ['ward', 'وارد'],
      ['cooldown', 'کول‌داون'],
      ['recall timing', 'زمان برگشت'],
    ],
  },
  'Dota 2': {
    archetype: 'arena',
    platform: 'pc',
    voice: [
      'Coach voice: creep equilibrium is your win condition.',
      'لحن مربی: تعادل کریپ‌ها شرط برد توست.',
    ],
    lexicon: [
      ['last hit', 'لست‌هیت'],
      ['deny', 'دِنای'],
      ['rune', 'رون'],
      ['stack', 'استک'],
      ['high ground', 'های‌گراند'],
    ],
  },
  'Elden Ring': {
    archetype: 'arena',
    platform: 'ps',
    voice: [
      'Coach voice: read the wind-up, dodge late, punish once — greed kills.',
      'لحن مربی: آماده‌سازی حمله را بخوان، دیر جاخالی بده، یک ضربهٔ تنبیهی بزن؛ طمع می‌کشد.',
    ],
    lexicon: [
      ['i-frames', 'فریم‌های مصونیت'],
      ['stagger', 'استاگر'],
      ['poise', 'پویز'],
      ['telegraph', 'نشانهٔ حمله'],
      ['flask window', 'پنجرهٔ فلاسک'],
    ],
  },
  'Rocket League': {
    archetype: 'pitch',
    platform: 'ps',
    voice: [
      'Coach voice: rotate back post — the ball is never yours twice in a row.',
      'لحن مربی: به تیر عقب برگرد؛ توپ دو بار پشت‌سرهم مال تو نیست.',
    ],
    lexicon: [
      ['rotation', 'چرخش'],
      ['boost steal', 'دزدیدن بوست'],
      ['flip reset', 'فلیپ ریست'],
      ['back post', 'تیر عقب'],
      ['kickoff', 'کیک‌آف'],
    ],
  },
  'Apex Legends': {
    archetype: 'tactical',
    platform: 'ps',
    voice: [
      'Coach voice: cover, reload, then peek — never peek twice from the same rock.',
      'لحن مربی: سنگر، خشاب، بعد نگاه؛ از یک سنگ دو بار نگاه نکن.',
    ],
    lexicon: [
      ['peek', 'پیک'],
      ['shield swap', 'تعویض شیلد'],
      ['third party', 'پارتی سوم'],
      ['ring rotation', 'چرخش رینگ'],
      ['hip fire', 'شلیک از کمر'],
    ],
  },
  'Overwatch 2': {
    archetype: 'arena',
    platform: 'ps',
    voice: [
      'Coach voice: play the corner, not the open — cover is your second health bar.',
      'لحن مربی: گوشه را بازی کن نه فضای باز؛ سنگر نوار جان دوم توست.',
    ],
    lexicon: [
      ['ult economy', 'اکونومی اولت'],
      ['peel', 'پیل (دفاع از هم‌تیمی)'],
      ['high ground', 'ارتفاع'],
      ['cooldown trade', 'ترید کول‌داون'],
      ['off-angle', 'زاویهٔ جانبی'],
    ],
  },
  'Cyberpunk 2077': {
    archetype: 'street',
    platform: 'pc',
    voice: [
      'Coach voice: hack the room before you enter it.',
      'لحن مربی: قبل از ورود، اتاق را هک کن.',
    ],
    lexicon: [
      ['quickhack', 'کویک‌هک'],
      ['RAM', 'رم سایبرور'],
      ['sandevistan', 'سندویستان'],
      ['ricochet', 'ریکوشه'],
      ['vehicles', 'خودروها'],
    ],
  },
  'Genshin Impact': {
    archetype: 'arena',
    platform: 'ps',
    voice: [
      'Coach voice: reactions carry the damage — set up the element, then switch.',
      'لحن مربی: واکنش‌ها آسیب را می‌سازند؛ عنصر را بخوابان، بعد سوییچ کن.',
    ],
    lexicon: [
      ['elemental reaction', 'واکنش عنصری'],
      ['stamina', 'استقامت'],
      ['energy recharge', 'شارژ انرژی'],
      ['i-frame', 'فریم مصونیت'],
      ['rotation', 'روتیشن'],
    ],
  },
  'Tomb Raider': {
    archetype: 'street',
    platform: 'ps',
    voice: [
      'Coach voice: look before you climb — the ledge is always where the light is not.',
      'لحن مربی: قبل از بالا رفتن نگاه کن؛ لبه همان‌جاست که نور نیست.',
    ],
    lexicon: [
      ['ledge grab', 'گرفتن لبه'],
      ['survival instinct', 'غریزهٔ بقا'],
      ['camp', 'کمپ'],
      ['craft', 'ساخت'],
      ['grapple', 'گرَپل'],
    ],
  },
  'Max Payne': {
    archetype: 'street',
    platform: 'pc',
    voice: [
      'Coach voice: enter the room with bullet time already rolling.',
      'لحن مربی: با بولدت‌تایم روشن وارد اتاق شو.',
    ],
    lexicon: [
      ['bullet time', 'بولدت‌تایم'],
      ['shootdodge', 'شوت‌داج'],
      ['painkiller', 'مسکن'],
      ['cover', 'سنگر'],
      ['last bullet', 'آخرین گلوله'],
    ],
  },
};

const DEFAULT_PROFILE: GameProfile = {
  archetype: 'arena',
  platform: 'pc',
  voice: [
    'Coach voice: one clean input at a time — the scene shows you when.',
    'لحن مربی: هر بار یک ورودی تمیز؛ صحنه به تو نشان می‌دهد کِی.',
  ],
  lexicon: [
    ['timing window', 'پنجرهٔ زمان‌بندی'],
    ['input', 'ورودی'],
    ['cue', 'نشانه'],
    ['recovery', 'ریکاوری'],
    ['read', 'خواندن موقعیت'],
  ],
};

const MECHANICS: Mechanic[] = [
  {
    id: 'press',
    pattern: /\b(press|pressing|press\s+trigger|high\s+press|gegenpress)\b|پرس|فشار\s*(آوردن|دادن|گروهی)|پرسینگ/i,
    name: ['Pressing', 'پرس کردن'],
    inputs: [
      { ps: ['R1'], xbox: ['RB'], pc: ['Shift'] },
      { ps: ['L2'], xbox: ['LT'], pc: ['Ctrl'] },
      { ps: ['R1', '+', '□'], xbox: ['RB', '+', 'X'], pc: ['Shift', '+', 'Q'] },
      { ps: ['○'], xbox: ['B'], pc: ['Space'] },
    ],
    chapters: [
      {
        title: ['Read the trigger', 'زمان شروع پرس را بخوان'],
        body: [
          'Press only when the ball carrier has a heavy touch or their back is to your goal. If they face forward with time, pressing now drags your whole shape out of place.',
          'فقط وقتی پرس کن که صاحب توپ لمس سنگین دارد یا پشتش به دروازهٔ توست. اگر رو به جلو و با زمان بازی می‌کند، پرس کردن حالا کل شکل تیمت را از هم می‌پاشد.',
        ],
      },
      {
        title: ['Shut the pass lane first', 'اول مسیر پاس را ببند'],
        body: [
          'Move the nearest midfielder into the passing lane before you send the presser. Cutting the next pass is what turns a chase into a turnover.',
          'قبل از فرستادن بازیکن پرس، نزدیک‌ترین هافبک را در مسیر پاس بگذار. بستن پاس بعدی است که تعقیب را به توپ‌گیری تبدیل می‌کند.',
        ],
      },
      {
        title: ['Send the second man', 'بازیکن دوم را بفرست'],
        body: [
          'Hold second-man press so two players arrive together: one attacks the ball, the other covers the return pass. A one-man press is an invitation to be passed through.',
          'پرس بازیکن دوم را نگه دار تا دو بازیکن هم‌زمان برسند: یکی سراغ توپ می‌رود، دیگری پاس برگشتی را می‌پوشاند. پرس تک‌نفره دعوت به رد شدن است.',
        ],
      },
      {
        title: ['Win it and go forward', 'توپ را بگیر و رو به جلو برو'],
        body: [
          'On the turnover, your first touch goes forward into space, not back to the defence. The press only pays if the next action attacks.',
          'در لحظهٔ توپ‌گیری، اولین لمس تو به فضای جلو می‌رود، نه به دفاع. پرس فقط وقتی می‌ارزد که حرکت بعدی حمله باشد.',
        ],
      },
    ],
  },
  {
    id: 'finish',
    pattern: /\b(shoot|shooting|finish|finishing|score|goal|shot)\b|شوت|ضربه\s*(به\s*)?(دروازه|چوپ)|گل\s*زدن|تمام\s*کننده/i,
    name: ['Finishing', 'ضربهٔ نهایی'],
    inputs: [
      { ps: ['○'], xbox: ['B'], pc: ['LMB'] },
      { ps: ['R1', '+', '○'], xbox: ['RB', '+', 'B'], pc: ['Shift', '+', 'LMB'] },
      { ps: ['L1', '+', '○'], xbox: ['LB', '+', 'B'], pc: ['Q', '+', 'LMB'] },
      { ps: ['×'], xbox: ['A'], pc: ['Space'] },
    ],
    chapters: [
      {
        title: ['Body shape before the shot', 'شکل بدن قبل از ضربه'],
        body: [
          'Open your hips toward the far post before the ball arrives. A shot taken across your body is half as accurate as one taken in stride.',
          'قبل از رسیدن توپ، باسن را به سمت تیر دور باز کن. ضربه‌ای که از عرض بدن زده شود، نصف ضربه‌ای است که در ریتم حرکت زده می‌شود.',
        ],
      },
      {
        title: ['Time the first-time finish', 'ضربهٔ اول را زمان‌بندی کن'],
        body: [
          'When the pass is ahead of you, hit it first time. One extra touch gives the keeper the half second he needs.',
          'وقتی پاس جلوی توست، همان اول ضربه بزن. یک لمس اضافه، نیم‌ثانیه‌ای که دروازه‌بان لازم دارد را به او می‌دهد.',
        ],
      },
      {
        title: ['Pick the corner, not power', 'گوشه را انتخاب کن، نه قدرت'],
        body: [
          'Aim with the left stick toward the far corner and keep the power bar under half. Placement beats power at every distance inside the box.',
          'با استیک چپ سمت گوشهٔ دور را هدف بگیر و نوار قدرت را زیر نصف نگه دار. در داخل محوطه، دقت از قدرت جلوتر است.',
        ],
      },
      {
        title: ['Follow the rebound', 'دنبال ریباند برو'],
        body: [
          'Take the shot while already moving toward the goal: if the keeper parries, the rebound is yours.',
          'ضربه را در حالی بزن که از قبل به سمت دروازه در حرکت هستی: اگر دروازه‌بان دفع کند، ریباند مال توست.',
        ],
      },
    ],
  },
  {
    id: 'defend',
    pattern: /\b(defend|defending|defence|defense|tackle|jockey|contain|block)\b|دفاع|تکل|جاگیری|کنترل\s*فاصله/i,
    name: ['Defending', 'دفاع کردن'],
    inputs: [
      { ps: ['L2'], xbox: ['LT'], pc: ['Ctrl'] },
      { ps: ['L1'], xbox: ['LB'], pc: ['Q'] },
      { ps: ['○'], xbox: ['B'], pc: ['Space'] },
      { ps: ['×'], xbox: ['A'], pc: ['LMB'] },
    ],
    chapters: [
      {
        title: ['Jockey, do not dive in', 'جاکی کن، شیرجه نزن'],
        body: [
          'Hold jockey and stay goal-side. A defender who dives in is a defender who is no longer in the play.',
          'جاکی را نگه دار و سمت دروازه بمان. مدافعی که شیرجه می‌زند، مدافعی است که دیگر در بازی نیست.',
        ],
      },
      {
        title: ['Show them to the wing', 'آن‌ها را به کناره هدایت کن'],
        body: [
          'Angle your body to force the carrier wide and away from the middle. The touchline is your extra defender.',
          'بدن را زاویه بده تا صاحب توپ را به کناره و دور از مرکز برانی. خط کناره مدافع اضافهٔ توست.',
        ],
      },
      {
        title: ['Tackle only on the heavy touch', 'فقط روی لمس سنگین تکل بزن'],
        body: [
          'Commit the tackle when the ball is pushed away from their feet, never while they shield it.',
          'تکل را وقتی بزن که توپ از پایشان جدا شده، هرگز وقتی که توپ را با بدن می‌پوشانند.',
        ],
      },
      {
        title: ['Recover the shape', 'شکل را برگردان'],
        body: [
          'After the challenge, the nearest defender fills the gap you left before hunting the next ball.',
          'بعد از تکل، نزدیک‌ترین مدافع جای خالی تو را پر می‌کند، قبل از شکار توپ بعدی.',
        ],
      },
    ],
  },
  {
    id: 'aim',
    pattern: /\b(aim|aiming|crosshair|headshot|one[- ]?tap|snipe|sniping|flick)\b|نشانه(\s*گیری)?|هدشات|کراس\s*هر|اسنایپ/i,
    name: ['Aim & crosshair placement', 'نشانه‌گیری و قرارگیری نشانه'],
    inputs: [
      { ps: ['R3'], xbox: ['RS'], pc: ['Mouse'] },
      { ps: ['L1'], xbox: ['LB'], pc: ['Alt'] },
      { ps: ['△'], xbox: ['Y'], pc: ['Space'] },
      { ps: ['R1'], xbox: ['RB'], pc: ['Shift'] },
    ],
    chapters: [
      {
        title: ['Crosshair at head height', 'نشانه در ارتفاع سر'],
        body: [
          'Keep the crosshair at head height before the enemy appears. Aiming starts from where your crosshair already is, not from where you move it.',
          'قبل از ظاهر شدن دشمن، نشانه را در ارتفاع سر نگه دار. نشانه‌گیری از جایی شروع می‌شود که نشانه‌ات هست، نه از جایی که آن را می‌بری.',
        ],
      },
      {
        title: ['Peek the corner, not the room', 'گوشه را ببین، نه کل اتاق'],
        body: [
          'Clear one corner at a time and pre-aim the width of a shoulder away from the wall — that is where heads appear.',
          'هر بار یک گوشه را پاک کن و نشانه را به اندازهٔ یک شانه از دیوار فاصله بده؛ سرها همان‌جا ظاهر می‌شوند.',
        ],
      },
      {
        title: ['Stop before you shoot', 'قبل از شلیک بایست'],
        body: [
          'Counter-strafe to a stop before the shot; a bullet fired in motion goes where the movement wants it to.',
          'قبل از شلیک با کانتر-استرِیف بایست؛ گلوله‌ای که در حرکت شلیک شود، همان‌جا می‌رود که حرکت می‌خواهد.',
        ],
      },
      {
        title: ['Reset after every burst', 'بعد از هر بورست ریست کن'],
        body: [
          'Two or three rounds, then return the crosshair to head height. Spraying longer turns skill into chance.',
          'دو سه گلوله، بعد نشانه را به ارتفاع سر برگردان. اسپری طولانی‌تر مهارت را به شانس تبدیل می‌کند.',
        ],
      },
    ],
  },
  {
    id: 'drift',
    pattern: /\b(drift|drifting|handbrake|slide|powerslide)\b|دریفت|درفت|ترمز\s*دستی/i,
    name: ['Drifting', 'دریفت'],
    inputs: [
      { ps: ['L2', '+', '○'], xbox: ['LT', '+', 'B'], pc: ['Shift', '+', 'Space'] },
      { ps: ['R1'], xbox: ['RB'], pc: ['Ctrl'] },
      { ps: ['×'], xbox: ['A'], pc: ['Space'] },
      { ps: ['L2'], xbox: ['LT'], pc: ['Shift'] },
    ],
    chapters: [
      {
        title: ['Slow in, angle set before the apex', 'کند ورود، زاویه قبل از اپکس'],
        body: [
          'Brake in a straight line, then turn in and hit the handbrake once. A drift started before the corner is a drift that ends in the barrier.',
          'در خط مستقیم ترمز کن، بعد فرمان بده و یک بار هندبریک را بزن. دریفتی که قبل از پیچ شروع شود، در دیوار تمام می‌شود.',
        ],
      },
      {
        title: ['Catch it with the throttle', 'با گاز کنترلش کن'],
        body: [
          'Lift the throttle to tighten the line, add it to widen it. Steering sets the angle; throttle shapes the arc.',
          'با برداشتن گاز خط را تنگ‌تر کن، با گاز دادن بازترش کن. فرمان زاویه را می‌سازد و گاز قوس را.',
        ],
      },
      {
        title: ['Counter-steer gently', 'پادفرمان نرم'],
        body: [
          'Point the front wheels where you want to go, not where you are sliding. Small corrections only.',
          'چرخ‌های جلو را جایی بگیر که می‌خواهی بروی، نه جایی که داری می‌لغزی. فقط اصلاح‌های کوچک.',
        ],
      },
      {
        title: ['Straighten, then power out', 'راست کن، بعد گاز بده'],
        body: [
          'Release the handbrake and let the car straighten before full throttle; exiting sideways throws away the whole corner.',
          'هندبریک را رها کن و بگذار ماشین صاف شود بعد گاز کامل بده؛ خروج کج کل پیچ را دور می‌ریزد.',
        ],
      },
    ],
  },
  {
    id: 'combo',
    pattern: /\b(combo|combo\s+string|string|cancel)\b|کمبو|زنجیرهٔ\s*حرکات/i,
    name: ['Combo execution', 'اجرای کمبو'],
    inputs: [
      { ps: ['□', '□'], xbox: ['X', 'X'], pc: ['LMB', 'LMB'] },
      { ps: ['△'], xbox: ['Y'], pc: ['RMB'] },
      { ps: ['○'], xbox: ['B'], pc: ['Space'] },
      { ps: ['R2'], xbox: ['RT'], pc: ['Shift'] },
    ],
    chapters: [
      {
        title: ['Open with the safe starter', 'با حرکت مطمئن شروع کن'],
        body: [
          'Start the string with the fastest, safest move you have. A combo only exists if the first hit connects.',
          'زنجیره را با سریع‌ترین و مطمئن‌ترین حرکتت شروع کن. کمبو فقط وقتی وجود دارد که ضربهٔ اول بنشیند.',
        ],
      },
      {
        title: ['Hit the cancel window', 'در پنجرهٔ کنسل ضربه بزن'],
        body: [
          'Press the next input on the frame the recovery starts, not when the animation ends. That gap is the whole combo.',
          'ورودی بعدی را در فرِیمی که ریکاوری شروع می‌شود بزن، نه وقتی انیمیشن تمام شده. همان فاصله کل کمبو است.',
        ],
      },
      {
        title: ['Confirm on a hit, reset on a block', 'روی ضربه ادامه بده، روی بلاک ریست کن'],
        body: [
          'Watch the hit effect: continue the string when it lands, stop when it is blocked and return to neutral.',
          'افکت ضربه را ببین: وقتی نشست زنجیره را ادامه بده، وقتی بلاک شد بایست و به حالت عادی برگرد.',
        ],
      },
      {
        title: ['End in a safe recovery', 'با ریکاوری مطمئن تمام کن'],
        body: [
          'Finish the string on a move that leaves you safe if it fails, so a dropped combo costs position and not the round.',
          'زنجیره را با حرکتی تمام کن که اگر خراب شد در امان باشی، تا کمبوی خراب فقط موقعیت هزینه داشته باشد نه راند.',
        ],
      },
    ],
  },
  {
    id: 'boss',
    pattern: /\b(boss|bosses|phase|elite|final\s+enemy)\b|باس|غول\s*آخر|فاز\s*دوم/i,
    name: ['Reading a boss pattern', 'خواندن الگوی باس'],
    inputs: [
      { ps: ['○'], xbox: ['B'], pc: ['Space'] },
      { ps: ['×'], xbox: ['A'], pc: ['Shift'] },
      { ps: ['R1'], xbox: ['RB'], pc: ['LMB'] },
      { ps: ['L1'], xbox: ['LB'], pc: ['Q'] },
    ],
    chapters: [
      {
        title: ['Watch the wind-up, not the weapon', 'آماده‌سازی را ببین، نه سلاح را'],
        body: [
          'Each attack has a tell: a shoulder dip, a raised arm, a shifted weight. Learn the tell and you know the attack before it starts.',
          'هر حمله یک نشانه دارد: افتادن شانه، بالارفتن دست، جابه‌جایی وزن. نشانه را یاد بگیری، پیش از شروع حمله آن را می‌شناسی.',
        ],
      },
      {
        title: ['Dodge late, not early', 'دیر جاخالی بده، نه زود'],
        body: [
          'Dodge into the final frames before the strike lands. Rolling early is how you get caught at the end of your own roll.',
          'پیش از نشستن ضربه، در آخرین فرِیم‌ها جاخالی بده. جاخالی زود باعث می‌شود در پایان رولت گرفتار شوی.',
        ],
      },
      {
        title: ['Punish once, then reset', 'یک بار تنبیه بزن، بعد عقب'],
        body: [
          'One clean punish after the combo ends, then return to neutral. Extra hits are what turn a won fight into a lost one.',
          'بعد از تمام شدن کمبوی باس، یک ضربهٔ تمیز بزن و برگرد. ضربه‌های اضافه، نبرد برده را به باخته تبدیل می‌کنند.',
        ],
      },
      {
        title: ['Prepare for the phase shift', 'برای تغییر فاز آماده باش'],
        body: [
          'When their health crosses the threshold, back off before the phase change and heal while they reset. Do not spend a flask mid-combo.',
          'وقتی جانشان به مرز فاز می‌رسد، قبل از تغییر فاز عقب برو و همان‌جا که ریست می‌کنند درمان کن. فلاسک را وسط کمبو خرج نکن.',
        ],
      },
    ],
  },
  {
    id: 'craft',
    pattern: /\b(craft|crafting|build|building|farm|trap|redstone|mine)\b|ساخت(?:\s*و\s*ساز)?|کرافت|ماین|تله|فارم/i,
    name: ['Building & crafting', 'ساخت‌وساز'],
    inputs: [
      { ps: ['×'], xbox: ['A'], pc: ['LMB'] },
      { ps: ['□'], xbox: ['X'], pc: ['R'] },
      { ps: ['R1'], xbox: ['RB'], pc: ['Shift'] },
      { ps: ['△'], xbox: ['Y'], pc: ['E'] },
    ],
    chapters: [
      {
        title: ['Gather the exact list', 'دقیقاً همان فهرست را جمع کن'],
        body: [
          'Count what the build needs before you start. A half-gathered project stalls in the middle where it is most exposed.',
          'قبل از شروع، دقیقاً بشمار که ساخت چه می‌خواهد. پروژهٔ نیمه‌جمع‌شده، همان‌جا که بیشتر در خطر است متوقف می‌شود.',
        ],
      },
      {
        title: ['Lay out on a grid', 'روی گرید بچین'],
        body: [
          'Place the first row, count its blocks, then copy it on the next row. A grid you can count is a grid you can fix.',
          'ردیف اول را بچین، تعدادش را بشمار، بعد ردیف بعدی را همان‌طور بچین. گریدی که بشماری‌اش، گریدی است که می‌توانی تعمیرش کنی.',
        ],
      },
      {
        title: ['Make it repeatable', 'تکرارپذیرش کن'],
        body: [
          'Build one unit that works, then copy the unit. Ten copies of a finished module beat ten half-built ones.',
          'یک واحد بساز که کار کند، بعد همان واحد را کپی کن. ده کپی از یک ماژول کامل بهتر از ده ماژول نیم‌کاره است.',
        ],
      },
      {
        title: ['Close every opening', 'همهٔ راه‌های ورودی را ببند'],
        body: [
          'Walk the finished build once from the outside and close what you find: a single open block is what breaks it.',
          'یک بار ساخت را از بیرون دور بزن و هر چه باز بود ببند: همان یک بلوک باز است که کار را خراب می‌کند.',
        ],
      },
    ],
  },
];

/** Extra named moves the request may mention, mapped to a mechanic. */
const ALIASES: Array<[RegExp, string]> = [
  [/\b(dribble|skill\s*move|stepover|heel)\b|دریبل|حرکت\s*انفرادی|اسکیل/i, 'aim'],
  [/\b(dodge|parry|roll|block\s*out|evade)\b|جاخالی|رول|پری|سپر/i, 'boss'],
  [/\b(rotation|rotate|positioning|position)\b|روتیشن|پوزیشن\s*گیری/i, 'defend'],
  [/\b(recoil|spray\s+control|spray)\b|ریکویل|اسپری/i, 'aim'],
];

function mechanicFor(request: string): Mechanic | null {
  const text = request.toLowerCase();
  for (const alias of ALIASES) {
    if (alias[0].test(text)) {
      const found = MECHANICS.find((item) => item.id === alias[1]);
      if (found) return found;
    }
  }
  return MECHANICS.find((item) => item.pattern.test(text)) || null;
}

function genericMechanic(topic: string, isFa: boolean): Mechanic {
  const subject = topic || pick(isFa, 'this situation', 'همین موقعیت');
  return {
    id: 'generic',
    pattern: /.*/,
    name: [subject, subject],
    inputs: [
      { ps: ['□'], xbox: ['X'], pc: ['LMB'] },
      { ps: ['×'], xbox: ['A'], pc: ['Space'] },
      { ps: ['R1'], xbox: ['RB'], pc: ['Shift'] },
      { ps: ['○'], xbox: ['B'], pc: ['Q'] },
    ],
    chapters: [
      {
        title: ['Read the situation', 'موقعیت را بخوان'],
        body: [
          'Look at where your player, the ball and the target are before touching anything. The clip pauses on exactly that frame.',
          'قبل از هر ورودی ببین بازیکن تو، توپ و هدف کجا هستند. کلیپ دقیقاً روی همان فرِیم توقف می‌کند.',
        ],
      },
      {
        title: ['Set the input', 'ورودی را بگذار'],
        body: [
          'Make one clean input: the chord shown on screen. Extra presses during the same window cancel each other.',
          'یک ورودی تمیز بده: همان ترکیبی که روی صفحه می‌بینی. فشارهای اضافه در همان پنجره همدیگر را خنثی می‌کنند.',
        ],
      },
      {
        title: ['Execute on the cue', 'روی نشانه اجرا کن'],
        body: [
          'Act on the highlighted moment, not earlier. The cue fires when the opening actually opens.',
          'روی لحظهٔ هایلایت‌شده عمل کن، نه زودتر. نشانه وقتی روشن می‌شود که فرصت واقعاً باز شده باشد.',
        ],
      },
      {
        title: ['Check the result and repeat', 'نتیجه را ببین و تکرار کن'],
        body: [
          'If it landed, note the timing; if it failed, watch which input moved and fix only that one.',
          'اگر نشست، زمان‌بندی را یادداشت کن؛ اگر نشد، ببین کدام ورودی جابه‌جا شد و فقط همان را درست کن.',
        ],
      },
    ],
  };
}

function markers(markup: string, ids: boolean, pose?: Record<string, [number, number]>): string {
  return markup.replace(/data-mv="(\d)"/g, (_match, key: string) => {
    const parts = [`data-mv="${key}"`];
    if (ids) parts.push(`id="m${key}"`);
    const spot = pose ? pose[key] : null;
    if (spot) parts.push(`transform="translate(${spot[0].toFixed(1)} ${spot[1].toFixed(1)})"`);
    return parts.join(' ');
  });
}

function posAt(points: Array<[number, number, number]>, time: number): [number, number] | null {
  if (!points || !points.length) return null;
  if (time <= points[0][0]) return [points[0][1], points[0][2]];
  for (let i = 1; i < points.length; i += 1) {
    if (time <= points[i][0]) {
      const a = points[i - 1];
      const b = points[i];
      const span = Math.max(0.0001, b[0] - a[0]);
      const k = (time - a[0]) / span;
      return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
    }
  }
  const last = points[points.length - 1];
  return [last[1], last[2]];
}

function silhouette(archetype: Archetype): string {
  const a = 'var(--accent)';
  const b = 'var(--accent-2)';
  if (archetype === 'pitch') {
    return `<g class="world">
      <rect x="0" y="0" width="640" height="360" fill="#08150f"/>
      <g fill="none" stroke="rgba(255,255,255,.16)" stroke-width="1.4">
        <rect x="24" y="24" width="592" height="312" rx="6"/>
        <path d="M320 24v312"/><circle cx="320" cy="180" r="52"/>
        <rect x="24" y="110" width="62" height="140"/><rect x="554" y="110" width="62" height="140"/>
        <path d="M24 150h18v60H24M616 150h-18v60h18"/>
      </g>
      <g fill="rgba(56,189,248,.06)" stroke="rgba(56,189,248,.32)" stroke-width="1.4" data-zone>
        <rect x="360" y="70" width="240" height="110" rx="14"/>
      </g>
      <path d="M120 250C220 210 300 190 400 150" fill="none" stroke="${b}" stroke-width="2.4" stroke-dasharray="8 7" opacity=".75"/>
      <g data-movers>
        <circle data-mv="0" r="8" fill="${a}" stroke="#fff" stroke-width="1.4"/>
        <circle data-mv="1" r="7" fill="${b}" opacity=".9"/>
        <circle data-mv="2" r="7" fill="${b}" opacity=".55"/>
        <circle data-mv="3" r="6" fill="#fff" opacity=".45"/>
      </g>
    </g>`;
  }
  if (archetype === 'tactical') {
    return `<g class="world">
      <rect x="0" y="0" width="640" height="360" fill="#0a0f16"/>
      <g fill="none" stroke="rgba(255,255,255,.14)" stroke-width="1.3">
        <path d="M40 300V70h180v100h120V50h260v250H360v-70H220v70z"/>
        <rect x="70" y="100" width="90" height="60" rx="6"/><rect x="450" y="80" width="110" height="70" rx="8"/>
      </g>
      <g fill="rgba(56,189,248,.07)" stroke="rgba(56,189,248,.3)">
        <rect x="70" y="100" width="90" height="60" rx="6"/><rect x="450" y="80" width="110" height="70" rx="8"/>
      </g>
      <text x="88" y="137" fill="rgba(255,255,255,.5)" font-size="16" font-family="monospace">A</text>
      <text x="494" y="126" fill="rgba(255,255,255,.5)" font-size="16" font-family="monospace">B</text>
      <path d="M120 320C190 260 260 230 330 190S450 140 520 130" fill="none" stroke="${b}" stroke-width="2.2" stroke-dasharray="7 6" opacity=".7"/>
      <g data-movers>
        <path data-mv="0" d="M-7-7 7 7M7-7-7 7" stroke="${a}" stroke-width="2.6" stroke-linecap="round"/>
        <circle data-mv="1" r="7" fill="${b}" opacity=".85"/>
        <circle data-mv="2" r="6" fill="#fff" opacity=".5"/>
        <circle data-mv="3" r="4" fill="${a}" opacity=".8"/>
      </g>
    </g>`;
  }
  if (archetype === 'track') {
    return `<g class="world">
      <rect x="0" y="0" width="640" height="360" fill="#080b10"/>
      <path d="M70 300C70 160 180 90 320 90s250 70 250 150-90 90-180 60S160 260 140 300" fill="none" stroke="rgba(255,255,255,.18)" stroke-width="34" stroke-linecap="round"/>
      <path d="M70 300C70 160 180 90 320 90s250 70 250 150-90 90-180 60S160 260 140 300" fill="none" stroke="${a}" stroke-width="2" stroke-dasharray="10 12" opacity=".7"/>
      <g fill="rgba(56,189,248,.07)" stroke="rgba(56,189,248,.3)"><circle cx="320" cy="90" r="42"/></g>
      <g data-movers>
        <rect data-mv="0" x="-11" y="-7" width="22" height="14" rx="4" fill="${a}"/>
        <circle data-mv="1" r="5" fill="${b}"/>
        <circle data-mv="2" r="4" fill="#fff" opacity=".5"/>
        <circle data-mv="3" r="3" fill="${a}" opacity=".7"/>
      </g>
    </g>`;
  }
  if (archetype === 'block') {
    const cells: string[] = [];
    for (let row = 0; row < 4; row += 1) {
      for (let col = 0; col < 7; col += 1) {
        const x = 60 + col * 76;
        const y = 150 - row * 34;
        cells.push(
          `<path d="M${x} ${y}l38-19 38 19-38 19z" fill="rgba(255,255,255,${(0.03 + ((row + col) % 3) * 0.02).toFixed(2)})" stroke="rgba(255,255,255,.1)"/>`,
        );
      }
    }
    return `<g class="world">
      <rect x="0" y="0" width="640" height="360" fill="#0b1108"/>
      ${cells.join('')}
      <g fill="rgba(123,217,74,.14)" stroke="rgba(123,217,74,.4)"><path d="M286 116l38-19 38 19-38 19z"/></g>
      <g data-movers>
        <path data-mv="0" d="M-10-5 10 5M10-5-10 5" stroke="${a}" stroke-width="2.6" stroke-linecap="round"/>
        <circle data-mv="1" r="7" fill="${b}"/>
        <circle data-mv="2" r="6" fill="#fff" opacity=".45"/>
        <circle data-mv="3" r="4" fill="${a}" opacity=".7"/>
      </g>
    </g>`;
  }
  if (archetype === 'street') {
    return `<g class="world">
      <rect x="0" y="0" width="640" height="360" fill="#0a0c11"/>
      <g fill="rgba(255,255,255,.04)" stroke="rgba(255,255,255,.12)">
        <rect x="30" y="40" width="150" height="100" rx="6"/><rect x="210" y="30" width="120" height="120" rx="6"/>
        <rect x="370" y="50" width="200" height="90" rx="6"/><rect x="60" y="200" width="180" height="110" rx="6"/>
        <rect x="290" y="210" width="130" height="100" rx="6"/><rect x="460" y="190" width="140" height="120" rx="6"/>
      </g>
      <path d="M0 180h640M0 340h640" stroke="rgba(255,255,255,.1)" stroke-width="2" stroke-dasharray="18 16"/>
      <g fill="rgba(252,238,10,.08)" stroke="rgba(252,238,10,.32)"><rect x="200" y="150" width="250" height="40" rx="12"/></g>
      <path d="M60 300C150 280 220 200 420 176" fill="none" stroke="${b}" stroke-width="2.4" stroke-dasharray="8 7" opacity=".75"/>
      <g data-movers>
        <rect data-mv="0" x="-12" y="-6" width="24" height="12" rx="4" fill="${a}"/>
        <circle data-mv="1" r="6" fill="${b}"/>
        <circle data-mv="2" r="5" fill="#fff" opacity=".5"/>
        <circle data-mv="3" r="4" fill="${a}" opacity=".7"/>
      </g>
    </g>`;
  }
  return `<g class="world">
    <rect x="0" y="0" width="640" height="360" fill="#0b0a14"/>
    <g fill="none" stroke="rgba(255,255,255,.14)" stroke-width="1.4">
      <circle cx="320" cy="180" r="140"/><circle cx="320" cy="180" r="96"/><circle cx="320" cy="180" r="150" stroke-dasharray="4 8"/>
      <path d="M320 30v300M170 180h300"/>
      <g><rect x="150" y="90" width="20" height="20" rx="4"/><rect x="470" y="250" width="20" height="20" rx="4"/></g>
    </g>
    <g fill="rgba(217,180,94,.08)" stroke="rgba(217,180,94,.32)"><circle cx="320" cy="180" r="60"/></g>
    <path d="M180 260C250 250 290 210 320 180" fill="none" stroke="${b}" stroke-width="2.4" stroke-dasharray="8 7" opacity=".75"/>
    <g data-movers>
      <circle data-mv="0" r="9" fill="${a}" stroke="#fff" stroke-width="1.3"/>
      <circle data-mv="1" r="7" fill="${b}" opacity=".85"/>
      <circle data-mv="2" r="6" fill="#fff" opacity=".5"/>
      <circle data-mv="3" r="4" fill="${a}" opacity=".7"/>
    </g>
  </g>`;
}

function tracksFor(archetype: Archetype): Record<string, Array<[number, number, number]>> {
  if (archetype === 'pitch') {
    return {
      m0: [[0, 120, 250], [3, 220, 220], [6, 360, 160], [9, 470, 120], [12, 560, 150]],
      m1: [[0, 160, 200], [3, 250, 180], [6, 380, 130], [9, 500, 100], [12, 540, 190]],
      m2: [[0, 200, 300], [3, 290, 260], [6, 400, 200], [9, 520, 160], [12, 600, 240]],
      m3: [[0, 90, 120], [4, 180, 90], [8, 300, 70], [12, 420, 60]],
    };
  }
  if (archetype === 'tactical') {
    return {
      m0: [[0, 120, 320], [3, 200, 250], [6, 300, 200], [9, 420, 150], [12, 520, 130]],
      m1: [[0, 150, 280], [3, 230, 220], [6, 330, 170], [9, 440, 130], [12, 500, 110]],
      m2: [[0, 180, 300], [4, 300, 240], [8, 430, 190], [12, 520, 170]],
      m3: [[0, 90, 230], [6, 220, 180], [12, 380, 140]],
    };
  }
  if (archetype === 'track') {
    return {
      m0: [[0, 90, 290], [3, 150, 160], [6, 320, 100], [9, 520, 180], [12, 400, 290]],
      m1: [[0, 110, 300], [4, 200, 150], [8, 420, 110], [12, 560, 230]],
      m2: [[0, 130, 280], [4, 250, 130], [8, 460, 130], [12, 500, 280]],
      m3: [[0, 70, 260], [6, 210, 110], [12, 430, 100]],
    };
  }
  if (archetype === 'block') {
    return {
      m0: [[0, 120, 180], [3, 220, 150], [6, 320, 130], [9, 420, 150], [12, 500, 180]],
      m1: [[0, 100, 200], [3, 200, 170], [6, 300, 150], [9, 400, 170], [12, 470, 200]],
      m2: [[0, 140, 220], [4, 260, 180], [8, 400, 190], [12, 520, 220]],
      m3: [[0, 80, 160], [6, 240, 130], [12, 420, 140]],
    };
  }
  if (archetype === 'street') {
    return {
      m0: [[0, 80, 300], [3, 200, 260], [6, 340, 200], [9, 470, 170], [12, 560, 160]],
      m1: [[0, 110, 260], [3, 230, 230], [6, 370, 170], [9, 500, 150], [12, 580, 130]],
      m2: [[0, 60, 340], [4, 220, 300], [8, 400, 230], [12, 540, 210]],
      m3: [[0, 140, 200], [6, 320, 160], [12, 500, 140]],
    };
  }
  return {
    m0: [[0, 180, 260], [3, 260, 220], [6, 320, 180], [9, 390, 150], [12, 430, 200]],
    m1: [[0, 200, 285], [3, 275, 240], [6, 335, 200], [9, 400, 175], [12, 455, 215]],
    m2: [[0, 150, 220], [4, 260, 180], [8, 380, 160], [12, 470, 190]],
    m3: [[0, 120, 300], [6, 280, 250], [12, 430, 230]],
  };
}

export function renderCoachLesson(plan: CreationPlan, _design: DesignSystem): SceneResult {
  const { isFa, request, topic, game } = plan;
  const profile = GAMES[game] || DEFAULT_PROFILE;
  const mechanic = mechanicFor(request) || genericMechanic(topic, isFa);
  const t = (en: string, fa: string) => (isFa ? fa : en);
  const total = mechanic.chapters.length;
  const duration = total * 3;
  const name = pick(isFa, mechanic.name[0], mechanic.name[1]);
  const gameLabel = game || t('Gaming', 'گیمینگ');
  const tracks = tracksFor(profile.archetype);
  const stage = markers(silhouette(profile.archetype), true);

  const chapters = mechanic.chapters.map((chapter, index) => ({
    t: index * 3,
    title: isFa ? chapter.title[1] : chapter.title[0],
    body: isFa ? chapter.body[1] : chapter.body[0],
    inputs: mechanic.inputs[index] || mechanic.inputs[0],
  }));

  const chordHtml = (chord: string[]) =>
    chord
      .map((key) =>
        key === '+'
          ? '<span class="plus">+</span>'
          : `<span class="keycap">${esc(key)}</span>`,
      )
      .join('');

  const stepsHtml = chapters
    .map(
      (chapter, index) => `<li class="step" data-step="${index}">
      <button type="button" class="step-jump" data-seek="${index}">
        <span class="step-n">${String(index + 1).padStart(2, '0')}</span>
        <span class="step-t">${esc(chapter.title)}</span>
        <span class="step-go">${icon('play')}</span>
      </button>
      <p class="step-b">${esc(chapter.body)}</p>
      <div class="kbd-row" data-chord="${index}">${chordHtml(chapter.inputs[profile.platform])}</div>
    </li>`,
    )
    .join('');

  const timelineMarks = chapters
    .map(
      (chapter, index) =>
        `<button type="button" class="mark-tick" data-seek="${index}" style="left:${(index / total) * 100}%"><span>${String(index + 1).padStart(2, '0')}</span></button>`,
    )
    .join('');

  const lexicon = profile.lexicon
    .map(
      (term) =>
        `<span class="term"><b>${esc(isFa ? term[1] : term[0])}</b>${isFa ? `<i>${esc(term[0])}</i>` : ''}</span>`,
    )
    .join('');

  const shots = [0, 1, 2]
    .map((index) => {
      const pose: Record<string, [number, number]> = {};
      Object.keys(tracks).forEach((key) => {
        const spot = posAt(tracks[key], (index + 1) * 3);
        if (spot) pose[key] = spot;
      });
      const frame = markers(silhouette(profile.archetype), false, pose);
      return `<button type="button" class="shot" data-shot="${index}" aria-label="${esc(chapters[index].title)}">
        <svg viewBox="0 0 640 360" role="img" aria-hidden="true">
          ${frame}
          ${
            index === 0
              ? `<ellipse cx="470" cy="126" rx="130" ry="62" fill="none" stroke="var(--accent-2)" stroke-width="3" stroke-dasharray="10 8"/><path d="M470 46v-26" stroke="var(--accent-2)" stroke-width="3"/><circle cx="470" cy="14" r="14" fill="var(--accent-2)"/><text x="470" y="19" text-anchor="middle" font-size="15" font-family="monospace" fill="#05070c">1</text>`
              : index === 1
                ? `<path d="M150 270C240 230 320 200 430 160" fill="none" stroke="var(--accent)" stroke-width="5" stroke-linecap="round" marker-end="url(#arrowhead)"/><defs><marker id="arrowhead" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0l10 5-10 5z" fill="var(--accent)"/></marker></defs><circle cx="430" cy="160" r="26" fill="none" stroke="var(--accent)" stroke-width="3"/>`
                : `<circle cx="330" cy="190" r="54" fill="none" stroke="var(--accent-2)" stroke-width="3"/><circle cx="330" cy="190" r="10" fill="var(--accent-2)"/><path d="M384 190H470" stroke="var(--accent-2)" stroke-width="3" stroke-dasharray="7 6"/>`
          }
        </svg>
        <span class="shot-cap">${esc(chapters[index].title)}</span>
      </button>`;
    })
    .join('');

  const platformButtons = (
    [
      ['ps', 'PlayStation'],
      ['xbox', 'Xbox'],
      ['pc', t('Keyboard + mouse', 'کیبورد و ماوس')],
    ] as Array<[Platform, string]>
  )
    .map(
      ([id, label]) =>
        `<button type="button" class="plat${id === profile.platform ? ' is-on' : ''}" data-platform="${id}" aria-pressed="${id === profile.platform}">${esc(label)}</button>`,
    )
    .join('');

  const body = `<div class="app">
  <h1 class="sr-only">${esc(request)}</h1>
  <header class="topbar">
    <div class="brand">
      <span class="mark">${icon('spark')}</span>
      <div>
        <strong>AI COACH</strong>
        <small>${esc(t('Clip · coach script · visual guide', 'کلیپ · توضیح مربی · راهنمای تصویری'))}</small>
      </div>
    </div>
    <div class="tags">
      <span class="tag tag--game">${esc(gameLabel)}</span>
      <span class="tag">${esc(name)}</span>
    </div>
  </header>

  <main class="lesson" data-testid="coach-lesson">
    <section class="feature clip-feature">
      <div class="fhead">
        <span class="fnum">1</span>
        <div>
          <h2>${esc(t('Gameplay clip', 'کلیپ گیم‌پلی'))}</h2>
          <p class="fsub">${esc(t('The exact moment you asked about, slowed down and chaptered.', 'دقیقاً همان لحظه‌ای که پرسیدی، آهسته و فصل‌بندی‌شده.'))}</p>
        </div>
        <span class="src">${esc(t('generated scene · no recorded footage attached', 'صحنهٔ تولیدشده · فیلم ضبط‌شدهٔ بازی پیوست نشده'))}</span>
      </div>

      <div class="player" data-player>
        <div class="viewport">
          <svg class="scene" viewBox="0 0 640 360" role="img" aria-label="${esc(name)}">
            ${stage}
          </svg>
          <div class="cue" data-cue>${esc(chapters[0].title)}</div>
          <div class="pad" data-pad>${chordHtml(chapters[0].inputs[profile.platform])}</div>
          <div class="voice">${esc(isFa ? profile.voice[1] : profile.voice[0])}</div>
        </div>
        <div class="controls">
          <button type="button" class="ctl ctl--play" data-play aria-pressed="true">${icon('pause')}<span>${esc(t('Pause', 'توقف'))}</span></button>
          <button type="button" class="ctl" data-speed="1" aria-pressed="true">1×</button>
          <button type="button" class="ctl" data-speed="0.5" aria-pressed="false">½×</button>
          <button type="button" class="ctl" data-speed="0.25" aria-pressed="false">¼×</button>
          <button type="button" class="ctl" data-restart>${icon('back')}<span>${esc(t('Restart', 'از اول'))}</span></button>
          <span class="clock mono" data-clock>0.0s</span>
        </div>
        <div class="timeline" data-timeline>
          <span class="tl-fill" data-fill></span>
          ${timelineMarks}
        </div>
      </div>
    </section>

    <section class="feature text-feature">
      <div class="fhead">
        <span class="fnum">2</span>
        <div>
          <h2>${esc(t('Coach explanation', 'توضیح مربی'))}</h2>
          <p class="fsub">${esc(t('In this game\'s own words — tap a step to jump the clip to it.', 'با واژه‌های خود همین بازی — روی هر گام بزن تا کلیپ به همان لحظه برود.'))}</p>
        </div>
      </div>
      <ol class="steps" data-steps>${stepsHtml}</ol>
      <div class="lexicon-wrap">
        <span class="lex-title">${esc(t('Lexicon', 'واژه‌نامه'))} · ${esc(gameLabel)}</span>
        <div class="lexicon">${lexicon}</div>
      </div>
      <div class="platforms" role="group" aria-label="${esc(t('Controls', 'کنترل‌ها'))}">
        <span class="lex-title">${esc(t('Show buttons for', 'نمایش دکمه‌ها برای'))}</span>
        ${platformButtons}
      </div>
      <p class="note">${esc(t('Default bindings — check your own controls screen if you rebound them.', 'تنظیمات پیش‌فرض — اگر تغییرشان داده‌ای، صفحهٔ کنترل‌های خودت را ببین.'))}</p>
    </section>

    <section class="feature visual-feature">
      <div class="fhead">
        <span class="fnum">3</span>
        <div>
          <h2>${esc(t('Visual guide', 'راهنمای تصویری'))}</h2>
          <p class="fsub">${esc(t('Annotated frames of the same situation. Tap one to zoom.', 'فرِیم‌های علامت‌گذاری‌شده از همان موقعیت. برای بزرگ‌نمایی روی یکی بزن.'))}</p>
        </div>
      </div>
      <div class="shots">${shots}</div>
    </section>
  </main>

  <div class="lightbox" data-lightbox hidden>
    <button type="button" class="lb-close" data-lb-close aria-label="${esc(t('Close', 'بستن'))}">${icon('close')}</button>
    <div class="lb-frame" data-lb-frame></div>
    <p class="lb-cap" data-lb-cap></p>
  </div>
</div>`;

  const css = `
.app{display:flex;flex-direction:column;min-height:100dvh;background:radial-gradient(90% 60% at 50% 0%,color-mix(in srgb,var(--accent) 14%,var(--bg)) 0%,var(--bg) 62%)}
.topbar{display:flex;align-items:center;flex-wrap:wrap;gap:10px;padding:12px 16px;border-bottom:1px solid var(--line);background:rgba(7,10,16,.82);backdrop-filter:blur(14px);position:sticky;top:0;z-index:20}
.brand{display:flex;align-items:center;gap:10px;min-width:0}
.brand strong{display:block;font-family:var(--display);font-size:16px;letter-spacing:.16em}
.brand small{display:block;color:var(--muted);font-size:9.5px;letter-spacing:.12em;text-transform:uppercase}
.tags{margin-inline-start:auto;display:flex;gap:6px;min-width:0}
.tag{padding:5px 10px;border-radius:999px;border:1px solid var(--line);background:rgba(255,255,255,.03);color:var(--muted);font-size:10.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:150px}
.tag--game{border-color:color-mix(in srgb,var(--accent) 45%,transparent);background:color-mix(in srgb,var(--accent) 14%,transparent);color:var(--accent);font-weight:700}
.lesson{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;padding:14px;max-width:1280px;margin:0 auto;width:100%;flex:1;align-items:start}
.feature{padding:14px;border-radius:20px;border:1px solid var(--line);background:linear-gradient(160deg,color-mix(in srgb,var(--surface) 92%,transparent),color-mix(in srgb,var(--bg) 96%,transparent));box-shadow:0 18px 44px rgba(0,0,0,.32);min-width:0}
.fhead{display:flex;align-items:flex-start;gap:10px;margin-bottom:12px;flex-wrap:wrap}
.fnum{display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:9px;border:1px solid color-mix(in srgb,var(--accent) 45%,transparent);background:color-mix(in srgb,var(--accent) 16%,transparent);color:var(--accent);font-family:var(--mono);font-size:12px;flex:none}
.fhead h2{font-family:var(--display);font-size:19px;line-height:1.1}
.fsub{color:var(--muted);font-size:11px;line-height:1.5;margin-top:3px}
.src{margin-inline-start:auto;padding:4px 9px;border-radius:999px;border:1px solid var(--line);background:rgba(255,255,255,.03);color:var(--muted);font-size:9.5px;letter-spacing:.04em;text-transform:uppercase}
.player{border-radius:16px;border:1px solid color-mix(in srgb,var(--accent) 28%,transparent);background:#05080d;overflow:hidden}
.viewport{position:relative;aspect-ratio:16/9;background:#05080d}
.scene{display:block;width:100%;height:100%}
.cue{position:absolute;inset-inline:14px;bottom:14px;padding:8px 12px;border-radius:12px;background:rgba(5,8,13,.82);border:1px solid var(--line);font-size:12px;font-weight:700;line-height:1.35;backdrop-filter:blur(8px)}
.pad{position:absolute;top:12px;inset-inline-start:12px;display:flex;align-items:center;gap:4px;padding:6px 8px;border-radius:12px;background:rgba(5,8,13,.78);border:1px solid color-mix(in srgb,var(--accent) 35%,transparent)}
.pad .keycap{background:color-mix(in srgb,var(--accent) 22%,transparent);border-color:color-mix(in srgb,var(--accent) 55%,transparent);color:var(--ink);box-shadow:0 0 14px color-mix(in srgb,var(--accent) 40%,transparent)}
.plus{color:var(--muted);font-size:11px}
.voice{position:absolute;top:12px;inset-inline-end:12px;max-width:52%;padding:6px 9px;border-radius:10px;background:rgba(5,8,13,.7);border:1px solid var(--line);color:var(--muted);font-size:9.5px;line-height:1.4}
.controls{display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:9px 10px;border-top:1px solid var(--line);background:rgba(255,255,255,.02)}
.ctl{display:inline-flex;align-items:center;gap:6px;padding:6px 10px;border-radius:10px;border:1px solid var(--line);background:rgba(255,255,255,.04);color:var(--ink);font-size:11px;font-weight:700}
.ctl .ic{width:14px;height:14px}
.ctl[aria-pressed="true"]{border-color:color-mix(in srgb,var(--accent) 55%,transparent);background:color-mix(in srgb,var(--accent) 16%,transparent);color:var(--accent)}
.ctl--play{background:linear-gradient(135deg,var(--accent),var(--accent-2));color:#05070c;border-color:transparent}
.clock{margin-inline-start:auto;color:var(--muted);font-size:11px}
.timeline{position:relative;height:26px;border-top:1px solid var(--line);background:rgba(255,255,255,.015);cursor:pointer}
.tl-fill{position:absolute;inset-block:0;inset-inline-start:0;width:0;background:color-mix(in srgb,var(--accent) 22%,transparent);border-inline-end:2px solid var(--accent)}
.mark-tick{position:absolute;top:0;height:100%;width:2px;background:rgba(255,255,255,.16);border:0;padding:0;transform:translateX(-1px)}
.mark-tick span{position:absolute;top:4px;inset-inline-start:5px;font-family:var(--mono);font-size:9px;color:var(--muted)}
.steps{list-style:none;display:grid;gap:8px;margin:0;padding:0}
.step{border:1px solid var(--line);border-radius:14px;background:rgba(255,255,255,.02);padding:10px 11px;transition:border-color .25s,background .25s}
.step.is-on{border-color:color-mix(in srgb,var(--accent) 55%,transparent);background:color-mix(in srgb,var(--accent) 10%,transparent)}
.step-jump{display:flex;align-items:center;gap:9px;width:100%;background:transparent;border:0;padding:0;text-align:start;color:var(--ink)}
.step-n{font-family:var(--mono);font-size:10px;color:var(--accent);flex:none}
.step-t{font-size:12.5px;font-weight:700;flex:1;min-width:0}
.step-go .ic{width:14px;height:14px;color:var(--muted)}
.step-b{color:var(--muted);font-size:11.5px;line-height:1.6;margin:7px 0 8px}
.kbd-row{display:flex;align-items:center;gap:5px;flex-wrap:wrap}
.kbd-row .keycap{height:24px;min-width:24px;font-size:10.5px;padding:0 7px}
.lexicon-wrap,.platforms{margin-top:12px;padding-top:12px;border-top:1px solid var(--line)}
.lex-title{display:block;font-size:9.5px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:var(--accent);margin-bottom:8px}
.lexicon{display:flex;flex-wrap:wrap;gap:6px}
.term{display:inline-flex;align-items:baseline;gap:6px;padding:5px 9px;border-radius:9px;border:1px solid var(--line);background:rgba(255,255,255,.03);font-size:10.5px;color:var(--ink)}
.term i{font-style:normal;color:var(--dim);font-size:9.5px}
.platforms{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.platforms .lex-title{margin:0;flex:none}
.plat{padding:6px 10px;border-radius:999px;border:1px solid var(--line);background:rgba(255,255,255,.03);color:var(--muted);font-size:11px;font-weight:700}
.plat.is-on{border-color:color-mix(in srgb,var(--accent) 55%,transparent);background:color-mix(in srgb,var(--accent) 16%,transparent);color:var(--accent)}
.note{margin-top:8px;color:var(--dim);font-size:10px;line-height:1.5}
.shots{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.shot{position:relative;display:block;padding:0;border-radius:12px;border:1px solid var(--line);overflow:hidden;background:#05080d}
.shot svg{display:block;width:100%;height:auto}
.shot-cap{position:absolute;inset-inline:6px;bottom:6px;padding:4px 7px;border-radius:8px;background:rgba(5,8,13,.82);font-size:9.5px;font-weight:700;text-align:start;line-height:1.3}
.lightbox{position:fixed;inset:0;z-index:40;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:18px;background:rgba(3,5,9,.94);backdrop-filter:blur(10px)}
.lightbox[hidden]{display:none}
.lb-frame{width:min(100%,980px);border-radius:18px;border:1px solid color-mix(in srgb,var(--accent) 40%,transparent);overflow:hidden;background:#05080d}
.lb-frame svg{display:block;width:100%;height:auto}
.lb-cap{font-size:12px;font-weight:700;text-align:center}
.lb-close{position:absolute;top:16px;inset-inline-end:16px;width:36px;height:36px;display:grid;place-items:center;border-radius:999px;border:1px solid var(--line);background:rgba(255,255,255,.06);color:var(--ink)}
@media (min-width:1024px){
  .lesson{grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);grid-template-areas:"clip text" "visual visual";gap:16px;padding:16px}
  .clip-feature{grid-area:clip}.text-feature{grid-area:text}.visual-feature{grid-area:visual}
  .visual-feature .shots{grid-template-columns:repeat(3,minmax(0,1fr))}
}
@media (max-width:640px){
  .topbar{padding:10px 12px}
  .lesson{padding:10px;gap:12px}
  .feature{padding:12px;border-radius:16px}
  .src{margin-inline-start:0}
  .voice{display:none}
  .fhead h2{font-size:17px}
}
`;
  // `--dim` is used by the lexicon; keep the token defined locally.
  const cssWithDim = `:root{--dim:color-mix(in srgb,var(--muted) 70%,transparent)}\n${css}`;

  const script = `
(function(){
  var DATA = ${JSON.stringify({
    duration,
    chapters: chapters.map((chapter) => ({
      t: chapter.t,
      title: chapter.title,
      inputs: chapter.inputs,
    })),
    tracks,
    platform: profile.platform,
    play: pick(isFa, 'Pause', 'توقف'),
    pause: pick(isFa, 'Play', 'پخش'),
  })};
  var ICON_PAUSE = ${JSON.stringify(icon('pause'))};
  var ICON_PLAY = ${JSON.stringify(icon('play'))};

  var root = document.querySelector('[data-testid="coach-lesson"]');
  if (!root) return;

  var state = { t: 0, playing: true, speed: 1, platform: DATA.platform, chapter: -1, raf: 0, last: 0 };

  var movers = {};
  ['m0','m1','m2','m3'].forEach(function(id){
    var node = document.getElementById(id);
    if (node) movers[id] = node;
  });

  var fill = root.querySelector('[data-fill]');
  var clock = root.querySelector('[data-clock]');
  var cue = root.querySelector('[data-cue]');
  var pad = root.querySelector('[data-pad]');
  var timeline = root.querySelector('[data-timeline]');
  var playBtn = root.querySelector('[data-play]');
  var steps = Array.prototype.slice.call(root.querySelectorAll('.step'));

  function chordHtml(chord) {
    return chord.map(function(key){
      return key === '+' ? '<span class="plus">+</span>' : '<span class="keycap">' + key + '</span>';
    }).join('');
  }

  function trackAt(points, time) {
    if (!points || !points.length) return null;
    if (time <= points[0][0]) return [points[0][1], points[0][2]];
    for (var i = 1; i < points.length; i += 1) {
      if (time <= points[i][0]) {
        var a = points[i - 1];
        var b = points[i];
        var span = Math.max(0.0001, b[0] - a[0]);
        var k = (time - a[0]) / span;
        return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
      }
    }
    var last = points[points.length - 1];
    return [last[1], last[2]];
  }

  function applyInputs() {
    steps.forEach(function(step, index) {
      var row = step.querySelector('[data-chord]');
      if (!row) return;
      var chord = DATA.chapters[index].inputs[state.platform] || [];
      row.innerHTML = chordHtml(chord);
    });
    var active = DATA.chapters[Math.max(0, state.chapter)] || DATA.chapters[0];
    if (pad) pad.innerHTML = chordHtml(active.inputs[state.platform] || []);
    Array.prototype.slice.call(root.querySelectorAll('.plat')).forEach(function(button) {
      var on = button.getAttribute('data-platform') === state.platform;
      button.classList.toggle('is-on', on);
      button.setAttribute('aria-pressed', String(on));
    });
  }

  function chapterAt(time) {
    var index = 0;
    for (var i = 0; i < DATA.chapters.length; i += 1) {
      if (time >= DATA.chapters[i].t) index = i;
    }
    return index;
  }

  function render(time) {
    var clamped = Math.max(0, Math.min(DATA.duration, time));
    state.t = clamped;
    Object.keys(DATA.tracks).forEach(function(id) {
      var node = movers[id];
      if (!node) return;
      var pos = trackAt(DATA.tracks[id], clamped);
      if (!pos) return;
      var pulse = id === 'm0' ? 1 + Math.sin(clamped * 6) * 0.12 : 1;
      node.setAttribute('transform', 'translate(' + pos[0].toFixed(1) + ' ' + pos[1].toFixed(1) + ') scale(' + pulse.toFixed(3) + ')');
    });
    if (fill) fill.style.width = (clamped / DATA.duration * 100).toFixed(2) + '%';
    if (clock) clock.textContent = clamped.toFixed(1) + 's';
    var index = chapterAt(clamped);
    if (index !== state.chapter) {
      state.chapter = index;
      if (cue) cue.textContent = DATA.chapters[index].title;
      steps.forEach(function(step, i) { step.classList.toggle('is-on', i === index); });
      applyInputs();
    }
  }

  function loop(now) {
    if (!state.last) state.last = now;
    var dt = Math.min(0.12, (now - state.last) / 1000);
    state.last = now;
    if (state.playing) {
      var next = state.t + dt * state.speed;
      if (next >= DATA.duration) next = 0;
      render(next);
    }
    state.raf = window.requestAnimationFrame(loop);
  }

  function seek(seconds) {
    state.last = 0;
    render(seconds);
  }

  function setPlaying(on) {
    state.playing = on;
    if (playBtn) {
      playBtn.setAttribute('aria-pressed', String(on));
      playBtn.innerHTML = (on ? ICON_PAUSE : ICON_PLAY) + '<span>' + (on ? DATA.play : DATA.pause) + '</span>';
    }
  }

  if (playBtn) playBtn.addEventListener('click', function() { setPlaying(!state.playing); });
  Array.prototype.slice.call(root.querySelectorAll('[data-speed]')).forEach(function(button) {
    button.addEventListener('click', function() {
      state.speed = parseFloat(button.getAttribute('data-speed')) || 1;
      Array.prototype.slice.call(root.querySelectorAll('[data-speed]')).forEach(function(other) {
        other.setAttribute('aria-pressed', String(other === button));
      });
    });
  });
  var restart = root.querySelector('[data-restart]');
  if (restart) restart.addEventListener('click', function() { seek(0); setPlaying(true); });

  Array.prototype.slice.call(root.querySelectorAll('[data-seek]')).forEach(function(button) {
    button.addEventListener('click', function() {
      var index = parseInt(button.getAttribute('data-seek'), 10) || 0;
      seek(DATA.chapters[index].t + 0.05);
    });
  });

  if (timeline) timeline.addEventListener('click', function(event) {
    var rect = timeline.getBoundingClientRect();
    var ratio = (event.clientX - rect.left) / Math.max(1, rect.width);
    seek(Math.max(0, Math.min(1, ratio)) * DATA.duration);
  });

  Array.prototype.slice.call(root.querySelectorAll('.plat')).forEach(function(button) {
    button.addEventListener('click', function() {
      state.platform = button.getAttribute('data-platform') || 'pc';
      applyInputs();
    });
  });

  // Visual guide lightbox
  var lightbox = document.querySelector('[data-lightbox]');
  var lbFrame = document.querySelector('[data-lb-frame]');
  var lbCap = document.querySelector('[data-lb-cap]');
  Array.prototype.slice.call(root.querySelectorAll('.shot')).forEach(function(shot) {
    shot.addEventListener('click', function() {
      if (!lightbox || !lbFrame) return;
      var svg = shot.querySelector('svg');
      var cap = shot.querySelector('.shot-cap');
      lbFrame.innerHTML = svg ? svg.outerHTML : '';
      if (lbCap) lbCap.textContent = cap ? cap.textContent : '';
      lightbox.removeAttribute('hidden');
    });
  });
  function closeLightbox() { if (lightbox) lightbox.setAttribute('hidden', ''); }
  var lbClose = document.querySelector('[data-lb-close]');
  if (lbClose) lbClose.addEventListener('click', closeLightbox);
  if (lightbox) lightbox.addEventListener('click', function(event) { if (event.target === lightbox) closeLightbox(); });
  window.addEventListener('keydown', function(event) { if (event.key === 'Escape') closeLightbox(); });

  applyInputs();
  render(0);
  setPlaying(true);
  state.raf = window.requestAnimationFrame(loop);
})();
`;

  return { palette: PALETTE, output: { body, css: cssWithDim, script } };
}
