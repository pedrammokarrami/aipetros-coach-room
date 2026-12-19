import * as THREE from 'three';
import { createBrushedMetalTexture, createContactShadowTexture } from './proceduralTextures';

export interface StudioStageSystem {
  group: THREE.Group;
  pedestalTopY: number;
  setNeonColor: (hex: string) => void;
  spawnShockwave: (hex: string) => void;
  update: (dt: number) => boolean;
  dispose: () => void;
}

/**
 * Minimal dark studio base: a soft matte floor, one satin plinth and a contact
 * shadow. No rings, grids, halos or shockwaves — the controller and the hands
 * holding it are the only things that should draw the eye.
 */
export function createStudioStage(_maxAnisotropy: number): StudioStageSystem {
  const group = new THREE.Group();
  group.name = 'StudioStage';

  const brushedTex = createBrushedMetalTexture();
  const shadowTex = createContactShadowTexture();

  const pedestalTopY = -0.78;
  const floorY = -1.04;

  // Matte studio floor
  const floorGeo = new THREE.PlaneGeometry(64, 64);
  const floorMat = new THREE.MeshPhysicalMaterial({
    color: 0x080b11,
    roughness: 0.62,
    metalness: 0.35,
    clearcoat: 0.25,
    clearcoatRoughness: 0.5,
    envMapIntensity: 0.55,
  });
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.y = floorY;
  floorMesh.receiveShadow = true;
  group.add(floorMesh);

  // Plain satin plinth — no emissive trim
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(2.65, 0.0),
    new THREE.Vector2(2.58, 0.06),
    new THREE.Vector2(2.42, 0.09),
    new THREE.Vector2(2.34, 0.22),
    new THREE.Vector2(2.24, 0.26),
    new THREE.Vector2(0.0, 0.26),
  ];
  const pedestalGeo = new THREE.LatheGeometry(profile, 96);
  const pedestalMat = new THREE.MeshPhysicalMaterial({
    color: 0x0c0f15,
    metalness: 0.86,
    roughness: 0.38,
    clearcoat: 0.3,
    clearcoatRoughness: 0.4,
    bumpMap: brushedTex,
    bumpScale: 0.002,
    envMapIntensity: 0.9,
  });
  const pedestalMesh = new THREE.Mesh(pedestalGeo, pedestalMat);
  pedestalMesh.position.y = floorY;
  pedestalMesh.receiveShadow = true;
  pedestalMesh.castShadow = true;
  group.add(pedestalMesh);

  // Soft contact shadow grounding the hardware
  const contactGeo = new THREE.CircleGeometry(1.9, 64);
  const contactMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
  });
  const contactMesh = new THREE.Mesh(contactGeo, contactMat);
  contactMesh.rotation.x = -Math.PI / 2;
  contactMesh.position.y = pedestalTopY + 0.018;
  group.add(contactMesh);

  const aoGeo = new THREE.CircleGeometry(2.5, 64);
  const aoMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
  });
  const aoMesh = new THREE.Mesh(aoGeo, aoMat);
  aoMesh.rotation.x = -Math.PI / 2;
  aoMesh.position.y = floorY + 0.006;
  group.add(aoMesh);

  return {
    group,
    pedestalTopY,
    // Decorative colour accents and press shockwaves were intentionally removed
    setNeonColor: () => {},
    spawnShockwave: () => {},
    update: () => false,
    dispose() {
      brushedTex.dispose();
      shadowTex.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      pedestalGeo.dispose();
      pedestalMat.dispose();
      contactGeo.dispose();
      contactMat.dispose();
      aoGeo.dispose();
      aoMat.dispose();
    },
  };
}
