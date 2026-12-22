/**
 * Pixel reading of a screenshot: light, colour and high-detail HUD candidates.
 *
 * Every candidate region here is measured from the pixels (edge density and
 * saturation on a cell grid). It is called a *candidate* on purpose: a busy
 * texture can look like a HUD panel, so the coach never presents it as a
 * proven enemy, door or objective.
 */
import type { Detection, Rect } from './types';

export interface CandidateRegion {
  box: Rect;
  score: number;
  edgeDensity: number;
  meanSaturation: number;
  meanLuminance: number;
  label: string;
  detail: string;
  confidence: number;
}

export interface PixelReport {
  brightness: number;
  saturation: number;
  contrast: number;
  greenShare: number;
  edgeMean: number;
  orientation: 'landscape' | 'portrait' | 'square';
  aspect: number;
  candidateRegions: CandidateRegion[];
  colors: Array<{ r: number; g: number; b: number; share: number }>;
  facts: string[];
  readable: boolean;
}

const MAX_SAMPLES = 240;

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function hueOf(r: number, g: number, b: number): number {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  if (delta === 0) return 0;
  let hue = 0;
  if (max === r) hue = ((g - b) / delta) % 6;
  else if (max === g) hue = (b - r) / delta + 2;
  else hue = (r - g) / delta + 4;
  hue *= 60;
  return hue < 0 ? hue + 360 : hue;
}

function regionLabel(box: Rect): { label: string; detail: string } {
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  const corner = (box.x < 0.24 || box.x + box.w > 0.76) && (box.y < 0.26 || box.y + box.h > 0.74);
  const edge = box.x < 0.08 || box.y < 0.08 || box.x + box.w > 0.92 || box.y + box.h > 0.92;
  const nearSquare = box.w > 0 && box.h > 0 && Math.max(box.w * 1.0, box.h * 0.5625) / Math.min(box.w * 1.0, box.h * 0.5625) < 1.8;
  if (corner && nearSquare && box.w <= 0.36 && box.h <= 0.42) {
    return {
      label: 'Possible mini-map (candidate)',
      detail: 'A compact high-detail panel sits in a corner; this is where a mini-map or radar often lives, but the pixels alone do not prove it.',
    };
  }
  if (corner) {
    return {
      label: 'Corner HUD panel (candidate)',
      detail: 'High edge density in a corner; HUD counters and status panels often sit here.',
    };
  }
  if (edge && (box.w > 0.35 || box.h > 0.55)) {
    return {
      label: 'Edge bar (candidate)',
      detail: 'A long high-detail strip along the edge of the screen; HUD bars and counters often sit here.',
    };
  }
  if (cy > 0.68) {
    return {
      label: 'Bottom HUD area (candidate)',
      detail: 'High detail near the bottom of the screen; status or inventory panels often sit here.',
    };
  }
  if (cy < 0.32) {
    return {
      label: 'Top HUD area (candidate)',
      detail: 'High detail near the top of the screen; compasses, timers and objective lines often sit here.',
    };
  }
  if (Math.abs(cx - 0.5) < 0.14 && Math.abs(cy - 0.5) < 0.14) {
    return {
      label: 'Centre detail (candidate)',
      detail: 'High detail around the centre of the screen; a reticle, interaction prompt or target can sit here.',
    };
  }
  return {
    label: 'High-detail region (candidate)',
    detail: 'A region whose pixels carry more edges than the rest of the image.',
  };
}

export function analyzePixels(
  data: Uint8ClampedArray | number[],
  width: number,
  height: number,
): PixelReport {
  const totalPixels = Math.max(0, Math.floor(width * height));
  const stride = Math.max(1, Math.ceil(Math.sqrt(totalPixels / (MAX_SAMPLES * MAX_SAMPLES))));
  const cols = width >= height ? 12 : 8;
  const rows = width >= height ? 8 : 12;
  const cells = Array.from({ length: cols * rows }, () => ({
    count: 0,
    lumSum: 0,
    lumSq: 0,
    satSum: 0,
    edgeSum: 0,
    r: 0,
    g: 0,
    b: 0,
  }));
  const buckets = new Map<number, { r: number; g: number; b: number; count: number }>();
  let total = 0;
  let lumSum = 0;
  let lumSq = 0;
  let satSum = 0;
  let greenSum = 0;
  let edgeTotal = 0;
  let edgeSamples = 0;

  const lumAt = (x: number, y: number): number => {
    const index = (y * width + x) * 4;
    return (0.2126 * data[index] + 0.7152 * data[index + 1] + 0.0722 * data[index + 2]) / 255;
  };

  for (let y = 0; y < height; y += stride) {
    for (let x = 0; x < width; x += stride) {
      const index = (y * width + x) * 4;
      const r = data[index];
      const g = data[index + 1];
      const b = data[index + 2];
      const alpha = data[index + 3];
      if (alpha < 64) continue;
      const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const sat = max === 0 ? 0 : (max - min) / max;
      const hue = hueOf(r, g, b);
      const isGreen = hue >= 68 && hue <= 172 && sat > 0.18 && lum > 0.06 && lum < 0.85;
      const left = x > 0 ? lumAt(x - 1, y) : lum;
      const up = y > 0 ? lumAt(x, y - 1) : lum;
      const edge = clamp01((Math.abs(lum - left) + Math.abs(lum - up)) * 2.6);
      const col = Math.min(cols - 1, Math.floor((x / width) * cols));
      const row = Math.min(rows - 1, Math.floor((y / height) * rows));
      const cell = cells[row * cols + col];
      cell.count += 1;
      cell.lumSum += lum;
      cell.lumSq += lum * lum;
      cell.satSum += sat;
      cell.edgeSum += edge;
      cell.r += r;
      cell.g += g;
      cell.b += b;
      total += 1;
      lumSum += lum;
      lumSq += lum * lum;
      satSum += sat;
      if (isGreen) greenSum += 1;
      edgeTotal += edge;
      edgeSamples += 1;
      const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
      const bucket = buckets.get(key);
      if (bucket) {
        bucket.r += r;
        bucket.g += g;
        bucket.b += b;
        bucket.count += 1;
      } else {
        buckets.set(key, { r, g, b, count: 1 });
      }
    }
  }

  const brightness = total ? clamp01(lumSum / total) : 0;
  const variance = total ? Math.max(0, lumSq / total - brightness * brightness) : 0;
  const contrast = clamp01(Math.sqrt(variance) * 3.2);
  const saturation = total ? clamp01(satSum / total) : 0;
  const greenShare = total ? clamp01(greenSum / total) : 0;
  const edgeMean = edgeSamples ? clamp01(edgeTotal / edgeSamples) : 0;
  const aspect = width > 0 && height > 0 ? width / height : 0;
  const orientation = aspect > 1.12 ? 'landscape' : aspect > 0 && aspect < 0.89 ? 'portrait' : 'square';

  const edges = cells.map((cell) => (cell.count ? cell.edgeSum / cell.count : 0));
  const meanEdge = edges.reduce((sum, value) => sum + value, 0) / Math.max(1, edges.length);
  const edgeVar =
    edges.reduce((sum, value) => sum + (value - meanEdge) * (value - meanEdge), 0) /
    Math.max(1, edges.length);
  const edgeStd = Math.sqrt(edgeVar);
  const threshold = Math.max(0.035, meanEdge + Math.max(0.018, edgeStd * 0.55));
  const active = edges.map((value, index) => value >= threshold && cells[index].count > 0);
  const visited = new Set<number>();
  const components: Array<{ col0: number; row0: number; col1: number; row1: number; score: number; edge: number; sat: number; lum: number; weight: number }> = [];

  for (let index = 0; index < cells.length; index += 1) {
    if (!active[index] || visited.has(index)) continue;
    const queue = [index];
    visited.add(index);
    let col0 = cols;
    let row0 = rows;
    let col1 = 0;
    let row1 = 0;
    let score = 0;
    let edgeSum = 0;
    let satSumCell = 0;
    let lumSumCell = 0;
    let weight = 0;
    while (queue.length) {
      const current = queue.pop() as number;
      const col = current % cols;
      const row = Math.floor(current / cols);
      const cell = cells[current];
      const edge = cell.count ? cell.edgeSum / cell.count : 0;
      col0 = Math.min(col0, col);
      row0 = Math.min(row0, row);
      col1 = Math.max(col1, col);
      row1 = Math.max(row1, row);
      score = Math.max(score, edge / Math.max(0.001, threshold));
      edgeSum += edge;
      satSumCell += cell.count ? cell.satSum / cell.count : 0;
      lumSumCell += cell.count ? cell.lumSum / cell.count : 0;
      weight += 1;
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nc = col + dc;
        const nr = row + dr;
        if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
        const next = nr * cols + nc;
        if (active[next] && !visited.has(next)) {
          visited.add(next);
          queue.push(next);
        }
      }
    }
    if (weight < 1) continue;
    components.push({
      col0,
      row0,
      col1,
      row1,
      score,
      edge: edgeSum / weight,
      sat: satSumCell / weight,
      lum: lumSumCell / weight,
      weight,
    });
  }

  // A huge component usually means the whole scene is busy, not a HUD panel.
  const maxCells = Math.max(2, Math.round(cols * rows * 0.34));
  const candidateRegions: CandidateRegion[] = components
    .filter((component) => {
      const size = (component.col1 - component.col0 + 1) * (component.row1 - component.row0 + 1);
      return size <= maxCells;
    })
    .sort((a, b) => b.score - a.score || b.weight - a.weight)
    .slice(0, 6)
    .map((component, index) => {
      const box: Rect = {
        x: Number((component.col0 / cols).toFixed(4)),
        y: Number((component.row0 / rows).toFixed(4)),
        w: Number(((component.col1 - component.col0 + 1) / cols).toFixed(4)),
        h: Number(((component.row1 - component.row0 + 1) / rows).toFixed(4)),
      };
      const labelInfo = regionLabel(box);
      const confidence = clamp01(0.28 + Math.min(0.5, component.score * 0.18) + Math.min(0.16, component.edge * 1.4));
      return {
        box,
        score: component.score,
        edgeDensity: component.edge,
        meanSaturation: component.sat,
        meanLuminance: component.lum,
        label: labelInfo.label,
        detail: `${labelInfo.detail} Measured edge density ${component.edge.toFixed(2)} across ${component.weight} grid cell${component.weight === 1 ? '' : 's'} (region ${index + 1}).`,
        confidence: Number(confidence.toFixed(2)),
      };
    });

  const colors = Array.from(buckets.values())
    .map((bucket) => ({
      r: Math.round(bucket.r / bucket.count),
      g: Math.round(bucket.g / bucket.count),
      b: Math.round(bucket.b / bucket.count),
      share: bucket.count / Math.max(1, total),
    }))
    .sort((a, b) => b.share - a.share)
    .slice(0, 6);

  const facts: string[] = [];
  if (width > 0 && height > 0) {
    facts.push(`Screen size ${width}×${height} (${orientation}, aspect ${aspect.toFixed(2)}).`);
  }
  if (total > 0) {
    facts.push(
      `Light level ${(brightness * 100).toFixed(0)}% (${brightness < 0.28 ? 'dark scene' : brightness > 0.68 ? 'bright scene' : 'mixed light'}), saturation ${(saturation * 100).toFixed(0)}%, contrast ${(contrast * 100).toFixed(0)}%.`,
    );
    if (greenShare > 0.22) facts.push('A large green share is visible (field, outdoor arena or foliage).');
    if (candidateRegions.length > 0) {
      facts.push(`${candidateRegions.length} high-detail HUD candidate region${candidateRegions.length === 1 ? '' : 's'} found by pixel edges.`);
    } else {
      facts.push('No strong high-detail HUD candidate region stood out in the pixels.');
    }
  }

  return {
    brightness,
    saturation,
    contrast,
    greenShare,
    edgeMean,
    orientation,
    aspect,
    candidateRegions,
    colors,
    facts,
    readable: total > 0,
  };
}

export function candidateDetections(report: PixelReport): Detection[] {
  return report.candidateRegions.map((region, index) => ({
    id: `pixel-${index + 1}`,
    kind: /mini-map/i.test(region.label) ? 'minimap' : 'candidate',
    box: region.box,
    label: region.label,
    detail: region.detail,
    confidence: region.confidence,
    evidence: 'pixel',
    score: region.score,
  }));
}
