import * as THREE from "three";

/**
 * Generates realistic procedural CanvasTextures and bump maps with proper r186 colorSpace tagging:
 * SRGBColorSpace for color maps, NoColorSpace for bump/scalar maps.
 */
function makeCanvas(width = 256, height = 256) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return { canvas, ctx: canvas.getContext("2d") };
}

function finalizeColorTexture(canvas, repeatX = 1, repeatY = 1) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

function finalizeScalarTexture(canvas, repeatX = 1, repeatY = 1) {
  const tex = new THREE.CanvasTexture(canvas);
  // Scalar data (bump/roughness) stays NoColorSpace
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

/**
 * Official Flag of Jordan: Black, White, Green horizontal stripes,
 * Red hoist triangle (left in UV, mapped to pole), and 7-pointed white star.
 */
export function createJordanFlagTexture() {
  const { canvas, ctx } = makeCanvas(512, 256);
  const h3 = 256 / 3;

  ctx.fillStyle = "#111111";
  ctx.fillRect(0, 0, 512, h3);

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, h3, 512, h3);

  ctx.fillStyle = "#007a3d";
  ctx.fillRect(0, h3 * 2, 512, h3 + 1);

  // Red chevron triangle on left (hoist side)
  ctx.fillStyle = "#ce1126";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(230, 128);
  ctx.lineTo(0, 256);
  ctx.closePath();
  ctx.fill();

  // 7-pointed white star inside the red triangle
  const cx = 78;
  const cy = 128;
  const outerR = 24;
  const innerR = 10;
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  for (let i = 0; i < 14; i++) {
    const angle = (i * Math.PI) / 7 - Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    const sx = cx + Math.cos(angle) * r;
    const sy = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  }
  ctx.closePath();
  ctx.fill();

  // Subtle fabric weave shading
  for (let y = 0; y < 256; y += 4) {
    ctx.fillStyle = y % 8 === 0 ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.05)";
    ctx.fillRect(0, y, 512, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createStoneTexture(baseHex, veinHex, rows = 6, cols = 4, repeatX = 2, repeatY = 2) {
  const { canvas, ctx } = makeCanvas(256, 256);
  const bump = makeCanvas(256, 256);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);
  bump.ctx.fillStyle = "#999999";
  bump.ctx.fillRect(0, 0, 256, 256);

  const rowH = 256 / rows;
  const colW = 256 / cols;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const shade = (Math.random() - 0.5) * 24;
      ctx.fillStyle = `rgba(${shade > 0 ? 255 : 0},${shade > 0 ? 255 : 0},${shade > 0 ? 255 : 0},${Math.abs(shade) / 255})`;
      ctx.fillRect(c * colW + offset + 2, r * rowH + 2, colW - 4, rowH - 4);

      // Vertical mortar joints
      ctx.strokeStyle = veinHex;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(c * colW + offset, r * rowH);
      ctx.lineTo(c * colW + offset, (r + 1) * rowH);
      ctx.stroke();

      bump.ctx.fillStyle = `rgb(${155 + Math.round(shade)},${155 + Math.round(shade)},${155 + Math.round(shade)})`;
      bump.ctx.fillRect(c * colW + offset + 3, r * rowH + 3, colW - 6, rowH - 6);
    }
    ctx.strokeStyle = veinHex;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, r * rowH);
    ctx.lineTo(256, r * rowH);
    ctx.stroke();

    bump.ctx.strokeStyle = "#353535";
    bump.ctx.lineWidth = 3;
    bump.ctx.beginPath();
    bump.ctx.moveTo(0, r * rowH);
    bump.ctx.lineTo(256, r * rowH);
    bump.ctx.stroke();
  }

  for (let i = 0; i < 800; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.08)";
    ctx.fillRect(x, y, 2, 2);
    bump.ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.15)";
    bump.ctx.fillRect(x, y, 2, 2);
  }

  return {
    map: finalizeColorTexture(canvas, repeatX, repeatY),
    bumpMap: finalizeScalarTexture(bump.canvas, repeatX, repeatY),
  };
}

export function createSandstoneStriationTexture(repeatX = 4, repeatY = 2) {
  const { canvas, ctx } = makeCanvas(256, 256);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, "#c86d4b");
  grad.addColorStop(0.25, "#d88a60");
  grad.addColorStop(0.5, "#b5543a");
  grad.addColorStop(0.75, "#dc9a72");
  grad.addColorStop(1, "#a74a35");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 7) {
    ctx.strokeStyle = y % 14 === 0 ? "rgba(255, 220, 185, 0.24)" : "rgba(85, 25, 16, 0.2)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = 0; x <= 256; x += 16) {
      const wy = y + Math.sin((x / 256) * Math.PI * 2 + y * 0.1) * 3;
      if (x === 0) ctx.moveTo(x, wy);
      else ctx.lineTo(x, wy);
    }
    ctx.stroke();
  }

  return finalizeColorTexture(canvas, repeatX, repeatY);
}

export function createDesertSandTexture(colorA = "#d8925c", colorB = "#c37442", repeat = 18) {
  const { canvas, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = colorA;
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 10) {
    ctx.strokeStyle = colorB;
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = 0; x <= 256; x += 16) {
      const wy = y + Math.sin(x * 0.05 + y * 0.2) * 2.5;
      if (x === 0) ctx.moveTo(x, wy);
      else ctx.lineTo(x, wy);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < 450; i++) {
    ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.05)";
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  return finalizeColorTexture(canvas, repeat, repeat);
}

export function createRoadTexture(repeatX = 1, repeatY = 14) {
  const { canvas, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = "#3a3634";
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = "#cbb692";
  ctx.fillRect(0, 0, 16, 256);
  ctx.fillRect(240, 0, 16, 256);

  // Edge white lines
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.fillRect(20, 0, 4, 256);
  ctx.fillRect(232, 0, 4, 256);

  ctx.fillStyle = "#f2c15a";
  ctx.fillRect(124, 16, 8, 90);
  ctx.fillRect(124, 144, 8, 90);

  for (let i = 0; i < 500; i++) {
    ctx.fillStyle = "rgba(255,255,255,0.05)";
    ctx.fillRect(18 + Math.random() * 220, Math.random() * 256, 2, 2);
  }
  return finalizeColorTexture(canvas, repeatX, repeatY);
}

export function createSkyGradientTexture(topHex, horizonHex) {
  const { canvas, ctx } = makeCanvas(32, 256);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, topHex);
  grad.addColorStop(0.55, horizonHex);
  grad.addColorStop(1, horizonHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createContactShadowTexture() {
  const { canvas, ctx } = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, "rgba(0,0,0,0.55)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
