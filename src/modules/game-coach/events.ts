/**
 * Tactical event recognition (Mission 07B).
 *
 * Turns measured detections, tracks, temporal changes, OCR lines and HUD
 * metrics into events per genre profile. Every event carries its frame and
 * timestamp, confidence, supporting visual evidence, detection source and
 * the uncertainty status (`confirmed` for a measured reading, `candidate`
 * for an interpretation such as possession, an overtake, a threat, damage, an
 * attack or scoring). Nothing inferred is reported as confirmed fact.
 */
import type {
  GenreProfileKey,
  SceneChangeEvent,
  SportsSummary,
  TacticalEvent,
  VisionDetection,
  VisionTrack,
} from './types';

interface OcrInput {
  text: string;
  confidence: number;
}

interface MetricsInput {
  health?: number | null;
  ammo?: number | null;
  reserve?: number | null;
  fuel?: number | null;
  gold?: number | null;
  level?: number | null;
}

export interface EventBuildInput {
  profile: GenreProfileKey;
  detections: VisionDetection[];
  tracks: VisionTrack[];
  changes: SceneChangeEvent[];
  frameIndex: number;
  timestamp: string;
  ocrLines?: OcrInput[];
  metrics?: MetricsInput | null;
  previousMetrics?: MetricsInput | null;
  sports?: SportsSummary | null;
  sportsEnabled?: boolean;
}

function clampConfidence(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Number(Math.max(0, Math.min(1, value)).toFixed(2));
}

function boxCenter(box: { x: number; y: number; w: number; h: number }): { x: number; y: number } {
  return { x: box.x + box.w / 2, y: box.y + box.h / 2 };
}

function trackBoxAt(track: VisionTrack, frame: number): { x: number; y: number; w: number; h: number } | null {
  const entry = [...track.frames].reverse().find((item) => item.frame <= frame);
  return entry ? entry.box : null;
}

function isPersonGroup(className: string): boolean {
  return className === 'player' || className === 'teammate' || className === 'enemy' || className === 'person';
}

function teamKey(className: string): 'teammate' | 'enemy' | 'unknown' {
  if (className === 'enemy') return 'enemy';
  if (className === 'player' || className === 'teammate') return 'teammate';
  return 'unknown';
}

export function buildTacticalEvents(input: EventBuildInput): TacticalEvent[] {
  const { profile, detections, tracks, changes, frameIndex, timestamp } = input;
  const events: TacticalEvent[] = [];
  const push = (event: Omit<TacticalEvent, 'id' | 'profile' | 'frameIndex' | 'timestamp'>) => {
    events.push({
      id: `evt-${frameIndex}-${event.kind}-${events.length + 1}`,
      profile,
      frameIndex,
      timestamp,
      ...event,
      confidence: clampConfidence(event.confidence),
    });
  };
  const present = detections.filter((detection) => detection.confirmed !== false);
  const ocrLines = (input.ocrLines || []).filter((line) => line && line.text);
  const metrics = input.metrics || null;
  const previousMetrics = input.previousMetrics || null;

  for (const change of changes) {
    if (change.kind !== 'environment-change') continue;
    push({
      kind: 'scene_transition',
      subject: 'scene',
      detail: change.detail,
      confidence: change.confidence,
      source: 'temporal',
      status: 'confirmed',
      evidence: [`frameDiff:${change.detail}`, `frame:${change.frameIndex}`],
    });
  }

  if (profile === 'sports') {
    for (const event of input.sports ? input.sports.events : []) {
      events.push({ ...event, profile: 'sports', frameIndex, timestamp });
    }
    return events;
  }

  if (profile === 'racing') {
    const vehicles = tracks.filter(
      (track) =>
        track.className === 'vehicle' &&
        track.confirmed !== false &&
        track.seenFrames >= 2 &&
        track.displacement >= 0.03,
    );
    for (const track of vehicles) {
      push({
        kind: 'vehicle_moved',
        subject: `vehicle ${track.id}`,
        detail: `measured vehicle box move dx=${track.movement?.dx ?? 0} dy=${track.movement?.dy ?? 0} over ${track.seenFrames} frames`,
        confidence: Math.min(0.95, 0.55 + (track.movement?.speed ?? 0) * 5),
        source: 'tracking',
        status: 'confirmed',
        evidence: [`track:${track.id}`, `seen:${track.seenFrames}`, `displacement:${track.displacement}`],
      });
    }
    const activeVehicles = tracks.filter(
      (track) =>
        track.className === 'vehicle' &&
        track.confirmed !== false &&
        track.lastFrame === frameIndex,
    );
    for (let i = 0; i < activeVehicles.length; i += 1) {
      for (let j = i + 1; j < activeVehicles.length; j += 1) {
        const a = activeVehicles[i];
        const b = activeVehicles[j];
        const aPrev = trackBoxAt(a, frameIndex - 1);
        const bPrev = trackBoxAt(b, frameIndex - 1);
        const aNow = trackBoxAt(a, frameIndex);
        const bNow = trackBoxAt(b, frameIndex);
        if (!aPrev || !bPrev || !aNow || !bNow) continue;
        if (!a.frames.some((f) => f.frame === frameIndex - 1)) continue;
        if (!b.frames.some((f) => f.frame === frameIndex - 1)) continue;
        const before = boxCenter(aPrev).x - boxCenter(bPrev).x;
        const after = boxCenter(aNow).x - boxCenter(bNow).x;
        if (before === 0 || after === 0 || before * after > 0) continue;
        const detail = `measured centre order changed: ${a.id} was ${before < 0 ? 'left' : 'right'} of ${b.id} on frame ${frameIndex - 1} and is ${after < 0 ? 'left' : 'right'} on frame ${frameIndex} (box centres, no identity claim)`;
        push({
          kind: 'relative_position_change',
          subject: `${a.id} / ${b.id}`,
          detail,
          confidence: 0.8,
          source: 'tracking',
          status: 'confirmed',
          evidence: [`track:${a.id}`, `track:${b.id}`, `before:${before.toFixed(3)}`, `after:${after.toFixed(3)}`],
        });
        push({
          kind: 'overtake_candidate',
          subject: `${a.id} / ${b.id}`,
          detail: `${detail}; overtaking is a geometry-only candidate, intent and cause are not claimed`,
          confidence: 0.6,
          source: 'tracking',
          status: 'candidate',
          evidence: [`track:${a.id}`, `track:${b.id}`, 'orderChange:true'],
        });
      }
    }
    for (const line of ocrLines) {
      const lap = line.text.match(/lap\s*(\d+)\s*\/\s*(\d+)/i);
      if (lap) {
        push({
          kind: 'lap_progress',
          subject: `lap ${lap[1]}/${lap[2]}`,
          detail: `HUD line "${line.text}" read by OCR`,
          confidence: line.confidence,
          source: 'ocr',
          status: 'confirmed',
          evidence: [`ocr:${line.text}`, `lap:${lap[1]}`, `total:${lap[2]}`],
        });
      }
      const fuel = line.text.match(/fuel\s*(\d+)\s*%/i);
      if (fuel) {
        const value = Number(fuel[1]);
        push({
          kind: 'fuel_read',
          subject: `fuel ${value}%`,
          detail: `HUD line "${line.text}" read by OCR`,
          confidence: line.confidence,
          source: 'ocr',
          status: 'confirmed',
          evidence: [`ocr:${line.text}`, `fuel:${value}`],
        });
        if (value <= 25) {
          push({
            kind: 'fuel_low',
            subject: `fuel ${value}%`,
            detail: `HUD fuel read as ${value}%; low-fuel risk is a candidate from the measured value only`,
            confidence: 0.7,
            source: 'ocr',
            status: 'candidate',
            evidence: [`ocr:${line.text}`, `fuel:${value}`],
          });
        }
      }
    }
    return events;
  }

  if (profile === 'fps') {
    const enemies = present.filter((detection) => detection.className === 'enemy');
    for (const enemy of enemies) {
      if (enemy.box.h >= 0.32) {
        push({
          kind: 'enemy_close',
          subject: `enemy ${enemy.trackId || enemy.id}`,
          detail: `enemy box height ${Math.round(enemy.box.h * 100)}% of the frame (confidence ${Math.round(enemy.confidence * 100)}%, source ${enemy.model})`,
          confidence: enemy.confidence,
          source: 'model',
          status: 'confirmed',
          evidence: [`det:${enemy.id}`, `boxH:${enemy.box.h}`, `track:${enemy.trackId || 'none'}`],
        });
      }
      const c = boxCenter(enemy.box);
      const distance = Math.hypot(c.x - 0.5, c.y - 0.5);
      if (distance <= 0.35) {
        push({
          kind: 'threat_candidate',
          subject: `enemy ${enemy.trackId || enemy.id}`,
          detail: `enemy box centre is ${distance.toFixed(2)} from the frame centre; the crosshair was not detected, so frame centre is a reference only`,
          confidence: 0.4 + (1 - distance / 0.35) * 0.4,
          source: 'model',
          status: 'candidate',
          evidence: [`det:${enemy.id}`, `centreDistance:${distance.toFixed(3)}`, 'crosshair:not-detected'],
        });
      }
    }
    for (const change of changes) {
      if (!/enemy/i.test(change.subject)) continue;
      if (change.kind === 'entered') {
        push({
          kind: 'enemy_appeared',
          subject: change.subject,
          detail: change.detail,
          confidence: change.confidence,
          source: 'temporal',
          status: 'confirmed',
          evidence: [`change:${change.kind}`, `frame:${change.frameIndex}`],
        });
      } else if (change.kind === 'exited' || change.kind === 'disappeared' || change.kind === 'occluded') {
        push({
          kind: 'enemy_exited',
          subject: change.subject,
          detail: change.detail,
          confidence: change.confidence,
          source: 'temporal',
          status: 'confirmed',
          evidence: [`change:${change.kind}`, `frame:${change.frameIndex}`],
        });
      }
    }
    for (const weapon of present.filter((detection) => detection.className === 'weapon')) {
      push({
        kind: 'weapon_visible',
        subject: `weapon ${weapon.cocoClass}`,
        detail: `weapon-class object detected (${weapon.cocoClass}, confidence ${Math.round(weapon.confidence * 100)}%)`,
        confidence: weapon.confidence,
        source: 'model',
        status: 'confirmed',
        evidence: [`det:${weapon.id}`, `coco:${weapon.cocoClass}`],
      });
    }
    if (
      previousMetrics &&
      typeof previousMetrics.health === 'number' &&
      typeof metrics?.health === 'number' &&
      metrics.health < previousMetrics.health
    ) {
      const delta = metrics.health - previousMetrics.health;
      push({
        kind: 'damage_candidate',
        subject: 'player health',
        detail: `HUD health read as ${previousMetrics.health} → ${metrics.health} (${delta}); the cause (damage) is a candidate from the HUD change only`,
        confidence: 0.75,
        source: 'ocr',
        status: 'candidate',
        evidence: [`health:${previousMetrics.health}->${metrics.health}`, 'cause:not-claimed'],
      });
      const exited = changes.find(
        (change) =>
          /enemy/i.test(change.subject) &&
          (change.kind === 'exited' || change.kind === 'occluded' || change.kind === 'disappeared'),
      );
      if (exited) {
        push({
          kind: 'elimination_candidate',
          subject: exited.subject,
          detail: `HUD health dropped ${previousMetrics.health} → ${metrics.health} while ${exited.subject} left the view (${exited.kind}); elimination is a candidate only`,
          confidence: 0.55,
          source: 'temporal',
          status: 'candidate',
          evidence: [`change:${exited.kind}`, `health:${previousMetrics.health}->${metrics.health}`],
        });
      }
    }
    if (typeof metrics?.ammo === 'number' && metrics.ammo <= 5) {
      push({
        kind: 'hud_ammo_low',
        subject: `ammo ${metrics.ammo}${typeof metrics.reserve === 'number' ? ` / ${metrics.reserve}` : ''}`,
        detail: `HUD ammo read as ${metrics.ammo}; a reload need is inferred from the measured value`,
        confidence: 0.7,
        source: 'ocr',
        status: 'candidate',
        evidence: [`ammo:${metrics.ammo}`],
      });
    }
    return events;
  }

  if (profile === 'moba' || profile === 'strategy') {
    for (const track of tracks) {
      if (!isPersonGroup(track.className)) continue;
      if (track.confirmed === false) continue;
      if (track.seenFrames < 2 || track.displacement < 0.03) continue;
      push({
        kind: track.className === 'enemy' ? 'enemy_unit_moved' : 'unit_moved',
        subject: `${track.className} ${track.id}`,
        detail: `measured box move dx=${track.movement?.dx ?? 0} dy=${track.movement?.dy ?? 0} over ${track.seenFrames} frames`,
        confidence: Math.min(0.95, 0.55 + (track.movement?.speed ?? 0) * 5),
        source: 'tracking',
        status: 'confirmed',
        evidence: [`track:${track.id}`, `seen:${track.seenFrames}`],
      });
    }
    const activeUnits = tracks.filter(
      (track) =>
        isPersonGroup(track.className) &&
        track.confirmed !== false &&
        track.lastFrame === frameIndex &&
        track.frames.some((frame) => frame.frame === frameIndex),
    );
    for (let i = 0; i < activeUnits.length; i += 1) {
      for (let j = i + 1; j < activeUnits.length; j += 1) {
        const a = activeUnits[i];
        const b = activeUnits[j];
        const teamA = teamKey(a.className);
        const teamB = teamKey(b.className);
        if (teamA === 'unknown' || teamA !== teamB) continue;
        const boxA = trackBoxAt(a, frameIndex);
        const boxB = trackBoxAt(b, frameIndex);
        if (!boxA || !boxB) continue;
        const ca = boxCenter(boxA);
        const cb = boxCenter(boxB);
        const distance = Math.hypot(ca.x - cb.x, ca.y - cb.y);
        if (distance > 0.25) continue;
        push({
          kind: 'team_group_candidate',
          subject: `${teamA} group`,
          detail: `${a.className} ${a.id} and ${b.className} ${b.id} are ${distance.toFixed(2)} apart; grouping is a geometry-only candidate`,
          confidence: 0.5 + (1 - distance / 0.25) * 0.3,
          source: 'tracking',
          status: 'candidate',
          evidence: [`track:${a.id}`, `track:${b.id}`, `distance:${distance.toFixed(3)}`],
        });
      }
    }
    for (const objective of present.filter((detection) => detection.className === 'objective')) {
      push({
        kind: 'objective_visible',
        subject: `objective ${objective.cocoClass}`,
        detail: `objective-class object detected by vision (${objective.cocoClass}, confidence ${Math.round(objective.confidence * 100)}%)`,
        confidence: objective.confidence,
        source: 'model',
        status: 'confirmed',
        evidence: [`det:${objective.id}`, `track:${objective.trackId || 'none'}`],
      });
    }
    for (const line of ocrLines) {
      const gold = line.text.match(/\bgold\s*[:=\-]?\s*(\d+)/i);
      if (gold) {
        push({
          kind: 'resource_read',
          subject: `gold ${gold[1]}`,
          detail: `HUD line "${line.text}" read by OCR`,
          confidence: line.confidence,
          source: 'ocr',
          status: 'confirmed',
          evidence: [`ocr:${line.text}`, `gold:${gold[1]}`],
        });
      }
      const level = line.text.match(/\blevel\s*[:=\-]?\s*(\d+)/i);
      if (level) {
        push({
          kind: 'level_read',
          subject: `level ${level[1]}`,
          detail: `HUD line "${line.text}" read by OCR`,
          confidence: line.confidence,
          source: 'ocr',
          status: 'confirmed',
          evidence: [`ocr:${line.text}`, `level:${level[1]}`],
        });
      }
    }
    if (typeof metrics?.health === 'number') {
      push({
        kind: 'health_value_read',
        subject: `health ${metrics.health}`,
        detail: `HUD health value read as ${metrics.health} by OCR; no health-bar detector is present, so no bar-to-unit association is claimed`,
        confidence: 0.75,
        source: 'ocr',
        status: 'confirmed',
        evidence: [`health:${metrics.health}`, 'healthBar:not-detected'],
      });
    }
    return events;
  }

  // third-person-action, platformer, fighting
  for (const track of tracks) {
    if (!isPersonGroup(track.className)) continue;
    if (track.confirmed === false) continue;
    if (track.seenFrames < 2 || track.displacement < 0.03) continue;
    push({
      kind: track.className === 'player' ? 'character_moved' : 'opponent_or_ally_moved',
      subject: `${track.className} ${track.id}`,
      detail: `measured box move dx=${track.movement?.dx ?? 0} dy=${track.movement?.dy ?? 0} over ${track.seenFrames} frames`,
      confidence: Math.min(0.95, 0.55 + (track.movement?.speed ?? 0) * 5),
      source: 'tracking',
      status: 'confirmed',
      evidence: [`track:${track.id}`, `seen:${track.seenFrames}`],
    });
  }
  for (const detection of present.filter((d) => d.className === 'enemy')) {
    if (detection.box.h < 0.32) continue;
    push({
      kind: 'opponent_close',
      subject: `enemy ${detection.trackId || detection.id}`,
      detail: `enemy box height ${Math.round(detection.box.h * 100)}% of the frame (confidence ${Math.round(detection.confidence * 100)}%)`,
      confidence: detection.confidence,
      source: 'model',
      status: 'confirmed',
      evidence: [`det:${detection.id}`, `boxH:${detection.box.h}`],
    });
  }
  if (
    previousMetrics &&
    typeof previousMetrics.health === 'number' &&
    typeof metrics?.health === 'number' &&
    previousMetrics.health !== metrics.health
  ) {
    const delta = metrics.health - previousMetrics.health;
    push({
      kind: 'health_changed',
      subject: 'player health',
      detail: `HUD health read as ${previousMetrics.health} → ${metrics.health} (${delta > 0 ? '+' : ''}${delta}) by OCR`,
      confidence: 0.75,
      source: 'ocr',
      status: 'confirmed',
      evidence: [`health:${previousMetrics.health}->${metrics.health}`, `delta:${delta}`],
    });
    if (metrics.health < previousMetrics.health) {
      push({
        kind: 'damage_candidate',
        subject: 'player health',
        detail: `HUD health dropped ${previousMetrics.health} → ${metrics.health}; the cause is a candidate from the measured change only`,
        confidence: 0.6,
        source: 'ocr',
        status: 'candidate',
        evidence: [`health:${previousMetrics.health}->${metrics.health}`, 'cause:not-claimed'],
      });
    }
  }
  const playerTrack = tracks.find(
    (track) =>
      (track.className === 'player' || track.className === 'person') &&
      track.lastFrame === frameIndex &&
      track.frames.some((frame) => frame.frame === frameIndex - 1) &&
      track.frames.some((frame) => frame.frame === frameIndex),
  );
  const enemyTrack = tracks.find(
    (track) =>
      track.className === 'enemy' &&
      track.lastFrame === frameIndex &&
      track.frames.some((frame) => frame.frame === frameIndex - 1) &&
      track.frames.some((frame) => frame.frame === frameIndex),
  );
  if (playerTrack && enemyTrack) {
    const pPrev = trackBoxAt(playerTrack, frameIndex - 1);
    const pNow = trackBoxAt(playerTrack, frameIndex);
    const ePrev = trackBoxAt(enemyTrack, frameIndex - 1);
    const eNow = trackBoxAt(enemyTrack, frameIndex);
    if (pPrev && pNow && ePrev && eNow) {
      const pc = boxCenter(pPrev);
      const pn = boxCenter(pNow);
      const ec = boxCenter(ePrev);
      const en = boxCenter(eNow);
      const before = Math.hypot(ec.x - pc.x, ec.y - pc.y);
      const after = Math.hypot(en.x - pn.x, en.y - pn.y);
      const step = Math.hypot(pn.x - pc.x, pn.y - pc.y);
      if (step >= 0.03 && after + 0.01 < before && after <= 0.3) {
        push({
          kind: 'attack_candidate',
          subject: `${playerTrack.id} / ${enemyTrack.id}`,
          detail: `player box moved ${step.toFixed(3)} toward the opponent (distance ${before.toFixed(2)} → ${after.toFixed(2)}); attack is a geometry-only candidate`,
          confidence: 0.5 + (1 - after / 0.3) * 0.3,
          source: 'tracking',
          status: 'candidate',
          evidence: [`track:${playerTrack.id}`, `track:${enemyTrack.id}`, `distance:${before.toFixed(3)}->${after.toFixed(3)}`],
        });
      }
    }
  }
  if (profile === 'fighting' || profile === 'platformer') {
    for (const line of ocrLines) {
      const round = line.text.match(/\bround\s*(\d+)/i);
      if (round) {
        push({
          kind: 'round_read',
          subject: `round ${round[1]}`,
          detail: `HUD line "${line.text}" read by OCR`,
          confidence: line.confidence,
          source: 'ocr',
          status: 'confirmed',
          evidence: [`ocr:${line.text}`, `round:${round[1]}`],
        });
      }
      const superMeter = line.text.match(/super\s*meter\s*[:=\-]?\s*(\d+)/i);
      if (superMeter) {
        push({
          kind: 'super_meter_read',
          subject: `super meter ${superMeter[1]}`,
          detail: `HUD line "${line.text}" read by OCR`,
          confidence: line.confidence,
          source: 'ocr',
          status: 'confirmed',
          evidence: [`ocr:${line.text}`, `meter:${superMeter[1]}`],
        });
      }
      const lives = line.text.match(/\blives?\s*[:=\-]?\s*(\d+)/i);
      if (lives) {
        push({
          kind: 'lives_read',
          subject: `lives ${lives[1]}`,
          detail: `HUD line "${line.text}" read by OCR`,
          confidence: line.confidence,
          source: 'ocr',
          status: 'confirmed',
          evidence: [`ocr:${line.text}`, `lives:${lives[1]}`],
        });
      }
      const coins = line.text.match(/\bcoins?\s*[:=\-]?\s*(\d+)/i);
      if (coins) {
        push({
          kind: 'coins_read',
          subject: `coins ${coins[1]}`,
          detail: `HUD line "${line.text}" read by OCR`,
          confidence: line.confidence,
          source: 'ocr',
          status: 'confirmed',
          evidence: [`ocr:${line.text}`, `coins:${coins[1]}`],
        });
      }
    }
  }
  return events;
}
