import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyOcrText, keywordsOf, objectiveLineOf, ocrDetections } from './signals';
import type { GameRecord, OcrLine } from './types';
import { fallbackRecords } from './game-catalog';

function game(id: string): GameRecord {
  const found = fallbackRecords().find((entry) => entry.id === id);
  assert.ok(found, `the saved reference list should contain ${id}`);
  return found as GameRecord;
}

test('an objective sentence is classified as objective with its own word as evidence', () => {
  const match = classifyOcrText('OBJECTIVE: Defuse the bomb at Site B', game('cs2'), 0.82);
  assert.ok(match);
  assert.equal(match!.kind, 'objective');
  assert.ok(match!.matched.length > 0);
  assert.ok(match!.detail.includes('OCR read'));
  assert.ok(match!.confidence <= 0.96);
});

test('a timer, health and ammo line each carry a real value', () => {
  const timer = classifyOcrText('1:45', game('valorant'), 0.8);
  assert.equal(timer?.kind, 'timer');
  assert.equal(timer?.matched, '1:45');
  const health = classifyOcrText('Health 24', game('valorant'), 0.8);
  assert.equal(health?.kind, 'health');
  const ammo = classifyOcrText('AMMO 30 / 90', game('valorant'), 0.8);
  assert.equal(ammo?.kind, 'ammo');
});

test('unrelated text is not forced into a detection', () => {
  const match = classifyOcrText('Loading', game('valorant'), 0.8);
  assert.equal(match, null);
});

test('OCR lines keep their own relative boxes and never go out of bounds', () => {
  const lines: OcrLine[] = [
    {
      id: 'l1',
      text: 'DEFEND THE POINT',
      confidence: 0.9,
      box: { x: 0.1, y: 0.08, w: 0.3, h: 0.05 },
    },
    {
      id: 'l2',
      text: 'Loading',
      confidence: 0.8,
      box: { x: 0.4, y: 0.4, w: 0.2, h: 0.04 },
    },
  ];
  const detections = ocrDetections(lines, game('valorant'));
  assert.equal(detections.length, 1);
  assert.equal(detections[0].kind, 'objective');
  assert.deepEqual(detections[0].box, lines[0].box);
  assert.equal(detections[0].evidence, 'ocr');
  assert.equal(objectiveLineOf(lines, game('valorant')), 'DEFEND THE POINT');
  assert.deepEqual(keywordsOf(lines, game('valorant')), ['defend']);
});

test('Persian objective words are read too', () => {
  const match = classifyOcrText('هدف: از پایگاه دفاع کن', game('lol'), 0.8);
  assert.equal(match?.kind, 'objective');
});
