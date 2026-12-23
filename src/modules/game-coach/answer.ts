/**
 * The answer engine: the measured game state and the tactical plan first;
 * the live coach (a web search) as supplementary reference only.
 *
 * It produces the ten sections the workspace shows, in the visitor's language.
 * Every claim names its evidence: an OCR line, a measured pixel candidate,
 * the live coach, or the game reference. The decision and the steps come
 * from the tactical rules applied to the HUD state; a live answer only adds
 * supplementary reference lines when it cites the visible HUD. When
 * something is not proven by the image it is listed under uncertainties
 * instead of being presented as fact.
 */
import { translateTexts } from '../coach-academy/translate';
import { askLiveCoach, type LiveCoachPayload } from './coach-api';
import { analyzeWithMultimodalAi } from './multimodal/client';
import { multimodalAnswerCore } from './multimodal/answer';
import type { MultimodalConfig, VisualInput } from './multimodal/types';
import { buildCoachPrompt, followUpQuestions, hudFieldsOf } from './prompt';
import { readGameState, compareStates, reviewDecision, stateSummary } from './state';
import { planTactics } from './tactics';
import { extractVideoGuides } from './videos';
import type {
  CoachAnswer,
  CoachSource,
  CoachTurn,
  GameMatch,
  GameRecord,
  GameState,
  ScreenshotRead,
  StateChange,
  VideoGuide,
} from './types';

function isFa(language: string): boolean {
  return String(language || '').toLowerCase().startsWith('fa');
}

function pick(language: string, en: string, fa: string): string {
  return isFa(language) ? fa : en;
}

function cleanText(value: string): string {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function uniqueStrings(values: string[]): string[] {
  const out: string[] = [];
  for (const value of values) {
    const clean = cleanText(value);
    if (clean && !out.includes(clean)) out.push(clean);
  }
  return out;
}

function sourcesFrom(
  liveSources: Array<{ title: string; url: string }>,
  game: GameRecord | null,
): CoachSource[] {
  const out: CoachSource[] = [];
  const seen = new Set<string>();
  const add = (source: CoachSource) => {
    const url = cleanText(source.url);
    const title = cleanText(source.title) || url;
    if (!url || seen.has(url)) return;
    seen.add(url);
    out.push({ title: title.slice(0, 220), url, provider: source.provider });
  };
  for (const source of liveSources) {
    if (/^https?:\/\//i.test(source.url)) add({ title: source.title, url: source.url, provider: 'Live coach' });
  }
  if (game) {
    for (const source of game.sources) add(source);
    add({ title: game.family.sourceLabel, url: game.family.sourceUrl, provider: 'Genre reference' });
  }
  add({ title: 'AIGAMERIA game catalogue', url: '/api/v1/games', provider: 'AIGAMERIA' });
  return out.slice(0, 10);
}

function evidenceOf(read: ScreenshotRead | null): string[] {
  if (!read) return [];
  const evidence: string[] = [];
  if (read.ocr.lines.length > 0) {
    evidence.push(
      `OCR (${read.ocr.engine}): ${read.ocr.lines
        .slice(0, 8)
        .map((line) => `"${line.text}" (${Math.round(line.confidence * 100)}%)`)
        .join(', ')}`,
    );
  } else if (read.ocr.status === 'unavailable') {
    evidence.push(`OCR unavailable: ${read.ocr.error || 'no text was read'}`);
  }
  return evidence;
}

const EVIDENCE_STOP_WORDS = new Set([
  'screen', 'screenshot', 'device', 'frame', 'read', 'from', 'with', 'text',
  'lines', 'line', 'light', 'contrast', 'saturation', 'level', 'scene', 'dark',
  'bright', 'mixed', 'detected', 'elements', 'orientation', 'landscape',
  'portrait', 'square', 'facts', 'visual', 'candidate', 'candidates', 'shown',
  'this', 'that', 'have', 'were', 'size', 'image', 'photo', 'video', 'colour',
  'colors', 'color', 'analysis', 'analysed', 'analyzed', 'corner', 'region',
  'strip', 'area', 'panel', 'opened', 'both', 'left', 'right', 'centre', 'center',
]);

function evidenceTokens(read: ScreenshotRead | null): string[] {
  if (!read) return [];
  const source = [
    read.objectiveText,
    ...read.keywords,
    ...read.ocr.lines.map((line) => line.text),
  ].join(' ');
  const tokens = source.match(/[\p{L}\p{N}]{4,}/gu) || [];
  return Array.from(
    new Set(
      tokens
        .map((token) => token.toLowerCase())
        .filter((token) => !EVIDENCE_STOP_WORDS.has(token)),
    ),
  ).slice(0, 16);
}

/** Whether a live answer actually cites the words the screenshot shows. */
export function liveAnswerReferencesEvidence(
  payload: LiveCoachPayload,
  read: ScreenshotRead | null,
): boolean {
  const tokens = evidenceTokens(read);
  if (tokens.length === 0) return false;
  const text = [
    payload.markdown,
    payload.structured.summary,
    ...payload.structured.steps,
    ...payload.structured.loadout_or_settings,
    ...payload.structured.pro_tips,
  ]
    .join(' ')
    .toLowerCase();
  return tokens.some((token) => text.includes(token));
}

function stateFieldLines(state: GameState, language: string): string[] {
  return state.fields.map((field) =>
    pick(
      language,
      `HUD ${field.key}: "${field.value}" (${Math.round(field.confidence * 100)}% ${field.source}${field.confirmed ? '' : ', unconfirmed'}, read ${field.at})`,
      `HUD ${field.key}: «${field.value}» (${Math.round(field.confidence * 100)}٪ ${field.source}${field.confirmed ? '' : '، تأییدنشده'}، خوانده‌شده در ${field.at})`,
    ),
  );
}

function stateEvidenceLines(state: GameState, language: string): string[] {
  return state.fields.map((field) =>
    pick(
      language,
      `HUD state ${field.key}: "${field.value}" (${Math.round(field.confidence * 100)}% ${field.source}${field.confirmed ? '' : ', unconfirmed'}, read ${field.at})`,
      `وضعیت HUD ${field.key}: «${field.value}» (${Math.round(field.confidence * 100)}٪ ${field.source}${field.confirmed ? '' : '، تأییدنشده'}، خوانده‌شده در ${field.at})`,
    ),
  );
}

function changeLines(changes: StateChange[], language: string): string[] {
  return changes.map((change) =>
    pick(
      language,
      `State change: ${change.key} "${change.before}" → "${change.after}"${change.delta ? ` (${change.delta})` : ''}`,
      `تغییر وضعیت: ${change.key} از «${change.before}» به «${change.after}»${change.delta ? ` (${change.delta})` : ''}`,
    ),
  );
}

function localSections(params: {
  question: string;
  language: string;
  gameMatch: GameMatch;
  screenshot: ScreenshotRead | null;
  history?: CoachTurn[];
  liveAnswered?: boolean;
}): Omit<CoachAnswer, 'language' | 'gameName' | 'gameId' | 'templateKey' | 'sources' | 'videoGuides' | 'followUps' | 'markdown' | 'rawStructured'> {
  const { question, language, gameMatch, screenshot, liveAnswered = false } = params;
  const history = params.history || [];
  const game = gameMatch.game;
  const fa = isFa(language);
  const state = readGameState(screenshot, gameMatch);
  const previousTurn = history.length ? history[history.length - 1] : null;
  const previousState = previousTurn
    ? previousTurn.state || previousTurn.answer?.state || null
    : null;
  const changes = compareStates(previousState, state);
  const review = reviewDecision({
    previousTurn,
    previousState,
    currentState: state,
    changes,
    language,
  });
  const plan = planTactics({ state, game, gameMatch, language, review, history });
  const ocrMissing =
    !screenshot ||
    (screenshot.ocr.status !== 'native' && screenshot.ocr.status !== 'tesseract') ||
    screenshot.ocr.lines.length === 0;
  const objectiveText =
    state.fields.find((field) => field.key === 'objective')?.value || '';

  const whatISee: string[] = [];
  if (screenshot) {
    whatISee.push(...screenshot.facts);
    whatISee.push(...stateFieldLines(state, language));
    if (review) {
      whatISee.push(
        pick(
          language,
          `Previous decision: "${review.previousAction}". Review: ${review.observation}`,
          `تصمیم قبلی: «${review.previousAction}». بازبینی: ${review.observation}`,
        ),
      );
    }
    if (changes.length > 0) whatISee.push(...changeLines(changes, language));
    if (screenshot.ocr.lines.length > 0) {
      whatISee.push(
        pick(
          language,
          `OCR text read: ${screenshot.ocr.lines
            .slice(0, 8)
            .map((line) => `"${line.text}"`)
            .join(', ')}.`,
          `متن OCR خوانده‌شده: ${screenshot.ocr.lines
            .slice(0, 8)
            .map((line) => `"${line.text}"`)
            .join('، ')}.`,
        ),
      );
    }
    if (screenshot.detections.length > 0) {
      whatISee.push(
        pick(
          language,
          `Detected elements: ${screenshot.detections
            .slice(0, 5)
            .map((entry) => `${entry.kind} (${Math.round(entry.confidence * 100)}%)`)
            .join(', ')}.`,
          `عناصر تشخیص‌داده‌شده: ${screenshot.detections
            .slice(0, 5)
            .map((entry) => `${entry.kind} (${Math.round(entry.confidence * 100)}%)`)
            .join('، ')}.`,
        ),
      );
    }
  } else {
    whatISee.push(
      pick(
        language,
        'No screenshot was attached; this reading uses only your message and the game reference.',
        'هیچ اسکرین‌شاتی پیوست نشد؛ این خوانش فقط از پیام تو و مرجع بازی استفاده می‌کند.',
      ),
    );
  }
  if (game) {
    whatISee.push(
      pick(
        language,
        `Game match: ${game.name} — ${gameMatch.reason}`,
        `تطبیق بازی: ${game.name} — ${gameMatch.reason}`,
      ),
    );
  } else {
    whatISee.push(
      pick(
        language,
        `Game: not confirmed. ${gameMatch.reason}`,
        `بازی: تأیید نشده. ${gameMatch.reason}`,
      ),
    );
  }
  if (question) whatISee.push(`${pick(language, 'Your question', 'پرسش تو')}: "${question}"`);

  let objective: string;
  if (objectiveText) {
    objective = pick(
      language,
      `The OCR text "${objectiveText}" names the objective. Confirm this line on screen before acting on it.`,
      `متن OCR یعنی «${objectiveText}» هدف را نام می‌برد. قبل از اقدام، همین خط را روی صفحه تأیید کن.`,
    );
  } else if (game) {
    const terms = game.objectiveTerms.slice(0, 6).join(', ');
    objective = pick(
      language,
      `The objective was not read from the image. In ${game.name}, look on screen for words such as: ${terms}.`,
      `هدف از تصویر خوانده نشد. در ${game.name} دنبال کلمه‌هایی مثل این‌ها روی صفحه بگرد: ${terms}.`,
    );
  } else {
    objective = pick(
      language,
      'The objective is not confirmed. Write the game name or type the objective text you see on screen.',
      'هدف تأیید نشده. نام بازی را بنویس یا متن هدفی که روی صفحه می‌بینی را تایپ کن.',
    );
  }

  const currentSituation = screenshot
    ? pick(
        language,
        `The screenshot was read on this device: ${screenshot.orientation} frame, light ${Math.round(screenshot.brightness * 100)}%, contrast ${Math.round(screenshot.contrast * 100)}%. ${screenshot.detections.length > 0 ? `${screenshot.detections.length} element(s) are tied to OCR or pixel evidence.` : 'No element was tied to reliable OCR or pixel evidence.'} Game state: ${state.summary}. ${plan.assessment}`,
        `اسکرین‌شات روی همین دستگاه خوانده شد: قاب ${screenshot.orientation === 'landscape' ? 'افقی' : screenshot.orientation === 'portrait' ? 'عمودی' : 'مربع'}، نور ${Math.round(screenshot.brightness * 100)}٪، کنتراست ${Math.round(screenshot.contrast * 100)}٪. ${screenshot.detections.length > 0 ? `${screenshot.detections.length} عنصر به شواهد OCR یا پیکسل وصل است.` : 'هیچ عنصری به شواهد مطمئن OCR یا پیکسل وصل نشد.'} وضعیت بازی: ${state.summary}. ${plan.assessment}`,
      )
    : pick(
        language,
        `The screenshot was not attached, so no HUD value was read. Game state: ${stateSummary(state)}. ${plan.assessment}`,
        `اسکرین‌شات پیوست نشد، پس هیچ مقدار HUD خوانده نشد. وضعیت بازی: ${stateSummary(state)}. ${plan.assessment}`,
      );

  let problem: string;
  if (plan.risks.length > 0) {
    problem = plan.risks.join(' ');
  } else if (!screenshot) {
    problem = pick(
      language,
      'The screenshot is missing, so the current problem cannot be proven from the image.',
      'اسکرین‌شات نیست، پس مشکل فعلی از تصویر قابل اثبات نیست.',
    );
  } else if (ocrMissing) {
    problem = pick(
      language,
      'Text could not be read reliably from the screenshot (OCR unavailable or empty), so the exact objective and counters are unproven.',
      'متن اسکرین‌شات به‌طور مطمئن خوانده نشد (OCR در دسترس نبود یا چیزی نخواند)، پس هدف و شمارنده‌ها اثبات نشده‌اند.',
    );
  } else if (!objectiveText) {
    problem = pick(
      language,
      'The screenshot was read, but no objective line was found. The steps are a reference for this genre, not a diagnosis of the exact state.',
      'اسکرین‌شات خوانده شد ولی خط هدف پیدا نشد. مراحل، مرجع این ژانر هستند و تشخیص وضعیت دقیق نیستند.',
    );
  } else if (game && gameMatch.needsConfirmation) {
    problem = pick(
      language,
      `The game match "${game.name}" is not confirmed. Confirm it before following game-specific steps.`,
      `تطبیق بازی «${game.name}» تأیید نشده. قبل از دنبال کردن مراحل مخصوص بازی آن را تأیید کن.`,
    );
  } else {
    problem = pick(
      language,
      'No measured HUD risk was found, but hidden enemies, doors and the exact stage state are not proven by the image. Follow each step only after checking the HUD on screen.',
      'هیچ خطر اندازه‌گیری‌شده‌ای در HUD پیدا نشد، ولی دشمن‌های پنهان، درها و وضعیت دقیق مرحله را تصویر اثبات نمی‌کند. هر قدم را فقط بعد از چک کردن HUD روی صفحه برو.',
    );
  }

  const uncertainty = uniqueStrings([
    !screenshot ? pick(language, 'No screenshot was attached.', 'اسکرین‌شاتی پیوست نشد.') : '',
    screenshot && ocrMissing
      ? pick(
          language,
          'OCR did not read the HUD text (or found none); the objective and counters may be missing.',
          'OCR متن HUD را نخواند (یا چیزی پیدا نکرد)؛ ممکن است هدف و شمارنده‌ها ناقص باشند.',
        )
      : '',
    screenshot && screenshot.detections.some((entry) => entry.evidence === 'pixel')
      ? pick(
          language,
          'Pixel regions are candidates only; they may be scene detail rather than HUD.',
          'نواحی پیکسلی فقط کاندید هستند؛ ممکن است جزئیات صحنه باشند نه HUD.',
        )
      : '',
    pick(
      language,
      'The exact stage, mission or chapter was not verified from a stage map.',
      'مرحله، مأموریت یا فصل دقیق از نقشهٔ مرحله تأیید نشد.',
    ),
    liveAnswered
      ? ''
      : pick(
          language,
          'The live coach did not answer; the decision uses the measured HUD state and the saved tactical rules.',
          'مربی زنده جواب نداد؛ تصمیم از وضعیت اندازه‌گیری‌شدهٔ HUD و قوانین تاکتیکی ذخیره‌شده استفاده می‌کند.',
        ),
    ...plan.unknowns,
  ]);
  if (screenshot?.ocr.status === 'unavailable') uncertainty.push(screenshot.ocr.error || 'OCR unavailable.');

  const risks = plan.risks;
  const steps = plan.steps;
  const recommendedAction =
    plan.bestAction ||
    steps[0] ||
    pick(
      language,
      'Check the HUD objective line on screen, then upload a clearer screenshot if it is unreadable.',
      'خط هدف HUD را روی صفحه چک کن، اگر خوانا نیست اسکرین‌شات واضح‌تری بفرست.',
    );

  const alternative = uniqueStrings([
    review
      ? pick(
          language,
          `Previous decision: "${review.previousAction}". Review: ${review.observation}`,
          `تصمیم قبلی: «${review.previousAction}». بازبینی: ${review.observation}`,
        )
      : '',
    game
      ? game.family.alternative[fa ? 'fa' : 'en']
      : pick(
          language,
          'If the first route does not work, stop, check the HUD again, and upload a new screenshot of the state after the change.',
          'اگر مسیر اول کار نکرد، توقف کن، دوباره HUD را چک کن و اسکرین‌شات تازه‌ای از وضعیت بعد از تغییر بفرست.',
        ),
  ]).join(' ');

  const confidence: CoachAnswer['confidence'] =
    plan.confidence === 'high' ? 'medium' : plan.confidence;

  return {
    source: 'local',
    whatISee: uniqueStrings(whatISee),
    currentSituation,
    objective,
    problem,
    recommendedAction,
    steps,
    warnings: uniqueStrings([...risks, ...uncertainty]),
    alternative,
    evidence: uniqueStrings([...stateEvidenceLines(state, language), ...evidenceOf(screenshot)]),
    confidence,
    uncertainties: uncertainty,
    state,
    changes,
    review: review || undefined,
    decision: plan.decision,
  };
}

export function fromLivePayload(
  payload: LiveCoachPayload,
  params: {
    question: string;
    language: string;
    gameMatch: GameMatch;
    screenshot: ScreenshotRead | null;
    history?: CoachTurn[];
  },
): Omit<CoachAnswer, 'language' | 'gameName' | 'gameId' | 'templateKey' | 'sources' | 'videoGuides' | 'followUps' | 'markdown' | 'rawStructured'> {
  const local = localSections({ ...params, liveAnswered: true });
  const live = payload.structured;
  const tied = liveAnswerReferencesEvidence(payload, params.screenshot);
  const liveSummary = cleanText(live.summary);
  const currentSituation =
    tied && liveSummary
      ? `${local.currentSituation} ${pick(
          params.language,
          `Live coach reference (supplementary, read from the web): ${liveSummary}`,
          `مرجع مربی زنده (تکمیلی، از وب): ${liveSummary}`,
        )}`
      : local.currentSituation;
  const liveSteps = tied
    ? live.steps
        .map((step) => cleanText(step))
        .filter(Boolean)
        .slice(0, 2)
        .map((step) =>
          pick(
            params.language,
            `Live coach reference: ${step}`,
            `مرجع مربی زنده: ${step}`,
          ),
        )
    : [];
  const steps = uniqueStrings([...local.steps, ...liveSteps]).slice(0, 8);
  const warnings = uniqueStrings([
    ...local.warnings,
    params.screenshot && !tied
      ? pick(
          params.language,
          'The live coach answered, but it did not cite the visible HUD or objective; the decision follows the measured HUD state and the steps from the screenshot reading.',
          'مربی زنده جواب داد ولی به HUD یا هدف قابل‌مشاهده اشاره نکرد؛ تصمیم از وضعیت اندازه‌گیری‌شدهٔ HUD و مراحل از خوانش اسکرین‌شات می‌آید.',
        )
      : '',
    ...live.pro_tips.slice(0, 2),
  ]);
  const alternative = live.loadout_or_settings.length
    ? `${pick(
        params.language,
        tied
          ? 'Settings / loadout from the live coach (supplementary)'
          : 'General settings / loadout from the live coach (not tied to the visible HUD)',
        tied
          ? 'تنظیمات / لوداوت از مربی زنده (تکمیلی)'
          : 'تنظیمات / لوداوت عمومی از مربی زنده (وابسته به HUD قابل‌مشاهده نیست)',
      )}: ${live.loadout_or_settings.join(' · ')}${local.alternative ? ` ${local.alternative}` : ''}`
    : local.alternative;
  return {
    source: 'live',
    whatISee: local.whatISee,
    currentSituation,
    objective: local.objective,
    problem: local.problem,
    recommendedAction: local.recommendedAction,
    steps,
    warnings,
    alternative,
    evidence: uniqueStrings([
      ...local.evidence,
      `Live coach: ${payload.endpoint}${tied ? ' (cited the visible HUD; supplementary)' : ' (general answer, not tied to the HUD)'}`,
    ]),
    confidence: local.confidence,
    uncertainties: local.uncertainties,
    state: local.state,
    changes: local.changes,
    review: local.review,
    decision: local.decision,
  };
}

async function localizeAnswer(
  answer: CoachAnswer,
  language: string,
): Promise<CoachAnswer> {
  const base = String(language || 'en').toLowerCase().split(/[-_]/)[0];
  if (!base || base === 'en' || base === 'fa') return answer;
  const targets: string[] = [];
  const paths: Array<{ path: string; index?: number }> = [];
  const add = (value: string, path: string, index?: number) => {
    const clean = String(value || '');
    if (!clean.trim()) return;
    targets.push(clean);
    paths.push({ path, index });
  };
  answer.whatISee.forEach((value, index) => add(value, 'whatISee', index));
  add(answer.currentSituation, 'currentSituation');
  add(answer.objective, 'objective');
  add(answer.problem, 'problem');
  add(answer.recommendedAction, 'recommendedAction');
  answer.steps.forEach((value, index) => add(value, 'steps', index));
  answer.warnings.forEach((value, index) => add(value, 'warnings', index));
  add(answer.alternative, 'alternative');
  answer.evidence.forEach((value, index) => add(value, 'evidence', index));
  answer.uncertainties.forEach((value, index) => add(value, 'uncertainties', index));
  answer.followUps.forEach((value, index) => add(value, 'followUps', index));
  if (!targets.length) return answer;
  try {
    const translated = await translateTexts(targets, base);
    const next: CoachAnswer = { ...answer };
    paths.forEach((entry, index) => {
      const value = translated[index];
      if (!value) return;
      if (entry.path === 'currentSituation') next.currentSituation = value;
      else if (entry.path === 'objective') next.objective = value;
      else if (entry.path === 'problem') next.problem = value;
      else if (entry.path === 'recommendedAction') next.recommendedAction = value;
      else if (entry.path === 'alternative') next.alternative = value;
      else if (entry.index !== undefined) {
        const arr = [...(next[entry.path as keyof CoachAnswer] as string[])];
        arr[entry.index] = value;
        (next as unknown as Record<string, unknown>)[entry.path] = arr;
      }
    });
    return next;
  } catch {
    return answer;
  }
}

function auxiliaryHudContext(
  screenshot: ScreenshotRead | null,
  gameMatch: GameMatch,
): string {
  if (!screenshot) return '';
  const parts: string[] = [];
  const fields = hudFieldsOf(screenshot, gameMatch)
    .filter((field) => field.kind !== 'game')
    .map(
      (field) =>
        `${field.kind}="${field.text}" (${Math.round(field.confidence * 100)}% ${field.source}${field.confirmed ? '' : ' unconfirmed'})`,
    );
  if (fields.length) parts.push(`Local HUD candidates: ${fields.join('; ')}`);
  const ocr = screenshot.ocr.lines
    .filter((line) => line.confidence >= 0.2)
    .slice(0, 12)
    .map((line) => `"${line.text}" (${Math.round(line.confidence * 100)}%)`);
  if (ocr.length) parts.push(`Local OCR lines: ${ocr.join(', ')}`);
  if (screenshot.facts.length) parts.push(`Local screen facts: ${screenshot.facts.slice(0, 6).join(' ')}`);
  return parts.join(' | ').slice(0, 1800);
}

export async function buildCoachAnswer(params: {
  question: string;
  language: string;
  gameMatch: GameMatch;
  screenshot: ScreenshotRead | null;
  visual?: VisualInput | null;
  multimodalConfig?: Partial<MultimodalConfig> | Record<string, unknown>;
  history: CoachTurn[];
  signal?: AbortSignal;
  onProgress?: (label: string) => void;
}): Promise<CoachAnswer> {
  const { question, language, gameMatch, screenshot, history } = params;
  let multimodalFailure = '';
  if (params.visual) {
    params.onProgress?.('multimodal');
    try {
      const previousTurns = history.slice(-2).map((turn) => ({
        question: turn.question,
        answer: turn.answer?.recommendedAction || turn.answer?.currentSituation || '',
      }));
      const result = await analyzeWithMultimodalAi({
        visual: params.visual,
        question,
        language,
        gameName: gameMatch.game?.name,
        gameGenre: gameMatch.game?.genre,
        previousTurns,
        auxiliaryHud: auxiliaryHudContext(screenshot, gameMatch),
        config: params.multimodalConfig,
        signal: params.signal,
      });
      const core = multimodalAnswerCore(result, {
        question,
        language,
        gameMatch,
        screenshot,
        usedNativeVideo: result.telemetry.usedVideo,
      });
      const assembled: CoachAnswer = {
        ...core,
        language,
        gameName: gameMatch.game?.name || '',
        gameId: gameMatch.game?.id || '',
        templateKey: gameMatch.game?.templateKey || 'tactical-strategy',
        sources: sourcesFrom([], gameMatch.game),
        videoGuides: extractVideoGuides([], result.markdown),
        followUps: result.analysis.followUps.length
          ? result.analysis.followUps
          : followUpQuestions({
              question,
              gameName: gameMatch.game?.name || '',
              screenshot,
              language,
            }),
        markdown: result.markdown,
        rawStructured: {
          summary: result.analysis.situation,
          steps: result.analysis.steps,
          loadout_or_settings: [],
          pro_tips: result.analysis.teaching.explanation
            ? [result.analysis.teaching.explanation]
            : [],
        },
      };
      return localizeAnswer(assembled, language);
    } catch (error) {
      multimodalFailure =
        String((error as Error)?.message || error).trim().slice(0, 300) || 'unknown error';
    }
  }
  const prompt = buildCoachPrompt({ question, language, gameMatch, screenshot, history });
  params.onProgress?.('coach');
  let live: LiveCoachPayload | null = null;
  try {
    live = await askLiveCoach({
      question: prompt,
      game: gameMatch.game?.name,
      topic: screenshot?.objectiveText
        ? `objective: ${screenshot.objectiveText}`.slice(0, 120)
        : 'game coach steps from the screen',
      language,
      timeoutMs: 34_000,
      signal: params.signal,
    });
  } catch {
    live = null;
  }

  const localFallback = localSections({ question, language, gameMatch, screenshot, history });
  const answerCore = live
    ? fromLivePayload(live, { question, language, gameMatch, screenshot, history })
    : localFallback;
  const sources = sourcesFrom(live?.structured.sources || [], gameMatch.game);
  const videoGuides: VideoGuide[] = live
    ? extractVideoGuides(live.structured.sources, live.markdown)
    : [];
  const followUps = followUpQuestions({
    question,
    gameName: gameMatch.game?.name || '',
    screenshot,
    language,
  });
  const markdown = live?.markdown || '';
  const assembled: CoachAnswer = {
    ...answerCore,
    language,
    gameName: gameMatch.game?.name || '',
    gameId: gameMatch.game?.id || '',
    templateKey: gameMatch.game?.templateKey || 'tactical-strategy',
    sources,
    videoGuides,
    followUps,
    markdown,
    rawStructured: live
      ? {
          summary: live.structured.summary,
          steps: live.structured.steps,
          loadout_or_settings: live.structured.loadout_or_settings,
          pro_tips: live.structured.pro_tips,
        }
      : undefined,
  };
  const withFailure: CoachAnswer = multimodalFailure
    ? {
        ...assembled,
        warnings: uniqueStrings([
          ...assembled.warnings,
          pick(
            language,
            `Multimodal AI did not answer (${multimodalFailure}); showing the local HUD reading and live reference instead.`,
            `هوش مصنوعی چندرسانه‌ای جواب نداد (${multimodalFailure})؛ به‌جای آن خوانش محلی HUD و مرجع زنده نمایش داده می‌شود.`,
          ),
        ]),
        evidence: uniqueStrings([...assembled.evidence, `Multimodal AI failed: ${multimodalFailure}`]),
        uncertainties: uniqueStrings([
          ...assembled.uncertainties,
          pick(
            language,
            'The image/video was not analysed by a multimodal model; the answer may miss visual details.',
            'تصویر/ویدیو توسط مدل چندرسانه‌ای تحلیل نشد؛ ممکن است جواب جزئیات تصویری را از دست بدهد.',
          ),
        ]),
      }
    : assembled;
  return localizeAnswer(withFailure, language);
}

export function answerAsText(answer: CoachAnswer): string {
  const lines: string[] = [];
  lines.push('## What I See', ...answer.whatISee.map((line) => `- ${line}`));
  if (answer.analysis) {
    if (answer.analysis.inferences.length > 0) {
      lines.push(
        '',
        '## Inferences (not directly visible)',
        ...answer.analysis.inferences.map(
          (entry) => `- ${entry.claim} — ${entry.basis} (${Math.round(entry.confidence * 100)}%)`,
        ),
      );
    }
    if (
      answer.analysis.teaching.concept ||
      answer.analysis.teaching.explanation ||
      answer.analysis.teaching.drill
    ) {
      lines.push(
        '',
        '## Coach Teaching',
        [answer.analysis.teaching.concept, answer.analysis.teaching.explanation, answer.analysis.teaching.drill]
          .filter(Boolean)
          .join(' — '),
      );
    }
  }
  lines.push('', '## Current Situation', answer.currentSituation);
  lines.push('', '## Your Objective', answer.objective);
  lines.push('', '## Problem', answer.problem);
  lines.push('', '## Recommended Action', answer.recommendedAction);
  lines.push('', '## Step-by-Step Guide', ...answer.steps.map((line, index) => `${index + 1}. ${line}`));
  lines.push('', '## Important Warnings', ...answer.warnings.map((line) => `- ${line}`));
  lines.push('', '## Alternative Strategy', answer.alternative);
  lines.push('', '## Evidence', ...answer.evidence.map((line) => `- ${line}`));
  lines.push('', '## Sources', ...answer.sources.map((source) => `- [${source.title}](${source.url})`));
  return lines.join('\n');
}
