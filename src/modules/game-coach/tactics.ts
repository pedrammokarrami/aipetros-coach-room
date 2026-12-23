/**
 * Tactical reasoning from the measured game state.
 *
 * Every suggestion is produced by a named rule that reads the measured HUD
 * fields (objective, health, ammo / resources, timer, score, game) and says
 * which values it used. The rules are ordered by urgency: a critical health
 * or a nearly empty magazine outranks the objective plan. No rule invents a
 * value, an enemy position or a stage layout: when a field was not read the
 * rule says so and the unknowns are listed.
 *
 * The game reference (genre family vocabulary, saved rules and official
 * links from `family.ts` and `game-catalog.ts`) supplies the game-specific
 * knowledge; the rules here turn it into a priority, a risk and the next
 * action for the exact values on screen.
 */
import type {
  CoachTurn,
  DecisionReview,
  GameMatch,
  GameRecord,
  GameState,
  TacticalDecision,
  VisionDetection,
} from './types';
import { RELIABLE_CONFIDENCE, isReliableDetection } from './vision';

export interface TacticalPlan {
  assessment: string;
  risks: string[];
  priorities: string[];
  bestAction: string;
  reason: string;
  evidence: string[];
  steps: string[];
  unknowns: string[];
  confidence: 'high' | 'medium' | 'low';
  ruleIds: string[];
  decision: TacticalDecision;
}

interface RuleHit {
  id: string;
  priority: number;
  risk?: string;
  priorityText: string;
  step: string;
  action: string;
  reason: string;
  evidenceKeys: string[];
}

function isFa(language: string): boolean {
  return String(language || '').toLowerCase().startsWith('fa');
}

function pick(language: string, en: string, fa: string): string {
  return isFa(language) ? fa : en;
}

function clean(value: string): string {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

function fmtClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(safe / 60);
  const rest = safe % 60;
  return `${minutes}:${String(rest).padStart(2, '0')}`;
}

function smallHealthScale(game: GameRecord | null): boolean {
  const key = game?.family.key || '';
  return key === 'fps-shooter' || key === 'fighting';
}

/** The text of the unknowns the answer must show, in the visitor's language. */
export function stateUnknownTexts(
  state: GameState,
  language: string,
  gameName = '',
): string[] {
  const out: string[] = [];
  for (const code of state.unknowns) {
    if (code === 'no-screenshot') {
      out.push(pick(language, 'No screenshot was attached.', 'اسکرین‌شاتی پیوست نشد.'));
    } else if (code === 'ocr-unavailable') {
      out.push(
        pick(
          language,
          'OCR did not read the HUD text (or found none); the objective and counters may be missing.',
          'OCR متن HUD را نخواند (یا چیزی پیدا نکرد)؛ ممکن است هدف و شمارنده‌ها ناقص باشند.',
        ),
      );
    } else if (code === 'ocr-empty') {
      out.push(
        pick(
          language,
          'OCR ran and read no HUD text; no state value is claimed.',
          'OCR اجرا شد ولی متن HUD را نخواند؛ هیچ مقدار وضعیتی ادعا نمی‌شود.',
        ),
      );
    } else if (code === 'objective') {
      out.push(
        pick(language, 'The objective was not read from the HUD.', 'هدف از HUD خوانده نشد.'),
      );
    } else if (code === 'health') {
      out.push(pick(language, 'Health was not read from the HUD.', 'سلامتی از HUD خوانده نشد.'));
    } else if (code === 'ammo') {
      out.push(
        pick(
          language,
          'Ammo / resources were not read from the HUD.',
          'مهمات / منابع از HUD خوانده نشد.',
        ),
      );
    } else if (code === 'timer') {
      out.push(
        pick(
          language,
          'The timer was not read from the HUD; time pressure is unknown.',
          'زمان‌سنج از HUD خوانده نشد؛ فشار زمانی نامشخص است.',
        ),
      );
    } else if (code === 'score') {
      out.push(pick(language, 'The score was not read from the HUD.', 'امتیاز از HUD خوانده نشد.'));
    } else if (code === 'visibleEnemies') {
      out.push(
        pick(
          language,
          'Visible enemies were not detected; no enemy count or position is claimed.',
          'دشمن قابل‌مشاهده‌ای تشخیص داده نشد؛ هیچ تعداد یا موقعیتی برای دشمن ادعا نمی‌شود.',
        ),
      );
    } else if (code === 'visibleTeammates') {
      out.push(
        pick(
          language,
          'Visible teammates were not detected; no teammate count is claimed.',
          'هم‌تیمی قابل‌مشاهده‌ای تشخیص داده نشد؛ هیچ تعدادی برای هم‌تیمی ادعا نمی‌شود.',
        ),
      );
    } else if (code === 'game') {
      out.push(
        pick(
          language,
          'The game is not confirmed; game-specific advice is kept general.',
          'بازی تأیید نشده؛ راهنمای مخصوص بازی عمومی نگه داشته شده.',
        ),
      );
    } else if (code === 'game-unconfirmed') {
      out.push(
        pick(
          language,
          `The game match (${gameName || 'unknown'}) needs confirmation.`,
          `تطبیق بازی (${gameName || 'نامشخص'}) نیاز به تأیید دارد.`,
        ),
      );
    } else if (code === 'weapons') {
      out.push(
        pick(
          language,
          'No weapon was detected in the frame; no weapon is claimed.',
          'هیچ سلاحی در فریم تشخیص داده نشد؛ هیچ سلاحی ادعا نمی‌شود.',
        ),
      );
    } else if (code === 'pickups') {
      out.push(
        pick(
          language,
          'No health item or ammo pickup was detected in the frame.',
          'هیچ آیتم درمان یا مهماتی در فریم تشخیص داده نشد.',
        ),
      );
    } else if (code === 'vehicles') {
      out.push(
        pick(
          language,
          'No vehicle was detected in the frame.',
          'هیچ وسیلهٔ نقلیه‌ای در فریم تشخیص داده نشد.',
        ),
      );
    } else if (code === 'player') {
      out.push(
        pick(language, 'The player was not detected in the frame.', 'بازیکن در فریم تشخیص داده نشد.'),
      );
    } else if (code === 'environment') {
      out.push(
        pick(
          language,
          'No important environment object was detected in the frame.',
          'هیچ شیء محیطی مهمی در فریم تشخیص داده نشد.',
        ),
      );
    } else if (code === 'vision-unavailable') {
      out.push(
        pick(
          language,
          'The vision model did not run on this frame; visual detection and tracking are unknown.',
          'مدل بینایی روی این فریم اجرا نشد؛ تشخیص بصری و ردیابی نامشخص است.',
        ),
      );
    }
  }
  return out;
}

/** Low-confidence detections stay candidates; the answer says so. */
function lowConfidenceUnknowns(lowVision: VisionDetection[], language: string): string[] {
  if (lowVision.length === 0) return [];
  const pct = Math.round(RELIABLE_CONFIDENCE * 100);
  return [
    pick(
      language,
      `${lowVision.length} low-confidence detection${lowVision.length === 1 ? '' : 's'} (below ${pct}% confidence or a neutral/unverified class) were kept as candidates only and did not drive the decision.`,
      `${lowVision.length} تشخیص کم‌اطمینان (زیر ${pct}٪ اطمینان یا کلاس خنثی/تأییدنشده) فقط به‌عنوان کاندید نگه داشته شد و تصمیم بر پایهٔ آن‌ها نیست.`,
    ),
  ];
}

/** Inferred tactical events stay candidates; the answer names them. */
function eventCandidateUnknowns(state: GameState, language: string): string[] {
  const events = (state.vision?.events || []).filter((event) => event.status === 'candidate');
  if (events.length === 0) return [];
  const text = events
    .slice(0, 3)
    .map((event) => `${event.kind}: ${event.detail}`)
    .join('; ');
  return [
    pick(
      language,
      `Event candidate${events.length === 1 ? '' : 's'} from measured geometry only (not confirmed): ${text}`,
      `کاندید رویداد فقط از هندسهٔ اندازه‌گیری‌شده (تأییدنشده): ${text}`,
    ),
  ];
}

function stateEvidence(state: GameState): string[] {
  return state.fields.map(
    (field) =>
      `${field.key} "${field.value}" (${Math.round(field.confidence * 100)}% ${field.source}${field.confirmed ? '' : ' unconfirmed'}, read ${field.at})`,
  );
}

export function planTactics(params: {
  state: GameState;
  game: GameRecord | null;
  gameMatch: GameMatch;
  language: string;
  review?: DecisionReview | null;
  history?: CoachTurn[];
}): TacticalPlan {
  const { state, game, gameMatch, language, review } = params;
  const fa = isFa(language);
  const family = game?.family.key || '';
  const valueOf = (key: string) =>
    state.fields
      .filter((field) => field.key === key)
      .map((field) => field.value)
      .join('; ');
  const objective = valueOf('objective');
  const healthValue = valueOf('health');
  const resourcesValue = valueOf('resources');
  const timerValue = valueOf('timer');
  const scoreValue = valueOf('score');
  const health = state.metrics.health;
  const ammo = state.metrics.ammo;
  const timerSeconds = state.metrics.timerSeconds;
  const counters = state.metrics.counters;
  const score = state.metrics.score;
  const enemies = state.metrics.enemies;
  const teammates = state.metrics.teammates;

  const stateClause = [
    objective ? `objective "${objective}"` : '',
    healthValue ? `health "${healthValue}"` : '',
    resourcesValue ? `resources "${resourcesValue}"` : '',
    timerValue ? `timer "${timerValue}"` : '',
    scoreValue ? `score "${scoreValue}"` : '',
  ]
    .filter(Boolean)
    .join(', ');
  const suffix = stateClause ? ` (${stateClause})` : '';
  const hits: RuleHit[] = [];
  const vision = state.vision;
  const visionReady = vision?.status === 'ready';
  const reliableVision = visionReady
    ? (vision!.detections || []).filter(isReliableDetection)
    : [];
  const visionClass = (className: string) => reliableVision.filter((d) => d.className === className);
  const lowVision: VisionDetection[] = visionReady
    ? (vision!.detections || []).filter((d) => !isReliableDetection(d))
    : [];
  const pct = (value: number) => Math.round(value * 100);

  // Urgent shared rules: they apply to every genre and outrank the plan.
  if (health) {
    const ratio = health.max && health.max > 0 ? health.current / health.max : null;
    const small = smallHealthScale(game);
    const critical = ratio !== null ? ratio <= 0.25 : small && health.current <= 25;
    const low = ratio !== null ? ratio <= 0.5 : small && health.current <= 50;
    if (critical) {
      hits.push({
        id: 'critical-health',
        priority: 1,
        risk: pick(
          language,
          `Health is ${health.current} — critical (${healthValue || `health ${health.current}`}); one hit can end the exchange.`,
          `سلامتی ${health.current} است — بحرانی (${healthValue || `سلامتی ${health.current}`})؛ یک ضربه می‌تواند مبادله را تمام کند.`,
        ),
        priorityText: pick(
          language,
          `Break contact and recover health first (health ${health.current}).`,
          `اول از تماس خارج شو و سلامتی را برگردان (سلامتی ${health.current}).`,
        ),
        step: pick(
          language,
          `Break contact and recover health behind cover before peeking (health ${health.current}${ammo ? `, ammo ${ammo.current}${ammo.reserve !== null ? ` / ${ammo.reserve}` : ''}` : ''}).`,
          `قبل از نگاه کردن دوباره، از تماس خارج شو و سلامتی را پشت پناه برگردان (سلامتی ${health.current}${ammo ? `، مهمات ${ammo.current}${ammo.reserve !== null ? ` / ${ammo.reserve}` : ''}` : ''}).`,
        ),
        action: pick(
          language,
          `Break contact and play from cover until health recovers${suffix}`,
          `از تماس خارج شو و تا برگشتن سلامتی از پشت پناه بازی کن${suffix}`,
        ),
        reason: pick(
          language,
          `The HUD reads ${healthValue || `health ${health.current}`}, at or below the critical health threshold for this genre.`,
          `HUD مقدار ${healthValue || `سلامتی ${health.current}`} را خوانده که در آستانهٔ بحرانی سلامتی این ژانر است.`,
        ),
        evidenceKeys: ['health', 'resources'],
      });
    } else if (low) {
      hits.push({
        id: 'low-health',
        priority: 2,
        risk: pick(
          language,
          `Health is ${health.current} — avoid open trades (${healthValue || `health ${health.current}`}).`,
          `سلامتی ${health.current} است — از مبادله‌های باز پرهیز کن (${healthValue || `سلامتی ${health.current}`}).`,
        ),
        priorityText: pick(
          language,
          `Play from cover while health is ${health.current}.`,
          `تا وقتی سلامتی ${health.current} است از پشت پناه بازی کن.`,
        ),
        step: pick(
          language,
          `Take only short trades from cover while health is ${health.current}.`,
          `تا وقتی سلامتی ${health.current} است فقط مبادله‌های کوتاه از پشت پناه انجام بده.`,
        ),
        action: pick(
          language,
          `Play from cover and take only short trades while health is ${health.current}${suffix}`,
          `از پشت پناه بازی کن و تا وقتی سلامتی ${health.current} است فقط مبادلهٔ کوتاه بگیر${suffix}`,
        ),
        reason: pick(
          language,
          `The HUD reads ${healthValue || `health ${health.current}`}, at or below half of the safe health range.`,
          `HUD مقدار ${healthValue || `سلامتی ${health.current}`} را خوانده که نصف یا کمتر از محدودهٔ امن سلامتی است.`,
        ),
        evidenceKeys: ['health'],
      });
    }
  }

  if (ammo) {
    const reserve = ammo.reserve !== null ? ` / ${ammo.reserve}` : '';
    if (ammo.current === 0) {
      hits.push({
        id: 'ammo-empty',
        priority: 1,
        risk: pick(
          language,
          `The magazine is empty (ammo ${ammo.current}${reserve}).`,
          `خشاب خالی است (مهمات ${ammo.current}${reserve}).`,
        ),
        priorityText: pick(
          language,
          `Reload from cover before peeking (ammo ${ammo.current}${reserve}).`,
          `قبل از نگاه کردن، پشت پناه خشاب را پر کن (مهمات ${ammo.current}${reserve}).`,
        ),
        step: pick(
          language,
          `Reload behind cover before the next fight (ammo ${ammo.current}${reserve}).`,
          `قبل از درگیری بعدی پشت پناه خشاب را پر کن (مهمات ${ammo.current}${reserve}).`,
        ),
        action: pick(
          language,
          `Reload behind cover before peeking (ammo ${ammo.current}${reserve})${suffix}`,
          `قبل از نگاه کردن پشت پناه خشاب را پر کن (مهمات ${ammo.current}${reserve})${suffix}`,
        ),
        reason: pick(
          language,
          `The HUD reads ammo ${ammo.current}${reserve}, so there is nothing left to fire.`,
          `HUD مهمات ${ammo.current}${reserve} را خوانده، پس گلوله‌ای برای شلیک نمانده است.`,
        ),
        evidenceKeys: ['resources'],
      });
    } else if (ammo.current <= 5) {
      hits.push({
        id: 'low-ammo',
        priority: 2,
        risk: pick(
          language,
          `Low ammo (${ammo.current}${reserve}) — a reload exposes you.`,
          `مهمات کم است (${ammo.current}${reserve}) — پر کردن خشاب تو را در معرض دید می‌گذارد.`,
        ),
        priorityText: pick(
          language,
          `Reload behind cover before the next fight (ammo ${ammo.current}${reserve}).`,
          `قبل از درگیری بعدی پشت پناه خشاب را پر کن (مهمات ${ammo.current}${reserve}).`,
        ),
        step: pick(
          language,
          `Reload behind cover before the next fight (ammo ${ammo.current}${reserve}).`,
          `قبل از درگیری بعدی پشت پناه خشاب را پر کن (مهمات ${ammo.current}${reserve}).`,
        ),
        action: pick(
          language,
          `Reload behind cover, then re-peek with ammo ${ammo.current}${reserve}${suffix}`,
          `پشت پناه خشاب را پر کن و بعد با مهمات ${ammo.current}${reserve} دوباره نگاه کن${suffix}`,
        ),
        reason: pick(
          language,
          `The HUD reads ammo ${ammo.current}${reserve}, at or below five rounds in the magazine.`,
          `HUD مهمات ${ammo.current}${reserve} را خوانده که پنج گلوله یا کمتر در خشاب است.`,
        ),
        evidenceKeys: ['resources'],
      });
    }
  }

  if (timerSeconds !== undefined && timerSeconds <= 15) {
    hits.push({
      id: 'timer-urgent',
      priority: 1,
      risk: pick(
        language,
        `Only ${timerValue || fmtClock(timerSeconds)} remains on the clock.`,
        `فقط ${timerValue || fmtClock(timerSeconds)} از زمان‌سنج باقی مانده است.`,
      ),
      priorityText: pick(
        language,
        `Act before the ${timerValue || fmtClock(timerSeconds)} clock runs out.`,
        `قبل از تمام شدن زمان‌سنج ${timerValue || fmtClock(timerSeconds)} اقدام کن.`,
      ),
      step: pick(
        language,
        `Move now: the HUD timer reads ${timerValue || fmtClock(timerSeconds)}.`,
        `حالا حرکت کن: زمان‌سنج HUD مقدار ${timerValue || fmtClock(timerSeconds)} را نشان می‌دهد.`,
      ),
      action: pick(
        language,
        `Move now before the ${timerValue || fmtClock(timerSeconds)} clock runs out${suffix}`,
        `قبل از تمام شدن زمان‌سنج ${timerValue || fmtClock(timerSeconds)} حالا حرکت کن${suffix}`,
      ),
      reason: pick(
        language,
        `The HUD timer reads ${timerValue || fmtClock(timerSeconds)}, fifteen seconds or less.`,
        `زمان‌سنج HUD مقدار ${timerValue || fmtClock(timerSeconds)} را خوانده که پانزده ثانیه یا کمتر است.`,
      ),
      evidenceKeys: ['timer'],
    });
  }

  if (enemies !== undefined && enemies > 0) {
    const word = enemies === 1 ? 'enemy' : 'enemies';
    hits.push({
      id: 'visible-enemies',
      priority: 2,
      risk: pick(
        language,
        `${enemies} visible ${word} detected on screen.`,
        `${enemies} ${enemies === 1 ? 'دشمن' : 'دشمن'} قابل‌مشاهده روی صفحه تشخیص داده شد.`,
      ),
      priorityText: pick(
        language,
        `Use cover against the ${enemies} visible ${word}.`,
        `در برابر ${enemies} دشمن قابل‌مشاهده از پناه استفاده کن.`,
      ),
      step: pick(
        language,
        `Avoid open angles against the ${enemies} visible ${word} and keep cover one step away.`,
        `در برابر ${enemies} دشمن قابل‌مشاهده از زاویه‌های باز دوری کن و پناه را یک قدم دورتر نگه دار.`,
      ),
      action: pick(
        language,
        `Use cover against the ${enemies} visible ${word} and avoid open angles${suffix}`,
        `در برابر ${enemies} دشمن قابل‌مشاهده از پناه استفاده کن و از زاویه‌های باز دوری کن${suffix}`,
      ),
      reason: pick(
        language,
        `The HUD shows ${enemies} visible ${word}; fight only from cover.`,
        `HUD تعداد ${enemies} دشمن قابل‌مشاهده را نشان می‌دهد؛ فقط از پشت پناه بجنگ.`,
      ),
      evidenceKeys: ['visibleEnemies'],
    });
  }

  // Vision rules: they use only reliable detections (a single low-confidence
  // detection stays a candidate and is listed as unknown, not a decision).
  if (visionReady) {
    const visionEnemies = visionClass('enemy');
    if (visionEnemies.length > 0) {
      const close = visionEnemies.filter((d) => d.box.h >= 0.32);
      const list = close.length ? close : visionEnemies;
      const lead = list[0];
      const isClose = close.length > 0;
      const count = visionEnemies.length;
      hits.push({
        id: isClose ? 'vision-enemy-close' : count >= 2 ? 'vision-multiple-enemies' : 'vision-enemy-visible',
        priority: isClose ? 1 : count >= 2 ? 2 : 3,
        risk: pick(
          language,
          isClose
            ? `${count} enemy${count === 1 ? '' : 'ies'} detected by vision, close: box height ${pct(lead.box.h)}% of the frame (confidence ${pct(lead.confidence)}%).`
            : `${count} enemy${count === 1 ? '' : 'ies'} detected by vision (confidence ${pct(lead.confidence)}%); no position beyond the box is claimed.`,
          isClose
            ? `${count} دشمن با بینایی تشخیص داده شد، نزدیک: ارتفاع جعبه ${pct(lead.box.h)}٪ فریم (اطمینان ${pct(lead.confidence)}٪).`
            : `${count} دشمن با بینایی تشخیص داده شد (اطمینان ${pct(lead.confidence)}٪)؛ موقعیتی فراتر از جعبه ادعا نمی‌شود.`,
        ),
        priorityText: pick(
          language,
          isClose
            ? `Break the close angle against the enemy (${lead.trackId || 'untracked'}, box height ${pct(lead.box.h)}%).`
            : `Use cover against ${count} visible enem${count === 1 ? 'y' : 'ies'} (${lead.trackId || 'untracked'}).`,
          isClose
            ? `زاویهٔ نزدیک را در برابر دشمن بشکن (${lead.trackId || 'بدون ردیابی'}، ارتفاع جعبه ${pct(lead.box.h)}٪).`
            : `در برابر ${count} دشمن قابل‌مشاهده از پناه استفاده کن (${lead.trackId || 'بدون ردیابی'}).`,
        ),
        step: pick(
          language,
          isClose
            ? `An enemy box fills ${pct(lead.box.h)}% of the frame height (confidence ${pct(lead.confidence)}%, source ${lead.model}): step behind cover before peeking.`
            : `Keep cover against the ${count} enemy detection${count === 1 ? '' : 's'} (box confidence ${pct(lead.confidence)}%, source ${lead.model}).`,
          isClose
            ? `جعبهٔ دشمن ${pct(lead.box.h)}٪ ارتفاع فریم را پر کرده (اطمینان ${pct(lead.confidence)}٪، منبع ${lead.model}): قبل از نگاه کردن به پشت پناه برو.`
            : `در برابر ${count} تشخیص دشمن از پناه استفاده کن (اطمینان جعبه ${pct(lead.confidence)}٪، منبع ${lead.model}).`,
        ),
        action: pick(
          language,
          isClose
            ? `Break the close enemy angle and hold cover (enemy box height ${pct(lead.box.h)}%, confidence ${pct(lead.confidence)}%)${suffix}`
            : `Hold cover against ${count} visible enem${count === 1 ? 'y' : 'ies'} (confidence ${pct(lead.confidence)}%)${suffix}`,
          isClose
            ? `زاویهٔ نزدیک دشمن را بشکن و پشت پناه بمان (ارتفاع جعبهٔ دشمن ${pct(lead.box.h)}٪، اطمینان ${pct(lead.confidence)}٪)${suffix}`
            : `در برابر ${count} دشمن قابل‌مشاهده پشت پناه بمان (اطمینان ${pct(lead.confidence)}٪)${suffix}`,
        ),
        reason: pick(
          language,
          `A reliable vision detection (${lead.model}, confidence ${pct(lead.confidence)}%, ${lead.verified ? 'corroborated' : 'high confidence'}) shows an enemy${isClose ? ' close to the camera' : ''}; the visible box is the only position claimed.`,
          `تشخیص مطمئن بینایی (${lead.model}، اطمینان ${pct(lead.confidence)}٪، ${lead.verified ? 'تأییدشده' : 'اطمینان بالا'}) یک دشمن${isClose ? ' نزدیک دوربین' : ''} را نشان می‌دهد؛ تنها موقعیت ادعاشده همان جعبهٔ قابل‌مشاهده است.`,
        ),
        evidenceKeys: ['visibleEnemies', 'vision'],
      });
    }
    const healthItems = visionClass('health-item');
    if (healthItems.length > 0) {
      const item = healthItems[0];
      hits.push({
        id: 'vision-health-item',
        priority: 2,
        risk: pick(
          language,
          `A health item is visible (${item.cocoClass}, confidence ${pct(item.confidence)}%, track ${item.trackId || 'none'}).`,
          `یک آیتم درمان دیده می‌شود (${item.cocoClass}، اطمینان ${pct(item.confidence)}٪، ردیابی ${item.trackId || 'ندارد'}).`,
        ),
        priorityText: pick(
          language,
          `Pick up the health item behind cover (track ${item.trackId || 'none'}).`,
          `آیتم درمان را پشت پناه بردار (ردیابی ${item.trackId || 'ندارد'}).`,
        ),
        step: pick(
          language,
          `Move to the health item only after checking the angle (${item.cocoClass} box at x=${pct(item.box.x)}%, y=${pct(item.box.y)}%).`,
          `فقط بعد از چک کردن زاویه به سمت آیتم درمان برو (جعبهٔ ${item.cocoClass} در x=${pct(item.box.x)}٪، y=${pct(item.box.y)}٪).`,
        ),
        action: pick(
          language,
          `Pick up the visible health item behind cover (${item.cocoClass}, confidence ${pct(item.confidence)}%)${suffix}`,
          `آیتم درمان قابل‌مشاهده را پشت پناه بردار (${item.cocoClass}، اطمینان ${pct(item.confidence)}٪)${suffix}`,
        ),
        reason: pick(
          language,
          `Vision detected a ${item.cocoClass} with a health-item ring (confidence ${pct(item.confidence)}%, marker ${item.marker || 'none'}).`,
          `بینایی یک ${item.cocoClass} با حلقهٔ آیتم درمان تشخیص داد (اطمینان ${pct(item.confidence)}٪، نشانه ${item.marker || 'ندارد'}).`,
        ),
        evidenceKeys: ['pickups', 'vision'],
      });
    }
    const ammoItems = visionClass('ammo-pickup');
    if (ammoItems.length > 0) {
      const item = ammoItems[0];
      hits.push({
        id: 'vision-ammo-pickup',
        priority: 3,
        priorityText: pick(
          language,
          `Grab the ammo pickup when it is safe (track ${item.trackId || 'none'}).`,
          `وقتی امن شد مهمات را بردار (ردیابی ${item.trackId || 'ندارد'}).`,
        ),
        step: pick(
          language,
          `Check the angle, then pick up the ammo (${item.cocoClass}, confidence ${pct(item.confidence)}%).`,
          `زاویه را چک کن، بعد مهمات را بردار (${item.cocoClass}، اطمینان ${pct(item.confidence)}٪).`,
        ),
        action: pick(
          language,
          `Pick up the visible ammo when the angle is clear (${item.cocoClass}, confidence ${pct(item.confidence)}%)${suffix}`,
          `وقتی زاویه پاک شد مهمات قابل‌مشاهده را بردار (${item.cocoClass}، اطمینان ${pct(item.confidence)}٪)${suffix}`,
        ),
        reason: pick(
          language,
          `Vision detected a ${item.cocoClass} with an ammo-pickup ring (confidence ${pct(item.confidence)}%, marker ${item.marker || 'none'}).`,
          `بینایی یک ${item.cocoClass} با حلقهٔ مهمات تشخیص داد (اطمینان ${pct(item.confidence)}٪، نشانه ${item.marker || 'ندارد'}).`,
        ),
        evidenceKeys: ['pickups', 'vision'],
      });
    }
    const objectiveVision = visionClass('objective');
    if (objectiveVision.length > 0) {
      const item = objectiveVision[0];
      hits.push({
        id: 'vision-objective-visible',
        priority: 3,
        priorityText: pick(
          language,
          `Mark the objective object shown by vision (${item.cocoClass}, confidence ${pct(item.confidence)}%).`,
          `هدف را که بینایی نشان داده علامت بزن (${item.cocoClass}، اطمینان ${pct(item.confidence)}٪).`,
        ),
        step: pick(
          language,
          `Use the marked objective object on the annotated frame instead of guessing its place (${item.cocoClass}, confidence ${pct(item.confidence)}%).`,
          `از هدف علامت‌گذاری‌شده روی تصویر تحلیل‌شده استفاده کن و جای آن را حدس نزن (${item.cocoClass}، اطمینان ${pct(item.confidence)}٪).`,
        ),
        action: pick(
          language,
          `Play the objective object shown by vision (${item.cocoClass}, confidence ${pct(item.confidence)}%)${suffix}`,
          `هدف را که بینایی نشان داده بازی کن (${item.cocoClass}، اطمینان ${pct(item.confidence)}٪)${suffix}`,
        ),
        reason: pick(
          language,
          `Vision detected a ${item.cocoClass} with the objective ring (confidence ${pct(item.confidence)}%).`,
          `بینایی یک ${item.cocoClass} با حلقهٔ هدف تشخیص داد (اطمینان ${pct(item.confidence)}٪).`,
        ),
        evidenceKeys: ['objective', 'vision'],
      });
    }
    const vehicles = visionClass('vehicle');
    if (vehicles.length > 0) {
      const vehicle = vehicles[0];
      hits.push({
        id: 'vision-vehicle',
        priority: 4,
        priorityText: pick(
          language,
          `Track the visible vehicle (${vehicle.cocoClass}, confidence ${pct(vehicle.confidence)}%).`,
          `وسیلهٔ نقلیهٔ قابل‌مشاهده را دنبال کن (${vehicle.cocoClass}، اطمینان ${pct(vehicle.confidence)}٪).`,
        ),
        step: pick(
          language,
          `The vehicle box is at x=${pct(vehicle.box.x)}%, y=${pct(vehicle.box.y)}% (track ${vehicle.trackId || 'none'}, confidence ${pct(vehicle.confidence)}%).`,
          `جعبهٔ وسیلهٔ نقلیه در x=${pct(vehicle.box.x)}٪، y=${pct(vehicle.box.y)}٪ است (ردیابی ${vehicle.trackId || 'none'}، اطمینان ${pct(vehicle.confidence)}٪).`,
        ),
        action: pick(
          language,
          `React to the visible vehicle (${vehicle.cocoClass}, confidence ${pct(vehicle.confidence)}%)${suffix}`,
          `به وسیلهٔ نقلیهٔ قابل‌مشاهده واکنش نشان بده (${vehicle.cocoClass}، اطمینان ${pct(vehicle.confidence)}٪)${suffix}`,
        ),
        reason: pick(
          language,
          `Vision detected a vehicle (${vehicle.cocoClass}, confidence ${pct(vehicle.confidence)}%).`,
          `بینایی یک وسیلهٔ نقلیه تشخیص داد (${vehicle.cocoClass}، اطمینان ${pct(vehicle.confidence)}٪).`,
        ),
        evidenceKeys: ['vehicles', 'vision'],
      });
    }
    const changes = vision!.changes || [];
    const exitedEnemy = changes.find(
      (event) =>
        (event.kind === 'exited' || event.kind === 'disappeared' || event.kind === 'occluded') &&
        /enemy/i.test(event.subject),
    );
    if (exitedEnemy) {
      hits.push({
        id: 'vision-enemy-exited',
        priority: 2,
        risk: pick(
          language,
          `${exitedEnemy.subject} left the view (${exitedEnemy.kind}, frame ${exitedEnemy.frameIndex}); its position is unknown.`,
          `${exitedEnemy.subject} از دید خارج شد (${exitedEnemy.kind}، فریم ${exitedEnemy.frameIndex})؛ موقعیتش نامشخص است.`,
        ),
        priorityText: pick(
          language,
          `Do not assume the enemy is gone; check the angle it left from (${exitedEnemy.subject}).`,
          `فرض نکن دشمن رفته؛ زاویه‌ای که از آن خارج شد را چک کن (${exitedEnemy.subject}).`,
        ),
        step: pick(
          language,
          `An enemy track is no longer detected (${exitedEnemy.detail}); re-check that angle before moving.`,
          `دیگر ردیابی دشمن تشخیص داده نمی‌شود (${exitedEnemy.detail})؛ قبل از حرکت آن زاویه را دوباره چک کن.`,
        ),
        action: pick(
          language,
          `Check the angle the enemy left from before moving (${exitedEnemy.subject})${suffix}`,
          `قبل از حرکت، زاویه‌ای که دشمن از آن خارج شد را چک کن (${exitedEnemy.subject})${suffix}`,
        ),
        reason: pick(
          language,
          `The tracker marked ${exitedEnemy.subject} as ${exitedEnemy.kind} at frame ${exitedEnemy.frameIndex}; no identity or fate beyond the box is claimed.`,
          `ردیاب ${exitedEnemy.subject} را در فریم ${exitedEnemy.frameIndex} به‌صورت ${exitedEnemy.kind} ثبت کرد؛ هویت یا سرنوشتی فراتر از جعبه ادعا نمی‌شود.`,
        ),
        evidenceKeys: ['visibleEnemies', 'tracking'],
      });
    }
    const occludedObjective = changes.find(
      (event) => event.kind === 'occluded' && /objective|sports ball/i.test(event.subject),
    );
    if (occludedObjective) {
      hits.push({
        id: 'vision-objective-occluded',
        priority: 2,
        risk: pick(
          language,
          `The objective ${occludedObjective.subject} is no longer detected while its box region changed: it may be covered by an obstacle.`,
          `هدف ${occludedObjective.subject} دیگر تشخیص داده نمی‌شود و ناحیهٔ جعبه‌اش تغییر کرده: ممکن است پشت مانع پوشیده شده باشد.`,
        ),
        priorityText: pick(
          language,
          `Re-check the objective area before crossing (${occludedObjective.subject}).`,
          `قبل از عبور، محدودهٔ هدف را دوباره چک کن (${occludedObjective.subject}).`,
        ),
        step: pick(
          language,
          `The objective track is occluded (${occludedObjective.detail}); treat it as unconfirmed until it is visible again.`,
          `ردیابی هدف پوشیده شده (${occludedObjective.detail})؛ تا دوباره دیده شود آن را تأییدنشده بدان.`,
        ),
        action: pick(
          language,
          `Re-check the objective area before crossing: its track is occluded (${occludedObjective.subject})${suffix}`,
          `قبل از عبور محدودهٔ هدف را دوباره چک کن: ردیابی‌اش پوشیده شده (${occludedObjective.subject})${suffix}`,
        ),
        reason: pick(
          language,
          `The tracker marked the objective as occluded at frame ${occludedObjective.frameIndex} because the model no longer sees it while the region changed (${occludedObjective.detail}).`,
          `ردیاب هدف را در فریم ${occludedObjective.frameIndex} پوشیده ثبت کرد چون مدل دیگر آن را نمی‌بیند و ناحیه تغییر کرده (${occludedObjective.detail}).`,
        ),
        evidenceKeys: ['objective', 'tracking'],
      });
    }
    const playerMoved = (vision!.tracks || []).find(
      (track) => track.className === 'player' && track.seenFrames >= 2 && track.displacement >= 0.06,
    );
    if (playerMoved && playerMoved.movement) {
      hits.push({
        id: 'vision-player-moved',
        priority: 4,
        priorityText: pick(
          language,
          `Note the player moved dx=${playerMoved.movement.dx}, dy=${playerMoved.movement.dy} over ${playerMoved.seenFrames} frames.`,
          `توجه: بازیکن در ${playerMoved.seenFrames} فریم dx=${playerMoved.movement.dx}، dy=${playerMoved.movement.dy} جابه‌جا شد.`,
        ),
        step: pick(
          language,
          `The player box moved dx=${playerMoved.movement.dx}, dy=${playerMoved.movement.dy} since track ${playerMoved.id} started (measured boxes, no identity claim).`,
          `جعبهٔ بازیکن از شروع ردیابی ${playerMoved.id} به اندازهٔ dx=${playerMoved.movement.dx}، dy=${playerMoved.movement.dy} جابه‌جا شد (جعبه‌های اندازه‌گیری‌شده، بدون ادعای هویت).`,
        ),
        action: pick(
          language,
          `Re-check your position after the measured move (dx=${playerMoved.movement.dx}, dy=${playerMoved.movement.dy})${suffix}`,
          `بعد از جابه‌جایی اندازه‌گیری‌شده موقعیتت را دوباره چک کن (dx=${playerMoved.movement.dx}، dy=${playerMoved.movement.dy})${suffix}`,
        ),
        reason: pick(
          language,
          `Track ${playerMoved.id} moved ${pct(playerMoved.displacement)}% of the frame over ${playerMoved.seenFrames} frames.`,
          `ردیابی ${playerMoved.id} در ${playerMoved.seenFrames} فریم ${pct(playerMoved.displacement)}٪ فریم جابه‌جا شد.`,
        ),
        evidenceKeys: ['player', 'tracking'],
      });
    }
    const sceneEvent = changes.find((event) => event.kind === 'environment-change');
    if (sceneEvent) {
      hits.push({
        id: 'vision-scene-change',
        priority: vision!.frameDiff >= 0.3 ? 2 : 3,
        risk: pick(
          language,
          `Sudden scene change: frame difference ${vision!.frameDiff.toFixed(2)} (threshold 0.22).`,
          `تغییر ناگهانی صحنه: اختلاف فریم ${vision!.frameDiff.toFixed(2)} (آستانه ۰٫۲۲).`,
        ),
        priorityText: pick(
          language,
          `Re-read the scene after the sudden change (frame diff ${vision!.frameDiff.toFixed(2)}).`,
          `بعد از تغییر ناگهانی صحنه را دوباره بخوان (اختلاف فریم ${vision!.frameDiff.toFixed(2)}).`,
        ),
        step: pick(
          language,
          `The frame changed by ${vision!.frameDiff.toFixed(2)} against the previous frame; re-check the objective and counters before acting.`,
          `فریم نسبت به فریم قبلی ${vision!.frameDiff.toFixed(2)} تغییر کرده؛ قبل از اقدام هدف و شمارنده‌ها را دوباره چک کن.`,
        ),
        action: pick(
          language,
          `Re-read the scene after the sudden change (frame diff ${vision!.frameDiff.toFixed(2)})${suffix}`,
          `بعد از تغییر ناگهانی صحنه را دوباره بخوان (اختلاف فریم ${vision!.frameDiff.toFixed(2)})${suffix}`,
        ),
        reason: pick(
          language,
          `The pixel difference between the frames is ${vision!.frameDiff.toFixed(2)}, above the scene-change threshold.`,
          `اختلاف پیکسلی دو فریم ${vision!.frameDiff.toFixed(2)} است، بالاتر از آستانهٔ تغییر صحنه.`,
        ),
        evidenceKeys: ['temporal', 'vision'],
      });
    }
  }

  // Genre rules: they turn the visible objective and resources into a plan.
  if (family === 'fps-shooter') {
    if (objective) {
      const planted = /spike|bomb|defuse|plant/i.test(objective);
      if (planted) {
        hits.push({
          id: /defuse/i.test(objective) ? 'fps-defuse' : 'fps-planted',
          priority: 3,
          risk: pick(
            language,
            `The objective "${objective}" is on the clock${timerValue ? ` (${timerValue})` : ''} — the timer decides the round.`,
            `هدف «${objective}» روی زمان‌سنج است${timerValue ? ` (${timerValue})` : ''} — زمان‌سنج دور را تعیین می‌کند.`,
          ),
          priorityText: pick(
            language,
            `Play the "${objective}" objective${timerValue ? ` with ${timerValue} on the clock` : ''} before taking a fight.`,
            `قبل از درگیری، هدف «${objective}» را${timerValue ? ` با ${timerValue} روی زمان‌سنج` : ''} بازی کن.`,
          ),
          step: pick(
            language,
            `Hold a safe angle on the objective "${objective}" and make the defuse come to you${timerValue ? ` (timer ${timerValue})` : ''}${healthValue ? `, ${healthValue}` : ''}${resourcesValue ? `, ${resourcesValue}` : ''}.`,
            `روی هدف «${objective}» یک زاویهٔ امن نگه دار و بگذار دیفیوز به سمت تو بیاید${timerValue ? ` (زمان‌سنج ${timerValue})` : ''}${healthValue ? `، ${healthValue}` : ''}${resourcesValue ? `، ${resourcesValue}` : ''}.`,
          ),
          action: pick(
            language,
            `Hold a safe post-plant angle and make the defuse come to you${suffix}`,
            `یک زاویهٔ امن پس از پلنت نگه دار و بگذار دیفیوز به سمت تو بیاید${suffix}`,
          ),
          reason: pick(
            language,
            `The HUD objective is "${objective}"${timerValue ? ` with timer ${timerValue}` : ''}, so the round is decided by the clock and the defuse angle.`,
            `هدف HUD «${objective}» است${timerValue ? ` با زمان‌سنج ${timerValue}` : ''}، پس دور با زمان‌سنج و زاویهٔ دیفیوز تعیین می‌شود.`,
          ),
          evidenceKeys: ['objective', 'timer', 'health', 'resources'],
        });
      } else {
        hits.push({
          id: 'fps-objective',
          priority: 3,
          priorityText: pick(
            language,
            `Keep the objective "${objective}" in view before peeking.`,
            `قبل از نگاه کردن، هدف «${objective}» را در نظر داشته باش.`,
          ),
          step: pick(
            language,
            `Hold the objective "${objective}" and clear one angle at a time; use cover before peeking.`,
            `هدف «${objective}» را نگه دار و زاویه‌ها را یکی‌یکی پاک کن؛ قبل از نگاه کردن از پناه استفاده کن.`,
          ),
          action: pick(
            language,
            `Hold the objective "${objective}" and clear one angle at a time${suffix}`,
            `هدف «${objective}» را نگه دار و زاویه‌ها را یکی‌یکی پاک کن${suffix}`,
          ),
          reason: pick(
            language,
            `The HUD objective is "${objective}"; clear space one angle at a time.`,
            `هدف HUD «${objective}» است؛ فضا را زاویه‌به‌زاویه پاک کن.`,
          ),
          evidenceKeys: ['objective'],
        });
      }
    } else {
      hits.push({
        id: 'fps-default',
        priority: 4,
        priorityText: pick(
          language,
          'Clear one angle at a time and keep cover behind you.',
          'زاویه‌ها را یکی‌یکی پاک کن و پناه را پشت خودت داشته باش.',
        ),
        step: pick(
          language,
          'Clear one angle at a time and keep cover behind you; the objective was not read.',
          'زاویه‌ها را یکی‌یکی پاک کن و پناه را پشت خودت داشته باش؛ هدف خوانده نشد.',
        ),
        action: pick(
          language,
          'Clear one angle at a time; upload a clearer HUD so the objective can be read.',
          'زاویه‌ها را یکی‌یکی پاک کن؛ HUD واضح‌تری بفرست تا هدف خوانده شود.',
        ),
        reason: pick(language, 'No objective was read from the HUD.', 'هیچ هدفی از HUD خوانده نشد.'),
        evidenceKeys: ['objective'],
      });
    }
  } else if (family === 'racing-telemetry') {
    const fuel = counters['fuel'];
    const speed = counters['km/h'];
    const gear = counters['gear'];
    const positionMatch = objective.match(/position\s+(\d+)/i);
    const lapMatch = objective.match(/lap\s+(\d+)\s*\/\s*(\d+)/i);
    const position = positionMatch ? Number(positionMatch[1]) : null;
    const lap = lapMatch ? Number(lapMatch[1]) : null;
    const totalLaps = lapMatch ? Number(lapMatch[2]) : null;
    const remaining = lap !== null && totalLaps !== null ? Math.max(0, totalLaps - lap) : null;
    if (fuel !== undefined && fuel <= 25) {
      hits.push({
        id: 'racing-fuel',
        priority: 2,
        risk: pick(
          language,
          `Fuel is ${fuel}% — the tank will not last at full pace.`,
          `سوخت ${fuel}٪ است — با سرعت کامل دوام نمی‌آورد.`,
        ),
        priorityText: pick(
          language,
          `Manage fuel ${fuel}% before pushing.`,
          `قبل از فشار دادن، سوخت ${fuel}٪ را مدیریت کن.`,
        ),
        step: pick(
          language,
          `Save fuel now: lift and coast into braking zones (fuel ${fuel}%).`,
          `حالا در سوخت صرفه‌جویی کن: در ورودی ترمزها گاز را رها کن و رها برو (سوخت ${fuel}٪).`,
        ),
        action: pick(
          language,
          `Lift and coast to save fuel ${fuel}% and pit in time${suffix}`,
          `برای صرفه‌جویی در سوخت ${fuel}٪ گاز را رها کن و به‌موقع پیت کن${suffix}`,
        ),
        reason: pick(
          language,
          `The HUD reads fuel ${fuel}%, a quarter of a tank or less.`,
          `HUD سوخت ${fuel}٪ را خوانده که یک‌چهارم باک یا کمتر است.`,
        ),
        evidenceKeys: ['resources'],
      });
    }
    if (objective && (/final lap|last lap/i.test(objective) || (lap !== null && totalLaps !== null && lap >= totalLaps))) {
      hits.push({
        id: 'racing-final-lap',
        priority: 1,
        risk: pick(
          language,
          `Final lap (${objective}) — a mistake cannot be recovered.`,
          `دور آخر (${objective}) — اشتباه قابل جبران نیست.`,
        ),
        priorityText: pick(
          language,
          `Bring it home clean on the final lap (${objective}).`,
          `دور آخر را تمیز به پایان برسان (${objective}).`,
        ),
        step: pick(
          language,
          `Brake straight, hit every apex and keep the car on track (${objective}).`,
          `مستقیم ترمز کن، هر اپکس را بزن و ماشین را روی پیست نگه دار (${objective}).`,
        ),
        action: pick(
          language,
          `Bring it home clean on the final lap${suffix}`,
          `دور آخر را تمیز به پایان برسان${suffix}`,
        ),
        reason: pick(
          language,
          `The HUD reads "${objective}", the last lap.`,
          `HUD «${objective}» را خوانده که دور آخر است.`,
        ),
        evidenceKeys: ['objective'],
      });
    }
    const paceClause = [
      speed !== undefined ? `${speed} km/h` : '',
      gear !== undefined ? `gear ${gear}` : '',
      fuel !== undefined ? `fuel ${fuel}%` : '',
    ]
      .filter(Boolean)
      .join(', ');
    const action =
      position === 1
        ? pick(
            language,
            `Protect position 1 and keep the car on track${suffix}`,
            `از جایگاه ۱ محافظت کن و ماشین را روی پیست نگه دار${suffix}`,
          )
        : position !== null
          ? pick(
              language,
              `Push for the next position with ${remaining !== null ? `${remaining} lap(s) left` : 'the laps left'}: brake straight, hit the apex and keep the pace${suffix}`,
              `با ${remaining !== null ? `${remaining} دور باقی‌مانده` : 'دورهای باقی‌مانده'} برای جایگاه بعدی فشار بیاور: مستقیم ترمز کن، اپکس را بزن و ریتم را نگه دار${suffix}`,
            )
          : pick(
              language,
              `Brake in a straight line, hit the apex and get on the throttle early${suffix}`,
              `مستقیم ترمز کن، اپکس را بزن و زود گاز بده${suffix}`,
            );
    hits.push({
      id: 'racing-pace',
      priority: 4,
      priorityText: pick(
        language,
        objective ? `Hold the racing line for "${objective}".` : 'Hold the racing line and brake straight.',
        objective ? `برای «${objective}» خط مسابقه را نگه دار.` : 'خط مسابقه را نگه دار و مستقیم ترمز کن.',
      ),
      step: pick(
        language,
        `Brake in a straight line and hit the apex${paceClause ? ` (${paceClause})` : ''}; get on the throttle early out of the corner.`,
        `مستقیم ترمز کن و اپکس را بزن${paceClause ? ` (${paceClause})` : ''}؛ بیرون پیچ زود گاز بده.`,
      ),
      action,
      reason: pick(
        language,
        objective
          ? `The HUD reads "${objective}"${paceClause ? ` with ${paceClause}` : ''}; the next corner decides the lap.`
          : `The race HUD was read${paceClause ? ` (${paceClause})` : ''}; the next corner decides the lap.`,
        objective
          ? `HUD «${objective}» را خوانده${paceClause ? ` با ${paceClause}` : ''}؛ پیچ بعدی دور را تعیین می‌کند.`
          : `HUD مسابقه خوانده شد${paceClause ? ` (${paceClause})` : ''}؛ پیچ بعدی دور را تعیین می‌کند.`,
      ),
      evidenceKeys: ['objective', 'resources'],
    });
  } else if (family === 'rpg-codex') {
    const flask = counters['flask'];
    const fp = counters['fp'];
    if (objective && /boss|defeat|elder|lord|dragon|demon/i.test(objective)) {
      const hasFlask = flask !== undefined && flask > 0;
      const rpgResources = [healthValue, fp !== undefined ? `FP ${fp}` : ''].filter(Boolean).join(', ');
      hits.push({
        id: hasFlask ? 'rpg-boss-heal' : 'rpg-boss',
        priority: 3,
        risk: pick(
          language,
          `The boss objective "${objective}" is active — a committed trade costs healing${flask !== undefined ? ` (FLASK ${flask})` : ''}.`,
          `هدف باس «${objective}» فعال است — هر مبادلهٔ جدی هزینهٔ درمان دارد${flask !== undefined ? ` (FLASK ${flask})` : ''}.`,
        ),
        priorityText: pick(
          language,
          `Heal before committing to "${objective}"${hasFlask ? ` (FLASK ${flask})` : ''}.`,
          `قبل از درگیر شدن با «${objective}» درمان کن${hasFlask ? ` (FLASK ${flask})` : ''}.`,
        ),
        step: hasFlask
          ? pick(
              language,
              `Heal with FLASK ${flask} before the next commit${rpgResources ? ` (${rpgResources})` : ''}.`,
              `قبل از درگیری بعدی با FLASK ${flask} درمان کن${rpgResources ? ` (${rpgResources})` : ''}.`,
            )
          : pick(
              language,
              `Play safe around the boss objective "${objective}" and heal when the window opens.`,
              `دور هدف باس «${objective}» محتاط بازی کن و وقتی پنجره باز شد درمان کن.`,
            ),
        action: hasFlask
          ? pick(
              language,
              `Use FLASK ${flask} to top up before the boss window, then trade only when the boss recovers${suffix}`,
              `قبل از پنجرهٔ باس با FLASK ${flask} خودت را پر کن، بعد فقط وقتی باس بازیابی می‌کند مبادله کن${suffix}`,
            )
          : pick(
              language,
              `Wait for the boss opening before committing to "${objective}"${suffix}`,
              `قبل از درگیر شدن با «${objective}» منتظر باز شدن فرصت باس بمان${suffix}`,
            ),
        reason: pick(
          language,
          `The HUD objective is "${objective}"${flask !== undefined ? ` with FLASK ${flask}` : ''}${healthValue ? ` and ${healthValue}` : ''}; healing before the commitment keeps the fight recoverable.`,
          `هدف HUD «${objective}» است${flask !== undefined ? ` با FLASK ${flask}` : ''}${healthValue ? ` و ${healthValue}` : ''}؛ درمان قبل از درگیری مبارزه را قابل‌بازگشت نگه می‌دارد.`,
        ),
        evidenceKeys: ['objective', 'health', 'resources'],
      });
      if (flask === 0) {
        hits.push({
          id: 'rpg-no-flask',
          priority: 2,
          risk: pick(
            language,
            'No flasks left (FLASK 0) — a long fight cannot be healed.',
            'هیچ فلاکسکی نمانده (FLASK 0) — مبارزهٔ طولانی قابل درمان نیست.',
          ),
          priorityText: pick(
            language,
            'Play safe and only punish clear openings (FLASK 0).',
            'محتاط بازی کن و فقط فرصت‌های واضح را جریمه کن (FLASK 0).',
          ),
          step: pick(
            language,
            'Take only fights you can retreat from until a heal is found (FLASK 0).',
            'تا پیدا کردن درمان فقط وارد مبارزه‌ای شو که بتوانی از آن عقب بنشینی (FLASK 0).',
          ),
          action: pick(
            language,
            'Play safe until a heal is found (FLASK 0)',
            'تا پیدا کردن درمان محتاط بازی کن (FLASK 0)',
          ),
          reason: pick(
            language,
            'The HUD reads FLASK 0; there is no heal in reserve.',
            'HUD مقدار FLASK 0 را خوانده؛ درمانی در ذخیره نیست.',
          ),
          evidenceKeys: ['resources'],
        });
      }
    } else if (flask === 0) {
      hits.push({
        id: 'rpg-no-flask',
        priority: 2,
        risk: pick(
          language,
          'No flasks left (FLASK 0) — a long fight cannot be healed.',
          'هیچ فلاکسکی نمانده (FLASK 0) — مبارزهٔ طولانی قابل درمان نیست.',
        ),
        priorityText: pick(
          language,
          'Play safe and only punish clear openings (FLASK 0).',
          'محتاط بازی کن و فقط فرصت‌های واضح را جریمه کن (FLASK 0).',
        ),
        step: pick(
          language,
          'Take only fights you can retreat from until a heal is found (FLASK 0).',
          'تا پیدا کردن درمان فقط وارد مبارزه‌ای شو که بتوانی از آن عقب بنشینی (FLASK 0).',
        ),
        action: pick(
          language,
          'Play safe until a heal is found (FLASK 0)',
          'تا پیدا کردن درمان محتاط بازی کن (FLASK 0)',
        ),
        reason: pick(
          language,
          'The HUD reads FLASK 0; there is no heal in reserve.',
          'HUD مقدار FLASK 0 را خوانده؛ درمانی در ذخیره نیست.',
        ),
        evidenceKeys: ['resources'],
      });
    } else {
      hits.push({
        id: 'rpg-explore',
        priority: 4,
        priorityText: pick(language, 'Keep a heal ready while exploring.', 'هنگام کاوش یک درمان آماده نگه دار.'),
        step: pick(
          language,
          `Clear the area and keep a heal ready${healthValue ? ` (${healthValue})` : ''}.`,
          `منطقه را پاک کن و یک درمان آماده نگه دار${healthValue ? ` (${healthValue})` : ''}.`,
        ),
        action: pick(language, `Explore carefully and keep a heal ready${suffix}`, `با احتیاط کاوش کن و یک درمان آماده نگه دار${suffix}`),
        reason: pick(language, 'The RPG HUD was read; no boss objective is active.', 'HUD نقش‌آفرینی خوانده شد؛ هدف باسی فعال نیست.'),
        evidenceKeys: ['objective', 'health', 'resources'],
      });
    }
  } else if (family === 'sports-broadcast') {
    const stamina = counters['stamina'];
    if (score) {
      const right = score.right;
      const diff = right !== null ? score.left - right : null;
      const lead = diff === null ? 'board' : diff > 0 ? 'protect' : diff < 0 ? 'chase' : 'tie';
      hits.push({
        id: 'sports-score',
        priority: diff !== null && diff < 0 ? 2 : 3,
        risk:
          diff !== null && diff < 0
            ? pick(
                language,
                `The scoreboard reads ${scoreValue} — trailing costs time (${timerValue || 'timer not read'}).`,
                `تابلو امتیاز ${scoreValue} را نشان می‌دهد — عقب بودن زمان می‌برد (${timerValue || 'زمان‌سنج خوانده نشد'}).`,
              )
            : undefined,
        priorityText: pick(
          language,
          lead === 'protect'
            ? `Keep possession to protect ${scoreValue}.`
            : lead === 'chase'
              ? `Push the build-up to level ${scoreValue}.`
              : `Take the next chance to break the ${scoreValue} tie.`,
          lead === 'protect'
            ? `با حفظ توپ از ${scoreValue} محافظت کن.`
            : lead === 'chase'
              ? `با فشار در ساخت‌وساز ${scoreValue} را جبران کن.`
              : `از فرصت بعدی برای شکستن تساوی ${scoreValue} استفاده کن.`,
        ),
        step: pick(
          language,
          lead === 'protect'
            ? `Keep possession and slow the build-up to protect ${scoreValue}${stamina !== undefined ? ` (STAMINA ${stamina})` : ''}.`
            : lead === 'chase'
              ? `Push the build-up to level the ${scoreValue} score${stamina !== undefined ? ` while STAMINA ${stamina} allows` : ''}.`
              : `Take the next chance to break the ${scoreValue} tie${stamina !== undefined ? ` with STAMINA ${stamina}` : ''}.`,
          lead === 'protect'
            ? `توپ را نگه دار و ساخت‌وساز را کند کن تا از ${scoreValue} محافظت کنی${stamina !== undefined ? ` (STAMINA ${stamina})` : ''}.`
            : lead === 'chase'
              ? `ساخت‌وساز را فشار بده تا امتیاز ${scoreValue} جبران شود${stamina !== undefined ? ` تا وقتی STAMINA ${stamina} اجازه می‌دهد` : ''}.`
              : `از فرصت بعدی برای شکستن تساوی ${scoreValue} استفاده کن${stamina !== undefined ? ` با STAMINA ${stamina}` : ''}.`,
        ),
        action: pick(
          language,
          `${lead === 'protect' ? 'Protect' : lead === 'chase' ? 'Chase' : 'Break'} the ${scoreValue} score: keep possession, slow the build-up and watch STAMINA ${stamina !== undefined ? stamina : 'not read'} and TIME ${timerValue || 'not read'}${suffix}`,
          `${lead === 'protect' ? 'از' : lead === 'chase' ? 'جبران' : 'شکستن'} امتیاز ${scoreValue}: توپ را نگه دار، ساخت‌وساز را کند کن و مراقب STAMINA ${stamina !== undefined ? stamina : 'خوانده‌نشده'} و TIME ${timerValue || 'خوانده‌نشده'} باش${suffix}`,
        ),
        reason: pick(
          language,
          `The HUD scoreboard reads "${scoreValue}"${timerValue ? ` with TIME ${timerValue}` : ''}${stamina !== undefined ? ` and STAMINA ${stamina}` : ''}; keep the ball and manage the clock.`,
          `تابلو امتیاز HUD «${scoreValue}» را خوانده${timerValue ? ` با TIME ${timerValue}` : ''}${stamina !== undefined ? ` و STAMINA ${stamina}` : ''}؛ توپ را نگه دار و زمان را مدیریت کن.`,
        ),
        evidenceKeys: ['score', 'resources', 'timer'],
      });
    }
    if (stamina !== undefined && stamina <= 30) {
      hits.push({
        id: 'sports-stamina',
        priority: 2,
        risk: pick(
          language,
          `Stamina is ${stamina} — sprinting will leave you open.`,
          `استقامت ${stamina} است — دویدن تو را در معرض دید می‌گذارد.`,
        ),
        priorityText: pick(
          language,
          `Slow the build-up until STAMINA ${stamina} recovers.`,
          `تا برگشتن STAMINA ${stamina} ساخت‌وساز را کند کن.`,
        ),
        step: pick(
          language,
          `Slow the build-up until STAMINA ${stamina} recovers.`,
          `تا برگشتن STAMINA ${stamina} ساخت‌وساز را کند کن.`,
        ),
        action: pick(
          language,
          `Slow down and keep possession until STAMINA ${stamina} recovers${suffix}`,
          `آهسته شو و تا برگشتن STAMINA ${stamina} توپ را نگه دار${suffix}`,
        ),
        reason: pick(
          language,
          `The HUD reads STAMINA ${stamina}, thirty or less.`,
          `HUD مقدار STAMINA ${stamina} را خوانده که سی یا کمتر است.`,
        ),
        evidenceKeys: ['resources'],
      });
    }
    if (!hits.some((hit) => hit.id.startsWith('sports'))) {
      hits.push({
        id: 'sports-default',
        priority: 4,
        priorityText: pick(language, 'Keep possession and use the clock.', 'توپ را نگه دار و از زمان‌سنج استفاده کن.'),
        step: pick(
          language,
          `Keep possession and use the clock${scoreValue ? ` (${scoreValue})` : ''}.`,
          `توپ را نگه دار و از زمان‌سنج استفاده کن${scoreValue ? ` (${scoreValue})` : ''}.`,
        ),
        action: pick(language, `Keep possession and use the clock${suffix}`, `توپ را نگه دار و از زمان‌سنج استفاده کن${suffix}`),
        reason: pick(language, 'The sports HUD was read; no score line was found.', 'HUD ورزشی خوانده شد؛ خط امتیازی پیدا نشد.'),
        evidenceKeys: ['score', 'timer'],
      });
    }
  } else if (family === 'tactical-strategy') {
    const gold = counters['gold'];
    const level = counters['level'];
    if (objective && /ancient|nexus|core|destroy|base|tower|objective|push/i.test(objective)) {
      hits.push({
        id: 'strategy-objective',
        priority: 3,
        risk: pick(
          language,
          `The objective "${objective}" needs a wave and vision; no enemy positions were detected.`,
          `هدف «${objective}» موج و دید می‌خواهد؛ هیچ موقعیت دشمنی تشخیص داده نشد.`,
        ),
        priorityText: pick(
          language,
          `Spend GOLD ${gold ?? 'not read'} before the next fight and push "${objective}" with a wave.`,
          `قبل از درگیری بعدی GOLD ${gold ?? 'خوانده‌نشده'} را خرج کن و «${objective}» را با موج فشار بده.`,
        ),
        step: pick(
          language,
          `Spend GOLD ${gold ?? 'not read'} before the next fight and push with a wave (LEVEL ${level ?? 'not read'}).`,
          `قبل از درگیری بعدی GOLD ${gold ?? 'خوانده‌نشده'} را خرج کن و با موج فشار بده (LEVEL ${level ?? 'خوانده‌نشده'}).`,
        ),
        action: pick(
          language,
          `Push the "${objective}" objective with GOLD ${gold ?? 'not read'} and LEVEL ${level ?? 'not read'}: spend first, keep the wave and take the next tower${suffix}`,
          `هدف «${objective}» را با GOLD ${gold ?? 'خوانده‌نشده'} و LEVEL ${level ?? 'خوانده‌نشده'} فشار بده: اول خرج کن، موج را نگه دار و برج بعدی را بگیر${suffix}`,
        ),
        reason: pick(
          language,
          `The HUD reads "${objective}"${gold !== undefined ? `, GOLD ${gold}` : ''}${level !== undefined ? `, LEVEL ${level}` : ''}; objectives fall to a wave with the items already bought.`,
          `HUD «${objective}» را خوانده${gold !== undefined ? `، GOLD ${gold}` : ''}${level !== undefined ? `، LEVEL ${level}` : ''}؛ هدف‌ها با موج و آیتم‌های خریده‌شده سقوط می‌کنند.`,
        ),
        evidenceKeys: ['objective', 'resources'],
      });
    } else {
      hits.push({
        id: 'strategy-default',
        priority: 4,
        priorityText: pick(
          language,
          `Keep the wave pushed and buy with GOLD ${gold ?? 'not read'} before the next fight.`,
          `موج را جلو نگه دار و قبل از درگیری بعدی با GOLD ${gold ?? 'خوانده‌نشده'} خرید کن.`,
        ),
        step: pick(
          language,
          `Keep the wave pushed and buy with GOLD ${gold ?? 'not read'} before the next fight${level !== undefined ? ` (LEVEL ${level})` : ''}.`,
          `موج را جلو نگه دار و قبل از درگیری بعدی با GOLD ${gold ?? 'خوانده‌نشده'} خرید کن${level !== undefined ? ` (LEVEL ${level})` : ''}.`,
        ),
        action: pick(language, `Play for the next objective and spend GOLD ${gold ?? 'not read'} first${suffix}`, `برای هدف بعدی بازی کن و اول GOLD ${gold ?? 'خوانده‌نشده'} را خرج کن${suffix}`),
        reason: pick(language, 'The strategy HUD was read; no objective line was found.', 'HUD استراتژی خوانده شد؛ خط هدفی پیدا نشد.'),
        evidenceKeys: ['objective', 'resources'],
      });
    }
  } else if (family === 'survival-manual') {
    const hunger = counters['hunger'];
    if (hunger !== undefined && hunger <= 6) {
      hits.push({
        id: 'survival-hunger',
        priority: 2,
        risk: pick(
          language,
          `Hunger is ${hunger} — eat before it empties (maximum not read).`,
          `گرسنگی ${hunger} است — قبل از خالی شدن غذا بخور (حداکثر خوانده نشد).`,
        ),
        priorityText: pick(
          language,
          `Eat to fix HUNGER ${hunger} before starting the build.`,
          `قبل از شروع ساختن، با خوردن HUNGER ${hunger} را درست کن.`,
        ),
        step: pick(
          language,
          `Eat to fix HUNGER ${hunger} before starting the build.`,
          `قبل از شروع ساختن، با خوردن HUNGER ${hunger} را درست کن.`,
        ),
        action: pick(
          language,
          `Eat to fix HUNGER ${hunger}, then gather wood and build the shelter${suffix}`,
          `با خوردن HUNGER ${hunger} را درست کن، بعد چوب جمع کن و پناه بساز${suffix}`,
        ),
        reason: pick(
          language,
          `The HUD reads HUNGER ${hunger}, six or less; eat before the build starts.`,
          `HUD مقدار HUNGER ${hunger} را خوانده که شش یا کمتر است؛ قبل از شروع ساخت غذا بخور.`,
        ),
        evidenceKeys: ['resources', 'objective'],
      });
    }
    if (objective && /shelter|build|craft|survive|night|base/i.test(objective)) {
      hits.push({
        id: 'survival-shelter',
        priority: 3,
        risk: pick(
          language,
          `The objective "${objective}" must be finished before night${timerValue ? ` (timer ${timerValue})` : ''}; no night timer was verified.`,
          `هدف «${objective}» باید قبل از شب تمام شود${timerValue ? ` (زمان‌سنج ${timerValue})` : ''}؛ زمان‌سنج شب تأیید نشد.`,
        ),
        priorityText: pick(
          language,
          `Gather wood and blocks, then build the shelter (objective "${objective}")${hunger !== undefined ? ` before HUNGER ${hunger} drops` : ''}.`,
          `چوب و بلوک جمع کن و بعد پناه را بساز (هدف «${objective}»)${hunger !== undefined ? ` قبل از افتادن HUNGER ${hunger}` : ''}.`,
        ),
        step: pick(
          language,
          `Gather wood and blocks, then build the shelter (objective "${objective}")${healthValue ? `, ${healthValue}` : ''}.`,
          `چوب و بلوک جمع کن و بعد پناه را بساز (هدف «${objective}»)${healthValue ? `، ${healthValue}` : ''}.`,
        ),
        action: pick(
          language,
          `Build before night on the "${objective}" objective${hunger !== undefined ? `: eat to fix HUNGER ${hunger}` : ''}${healthValue ? `, keep ${healthValue}` : ''}${suffix}`,
          `قبل از شب روی هدف «${objective}» پناه بساز${hunger !== undefined ? `: با خوردن HUNGER ${hunger} را درست کن` : ''}${healthValue ? `، ${healthValue} را نگه دار` : ''}${suffix}`,
        ),
        reason: pick(
          language,
          `The HUD objective is "${objective}"${hunger !== undefined ? ` with HUNGER ${hunger}` : ''}${healthValue ? ` and ${healthValue}` : ''}; the build must finish before night.`,
          `هدف HUD «${objective}» است${hunger !== undefined ? ` با HUNGER ${hunger}` : ''}${healthValue ? ` و ${healthValue}` : ''}؛ ساخت باید قبل از شب تمام شود.`,
        ),
        evidenceKeys: ['objective', 'resources', 'health', 'timer'],
      });
    }
    if (!hits.some((hit) => hit.id.startsWith('survival'))) {
      hits.push({
        id: 'survival-default',
        priority: 4,
        priorityText: pick(language, 'Secure food and a shelter before it gets dark.', 'قبل از تاریک شدن غذا و پناه را امن کن.'),
        step: pick(language, `Secure food and a shelter before it gets dark${healthValue ? ` (${healthValue})` : ''}.`, `قبل از تاریک شدن غذا و پناه را امن کن${healthValue ? ` (${healthValue})` : ''}.`),
        action: pick(language, `Secure food and a shelter before it gets dark${suffix}`, `قبل از تاریک شدن غذا و پناه را امن کن${suffix}`),
        reason: pick(language, 'The survival HUD was read; no objective line was found.', 'HUD بقا خوانده شد؛ خط هدفی پیدا نشد.'),
        evidenceKeys: ['objective', 'health', 'resources'],
      });
    }
  } else if (objective) {
    hits.push({
      id: 'generic-objective',
      priority: 3,
      priorityText: pick(
        language,
        `Work on the visible objective "${objective}" one step at a time.`,
        `هدف قابل‌مشاهده «${objective}» را قدم‌به‌قدم پیش ببر.`,
      ),
      step: pick(
        language,
        `Follow the visible objective "${objective}" one step at a time${timerValue ? ` before ${timerValue} runs out` : ''}.`,
        `هدف قابل‌مشاهده «${objective}» را قدم‌به‌قدم دنبال کن${timerValue ? ` قبل از تمام شدن ${timerValue}` : ''}.`,
      ),
      action: pick(language, `Work on the visible objective "${objective}" one step at a time${suffix}`, `هدف قابل‌مشاهده «${objective}» را قدم‌به‌قدم پیش ببر${suffix}`),
      reason: pick(language, `The HUD objective is "${objective}".`, `هدف HUD «${objective}» است.`),
      evidenceKeys: ['objective'],
    });
  } else {
    hits.push({
      id: 'generic-no-objective',
      priority: 4,
      priorityText: pick(
        language,
        'Read the HUD objective line on screen before acting.',
        'قبل از اقدام، خط هدف HUD را روی صفحه بخوان.',
      ),
      step: pick(
        language,
        'No objective was read; check the HUD on screen and upload a clearer screenshot if it is unreadable.',
        'هیچ هدفی خوانده نشد؛ HUD را روی صفحه چک کن و اگر خوانا نیست اسکرین‌شات واضح‌تری بفرست.',
      ),
      action: pick(
        language,
        'Check the HUD objective line on screen, then upload a clearer screenshot if it is unreadable.',
        'خط هدف HUD را روی صفحه چک کن، اگر خوانا نیست اسکرین‌شات واضح‌تری بفرست.',
      ),
      reason: pick(language, 'No objective was read from the HUD, so no state-based decision is claimed.', 'هیچ هدفی از HUD خوانده نشد، پس تصمیم بر پایهٔ وضعیت ادعا نمی‌شود.'),
      evidenceKeys: ['objective'],
    });
  }

  if (teammates !== undefined && teammates > 0) {
    hits.push({
      id: 'visible-teammates',
      priority: 4,
      priorityText: pick(
        language,
        `Play with the ${teammates} visible teammate(s) and keep their position in view.`,
        `با ${teammates} هم‌تیمی قابل‌مشاهده بازی کن و موقعیتشان را در نظر بگیر.`,
      ),
      step: pick(
        language,
        `Play with the ${teammates} visible teammate(s) and keep their position in view.`,
        `با ${teammates} هم‌تیمی قابل‌مشاهده بازی کن و موقعیتشان را در نظر بگیر.`,
      ),
      action: pick(
        language,
        `Play with the ${teammates} visible teammate(s) and keep their position in view${suffix}`,
        `با ${teammates} هم‌تیمی قابل‌مشاهده بازی کن و موقعیتشان را در نظر بگیر${suffix}`,
      ),
      reason: pick(
        language,
        `The HUD shows ${teammates} visible teammate(s).`,
        `HUD تعداد ${teammates} هم‌تیمی قابل‌مشاهده را نشان می‌دهد.`,
      ),
      evidenceKeys: ['visibleTeammates'],
    });
  }

  const ordered = hits
    .map((hit, index) => ({ hit, index }))
    .sort((a, b) => a.hit.priority - b.hit.priority || a.index - b.index)
    .map((entry) => entry.hit);

  if (state.fields.length === 0) {
    const fallbackAction = pick(
      language,
      'Check the HUD objective line on screen, then upload a clearer screenshot if it is unreadable.',
      'خط هدف HUD را روی صفحه چک کن، اگر خوانا نیست اسکرین‌شات واضح‌تری بفرست.',
    );
    const unknowns = [
      ...stateUnknownTexts(state, language, game?.name || ''),
      ...lowConfidenceUnknowns(lowVision, language),
      ...eventCandidateUnknowns(state, language),
    ];
    const decision: TacticalDecision = {
      from: 'tactical',
      action: fallbackAction,
      reason: pick(
        language,
        'No HUD field was read from this image, so no state value or state-based decision is claimed.',
        'هیچ فیلد HUD از این تصویر خوانده نشد، پس هیچ مقدار وضعیتی یا تصمیم مبتنی بر وضعیت ادعا نمی‌شود.',
      ),
      evidence: [],
      ruleIds: ['generic-no-hud'],
      risks: [],
      priorities: [
        pick(
          language,
          'Upload a clearer HUD screenshot of the current moment.',
          'اسکرین‌شات واضح‌تری از لحظهٔ فعلی HUD بفرست.',
        ),
      ],
      confidence: 'low',
    };
    const steps = uniqueStrings([
      ...decision.priorities,
      ...(game ? game.family.referenceSteps[fa ? 'fa' : 'en'] : []),
      pick(
        language,
        'Write the game name or type the objective text you see on screen.',
        'نام بازی را بنویس یا متن هدفی که روی صفحه می‌بینی را تایپ کن.',
      ),
    ]).slice(0, 8);
    return {
      assessment: pick(language, 'No HUD field was read from this screenshot.', 'هیچ فیلد HUD از این اسکرین‌شات خوانده نشد.'),
      risks: [],
      priorities: decision.priorities,
      bestAction: fallbackAction,
      reason: decision.reason,
      evidence: [],
      steps,
      unknowns,
      confidence: 'low',
      ruleIds: ['generic-no-hud'],
      decision,
    };
  }

  const best = ordered[0];
  const risks = uniqueStrings(ordered.map((hit) => hit.risk || ''));
  const priorities = uniqueStrings(ordered.map((hit) => hit.priorityText));
  const referenceSteps = game ? game.family.referenceSteps[fa ? 'fa' : 'en'] : [];
  const steps = uniqueStrings([
    ...ordered.map((hit) => hit.step),
    ...referenceSteps.slice(0, 2),
  ]).slice(0, 8);
  const unknowns = [
    ...stateUnknownTexts(state, language, game?.name || ''),
    ...lowConfidenceUnknowns(lowVision, language),
    ...eventCandidateUnknowns(state, language),
  ];
  if (review) unknowns.push(review.observation);
  const evidence = stateEvidence(state);
  const confidence: TacticalPlan['confidence'] =
    state.confidence === 'high' && gameMatch.game && !gameMatch.needsConfirmation
      ? 'high'
      : state.confidence === 'low'
        ? 'low'
        : 'medium';
  const assessment = pick(
    language,
    `Game state at ${state.readAt}: ${state.summary}. ${ordered[0].priorityText}`,
    `وضعیت بازی در ${state.readAt}: ${state.summary}. ${ordered[0].priorityText}`,
  );
  const decision: TacticalDecision = {
    from: 'tactical',
    action: best.action,
    reason: best.reason,
    evidence: evidence.filter((line) =>
      best.evidenceKeys.some((key) => line.startsWith(`${key} "`)),
    ),
    ruleIds: ordered.map((hit) => hit.id),
    risks,
    priorities,
    confidence,
  };
  return {
    assessment,
    risks,
    priorities,
    bestAction: best.action,
    reason: best.reason,
    evidence,
    steps,
    unknowns,
    confidence,
    ruleIds: decision.ruleIds,
    decision,
  };
}

function uniqueStrings(values: string[]): string[] {
  const out: string[] = [];
  for (const value of values) {
    const text = clean(value);
    if (text && !out.includes(text)) out.push(text);
  }
  return out;
}
