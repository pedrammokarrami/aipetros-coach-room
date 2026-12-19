import * as THREE from 'three';

interface PartRecord {
  mesh: THREE.Mesh;
  basePosition: THREE.Vector3;
  /** Offset expressed in the mesh's own parent space, so it survives hierarchy/scaling */
  offset: THREE.Vector3;
  original: THREE.Material | THREE.Material[];
  volume: number;
}

export interface InspectSystem {
  /** 0 = assembled, 1 = fully exploded */
  setExploded: (on: boolean) => void;
  setXRay: (on: boolean) => void;
  /** Damped spring step; returns true while anything is still moving */
  update: (dt: number) => boolean;
  rebuild: (root: THREE.Object3D) => void;
  dispose: () => void;
}

function createXRayMaterial(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: 0x9fd8ff,
    emissive: 0x2563eb,
    emissiveIntensity: 0.4,
    roughness: 0.2,
    metalness: 0,
    transparent: true,
    opacity: 0.22,
    clearcoat: 1,
    clearcoatRoughness: 0.06,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

/**
 * Exploded-view + X-ray inspection for the loaded hardware.
 *
 * Each real sub-mesh separates along its own direction from the model centre. The
 * offset is computed in world units and converted into the mesh's parent space, so
 * the separation is identical no matter how the asset's nodes are scaled, rotated
 * or nested. X-ray picks the outer shell by volume when the asset has no
 * semantic node names (e.g. the DualSense's `defaultMaterial` meshes).
 */
export function createInspectSystem(): InspectSystem {
  const parts: PartRecord[] = [];
  const xrayMaterial = createXRayMaterial();
  let amount = 0;
  let target = 0;
  let xray = false;
  let shellMeshes: THREE.Mesh[] = [];

  const applyXRay = (on: boolean) => {
    xray = on;
    for (const part of parts) {
      const isShell = shellMeshes.includes(part.mesh);
      if (isShell) {
        part.mesh.material = on ? xrayMaterial : part.original;
      } else if (on) {
        part.mesh.material = part.original;
      } else {
        part.mesh.material = part.original;
      }
    }
  };

  return {
    rebuild(root) {
      parts.length = 0;
      shellMeshes = [];
      root.updateMatrixWorld(true);

      const box = new THREE.Box3().setFromObject(root);
      const modelCentre = box.getCenter(new THREE.Vector3());
      const modelSize = box.getSize(new THREE.Vector3());
      const worldSpan = Math.max(modelSize.x, modelSize.y, modelSize.z, 0.5);

      root.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (!mesh.isMesh) return;

        const meshBox = new THREE.Box3().setFromObject(mesh);
        const meshCentre = meshBox.getCenter(new THREE.Vector3());
        const meshSize = meshBox.getSize(new THREE.Vector3());
        // Own geometry extents (not the subtree) so parts are ranked by real size
        mesh.geometry.computeBoundingBox();
        const ownBox = mesh.geometry.boundingBox;
        const ownSize = ownBox ? ownBox.getSize(new THREE.Vector3()) : meshSize;
        const direction = meshCentre.clone().sub(modelCentre);
        if (direction.lengthSq() < 1e-6) {
          direction.set(meshCentre.x >= modelCentre.x ? 1 : -1, 0.35, 0);
        }
        direction.normalize();

        // Separated exactly 0.16 × model span in world units, then mapped into the
        // mesh's parent space so nested/scaled nodes move by that real distance.
        const worldTargetPoint = meshCentre.clone().addScaledVector(direction, worldSpan * 0.16);
        const parent = mesh.parent;
        const offset = parent
          ? parent.worldToLocal(worldTargetPoint).sub(mesh.position)
          : direction.multiplyScalar(worldSpan * 0.16);

        parts.push({
          mesh,
          basePosition: mesh.position.clone(),
          offset,
          original: mesh.material,
          volume: Math.max(1e-6, ownSize.x * ownSize.y * ownSize.z),
        });
      });

      // X-ray targets the outer shell: named shell parts when present, otherwise
      // the single largest real geometry of the asset (the shell).
      const named = parts.filter((part) =>
        /case|shell|body|grip|door|chassis/i.test(part.mesh.name),
      );
      if (named.length > 0) {
        shellMeshes = named.map((part) => part.mesh);
      } else {
        const sorted = [...parts].sort((a, b) => b.volume - a.volume);
        shellMeshes = [sorted[0].mesh];
      }
    },
    setExploded(on) {
      target = on ? 1 : 0;
    },
    setXRay(on) {
      applyXRay(on);
    },
    update(dt) {
      let moving = false;
      if (Math.abs(target - amount) > 0.0002) {
        amount += (target - amount) * Math.min(1, dt * 8);
        moving = true;
      } else if (amount !== target) {
        amount = target;
        moving = true;
      }
      for (const part of parts) {
        part.mesh.position.copy(part.basePosition).addScaledVector(part.offset, amount);
      }
      if (xray) {
        xrayMaterial.opacity = 0.18 + Math.sin(performance.now() * 0.0016) * 0.04;
        moving = true;
      }
      return moving;
    },
    dispose() {
      xrayMaterial.dispose();
      parts.length = 0;
      shellMeshes = [];
    },
  };
}
