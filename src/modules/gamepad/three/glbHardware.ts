import * as THREE from 'three';
import type { DeviceMeshMapping, DeviceType } from '../types/trainer';

interface BindingRule {
  /** Standard trainer button id (e.g. BTN_L2) */
  id: string;
  /** Node-name matcher inside the loaded GLB */
  pattern: RegExp;
  pressAxis?: [number, number, number];
  pressDistance?: number;
  /** Local Euler delta applied on press (hinged triggers / bumpers) */
  pressRotation?: [number, number, number];
  stickTilt?: boolean;
}

/**
 * Xbox Series X|S — node names as authored in the GLB
 * (`abxy-buttons`, `bumpers`, `triggers`, `d-pad`, `thumbsticks-grip`, `nexus-quads`).
 * The four face buttons share one mesh in this asset, so all four bind to it.
 */
const XBOX_RULES: BindingRule[] = [
  { id: 'BTN_A', pattern: /abxy|face/i, pressAxis: [0, -1, 0], pressDistance: 0.004 },
  { id: 'BTN_B', pattern: /abxy|face/i, pressAxis: [0, -1, 0], pressDistance: 0.004 },
  { id: 'BTN_X', pattern: /abxy|face/i, pressAxis: [0, -1, 0], pressDistance: 0.004 },
  { id: 'BTN_Y', pattern: /abxy|face/i, pressAxis: [0, -1, 0], pressDistance: 0.004 },
  {
    id: 'BTN_LB',
    pattern: /bumper|shoulder|\blb\b/i,
    pressAxis: [0, -0.4, 0.6],
    pressDistance: 0.006,
    pressRotation: [-0.12, 0, 0],
  },
  {
    id: 'BTN_RB',
    pattern: /bumper|shoulder|\brb\b/i,
    pressAxis: [0, -0.4, 0.6],
    pressDistance: 0.006,
    pressRotation: [-0.12, 0, 0],
  },
  {
    id: 'BTN_LT',
    pattern: /trigger|\blt\b/i,
    pressAxis: [0, -0.2, 0.55],
    pressDistance: 0.008,
    pressRotation: [-0.62, 0, 0],
  },
  {
    id: 'BTN_RT',
    pattern: /trigger|\brt\b/i,
    pressAxis: [0, -0.2, 0.55],
    pressDistance: 0.008,
    pressRotation: [-0.62, 0, 0],
  },
  { id: 'BTN_DPAD_UP', pattern: /d[\s_-]?pad/i, pressAxis: [0, -1, 0], pressDistance: 0.004 },
  { id: 'BTN_DPAD_DOWN', pattern: /d[\s_-]?pad/i, pressAxis: [0, -1, 0], pressDistance: 0.004 },
  { id: 'BTN_DPAD_LEFT', pattern: /d[\s_-]?pad/i, pressAxis: [0, -1, 0], pressDistance: 0.004 },
  { id: 'BTN_DPAD_RIGHT', pattern: /d[\s_-]?pad/i, pressAxis: [0, -1, 0], pressDistance: 0.004 },
  { id: 'BTN_LS', pattern: /thumbstick|analog|stick/i, pressAxis: [0, -1, 0], pressDistance: 0.006, stickTilt: true },
  { id: 'BTN_RS', pattern: /thumbstick|analog|stick/i, pressAxis: [0, -1, 0], pressDistance: 0.006, stickTilt: true },
  { id: 'BTN_XBOX', pattern: /nexus|guide|xbox/i, pressAxis: [0, -1, 0], pressDistance: 0.003 },
  { id: 'BTN_VIEW', pattern: /view|menu|share/i, pressAxis: [0, -1, 0], pressDistance: 0.003 },
  { id: 'BTN_MENU', pattern: /view|menu|share/i, pressAxis: [0, -1, 0], pressDistance: 0.003 },
];

/** PlayStation DualSense — tolerant patterns for the common community exports. */
const PS5_RULES: BindingRule[] = [
  { id: 'BTN_TRIANGLE', pattern: /triangle|btn_?tri/i, pressAxis: [0, -1, 0], pressDistance: 0.004 },
  { id: 'BTN_CIRCLE', pattern: /circle|btn_?cir/i, pressAxis: [0, -1, 0], pressDistance: 0.004 },
  { id: 'BTN_CROSS', pattern: /cross|btn_?cro/i, pressAxis: [0, -1, 0], pressDistance: 0.004 },
  { id: 'BTN_SQUARE', pattern: /square|btn_?squ/i, pressAxis: [0, -1, 0], pressDistance: 0.004 },
  {
    id: 'BTN_L1',
    pattern: /l1|left_?(bumper|shoulder|top)|shoulder_?l/i,
    pressAxis: [0, -0.4, 0.6],
    pressDistance: 0.006,
    pressRotation: [-0.12, 0, 0],
  },
  {
    id: 'BTN_R1',
    pattern: /r1|right_?(bumper|shoulder|top)|shoulder_?r/i,
    pressAxis: [0, -0.4, 0.6],
    pressDistance: 0.006,
    pressRotation: [-0.12, 0, 0],
  },
  {
    id: 'BTN_L2',
    pattern: /l2|left_?trigger|trigger_?l/i,
    pressAxis: [0, -0.2, 0.55],
    pressDistance: 0.008,
    pressRotation: [-0.45, 0, 0],
  },
  {
    id: 'BTN_R2',
    pattern: /r2|right_?trigger|trigger_?r/i,
    pressAxis: [0, -0.2, 0.55],
    pressDistance: 0.008,
    pressRotation: [-0.45, 0, 0],
  },
  { id: 'BTN_DPAD_UP', pattern: /d[\s_-]?pad/i, pressAxis: [0, -1, 0], pressDistance: 0.004 },
  { id: 'BTN_DPAD_DOWN', pattern: /d[\s_-]?pad/i, pressAxis: [0, -1, 0], pressDistance: 0.004 },
  { id: 'BTN_DPAD_LEFT', pattern: /d[\s_-]?pad/i, pressAxis: [0, -1, 0], pressDistance: 0.004 },
  { id: 'BTN_DPAD_RIGHT', pattern: /d[\s_-]?pad/i, pressAxis: [0, -1, 0], pressDistance: 0.004 },
  { id: 'BTN_L3', pattern: /stick|analog|thumb/i, pressAxis: [0, -1, 0], pressDistance: 0.006, stickTilt: true },
  { id: 'BTN_R3', pattern: /stick|analog|thumb/i, pressAxis: [0, -1, 0], pressDistance: 0.006, stickTilt: true },
  { id: 'BTN_TOUCHPAD', pattern: /touch|trackpad/i, pressAxis: [0, -0.3, 0], pressDistance: 0.004 },
  { id: 'BTN_PS', pattern: /\bps\b|ps[\s_-]?button|guide|logo|home/i, pressAxis: [0, -1, 0], pressDistance: 0.003 },
  { id: 'BTN_SHARE', pattern: /create|share|capture/i, pressAxis: [0, -1, 0], pressDistance: 0.003 },
  { id: 'BTN_OPTIONS', pattern: /option|start|menu/i, pressAxis: [0, -1, 0], pressDistance: 0.003 },
];

const RULES: Record<DeviceType, BindingRule[]> = {
  ps5: PS5_RULES,
  xbox: XBOX_RULES,
  pc: [],
  ipad: [],
};

function normalizeName(name: string): string {
  return name.replace(/[_\-.]/g, ' ').replace(/\s+/g, ' ').trim();
}

const FRONT_NODE = /abxy|face|button|d-?pad|thumbstick|analog|stick|nexus|bumper|trigger|touch|keycap|screen|display/i;
const BACK_NODE = /back|battery|rear|underside|bottom/i;

/**
 * Detects whether the authored asset faces away from the studio camera and returns
 * the yaw correction (0 or π). Compares the depth centroid of face-side parts
 * (buttons, sticks, triggers, screen) with the back-side parts (back case, battery door).
 */
export function detectFacingYaw(root: THREE.Object3D): number {
  let frontZ = 0;
  let frontCount = 0;
  let backZ = 0;
  let backCount = 0;

  root.updateMatrixWorld(true);
  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;
    const label = normalizeName(mesh.name);
    const isFront = FRONT_NODE.test(label);
    const isBack = BACK_NODE.test(label);
    if (!isFront && !isBack) return;
    const center = new THREE.Box3().setFromObject(mesh).getCenter(new THREE.Vector3());
    if (isFront) {
      frontZ += center.z;
      frontCount += 1;
    } else {
      backZ += center.z;
      backCount += 1;
    }
  });

  if (frontCount === 0 || backCount === 0) return 0;
  const frontAvg = frontZ / frontCount;
  const backAvg = backZ / backCount;
  return backAvg > frontAvg ? Math.PI : 0;
}

/**
 * Prepares a loaded GLB for interactive studio use:
 * - gives every mesh its own material instance (so one pressed button cannot light the whole chassis)
 * - enables shadow casting/receiving
 * - maps standard button ids onto the author's real node names
 * - stores the press axis / hinge rotation on those nodes for the physics rig
 */
export function prepareGlbHardware(
  root: THREE.Object3D,
  device: DeviceType,
  modelSpan = 1,
): { bindings: DeviceMeshMapping; meshCount: number; boundCount: number } {
  const meshes: THREE.Mesh[] = [];
  root.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) meshes.push(child as THREE.Mesh);
  });

  // Per-mesh material instances (glTF assets often share one material across all parts)
  const seen = new Set<THREE.Material>();
  for (const mesh of meshes) {
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const cloned = mats.map((mat) => {
      if (!mat) return mat;
      if (seen.has(mat)) {
        const copy = mat.clone();
        return copy;
      }
      seen.add(mat);
      return mat;
    });
    mesh.material = Array.isArray(mesh.material) ? cloned : cloned[0];
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  }

  const bindings: DeviceMeshMapping = {};
  const rules = RULES[device] ?? [];
  let boundCount = 0;

  for (const rule of rules) {
    const match = meshes.find((mesh) => rule.pattern.test(normalizeName(mesh.name)));
    if (!match) continue;
    bindings[rule.id] = match.name;
    boundCount += 1;

    match.userData.pressAxis = new THREE.Vector3(...(rule.pressAxis ?? [0, -1, 0])).normalize();
    // Real 2-3 mm of travel, expressed relative to the asset's own normalised span
    match.userData.pressDistance = (rule.pressDistance ?? 0.005) * modelSpan * 4.2;
    if (rule.pressRotation) {
      match.userData.pressRotation = new THREE.Vector3(...rule.pressRotation);
    }
    if (rule.stickTilt) match.userData.stickTilt = true;
  }

  return { bindings, meshCount: meshes.length, boundCount };
}
