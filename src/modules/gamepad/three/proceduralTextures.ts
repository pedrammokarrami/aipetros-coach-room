import * as THREE from 'three';

/**
 * Generates a tileable brushed-metal bump / roughness micro-texture.
 */
export function createBrushedMetalTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    const shade = 112 + Math.floor((Math.sin(y * 0.73) * 0.5 + 0.5) * 32);
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.fillRect(0, y, size, 1);
  }
  for (let i = 0; i < 600; i++) {
    const x = (i * 47) % size;
    const y = (i * 89) % size;
    const w = 18 + (i % 54);
    const v = i % 2 === 0 ? 156 : 96;
    ctx.fillStyle = `rgba(${v},${v},${v},0.22)`;
    ctx.fillRect(x, y, w, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a soft radial contact shadow disc texture.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.06,
    size / 2,
    size / 2,
    size * 0.48,
  );
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.34)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a subtle radial-faded studio floor grid texture inspired by Astro Bot's controller showcase.
 */
export function createStudioFloorGridTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);

  const step = 32;
  // Fine cool-cyan holographic grid calibrated for the dark studio floor
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i <= size; i += step) {
    ctx.moveTo(i + 0.5, 0);
    ctx.lineTo(i + 0.5, size);
    ctx.moveTo(0, i + 0.5);
    ctx.lineTo(size, i + 0.5);
  }
  ctx.stroke();

  // Major studio calibration lines every 4 cells
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.26)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let i = 0; i <= size; i += step * 4) {
    ctx.moveTo(i + 0.5, 0);
    ctx.lineTo(i + 0.5, size);
    ctx.moveTo(0, i + 0.5);
    ctx.lineTo(size, i + 0.5);
  }
  ctx.stroke();

  // Concentric calibration arcs around stage center
  const cx = size / 2;
  const cy = size / 2;
  ctx.strokeStyle = 'rgba(96, 165, 250, 0.34)';
  ctx.lineWidth = 1.25;
  for (const r of [145, 240, 340, 440]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Radial vignette mask so grid dissolves cleanly into dark studio void
  ctx.globalCompositeOperation = 'destination-in';
  const mask = ctx.createRadialGradient(cx, cy, size * 0.08, cx, cy, size * 0.49);
  mask.addColorStop(0, 'rgba(255,255,255,0.95)');
  mask.addColorStop(0.55, 'rgba(255,255,255,0.5)');
  mask.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, size, size);
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates crisp PlayStation symbol textures (Cross, Circle, Square, Triangle) or Xbox ABXY legends.
 * A 512px cap with a radial sheen keeps the glyph razor sharp on close-up camera angles.
 */
export function createButtonSymbolTexture(
  symbol: 'cross' | 'circle' | 'square' | 'triangle' | 'A' | 'B' | 'X' | 'Y' | 'PS' | 'XBOX',
  bgHex: string,
  fgHex: string,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, size, size);

  // Button-cap shading: brighter towards the crown, soft falloff at the rim so the
  // printed glyph reads as sitting on a real moulded cap rather than a flat sticker.
  const cap = ctx.createRadialGradient(size * 0.4, size * 0.34, size * 0.04, size * 0.5, size * 0.5, size * 0.62);
  cap.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
  cap.addColorStop(0.55, 'rgba(255, 255, 255, 0.04)');
  cap.addColorStop(1, 'rgba(0, 0, 0, 0.24)');
  ctx.fillStyle = cap;
  ctx.fillRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;

  ctx.strokeStyle = fgHex;
  ctx.fillStyle = fgHex;
  ctx.lineWidth = 32;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (symbol === 'cross') {
    const r = 92;
    ctx.beginPath();
    ctx.moveTo(cx - r, cy - r);
    ctx.lineTo(cx + r, cy + r);
    ctx.moveTo(cx + r, cy - r);
    ctx.lineTo(cx - r, cy + r);
    ctx.stroke();
  } else if (symbol === 'circle') {
    ctx.beginPath();
    ctx.arc(cx, cy, 100, 0, Math.PI * 2);
    ctx.stroke();
  } else if (symbol === 'square') {
    const s = 172;
    ctx.strokeRect(cx - s / 2, cy - s / 2, s, s);
  } else if (symbol === 'triangle') {
    ctx.beginPath();
    ctx.moveTo(cx, cy - 104);
    ctx.lineTo(cx + 104, cy + 80);
    ctx.lineTo(cx - 104, cy + 80);
    ctx.closePath();
    ctx.stroke();
  } else if (symbol === 'XBOX') {
    ctx.lineWidth = 28;
    ctx.beginPath();
    ctx.arc(cx, cy, 148, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 76, cy - 76);
    ctx.quadraticCurveTo(cx, cy - 8, cx + 76, cy + 88);
    ctx.moveTo(cx + 76, cy - 76);
    ctx.quadraticCurveTo(cx, cy - 8, cx - 76, cy + 88);
    ctx.stroke();
  } else if (symbol === 'PS') {
    ctx.font = '700 144px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PS', cx, cy + 8);
  } else {
    ctx.font = '700 236px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(symbol, cx, cy + 12);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates crisp mechanical keycap top-surface legend texture with aspect-ratio awareness
 * so wide keys (SPACE, SHIFT, ENTER) never stretch horizontally.
 */
export function createKeycapLegendTexture(
  legend: string,
  bgHex: string,
  fgHex: string,
  maxAnisotropy: number,
  widthUnits = 1,
): THREE.CanvasTexture {
  const height = 128;
  const width = Math.max(128, Math.round(height * widthUnits));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, width, height);

  // Subtle top-surface concave keycap dish shading
  const sheen = ctx.createLinearGradient(0, 0, 0, height);
  sheen.addColorStop(0, 'rgba(255,255,255,0.08)');
  sheen.addColorStop(0.5, 'rgba(0,0,0,0.04)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.14)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, width, height);

  // Subtle crisp top-edge chamfer highlight
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, width - 8, height - 8);

  if (legend === 'SPACE') {
    // Minimalist machined stabilizer accent line for the Spacebar
    ctx.fillStyle = fgHex;
    ctx.globalAlpha = 0.55;
    ctx.fillRect(width * 0.34, height * 0.48, width * 0.32, 5);
    ctx.globalAlpha = 1;
  } else if (legend) {
    ctx.fillStyle = fgHex;
    const fontSize = legend.length > 3 ? 30 : legend.length > 1 ? 34 : 46;
    ctx.font = `600 ${fontSize}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(legend, width / 2, height / 2 + 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(4, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates the iPad Pro display: a vivid next-gen game frame (glowing planet
 * horizon, atmospheric haze, tactical HUD) that reads as a live OLED panel and
 * feeds the bloom pass through the screen's emissive map.
 */
export function createIpadScreenTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const width = 1024;
  const height = 720;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // 1. Deep space gradient
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#04070f');
  bg.addColorStop(0.42, '#071326');
  bg.addColorStop(1, '#0a2038');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // 2. Star field
  for (let i = 0; i < 260; i++) {
    const sx = (i * 137.5) % width;
    const sy = (i * 89.7) % (height * 0.62);
    const r = (i % 5) * 0.35 + 0.5;
    ctx.fillStyle = `rgba(190, 225, 255, ${0.14 + ((i * 31) % 60) / 160})`;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Glowing planet horizon
  const planetR = width * 0.66;
  const planetCx = width * 0.5;
  const planetCy = height + planetR * 0.58;
  const planet = ctx.createRadialGradient(
    planetCx,
    planetCy - planetR,
    6,
    planetCx,
    planetCy,
    planetR,
  );
  planet.addColorStop(0, 'rgba(125, 211, 252, 0.98)');
  planet.addColorStop(0.12, 'rgba(56, 189, 248, 0.85)');
  planet.addColorStop(0.5, 'rgba(12, 74, 110, 0.85)');
  planet.addColorStop(1, 'rgba(5, 18, 34, 0.95)');
  ctx.fillStyle = planet;
  ctx.beginPath();
  ctx.arc(planetCx, planetCy, planetR, 0, Math.PI * 2);
  ctx.fill();

  // Atmospheric rim glow hugging the horizon
  const atmos = ctx.createRadialGradient(
    planetCx,
    planetCy - planetR,
    planetR * 0.94,
    planetCx,
    planetCy - planetR,
    planetR * 1.16,
  );
  atmos.addColorStop(0, 'rgba(165, 243, 252, 0.55)');
  atmos.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = atmos;
  ctx.beginPath();
  ctx.arc(planetCx, planetCy, planetR * 1.16, 0, Math.PI * 2);
  ctx.fill();

  // 4. Perspective tactical grid on the terrain
  ctx.save();
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.3)';
  ctx.lineWidth = 1.4;
  const horizonY = planetCy - planetR + 12;
  for (let i = -14; i <= 14; i++) {
    ctx.beginPath();
    ctx.moveTo(width / 2 + i * 26, horizonY);
    ctx.lineTo(width / 2 + i * 250, height);
    ctx.stroke();
  }
  for (let i = 0; i < 9; i++) {
    const t = i / 9;
    const y = horizonY + Math.pow(t, 2.1) * (height - horizonY);
    ctx.globalAlpha = 0.75 - t * 0.4;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }
  ctx.restore();

  // 5. HUD: top-left vitals
  const pathRoundedRect = (
    context: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
  ) => {
    const radius = Math.min(r, w / 2, h / 2);
    context.beginPath();
    context.moveTo(x + radius, y);
    context.lineTo(x + w - radius, y);
    context.quadraticCurveTo(x + w, y, x + w, y + radius);
    context.lineTo(x + w, y + h - radius);
    context.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    context.lineTo(x + radius, y + h);
    context.quadraticCurveTo(x, y + h, x, y + h - radius);
    context.lineTo(x, y + radius);
    context.quadraticCurveTo(x, y, x + radius, y);
    context.closePath();
  };

  const panel = (
    x: number,
    y: number,
    w: number,
    h: number,
    stroke: string,
    fill: string,
  ) => {
    pathRoundedRect(ctx, x, y, w, h, 10);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  };

  panel(36, 32, 300, 74, 'rgba(125, 211, 252, 0.4)', 'rgba(8, 20, 36, 0.62)');
  const vitals = ctx.createLinearGradient(50, 0, 300, 0);
  vitals.addColorStop(0, '#22d3ee');
  vitals.addColorStop(0.72, '#a3e635');
  vitals.addColorStop(1, '#f43f5e');
  ctx.fillStyle = vitals;
  pathRoundedRect(ctx, 50, 58, 252, 12, 6);
  ctx.fill();
  ctx.fillStyle = 'rgba(226, 240, 255, 0.92)';
  ctx.font = '600 21px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('HULL INTEGRITY', 50, 44);

  // 6. HUD: top-right minimap
  const mapX = width - 132;
  const mapY = 70;
  ctx.strokeStyle = 'rgba(167, 139, 250, 0.6)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(mapX, mapY, 54, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.66)';
  ctx.beginPath();
  ctx.arc(mapX, mapY, 51, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(196, 181, 253, 0.4)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(mapX, mapY, 17 * (i + 1), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#f0abfc';
  ctx.beginPath();
  ctx.arc(mapX + 16, mapY - 12, 5, 0, Math.PI * 2);
  ctx.fill();

  // 7. HUD: virtual joystick (left) and action cluster (right)
  const joyX = width * 0.18;
  const joyY = height * 0.72;
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(joyX, joyY, 82, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
  ctx.beginPath();
  ctx.arc(joyX, joyY, 82, 0, Math.PI * 2);
  ctx.fill();
  const knob = ctx.createRadialGradient(joyX + 12, joyY - 14, 4, joyX + 8, joyY - 8, 40);
  knob.addColorStop(0, 'rgba(224, 242, 254, 0.95)');
  knob.addColorStop(1, 'rgba(56, 189, 248, 0.55)');
  ctx.fillStyle = knob;
  ctx.beginPath();
  ctx.arc(joyX + 8, joyY - 8, 38, 0, Math.PI * 2);
  ctx.fill();

  const actionZones = [
    { x: 0.8, y: 0.6, r: 46, glyph: '△', color: 'rgba(52, 211, 153, 0.85)' },
    { x: 0.89, y: 0.74, r: 56, glyph: '○', color: 'rgba(248, 113, 113, 0.9)' },
    { x: 0.71, y: 0.78, r: 42, glyph: '✕', color: 'rgba(96, 165, 250, 0.92)' },
    { x: 0.62, y: 0.86, r: 34, glyph: '□', color: 'rgba(244, 114, 182, 0.85)' },
  ];
  for (const z of actionZones) {
    const ax = width * z.x;
    const ay = height * z.y;
    ctx.strokeStyle = z.color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(ax, ay, z.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(6, 14, 26, 0.55)';
    ctx.beginPath();
    ctx.arc(ax, ay, z.r - 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = z.color;
    ctx.font = `700 ${Math.round(z.r * 0.95)}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(z.glyph, ax, ay + 2);
  }

  // 8. Centre reticle
  ctx.strokeStyle = 'rgba(224, 242, 254, 0.7)';
  ctx.lineWidth = 2;
  const cx = width / 2;
  const cy = height * 0.4;
  ctx.beginPath();
  ctx.arc(cx, cy, 26, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 44, cy);
  ctx.lineTo(cx - 12, cy);
  ctx.moveTo(cx + 12, cy);
  ctx.lineTo(cx + 44, cy);
  ctx.moveTo(cx, cy - 44);
  ctx.lineTo(cx, cy - 12);
  ctx.moveTo(cx, cy + 12);
  ctx.lineTo(cx, cy + 44);
  ctx.stroke();
  ctx.fillStyle = 'rgba(165, 243, 252, 0.95)';
  ctx.beginPath();
  ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
  ctx.fill();

  // 9. Bottom mission bar
  panel(width / 2 - 190, height - 84, 380, 46, 'rgba(56, 189, 248, 0.42)', 'rgba(6, 16, 28, 0.6)');
  ctx.fillStyle = 'rgba(186, 230, 253, 0.9)';
  ctx.font = '600 19px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SECTOR 07 · ORBITAL DRIFT', width / 2, height - 61);

  // 10. Glass sheen + vignette
  const glare = ctx.createLinearGradient(0, 0, width * 0.72, height * 0.7);
  glare.addColorStop(0, 'rgba(255, 255, 255, 0.1)');
  glare.addColorStop(0.28, 'rgba(255, 255, 255, 0.03)');
  glare.addColorStop(0.34, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = glare;
  ctx.fillRect(0, 0, width, height);

  const vignette = ctx.createRadialGradient(cx, height * 0.5, height * 0.2, cx, height * 0.5, height * 0.86);
  vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vignette.addColorStop(1, 'rgba(0, 0, 0, 0.5)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Soft additive light-pool used for the pedestal floor glow and the backdrop halo.
 */
export function createStudioLightPoolTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    0,
    size / 2,
    size / 2,
    size / 2,
  );
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
  grad.addColorStop(0.22, 'rgba(255, 255, 255, 0.5)');
  grad.addColorStop(0.52, 'rgba(255, 255, 255, 0.16)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * RGB spectrum diffuser map for the mechanical keyboard underglow.
 */
export function createRgbBacklightTexture(): THREE.CanvasTexture {
  const width = 512;
  const height = 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, width, height);

  for (let x = 0; x < width; x++) {
    const hue = (x / width) * 360;
    const column = ctx.createLinearGradient(0, height, 0, 0);
    column.addColorStop(0, `hsla(${hue}, 100%, 62%, 0.95)`);
    column.addColorStop(0.45, `hsla(${hue}, 100%, 56%, 0.42)`);
    column.addColorStop(1, `hsla(${hue}, 100%, 52%, 0)`);
    ctx.fillStyle = column;
    ctx.fillRect(x, 0, 1, height);
  }

  // Fine diffuser texture so the underglow reads as an LED strip, not a flat plane
  ctx.globalCompositeOperation = 'destination-out';
  for (let y = 0; y < height; y += 4) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.06)';
    ctx.fillRect(0, y, width, 1);
  }
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}


/* ------------------------------------------------------------------------- *
 * Micro-surface maps
 *
 * Real controller shells are never mathematically smooth. These helpers bake
 * fine multi-octave noise into a normal + roughness pair so the plastic picks
 * up a believable orange-peel / soft-touch grain under the studio lights
 * instead of reading as flawless CG colour.
 * ------------------------------------------------------------------------- */

interface SurfaceMaps {
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

function createNoiseField(
  size: number,
  octaves: Array<{ cells: number; amp: number }>,
  seed = 0x9e3779b9,
): Float32Array {
  const field = new Float32Array(size * size);
  let state = seed >>> 0;
  const rand = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0xffffffff;
  };

  for (const octave of octaves) {
    const grid = new Float32Array(octave.cells * octave.cells);
    for (let i = 0; i < grid.length; i++) grid[i] = rand();
    const step = octave.cells / size;

    for (let y = 0; y < size; y++) {
      const gy = y * step;
      const y0 = Math.floor(gy) % octave.cells;
      const y1 = (y0 + 1) % octave.cells;
      const ty = gy - Math.floor(gy);
      const sy = ty * ty * (3 - 2 * ty);

      for (let x = 0; x < size; x++) {
        const gx = x * step;
        const x0 = Math.floor(gx) % octave.cells;
        const x1 = (x0 + 1) % octave.cells;
        const tx = gx - Math.floor(gx);
        const sx = tx * tx * (3 - 2 * tx);

        const top = grid[y0 * octave.cells + x0] * (1 - sx) + grid[y0 * octave.cells + x1] * sx;
        const bottom = grid[y1 * octave.cells + x0] * (1 - sx) + grid[y1 * octave.cells + x1] * sx;
        field[y * size + x] += (top * (1 - sy) + bottom * sy) * octave.amp;
      }
    }
  }

  // Normalise into 0..1 so the derivative strength is predictable
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < field.length; i++) {
    if (field[i] < min) min = field[i];
    if (field[i] > max) max = field[i];
  }
  const span = Math.max(1e-5, max - min);
  for (let i = 0; i < field.length; i++) field[i] = (field[i] - min) / span;
  return field;
}

function createNormalMapTexture(
  field: Float32Array,
  size: number,
  strength: number,
  repeat: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(size, size);
  const at = (x: number, y: number) =>
    field[((y + size) % size) * size + ((x + size) % size)];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const length = Math.hypot(dx, dy, 1);
      const offset = (y * size + x) * 4;
      image.data[offset] = ((-dx / length) * 0.5 + 0.5) * 255;
      image.data[offset + 1] = ((dy / length) * 0.5 + 0.5) * 255;
      image.data[offset + 2] = ((1 / length) * 0.5 + 0.5) * 255;
      image.data[offset + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.needsUpdate = true;
  return tex;
}

function createRoughnessMapTexture(
  field: Float32Array,
  size: number,
  low: number,
  high: number,
  repeat: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(size, size);

  for (let i = 0; i < field.length; i++) {
    const value = (low + (high - low) * field[i]) * 255;
    const offset = i * 4;
    image.data[offset] = value;
    image.data[offset + 1] = value;
    image.data[offset + 2] = value;
    image.data[offset + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.needsUpdate = true;
  return tex;
}

/** Fine orange-peel grain for soft-touch controller plastic. */
export function createSoftTouchSurfaceMaps(): SurfaceMaps {
  const size = 256;
  const field = createNoiseField(size, [
    { cells: 6, amp: 0.55 },
    { cells: 22, amp: 0.3 },
    { cells: 64, amp: 0.15 },
  ]);
  return {
    normalMap: createNormalMapTexture(field, size, 1.05, 3),
    roughnessMap: createRoughnessMapTexture(field, size, 0.44, 0.62, 3),
  };
}

/** The moulded rubber dot matrix on the grips and triggers. */
export function createTexturedGripMaps(): SurfaceMaps {
  const size = 256;
  const field = new Float32Array(size * size);
  const spacing = 16;
  const radius = 5.4;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const cx = (x % spacing) - spacing / 2;
      const cy = (y % spacing) - spacing / 2;
      const distance = Math.hypot(cx, cy);
      // Raised pyramid dots with a soft shoulder, like real grip mouldings
      const t = Math.max(0, 1 - distance / radius);
      field[y * size + x] = Math.pow(t, 0.85);
    }
  }

  return {
    normalMap: createNormalMapTexture(field, size, 2.6, 6),
    roughnessMap: createRoughnessMapTexture(field, size, 0.58, 0.86, 6),
  };
}

/**
 * The DualSense speaker: a row of drilled perforations under the touchpad.
 * Drawn as luminance so it works as a plain map on a dark plate.
 */
export function createSpeakerGrilleTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const width = 256;
  const height = 64;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0a0d13';
  ctx.fillRect(0, 0, width, height);

  const cols = 18;
  const rows = 3;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x = 10 + (col * (width - 20)) / (cols - 1);
      const y = 14 + (row * (height - 28)) / (rows - 1);
      const grad = ctx.createRadialGradient(x, y, 0.5, x, y, 4.2);
      grad.addColorStop(0, 'rgba(2, 4, 8, 1)');
      grad.addColorStop(0.72, 'rgba(24, 31, 44, 1)');
      grad.addColorStop(1, 'rgba(58, 68, 86, 1)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(4, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}
