/**
 * Temporal scene understanding: tracking objects across frames.
 *
 * A single frame is not enough. The tracker keeps a stable id for each
 * detection across consecutive frames (IoU and centre distance association),
 * records movement and relative position changes, and marks a track as
 * disappeared, occluded or exited when the model no longer sees it. Nothing
 * is claimed about identity or behaviour beyond what the boxes and the pixel
 * change measure: a move is a measured box displacement, an occlusion is a
 * missing detection whose last box region changed in the frame.
 */
import type {
  Rect,
  SceneChangeEvent,
  VisionClass,
  VisionDetection,
  VisionTrack,
} from './types';

export const TRACK_IOU_MIN = 0.15;
export const TRACK_CENTER_MAX = 0.16;
export const TRACK_MOVE_MIN = 0.04;
export const REGION_DIFF_OCCLUDED = 0.18;
export const SCENE_CHANGE_DIFF = 0.22;
export const TRACK_MAX_MISSED = 2;

export function rectIou(a: Rect, b: Rect): number {
  const left = Math.max(a.x, b.x);
  const top = Math.max(a.y, b.y);
  const right = Math.min(a.x + a.w, b.x + b.w);
  const bottom = Math.min(a.y + a.h, b.y + b.h);
  if (right <= left || bottom <= top) return 0;
  const intersection = (right - left) * (bottom - top);
  const union = a.w * a.h + b.w * b.h - intersection;
  return union > 0 ? intersection / union : 0;
}

export function rectCenter(rect: Rect): { x: number; y: number } {
  return { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };
}

export function centerDistance(a: Rect, b: Rect): number {
  const ca = rectCenter(a);
  const cb = rectCenter(b);
  return Math.hypot(ca.x - cb.x, ca.y - cb.y);
}

/** Person roles share one detector class; a track can move between roles. */
export function classGroup(className: VisionClass): string {
  if (className === 'player' || className === 'enemy' || className === 'teammate' || className === 'person') {
    return 'person';
  }
  if (className === 'health-item' || className === 'ammo-pickup' || className === 'interactive-object') {
    return 'pickup';
  }
  return className;
}

export function compatibleClasses(a: VisionClass, b: VisionClass): boolean {
  return a === b || classGroup(a) === classGroup(b);
}

/**
 * Mean absolute luminance difference of two RGBA frames, 0 (same) to 1.
 * The sample step keeps it cheap on a 1280×720 frame.
 */
export function frameDifference(
  previous: Uint8ClampedArray | number[],
  current: Uint8ClampedArray | number[],
  step = 24,
): number {
  const length = Math.min(previous.length, current.length);
  if (length < 4) return 0;
  let total = 0;
  let count = 0;
  for (let i = 0; i + 3 < length; i += 4 * step) {
    const lumaPrev = 0.299 * previous[i] + 0.587 * previous[i + 1] + 0.114 * previous[i + 2];
    const lumaCurr = 0.299 * current[i] + 0.587 * current[i + 1] + 0.114 * current[i + 2];
    total += Math.abs(lumaCurr - lumaPrev);
    count += 1;
  }
  return count > 0 ? Math.min(1, total / count / 255) : 0;
}

/**
 * Mean luminance difference inside one normalised box of two RGBA frames.
 * Used to tell a disappeared object (its region changed, so it may be
 * covered) from one that simply stopped being detected (region unchanged).
 */
export function regionDifference(
  previous: Uint8ClampedArray | number[],
  current: Uint8ClampedArray | number[],
  width: number,
  height: number,
  box: Rect,
  step = 4,
): number {
  if (!width || !height || previous.length !== current.length) return 0;
  const x0 = Math.max(0, Math.floor(box.x * width));
  const y0 = Math.max(0, Math.floor(box.y * height));
  const x1 = Math.min(width, Math.ceil((box.x + box.w) * width));
  const y1 = Math.min(height, Math.ceil((box.y + box.h) * height));
  if (x1 <= x0 || y1 <= y0) return 0;
  let total = 0;
  let count = 0;
  for (let y = y0; y < y1; y += step) {
    for (let x = x0; x < x1; x += step) {
      const i = (y * width + x) * 4;
      const lumaPrev = 0.299 * previous[i] + 0.587 * previous[i + 1] + 0.114 * previous[i + 2];
      const lumaCurr = 0.299 * current[i] + 0.587 * current[i + 1] + 0.114 * current[i + 2];
      total += Math.abs(lumaCurr - lumaPrev);
      count += 1;
    }
  }
  return count > 0 ? Math.min(1, total / count / 255) : 0;
}

function nextTrackNumber(tracks: VisionTrack[]): number {
  let max = 0;
  for (const track of tracks) {
    const match = /^trk-(\d+)$/.exec(track.id);
    if (match) max = Math.max(max, Number(match[1]));
  }
  return max + 1;
}

function continuityOf(track: VisionTrack): number {
  const span = Math.max(1, track.lastFrame - track.firstFrame + 1);
  return Number(Math.min(1, track.seenFrames / span).toFixed(3));
}

function movementOf(track: VisionTrack): { dx: number; dy: number; speed: number } | null {
  const first = track.frames[0];
  const last = track.frames[track.frames.length - 1];
  if (!first || !last || track.frames.length < 2) return null;
  const ca = rectCenter(first.box);
  const cb = rectCenter(last.box);
  const dx = Number((cb.x - ca.x).toFixed(4));
  const dy = Number((cb.y - ca.y).toFixed(4));
  const span = Math.max(1, last.frame - first.frame);
  const speed = Number((Math.hypot(dx, dy) / span).toFixed(4));
  return { dx, dy, speed };
}

export interface TrackUpdate {
  tracks: VisionTrack[];
  changes: SceneChangeEvent[];
}

/**
 * Associates the detections of one frame with the tracks of the previous
 * frames. Returns the updated tracks (stable ids), the detections with their
 * trackId filled, and the scene-change events measured on this frame.
 */
export function applyFrameTracking(params: {
  previousTracks: VisionTrack[];
  detections: VisionDetection[];
  frameIndex: number;
  timestamp: string;
  frameDiff: number;
  previousFrameDiff?: number;
  regionDiff?: (box: Rect) => number;
  sceneChangeThreshold?: number;
}): TrackUpdate {
  const {
    previousTracks,
    detections,
    frameIndex,
    timestamp,
    frameDiff,
    regionDiff,
  } = params;
  const sceneThreshold = params.sceneChangeThreshold ?? SCENE_CHANGE_DIFF;
  const tracks: VisionTrack[] = previousTracks.map((track) => ({
    ...track,
    frames: [...track.frames],
  }));
  const changes: SceneChangeEvent[] = [];
  const known = tracks.filter(
    (track) => track.state !== 'exited' && track.missed <= TRACK_MAX_MISSED,
  );

  type Pair = { trackIndex: number; detectionIndex: number; score: number };
  const pairs: Pair[] = [];
  known.forEach((track) => {
    const last = track.frames[track.frames.length - 1];
    if (!last) return;
    detections.forEach((detection, detectionIndex) => {
      if (!compatibleClasses(track.className, detection.className)) return;
      const iou = rectIou(last.box, detection.box);
      const distance = centerDistance(last.box, detection.box);
      if (iou < TRACK_IOU_MIN && distance > TRACK_CENTER_MAX) return;
      const score = iou >= TRACK_IOU_MIN ? 1 + iou : Math.max(0.1, 1 - distance / TRACK_CENTER_MAX);
      pairs.push({
        trackIndex: tracks.findIndex((entry) => entry.id === track.id),
        detectionIndex,
        score,
      });
    });
  });
  pairs.sort((a, b) => b.score - a.score);
  const usedTracks = new Set<number>();
  const usedDetections = new Set<number>();
  const matchedTrackByDetection = new Map<number, number>();

  for (const pair of pairs) {
    if (usedTracks.has(pair.trackIndex) || usedDetections.has(pair.detectionIndex)) continue;
    usedTracks.add(pair.trackIndex);
    usedDetections.add(pair.detectionIndex);
    matchedTrackByDetection.set(pair.detectionIndex, pair.trackIndex);
    const track = tracks[pair.trackIndex];
    const detection = detections[pair.detectionIndex];
    const last = track.frames[track.frames.length - 1];
    track.frames.push({
      frame: frameIndex,
      box: detection.box,
      confidence: detection.confidence,
      timestamp,
    });
    track.lastFrame = frameIndex;
    track.seenFrames += 1;
    track.missed = 0;
    track.state = 'active';
    track.className = detection.className;
    track.continuity = continuityOf(track);
    track.movement = movementOf(track);
    track.displacement = track.movement
      ? Number(Math.hypot(track.movement.dx, track.movement.dy).toFixed(4))
      : 0;
    detection.trackId = track.id;
    detection.verified = detection.verified || track.seenFrames >= 2;
    if (last && last.frame === frameIndex - 1 && track.movement) {
      const stepDx = rectCenter(detection.box).x - rectCenter(last.box).x;
      const stepDy = rectCenter(detection.box).y - rectCenter(last.box).y;
      const stepDistance = Math.hypot(stepDx, stepDy);
      if (stepDistance >= TRACK_MOVE_MIN) {
        changes.push({
          kind: 'moved',
          subject: `${track.className} ${track.id}`,
          detail: `measured box move dx=${stepDx.toFixed(3)} dy=${stepDy.toFixed(3)} (normalised, no identity claim)`,
          confidence: Math.min(detection.confidence, last.confidence),
          timestamp,
          frameIndex,
        });
      }
    }
  }

  for (let index = 0; index < tracks.length; index += 1) {
    const track = tracks[index];
    if (track.state === 'exited' || usedTracks.has(index)) continue;
    const last = track.frames[track.frames.length - 1];
    if (!last) continue;
    track.missed += 1;
    const changed = last.box && regionDiff ? regionDiff(last.box) : 0;
    if (track.missed >= TRACK_MAX_MISSED) {
      track.state = 'exited';
      changes.push({
        kind: 'exited',
        subject: `${track.className} ${track.id}`,
        detail: `not detected for ${track.missed} frames after frame ${last.frame} (left the view or was removed, no identity claim)`,
        confidence: Number(Math.min(0.9, last.confidence).toFixed(2)),
        timestamp,
        frameIndex,
      });
    } else if (changed >= REGION_DIFF_OCCLUDED) {
      track.state = 'occluded';
      changes.push({
        kind: 'occluded',
        subject: `${track.className} ${track.id}`,
        detail: `no detection while its last box region changed (region diff ${changed.toFixed(2)}); it may be covered by another object`,
        confidence: Number(changed.toFixed(2)),
        timestamp,
        frameIndex,
      });
    } else {
      track.state = 'lost';
      changes.push({
        kind: 'disappeared',
        subject: `${track.className} ${track.id}`,
        detail: `no detection on this frame and its last box region is unchanged (region diff ${changed.toFixed(2)})`,
        confidence: Number(Math.min(0.9, last.confidence).toFixed(2)),
        timestamp,
        frameIndex,
      });
    }
    track.continuity = continuityOf(track);
    track.movement = movementOf(track);
  }

  let nextNumber = nextTrackNumber(tracks);
  detections.forEach((detection, index) => {
    if (usedDetections.has(index)) return;
    const id = `trk-${nextNumber}`;
    nextNumber += 1;
    const track: VisionTrack = {
      id,
      className: detection.className,
      firstFrame: frameIndex,
      lastFrame: frameIndex,
      frames: [
        {
          frame: frameIndex,
          box: detection.box,
          confidence: detection.confidence,
          timestamp,
        },
      ],
      state: 'active',
      missed: 0,
      seenFrames: 1,
      continuity: 1,
      displacement: 0,
      movement: null,
    };
    tracks.push(track);
    detection.trackId = id;
    changes.push({
      kind: 'entered',
      subject: `${detection.className} ${id}`,
      detail: `new detection on frame ${frameIndex} (score ${Math.round(detection.confidence * 100)}%, source ${detection.source}:${detection.model})`,
      confidence: detection.confidence,
      timestamp,
      frameIndex,
    });
  });

  if (frameIndex > 0 && frameDiff >= sceneThreshold) {
    changes.push({
      kind: 'environment-change',
      subject: 'scene',
      detail: `frame difference ${frameDiff.toFixed(3)} reaches the ${sceneThreshold} scene-change threshold`,
      confidence: Number(Math.min(1, frameDiff / sceneThreshold).toFixed(2)),
      timestamp,
      frameIndex,
    });
  }

  const kept = tracks.filter(
    (track) =>
      track.state !== 'exited'
        ? true
        : track.lastFrame >= frameIndex - TRACK_MAX_MISSED - 1,
  );
  return { tracks: kept, changes };
}
