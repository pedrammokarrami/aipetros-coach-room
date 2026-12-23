/**
 * Sports perception pipeline (Mission 07B).
 *
 * Reads the Sports-specific entities from the measured detections, tracks
 * and changes: players, teammates, opponents and the ball; ball and player
 * movement; a possession candidate from box geometry only; and a scoring
 * candidate when the ball moves toward a frame edge. Nothing here claims a
 * possession, a goal or a field line that was not measured: goal zone and
 * field boundary are reported as not visible by the current model, and each
 * candidate keeps its evidence and uncertainty status.
 */
import type {
  SceneChangeEvent,
  SportsSummary,
  TacticalEvent,
  VisionDetection,
  VisionTrack,
} from './types';

function center(box: { x: number; y: number; w: number; h: number }): { x: number; y: number } {
  return { x: box.x + box.w / 2, y: box.y + box.h / 2 };
}

function isBallDetection(detection: VisionDetection): boolean {
  const coco = String(detection.cocoClass || '').toLowerCase();
  return coco === 'sports ball' || detection.className === 'objective';
}

function isPersonGroup(className: string): boolean {
  return className === 'player' || className === 'teammate' || className === 'enemy' || className === 'person';
}

function teamOf(className: string): 'teammate' | 'enemy' | 'unknown' {
  if (className === 'enemy') return 'enemy';
  if (className === 'player' || className === 'teammate') return 'teammate';
  return 'unknown';
}

function reliableForEntities(detection: VisionDetection): boolean {
  if (detection.confirmed === false) return false;
  if (detection.className === 'person') return detection.confidence >= 0.55 && detection.verified;
  return detection.verified || detection.confidence >= 0.55;
}

export function readSportsScene(params: {
  detections: VisionDetection[];
  tracks: VisionTrack[];
  changes: SceneChangeEvent[];
  frameIndex: number;
  timestamp: string;
  currentHealth?: number | null;
  previousHealth?: number | null;
}): SportsSummary {
  const { detections, tracks, frameIndex, timestamp } = params;
  const present = detections.filter((detection) => detection.confirmed !== false);
  const ballDetections = present.filter(isBallDetection);
  const ballDetection = ballDetections
    .slice()
    .sort((a, b) => Number(b.verified) - Number(a.verified) || b.confidence - a.confidence)[0] || null;
  let ballTrack: VisionTrack | null = null;
  if (ballDetection) {
    if (ballDetection.trackId) {
      ballTrack = tracks.find((track) => track.id === ballDetection.trackId) || null;
    }
    if (!ballTrack) {
      ballTrack =
        tracks.find(
          (track) =>
            track.className === 'objective' ||
            (ballDetection.trackId !== null && track.id === ballDetection.trackId),
        ) || null;
    }
  }
  if (!ballTrack) {
    ballTrack = tracks.find((track) => track.className === 'objective') || null;
  }
  const ballVisible = Boolean(ballDetection || ballTrack);
  const ballMoved = Boolean(
    ballTrack && ballTrack.seenFrames >= 2 && ballTrack.displacement >= 0.03,
  );
  const persons = present.filter((detection) => isPersonGroup(detection.className) && reliableForEntities(detection));
  const players = persons.filter((detection) => detection.className === 'player').length;
  const teammates = persons.filter((detection) => detection.className === 'teammate').length;
  const opponents = persons.filter((detection) => detection.className === 'enemy').length;
  const neutral = persons.filter((detection) => detection.className === 'person').length;

  let possession: SportsSummary['possession'] = null;
  let scoringCandidate = false;
  const events: TacticalEvent[] = [];
  const push = (event: Omit<TacticalEvent, 'id' | 'profile' | 'frameIndex' | 'timestamp'>) => {
    events.push({
      id: `evt-${frameIndex}-${event.kind}-${events.length + 1}`,
      profile: 'sports',
      frameIndex,
      timestamp,
      ...event,
    });
  };

  if (ballDetection || ballTrack) {
    const ballBox =
      ballDetection ? ballDetection.box : ballTrack!.frames[ballTrack!.frames.length - 1].box;
    const ballCenter = center(ballBox);
    let nearest: { detection: VisionDetection; distance: number } | null = null;
    for (const person of persons) {
      const personCenter = center(person.box);
      const distance = Math.hypot(personCenter.x - ballCenter.x, personCenter.y - ballCenter.y);
      if (!nearest || distance < nearest.distance) nearest = { detection: person, distance };
    }
    if (nearest && nearest.distance <= 0.4) {
      const team = teamOf(nearest.detection.className);
      const closeness = Math.max(0, 1 - nearest.distance / 0.4);
      if (team !== 'unknown') {
        possession = {
          team,
          candidate: true,
          confidence: Number((0.45 + closeness * 0.4).toFixed(2)),
          evidence: `ball at (${ballCenter.x.toFixed(2)}, ${ballCenter.y.toFixed(2)}) is ${nearest.distance.toFixed(2)} from ${nearest.detection.className} ${nearest.detection.trackId || 'untracked'}; nearest-box geometry only, possession is not proven`,
        };
        push({
          kind: 'possession_candidate',
          subject: `${team} possession candidate`,
          detail: possession.evidence,
          confidence: possession.confidence,
          source: 'tracking',
          status: 'candidate',
          evidence: [
            `ball:${ballDetection ? ballDetection.id : ballTrack ? ballTrack.id : 'none'}`,
            `person:${nearest.detection.trackId || nearest.detection.id}`,
            `distance:${nearest.distance.toFixed(3)}`,
          ],
        });
      }
    }
    if (ballTrack && ballTrack.movement) {
      const dx = ballTrack.movement.dx;
      const dy = ballTrack.movement.dy;
      const speed = ballTrack.movement.speed;
      if (ballMoved) {
        push({
          kind: 'ball_moved',
          subject: `ball ${ballTrack.id}`,
          detail: `measured ball box move dx=${dx} dy=${dy} over ${ballTrack.seenFrames} frames (normalised, no identity claim)`,
          confidence: Number(Math.min(0.95, 0.55 + speed * 5).toFixed(2)),
          source: 'tracking',
          status: 'confirmed',
          evidence: [`track:${ballTrack.id}`, `dx:${dx}`, `dy:${dy}`, `frames:${ballTrack.seenFrames}`],
        });
      }
      // A scoring candidate needs a strong outward move toward a frame edge
      // and the ball already in the outer band; the goal mouth is not visible.
      const lastBox = ballTrack.frames[ballTrack.frames.length - 1].box;
      const nearEdge = lastBox.x <= 0.12 || lastBox.x + lastBox.w >= 0.88;
      if (nearEdge && speed >= 0.03 && ballTrack.seenFrames >= 2) {
        scoringCandidate = true;
        push({
          kind: 'scoring_candidate',
          subject: `ball ${ballTrack.id}`,
          detail: `ball is in the outer band (x=${lastBox.x.toFixed(2)}..${(lastBox.x + lastBox.w).toFixed(2)}) and moved dx=${dx} dy=${dy}; the goal zone is not visible, so this is a geometry-only candidate`,
          confidence: Number(Math.min(0.9, 0.45 + speed * 6).toFixed(2)),
          source: 'tracking',
          status: 'candidate',
          evidence: [`track:${ballTrack.id}`, `speed:${speed}`, 'goalZone:not-visible'],
        });
      }
    }
  }

  for (const track of tracks) {
    if (track.className === 'objective') continue;
    if (!isPersonGroup(track.className)) continue;
    if (track.confirmed === false) continue;
    if (track.seenFrames < 2 || track.displacement < 0.03) continue;
    const kind =
      track.className === 'teammate'
        ? 'teammate_moved'
        : track.className === 'enemy'
          ? 'opponent_moved'
          : track.className === 'player'
            ? 'player_moved'
            : 'person_moved';
    push({
      kind,
      subject: `${track.className} ${track.id}`,
      detail: `measured box move dx=${track.movement?.dx ?? 0} dy=${track.movement?.dy ?? 0} over ${track.seenFrames} frames`,
      confidence: Number(
        Math.min(
          0.95,
          track.movement ? 0.55 + track.movement.speed * 5 : 0.55,
        ).toFixed(2),
      ),
      source: 'tracking',
      status: 'confirmed',
      evidence: [`track:${track.id}`, `seen:${track.seenFrames}`, `displacement:${track.displacement}`],
    });
  }

  void neutral;
  void params.changes;
  void params.currentHealth;
  void params.previousHealth;

  return {
    ballTrackId: ballTrack ? ballTrack.id : null,
    ballVisible,
    ballMoved,
    players,
    teammates,
    opponents,
    possession,
    scoringCandidate,
    goalZone: 'not visible (no goal-frame detector in the current models)',
    fieldBoundary: 'not detected (no field-line / court-boundary model in the current models)',
    events,
  };
}
