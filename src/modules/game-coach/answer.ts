/**
 * The answer engine: live coach first, an honest local reading second.
 *
 * It produces the ten sections the workspace shows, in the visitor's language.
 * Every claim names its evidence: an OCR line, a measured pixel candidate,
 * the live coach, or the game reference. When something is not proven by the
 * image, it is listed under uncertainties instead of being presented as fact.
 */
import { translateTexts } from '../coach-academy/translate';
import { askLiveCoach, type LiveCoachPayload } from './coach-api';
import { buildCoachPrompt, followUpQuestions } from './prompt';
import { extractVideoGuides } from './videos';
import type {
  CoachAnswer,
  CoachSource,
  CoachTurn,
  GameMatch,
  GameRecord,
  ScreenshotRead,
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

function listOr<T>(items: T[], fallback: T[]): T[] {
  return items.length ? items : fallback;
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
  if (read.detections.length > 0) {
    evidence.push(
      read.detections
        .slice(0, 6)
        .map(
          (entry) =>
            `${entry.kind} [${entry.evidence}, ${Math.round(entry.confidence * 100)}%]: ${cleanText(entry.text || entry.label)}`,
        )
        .join('; '),
    );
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

function localSections(params: {
  question: string;
  language: string;
  gameMatch: GameMatch;
  screenshot: ScreenshotRead | null;
  liveAnswered?: boolean;
}): Omit<CoachAnswer, 'language' | 'gameName' | 'gameId' | 'templateKey' | 'sources' | 'videoGuides' | 'followUps' | 'markdown' | 'rawStructured'> {
  const { question, language, gameMatch, screenshot, liveAnswered = false } = params;
  const game = gameMatch.game;
  const fa = isFa(language);
  const whatISee: string[] = [];
  if (screenshot) {
    whatISee.push(...screenshot.facts);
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

  const objectiveText = screenshot?.objectiveText || '';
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

  const ocrMissing =
    !screenshot ||
    (screenshot.ocr.status !== 'native' && screenshot.ocr.status !== 'tesseract') ||
    screenshot.ocr.lines.length === 0;
  const currentSituation = screenshot
    ? pick(
        language,
        `The screenshot was read on this device: ${screenshot.orientation} frame, light ${Math.round(screenshot.brightness * 100)}%, contrast ${Math.round(screenshot.contrast * 100)}%. ${screenshot.detections.length > 0 ? `${screenshot.detections.length} element(s) are tied to OCR or pixel evidence.` : 'No element was tied to reliable OCR or pixel evidence.'}`,
        `اسکرین‌شات روی همین دستگاه خوانده شد: قاب ${screenshot.orientation === 'landscape' ? 'افقی' : screenshot.orientation === 'portrait' ? 'عمودی' : 'مربع'}، نور ${Math.round(screenshot.brightness * 100)}٪، کنتراست ${Math.round(screenshot.contrast * 100)}٪. ${screenshot.detections.length > 0 ? `${screenshot.detections.length} عنصر به شواهد OCR یا پیکسل وصل است.` : 'هیچ عنصری به شواهد مطمئن OCR یا پیکسل وصل نشد.'}`,
      )
    : pick(
        language,
        'The live coach did not answer and no screenshot was attached, so the guide is a general reference only.',
        'مربی زنده جواب نداد و اسکرین‌شاتی هم پیوست نشد، پس راهنما فقط مرجع عمومی است.',
      );

  const problem = !screenshot
    ? pick(
        language,
        'The screenshot is missing, so the current problem cannot be proven from the image.',
        'اسکرین‌شات نیست، پس مشکل فعلی از تصویر قابل اثبات نیست.',
      )
    : ocrMissing
      ? pick(
          language,
          'Text could not be read reliably from the screenshot (OCR unavailable or empty), so the exact objective and counters are unproven.',
          'متن اسکرین‌شات به‌طور مطمئن خوانده نشد (OCR در دسترس نبود یا چیزی نخواند)، پس هدف و شمارنده‌ها اثبات نشده‌اند.',
        )
      : !objectiveText
        ? pick(
            language,
            'The screenshot was read, but no objective line was found. The steps are a reference for this genre, not a diagnosis of the exact state.',
            'اسکرین‌شات خوانده شد ولی خط هدف پیدا نشد. مراحل، مرجع این ژانر هستند و تشخیص وضعیت دقیق نیستند.',
          )
        : game && gameMatch.needsConfirmation
          ? pick(
              language,
              `The game match "${game.name}" is not confirmed. Confirm it before following game-specific steps.`,
              `تطبیق بازی «${game.name}» تأیید نشده. قبل از دنبال کردن مراحل مخصوص بازی آن را تأیید کن.`,
            )
          : pick(
              language,
              'The image shows an objective line, but it does not prove hidden enemies, doors or the exact stage state. Follow each step only after checking the HUD on screen.',
              'تصویر خط هدف را نشان می‌دهد ولی دشمن‌های پنهان، درها یا وضعیت دقیق مرحله را اثبات نمی‌کند. هر قدم را فقط بعد از چک کردن HUD روی صفحه برو.',
            );

  const guideSteps: string[] = [];
  if (objectiveText) {
    guideSteps.push(
      pick(
        language,
        `First check the OCR objective line on screen: "${objectiveText}".`,
        `اول خط هدف OCR را روی صفحه چک کن: «${objectiveText}».`,
      ),
    );
  }
  if (screenshot && screenshot.detections.length > 0) {
    guideSteps.push(
      pick(
        language,
        `Look at the marked element(s) on the annotated screenshot (${screenshot.detections.slice(0, 3).map((entry) => entry.kind).join(', ')}).`,
        `به عنصرهای علامت‌گذاری‌شده روی تصویر تحلیل‌شده نگاه کن (${screenshot.detections.slice(0, 3).map((entry) => entry.kind).join('، ')}).`,
      ),
    );
  }
  if (game) {
    guideSteps.push(...game.family.referenceSteps[fa ? 'fa' : 'en']);
  } else {
    guideSteps.push(
      pick(
        language,
        'Read the objective or prompt line shown on screen before moving.',
        'قبل از حرکت، خط هدف یا راهنما را که روی صفحه است بخوان.',
      ),
      pick(
        language,
        'Check the counters and timer visible in the screenshot.',
        'شمارنده‌ها و زمان‌سنج قابل مشاهده در اسکرین‌شات را چک کن.',
      ),
      pick(
        language,
        'Write the game name or upload a clearer HUD screenshot so the steps match the exact game.',
        'نام بازی را بنویس یا اسکرین‌شات واضح‌تر از HUD بفرست تا مراحل با بازی دقیق مطابقت کند.',
      ),
    );
  }
  const steps = uniqueStrings(guideSteps).slice(0, 8);

  const uncertainty = uniqueStrings([
    !screenshot
      ? pick(language, 'No screenshot was attached.', 'اسکرین‌شاتی پیوست نشد.')
      : '',
    ocrMissing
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
    !game
      ? pick(
          language,
          'The game is not confirmed; game-specific advice is kept general.',
          'بازی تأیید نشده؛ راهنمای مخصوص بازی عمومی نگه داشته شده.',
        )
      : gameMatch.needsConfirmation
        ? pick(
            language,
            `The game match (${game.name}) needs confirmation.`,
            `تطبیق بازی (${game.name}) نیاز به تأیید دارد.`,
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
          'The live coach did not answer; the steps are saved reference steps for this genre.',
          'مربی زنده جواب نداد؛ مراحل، مراحل مرجع ذخیره‌شدهٔ این ژانر هستند.',
        ),
  ]);
  if (screenshot?.ocr.status === 'unavailable') uncertainty.push(screenshot.ocr.error || 'OCR unavailable.');

  const alternative = game
    ? game.family.alternative[fa ? 'fa' : 'en']
    : pick(
        language,
        'If the first route does not work, stop, check the HUD again, and upload a new screenshot of the state after the change.',
        'اگر مسیر اول کار نکرد، توقف کن، دوباره HUD را چک کن و اسکرین‌شات تازه‌ای از وضعیت بعد از تغییر بفرست.',
      );

  const recommendedAction =
    steps[0] ||
    pick(
      language,
      'Check the HUD objective line on screen, then upload a clearer screenshot if it is unreadable.',
      'خط هدف HUD را روی صفحه چک کن، اگر خوانا نیست اسکرین‌شات واضح‌تری بفرست.',
    );

  const confidence: CoachAnswer['confidence'] =
    screenshot && game && !gameMatch.needsConfirmation && !ocrMissing ? 'medium' : screenshot && game ? 'low' : 'low';

  return {
    source: 'local',
    whatISee: uniqueStrings(whatISee),
    currentSituation,
    objective,
    problem,
    recommendedAction,
    steps,
    warnings: uncertainty.length
      ? uncertainty
      : [pick(language, 'Check the HUD before acting.', 'قبل از اقدام HUD را چک کن.')],
    alternative,
    evidence: evidenceOf(screenshot),
    confidence,
    uncertainties: uncertainty,
  };
}

export function fromLivePayload(
  payload: LiveCoachPayload,
  params: {
    question: string;
    language: string;
    gameMatch: GameMatch;
    screenshot: ScreenshotRead | null;
  },
): Omit<CoachAnswer, 'language' | 'gameName' | 'gameId' | 'templateKey' | 'sources' | 'videoGuides' | 'followUps' | 'markdown' | 'rawStructured'> {
  const local = localSections({ ...params, liveAnswered: true });
  const live = payload.structured;
  const tied = liveAnswerReferencesEvidence(payload, params.screenshot);
  const steps = tied ? listOr(live.steps, local.steps) : local.steps;
  const warnings = uniqueStrings([
    ...local.uncertainties,
    params.screenshot && !tied
      ? pick(
          params.language,
          'The live coach answered, but it did not cite the visible HUD or objective; the steps follow the screenshot reading.',
          'مربی زنده جواب داد ولی به HUD یا هدف قابل‌مشاهده اشاره نکرد؛ مراحل از خوانش اسکرین‌شات می‌آیند.',
        )
      : '',
    ...live.pro_tips.slice(0, 2),
  ]);
  const alternative = live.loadout_or_settings.length
    ? `${pick(
        params.language,
        tied
          ? 'Settings / loadout from the live coach'
          : 'General settings / loadout from the live coach (not tied to the visible HUD)',
        tied
          ? 'تنظیمات / لوداوت از مربی زنده'
          : 'تنظیمات / لوداوت عمومی از مربی زنده (وابسته به HUD قابل‌مشاهده نیست)',
      )}: ${live.loadout_or_settings.join(' · ')}`
    : local.alternative;
  const hasEvidence = Boolean(
    params.screenshot &&
      (params.screenshot.ocr.lines.length > 0 || params.screenshot.detections.length > 0),
  );
  const confidence: CoachAnswer['confidence'] =
    !params.screenshot
      ? 'low'
      : tied && hasEvidence && params.gameMatch.game?.catalogue
        ? 'high'
        : hasEvidence
          ? 'medium'
          : 'low';
  return {
    source: 'live',
    whatISee: local.whatISee,
    currentSituation: tied && cleanText(live.summary) ? cleanText(live.summary) : local.currentSituation,
    objective: local.objective,
    problem: local.problem,
    recommendedAction: steps[0] || local.recommendedAction,
    steps,
    warnings,
    alternative,
    evidence: uniqueStrings([
      ...local.evidence,
      `Live coach: ${payload.endpoint}${tied ? '' : ' (general answer)'}`,
    ]),
    confidence,
    uncertainties: local.uncertainties,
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

export async function buildCoachAnswer(params: {
  question: string;
  language: string;
  gameMatch: GameMatch;
  screenshot: ScreenshotRead | null;
  history: CoachTurn[];
  signal?: AbortSignal;
  onProgress?: (label: string) => void;
}): Promise<CoachAnswer> {
  const { question, language, gameMatch, screenshot, history } = params;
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

  const localFallback = localSections({ question, language, gameMatch, screenshot });
  const answerCore = live
    ? fromLivePayload(live, { question, language, gameMatch, screenshot })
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
  return localizeAnswer(assembled, language);
}

export function answerAsText(answer: CoachAnswer): string {
  const lines: string[] = [];
  lines.push('## What I See', ...answer.whatISee.map((line) => `- ${line}`));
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
