/**
 * Turning the multimodal model's structured analysis into the coach answer.
 *
 * The AI analysis is the primary reading. Local OCR/pixel evidence is kept
 * only as an auxiliary line in the evidence list so it can be audited, and
 * facts, inferences and unknowns stay in separate fields.
 */
import { readGameState } from '../state';
import type {
  CoachAnswer,
  GameMatch,
  ScreenshotRead,
} from '../types';
import type {
  CoachAnalysis,
  MultimodalAnalysisResult,
  MultimodalTelemetry,
} from './types';

function isFa(language: string): boolean {
  return String(language || '').toLowerCase().startsWith('fa');
}

function pick(language: string, en: string, fa: string): string {
  return isFa(language) ? fa : en;
}

function clean(value: string): string {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function unique(values: string[]): string[] {
  const out: string[] = [];
  for (const value of values) {
    const text = clean(value);
    if (text && !out.includes(text)) out.push(text);
  }
  return out;
}

function costLine(telemetry: MultimodalTelemetry): string {
  const usage = telemetry.usage;
  const used =
    usage && (usage.totalTokens || usage.promptTokens || usage.completionTokens)
      ? `${usage.promptTokens ?? 0} prompt + ${usage.completionTokens ?? 0} completion = ${usage.totalTokens ?? (usage.promptTokens || 0) + (usage.completionTokens || 0)} tokens`
      : 'usage not returned by provider';
  const cost = telemetry.cost;
  const costText =
    cost && typeof cost.amount === 'number'
      ? `${cost.amount} ${cost.currency} (${cost.note})`
      : cost
        ? cost.note
        : 'cost not estimated';
  return `${used}; ${costText}`;
}

export function analysisToMarkdown(analysis: CoachAnalysis): string {
  const lines: string[] = [];
  if (analysis.game.name) {
    lines.push(
      `## ${analysis.game.name}${analysis.game.genre ? ` — ${analysis.game.genre}` : ''}`,
      `Game confidence: ${Math.round(analysis.game.confidence * 100)}%${analysis.game.evidence.length ? ` (${analysis.game.evidence.join('; ')})` : ''}`,
    );
  }
  if (analysis.situation) lines.push('', '## Situation', analysis.situation);
  if (analysis.facts.length) lines.push('', '## Visible facts', ...analysis.facts.map((fact) => `- ${fact}`));
  if (analysis.visibleEvents.length) {
    lines.push(
      '',
      '## Visible events',
      ...analysis.visibleEvents.map((event) => `- [${event.timestamp || 'now'}] ${event.event}${event.evidence ? ` — ${event.evidence}` : ''}`),
    );
  }
  if (analysis.mistakes.length) {
    lines.push(
      '',
      '## Mistakes',
      ...analysis.mistakes.map((entry) => `- ${entry.mistake}${entry.evidence ? ` — ${entry.evidence}` : ''}${entry.impact ? ` (impact: ${entry.impact})` : ''}`),
    );
  }
  if (analysis.opportunities.length) {
    lines.push(
      '',
      '## Opportunities',
      ...analysis.opportunities.map((entry) => `- ${entry.opportunity} → ${entry.action}${entry.evidence ? ` — ${entry.evidence}` : ''}`),
    );
  }
  if (analysis.recommendedAction) lines.push('', '## Recommended action', analysis.recommendedAction);
  if (analysis.steps.length) lines.push('', '## Steps', ...analysis.steps.map((step, index) => `${index + 1}. ${step}`));
  if (analysis.teaching.concept || analysis.teaching.explanation || analysis.teaching.drill) {
    lines.push(
      '',
      '## Teaching',
      analysis.teaching.concept ? `**${analysis.teaching.concept}**` : '',
      analysis.teaching.explanation,
      analysis.teaching.drill ? `Drill: ${analysis.teaching.drill}` : '',
    );
  }
  if (analysis.inferences.length) {
    lines.push(
      '',
      '## Inferences',
      ...analysis.inferences.map((entry) => `- ${entry.claim} — ${entry.basis} (${Math.round(entry.confidence * 100)}%)`),
    );
  }
  if (analysis.unknowns.length) lines.push('', '## Unknowns', ...analysis.unknowns.map((item) => `- ${item}`));
  return lines.filter((line) => line !== undefined).join('\n').trim();
}

export function multimodalAnswerCore(
  result: MultimodalAnalysisResult,
  params: {
    question: string;
    language: string;
    gameMatch: GameMatch;
    screenshot: ScreenshotRead | null;
    usedNativeVideo?: boolean;
  },
): Omit<
  CoachAnswer,
  'language' | 'gameName' | 'gameId' | 'templateKey' | 'sources' | 'videoGuides' | 'followUps' | 'markdown' | 'rawStructured'
> {
  const { analysis, telemetry } = result;
  const { language, gameMatch, screenshot } = params;
  const game = gameMatch.game;
  const state = readGameState(screenshot, gameMatch);

  const facts = unique(analysis.facts);
  const events = analysis.visibleEvents.map((event) =>
    `${event.timestamp && event.timestamp !== 'now' ? `[${event.timestamp}] ` : ''}${event.event}${event.evidence ? ` (${event.evidence})` : ''}`,
  );
  const hudLines = analysis.hud
    .filter((item) => item.visible)
    .map(
      (item) =>
        `${item.label}: ${item.value || pick(language, 'visible', 'قابل مشاهده')} (${Math.round(item.confidence * 100)}%)`,
    );

  const whatISee: string[] = [];
  if (analysis.game.name) {
    whatISee.push(
      pick(
        language,
        `AI game detection: ${analysis.game.name}${analysis.game.genre ? ` (${analysis.game.genre})` : ''} — ${Math.round(analysis.game.confidence * 100)}% confidence${analysis.game.evidence.length ? `, cues: ${analysis.game.evidence.join('; ')}` : ''}`,
        `تشخیص بازی توسط هوش مصنوعی: ${analysis.game.name}${analysis.game.genre ? ` (${analysis.game.genre})` : ''} — اطمینان ${Math.round(analysis.game.confidence * 100)}٪${analysis.game.evidence.length ? `، نشانه‌ها: ${analysis.game.evidence.join('؛ ')}` : ''}`,
      ),
    );
  } else {
    whatISee.push(
      pick(
        language,
        'AI game detection: the game was not identified with confidence from this media.',
        'تشخیص بازی توسط هوش مصنوعی: بازی با اطمینان از این رسانه شناسایی نشد.',
      ),
    );
  }
  if (analysis.player.description || analysis.player.state) {
    whatISee.push(
      pick(
        language,
        `Player: ${[analysis.player.description, analysis.player.state].filter(Boolean).join(' — ')}`,
        `بازیکن: ${[analysis.player.description, analysis.player.state].filter(Boolean).join(' — ')}`,
      ),
    );
  }
  if (analysis.environment) {
    whatISee.push(pick(language, `Environment: ${analysis.environment}`, `محیط: ${analysis.environment}`));
  }
  whatISee.push(...hudLines);
  whatISee.push(...events);
  whatISee.push(...facts);

  const currentSituation =
    analysis.situation ||
    pick(
      language,
      'The AI did not describe the current situation; upload a clearer frame or ask a more specific question.',
      'هوش مصنوعی وضعیت فعلی را توصیف نکرد؛ فریم واضح‌تری بفرست یا سؤال دقیق‌تری بپرس.',
    );

  const objective =
    analysis.objective ||
    (game
      ? pick(
          language,
          `The visible objective was not stated by the AI. In ${game.name}, look on screen for: ${game.objectiveTerms.slice(0, 6).join(', ')}.`,
          `هدف قابل مشاهده توسط هوش مصنوعی بیان نشد. در ${game.name} دنبال این موارد روی صفحه بگرد: ${game.objectiveTerms.slice(0, 6).join('، ')}.`,
        )
      : pick(
          language,
          'The objective is not proven by the media; confirm it on screen or write it in your question.',
          'هدف توسط رسانه اثبات نشد؛ آن را روی صفحه تأیید کن یا در سوالت بنویس.',
        ));

  const problem = analysis.mistakes.length
    ? analysis.mistakes
        .map((entry) =>
          `${entry.mistake}${entry.evidence ? ` — ${entry.evidence}` : ''}${entry.impact ? ` (${entry.impact})` : ''}`,
        )
        .join(' ')
    : pick(
        language,
        'No clear execution mistake is visible in this media. The main limit is what the image/video does not show.',
        'هیچ اشتباه اجرایی واضحی در این رسانه دیده نمی‌شود. محدودیت اصلی چیزی است که تصویر/ویدیو نشان نمی‌دهد.',
      );

  const steps = analysis.steps.length
    ? analysis.steps
    : analysis.recommendedAction
      ? [analysis.recommendedAction]
      : [];

  const recommendedAction =
    analysis.recommendedAction ||
    steps[0] ||
    pick(
      language,
      'The AI did not give a next action; upload a clearer capture or ask what to do next.',
      'هوش مصنوعی اقدام بعدی را مشخص نکرد؛ تصویر واضح‌تری بفرست یا بپرس الان چه کاری انجام دهی.',
    );

  const opportunities = analysis.opportunities.map((entry) =>
    pick(
      language,
      `${entry.opportunity}${entry.action ? ` → ${entry.action}` : ''}${entry.evidence ? ` (${entry.evidence})` : ''}`,
      `${entry.opportunity}${entry.action ? ` ← ${entry.action}` : ''}${entry.evidence ? ` (${entry.evidence})` : ''}`,
    ),
  );
  const alternative = unique([
    ...opportunities,
    game
      ? game.family.alternative[isFa(language) ? 'fa' : 'en']
      : pick(
          language,
          'If the first route does not work, stop, re-check the HUD and upload a new capture of the state after the change.',
          'اگر مسیر اول کار نکرد، توقف کن، دوباره HUD را چک کن و تصویر تازه‌ای از وضعیت بعد از تغییر بفرست.',
        ),
  ]).join(' ');

  const inferences = analysis.inferences.map(
    (entry) =>
      `${entry.claim} — ${entry.basis} (${Math.round(entry.confidence * 100)}%)`,
  );
  const lowConfidenceInferences = analysis.inferences
    .filter((entry) => entry.confidence < 0.6)
    .map(
      (entry) =>
        pick(
          language,
          `Inference, not directly visible: ${entry.claim} (${entry.basis || 'no basis stated'})`,
          `استنتاج، نه مشاهدهٔ مستقیم: ${entry.claim} (${entry.basis || 'پایه‌ای ذکر نشده'})`,
        ),
    );
  const confidenceWarnings: string[] = [];
  if (analysis.confidence === 'low') {
    confidenceWarnings.push(
      pick(
        language,
        'The AI marked this analysis as low confidence; verify the visible state before acting.',
        'هوش مصنوعی این تحلیل را کم‌اطمینان علامت زد؛ قبل از اقدام وضعیت قابل مشاهده را بررسی کن.',
      ),
    );
  }
  if (analysis.game.name && analysis.game.confidence < 0.55) {
    confidenceWarnings.push(
      pick(
        language,
        `Game detection is uncertain (${Math.round(analysis.game.confidence * 100)}%); confirm the game name if steps look wrong.`,
        `تشخیص بازی نامطمئن است (${Math.round(analysis.game.confidence * 100)}٪)؛ اگر مراحل اشتباه بود نام بازی را تأیید کن.`,
      ),
    );
  }
  const warnings = unique([...lowConfidenceInferences, ...confidenceWarnings]);

  const uncertainties = unique([
    ...analysis.unknowns,
    ...(analysis.game.name && analysis.game.confidence < 0.55
      ? [pick(language, 'The detected game is unconfirmed.', 'بازی تشخیص‌داده‌شده تأیید نشده است.')]
      : []),
    ...(screenshot
      ? []
      : [pick(language, 'No local OCR/pixel reading was available as auxiliary context.', 'هیچ خوانش محلی OCR/پیکسل به‌عنوان زمینهٔ کمکی در دسترس نبود.')]),
  ]);

  const evidence: string[] = [
    `Multimodal AI: ${telemetry.provider}/${telemetry.model} via ${telemetry.endpoint} in ${telemetry.elapsedMs} ms (${costLine(telemetry)})`,
    `Media input: ${telemetry.inputKind} "${screenshot?.name || 'upload'}", ${telemetry.frameCount} frame(s), nativeVideo=${telemetry.usedVideo ? 'true' : 'false'}`,
  ];
  if (screenshot && screenshot.ocr.lines.length > 0) {
    evidence.push(
      `Auxiliary local OCR (not primary): ${screenshot.ocr.lines
        .slice(0, 8)
        .map((line) => `"${line.text}"`)
        .join(', ')}`,
    );
  }
  if (facts.length > 0) {
    evidence.push(`Visible facts: ${facts.slice(0, 8).join('; ')}`);
  }
  if (state.fields.length > 0) {
    evidence.push(
      `Auxiliary local HUD state: ${state.fields
        .slice(0, 6)
        .map((field) => `${field.key}="${field.value}"`)
        .join('; ')}`,
    );
  }

  return {
    source: 'multimodal',
    whatISee: unique(whatISee),
    currentSituation,
    objective,
    problem,
    recommendedAction,
    steps: unique(steps),
    warnings,
    alternative,
    evidence: unique(evidence),
    confidence: analysis.confidence,
    uncertainties,
    followUps: analysis.followUps,
    state,
    multimodal: telemetry,
    analysis: {
      ...analysis,
      facts: unique([...analysis.facts, ...facts]),
      inferences: analysis.inferences.map((entry) => ({ ...entry })),
      unknowns: uncertainties,
    },
  };
}
