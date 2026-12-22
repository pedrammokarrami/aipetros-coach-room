/**
 * Annotations tied to real detections.
 *
 * Every box is one OCR line or one measured pixel region; the optional guide
 * arrow starts at the screen centre and ends on an objective text that OCR
 * actually read. No enemy, door or route is drawn without that evidence.
 */
import type { Annotation, AnnotationKind, Detection, ScreenshotRead } from './types';

export const ANNOTATION_COLORS: Record<AnnotationKind, string> = {
  objective: '#fbbf24',
  minimap: '#34d399',
  health: '#f87171',
  ammo: '#38bdf8',
  timer: '#c084fc',
  score: '#60a5fa',
  hud: '#22d3ee',
  prompt: '#a3e635',
  menu: '#94a3b8',
  candidate: '#38bdf8',
  route: '#fbbf24',
  reference: '#e2e8f0',
};

const LABELS_FA: Record<AnnotationKind, string> = {
  objective: 'متن هدف (OCR)',
  minimap: 'مینی‌مپ احتمالی (پیکسل)',
  health: 'مقدار جان (OCR)',
  ammo: 'مهمات (OCR)',
  timer: 'زمان‌سنج (OCR)',
  score: 'امتیاز (OCR)',
  hud: 'متن HUD (OCR)',
  prompt: 'راهنمای تعامل (OCR)',
  menu: 'متن منو (OCR)',
  candidate: 'ناحیهٔ پرجزئیات (پیکسل)',
  route: 'جهت پیشنهادی به سمت هدف OCR',
  reference: 'مرکز صفحه',
};

export function annotationLabel(kind: AnnotationKind, language: string, fallback: string): string {
  return String(language || '').toLowerCase().startsWith('fa') ? LABELS_FA[kind] || fallback : fallback;
}

function centreOf(box: { x: number; y: number; w: number; h: number }): { x: number; y: number } {
  return { x: Number((box.x + box.w / 2).toFixed(4)), y: Number((box.y + box.h / 2).toFixed(4)) };
}

export function buildAnnotations(read: ScreenshotRead | null, language = 'en'): Annotation[] {
  if (!read || !read.readable || read.detections.length === 0) return [];
  const annotations: Annotation[] = [];
  let number = 1;
  for (const detection of read.detections) {
    if (!detection.box || detection.box.w <= 0 || detection.box.h <= 0) continue;
    annotations.push({
      id: `ann-${number}-${detection.id}`,
      kind: detection.kind,
      number,
      box: detection.box,
      label: annotationLabel(detection.kind, language, detection.label),
      detail: detection.detail,
      confidence: detection.confidence,
      evidence: detection.evidence,
      color: ANNOTATION_COLORS[detection.kind] || ANNOTATION_COLORS.candidate,
      dashed: detection.evidence === 'pixel',
    });
    number += 1;
  }

  // A guide arrow only when an objective text was really read and is separated
  // from the screen centre; the arrow points the eye, it does not claim a path.
  const objective = read.detections.find((detection) => detection.kind === 'objective');
  if (objective && objective.box) {
    const target = centreOf(objective.box);
    const distance = Math.hypot(target.x - 0.5, target.y - 0.5);
    if (distance > 0.16) {
      annotations.push({
        id: `ann-${number}-route`,
        kind: 'route',
        number,
        point: { x: 0.5, y: 0.5 },
        to: target,
        label: annotationLabel('route', language, 'Guide toward the objective read by OCR'),
        detail: `The arrow starts at the screen centre and points to the objective text OCR read ("${objective.text || objective.label}"). It is a direction to look, not a proven walkable path.`,
        confidence: objective.confidence,
        evidence: 'ocr',
        color: ANNOTATION_COLORS.route,
        dashed: true,
      });
    }
  }
  return annotations;
}

export function annotationTypes(read: ScreenshotRead | null): Set<AnnotationKind> {
  return new Set((read?.detections || []).map((detection) => detection.kind));
}

export function evidenceLines(detections: Detection[]): string[] {
  return detections.map(
    (detection) =>
      `${detection.label} [${detection.evidence}, ${Math.round(detection.confidence * 100)}%]`,
  );
}
