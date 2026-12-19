import * as THREE from 'three';
import type { DeviceType } from '../types/trainer';

export interface MeshIsland {
  mesh: THREE.Mesh;
  center: THREE.Vector3;
  normal: THREE.Vector3;
  radius: number;
  count: number;
  min: THREE.Vector3;
  max: THREE.Vector3;
}

const NEIGHBOURS: Array<[number, number, number]> = [];
for (let x = -1; x <= 1; x += 1) {
  for (let y = -1; y <= 1; y += 1) {
    for (let z = -1; z <= 1; z += 1) {
      if (x !== 0 || y !== 0 || z !== 0) NEIGHBOURS.push([x, y, z]);
    }
  }
}

/**
 * Splits the loaded hardware into connected vertex islands (one per real cap,
 * stick or shell part) and returns each island's exact centroid, average normal
 * and radius, straight from the asset's own geometry.
 */
export function extractMeshIslands(root: THREE.Object3D): MeshIsland[] {
  root.updateMatrixWorld(true);
  const islands: MeshIsland[] = [];

  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;
    const geom = mesh.geometry as THREE.BufferGeometry;
    const position = geom.getAttribute('position');
    if (!position) return;
    const normal = geom.getAttribute('normal');
    const normalMatrix = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);

    const box = new THREE.Box3().setFromObject(mesh);
    const size = box.getSize(new THREE.Vector3());
    const span = Math.max(size.x, size.y, size.z, 0.001);
    const cell = Math.max(span / 22, 0.0015);

    interface Cell {
      center: THREE.Vector3;
      normal: THREE.Vector3;
      count: number;
      min: THREE.Vector3;
      max: THREE.Vector3;
    }

    const cells = new Map<string, number>();
    const list: Cell[] = [];
    const parent: number[] = [];
    const v = new THREE.Vector3();
    const n = new THREE.Vector3();

    const find = (index: number): number => {
      let i = index;
      while (parent[i] !== i) {
        parent[i] = parent[parent[i]];
        i = parent[i];
      }
      return i;
    };

    for (let i = 0; i < position.count; i += 1) {
      v.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
      const key = `${Math.round(v.x / cell)},${Math.round(v.y / cell)},${Math.round(v.z / cell)}`;
      let index = cells.get(key);
      if (index === undefined) {
        index = list.length;
        list.push({
          center: new THREE.Vector3(),
          normal: new THREE.Vector3(),
          count: 0,
          min: v.clone(),
          max: v.clone(),
        });
        parent.push(index);
        cells.set(key, index);
      }
      const accumulator = list[index];
      accumulator.center.add(v);
      accumulator.count += 1;
      accumulator.min.min(v);
      accumulator.max.max(v);
      if (normal) {
        n.fromBufferAttribute(normal, i).applyMatrix3(normalMatrix);
        if (n.lengthSq() > 1e-8) accumulator.normal.add(n.normalize());
      }
    }

    // Union touching cells so large parts stay whole
    for (const [key, index] of cells) {
      const [cx, cy, cz] = key.split(',').map((part) => Number(part));
      for (const [ox, oy, oz] of NEIGHBOURS) {
        const neighbour = cells.get(`${cx + ox},${cy + oy},${cz + oz}`);
        if (neighbour === undefined) continue;
        const ra = find(index);
        const rb = find(neighbour);
        if (ra !== rb) parent[rb] = ra;
      }
    }

    const grouped = new Map<number, MeshIsland>();
    list.forEach((accumulator, index) => {
      const rootIndex = find(index);
      let island = grouped.get(rootIndex);
      if (!island) {
        island = {
          mesh,
          center: new THREE.Vector3(),
          normal: new THREE.Vector3(),
          radius: 0,
          count: 0,
          min: new THREE.Vector3(Infinity, Infinity, Infinity),
          max: new THREE.Vector3(-Infinity, -Infinity, -Infinity),
        };
        grouped.set(rootIndex, island);
      }
      island.center.add(accumulator.center);
      island.normal.add(accumulator.normal);
      island.count += accumulator.count;
      island.min.min(accumulator.min);
      island.max.max(accumulator.max);
    });

    for (const island of grouped.values()) {
      if (island.count < 10) continue;
      island.center.divideScalar(island.count);
      if (island.normal.lengthSq() > 1e-8) island.normal.normalize();
      else island.normal.set(0, 1, 0);
      const islandBox = island.max.clone().sub(island.min);
      island.radius = Math.max(islandBox.x, islandBox.y, islandBox.z) / 2;
      islands.push(island);
    }
  });

  return islands;
}

function clusterOf(list: MeshIsland[], threshold: number): MeshIsland[] {
  let best: MeshIsland[] = [];
  for (const seed of list) {
    const neighbours = list.filter(
      (other) => other.center.distanceTo(seed.center) <= threshold,
    );
    if (neighbours.length > best.length) best = neighbours;
  }
  return best;
}

function sortFaceButtons(cluster: MeshIsland[]) {
  const sortedY = [...cluster].sort((a, b) => b.center.y - a.center.y);
  const sortedX = [...cluster].sort((a, b) => b.center.x - a.center.x);
  return { top: sortedY[0], bottom: sortedY[sortedY.length - 1], right: sortedX[0], left: sortedX[sortedX.length - 1] };
}

/**
 * Binds every standard control to the exact centre of a real island, using the
 * asset's own geometry (island positions, normals and sizes) for identification.
 */
export function solveButtonAnchors(
  root: THREE.Object3D,
  device: DeviceType,
): Map<string, { point: THREE.Vector3; normal: THREE.Vector3 }> {
  const anchors = new Map<string, { point: THREE.Vector3; normal: THREE.Vector3 }>();
  const islands = extractMeshIslands(root);
  if (islands.length === 0) return anchors;

  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const span = Math.max(size.x, size.y, size.z, 0.5);
  const center = box.getCenter(new THREE.Vector3());

  const front = islands.filter((island) => island.normal.z > 0.35);
  const small = front.filter((island) => island.radius < span * 0.045);
  const large = front.filter((island) => island.radius >= span * 0.045);

  const put = (id: string, island: MeshIsland) => {
    anchors.set(id, { point: island.center.clone(), normal: island.normal.clone() });
  };

  if (device === 'ps5') {
    const faceCluster = clusterOf(
      small.filter((island) => island.center.x >= center.x),
      span * 0.13,
    );
    if (faceCluster.length >= 4) {
      const { top, bottom, right, left } = sortFaceButtons(faceCluster);
      put('BTN_TRIANGLE', top);
      put('BTN_CIRCLE', right);
      put('BTN_CROSS', bottom);
      put('BTN_SQUARE', left);
    }

    const dpadCluster = clusterOf(
      small.filter((island) => island.center.x < center.x),
      span * 0.13,
    );
    if (dpadCluster.length >= 4) {
      const { top, bottom, right, left } = sortFaceButtons(dpadCluster);
      put('BTN_DPAD_UP', top);
      put('BTN_DPAD_RIGHT', right);
      put('BTN_DPAD_DOWN', bottom);
      put('BTN_DPAD_LEFT', left);
    }

    const surfaceRight = large.filter((island) => island.center.x >= center.x);
    let touchpad: MeshIsland | null = null;
    if (surfaceRight.length > 0) {
      touchpad = surfaceRight.reduce((a, b) =>
        a.center.distanceTo(center) <= b.center.distanceTo(center) ? a : b,
      );
      put('BTN_TOUCHPAD', touchpad);
    }

    const roundLarge = large.filter((island) => island !== touchpad);
    if (roundLarge.length >= 2) {
      const sticks = [...roundLarge]
        .filter((island) => Math.abs(island.center.y - center.y) < span * 0.3)
        .sort((a, b) => a.center.x - b.center.x);
      if (sticks.length >= 2) {
        put('BTN_L3', sticks[0]);
        put('BTN_R3', sticks[sticks.length - 1]);
      }
    }

    // Centre-bottom micro buttons: PS sits central, Create / Options flank it
    const micro = small
      .filter((island) => island.normal.z > 0.5 && island.center.y < center.y)
      .sort((a, b) => a.center.y - b.center.y);
    if (micro.length > 0) put('BTN_PS', micro[0]);
    if (micro.length > 1) put('BTN_CREATE', micro[1]);
    if (micro.length > 2) put('BTN_OPTIONS', micro[2]);

    const topIslands = islands.filter((island) => island.normal.y > 0.25);
    const bumpers = topIslands
      .filter((island) => island.center.z < center.z + span * 0.4)
      .sort((a, b) => a.center.x - b.center.x);
    if (bumpers.length >= 2) {
      put('BTN_L1', bumpers[0]);
      put('BTN_R1', bumpers[bumpers.length - 1]);
    }
    const triggers = topIslands
      .filter((island) => island.center.y > center.y + span * 0.3)
      .sort((a, b) => a.center.x - b.center.x);
    if (triggers.length >= 2) {
      put('BTN_L2', triggers[0]);
      put('BTN_R2', triggers[triggers.length - 1]);
    }
  } else if (device === 'xbox') {
    const abxyMesh = islands.find((island) => /abxy/i.test(island.mesh.name));
    if (abxyMesh) {
      // Subdivide the asset's real ABXY plate at its own cap spacing
      const offset = abxyMesh.radius * 0.55;
      const { center: c } = abxyMesh;
      put('BTN_Y', { ...abxyMesh, center: new THREE.Vector3(c.x, c.y + offset, c.z) });
      put('BTN_A', { ...abxyMesh, center: new THREE.Vector3(c.x, c.y - offset, c.z) });
      put('BTN_X', { ...abxyMesh, center: new THREE.Vector3(c.x - offset, c.y, c.z) });
      put('BTN_B', { ...abxyMesh, center: new THREE.Vector3(c.x + offset, c.y, c.z) });
    } else {
      const faceCluster = clusterOf(
        small.filter((island) => island.center.x >= center.x),
        span * 0.15,
      );
      if (faceCluster.length >= 4) {
        const { top, bottom, right, left } = sortFaceButtons(faceCluster);
        put('BTN_Y', top);
        put('BTN_B', right);
        put('BTN_A', bottom);
        put('BTN_X', left);
      }
    }

    const dpadMesh = islands.find((island) => /d-?pad/i.test(island.mesh.name));
    if (dpadMesh) {
      const { center: c } = dpadMesh;
      put('BTN_DPAD_UP', { ...dpadMesh, center: new THREE.Vector3(c.x, c.y + dpadMesh.radius * 0.5, c.z) });
      put('BTN_DPAD_DOWN', { ...dpadMesh, center: new THREE.Vector3(c.x, c.y - dpadMesh.radius * 0.5, c.z) });
      put('BTN_DPAD_LEFT', { ...dpadMesh, center: new THREE.Vector3(c.x - dpadMesh.radius * 0.5, c.y, c.z) });
      put('BTN_DPAD_RIGHT', { ...dpadMesh, center: new THREE.Vector3(c.x + dpadMesh.radius * 0.5, c.y, c.z) });
    }

    const sticksMesh = islands.find((island) => /thumbsticks/i.test(island.mesh.name));
    if (sticksMesh) {
      const { center: c } = sticksMesh;
      put('BTN_LS', { ...sticksMesh, center: new THREE.Vector3(c.x - span * 0.12, c.y + span * 0.1, c.z) });
      put('BTN_RS', { ...sticksMesh, center: new THREE.Vector3(c.x + span * 0.12, c.y - span * 0.1, c.z) });
    }

    const bumperMesh = islands.find((island) => /bumpers/i.test(island.mesh.name));
    if (bumperMesh) {
      const { center: c } = bumperMesh;
      put('BTN_LB', { ...bumperMesh, center: new THREE.Vector3(c.x - span * 0.25, c.y, c.z) });
      put('BTN_RB', { ...bumperMesh, center: new THREE.Vector3(c.x + span * 0.25, c.y, c.z) });
    }

    const triggerMesh = islands.find((island) => /triggers/i.test(island.mesh.name));
    if (triggerMesh) {
      const { center: c } = triggerMesh;
      put('BTN_LT', { ...triggerMesh, center: new THREE.Vector3(c.x - span * 0.26, c.y, c.z) });
      put('BTN_RT', { ...triggerMesh, center: new THREE.Vector3(c.x + span * 0.26, c.y, c.z) });
    }

    const smallButtonsMesh = islands.find((island) => /view-menu-share/i.test(island.mesh.name));
    if (smallButtonsMesh) {
      const { center: c } = smallButtonsMesh;
      put('BTN_VIEW', { ...smallButtonsMesh, center: new THREE.Vector3(c.x - span * 0.05, c.y, c.z) });
      put('BTN_MENU', { ...smallButtonsMesh, center: new THREE.Vector3(c.x + span * 0.05, c.y, c.z) });
      put('BTN_SHARE', { ...smallButtonsMesh, center: new THREE.Vector3(c.x, c.y - span * 0.05, c.z) });
    }

    const nexusMesh = islands.find((island) => /nexus/i.test(island.mesh.name));
    if (nexusMesh) put('BTN_XBOX', nexusMesh);
  }

  return anchors;
}
