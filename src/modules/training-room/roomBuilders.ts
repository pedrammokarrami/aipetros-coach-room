/**
 * Architectural + station geometry for the AIPETROS training room.
 *
 * One continuous room: a motorised projection wall, a wall-mounted interactive
 * whiteboard and a console-selection island. Every interactive group carries
 * `userData.station` so the scene controller can raycast the physical objects.
 */
import * as THREE from 'three';
import type { PlatformId, StationId } from './types';
import type { RoomMaterialSet } from './roomTextures';
import { DEVICE_PLATFORMS } from '../gamepad/data/devices';

export const ROOM = {
  width: 10,
  depth: 12,
  height: 3.35,
  frontZ: -4.5,
  backZ: 7.5,
};

function roundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const shape = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  const radius = Math.min(r, w / 2 - 0.001, h / 2 - 0.001);
  shape.moveTo(x + radius, y);
  shape.lineTo(x + w - radius, y);
  shape.quadraticCurveTo(x + w, y, x + w, y + radius);
  shape.lineTo(x + w, y + h - radius);
  shape.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  shape.lineTo(x + radius, y + h);
  shape.quadraticCurveTo(x, y + h, x, y + h - radius);
  shape.lineTo(x, y + radius);
  shape.quadraticCurveTo(x, y, x + radius, y);
  return shape;
}

/** Soft-edged slab used for every manufactured part (no hard low-poly boxes). */
export function slab(
  w: number,
  h: number,
  d: number,
  r = 0.05,
  bevel = 0.012,
): THREE.ExtrudeGeometry {
  const geometry = new THREE.ExtrudeGeometry(roundedRectShape(w, h, r), {
    depth: Math.max(0.002, d - bevel * 2),
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geometry.center();
  geometry.computeVertexNormals();
  return geometry;
}

function textTexture(text: string, color = '#dfeaf4', accent = '#38bdf8'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = accent;
    ctx.fillRect(0, 104, 96, 6);
    ctx.fillStyle = color;
    ctx.font = '600 44px ui-sans-serif, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, canvas.width / 2, 56);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function labelPlane(text: string, width: number, accent: string): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, width / 4),
    new THREE.MeshBasicMaterial({
      map: textTexture(text, '#e6f1fa', accent),
      transparent: true,
      toneMapped: false,
    }),
  );
  return mesh;
}

export interface RoomArchitecture {
  group: THREE.Group;
  ceilLights: THREE.Mesh[];
  floor: THREE.Mesh;
}

/** Continuous room shell: floor, four walls, ceiling, trims and light tracks. */
export function buildArchitecture(materials: RoomMaterialSet): RoomArchitecture {
  const group = new THREE.Group();
  group.name = 'architecture';
  const { width, depth, height, frontZ, backZ } = ROOM;

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), materials.floor);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, (frontZ + backZ) / 2);
  floor.receiveShadow = true;
  group.add(floor);

  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), materials.ceiling);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, height, (frontZ + backZ) / 2);
  group.add(ceiling);

  const wallGeometry = new THREE.PlaneGeometry(width, height);
  const frontWall = new THREE.Mesh(wallGeometry, materials.wall);
  frontWall.position.set(0, height / 2, frontZ);
  frontWall.receiveShadow = true;
  group.add(frontWall);

  const backWall = new THREE.Mesh(wallGeometry, materials.wall);
  backWall.position.set(0, height / 2, backZ);
  backWall.rotation.y = Math.PI;
  group.add(backWall);

  const sideGeometry = new THREE.PlaneGeometry(depth, height);
  const leftWall = new THREE.Mesh(sideGeometry, materials.wall);
  leftWall.rotation.y = Math.PI / 2;
  leftWall.position.set(-width / 2, height / 2, (frontZ + backZ) / 2);
  leftWall.receiveShadow = true;
  group.add(leftWall);

  const rightWall = new THREE.Mesh(sideGeometry, materials.wall);
  rightWall.rotation.y = -Math.PI / 2;
  rightWall.position.set(width / 2, height / 2, (frontZ + backZ) / 2);
  rightWall.receiveShadow = true;
  group.add(rightWall);

  // Baseboards + dark wainscot band give the room architectural weight.
  const wainscot = new THREE.Mesh(
    new THREE.BoxGeometry(width, 0.42, 0.06),
    materials.darkPanel,
  );
  wainscot.position.set(0, 0.21, frontZ + 0.03);
  group.add(wainscot);

  // Vertical aluminium fins on the front wall flank the projection surface.
  [-4.35, 4.35].forEach((x) => {
    const fin = new THREE.Mesh(slab(0.16, height - 0.1, 0.16, 0.04), materials.aluminium);
    fin.position.set(x, height / 2, frontZ + 0.12);
    group.add(fin);
  });

  // Blue holographic light strips along both side walls.
  [-1, 1].forEach((side) => {
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.05, depth - 1.2),
      materials.trimLight,
    );
    strip.position.set(side * (width / 2 - 0.06), 2.42, (frontZ + backZ) / 2);
    group.add(strip);
  });

  // Ceiling track lights (emissive strips + real spot lights added by the scene).
  const ceilLights: THREE.Mesh[] = [];
  const track = new THREE.Mesh(
    new THREE.BoxGeometry(width - 1.4, 0.05, 0.14),
    materials.darkPanel,
  );
  track.position.set(0, height - 0.08, -1.4);
  group.add(track);

  for (let i = 0; i < 4; i += 1) {
    const can = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.11, 0.14, 20),
      materials.aluminium,
    );
    can.position.set(-3.3 + i * 2.2, height - 0.16, -1.4);
    group.add(can);

    const lens = new THREE.Mesh(
      new THREE.CircleGeometry(0.075, 20),
      new THREE.MeshBasicMaterial({ color: 0xd8ecff, toneMapped: false }),
    );
    lens.rotation.x = Math.PI / 2;
    lens.position.set(can.position.x, height - 0.235, -1.4);
    group.add(lens);
    ceilLights.push(lens);
  }

  // Glass balustrade at the back of the hall for depth.
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(6.6, 1.05),
    materials.glass,
  );
  glass.position.set(0, 0.62, backZ - 1.2);
  group.add(glass);

  const rail = new THREE.Mesh(new THREE.BoxGeometry(6.9, 0.06, 0.09), materials.aluminium);
  rail.position.set(0, 1.16, backZ - 1.2);
  group.add(rail);

  // Floating acoustic cloud above the audience area.
  for (let i = 0; i < 3; i += 1) {
    const cloud = new THREE.Mesh(slab(2.0, 0.1, 1.15, 0.06), materials.darkPanel);
    cloud.position.set(-2.4 + i * 2.4, height - 0.5, 2.6);
    cloud.rotation.x = Math.PI / 2;
    group.add(cloud);
  }

  // Instructor lectern: a real object the camera can pass near without clipping.
  const lectern = new THREE.Group();
  const lecternBody = new THREE.Mesh(slab(1.0, 1.05, 0.55, 0.05), materials.darkPanel);
  lecternBody.position.set(0, 0.53, 0);
  lecternBody.castShadow = true;
  lectern.add(lecternBody);
  const lecternTop = new THREE.Mesh(slab(1.12, 0.06, 0.62, 0.03), materials.aluminium);
  lecternTop.position.set(0, 1.08, 0);
  lectern.add(lecternTop);
  const lecternGlow = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.015, 0.03), materials.trimLight);
  lecternGlow.position.set(0, 0.98, 0.3);
  lectern.add(lecternGlow);
  lectern.position.set(-4.35, 0, -3.1);
  lectern.rotation.y = Math.PI / 2.6;
  group.add(lectern);

  return { group, ceilLights, floor };
}

export interface ProjectorStation {
  group: THREE.Group;
  projectorBody: THREE.Mesh;
  lens: THREE.Mesh;
  lensGlow: THREE.MeshBasicMaterial;
  screenMesh: THREE.Mesh;
  screenMaterial: THREE.MeshBasicMaterial;
  beam: THREE.Mesh;
  beamMaterial: THREE.MeshBasicMaterial;
  spot: THREE.SpotLight;
  screenCenter: THREE.Vector3;
  lensPosition: THREE.Vector3;
}

export function buildProjectorStation(materials: RoomMaterialSet): ProjectorStation {
  const group = new THREE.Group();
  group.name = 'zone-projector';

  const screenCenter = new THREE.Vector3(-1.75, 1.72, ROOM.frontZ + 0.12);
  const screenW = 3.5;
  const screenH = 1.97;

  // Projection frame.
  const frame = new THREE.Mesh(slab(screenW + 0.18, screenH + 0.18, 0.12, 0.04), materials.screenFrame);
  frame.position.copy(screenCenter);
  frame.position.z += 0.03;
  group.add(frame);

  const screenMaterial = new THREE.MeshBasicMaterial({ color: 0x0a0f16, toneMapped: false });
  const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(screenW, screenH), screenMaterial);
  screenMesh.position.copy(screenCenter);
  screenMesh.position.z += 0.1;
  screenMesh.userData.station = 'projector' as StationId;
  screenMesh.userData.part = 'screen';
  group.add(screenMesh);

  // Mounting arm + ceiling bracket.
  const bracket = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.16, 18), materials.aluminium);
  bracket.position.set(-1.75, ROOM.height - 0.1, -2.6);
  group.add(bracket);

  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.5, 14), materials.aluminium);
  arm.position.set(-1.75, ROOM.height - 0.42, -2.6);
  group.add(arm);

  // Projector body: machined aluminium shell with a dark vented chassis.
  const projector = new THREE.Group();
  projector.position.set(-1.75, ROOM.height - 0.72, -2.6);
  projector.rotation.x = -0.34;

  const shell = new THREE.Mesh(slab(0.62, 0.2, 0.44, 0.06), materials.aluminium);
  shell.castShadow = true;
  projector.add(shell);

  const chassis = new THREE.Mesh(slab(0.58, 0.15, 0.4, 0.05), materials.darkPanel);
  chassis.position.y = -0.03;
  projector.add(chassis);

  const lensRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.095, 0.07, 26),
    materials.screenFrame,
  );
  lensRing.rotation.x = Math.PI / 2;
  lensRing.position.set(0, 0, 0.24);
  projector.add(lensRing);

  const lensGlow = new THREE.MeshBasicMaterial({
    color: 0x9fd4ff,
    transparent: true,
    opacity: 0,
    toneMapped: false,
  });
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.065, 26), lensGlow);
  lens.position.set(0, 0, 0.283);
  projector.add(lens);

  const ventGlow = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 0.012, 0.02),
    materials.accentLight,
  );
  ventGlow.position.set(0, 0.09, 0.225);
  projector.add(ventGlow);

  group.add(projector);
  projector.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.userData.station = 'projector' as StationId;
      child.userData.part = 'projector';
    }
  });
  shell.userData.part = 'projector';

  const lensPosition = new THREE.Vector3(-1.75, ROOM.height - 0.72, -2.6 + 0.3);

  // Volumetric beam cone from lens to the screen.
  const beamLength = lensPosition.distanceTo(screenCenter);
  const beamRadius = Math.max(screenW, screenH) * 0.46;
  const beamMaterial = new THREE.MeshBasicMaterial({
    color: 0x9cc9ff,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const beam = new THREE.Mesh(new THREE.ConeGeometry(beamRadius, beamLength, 28, 1, true), beamMaterial);
  beam.position.copy(lensPosition).lerp(screenCenter, 0.5);
  beam.quaternion.setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    lensPosition.clone().sub(screenCenter).normalize(),
  );
  group.add(beam);

  const spot = new THREE.SpotLight(0xbcd8ff, 0, 12, 0.42, 0.55, 1.4);
  spot.position.copy(lensPosition);
  spot.target.position.copy(screenCenter);
  group.add(spot);
  group.add(spot.target);

  return {
    group,
    projectorBody: shell,
    lens,
    lensGlow,
    screenMesh,
    screenMaterial,
    beam,
    beamMaterial,
    spot,
    screenCenter,
    lensPosition,
  };
}

export interface WhiteboardStation {
  group: THREE.Group;
  boardMesh: THREE.Mesh;
  boardMaterial: THREE.MeshStandardMaterial;
  boardLight: BoardLightLike;
  markerTray: THREE.Mesh;
}

/** Minimal structural typing for the board fill light (intensity + position). */
export interface BoardLightLike {
  intensity: number;
  position: THREE.Vector3;
}

export function buildWhiteboardStation(materials: RoomMaterialSet): WhiteboardStation {
  const group = new THREE.Group();
  group.name = 'zone-whiteboard';

  const boardW = 3.3;
  const boardH = 1.86;
  const center = new THREE.Vector3(1.95, 1.75, ROOM.frontZ + 0.14);

  const frame = new THREE.Mesh(slab(boardW + 0.14, boardH + 0.14, 0.1, 0.03), materials.aluminium);
  frame.position.copy(center);
  frame.position.z -= 0.02;
  group.add(frame);

  const boardMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.32,
    metalness: 0.04,
  });
  const boardMesh = new THREE.Mesh(new THREE.PlaneGeometry(boardW, boardH), boardMaterial);
  boardMesh.position.copy(center);
  boardMesh.position.z += 0.04;
  boardMesh.userData.station = 'whiteboard' as StationId;
  boardMesh.userData.part = 'board';
  group.add(boardMesh);

  // Aluminium pen tray.
  const markerTray = new THREE.Mesh(slab(boardW + 0.1, 0.07, 0.11, 0.02), materials.aluminium);
  markerTray.position.set(center.x, center.y - boardH / 2 - 0.08, center.z + 0.03);
  markerTray.userData.station = 'whiteboard' as StationId;
  group.add(markerTray);

  // Two markers as physical props.
  const markerColors = [0x2b7fff, 0xff5a5a];
  markerColors.forEach((color, idx) => {
    const marker = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.18, 12),
      new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.2 }),
    );
    marker.rotation.z = Math.PI / 2;
    marker.position.set(center.x - 0.6 + idx * 0.12, center.y - boardH / 2 - 0.02, center.z + 0.08);
    group.add(marker);
  });

  const boardLight = {
    intensity: 0,
    position: new THREE.Vector3(center.x, 2.6, ROOM.frontZ + 1.2),
  };

  return { group, boardMesh, boardMaterial, boardLight, markerTray };
}

export interface ConsoleStation {
  group: THREE.Group;
  platforms: Array<{ id: PlatformId; group: THREE.Group; pedestal: THREE.Mesh }>;
  desk: THREE.Mesh;
  center: THREE.Vector3;
}

function buildPs5Hardware(materials: RoomMaterialSet): THREE.Group {
  const group = new THREE.Group();
  const shellMaterial = new THREE.MeshPhysicalMaterial({
    color: 0xf2f5f8,
    roughness: 0.35,
    metalness: 0.05,
    clearcoat: 0.6,
    clearcoatRoughness: 0.25,
  });
  const left = new THREE.Mesh(slab(0.07, 0.44, 0.27, 0.05, 0.008), shellMaterial);
  left.position.set(-0.17, 0.22, 0);
  left.rotation.z = -0.03;
  group.add(left);

  const right = new THREE.Mesh(slab(0.07, 0.44, 0.27, 0.05, 0.008), shellMaterial);
  right.position.set(0.17, 0.22, 0);
  right.rotation.z = 0.03;
  group.add(right);

  const core = new THREE.Mesh(slab(0.2, 0.42, 0.235, 0.03), materials.rubber);
  core.position.set(0, 0.22, 0);
  group.add(core);

  const light = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.26, 0.006), materials.trimLight);
  light.position.set(-0.12, 0.24, 0.14);
  group.add(light);

  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.17, 0.19, 0.018, 28),
    materials.aluminium,
  );
  base.position.y = 0.009;
  group.add(base);
  return group;
}

function buildXboxHardware(materials: RoomMaterialSet): THREE.Group {
  const group = new THREE.Group();
  const body = new THREE.Mesh(slab(0.2, 0.4, 0.2, 0.035, 0.01), materials.rubber);
  body.position.y = 0.2;
  group.add(body);

  const ventRing = new THREE.Mesh(
    new THREE.RingGeometry(0.055, 0.075, 32),
    new THREE.MeshStandardMaterial({
      color: 0x0a1410,
      emissive: new THREE.Color(0x1f9e5a),
      emissiveIntensity: 0.55,
      roughness: 0.6,
    }),
  );
  ventRing.rotation.x = -Math.PI / 2;
  ventRing.position.y = 0.402;
  group.add(ventRing);

  const ventInner = new THREE.Mesh(
    new THREE.CircleGeometry(0.055, 24),
    new THREE.MeshStandardMaterial({ color: 0x05090a, roughness: 0.85 }),
  );
  ventInner.rotation.x = -Math.PI / 2;
  ventInner.position.y = 0.401;
  group.add(ventInner);

  const accent = new THREE.Mesh(
    new THREE.BoxGeometry(0.002, 0.18, 0.05),
    new THREE.MeshStandardMaterial({
      color: 0x09120d,
      emissive: new THREE.Color(0x22c55e),
      emissiveIntensity: 1.1,
    }),
  );
  accent.position.set(0.1, 0.2, -0.02);
  group.add(accent);
  return group;
}

function buildPcHardware(materials: RoomMaterialSet): THREE.Group {
  const group = new THREE.Group();
  const chassis = new THREE.Mesh(slab(0.22, 0.42, 0.44, 0.03, 0.01), materials.darkPanel);
  chassis.position.set(0, 0.21, 0);
  group.add(chassis);

  const glassPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(0.36, 0.34),
    materials.glass,
  );
  glassPanel.rotation.y = -Math.PI / 2;
  glassPanel.position.set(0.111, 0.22, 0);
  group.add(glassPanel);

  const gpu = new THREE.Mesh(slab(0.03, 0.07, 0.28, 0.01), materials.aluminium);
  gpu.position.set(0.02, 0.2, -0.02);
  group.add(gpu);

  const rgb = new THREE.Mesh(
    new THREE.BoxGeometry(0.004, 0.02, 0.3),
    new THREE.MeshStandardMaterial({
      color: 0x0a0d18,
      emissive: new THREE.Color(0xa78bfa),
      emissiveIntensity: 1.5,
    }),
  );
  rgb.position.set(0.0, 0.35, 0);
  group.add(rgb);

  const keyboard = new THREE.Mesh(slab(0.34, 0.016, 0.13, 0.012), materials.rubber);
  keyboard.position.set(0.34, 0.008, 0.16);
  group.add(keyboard);

  const mouse = new THREE.Mesh(slab(0.06, 0.03, 0.1, 0.028), materials.rubber);
  mouse.position.set(0.54, 0.015, 0.1);
  group.add(mouse);
  return group;
}

function buildMobileHardware(materials: RoomMaterialSet): THREE.Group {
  const group = new THREE.Group();
  const stand = new THREE.Mesh(slab(0.18, 0.02, 0.14, 0.03), materials.aluminium);
  stand.position.y = 0.01;
  group.add(stand);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.26, 0.03), materials.aluminium);
  arm.position.set(0, 0.14, -0.03);
  arm.rotation.x = -0.12;
  group.add(arm);

  const tablet = new THREE.Mesh(slab(0.3, 0.22, 0.014, 0.02, 0.004), materials.screenFrame);
  tablet.position.set(0, 0.29, 0.01);
  tablet.rotation.x = -0.16;
  group.add(tablet);

  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.278, 0.198),
    new THREE.MeshBasicMaterial({ color: 0x123047, toneMapped: false }),
  );
  screen.position.set(0, 0.29, 0.019);
  screen.rotation.x = -0.16;
  group.add(screen);

  const hud = new THREE.Mesh(
    new THREE.PlaneGeometry(0.09, 0.05),
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.55,
      toneMapped: false,
    }),
  );
  hud.position.set(0.05, 0.27, 0.021);
  hud.rotation.x = -0.16;
  group.add(hud);
  return group;
}

export function buildConsoleStation(materials: RoomMaterialSet): ConsoleStation {
  const group = new THREE.Group();
  group.name = 'zone-console';

  // Kept near the room's centre and close to the camera, so the island and its
  // four pedestals fall inside the fixed framing on every screen.
  const center = new THREE.Vector3(1.55, 0, 0.35);

  // Console island: dark plinth with an aluminium lip and glass front.
  const desk = new THREE.Mesh(slab(2.7, 0.72, 1.15, 0.06, 0.014), materials.darkPanel);
  desk.position.set(center.x, 0.36, center.z);
  desk.castShadow = true;
  desk.receiveShadow = true;
  group.add(desk);

  const lip = new THREE.Mesh(slab(2.78, 0.05, 1.2, 0.03), materials.aluminium);
  lip.position.set(center.x, 0.735, center.z);
  group.add(lip);

  const frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.5), materials.glass);
  frontGlass.position.set(center.x, 0.4, center.z + 0.579);
  group.add(frontGlass);

  const underGlow = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 0.014, 1.06),
    materials.trimLight,
  );
  underGlow.position.set(center.x, 0.02, center.z);
  group.add(underGlow);

  const builders: Record<PlatformId, (m: RoomMaterialSet) => THREE.Group> = {
    ps5: buildPs5Hardware,
    xbox: buildXboxHardware,
    pc: buildPcHardware,
    ipad: buildMobileHardware,
  };

  const platforms: ConsoleStation['platforms'] = [];
  const order: PlatformId[] = ['ps5', 'xbox', 'pc', 'ipad'];

  order.forEach((id, idx) => {
    const meta = DEVICE_PLATFORMS.find((entry) => entry.id === id);
    const accent = new THREE.Color(meta?.accentHex ?? '#38bdf8');
    const platformGroup = new THREE.Group();
    const x = center.x - 0.96 + idx * 0.64;
    const z = center.z - 0.18;

    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.26, 0.022, 34),
      new THREE.MeshStandardMaterial({
        color: 0x0b1017,
        emissive: accent.clone().multiplyScalar(0.55),
        emissiveIntensity: 0.75,
        roughness: 0.45,
        metalness: 0.5,
      }),
    );
    pedestal.position.set(x, 0.762, z);
    platformGroup.add(pedestal);

    const hardware = builders[id](materials);
    hardware.position.set(x, 0.772, z);
    hardware.rotation.y = -0.22;
    platformGroup.add(hardware);

    const label = labelPlane(meta?.brandName ?? id.toUpperCase(), 0.4, meta?.accentHex ?? '#38bdf8');
    label.position.set(x, 0.772, z + 0.42);
    label.rotation.x = -Math.PI / 2.6;
    platformGroup.add(label);

    platformGroup.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.userData.station = 'console' as StationId;
        child.userData.platform = id;
      }
    });
    platformGroup.userData.station = 'console' as StationId;
    platformGroup.userData.platform = id;

    group.add(platformGroup);
    platforms.push({ id, group: platformGroup, pedestal });
  });

  // Wall signage above the island.
  const sign = labelPlane('CONSOLE TRAINING', 1.5, '#38bdf8');
  sign.position.set(center.x, 2.55, center.z - 0.62);
  group.add(sign);

  return { group, platforms, desk, center };
}

export interface InteractiveEntry {
  mesh: THREE.Object3D;
  station: StationId;
  platform?: PlatformId;
}

export function collectInteractives(
  projector: ProjectorStation,
  whiteboard: WhiteboardStation,
  consoleStation: ConsoleStation,
): THREE.Object3D[] {
  const list: THREE.Object3D[] = [
    projector.screenMesh,
    projector.lens,
    projector.projectorBody,
    whiteboard.boardMesh,
    whiteboard.markerTray,
  ];
  consoleStation.platforms.forEach((platform) => {
    list.push(platform.group);
    list.push(platform.pedestal);
  });
  return list;
}