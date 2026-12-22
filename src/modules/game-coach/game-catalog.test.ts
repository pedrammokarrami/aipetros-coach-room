import test from 'node:test';
import assert from 'node:assert/strict';
import { fallbackRecords, identifyGame } from './game-catalog';
import { familyForGenre } from './family';

const catalogue = fallbackRecords();

test('a game typed in the message is matched and the matched alias is named', () => {
  const match = identifyGame({
    text: 'How can I improve my aim in Counter-Strike 2?',
    catalogue,
  });
  assert.ok(match.game);
  assert.equal(match.game!.id, 'cs2');
  assert.equal(match.matchedBy, 'text');
  assert.ok(match.confidence >= 0.62);
  assert.ok(match.reason.includes('Counter-Strike 2') || match.reason.includes('matched'));
});

test('an OCR game name matches without any typed game name', () => {
  const match = identifyGame({
    text: 'where is the enemy?',
    ocrText: 'VALORANT  1:39  100',
    catalogue,
  });
  assert.ok(match.game);
  assert.equal(match.game!.id, 'valorant');
  assert.equal(match.matchedBy, 'ocr');
});

test('no name in text or OCR means no game is guessed', () => {
  const match = identifyGame({ text: 'where should I go next?', catalogue });
  assert.equal(match.game, null);
  assert.equal(match.needsConfirmation, true);
  assert.equal(match.confidence, 0);
});

test('an explicit selection is confirmed and never second-guessed by text', () => {
  const selected = catalogue.find((game) => game.id === 'minecraft')!;
  const match = identifyGame({
    text: 'how do I aim better in Valorant?',
    selectedGame: selected,
    catalogue,
  });
  assert.equal(match.game?.id, 'minecraft');
  assert.equal(match.matchedBy, 'selection');
  assert.equal(match.needsConfirmation, false);
  assert.ok(match.confidence > 0.9);
});

test('an unknown custom name stays unverified instead of inventing a catalogue match', () => {
  const match = identifyGame({
    selectedName: 'Some Unlisted Game',
    catalogue,
  });
  assert.equal(match.game, null);
  assert.equal(match.matchedBy, 'none');
  assert.ok(match.reason.includes('unverified'));
});

test('genre families map catalogue genres, including fighting, racing and sports', () => {
  assert.equal(familyForGenre('racing_sim')?.key, 'racing-telemetry');
  assert.equal(familyForGenre('fighting')?.key, 'fighting');
  assert.equal(familyForGenre('sports')?.key, 'sports-broadcast');
  assert.equal(familyForGenre('battle_royale')?.key, 'fps-shooter');
  assert.equal(familyForGenre('unknown-genre'), null);
});
