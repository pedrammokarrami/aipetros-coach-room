import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzePixels, candidateDetections } from './pixel-analysis';

function makeImage(width: number, height: number, draw: (x: number, y: number) => [number, number, number]) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = (y * width + x) * 4;
      const [r, g, b] = draw(x, y);
      data[index] = r;
      data[index + 1] = g;
      data[index + 2] = b;
      data[index + 3] = 255;
    }
  }
  return data;
}

test('a dark, plain image is read as dark with no invented HUD candidate', () => {
  const width = 64;
  const height = 36;
  const data = makeImage(width, height, () => [8, 10, 14]);
  const report = analyzePixels(data, width, height);
  assert.equal(report.readable, true);
  assert.ok(report.brightness < 0.12);
  assert.equal(report.orientation, 'landscape');
  assert.ok(report.candidateRegions.length <= 1);
  assert.ok(report.facts.some((fact) => /Screen size 64×36/.test(fact)));
});

test('a high-contrast corner panel is measured as a candidate with relative coordinates', () => {
  const width = 120;
  const height = 72;
  const data = makeImage(width, height, (x, y) => {
    if (x >= 4 && x < 28 && y >= 4 && y < 26) {
      return (x + y) % 2 === 0 ? [250, 250, 250] : [0, 0, 0];
    }
    return [12, 16, 24];
  });
  const report = analyzePixels(data, width, height);
  assert.equal(report.readable, true);
  assert.ok(report.candidateRegions.length >= 1, 'a busy corner should be a candidate');
  const corner = report.candidateRegions.find(
    (region) => region.box.x < 0.32 && region.box.y < 0.4,
  );
  assert.ok(corner, 'the candidate sits where the panel was drawn');
  assert.ok(corner!.box.x >= 0 && corner!.box.y >= 0);
  assert.ok(corner!.box.x + corner!.box.w <= 1.001);
  assert.ok(corner!.box.y + corner!.box.h <= 1.001);
  assert.ok(corner!.confidence > 0.3 && corner!.confidence <= 1);
  const detections = candidateDetections(report);
  assert.ok(detections.every((entry) => entry.evidence === 'pixel'));
  assert.ok(detections.every((entry) => entry.detail.includes('edge density')));
});

test('a green outdoor image reports the green share and does not claim a game', () => {
  const width = 80;
  const height = 45;
  const data = makeImage(width, height, () => [40, 150, 50]);
  const report = analyzePixels(data, width, height);
  assert.ok(report.greenShare > 0.22);
  assert.ok(report.facts.some((fact) => /green share/i.test(fact)));
  assert.equal('game' in report, false);
});
