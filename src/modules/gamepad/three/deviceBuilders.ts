import * as THREE from 'three';
import type { DeviceType } from '../types/trainer';
import {
  createBrushedMetalTexture,
  createButtonSymbolTexture,
  createKeycapLegendTexture,
  createRgbBacklightTexture,
  createSoftTouchSurfaceMaps,
  createSpeakerGrilleTexture,
  createTexturedGripMaps,
} from './proceduralTextures';
import { createIosGlassScreenTexture } from './iosGlassScreen';

export interface BuiltDeviceModel {
  root: THREE.Group;
  /** For iPad: the local plane metrics where touch ripples spawn */
  ipadScreenInfo?: {
    width: number;
    height: number;
    surfaceY: number;
    container: THREE.Group;
  };
  disposables: Array<{ dispose: () => void }>;
}

function roundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  const radius = Math.min(r, hw, hh);
  s.moveTo(-hw + radius, -hh);
  s.lineTo(hw - radius, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + radius);
  s.lineTo(hw, hh - radius);
  s.quadraticCurveTo(hw, hh, hw - radius, hh);
  s.lineTo(-hw + radius, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - radius);
  s.lineTo(-hw, -hh + radius);
  s.quadraticCurveTo(-hw, -hh, -hw + radius, -hh);
  return s;
}

function registerMesh(
  mesh: THREE.Mesh,
  name: string,
  pressAxis: THREE.Vector3 = new THREE.Vector3(0, -1, 0),
  pressDistance = 0.045,
) {
  mesh.name = name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.pressAxis = pressAxis;
  mesh.userData.pressDistance = pressDistance;
  return mesh;
}

/* ------------------------------------------------------------------------- *
 * Shell sculpting helpers
 *
 * A flat extrusion reads as a plastic plate. Real controller shells are
 * pillowed: thicker in the middle, tapering into a rounded rim. `pillowFaces`
 * displaces the two cap faces of an extrusion along its thickness axis while
 * leaving the bevel rim untouched, which turns a plate into a moulded shell
 * without changing its silhouette.
 * ------------------------------------------------------------------------- */

function pillowFaces(
  geometry: THREE.BufferGeometry,
  topBulge: number,
  bottomBulge: number,
  falloff = 1.45,
): THREE.BufferGeometry {
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  if (!box) return geometry;

  const centreX = (box.min.x + box.max.x) / 2;
  const centreY = (box.min.y + box.max.y) / 2;
  const centreZ = (box.min.z + box.max.z) / 2;
  const halfX = Math.max(0.001, (box.max.x - box.min.x) / 2);
  const halfY = Math.max(0.001, (box.max.y - box.min.y) / 2);
  const halfZ = Math.max(0.001, (box.max.z - box.min.z) / 2);

  const position = geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i) - centreX;
    const y = position.getY(i) - centreY;
    const z = position.getZ(i) - centreZ;
    const radius2 = Math.min(1, (x / halfX) ** 2 + (y / halfY) ** 2);
    const falloffWeight = Math.pow(1 - radius2, falloff);
    // Cap weight: full on the flat faces, zero on the bevel so the rim stays crisp
    const capWeight = Math.pow(Math.min(1, Math.abs(z) / halfZ), 3);
    const bulge = z >= 0 ? topBulge : bottomBulge;
    position.setZ(i, centreZ + z + Math.sign(z || 1) * bulge * falloffWeight * capWeight);
  }
  position.needsUpdate = true;
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

/** Revolved, tapered, round-capped grip form — a real handle instead of a sphere. */
function createTaperedGripGeometry(
  length: number,
  radiusBase: number,
  radiusTip: number,
  segments = 24,
): THREE.LatheGeometry {
  const profile: THREE.Vector2[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    let radius = radiusBase + (radiusTip - radiusBase) * Math.pow(t, 1.25);
    if (t > 0.8) {
      // Domed end cap
      const k = (t - 0.8) / 0.2;
      radius *= Math.sqrt(Math.max(0, 1 - k * k));
    }
    profile.push(new THREE.Vector2(Math.max(0.0008, radius), t * length));
  }
  return new THREE.LatheGeometry(profile, 28);
}

/** One D-pad arrow key, lying flat in XZ with the tip pointing towards -Z. */
function createArrowKeyGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.138);
  shape.lineTo(0.084, 0.044);
  shape.lineTo(0.041, 0.044);
  shape.lineTo(0.041, -0.118);
  shape.lineTo(-0.041, -0.118);
  shape.lineTo(-0.041, 0.044);
  shape.lineTo(-0.084, 0.044);
  shape.closePath();

  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.052,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.014,
    bevelSegments: 3,
    curveSegments: 8,
  });
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, 0.016, 0);
  geometry.computeVertexNormals();
  return geometry;
}

/** Bends a flat plate around the X axis, turning it into a curved trigger paddle. */
function bendAroundX(geometry: THREE.BufferGeometry, radius: number): THREE.BufferGeometry {
  const position = geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    const angle = y / radius;
    position.setY(i, Math.sin(angle) * radius);
    position.setZ(i, position.getZ(i) + (1 - Math.cos(angle)) * radius);
  }
  position.needsUpdate = true;
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Centres the assembled pad in the device pivot and keeps its lowest point clear of
 * the plinth. Raw geometry extents move whenever a shell or grip is resculpted, so
 * the presentation offset is derived from the real bounds instead of a magic number.
 */
function frameControllerOnStage(root: THREE.Group, floorClearance = -0.92) {
  const bounds = new THREE.Box3().setFromObject(root);
  if (bounds.isEmpty()) return;
  const centre = bounds.getCenter(new THREE.Vector3());
  root.position.y -= centre.y;
  const lowest = bounds.min.y - centre.y;
  if (lowest < floorClearance) {
    root.position.y += floorClearance - lowest;
  }
}

/* ------------------------------------------------------------------------- *
 * 1. PlayStation 5 DualSense
 *
 * Authentic proportions (160 × 106 mm silhouette), two-tone Glacier White top
 * shell over a black inner/bottom core, revolved grips, haptic-trigger style
 * curved paddles, domed sticks with ribbed collars, recessed touchpad with the
 * light bar wrapping its edge, speaker perforations, player LEDs and mute bar.
 * ------------------------------------------------------------------------- */

function buildPs5DualSense(maxAnisotropy: number): BuiltDeviceModel {
  const root = new THREE.Group();
  root.name = 'PS5_DualSense_Studio';
  const disposables: Array<{ dispose: () => void }> = [];

  const shellMaps = createSoftTouchSurfaceMaps();
  const gripMaps = createTexturedGripMaps();
  const grilleTex = createSpeakerGrilleTexture(maxAnisotropy);
  disposables.push(
    shellMaps.normalMap,
    shellMaps.roughnessMap,
    gripMaps.normalMap,
    gripMaps.roughnessMap,
    grilleTex,
  );

  // DualSense "Glacier White" soft-touch plastic
  const whiteShellMat = new THREE.MeshPhysicalMaterial({
    color: 0xdfe3e8,
    roughness: 1.0,
    roughnessMap: shellMaps.roughnessMap,
    normalMap: shellMaps.normalMap,
    normalScale: new THREE.Vector2(0.24, 0.24),
    metalness: 0.0,
    clearcoat: 0.18,
    clearcoatRoughness: 0.5,
    sheen: 0.4,
    sheenRoughness: 0.68,
    sheenColor: new THREE.Color(0xc7dbff),
    envMapIntensity: 1.05,
  });
  const gripShellMat = new THREE.MeshPhysicalMaterial({
    color: 0xd9dee5,
    roughness: 1.0,
    roughnessMap: gripMaps.roughnessMap,
    normalMap: gripMaps.normalMap,
    normalScale: new THREE.Vector2(0.6, 0.6),
    metalness: 0.0,
    clearcoat: 0.12,
    clearcoatRoughness: 0.62,
    envMapIntensity: 1.0,
  });
  // The black inner core the white halves clip onto
  const blackCoreMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b0e14,
    roughness: 1.0,
    roughnessMap: shellMaps.roughnessMap,
    normalMap: shellMaps.normalMap,
    normalScale: new THREE.Vector2(0.2, 0.2),
    metalness: 0.06,
    clearcoat: 0.7,
    clearcoatRoughness: 0.24,
    envMapIntensity: 1.15,
  });
  const darkPlasticMat = new THREE.MeshPhysicalMaterial({
    color: 0x14171f,
    roughness: 0.62,
    metalness: 0.22,
    clearcoat: 0.32,
    clearcoatRoughness: 0.36,
    envMapIntensity: 1.05,
  });
  const chromeRingMat = new THREE.MeshStandardMaterial({
    color: 0xaab4c4,
    metalness: 1.0,
    roughness: 0.24,
    envMapIntensity: 1.1,
  });
  const lightbarMat = new THREE.MeshStandardMaterial({
    color: 0x9ec9ee,
    emissive: 0x3aa8f0,
    emissiveIntensity: 1.35,
    roughness: 0.2,
    metalness: 0.0,
  });
  disposables.push(
    whiteShellMat,
    gripShellMat,
    blackCoreMat,
    darkPlasticMat,
    chromeRingMat,
    lightbarMat,
  );

  // --- Silhouette: wide shoulders, deep centre notch, rounded wing lobes -----
  const bodyShape = new THREE.Shape();
  bodyShape.moveTo(0, 1.2);
  bodyShape.bezierCurveTo(0.64, 1.22, 1.08, 1.04, 1.46, 0.82);
  bodyShape.bezierCurveTo(1.78, 0.62, 1.94, 0.18, 1.86, -0.22);
  bodyShape.bezierCurveTo(1.8, -0.62, 1.68, -1.0, 1.36, -1.14);
  bodyShape.bezierCurveTo(1.1, -1.25, 0.94, -0.98, 0.72, -0.7);
  bodyShape.bezierCurveTo(0.54, -0.48, 0.3, -0.44, 0, -0.44);
  bodyShape.bezierCurveTo(-0.3, -0.44, -0.54, -0.48, -0.72, -0.7);
  bodyShape.bezierCurveTo(-0.94, -0.98, -1.1, -1.25, -1.36, -1.14);
  bodyShape.bezierCurveTo(-1.68, -1.0, -1.8, -0.62, -1.86, -0.22);
  bodyShape.bezierCurveTo(-1.94, 0.18, -1.78, 0.62, -1.46, 0.82);
  bodyShape.bezierCurveTo(-1.08, 1.04, -0.64, 1.22, 0, 1.2);

  const halfExtentX = 1.9;
  const halfExtentZ = 1.24;
  const PILLOW_TOP = 0.034;
  const SHELL_TOP_Y = 0.28;

  /** Height of the moulded top surface at a point, so parts sit exactly on it. */
  const surfaceY = (x: number, z: number) => {
    const radius2 = Math.min(1, (x / halfExtentX) ** 2 + (z / halfExtentZ) ** 2);
    return SHELL_TOP_Y + PILLOW_TOP * Math.pow(1 - radius2, 1.45);
  };

  // White upper shell
  const topShellGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: 0.2,
    bevelEnabled: true,
    bevelThickness: 0.09,
    bevelSize: 0.072,
    bevelSegments: 8,
    curveSegments: 56,
  });
  topShellGeo.center();
  pillowFaces(topShellGeo, PILLOW_TOP, 0.02);
  disposables.push(topShellGeo);

  const shellMesh = registerMesh(new THREE.Mesh(topShellGeo, whiteShellMat), 'CHASSIS_WHITE');
  shellMesh.rotation.x = -Math.PI / 2;
  shellMesh.position.y = 0.09;
  root.add(shellMesh);

  // Black core / lower shell, a hair wider so the parting line reads as a real seam
  const lowerShellGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: 0.13,
    bevelEnabled: true,
    bevelThickness: 0.075,
    bevelSize: 0.083,
    bevelSegments: 6,
    curveSegments: 56,
  });
  lowerShellGeo.center();
  pillowFaces(lowerShellGeo, 0.0, 0.062);
  disposables.push(lowerShellGeo);

  const chinMesh = registerMesh(new THREE.Mesh(lowerShellGeo, blackCoreMat), 'CHASSIS_CHIN');
  chinMesh.rotation.x = -Math.PI / 2;
  chinMesh.position.y = -0.105;
  root.add(chinMesh);

  // --- Grips are carried by the sculpted shell (separate horn volumes removed) ---

  // --- Touchpad, recess, light bar -----------------------------------------
  const padY = surfaceY(0, -0.62);
  const padRecessGeo = new THREE.BoxGeometry(1.28, 0.03, 0.52);
  disposables.push(padRecessGeo);
  const padRecess = new THREE.Mesh(padRecessGeo, blackCoreMat);
  padRecess.position.set(0, padY - 0.008, -0.62);
  root.add(padRecess);

  const padGeo = new THREE.ExtrudeGeometry(roundedRectShape(1.14, 0.42, 0.06), {
    depth: 0.045,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.014,
    bevelSegments: 3,
    curveSegments: 24,
  });
  padGeo.center();
  disposables.push(padGeo);
  const padMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6e9ee,
    roughness: 0.62,
    metalness: 0.0,
    clearcoat: 0.35,
    clearcoatRoughness: 0.3,
    normalMap: shellMaps.normalMap,
    normalScale: new THREE.Vector2(0.16, 0.16),
    envMapIntensity: 1.0,
  });
  disposables.push(padMat);
  const touchpad = registerMesh(
    new THREE.Mesh(padGeo, padMat),
    'BTN_TOUCHPAD',
    new THREE.Vector3(0, -1, 0),
    0.026,
  );
  touchpad.rotation.x = -Math.PI / 2;
  touchpad.position.set(0, padY + 0.028, -0.62);
  root.add(touchpad);

  // Light bar strips hugging the touchpad's two long edges
  const barGeo = new THREE.BoxGeometry(0.034, 0.03, 0.44);
  disposables.push(barGeo);
  for (const side of [-1, 1] as const) {
    const bar = new THREE.Mesh(barGeo, lightbarMat);
    bar.position.set(side * 0.585, padY + 0.032, -0.62);
    root.add(bar);
  }
  const barFrontGeo = new THREE.BoxGeometry(1.14, 0.026, 0.026);
  disposables.push(barFrontGeo);
  const frontBar = new THREE.Mesh(barFrontGeo, lightbarMat);
  frontBar.position.set(0, padY + 0.026, -0.395);
  root.add(frontBar);

  // --- Speaker perforations, PS button, player LEDs, mute bar --------------
  const grilleGeo = new THREE.PlaneGeometry(0.42, 0.1);
  const grilleMat = new THREE.MeshStandardMaterial({
    map: grilleTex,
    roughness: 0.55,
    metalness: 0.25,
    envMapIntensity: 0.9,
  });
  disposables.push(grilleGeo, grilleMat);
  const grille = new THREE.Mesh(grilleGeo, grilleMat);
  grille.rotation.x = -Math.PI / 2;
  grille.position.set(0, surfaceY(0, -0.3) + 0.006, -0.3);
  root.add(grille);

  const psTex = createButtonSymbolTexture('PS', '#1a1f2a', '#dfe7f2', maxAnisotropy);
  const psGeo = new THREE.CylinderGeometry(0.088, 0.09, 0.045, 32);
  const psMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: psTex,
    roughness: 0.42,
    metalness: 0.02,
    clearcoat: 0.5,
    clearcoatRoughness: 0.24,
    envMapIntensity: 1.0,
  });
  disposables.push(psTex, psGeo, psMat);
  const psBtn = registerMesh(new THREE.Mesh(psGeo, psMat), 'BTN_PS', new THREE.Vector3(0, -1, 0), 0.022);
  psBtn.position.set(0, surfaceY(0, -0.1) + 0.02, -0.1);
  root.add(psBtn);

  const ledGeo = new THREE.SphereGeometry(0.013, 10, 8);
  const ledMat = new THREE.MeshStandardMaterial({
    color: 0xf8fbff,
    emissive: 0xbfd9ff,
    emissiveIntensity: 0.9,
    roughness: 0.3,
  });
  disposables.push(ledGeo, ledMat);
  for (let i = 0; i < 4; i++) {
    const led = new THREE.Mesh(ledGeo, ledMat);
    led.position.set(-0.054 + i * 0.036, surfaceY(0, -0.2) + 0.008, -0.2);
    root.add(led);
  }

  const muteGeo = new THREE.CapsuleGeometry(0.022, 0.13, 6, 14);
  const muteMat = new THREE.MeshPhysicalMaterial({
    color: 0x181c25,
    roughness: 0.42,
    metalness: 0.3,
    clearcoat: 0.4,
    emissive: 0xd97706,
    emissiveIntensity: 0.12,
    envMapIntensity: 1.05,
  });
  disposables.push(muteGeo, muteMat);
  const muteBar = new THREE.Mesh(muteGeo, muteMat);
  muteBar.name = 'MUTE_BAR';
  muteBar.rotation.x = Math.PI / 2;
  muteBar.rotation.z = Math.PI / 2;
  muteBar.position.set(0, surfaceY(0, 0.04) + 0.008, 0.04);
  root.add(muteBar);

  // --- DualSense sticks: recessed well, ribbed collar, domed concave cap ----
  const stickWellGeo = new THREE.CylinderGeometry(0.238, 0.238, 0.06, 32);
  const stickCollarGeo = new THREE.TorusGeometry(0.196, 0.03, 12, 36);
  const stickStemGeo = new THREE.CylinderGeometry(0.088, 0.104, 0.12, 24);
  const stickSkirtGeo = new THREE.CylinderGeometry(0.184, 0.168, 0.075, 36);
  const capProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.172, 0.004),
    new THREE.Vector2(0.192, 0.024),
    new THREE.Vector2(0.176, 0.05),
    new THREE.Vector2(0.124, 0.036),
    new THREE.Vector2(0.058, 0.03),
    new THREE.Vector2(0.0, 0.028),
  ];
  const stickDishGeo = new THREE.LatheGeometry(capProfile, 36);
  disposables.push(stickWellGeo, stickCollarGeo, stickStemGeo, stickSkirtGeo, stickDishGeo);

  const stickCapMat = new THREE.MeshPhysicalMaterial({
    color: 0x14171e,
    roughness: 0.86,
    metalness: 0.02,
    clearcoat: 0.1,
    clearcoatRoughness: 0.7,
    normalMap: gripMaps.normalMap,
    normalScale: new THREE.Vector2(0.5, 0.5),
    envMapIntensity: 0.95,
  });
  disposables.push(stickCapMat);

  for (const cfg of [
    { name: 'BTN_L3', x: -0.64 },
    { name: 'BTN_R3', x: 0.64 },
  ]) {
    const z = 0.02;
    const well = new THREE.Mesh(stickWellGeo, blackCoreMat);
    well.position.set(cfg.x, surfaceY(cfg.x, z) - 0.03, z);
    const collar = new THREE.Mesh(stickCollarGeo, chromeRingMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(cfg.x, surfaceY(cfg.x, z) + 0.004, z);
    root.add(well, collar);

    const stickGroup = new THREE.Group();
    stickGroup.position.set(cfg.x, surfaceY(cfg.x, z) + 0.014, z);

    const stem = new THREE.Mesh(stickStemGeo, darkPlasticMat);
    stem.position.y = 0.03;
    const skirt = new THREE.Mesh(stickSkirtGeo, stickCapMat);
    skirt.position.y = 0.105;

    const cap = registerMesh(
      new THREE.Mesh(stickDishGeo, stickCapMat),
      cfg.name,
      new THREE.Vector3(0, -1, 0),
      0.05,
    );
    cap.position.y = 0.142;
    cap.userData.stickTilt = true;
    stickGroup.add(stem, skirt, cap);
    root.add(stickGroup);
  }

  // --- Face buttons: white caps, grey printed glyphs (authentic DualSense) --
  const faceGeo = new THREE.CylinderGeometry(0.122, 0.128, 0.09, 48);
  const wellGeo = new THREE.CylinderGeometry(0.142, 0.142, 0.024, 40);
  disposables.push(faceGeo, wellGeo);

  const faceSpecs: Array<{
    name: string;
    symbol: 'triangle' | 'circle' | 'cross' | 'square';
    x: number;
    z: number;
  }> = [
    { name: 'BTN_TRIANGLE', symbol: 'triangle', x: 1.1, z: -0.665 },
    { name: 'BTN_CIRCLE', symbol: 'circle', x: 1.325, z: -0.44 },
    { name: 'BTN_CROSS', symbol: 'cross', x: 1.1, z: -0.215 },
    { name: 'BTN_SQUARE', symbol: 'square', x: 0.875, z: -0.44 },
  ];

  for (const btn of faceSpecs) {
    const tex = createButtonSymbolTexture(btn.symbol, '#e9ecf1', '#3d4657', maxAnisotropy);
    const topMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: tex,
      roughness: 0.34,
      metalness: 0.02,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.05,
    });
    const sideMat = new THREE.MeshPhysicalMaterial({
      color: 0xd3d8e0,
      roughness: 0.5,
      metalness: 0.02,
      clearcoat: 0.5,
      clearcoatRoughness: 0.28,
      envMapIntensity: 1.0,
    });
    disposables.push(tex, topMat, sideMat);

    const recess = new THREE.Mesh(wellGeo, blackCoreMat);
    recess.position.set(btn.x, surfaceY(btn.x, btn.z) - 0.012, btn.z);
    root.add(recess);

    const mesh = registerMesh(
      new THREE.Mesh(faceGeo, [sideMat, topMat, sideMat]),
      btn.name,
      new THREE.Vector3(0, -1, 0),
      0.042,
    );
    mesh.position.set(btn.x, surfaceY(btn.x, btn.z) + 0.028, btn.z);
    root.add(mesh);
  }

  // --- D-pad: four separate arrow keys in a recessed cross ------------------
  const dpadCentreX = -1.1;
  const dpadCentreZ = -0.44;
  const dpadHubGeo = new THREE.CylinderGeometry(0.245, 0.25, 0.03, 36);
  disposables.push(dpadHubGeo);
  const dpadHub = new THREE.Mesh(dpadHubGeo, blackCoreMat);
  dpadHub.position.set(dpadCentreX, surfaceY(dpadCentreX, dpadCentreZ) - 0.012, dpadCentreZ);
  root.add(dpadHub);

  const arrowGeo = createArrowKeyGeometry();
  const dpadMat = new THREE.MeshPhysicalMaterial({
    color: 0x1b202a,
    roughness: 0.44,
    metalness: 0.14,
    clearcoat: 0.55,
    clearcoatRoughness: 0.2,
    envMapIntensity: 1.05,
  });
  disposables.push(arrowGeo, dpadMat);

  const dpadKeys = [
    { name: 'BTN_DPAD_UP', dx: 0, dz: -0.122, rotY: 0 },
    { name: 'BTN_DPAD_DOWN', dx: 0, dz: 0.122, rotY: Math.PI },
    { name: 'BTN_DPAD_LEFT', dx: -0.122, dz: 0, rotY: Math.PI / 2 },
    { name: 'BTN_DPAD_RIGHT', dx: 0.122, dz: 0, rotY: -Math.PI / 2 },
  ];
  for (const key of dpadKeys) {
    const mesh = registerMesh(new THREE.Mesh(arrowGeo, dpadMat), key.name, new THREE.Vector3(0, -1, 0), 0.034);
    const x = dpadCentreX + key.dx;
    const z = dpadCentreZ + key.dz;
    mesh.position.set(x, surfaceY(x, z) + 0.002, z);
    mesh.rotation.y = key.rotY;
    root.add(mesh);
  }

  // --- L1/R1 bumpers and L2/R2 curved adaptive triggers --------------------
  const bumperGeo = new THREE.ExtrudeGeometry(roundedRectShape(0.72, 0.2, 0.08), {
    depth: 0.15,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.03,
    bevelSegments: 4,
    curveSegments: 20,
  });
  bumperGeo.center();
  disposables.push(bumperGeo);

  const triggerGeo = new THREE.ExtrudeGeometry(roundedRectShape(0.36, 0.52, 0.14), {
    depth: 0.075,
    bevelEnabled: true,
    bevelThickness: 0.028,
    bevelSize: 0.026,
    bevelSegments: 4,
    curveSegments: 22,
  });
  triggerGeo.center();
  bendAroundX(triggerGeo, 0.6);
  disposables.push(triggerGeo);

  for (const side of [-1, 1] as const) {
    const bumper = registerMesh(
      new THREE.Mesh(bumperGeo, whiteShellMat),
      side < 0 ? 'BTN_L1' : 'BTN_R1',
      new THREE.Vector3(0, -0.5, 0.86),
      0.055,
    );
    bumper.position.set(side * 1.0, 0.19, -1.09);
    bumper.rotation.set(0.2, side * -0.12, 0);
    bumper.userData.pressRotation = new THREE.Vector3(-0.1, 0, 0);
    root.add(bumper);

    const trigger = registerMesh(
      new THREE.Mesh(triggerGeo, whiteShellMat),
      side < 0 ? 'BTN_L2' : 'BTN_R2',
      new THREE.Vector3(0, -0.2, 0.55),
      0.075,
    );
    trigger.position.set(side * 1.02, 0.03, -1.15);
    trigger.rotation.set(0.22, side * -0.1, 0);
    trigger.userData.pressRotation = new THREE.Vector3(-0.45, 0, 0);
    root.add(trigger);
  }

  // --- Create / Options -----------------------------------------------------
  const pillBtnGeo = new THREE.CapsuleGeometry(0.034, 0.084, 8, 16);
  disposables.push(pillBtnGeo);
  for (const side of [-1, 1] as const) {
    const btn = registerMesh(
      new THREE.Mesh(pillBtnGeo, darkPlasticMat),
      side < 0 ? 'BTN_SHARE' : 'BTN_OPTIONS',
      new THREE.Vector3(0, -1, 0),
      0.026,
    );
    btn.rotation.x = Math.PI / 2;
    btn.rotation.z = side * -0.34;
    btn.position.set(side * 0.82, surfaceY(side * 0.82, -0.86) + 0.004, -0.86);
    root.add(btn);
  }

  // Front three-quarter presentation angle
  root.rotation.x = 0.34;
  frameControllerOnStage(root);
  return { root, disposables };
}


/* ------------------------------------------------------------------------- *
 * 2. Xbox Series X|S Wireless Controller
 *
 * Robot White shell with moulded dot-textured grips, black concave sticks,
 * faceted hybrid D-pad, coloured ABXY caps with dark legends, illuminated
 * Xbox guide button, View / Share / Menu row, satin bumpers and curved
 * triggers that pivot on their real hinge.
 * ------------------------------------------------------------------------- */

function buildXboxSeriesX(maxAnisotropy: number): BuiltDeviceModel {
  const root = new THREE.Group();
  root.name = 'Xbox_SeriesX_Studio';
  const disposables: Array<{ dispose: () => void }> = [];

  const shellMaps = createSoftTouchSurfaceMaps();
  const gripMaps = createTexturedGripMaps();
  disposables.push(shellMaps.normalMap, shellMaps.roughnessMap, gripMaps.normalMap, gripMaps.roughnessMap);

  const whiteShellMat = new THREE.MeshPhysicalMaterial({
    color: 0xe4e7ec,
    roughness: 1.0,
    roughnessMap: shellMaps.roughnessMap,
    normalMap: shellMaps.normalMap,
    normalScale: new THREE.Vector2(0.26, 0.26),
    metalness: 0.0,
    clearcoat: 0.22,
    clearcoatRoughness: 0.46,
    sheen: 0.32,
    sheenRoughness: 0.7,
    sheenColor: new THREE.Color(0xcfe0ff),
    envMapIntensity: 1.05,
  });
  const gripShellMat = new THREE.MeshPhysicalMaterial({
    color: 0xdde1e7,
    roughness: 1.0,
    roughnessMap: gripMaps.roughnessMap,
    normalMap: gripMaps.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    metalness: 0.0,
    clearcoat: 0.08,
    clearcoatRoughness: 0.7,
    envMapIntensity: 1.0,
  });
  const seamMat = new THREE.MeshStandardMaterial({
    color: 0x8e959f,
    roughness: 0.6,
    metalness: 0.15,
    envMapIntensity: 0.85,
  });
  const satinDarkMat = new THREE.MeshPhysicalMaterial({
    color: 0x15181f,
    roughness: 0.66,
    metalness: 0.14,
    clearcoat: 0.24,
    clearcoatRoughness: 0.44,
    envMapIntensity: 1.05,
  });
  const stickMat = new THREE.MeshPhysicalMaterial({
    color: 0x12161d,
    roughness: 0.88,
    metalness: 0.02,
    clearcoat: 0.1,
    clearcoatRoughness: 0.7,
    normalMap: gripMaps.normalMap,
    normalScale: new THREE.Vector2(0.5, 0.5),
    envMapIntensity: 0.95,
  });
  const dpadMat = new THREE.MeshStandardMaterial({
    color: 0x565d6b,
    roughness: 0.36,
    metalness: 0.86,
    envMapIntensity: 1.15,
  });
  disposables.push(whiteShellMat, gripShellMat, seamMat, satinDarkMat, stickMat, dpadMat);

  const bodyShape = new THREE.Shape();
  bodyShape.moveTo(0, 1.16);
  bodyShape.bezierCurveTo(0.6, 1.2, 1.02, 1.06, 1.36, 0.86);
  bodyShape.bezierCurveTo(1.76, 0.62, 1.9, 0.16, 1.78, -0.34);
  bodyShape.bezierCurveTo(1.7, -0.72, 1.46, -1.06, 1.08, -1.14);
  bodyShape.bezierCurveTo(0.86, -1.18, 0.72, -0.94, 0.5, -0.68);
  bodyShape.bezierCurveTo(0.3, -0.46, -0.3, -0.46, -0.5, -0.68);
  bodyShape.bezierCurveTo(-0.72, -0.94, -0.86, -1.18, -1.08, -1.14);
  bodyShape.bezierCurveTo(-1.46, -1.06, -1.7, -0.72, -1.78, -0.34);
  bodyShape.bezierCurveTo(-1.9, 0.16, -1.76, 0.62, -1.36, 0.86);
  bodyShape.bezierCurveTo(-1.02, 1.06, -0.6, 1.2, 0, 1.16);

  const halfExtentX = 1.86;
  const halfExtentZ = 1.18;
  const PILLOW_TOP = 0.03;
  const SHELL_TOP_Y = 0.29;

  const surfaceY = (x: number, z: number) => {
    const radius2 = Math.min(1, (x / halfExtentX) ** 2 + (z / halfExtentZ) ** 2);
    return SHELL_TOP_Y + PILLOW_TOP * Math.pow(1 - radius2, 1.45);
  };

  const topShellGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: 0.21,
    bevelEnabled: true,
    bevelThickness: 0.095,
    bevelSize: 0.075,
    bevelSegments: 8,
    curveSegments: 56,
  });
  topShellGeo.center();
  pillowFaces(topShellGeo, PILLOW_TOP, 0.02);
  disposables.push(topShellGeo);

  const chassis = registerMesh(new THREE.Mesh(topShellGeo, whiteShellMat), 'XBOX_CHASSIS');
  chassis.rotation.x = -Math.PI / 2;
  chassis.position.y = 0.085;
  root.add(chassis);

  // Grey parting gasket + lower shell, so the two-shell construction reads clearly
  const gasketGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: 0.02,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.086,
    bevelSegments: 3,
    curveSegments: 48,
  });
  gasketGeo.center();
  disposables.push(gasketGeo);
  const gasket = new THREE.Mesh(gasketGeo, seamMat);
  gasket.rotation.x = -Math.PI / 2;
  gasket.position.y = -0.115;
  root.add(gasket);

  const lowerShellGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.07,
    bevelSize: 0.076,
    bevelSegments: 6,
    curveSegments: 56,
  });
  lowerShellGeo.center();
  pillowFaces(lowerShellGeo, 0.0, 0.058);
  disposables.push(lowerShellGeo);
  const lowerShell = new THREE.Mesh(lowerShellGeo, whiteShellMat);
  lowerShell.name = 'XBOX_LOWER_SHELL';
  lowerShell.rotation.x = -Math.PI / 2;
  lowerShell.position.y = -0.14;
  root.add(lowerShell);

  // Moulded grips with the Series X dot texture
  const gripGeo = createTaperedGripGeometry(1.0, 0.42, 0.31);
  disposables.push(gripGeo);
  for (const side of [-1, 1] as const) {
    const grip = new THREE.Mesh(gripGeo, gripShellMat);
    grip.name = side < 0 ? 'XBOX_GRIP_LEFT' : 'XBOX_GRIP_RIGHT';
    grip.castShadow = true;
    grip.receiveShadow = true;
    const direction = new THREE.Vector3(side * 0.2, -0.6, 0.76).normalize();
    grip.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
    grip.position.set(side * 1.2, -0.14, 0.46);
    grip.scale.set(1.08, 1.0, 0.9);
    root.add(grip);
  }

  // Sticks: concave cap, ribbed collar, black rubber
  const stickWellGeo = new THREE.CylinderGeometry(0.235, 0.235, 0.055, 32);
  const stickCollarGeo = new THREE.TorusGeometry(0.192, 0.028, 12, 34);
  const stickStemGeo = new THREE.CylinderGeometry(0.088, 0.104, 0.12, 24);
  const stickSkirtGeo = new THREE.CylinderGeometry(0.18, 0.164, 0.072, 36);
  const capProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.168, 0.004),
    new THREE.Vector2(0.188, 0.022),
    new THREE.Vector2(0.172, 0.048),
    new THREE.Vector2(0.12, 0.034),
    new THREE.Vector2(0.056, 0.029),
    new THREE.Vector2(0.0, 0.027),
  ];
  const stickDishGeo = new THREE.LatheGeometry(capProfile, 34);
  disposables.push(stickWellGeo, stickCollarGeo, stickStemGeo, stickSkirtGeo, stickDishGeo);

  for (const s of [
    { name: 'BTN_LS', x: -0.95, z: -0.5 },
    { name: 'BTN_RS', x: 0.52, z: 0.08 },
  ]) {
    const well = new THREE.Mesh(stickWellGeo, satinDarkMat);
    well.position.set(s.x, surfaceY(s.x, s.z) - 0.028, s.z);
    const collar = new THREE.Mesh(stickCollarGeo, satinDarkMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(s.x, surfaceY(s.x, s.z) + 0.004, s.z);
    root.add(well, collar);

    const stickGroup = new THREE.Group();
    stickGroup.position.set(s.x, surfaceY(s.x, s.z) + 0.012, s.z);
    const stem = new THREE.Mesh(stickStemGeo, satinDarkMat);
    stem.position.y = 0.03;
    const skirt = new THREE.Mesh(stickSkirtGeo, stickMat);
    skirt.position.y = 0.1;
    const cap = registerMesh(
      new THREE.Mesh(stickDishGeo, stickMat),
      s.name,
      new THREE.Vector3(0, -1, 0),
      0.05,
    );
    cap.position.y = 0.136;
    cap.userData.stickTilt = true;
    stickGroup.add(stem, skirt, cap);
    root.add(stickGroup);
  }

  // Faceted hybrid D-pad in a shallow metal dish
  const dpadCentreX = -0.52;
  const dpadCentreZ = 0.08;
  const dishGeo = new THREE.CylinderGeometry(0.29, 0.33, 0.05, 8);
  disposables.push(dishGeo);
  const dish = new THREE.Mesh(dishGeo, dpadMat);
  dish.position.set(dpadCentreX, surfaceY(dpadCentreX, dpadCentreZ) - 0.006, dpadCentreZ);
  dish.rotation.y = Math.PI / 8;
  root.add(dish);

  const arrowGeo = createArrowKeyGeometry();
  disposables.push(arrowGeo);
  for (const key of [
    { name: 'BTN_DPAD_UP', dx: 0, dz: -0.1, rotY: 0 },
    { name: 'BTN_DPAD_DOWN', dx: 0, dz: 0.1, rotY: Math.PI },
    { name: 'BTN_DPAD_LEFT', dx: -0.1, dz: 0, rotY: Math.PI / 2 },
    { name: 'BTN_DPAD_RIGHT', dx: 0.1, dz: 0, rotY: -Math.PI / 2 },
  ]) {
    const mesh = registerMesh(new THREE.Mesh(arrowGeo, dpadMat), key.name, new THREE.Vector3(0, -1, 0), 0.032);
    const x = dpadCentreX + key.dx;
    const z = dpadCentreZ + key.dz;
    mesh.position.set(x, surfaceY(x, z) + 0.018, z);
    mesh.rotation.y = key.rotY;
    mesh.scale.setScalar(0.86);
    root.add(mesh);
  }

  // Coloured ABXY caps with dark legends
  const abxyGeo = new THREE.CylinderGeometry(0.118, 0.124, 0.085, 44);
  const abxyWellGeo = new THREE.CylinderGeometry(0.138, 0.138, 0.022, 36);
  disposables.push(abxyGeo, abxyWellGeo);

  const abxySpecs: Array<{ name: string; sym: 'A' | 'B' | 'X' | 'Y'; x: number; z: number; bg: string }> = [
    { name: 'BTN_Y', sym: 'Y', x: 0.95, z: -0.72, bg: '#f0c22e' },
    { name: 'BTN_B', sym: 'B', x: 1.175, z: -0.5, bg: '#e04240' },
    { name: 'BTN_A', sym: 'A', x: 0.95, z: -0.28, bg: '#3fbf4c' },
    { name: 'BTN_X', sym: 'X', x: 0.725, z: -0.5, bg: '#2f7fe0' },
  ];

  for (const b of abxySpecs) {
    const tex = createButtonSymbolTexture(b.sym, b.bg, '#12161e', maxAnisotropy);
    const topMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: tex,
      roughness: 0.22,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.1,
    });
    const sideMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(b.bg).multiplyScalar(0.62),
      roughness: 0.34,
      metalness: 0.04,
      clearcoat: 0.8,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.05,
    });
    disposables.push(tex, topMat, sideMat);

    const recess = new THREE.Mesh(abxyWellGeo, satinDarkMat);
    recess.position.set(b.x, surfaceY(b.x, b.z) - 0.01, b.z);
    root.add(recess);

    const mesh = registerMesh(
      new THREE.Mesh(abxyGeo, [sideMat, topMat, sideMat]),
      b.name,
      new THREE.Vector3(0, -1, 0),
      0.04,
    );
    mesh.position.set(b.x, surfaceY(b.x, b.z) + 0.026, b.z);
    root.add(mesh);
  }

  // Xbox guide button
  const nexusTex = createButtonSymbolTexture('XBOX', '#eef1f5', '#2b3240', maxAnisotropy);
  const nexusGeo = new THREE.CylinderGeometry(0.135, 0.14, 0.055, 40);
  const nexusMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: nexusTex,
    roughness: 0.3,
    metalness: 0.02,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
    emissive: 0x74d06a,
    emissiveIntensity: 0.22,
    envMapIntensity: 1.05,
  });
  disposables.push(nexusTex, nexusGeo, nexusMat);
  const nexusBtn = registerMesh(new THREE.Mesh(nexusGeo, nexusMat), 'BTN_XBOX', new THREE.Vector3(0, -1, 0), 0.026);
  nexusBtn.position.set(0, surfaceY(0, -0.56) + 0.022, -0.56);
  root.add(nexusBtn);

  // View / Share / Menu row
  const microGeo = new THREE.CylinderGeometry(0.058, 0.06, 0.045, 26);
  disposables.push(microGeo);
  for (const m of [
    { name: 'BTN_VIEW', x: -0.34 },
    { name: 'BTN_MENU', x: 0.34 },
  ]) {
    const btn = registerMesh(new THREE.Mesh(microGeo, satinDarkMat), m.name, new THREE.Vector3(0, -1, 0), 0.026);
    btn.position.set(m.x, surfaceY(m.x, -0.16) + 0.018, -0.16);
    root.add(btn);
  }
  const shareGeo = new THREE.CapsuleGeometry(0.03, 0.06, 6, 12);
  disposables.push(shareGeo);
  const shareBtn = new THREE.Mesh(shareGeo, satinDarkMat);
  shareBtn.name = 'XBOX_SHARE_DETAIL';
  shareBtn.rotation.x = Math.PI / 2;
  shareBtn.position.set(0, surfaceY(0, -0.16) + 0.014, -0.16);
  root.add(shareBtn);

  // Bumpers + curved triggers
  const bumperGeo = new THREE.ExtrudeGeometry(roundedRectShape(0.74, 0.2, 0.08), {
    depth: 0.155,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.03,
    bevelSegments: 4,
    curveSegments: 20,
  });
  bumperGeo.center();
  disposables.push(bumperGeo);

  const triggerGeo = new THREE.ExtrudeGeometry(roundedRectShape(0.36, 0.5, 0.14), {
    depth: 0.075,
    bevelEnabled: true,
    bevelThickness: 0.028,
    bevelSize: 0.026,
    bevelSegments: 4,
    curveSegments: 22,
  });
  triggerGeo.center();
  bendAroundX(triggerGeo, 0.58);
  disposables.push(triggerGeo);

  const triggerMat = new THREE.MeshPhysicalMaterial({
    color: 0xd9dee6,
    roughness: 0.78,
    metalness: 0.02,
    clearcoat: 0.12,
    clearcoatRoughness: 0.6,
    normalMap: gripMaps.normalMap,
    normalScale: new THREE.Vector2(0.35, 0.35),
    envMapIntensity: 1.0,
  });
  const bumperMat = new THREE.MeshPhysicalMaterial({
    color: 0xdde2e9,
    roughness: 0.62,
    metalness: 0.03,
    clearcoat: 0.24,
    clearcoatRoughness: 0.4,
    envMapIntensity: 1.05,
  });
  disposables.push(triggerMat, bumperMat);

  for (const side of [-1, 1] as const) {
    const bumper = registerMesh(
      new THREE.Mesh(bumperGeo, bumperMat),
      side < 0 ? 'BTN_LB' : 'BTN_RB',
      new THREE.Vector3(0, -0.5, 0.86),
      0.055,
    );
    bumper.position.set(side * 0.94, 0.2, -1.08);
    bumper.rotation.set(0.2, side * -0.12, 0);
    bumper.userData.pressRotation = new THREE.Vector3(-0.1, 0, 0);
    root.add(bumper);

    const trigger = registerMesh(
      new THREE.Mesh(triggerGeo, triggerMat),
      side < 0 ? 'BTN_LT' : 'BTN_RT',
      new THREE.Vector3(0, -0.2, 0.55),
      0.075,
    );
    trigger.position.set(side * 0.98, 0.03, -1.14);
    trigger.rotation.set(0.22, side * -0.1, 0);
    trigger.userData.pressRotation = new THREE.Vector3(-0.45, 0, 0);
    root.add(trigger);
  }

  root.rotation.x = 0.36;
  frameControllerOnStage(root);
  return { root, disposables };
}


/**
 * 3. Compact 65% Machined Aluminum Mechanical Gaming Keyboard
 */
function buildMechanicalKeyboard(maxAnisotropy: number): BuiltDeviceModel {
  const root = new THREE.Group();
  root.name = 'Keyboard_Mechanical_Studio';
  const disposables: Array<{ dispose: () => void }> = [];

  const brushedTex = createBrushedMetalTexture();
  const aluMat = new THREE.MeshPhysicalMaterial({
    color: 0x1b2230,
    metalness: 0.94,
    roughness: 0.17,
    bumpMap: brushedTex,
    bumpScale: 0.0035,
    clearcoat: 0.6,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.55,
  });
  const plateMat = new THREE.MeshStandardMaterial({
    color: 0x080b11,
    metalness: 0.62,
    roughness: 0.38,
    envMapIntensity: 0.9,
  });
  const underglowMat = new THREE.MeshStandardMaterial({
    color: 0xc9b6e8,
    emissive: 0x7c3aed,
    emissiveIntensity: 1.5,
    roughness: 0.16,
    metalness: 0.08,
  });
  disposables.push(brushedTex, aluMat, plateMat, underglowMat);

  // Sculpted mechanical keycap layout (5 rows, each summing cleanly to 13.8 units)
  const unit = 0.275;
  const gap = 0.03;
  const totalGridW = 13.8 * unit;
  const totalGridD = 5 * (unit + 0.015) - 0.015;
  const startX = -totalGridW / 2;
  const startZ = -totalGridD / 2 + unit / 2;

  // Beveled CNC aluminum unibody frame sized symmetrically around the keycap grid
  const caseW = totalGridW + 0.28;
  const caseD = totalGridD + 0.26;
  const caseGeo = new THREE.ExtrudeGeometry(roundedRectShape(caseW, caseD, 0.12), {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.05,
    bevelSegments: 4,
  });
  caseGeo.center();
  disposables.push(caseGeo);

  const chassis = registerMesh(new THREE.Mesh(caseGeo, aluMat), 'KEYBOARD_CHASSIS');
  chassis.rotation.x = -Math.PI / 2;
  root.add(chassis);

  // Recessed switch plate
  const plateGeo = new THREE.BoxGeometry(totalGridW + 0.08, 0.04, totalGridD + 0.08);
  disposables.push(plateGeo);
  const plate = new THREE.Mesh(plateGeo, plateMat);
  plate.position.y = 0.155;
  root.add(plate);

  // Per-key RGB backlight diffuser glowing through the keycap gaps (bloom source)
  const backlightTex = createRgbBacklightTexture();
  const backlightGeo = new THREE.PlaneGeometry(totalGridW, totalGridD);
  const backlightMat = new THREE.MeshBasicMaterial({
    map: backlightTex,
    transparent: true,
    opacity: 0.4,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  disposables.push(backlightTex, backlightGeo, backlightMat);
  const backlight = new THREE.Mesh(backlightGeo, backlightMat);
  backlight.name = 'KEYBOARD_RGB_BACKLIGHT';
  backlight.rotation.x = -Math.PI / 2;
  backlight.position.y = 0.177;
  root.add(backlight);

  // Subtle front accent LED strip
  const stripGeo = new THREE.BoxGeometry(totalGridW, 0.028, 0.03);
  disposables.push(stripGeo);
  const strip = new THREE.Mesh(stripGeo, underglowMat);
  strip.position.set(0, -0.05, caseD / 2 + 0.03);
  root.add(strip);

  interface KeySpec {
    id: string;
    label: string;
    widthU: number;
    accent?: boolean;
  }

  const rows: KeySpec[][] = [
    [
      { id: 'KEY_ESC', label: 'ESC', widthU: 1, accent: true },
      { id: 'KEY_1', label: '1', widthU: 1 },
      { id: 'KEY_2', label: '2', widthU: 1 },
      { id: 'KEY_3', label: '3', widthU: 1 },
      { id: 'KEY_4', label: '4', widthU: 1 },
      { id: 'KEY_5', label: '5', widthU: 1 },
      { id: 'KEY_6', label: '6', widthU: 1 },
      { id: 'KEY_7', label: '7', widthU: 1 },
      { id: 'KEY_8', label: '8', widthU: 1 },
      { id: 'KEY_9', label: '9', widthU: 1 },
      { id: 'KEY_0', label: '0', widthU: 1 },
      { id: 'KEY_MINUS', label: '-', widthU: 1 },
      { id: 'KEY_BACKSPACE', label: 'BKSP', widthU: 1.8 },
    ],
    [
      { id: 'KEY_TAB', label: 'TAB', widthU: 1.45 },
      { id: 'KEY_Q', label: 'Q', widthU: 1 },
      { id: 'KEY_W', label: 'W', widthU: 1, accent: true },
      { id: 'KEY_E', label: 'E', widthU: 1 },
      { id: 'KEY_R', label: 'R', widthU: 1 },
      { id: 'KEY_T', label: 'T', widthU: 1 },
      { id: 'KEY_Y', label: 'Y', widthU: 1 },
      { id: 'KEY_U', label: 'U', widthU: 1 },
      { id: 'KEY_I', label: 'I', widthU: 1 },
      { id: 'KEY_O', label: 'O', widthU: 1 },
      { id: 'KEY_P', label: 'P', widthU: 1 },
      { id: 'KEY_LBRACKET', label: '[', widthU: 1 },
      { id: 'KEY_RBRACKET', label: ']', widthU: 1.35 },
    ],
    [
      { id: 'KEY_CAPS', label: 'CAPS', widthU: 1.75 },
      { id: 'KEY_A', label: 'A', widthU: 1, accent: true },
      { id: 'KEY_S', label: 'S', widthU: 1, accent: true },
      { id: 'KEY_D', label: 'D', widthU: 1, accent: true },
      { id: 'KEY_F', label: 'F', widthU: 1 },
      { id: 'KEY_G', label: 'G', widthU: 1 },
      { id: 'KEY_H', label: 'H', widthU: 1 },
      { id: 'KEY_J', label: 'J', widthU: 1 },
      { id: 'KEY_K', label: 'K', widthU: 1 },
      { id: 'KEY_L', label: 'L', widthU: 1 },
      { id: 'KEY_SEMI', label: ';', widthU: 1 },
      { id: 'KEY_ENTER', label: 'ENTER', widthU: 2.05 },
    ],
    [
      { id: 'KEY_SHIFT', label: 'SHIFT', widthU: 2.2 },
      { id: 'KEY_Z', label: 'Z', widthU: 1 },
      { id: 'KEY_X', label: 'X', widthU: 1 },
      { id: 'KEY_C', label: 'C', widthU: 1 },
      { id: 'KEY_V', label: 'V', widthU: 1 },
      { id: 'KEY_B', label: 'B', widthU: 1 },
      { id: 'KEY_N', label: 'N', widthU: 1 },
      { id: 'KEY_M', label: 'M', widthU: 1 },
      { id: 'KEY_COMMA', label: ',', widthU: 1 },
      { id: 'KEY_DOT', label: '.', widthU: 1 },
      { id: 'KEY_RSHIFT', label: 'SHIFT', widthU: 2.6 },
    ],
    [
      { id: 'KEY_CTRL', label: 'CTRL', widthU: 1.35 },
      { id: 'KEY_WIN', label: 'CMD', widthU: 1.25 },
      { id: 'KEY_ALT', label: 'ALT', widthU: 1.25 },
      { id: 'KEY_SPACE', label: 'SPACE', widthU: 5.85 },
      { id: 'KEY_RALT', label: 'ALT', widthU: 1.25 },
      { id: 'KEY_FN', label: 'FN', widthU: 1.25 },
      { id: 'KEY_RCTRL', label: 'CTRL', widthU: 1.6 },
    ],
  ];

  const keySideMatBase = new THREE.MeshStandardMaterial({
    color: 0x161b26,
    roughness: 0.62,
    metalness: 0.08,
  });
  disposables.push(keySideMatBase);

  rows.forEach((row, rIdx) => {
    let cursorX = startX;
    const z = startZ + rIdx * (unit + 0.015);
    for (const key of row) {
      const w = key.widthU * unit - gap;
      const d = unit - gap;
      const h = 0.13;
      const geo = new THREE.BoxGeometry(w, h, d);
      disposables.push(geo);

      const bgHex = key.accent ? '#283145' : '#1b2130';
      const fgHex = key.accent ? '#e2e8f0' : '#94a3b8';
      const tex = createKeycapLegendTexture(key.label, bgHex, fgHex, maxAnisotropy, key.widthU);
      const topMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: tex,
        roughness: 0.5,
        metalness: 0.06,
        emissive: 0xffffff,
        emissiveMap: tex,
        emissiveIntensity: 0.16,
        envMapIntensity: 0.85,
      });
      const sideMat = keySideMatBase.clone();
      disposables.push(tex, topMat, sideMat);

      const mesh = registerMesh(
        new THREE.Mesh(geo, [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]),
        key.id,
        new THREE.Vector3(0, -1, 0),
        0.055,
      );
      mesh.position.set(cursorX + w / 2, 0.22, z);
      root.add(mesh);

      cursorX += key.widthU * unit;
    }
  });

  root.rotation.x = 0.36;
  return { root, disposables };
}


/**
 * 4. Aerodynamic Sculpted Gaming Mouse
 */
function buildGamingMouse(): BuiltDeviceModel {
  const root = new THREE.Group();
  root.name = 'Mouse_Gaming_Studio';
  const disposables: Array<{ dispose: () => void }> = [];

  const shellMat = new THREE.MeshPhysicalMaterial({
    color: 0x202634,
    roughness: 0.34,
    metalness: 0.16,
    clearcoat: 0.52,
    clearcoatRoughness: 0.22,
  });
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x10131b,
    roughness: 0.6,
    metalness: 0.25,
  });
  const wheelMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    metalness: 0.88,
    roughness: 0.24,
  });
  const accentGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffedd5,
    emissive: 0xf97316,
    emissiveIntensity: 1.5,
    roughness: 0.16,
    metalness: 0.05,
  });
  disposables.push(shellMat, baseMat, wheelMat, accentGlowMat);

  // Lower base silhouette
  const footprint = new THREE.Shape();
  footprint.moveTo(0, 1.38);
  footprint.bezierCurveTo(0.72, 1.38, 0.88, 0.62, 0.8, -0.32);
  footprint.bezierCurveTo(0.76, -1.04, 0.56, -1.36, 0, -1.38);
  footprint.bezierCurveTo(-0.56, -1.36, -0.76, -1.04, -0.8, -0.32);
  footprint.bezierCurveTo(-0.88, 0.62, -0.72, 1.38, 0, 1.38);

  const baseGeo = new THREE.ExtrudeGeometry(footprint, {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 5,
    curveSegments: 24,
  });
  baseGeo.center();
  disposables.push(baseGeo);
  const baseMesh = registerMesh(new THREE.Mesh(baseGeo, baseMat), 'MOUSE_BASE');
  baseMesh.rotation.x = -Math.PI / 2;
  baseMesh.position.y = -0.1;
  root.add(baseMesh);

  // Sculpted dorsal palm hump (ellipsoid dome)
  const humpGeo = new THREE.SphereGeometry(0.78, 36, 24);
  disposables.push(humpGeo);
  const hump = registerMesh(new THREE.Mesh(humpGeo, shellMat), 'MOUSE_PALM_SHELL');
  hump.scale.set(1.02, 0.68, 1.32);
  hump.position.set(0, 0.08, 0.34);
  root.add(hump);

  // Split cantilevered Left & Right Click Paddles (BTN_LMB, BTN_RMB)
  const paddleShape = roundedRectShape(0.62, 1.18, 0.14);
  const paddleGeo = new THREE.ExtrudeGeometry(paddleShape, {
    depth: 0.09,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.03,
    bevelSegments: 4,
  });
  paddleGeo.center();
  disposables.push(paddleGeo);

  const lmbMat = shellMat.clone();
  const rmbMat = shellMat.clone();
  disposables.push(lmbMat, rmbMat);

  const lmb = registerMesh(new THREE.Mesh(paddleGeo, lmbMat), 'BTN_LMB', new THREE.Vector3(0, -1, 0), 0.05);
  lmb.rotation.set(-Math.PI / 2 + 0.18, 0, 0.04);
  lmb.position.set(-0.37, 0.34, -0.64);
  lmb.userData.pressRotation = new THREE.Vector3(0.14, 0, 0);

  const rmb = registerMesh(new THREE.Mesh(paddleGeo, rmbMat), 'BTN_RMB', new THREE.Vector3(0, -1, 0), 0.05);
  rmb.rotation.set(-Math.PI / 2 + 0.18, 0, -0.04);
  rmb.position.set(0.37, 0.34, -0.64);
  rmb.userData.pressRotation = new THREE.Vector3(0.14, 0, 0);
  root.add(lmb, rmb);

  // Knurled metallic scroll wheel (BTN_MMB)
  const wheelGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.11, 28);
  disposables.push(wheelGeo);
  const wheel = registerMesh(new THREE.Mesh(wheelGeo, wheelMat.clone()), 'BTN_MMB', new THREE.Vector3(0, -1, 0), 0.04);
  wheel.rotation.z = Math.PI / 2;
  wheel.position.set(0, 0.38, -0.78);
  disposables.push(wheel.material as THREE.Material);
  root.add(wheel);

  // DPI cycle button
  const dpiGeo = new THREE.BoxGeometry(0.11, 0.06, 0.2);
  disposables.push(dpiGeo);
  const dpiBtn = registerMesh(new THREE.Mesh(dpiGeo, baseMat.clone()), 'BTN_DPI', new THREE.Vector3(0, -1, 0), 0.03);
  dpiBtn.position.set(0, 0.44, -0.4);
  disposables.push(dpiBtn.material as THREE.Material);
  root.add(dpiBtn);

  // Dual ergonomic thumb side buttons (BTN_SIDE_1, BTN_SIDE_2)
  const sideBtnGeo = new THREE.BoxGeometry(0.08, 0.11, 0.34);
  disposables.push(sideBtnGeo);

  const side1 = registerMesh(new THREE.Mesh(sideBtnGeo, wheelMat.clone()), 'BTN_SIDE_1', new THREE.Vector3(1, 0, 0), 0.04);
  side1.position.set(-0.82, 0.14, -0.26);
  side1.rotation.z = -0.15;

  const side2 = registerMesh(new THREE.Mesh(sideBtnGeo, wheelMat.clone()), 'BTN_SIDE_2', new THREE.Vector3(1, 0, 0), 0.04);
  side2.position.set(-0.82, 0.14, 0.16);
  side2.rotation.z = -0.15;

  disposables.push(side1.material as THREE.Material, side2.material as THREE.Material);
  root.add(side1, side2);

  // Rear subtle glowing tail light diffuser
  const arcGeo = new THREE.TorusGeometry(0.62, 0.02, 10, 32, Math.PI * 0.72);
  disposables.push(arcGeo);
  const rearGlow = new THREE.Mesh(arcGeo, accentGlowMat);
  rearGlow.rotation.x = Math.PI / 2;
  rearGlow.rotation.z = Math.PI * 0.14;
  rearGlow.position.set(0, -0.16, 0.8);
  root.add(rearGlow);

  // Optical sensor ring underneath (grounds the mouse on the desk mat)
  const sensorRingGeo = new THREE.RingGeometry(0.14, 0.24, 40);
  const sensorRingMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.35,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  disposables.push(sensorRingGeo, sensorRingMat);
  const sensorRing = new THREE.Mesh(sensorRingGeo, sensorRingMat);
  sensorRing.rotation.x = -Math.PI / 2;
  sensorRing.position.set(0, -0.225, -0.1);
  root.add(sensorRing);

  root.rotation.set(0.18, -0.35, 0);
  return { root, disposables };
}

/**
 * 5. iPad Pro Space-Black Landscape Touch Gaming Studio Model
 */
function buildIpadPro(maxAnisotropy: number): BuiltDeviceModel {
  const root = new THREE.Group();
  root.name = 'iPad_Pro_Studio';
  const disposables: Array<{ dispose: () => void }> = [];

  const brushedTex = createBrushedMetalTexture();
  const screenTex = createIosGlassScreenTexture(maxAnisotropy);

  const spaceBlackAlu = new THREE.MeshPhysicalMaterial({
    color: 0x161c26,
    metalness: 0.94,
    roughness: 0.18,
    bumpMap: brushedTex,
    bumpScale: 0.002,
    clearcoat: 0.55,
    clearcoatRoughness: 0.1,
    envMapIntensity: 1.55,
  });
  const bezelGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x04070d,
    roughness: 0.03,
    metalness: 0.12,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    envMapIntensity: 1.9,
  });
  const screenMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: screenTex,
    roughness: 0.05,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    emissive: 0xffffff,
    emissiveMap: screenTex,
    emissiveIntensity: 0.62,
    envMapIntensity: 1.0,
  });
  disposables.push(brushedTex, screenTex, spaceBlackAlu, bezelGlassMat, screenMat);

  // Unibody aluminum enclosure
  const width = 4.1;
  const height = 2.86;
  const bodyGeo = new THREE.ExtrudeGeometry(roundedRectShape(width, height, 0.22), {
    depth: 0.09,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 4,
  });
  bodyGeo.center();
  disposables.push(bodyGeo);
  const body = registerMesh(new THREE.Mesh(bodyGeo, spaceBlackAlu), 'IPAD_CHASSIS');
  body.rotation.x = -Math.PI / 2;
  root.add(body);

  // Front glass bezel layer
  const bezelGeo = new THREE.ExtrudeGeometry(roundedRectShape(width - 0.08, height - 0.08, 0.18), {
    depth: 0.015,
    bevelEnabled: false,
  });
  bezelGeo.center();
  disposables.push(bezelGeo);
  const bezel = new THREE.Mesh(bezelGeo, bezelGlassMat);
  bezel.rotation.x = -Math.PI / 2;
  bezel.position.y = 0.072;
  root.add(bezel);

  // Active OLED glass display surface
  const screenW = width - 0.34;
  const screenH = height - 0.34;
  const screenGeo = new THREE.PlaneGeometry(screenW, screenH);
  disposables.push(screenGeo);
  const screenMesh = registerMesh(new THREE.Mesh(screenGeo, screenMat), 'IPAD_SCREEN', new THREE.Vector3(0, -1, 0), 0);
  screenMesh.rotation.x = -Math.PI / 2;
  screenMesh.position.y = 0.085;
  root.add(screenMesh);

  // Landscape front camera dot & side aluminum buttons
  const camGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.005, 16);
  const camMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.1, metalness: 0.6 });
  const sideBtnGeo = new THREE.BoxGeometry(0.24, 0.036, 0.03);
  disposables.push(camGeo, camMat, sideBtnGeo);

  const camDot = new THREE.Mesh(camGeo, camMat);
  camDot.position.set(0, 0.084, -height / 2 + 0.09);
  root.add(camDot);

  const volUp = new THREE.Mesh(sideBtnGeo, spaceBlackAlu);
  volUp.position.set(1.25, 0.01, -height / 2 - 0.03);
  const volDown = new THREE.Mesh(sideBtnGeo, spaceBlackAlu);
  volDown.position.set(0.92, 0.01, -height / 2 - 0.03);
  root.add(volUp, volDown);

  // Container anchored right above the OLED surface for 3D Touch Ripples
  const rippleContainer = new THREE.Group();
  rippleContainer.name = 'IPAD_RIPPLE_CONTAINER';
  rippleContainer.position.y = 0.095;
  root.add(rippleContainer);

  // Sleek Apple keynote display tilt
  root.rotation.x = 0.68;

  return {
    root,
    ipadScreenInfo: {
      width: screenW,
      height: screenH,
      surfaceY: 0.095,
      container: rippleContainer,
    },
    disposables,
  };
}


/**
 * 6. Unified PC Gaming Desk Setup (Mechanical Keyboard + Ergonomic Gaming Mouse side-by-side)
 */
export function buildPcKeyboardMouse(
  maxAnisotropy: number,
  customKeyboard?: THREE.Group,
  customMouse?: THREE.Group,
): BuiltDeviceModel {
  const root = new THREE.Group();
  root.name = 'PC_Keyboard_Mouse_Studio';
  const disposables: Array<{ dispose: () => void }> = [];

  // Sleek stitched dark-slate studio desk-mat unifying keyboard & mouse on one stage
  const matW = 4.78;
  const matD = 1.86;
  const matGeo = new THREE.ExtrudeGeometry(roundedRectShape(matW, matD, 0.16), {
    depth: 0.036,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.014,
    bevelSegments: 3,
  });
  matGeo.center();
  const deskMatMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x141925,
    roughness: 0.84,
    metalness: 0.08,
    clearcoat: 0.08,
  });
  const trimGeo = new THREE.ExtrudeGeometry(roundedRectShape(matW + 0.04, matD + 0.04, 0.17), {
    depth: 0.02,
    bevelEnabled: false,
  });
  trimGeo.center();
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    emissive: 0x6366f1,
    emissiveIntensity: 0.25,
    roughness: 0.35,
    metalness: 0.65,
  });
  disposables.push(matGeo, deskMatMaterial, trimGeo, trimMat);

  const deskMat = registerMesh(new THREE.Mesh(matGeo, deskMatMaterial), 'PC_DESKMAT', new THREE.Vector3(0, -1, 0), 0);
  deskMat.rotation.x = -Math.PI / 2;
  deskMat.position.set(-0.16, -0.055, 0);
  root.add(deskMat);

  const deskTrim = new THREE.Mesh(trimGeo, trimMat);
  deskTrim.rotation.x = -Math.PI / 2;
  deskTrim.position.set(-0.16, -0.068, 0);
  root.add(deskTrim);

  // Left side: Mechanical Gaming Keyboard (procedural or custom GLB)
  if (customKeyboard) {
    customKeyboard.position.set(-0.76, -0.02, 0.02);
    root.add(customKeyboard);
  } else {
    const kb = buildMechanicalKeyboard(maxAnisotropy);
    kb.root.rotation.set(0, 0, 0);
    kb.root.scale.setScalar(0.78);
    kb.root.position.set(-0.68, 0.13, 0.02);
    root.add(kb.root);
    disposables.push(...kb.disposables);
  }

  // Right side: Sculpted Gaming Mouse (procedural or custom GLB)
  if (customMouse) {
    customMouse.position.set(1.88, -0.02, 0.04);
    root.add(customMouse);
  } else {
    const mouse = buildGamingMouse();
    mouse.root.rotation.set(0, -0.08, 0);
    mouse.root.scale.setScalar(0.52);
    mouse.root.position.set(1.62, 0.13, 0.04);
    root.add(mouse.root);
    disposables.push(...mouse.disposables);
  }

  // Shallow desk-like tilt so the rig reads as resting on the pedestal top
  root.rotation.x = 0.15;
  return { root, disposables };
}

export function buildProceduralDevice(
  deviceType: DeviceType,
  maxAnisotropy: number,
): BuiltDeviceModel {
  switch (deviceType) {
    case 'ps5':
      return buildPs5DualSense(maxAnisotropy);
    case 'xbox':
      return buildXboxSeriesX(maxAnisotropy);
    case 'pc':
      return buildPcKeyboardMouse(maxAnisotropy);
    case 'ipad':
      return buildIpadPro(maxAnisotropy);
  }
}


/* ------------------------------------------------------------------ *
 * DualSense — rebuilt to real Sony proportions
 * 1 unit = 100 mm · 160 × 66 × 106 mm · centred at the origin.
 * Face plane towards the viewer (+Z), Y up, X right.
 * ------------------------------------------------------------------ */
export function buildDualSenseAccurate(maxAnisotropy: number): BuiltDeviceModel {
  const root = new THREE.Group();
  root.name = 'PS5_DualSense_Accurate';
  const disposables: Array<{ dispose: () => void }> = [];

  const shellMat = new THREE.MeshPhysicalMaterial({
    color: 0xf2f4f8,
    roughness: 0.38,
    metalness: 0.04,
    clearcoat: 0.35,
    clearcoatRoughness: 0.3,
    envMapIntensity: 0.9,
  });
  const coreMat = new THREE.MeshPhysicalMaterial({
    color: 0x111318,
    roughness: 0.22,
    metalness: 0.24,
    clearcoat: 0.9,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.3,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x0d1015,
    roughness: 0.55,
    metalness: 0.12,
    envMapIntensity: 0.9,
  });
  const lightbarMat = new THREE.MeshStandardMaterial({
    color: 0x8ecbf0,
    emissive: 0x38bdf8,
    emissiveIntensity: 2.2,
    roughness: 0.14,
  });
  const padMat = new THREE.MeshPhysicalMaterial({
    color: 0xe8ecf3,
    roughness: 0.24,
    clearcoat: 0.7,
    clearcoatRoughness: 0.1,
    envMapIntensity: 1.1,
  });
  const stickMat = new THREE.MeshStandardMaterial({
    color: 0x0a0d12,
    roughness: 0.82,
    metalness: 0.05,
    envMapIntensity: 0.7,
  });
  disposables.push(shellMat, coreMat, darkMat, lightbarMat, padMat, stickMat);

  const button = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, name: string, x: number, y: number, z: number) => {
    disposables.push(geo);
    const mesh = registerMesh(new THREE.Mesh(geo, mat), name, new THREE.Vector3(0, 0, -1), 0.03);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };

  // 1 · White outer shell: face silhouette (160 mm wide, grips sweeping down 66 mm)
  const outline = new THREE.Shape();
  outline.moveTo(-0.62, 0.30);
  outline.bezierCurveTo(-0.44, 0.36, 0.44, 0.36, 0.62, 0.30);
  outline.bezierCurveTo(0.79, 0.24, 0.82, 0.02, 0.80, -0.10);
  // ergonomic outward-flared grip (18°) with a tapered tip
  outline.bezierCurveTo(0.78, -0.19, 0.70, -0.24, 0.56, -0.27);
  outline.bezierCurveTo(0.44, -0.30, 0.38, -0.33, 0.30, -0.33);
  outline.bezierCurveTo(0.24, -0.33, 0.22, -0.28, 0.18, -0.22);
  outline.bezierCurveTo(0.10, -0.12, -0.10, -0.12, -0.18, -0.22);
  outline.bezierCurveTo(-0.22, -0.28, -0.24, -0.33, -0.30, -0.33);
  outline.bezierCurveTo(-0.38, -0.33, -0.44, -0.30, -0.56, -0.27);
  outline.bezierCurveTo(-0.70, -0.24, -0.78, -0.19, -0.80, -0.10);
  outline.bezierCurveTo(-0.82, 0.02, -0.79, 0.24, -0.62, 0.30);

  const shellGeo = new THREE.ExtrudeGeometry(outline, {
    depth: 0.82,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.05,
    bevelSegments: 5,
    curveSegments: 26,
  });
  shellGeo.center();
  disposables.push(shellGeo);
  const shell = registerMesh(new THREE.Mesh(shellGeo, shellMat), 'CHASSIS_WHITE');
  shell.position.z = 0.02;
  root.add(shell);

  // 2 · Glossy black V-shaped centre plate over the front face
  const coreGeo = new THREE.ExtrudeGeometry(roundedRectShape(0.72, 0.2, 0.1), {
    depth: 0.06,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 3,
  });
  coreGeo.center();
  disposables.push(coreGeo);
  const core = registerMesh(new THREE.Mesh(coreGeo, coreMat), 'CHASSIS_CORE');
  core.position.set(0, -0.03, 0.47);
  root.add(core);

  // 3 · Trapezoidal floating touchpad (Y +0.14, top width 0.54 → 0.46)
  const padShape = new THREE.Shape();
  padShape.moveTo(-0.27, 0.06);
  padShape.lineTo(0.27, 0.06);
  padShape.lineTo(0.23, -0.06);
  padShape.lineTo(-0.23, -0.06);
  padShape.lineTo(-0.27, 0.06);
  const padGeo = new THREE.ExtrudeGeometry(padShape, {
    depth: 0.02,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  padGeo.center();
  const pad = button(root, padGeo, padMat, 'BTN_TOUCHPAD', 0, 0.185, 0.53);
  pad.rotation.x = -0.14;

  // 4 · Dual emissive lightbar strips hugging the touchpad edges
  for (const side of [-1, 1]) {
    const barGeo = new THREE.BoxGeometry(0.022, 0.17, 0.02);
    button(root, barGeo, lightbarMat, side < 0 ? 'LIGHTBAR_LEFT' : 'LIGHTBAR_RIGHT', side * 0.255, 0.185, 0.525);
  }

  // 5 · Symmetrical sticks on the inner bridge (X ±0.23)
  for (const side of [-1, 1]) {
    const socketGeo = new THREE.CylinderGeometry(0.105, 0.115, 0.03, 30);
    socketGeo.rotateX(Math.PI / 2);
    button(root, socketGeo, darkMat, side < 0 ? 'STICK_WELL_L' : 'STICK_WELL_R', side * 0.23, 0.03, 0.5);
    const capGeo = new THREE.CylinderGeometry(0.078, 0.092, 0.06, 30);
    capGeo.rotateX(Math.PI / 2);
    const cap = button(root, capGeo, stickMat, side < 0 ? 'BTN_L3' : 'BTN_R3', side * 0.23, 0.06, 0.545);
    cap.userData.pressDistance = 0.03;
    const dishGeo = new THREE.CylinderGeometry(0.06, 0.062, 0.012, 28);
    dishGeo.rotateX(Math.PI / 2);
    button(root, dishGeo, coreMat, side < 0 ? 'STICK_DISH_L' : 'STICK_DISH_R', side * 0.23, 0.088, 0.548);
  }

  // 6 · D-pad (X -0.46): four separate keys inside a circular recess
  const dpadWellGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.02, 30);
  dpadWellGeo.rotateX(Math.PI / 2);
  button(root, dpadWellGeo, darkMat, 'DPAD_WELL', -0.46, 0.19, 0.5);
  const dpadKeys: Array<[string, number, number]> = [
    ['BTN_DPAD_UP', 0, 0.065],
    ['BTN_DPAD_DOWN', 0, -0.065],
    ['BTN_DPAD_LEFT', -0.065, 0],
    ['BTN_DPAD_RIGHT', 0.065, 0],
  ];
  for (const [name, dx, dy] of dpadKeys) {
    const keyGeo = new THREE.BoxGeometry(dx === 0 ? 0.055 : 0.062, dy === 0 ? 0.055 : 0.062, 0.018);
    const key = button(root, keyGeo, shellMat.clone(), name, -0.46 + dx, 0.19 + dy, 0.512);
    key.userData.pressDistance = 0.022;
  }

  // 7 · Face buttons (X +0.46): four transparent caps in a diamond, dualsense glyphs
  const faceSpecs: Array<[string, string, number, number, number]> = [
    ['BTN_TRIANGLE', 'TRIANGLE', 0, 0.05, 0x4ade80],
    ['BTN_CIRCLE', 'CIRCLE', 0.05, 0, 0xf87171],
    ['BTN_CROSS', 'CROSS', 0, -0.05, 0x60a5fa],
    ['BTN_SQUARE', 'SQUARE', -0.05, 0, 0xf472b6],
  ];
  for (const [name, symbol, dx, dy, hex] of faceSpecs) {
    const tex = createButtonSymbolTexture(symbol, hex === 0x1e2636 ? '#dfe7f2' : '#dfe7f2', maxAnisotropy);
    disposables.push(tex);
    const capMat = new THREE.MeshPhysicalMaterial({
      color: 0x12161d,
      roughness: 0.12,
      clearcoat: 1,
      clearcoatRoughness: 0.04,
      emissive: hex,
      emissiveIntensity: 0.35,
      map: tex,
      envMapIntensity: 1.1,
    });
    disposables.push(capMat);
    const capGeo = new THREE.CylinderGeometry(0.043, 0.045, 0.026, 24);
    capGeo.rotateX(Math.PI / 2);
    const cap = button(root, capGeo, capMat, name, 0.46 + dx, 0.19 + dy, 0.508);
    cap.userData.pressDistance = 0.03;
    void symbol;
  }

  // 8 · Create / Options pills flanking the touchpad
  for (const side of [-1, 1]) {
    const pillGeo = new THREE.BoxGeometry(0.018, 0.06, 0.016);
    button(root, pillGeo, darkMat, side < 0 ? 'BTN_CREATE' : 'BTN_OPTIONS', side * 0.31, 0.19, 0.5);
  }

  // 9 · PS logo + mute strip between the sticks
  const psGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.024, 22);
  psGeo.rotateX(Math.PI / 2);
  button(root, psGeo, shellMat.clone(), 'BTN_PS', 0, 0.115, 0.51);
  const muteGeo = new THREE.BoxGeometry(0.12, 0.016, 0.02);
  button(root, muteGeo, darkMat, 'MUTE_BAR', 0, 0.07, 0.51);

  // 10 · Shoulders: white L1/R1 caps and hinged dark L2/R2 triggers at the rear
  for (const side of [-1, 1]) {
    const bumperGeo = new THREE.BoxGeometry(0.24, 0.045, 0.09);
    const bumper = button(root, bumperGeo, shellMat.clone(), side < 0 ? 'BTN_L1' : 'BTN_R1', side * 0.46, 0.31, -0.2);
    bumper.rotation.x = 0.35;
    const triggerGeo = new THREE.BoxGeometry(0.22, 0.05, 0.14);
    const trigger = button(root, triggerGeo, darkMat, side < 0 ? 'BTN_L2' : 'BTN_R2', side * 0.46, 0.26, -0.33);
    trigger.rotation.x = 0.32 + Math.PI * 0.1;
    trigger.userData.pressRotation = new THREE.Vector3(-0.42, 0, 0);
    trigger.userData.pressDistance = 0.05;
  }

  return { root, disposables };
}
