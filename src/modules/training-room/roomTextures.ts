/**
 * Procedural PBR textures + materials for the training room.
 *
 * Everything is generated at runtime (no image downloads, no VRAM-heavy maps)
 * so first paint stays fast on iPhone while still giving the architectural
 * surfaces real roughness/metalness variation instead of flat colours.
 */
import * as THREE from 'three';

const cache = new Map<string, THREE.Texture>();

function canvasOf(size: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas context unavailable');
  return { canvas, ctx };
}

function finish(
  cacheKey: string,
  canvas: HTMLCanvasElement,
  repeat: [number, number],
  srgb: boolean,
): THREE.Texture {
  const cached = cache.get(cacheKey);
  if (cached) return cached;
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat[0], repeat[1]);
  texture.anisotropy = 4;
  texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.needsUpdate = true;
  cache.set(cacheKey, texture);
  return texture;
}

/** Dark polished architectural floor with large-format slab seams. */
export function floorTexture(): THREE.Texture {
  if (cache.has('floor')) return cache.get('floor')!;
  const size = 512;
  const { canvas, ctx } = canvasOf(size);
  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#151a21');
  grad.addColorStop(0.55, '#101419');
  grad.addColorStop(1, '#0b0e13');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Fine aggregate speckle keeps the floor from reading as a flat plane.
  for (let i = 0; i < 2600; i += 1) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const a = 0.012 + Math.random() * 0.03;
    ctx.fillStyle = Math.random() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a * 2})`;
    ctx.fillRect(x, y, 1.4, 1.4);
  }

  // Slab joints.
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.lineWidth = 2;
  for (let i = 1; i < 3; i += 1) {
    ctx.beginPath();
    ctx.moveTo((size / 3) * i, 0);
    ctx.lineTo((size / 3) * i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, (size / 3) * i);
    ctx.lineTo(size, (size / 3) * i);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 3; i += 1) {
    ctx.beginPath();
    ctx.moveTo((size / 3) * i + 2, 0);
    ctx.lineTo((size / 3) * i + 2, size);
    ctx.stroke();
  }
  return finish('floor', canvas, [4, 3], true);
}

/** Dark micro-perforated acoustic wall panel. */
export function wallTexture(): THREE.Texture {
  if (cache.has('wall')) return cache.get('wall')!;
  const size = 256;
  const { canvas, ctx } = canvasOf(size);
  ctx.fillStyle = '#12161c';
  ctx.fillRect(0, 0, size, size);
  for (let y = 4; y < size; y += 8) {
    for (let x = 4; x < size; x += 8) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.beginPath();
      ctx.arc(x, y, 1.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.035)';
      ctx.beginPath();
      ctx.arc(x, y - 1.4, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return finish('wall', canvas, [6, 2], true);
}

/** Stretched horizontal streaks used as a roughness map for brushed metal. */
export function brushedRoughness(): THREE.Texture {
  if (cache.has('brushed')) return cache.get('brushed')!;
  const size = 256;
  const { canvas, ctx } = canvasOf(size);
  ctx.fillStyle = '#7a7a7a';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 900; i += 1) {
    const y = Math.random() * size;
    const value = 90 + Math.random() * 90;
    ctx.strokeStyle = `rgba(${value},${value},${value},0.35)`;
    ctx.lineWidth = Math.random() * 1.4 + 0.3;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y + (Math.random() - 0.5) * 1.6);
    ctx.stroke();
  }
  return finish('brushed', canvas, [1, 1], false);
}

/** Linear ceiling grille with recessed slots. */
export function ceilingGrille(): THREE.Texture {
  if (cache.has('grille')) return cache.get('grille')!;
  const size = 256;
  const { canvas, ctx } = canvasOf(size);
  ctx.fillStyle = '#0d1117';
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 12) {
    const grd = ctx.createLinearGradient(0, y, 0, y + 8);
    grd.addColorStop(0, 'rgba(255,255,255,0.05)');
    grd.addColorStop(0.5, 'rgba(0,0,0,0.75)');
    grd.addColorStop(1, 'rgba(255,255,255,0.03)');
    ctx.fillStyle = grd;
    ctx.fillRect(0, y, size, 8);
  }
  return finish('grille', canvas, [8, 8], true);
}

export interface RoomMaterialSet {
  floor: THREE.MeshStandardMaterial;
  wall: THREE.MeshStandardMaterial;
  ceiling: THREE.MeshStandardMaterial;
  aluminium: THREE.MeshStandardMaterial;
  darkPanel: THREE.MeshStandardMaterial;
  glass: THREE.MeshPhysicalMaterial;
  trimLight: THREE.MeshStandardMaterial;
  accentLight: THREE.MeshStandardMaterial;
  rubber: THREE.MeshStandardMaterial;
  screenFrame: THREE.MeshStandardMaterial;
}

/** Warm cream plaster — the studio's light architectural wall. */
export function creamWallTexture(): THREE.Texture {
  if (cache.has('cream-wall')) return cache.get('cream-wall')!;
  const size = 512;
  const { canvas, ctx } = canvasOf(size);
  ctx.fillStyle = '#f6f1e4';
  ctx.fillRect(0, 0, size, size);

  // Soft plaster mottling.
  for (let i = 0; i < 2400; i += 1) {
    const a = 0.01 + Math.random() * 0.035;
    ctx.fillStyle = Math.random() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(120,110,92,${a})`;
    ctx.fillRect(Math.random() * size, Math.random() * size, 2.2, 2.2);
  }

  // Faint architectural panel joints.
  ctx.strokeStyle = 'rgba(120,110,92,0.12)';
  ctx.lineWidth = 1.4;
  for (let x = 0; x <= size; x += 128) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, size);
    ctx.stroke();
  }
  for (let y = 0; y <= size; y += 170) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
  }

  return finish('cream-wall', canvas, [2, 2], true);
}

/** Premium material palette: glass, brushed aluminium, dark architecture. */
export function buildMaterials(): RoomMaterialSet {
  const brushed = brushedRoughness();

  return {
    floor: new THREE.MeshStandardMaterial({
      color: 0x1a2028,
      map: floorTexture(),
      roughness: 0.36,
      metalness: 0.22,
    }),
    wall: new THREE.MeshStandardMaterial({
      color: 0x1a1f28,
      map: wallTexture(),
      roughness: 0.68,
      metalness: 0.12,
    }),
    ceiling: new THREE.MeshStandardMaterial({
      color: 0x141a22,
      map: ceilingGrille(),
      roughness: 0.88,
      metalness: 0.12,
    }),
    aluminium: new THREE.MeshStandardMaterial({
      color: 0xb7bdc6,
      metalness: 0.94,
      roughness: 0.3,
      roughnessMap: brushed,
      envMapIntensity: 1.15,
    }),
    darkPanel: new THREE.MeshStandardMaterial({
      color: 0x171c24,
      metalness: 0.45,
      roughness: 0.42,
      envMapIntensity: 0.8,
    }),
    glass: new THREE.MeshPhysicalMaterial({
      color: 0xa9c9d8,
      metalness: 0,
      roughness: 0.06,
      transparent: true,
      opacity: 0.17,
      transmission: 0,
      side: THREE.DoubleSide,
      envMapIntensity: 1.5,
      depthWrite: false,
    }),
    trimLight: new THREE.MeshStandardMaterial({
      color: 0x0a0f16,
      emissive: new THREE.Color(0x2b7fff),
      emissiveIntensity: 1.15,
      metalness: 0.3,
      roughness: 0.5,
    }),
    accentLight: new THREE.MeshStandardMaterial({
      color: 0x0b1219,
      emissive: new THREE.Color(0x39d0ff),
      emissiveIntensity: 0.9,
      metalness: 0.2,
      roughness: 0.55,
    }),
    rubber: new THREE.MeshStandardMaterial({
      color: 0x0a0c10,
      roughness: 0.92,
      metalness: 0.04,
    }),
    screenFrame: new THREE.MeshStandardMaterial({
      color: 0x0c1016,
      metalness: 0.55,
      roughness: 0.35,
    }),
  };
}

export function disposeCachedTextures(): void {
  for (const texture of cache.values()) texture.dispose();
  cache.clear();
}