import test from 'node:test';
import assert from 'node:assert/strict';
import { buildLearningPlan } from './learning';
import { fallbackRecords } from './game-catalog';
import { tableTranslator, EN, FA } from '../coach-academy/strings';

const t = tableTranslator(EN, EN);
const fa = tableTranslator(FA, EN);

test('a matched game gets its real reference, controls and video search link', async () => {
  const game = fallbackRecords().find((entry) => entry.id === 'valorant')!;
  const plan = await buildLearningPlan({
    game,
    templateKey: game.templateKey,
    query: 'how do I defend site A?',
    language: 'en',
    t,
    videos: [],
  });
  assert.equal(plan.gameKnown, true);
  assert.equal(plan.gameName, 'VALORANT');
  assert.ok(plan.objectiveVocabulary.includes('spike planted') || plan.objectiveVocabulary.includes('spike'));
  assert.ok(plan.controls.length >= 6);
  assert.ok(plan.controls.some((row) => row.keyboard === 'WASD'));
  assert.ok(plan.videoSearchUrl.includes('VALORANT'));
  assert.ok(plan.sources.some((source) => source.url === '/api/v1/games'));
  assert.ok(plan.sources.some((source) => source.url === 'https://playvalorant.com/'));
  assert.ok(plan.beginnerSteps.length >= 3);
});

test('an unknown game is a genre reference and says so', async () => {
  const plan = await buildLearningPlan({
    game: null,
    templateKey: 'racing-telemetry',
    query: 'how do I take this corner?',
    language: 'en',
    t,
    videos: [],
  });
  assert.equal(plan.gameKnown, false);
  assert.equal(plan.gameName, '');
  assert.ok(plan.controls.some((row) => row.keyboard === 'W'));
  assert.ok(plan.description.length > 0);
  assert.ok(plan.sources.every((source) => source.url === '/api/v1/games'));
});

test('fighting games get fighting controls rather than football controls', async () => {
  const game = fallbackRecords().find((entry) => entry.id === 'fc27')!;
  const fighting = { ...game, id: 'street-fighter-6', name: 'Street Fighter 6', family: { ...game.family, controlKind: 'fighting' as const, templateKey: 'sports-broadcast' as const }, templateKey: 'sports-broadcast' as const };
  const plan = await buildLearningPlan({
    game: fighting,
    templateKey: fighting.templateKey,
    query: 'combo guide',
    language: 'en',
    t,
    videos: [],
  });
  assert.ok(plan.controls.some((row) => row.keyboard.includes('J / LMB')));
  assert.equal(plan.controls.some((row) => row.keyboard === 'Space'), false);
});

test('real YouTube guides passed in are kept, and Persian uses Persian step text', async () => {
  const game = fallbackRecords().find((entry) => entry.id === 'valorant')!;
  const guide = {
    id: 'dQw4w9WgXcQ',
    title: 'Valorant guide',
    url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    embedUrl: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
    provider: 'YouTube' as const,
    thumbnail: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
  };
  const plan = await buildLearningPlan({
    game,
    templateKey: game.templateKey,
    query: 'حمله',
    language: 'fa',
    t: fa,
    videos: [guide],
  });
  assert.equal(plan.videos.length, 1);
  assert.equal(plan.videos[0].id, 'dQw4w9WgXcQ');
  assert.ok(plan.beginnerSteps.some((step) => /HUD|هدف|پناه/.test(step.title)));
  assert.ok(plan.controls.some((row) => row.action.includes('حرکت') || row.keyboard === 'WASD'));
});
