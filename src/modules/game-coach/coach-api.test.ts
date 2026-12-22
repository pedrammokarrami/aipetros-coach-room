import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLiveAskResponse } from './coach-api';
import { extractVideoGuides, youtubeSearchUrl } from './videos';

test('a live coach answer is parsed into its structured fields and real sources only', () => {
  const parsed = parseLiveAskResponse(
    {
      ok: true,
      markdown: '## Valorant\nHold the angle.',
      structured: {
        game: 'Valorant',
        topic: 'screenshot coach',
        summary: 'Spike is planted at A.',
        steps: ['Hold the door', 'Check the corner'],
        loadout_or_settings: ['Lower sensitivity'],
        pro_tips: ['Listen for footsteps'],
        sources: [
          { title: 'Guide', url: 'https://example.com/guide' },
          { title: 'Broken', url: 'not-a-url' },
        ],
        language: 'en',
      },
    },
    '/api/v1/ask',
    42,
  );
  assert.ok(parsed);
  assert.equal(parsed!.structured.summary, 'Spike is planted at A.');
  assert.equal(parsed!.structured.steps.length, 2);
  assert.equal(parsed!.structured.sources.length, 1);
  assert.equal(parsed!.structured.sources[0].url, 'https://example.com/guide');
});

test('the FastAPI envelope {success, data} is unwrapped too', () => {
  const parsed = parseLiveAskResponse(
    {
      success: true,
      data: {
        markdown: '## Answer',
        structured: { game: 'CS2', summary: 'Summary', steps: ['One step'] },
      },
    },
    '/api/v1/ask',
    5,
  );
  assert.ok(parsed);
  assert.equal(parsed!.structured.game, 'CS2');
  assert.equal(parsed!.structured.steps[0], 'One step');
});

test('an empty payload is not treated as an answer', () => {
  assert.equal(parseLiveAskResponse({}, '/api/v1/ask', 1), null);
  assert.equal(parseLiveAskResponse(null, '/api/v1/ask', 1), null);
  assert.equal(parseLiveAskResponse({ ok: true, structured: {} }, '/api/v1/ask', 1), null);
});

test('YouTube guides are extracted only from real YouTube URLs and get an embed URL', () => {
  const guides = extractVideoGuides(
    [
      { title: 'Valorant aim guide', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' },
      { title: 'Not video', url: 'https://example.com/article' },
      { title: 'Short', url: 'https://youtu.be/abcdefghijk' },
    ],
    'Watch [a guide](https://www.youtube.com/watch?v=dQw4w9WgXcQ) and [other](https://www.youtube.com/shorts/zzzzzzzzzzz)',
  );
  assert.equal(guides.length, 3);
  assert.equal(guides[0].id, 'dQw4w9WgXcQ');
  assert.equal(guides[0].embedUrl, 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
  assert.equal(guides[1].id, 'abcdefghijk');
  assert.ok(guides.every((guide) => guide.provider === 'YouTube'));
  assert.equal(extractVideoGuides([{ title: 'Only text', url: 'https://example.com' }], 'no links').length, 0);
});

test('the YouTube search link carries the query and language', () => {
  const url = youtubeSearchUrl('Valorant aim guide', 'fa');
  assert.ok(url.startsWith('https://www.youtube.com/results?search_query='));
  assert.ok(url.includes('Valorant%20aim%20guide'));
  assert.ok(url.includes('hl=fa'));
});
