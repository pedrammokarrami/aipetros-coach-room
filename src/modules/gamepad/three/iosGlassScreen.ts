import * as THREE from 'three';

/**
 * iPadOS 27 "Liquid Glass" touch-game HUD.
 *
 * Renders Apple's spatial glass language instead of neon wireframes: translucent
 * frosted capsules, hairline specular borders, soft inner shadows and SF-style
 * glyphs on a muted wallpaper, so the tablet reads like real Apple hardware.
 */
export function createIosGlassScreenTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const width = 1280;
  const height = 900;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const rounded = (
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    fill: string,
    stroke?: string,
    lineWidth = 2,
  ) => {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    }
  };

  // 1. Wallpaper behind the glass (muted deep indigo with soft light blooms)
  const wallpaper = ctx.createLinearGradient(0, 0, width * 0.4, height);
  wallpaper.addColorStop(0, '#1b2440');
  wallpaper.addColorStop(0.45, '#121a2c');
  wallpaper.addColorStop(1, '#080b13');
  ctx.fillStyle = wallpaper;
  ctx.fillRect(0, 0, width, height);

  const bloomA = ctx.createRadialGradient(
    width * 0.24,
    height * 0.22,
    10,
    width * 0.24,
    height * 0.22,
    width * 0.5,
  );
  bloomA.addColorStop(0, 'rgba(94, 132, 255, 0.34)');
  bloomA.addColorStop(1, 'rgba(94, 132, 255, 0)');
  ctx.fillStyle = bloomA;
  ctx.fillRect(0, 0, width, height);

  const bloomB = ctx.createRadialGradient(
    width * 0.82,
    height * 0.72,
    10,
    width * 0.82,
    height * 0.72,
    width * 0.46,
  );
  bloomB.addColorStop(0, 'rgba(45, 212, 191, 0.2)');
  bloomB.addColorStop(1, 'rgba(45, 212, 191, 0)');
  ctx.fillStyle = bloomB;
  ctx.fillRect(0, 0, width, height);

  // 2. Full-screen frosted glass tint
  ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
  ctx.fillRect(0, 0, width, height);

  // 3. Status bar
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.font = '600 34px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('9:41', 62, 58);

  // Signal / Wi-Fi / battery glyphs
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  for (let i = 0; i < 4; i++) {
    const barH = 8 + i * 6;
    rounded(width - 268 + i * 12, 66 - barH, 8, barH, 2, 'rgba(255, 255, 255, 0.85)');
  }
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(width - 196, 66, 8 + i * 8, Math.PI * 1.22, Math.PI * 1.78);
    ctx.stroke();
  }
  rounded(width - 128, 42, 62, 30, 9, 'rgba(255,255,255,0.16)', 'rgba(255,255,255,0.7)', 2.5);
  rounded(width - 122, 47, 42, 20, 6, 'rgba(255,255,255,0.88)');
  rounded(width - 62, 50, 4, 14, 2, 'rgba(255,255,255,0.55)');

  // 4. Floating Control-Center style glass card (top left)
  rounded(56, 108, 372, 128, 30, 'rgba(255, 255, 255, 0.085)', 'rgba(255, 255, 255, 0.24)', 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.font = '500 22px system-ui, -apple-system, sans-serif';
  ctx.fillText('TOUCH CONTROLS', 88, 150);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.font = '600 30px system-ui, -apple-system, sans-serif';
  ctx.fillText('Orbital Drift', 88, 194);
  rounded(88, 212, 200, 8, 4, 'rgba(255, 255, 255, 0.18)');
  rounded(88, 212, 128, 8, 4, 'rgba(255, 255, 255, 0.82)');

  // 5. Left virtual thumbstick — translucent glass well + thumb knob
  const stickX = width * 0.19;
  const stickY = height * 0.7;
  const stickR = 132;

  const well = ctx.createRadialGradient(stickX, stickY, 8, stickX, stickY, stickR);
  well.addColorStop(0, 'rgba(255, 255, 255, 0.1)');
  well.addColorStop(1, 'rgba(255, 255, 255, 0.03)');
  ctx.fillStyle = well;
  ctx.beginPath();
  ctx.arc(stickX, stickY, stickR, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Inner track ring
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(stickX, stickY, stickR * 0.62, 0, Math.PI * 2);
  ctx.stroke();

  // Thumb knob with specular top edge and soft drop shadow
  const knobX = stickX + 26;
  const knobY = stickY - 30;
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 8;
  const knob = ctx.createRadialGradient(
    knobX - 18,
    knobY - 22,
    6,
    knobX,
    knobY,
    stickR * 0.52,
  );
  knob.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
  knob.addColorStop(0.55, 'rgba(214, 226, 255, 0.28)');
  knob.addColorStop(1, 'rgba(150, 170, 210, 0.18)');
  ctx.fillStyle = knob;
  ctx.beginPath();
  ctx.arc(knobX, knobY, stickR * 0.52, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.48)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(knobX, knobY, stickR * 0.52, 0, Math.PI * 2);
  ctx.stroke();

  // 6. Right-hand glass action cluster (SF-style glyphs)
  const actions = [
    { x: 0.78, y: 0.54, r: 74, glyph: 'aim', label: 'AIM' },
    { x: 0.9, y: 0.68, r: 86, glyph: 'fire', label: 'FIRE' },
    { x: 0.76, y: 0.8, r: 66, glyph: 'jump', label: 'JUMP' },
    { x: 0.64, y: 0.66, r: 58, glyph: 'reload', label: 'RELOAD' },
  ];

  const drawGlyph = (kind: string, cx: number, cy: number, r: number) => {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    const s = r * 0.34;
    if (kind === 'fire') {
      ctx.beginPath();
      ctx.arc(cx, cy, s * 0.75, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, s * 0.28, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'aim') {
      ctx.beginPath();
      ctx.moveTo(cx - s, cy);
      ctx.lineTo(cx - s * 0.3, cy);
      ctx.moveTo(cx + s * 0.3, cy);
      ctx.lineTo(cx + s, cy);
      ctx.moveTo(cx, cy - s);
      ctx.lineTo(cx, cy - s * 0.3);
      ctx.moveTo(cx, cy + s * 0.3);
      ctx.lineTo(cx, cy + s);
      ctx.stroke();
    } else if (kind === 'jump') {
      ctx.beginPath();
      ctx.moveTo(cx, cy + s);
      ctx.lineTo(cx, cy - s);
      ctx.moveTo(cx - s * 0.6, cy - s * 0.35);
      ctx.lineTo(cx, cy - s);
      ctx.lineTo(cx + s * 0.6, cy - s * 0.35);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(cx, cy, s * 0.8, Math.PI * 0.25, Math.PI * 1.75);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx + s * 0.6, cy - s * 0.85);
      ctx.lineTo(cx + s * 1.05, cy - s * 0.35);
      ctx.lineTo(cx + s * 0.4, cy - s * 0.1);
      ctx.stroke();
    }
  };

  for (const action of actions) {
    const cx = width * action.x;
    const cy = height * action.y;
    const glass = ctx.createRadialGradient(
      cx - action.r * 0.3,
      cy - action.r * 0.35,
      4,
      cx,
      cy,
      action.r,
    );
    glass.addColorStop(0, 'rgba(255, 255, 255, 0.26)');
    glass.addColorStop(0.6, 'rgba(255, 255, 255, 0.1)');
    glass.addColorStop(1, 'rgba(255, 255, 255, 0.045)');
    ctx.fillStyle = glass;
    ctx.beginPath();
    ctx.arc(cx, cy, action.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    // Top specular highlight arc
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, action.r - 3, Math.PI * 1.15, Math.PI * 1.55);
    ctx.stroke();
    drawGlyph(action.glyph, cx, cy, action.r);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.font = '600 16px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(action.label, cx, cy + action.r + 22);
  }

  // 7. Bottom glass dock pill with haptic-hint badges
  rounded(width / 2 - 250, height - 108, 500, 66, 33, 'rgba(255, 255, 255, 0.08)', 'rgba(255, 255, 255, 0.24)', 2);
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.86)';
  ctx.font = '500 20px system-ui, -apple-system, sans-serif';
  ctx.fillText('Haptic Touch  ·  Two-finger tap to reload', width / 2, height - 68);

  // iOS home indicator
  rounded(width / 2 - 110, height - 22, 220, 7, 4, 'rgba(255, 255, 255, 0.55)');

  // 8. Glass sheen + vignette
  const sheen = ctx.createLinearGradient(0, 0, width * 0.85, height);
  sheen.addColorStop(0, 'rgba(255, 255, 255, 0.12)');
  sheen.addColorStop(0.3, 'rgba(255, 255, 255, 0.02)');
  sheen.addColorStop(0.42, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, width, height);

  const vignette = ctx.createRadialGradient(
    width / 2,
    height / 2,
    height * 0.24,
    width / 2,
    height / 2,
    height * 0.86,
  );
  vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vignette.addColorStop(1, 'rgba(0, 0, 0, 0.42)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}
