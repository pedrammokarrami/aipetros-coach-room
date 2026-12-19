import * as THREE from 'three';

/**
 * Cinematic dark studio backdrop for the WebGL stage.
 * Rendered as a full-screen gradient: near-black void, cool overhead pool of light
 * and a warm counter glow, so the hardware silhouettes read cleanly without a flat
 * light-grey page behind the canvas.
 */
export function createStudioBackdropTexture(): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const base = ctx.createLinearGradient(0, 0, 0, size);
  base.addColorStop(0, '#22355c');
  base.addColorStop(0.42, '#152647');
  base.addColorStop(0.78, '#0c1a33');
  base.addColorStop(1, '#071224');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  // Cool overhead studio softbox spill (upper-left rim)
  const coolPool = ctx.createRadialGradient(
    size * 0.32,
    size * 0.1,
    size * 0.02,
    size * 0.32,
    size * 0.1,
    size * 0.72,
  );
  coolPool.addColorStop(0, 'rgba(96, 165, 250, 0.16)');
  coolPool.addColorStop(0.42, 'rgba(59, 130, 246, 0.05)');
  coolPool.addColorStop(1, 'rgba(59, 130, 246, 0)');
  ctx.fillStyle = coolPool;
  ctx.fillRect(0, 0, size, size);

  // Warm magenta counter-light spill (upper-right)
  const warmPool = ctx.createRadialGradient(
    size * 0.78,
    size * 0.2,
    size * 0.02,
    size * 0.78,
    size * 0.2,
    size * 0.55,
  );
  warmPool.addColorStop(0, 'rgba(232, 121, 249, 0.11)');
  warmPool.addColorStop(0.45, 'rgba(217, 70, 239, 0.04)');
  warmPool.addColorStop(1, 'rgba(217, 70, 239, 0)');
  ctx.fillStyle = warmPool;
  ctx.fillRect(0, 0, size, size);

  // Deep horizon band that grounds the pedestal in the void
  const horizon = ctx.createLinearGradient(0, size * 0.52, 0, size * 0.78);
  horizon.addColorStop(0, 'rgba(15, 23, 42, 0)');
  horizon.addColorStop(0.6, 'rgba(30, 58, 95, 0.1)');
  horizon.addColorStop(1, 'rgba(2, 4, 10, 0)');
  ctx.fillStyle = horizon;
  ctx.fillRect(0, size * 0.5, size, size * 0.3);

  // Fine sensor-style grain so the gradient never bands on OLED panels
  const grain = ctx.getImageData(0, 0, size, size);
  const data = grain.data;
  for (let i = 0; i < data.length; i += 4) {
    const n = (Math.random() - 0.5) * 3.2;
    data[i] = Math.max(0, Math.min(255, data[i] + n));
    data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + n));
    data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + n));
  }
  ctx.putImageData(grain, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export interface DarkStudioEnvironment {
  renderTarget: THREE.WebGLRenderTarget;
  dispose: () => void;
}

/**
 * Builds a bespoke dark studio IBL: a black cyclorama lit by a few huge emissive
 * softbox cards (cool cyan rim, warm magenta rim, overhead key, amber kicker).
 * Captured through PMREM so chrome trims, glass screens and triggers pick up
 * long, cinematic studio streaks instead of a flat neutral room.
 */
export function buildDarkStudioEnvironment(
  renderer: THREE.WebGLRenderer,
): DarkStudioEnvironment {
  const envScene = new THREE.Scene();
  const disposables: Array<{ dispose: () => void }> = [];

  const roomGeo = new THREE.BoxGeometry(70, 40, 70);
  const roomMat = new THREE.MeshBasicMaterial({
    color: 0x04060a,
    side: THREE.BackSide,
    toneMapped: false,
  });
  envScene.add(new THREE.Mesh(roomGeo, roomMat));
  disposables.push(roomGeo, roomMat);

  const addSoftbox = (
    width: number,
    height: number,
    hex: string,
    gain: number,
    position: [number, number, number],
  ) => {
    const geo = new THREE.PlaneGeometry(width, height);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(hex).multiplyScalar(gain),
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const card = new THREE.Mesh(geo, mat);
    card.position.set(position[0], position[1], position[2]);
    card.lookAt(0, 0, 0);
    envScene.add(card);
    disposables.push(geo, mat);
  };

  // Overhead key softbox & specular streak (kept low so white shells never blow out)
  addSoftbox(18, 12, '#dbeafe', 1.9, [0, 15, 2]);
  addSoftbox(7, 1.8, '#f8fbff', 2.4, [0, 10, 12]);
  // Cool cyan rim strip (back-left) & magenta rim strip (back-right)
  addSoftbox(4, 24, '#38bdf8', 1.7, [-17, 5, -8]);
  addSoftbox(4, 20, '#e879f9', 1.35, [17, 4, -7]);
  // Warm amber low kicker for the underside bevels
  addSoftbox(13, 2.4, '#f59e0b', 0.9, [1, -2.6, 16]);
  // Faint floor bounce so downward faces are not crushed to pure black
  addSoftbox(32, 32, '#0a1018', 0.5, [0, -6, 0]);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const renderTarget = pmrem.fromScene(envScene, 0.035);
  pmrem.dispose();

  envScene.clear();
  for (const item of disposables) item.dispose();

  return {
    renderTarget,
    dispose: () => renderTarget.dispose(),
  };
}
