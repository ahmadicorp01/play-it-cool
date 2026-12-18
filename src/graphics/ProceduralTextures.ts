import * as THREE from 'three';

export type FaceVariant = 'budi' | 'ibu' | 'wo' | 'guest_a' | 'guest_b';

const textureCache = new Map<string, THREE.CanvasTexture>();

function createCanvas(size = 512): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to acquire 2D canvas context for procedural texture.');
  }
  return { canvas, ctx };
}

function finalizeTexture(
  key: string,
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  wrap = true,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (wrap) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  } else {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Procedurally paints warm shaded vinyl skin & airbrushed rosy cheeks (512x512)
 * aligned to SphereGeometry with rotation.y = -PI/2 (face centered at u=0.5, v=0.5).
 * Crisp 3D sculpted eyes, eyebrows, nose, and mouth are mounted on top in CharacterFactory.
 */
export function getFaceTexture(variant: FaceVariant): THREE.CanvasTexture {
  const key = `face_skin_${variant}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 512;
  const { canvas, ctx } = createCanvas(size);

  const skinPalette: Record<FaceVariant, { base: string; shade: string; blush: string }> = {
    budi: { base: '#eeb78e', shade: '#d49469', blush: 'rgba(232, 118, 94, 0.46)' },
    ibu: { base: '#f0be99', shade: '#d49a73', blush: 'rgba(236, 122, 110, 0.48)' },
    wo: { base: '#e8b087', shade: '#cc8f65', blush: 'rgba(218, 116, 92, 0.28)' },
    guest_a: { base: '#e3a77d', shade: '#c4845a', blush: 'rgba(230, 120, 98, 0.44)' },
    guest_b: { base: '#f2c4a0', shade: '#d9a17a', blush: 'rgba(238, 128, 114, 0.46)' },
  };

  const skin = skinPalette[variant];

  // Warm radial vinyl skin gradient (bright soft center on front face, warm ambient falloff)
  const bgGrad = ctx.createRadialGradient(256, 250, 24, 256, 260, 228);
  bgGrad.addColorStop(0, skin.base);
  bgGrad.addColorStop(0.68, skin.base);
  bgGrad.addColorStop(1, skin.shade);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, size, size);

  // Subtle forehead specular warmth so skin reads brightly under isometric light
  const foreGrad = ctx.createRadialGradient(256, 195, 8, 256, 195, 72);
  foreGrad.addColorStop(0, 'rgba(255, 240, 224, 0.24)');
  foreGrad.addColorStop(1, 'rgba(255, 240, 224, 0)');
  ctx.fillStyle = foreGrad;
  ctx.fillRect(160, 115, 192, 160);

  // Soft chin ambient occlusion shadow
  const chinGrad = ctx.createRadialGradient(256, 365, 10, 256, 365, 92);
  chinGrad.addColorStop(0, 'rgba(138, 72, 42, 0.16)');
  chinGrad.addColorStop(1, 'rgba(138, 72, 42, 0)');
  ctx.fillStyle = chinGrad;
  ctx.fillRect(140, 285, 232, 165);

  // Rosy airbrushed cheeks positioned cleanly under the 3D sculpted chibi eyes
  const cheekOffset = 46;
  const cheekY = 304;
  for (const dir of [-1, 1]) {
    const cx = 256 + dir * cheekOffset;
    const grad = ctx.createRadialGradient(cx, cheekY, 2, cx, cheekY, 30);
    grad.addColorStop(0, skin.blush);
    grad.addColorStop(1, 'rgba(222, 118, 92, 0)');
    ctx.save();
    ctx.translate(cx, cheekY);
    ctx.scale(0.68, 1);
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();
  }

  // Subtle gentle forehead expression lines for Ibu Kepo
  if (variant === 'ibu') {
    ctx.save();
    ctx.strokeStyle = 'rgba(146, 86, 56, 0.34)';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(240, 178);
    ctx.quadraticCurveTo(256, 173, 272, 178);
    ctx.moveTo(244, 187);
    ctx.quadraticCurveTo(256, 183, 268, 187);
    ctx.stroke();
    ctx.restore();
  }

  return finalizeTexture(key, canvas, 1, 1, false);
}

/**
 * Brown-and-cream geometric Batik shirt pattern for CHAR_UTAMA (Budi).
 * Features diamond lattice, stylized parang S-scrolls, and kawung floral medallions.
 */
export function getBudiBatikTexture(): THREE.CanvasTexture {
  const key = 'batik_budi';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 512;
  const { canvas, ctx } = createCanvas(1024);
  ctx.scale(2, 2);

  // Rich warm sogan brown base
  ctx.fillStyle = '#7e5436';
  ctx.fillRect(0, 0, size, size);

  // Subtle cotton fabric grain
  ctx.fillStyle = 'rgba(255, 240, 215, 0.04)';
  for (let y = 0; y < size; y += 4) {
    ctx.fillRect(0, y, size, 1);
  }

  const tile = 128;

  // Draw repeating diamond grid
  for (let gx = -1; gx <= size / tile + 1; gx++) {
    for (let gy = -1; gy <= size / tile + 1; gy++) {
      const cx = gx * tile;
      const cy = gy * tile;

      // Outer cream diamond border
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.PI / 4);
      const side = tile * 0.7071;

      // Dark sogan shadow frame
      ctx.strokeStyle = '#4e2f1b';
      ctx.lineWidth = 10;
      ctx.strokeRect(-side / 2, -side / 2, side, side);

      // Cream-ivory geometric frame
      ctx.strokeStyle = '#efe0c4';
      ctx.lineWidth = 4.5;
      ctx.strokeRect(-side / 2, -side / 2, side, side);

      // Inner stippled brown line
      ctx.strokeStyle = '#623c22';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(-side / 2 + 6, -side / 2 + 6, side - 12, side - 12);
      ctx.restore();

      // Alternate diamond interiors: Kawung floral medallion vs. Parang S-scroll
      const isFloral = (gx + gy) % 2 === 0;
      if (isFloral) {
        drawKawungMedallion(ctx, cx, cy, 34, '#efe0c4', '#5c3720', '#b7895c');
      } else {
        drawParangMotif(ctx, cx, cy, 32, '#efe0c4', '#4d2e1a');
      }

      // Corner accent florets at diamond mid-intersections
      const mx = cx + tile * 0.5;
      const my = cy + tile * 0.5;
      drawKawungMedallion(ctx, mx, my, 24, '#e7d4b3', '#52301a', '#9e6d45');
    }
  }

  return finalizeTexture(key, canvas, 2, 2, true);
}

function drawKawungMedallion(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  cream: string,
  dark: string,
  mid: string,
): void {
  ctx.save();
  ctx.translate(cx, cy);

  // 4 major lotus petals
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 2);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(r * 0.45, -r * 0.55, 0, -r);
    ctx.quadraticCurveTo(-r * 0.45, -r * 0.55, 0, 0);
    ctx.fillStyle = cream;
    ctx.fill();
    ctx.strokeStyle = dark;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Inner mid-brown petal vein
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.52, r * 0.14, r * 0.25, 0, 0, Math.PI * 2);
    ctx.fillStyle = mid;
    ctx.fill();
    ctx.restore();
  }

  // 4 diagonal small leaf buds
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 2 + Math.PI / 4);
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.65, r * 0.12, r * 0.24, 0, 0, Math.PI * 2);
    ctx.fillStyle = mid;
    ctx.fill();
    ctx.strokeStyle = dark;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  // Center jewel dot
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2);
  ctx.fillStyle = dark;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.1, 0, Math.PI * 2);
  ctx.fillStyle = cream;
  ctx.fill();

  ctx.restore();
}

function drawParangMotif(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  cream: string,
  dark: string,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-Math.PI / 4);

  for (let offset = -1; offset <= 1; offset++) {
    const oy = offset * (r * 0.48);
    ctx.beginPath();
    ctx.moveTo(-r * 0.8, oy + 6);
    ctx.bezierCurveTo(-r * 0.3, oy - 16, r * 0.3, oy + 18, r * 0.8, oy - 6);
    ctx.strokeStyle = dark;
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.strokeStyle = cream;
    ctx.lineWidth = 5.5;
    ctx.stroke();
  }

  // Cecek decorative dots
  ctx.fillStyle = cream;
  for (const dx of [-r * 0.45, 0, r * 0.45]) {
    ctx.beginPath();
    ctx.arc(dx, 0, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Pastel sage-green Kebaya texture with crisp embroidered floral lace trim
 * along the center placket and V-neckline (CHAR_IBU).
 */
export function getIbuKebayaTexture(): THREE.CanvasTexture {
  const key = 'kebaya_ibu';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 512;
  const { canvas, ctx } = createCanvas(1024);
  ctx.scale(2, 2);

  // Soft pastel sage green base
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#b2c8b0');
  grad.addColorStop(0.5, '#a6bda4');
  grad.addColorStop(1, '#98b097');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Delicate brocade micro-floral subtle pattern across kebaya cloth
  ctx.fillStyle = 'rgba(235, 245, 232, 0.14)';
  for (let y = 16; y < size; y += 32) {
    for (let x = 16; x < size; x += 32) {
      const ox = (y / 32) % 2 === 0 ? 0 : 16;
      ctx.beginPath();
      ctx.arc(x + ox, y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Front center lace placket band (aligned to front u = 0.5 -> x = 256)
  const centerX = 256;
  const laceHalfW = 28;

  // Center slit subtle shadow
  ctx.fillStyle = '#6f876f';
  ctx.fillRect(centerX - 1.5, 110, 3, size - 110);

  // Left & right lace ribbons running down front
  for (const dir of [-1, 1]) {
    const rx = centerX + dir * (laceHalfW * 0.55);
    ctx.fillStyle = 'rgba(225, 237, 222, 0.72)';
    ctx.fillRect(rx - 12, 95, 24, size - 95);

    // Scalloped lace edge
    ctx.fillStyle = '#e4efe0';
    for (let y = 104; y < size; y += 22) {
      ctx.beginPath();
      ctx.arc(rx + dir * 12, y, 8, 0, Math.PI * 2);
      ctx.fill();

      // Embroidered tiny daisy floret inside lace ribbon
      ctx.strokeStyle = '#7e997e';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(rx, y, 5.2, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#f3f8f0';
      for (let p = 0; p < 5; p++) {
        const a = (p * Math.PI * 2) / 5;
        ctx.beginPath();
        ctx.arc(rx + Math.cos(a) * 4.5, y + Math.sin(a) * 4.5, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#e4efe0';
    }
  }

  // V-neck collar lace sweep near top
  ctx.strokeStyle = '#e4efe0';
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(centerX - 66, 38);
  ctx.lineTo(centerX, 138);
  ctx.lineTo(centerX + 66, 38);
  ctx.stroke();

  ctx.strokeStyle = '#87a186';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(centerX - 66, 38);
  ctx.lineTo(centerX, 138);
  ctx.lineTo(centerX + 66, 38);
  ctx.stroke();

  return finalizeTexture(key, canvas, 1, 1, false);
}

/**
 * Radiant White & Gold bridal Kebaya Pengantin brocade for the Pelaminan Bride.
 */
export function getBrideKebayaTexture(): THREE.CanvasTexture {
  const key = 'kebaya_bride';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 512;
  const { canvas, ctx } = createCanvas(1024);
  ctx.scale(2, 2);

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#fffaf0');
  grad.addColorStop(1, '#f6ead0');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Gold brocade florets
  for (let y = 24; y < size; y += 48) {
    for (let x = 24; x < size; x += 48) {
      const ox = (y / 48) % 2 === 0 ? 0 : 24;
      ctx.fillStyle = '#d9a937';
      for (let p = 0; p < 5; p++) {
        const a = (p * Math.PI * 2) / 5;
        ctx.beginPath();
        ctx.arc(x + ox + Math.cos(a) * 6, y + Math.sin(a) * 6, 3.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#fff3c4';
      ctx.beginPath();
      ctx.arc(x + ox, y, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Gold lace placket down the front center
  ctx.fillStyle = 'rgba(217, 169, 55, 0.85)';
  ctx.fillRect(256 - 14, 90, 28, size - 90);
  ctx.strokeStyle = '#b8862b';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(256 - 66, 38);
  ctx.lineTo(256, 138);
  ctx.lineTo(256 + 66, 38);
  ctx.stroke();

  return finalizeTexture(key, canvas, 1, 1, false);
}

/**
 * Patterned terracotta-brown & cream Batik skirt (Kain Jarik) for CHAR_IBU.
 */
export function getIbuBatikSkirtTexture(): THREE.CanvasTexture {
  const key = 'batik_ibu_skirt';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 512;
  const { canvas, ctx } = createCanvas(1024);
  ctx.scale(2, 2);

  // Warm terracotta-brown base matching CHAR_IBU.jpeg
  ctx.fillStyle = '#b47256';
  ctx.fillRect(0, 0, size, size);

  // Diagonal cream parang bands & sage-green floral vines
  ctx.save();
  ctx.translate(size / 2, size / 2);
  ctx.rotate(Math.PI / 4);

  for (let row = -6; row <= 6; row++) {
    const y = row * 72;
    if (row % 2 === 0) {
      // Cream parang ribbon band
      ctx.fillStyle = '#8d5139';
      ctx.fillRect(-size, y - 20, size * 2, 40);

      for (let x = -size; x < size; x += 48) {
        ctx.beginPath();
        ctx.moveTo(x - 14, y + 10);
        ctx.bezierCurveTo(x - 4, y - 18, x + 8, y + 18, x + 18, y - 10);
        ctx.strokeStyle = '#f2e3c8';
        ctx.lineWidth = 8.5;
        ctx.lineCap = 'round';
        ctx.stroke();

        ctx.strokeStyle = '#753f2a';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    } else {
      // Sage leaves & peach-cream flowers band
      for (let x = -size; x < size; x += 68) {
        // Sage leaf
        ctx.save();
        ctx.translate(x - 18, y);
        ctx.rotate(-0.4);
        ctx.beginPath();
        ctx.ellipse(0, 0, 14, 7, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#8ea685';
        ctx.fill();
        ctx.strokeStyle = '#5f7358';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.restore();

        // Cream 5-petal flower
        ctx.save();
        ctx.translate(x + 14, y);
        for (let p = 0; p < 5; p++) {
          const a = (p * Math.PI * 2) / 5;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * 8, Math.sin(a) * 8, 5.2, 0, Math.PI * 2);
          ctx.fillStyle = '#f0dec0';
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = '#c98856';
        ctx.fill();
        ctx.restore();
      }
    }
  }
  ctx.restore();

  return finalizeTexture(key, canvas, 1.5, 1.2, true);
}

/**
 * Festive kondangan Batik variants for Guest NPCs.
 */
export function getGuestBatikTexture(variantIndex = 0): THREE.CanvasTexture {
  const palettes = [
    { base: '#2c5f63', dark: '#1a3f42', accent: '#efd7a4', mid: '#5f9a94' }, // Royal Teal & Gold
    { base: '#7d2f3e', dark: '#4f1b26', accent: '#f3dec1', mid: '#b55e68' }, // Festive Maroon & Cream
    { base: '#34476e', dark: '#1f2c4a', accent: '#f0cfa6', mid: '#647da8' }, // Indigo & Peach
  ];
  const idx = ((variantIndex % palettes.length) + palettes.length) % palettes.length;
  const key = `batik_guest_${idx}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const pal = palettes[idx];
  const size = 512;
  const { canvas, ctx } = createCanvas(1024);
  ctx.scale(2, 2);

  ctx.fillStyle = pal.base;
  ctx.fillRect(0, 0, size, size);

  const step = 128;
  for (let gx = 0; gx <= size / step; gx++) {
    for (let gy = 0; gy <= size / step; gy++) {
      const cx = gx * step;
      const cy = gy * step;
      drawKawungMedallion(ctx, cx, cy, 34, pal.accent, pal.dark, pal.mid);
      drawKawungMedallion(ctx, cx + step / 2, cy + step / 2, 26, pal.mid, pal.dark, pal.accent);
    }
  }

  return finalizeTexture(key, canvas, 2, 2, true);
}

/**
 * Baked flaky golden puff-pastry texture for Zuppa Soup dome (ZUPA_SOUP.jpeg).
 */
export function getPastryTexture(): THREE.CanvasTexture {
  const key = 'zuppa_pastry';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 512;
  const { canvas, ctx } = createCanvas(size);

  // Radial baked golden-brown gradient (darker glazed crown, lighter flaky rim)
  const grad = ctx.createRadialGradient(256, 256, 20, 256, 256, 260);
  grad.addColorStop(0, '#c77220');
  grad.addColorStop(0.45, '#df9939');
  grad.addColorStop(0.8, '#eebd5f');
  grad.addColorStop(1, '#d38a31');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Deterministic flaky layered facets
  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let i = 0; i < 240; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 10 + rand() * 24;
    ctx.beginPath();
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + rand() * 0.4;
      const px = x + Math.cos(a) * r;
      const py = y + Math.sin(a) * r * 0.72;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    const shade = rand();
    ctx.fillStyle =
      shade > 0.65
        ? 'rgba(255, 224, 148, 0.28)'
        : shade > 0.3
          ? 'rgba(182, 98, 26, 0.22)'
          : 'rgba(140, 68, 16, 0.18)';
    ctx.fill();
  }

  // Iconic top X-score pastry mark
  ctx.save();
  ctx.translate(256, 256);
  ctx.strokeStyle = '#f9e1a3';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-46, -46);
  ctx.lineTo(46, 46);
  ctx.moveTo(46, -46);
  ctx.lineTo(-46, 46);
  ctx.stroke();

  ctx.strokeStyle = '#9c5115';
  ctx.lineWidth = 3.5;
  ctx.stroke();
  ctx.restore();

  return finalizeTexture(key, canvas, 1, 1, false);
}

/**
 * Cream tablecloth fabric with subtle woven sheen & gold border band.
 */
export function getTableclothTexture(): THREE.CanvasTexture {
  const key = 'tablecloth_gold';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 512;
  const { canvas, ctx } = createCanvas(size);

  ctx.fillStyle = '#f5efe1';
  ctx.fillRect(0, 0, size, size);

  // Subtle vertical pleated fold shading
  for (let x = 0; x < size; x += 32) {
    const foldGrad = ctx.createLinearGradient(x, 0, x + 32, 0);
    foldGrad.addColorStop(0, 'rgba(196, 178, 148, 0.16)');
    foldGrad.addColorStop(0.5, 'rgba(255, 253, 248, 0.14)');
    foldGrad.addColorStop(1, 'rgba(196, 178, 148, 0.16)');
    ctx.fillStyle = foldGrad;
    ctx.fillRect(x, 0, 32, size);
  }

  // Gold embroidered hem stripe near bottom
  const hemGrad = ctx.createLinearGradient(0, size - 44, 0, size - 14);
  hemGrad.addColorStop(0, '#c09036');
  hemGrad.addColorStop(0.5, '#e8c468');
  hemGrad.addColorStop(1, '#b5832b');
  ctx.fillStyle = hemGrad;
  ctx.fillRect(0, size - 38, size, 20);

  return finalizeTexture(key, canvas, 2, 1, true);
}

/**
 * Festive crimson red carpet with ornate Indonesian gold border pattern.
 */
export function getRedCarpetTexture(): THREE.CanvasTexture {
  const key = 'red_carpet';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 512;
  const { canvas, ctx } = createCanvas(size);

  // Rich crimson velvet carpet base
  const grad = ctx.createLinearGradient(0, 0, size, 0);
  grad.addColorStop(0, '#821c24');
  grad.addColorStop(0.15, '#9d252f');
  grad.addColorStop(0.5, '#ab2b36');
  grad.addColorStop(0.85, '#9d252f');
  grad.addColorStop(1, '#821c24');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle carpet weave dots
  ctx.fillStyle = 'rgba(255, 210, 170, 0.05)';
  for (let y = 0; y < size; y += 8) {
    for (let x = 0; x < size; x += 8) {
      if ((x + y) % 16 === 0) ctx.fillRect(x, y, 3, 3);
    }
  }

  // Gold double border stripes along left & right edges
  const drawBorder = (x: number) => {
    ctx.fillStyle = '#dfb556';
    ctx.fillRect(x, 0, 14, size);
    ctx.fillStyle = '#73181e';
    ctx.fillRect(x + 4, 0, 6, size);
    ctx.fillStyle = '#f2d37c';
    for (let y = 12; y < size; y += 28) {
      ctx.beginPath();
      ctx.moveTo(x + 7, y - 6);
      ctx.lineTo(x + 12, y);
      ctx.lineTo(x + 7, y + 6);
      ctx.lineTo(x + 2, y);
      ctx.closePath();
      ctx.fill();
    }
  };

  drawBorder(22);
  drawBorder(size - 36);

  return finalizeTexture(key, canvas, 1, 3, true);
}

/**
 * Warm cream courtyard marble / festive stone tile texture for floors & gallery plinth.
 */
export function getCourtyardTileTexture(): THREE.CanvasTexture {
  const key = 'courtyard_tiles';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 512;
  const { canvas, ctx } = createCanvas(size);

  ctx.fillStyle = '#f2eadb';
  ctx.fillRect(0, 0, size, size);

  const tiles = 4;
  const step = size / tiles;

  for (let gx = 0; gx < tiles; gx++) {
    for (let gy = 0; gy < tiles; gy++) {
      const shade = (gx + gy) % 2 === 0 ? '#f6efe2' : '#ece2cf';
      ctx.fillStyle = shade;
      ctx.fillRect(gx * step + 3, gy * step + 3, step - 6, step - 6);

      // Subtle corner diamond inlay
      ctx.fillStyle = '#d9c5a0';
      ctx.beginPath();
      ctx.moveTo(gx * step, gy * step - 7);
      ctx.lineTo(gx * step + 7, gy * step);
      ctx.lineTo(gx * step, gy * step + 7);
      ctx.lineTo(gx * step - 7, gy * step);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Soft grout lines
  ctx.strokeStyle = 'rgba(176, 152, 118, 0.35)';
  ctx.lineWidth = 3;
  for (let i = 0; i <= tiles; i++) {
    ctx.beginPath();
    ctx.moveTo(i * step, 0);
    ctx.lineTo(i * step, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i * step);
    ctx.lineTo(size, i * step);
    ctx.stroke();
  }

  return finalizeTexture(key, canvas, 6, 6, true);
}

/**
 * Cozy stylized garden grass texture (for future outdoor kondangan map + decorative accents).
 */
export function getStylizedGrassTexture(): THREE.CanvasTexture {
  const key = 'stylized_grass';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 512;
  const { canvas, ctx } = createCanvas(size);

  ctx.fillStyle = '#97bf7a';
  ctx.fillRect(0, 0, size, size);

  let seed = 109;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.fillStyle = rand() > 0.5 ? '#86b068' : '#a8cf89';
    ctx.beginPath();
    ctx.ellipse(x, y, 4 + rand() * 8, 2 + rand() * 4, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeTexture(key, canvas, 6, 6, true);
}

/**
 * Printed Panitia / VIP NameTag badge texture.
 */
export function getNameTagTexture(): THREE.CanvasTexture {
  const key = 'nametag_badge';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 512;
  const { canvas, ctx } = createCanvas(size);

  ctx.fillStyle = '#fcf8ef';
  ctx.fillRect(0, 0, size, size);

  // Top gold & navy header banner
  ctx.fillStyle = '#25334a';
  ctx.fillRect(0, 0, size, 128);
  ctx.fillStyle = '#d9ab4c';
  ctx.fillRect(0, 120, size, 18);

  ctx.fillStyle = '#fff9eb';
  ctx.font = 'bold 54px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PANITIA WO', size / 2, 86);

  // Cute chibi silhouette icon
  ctx.fillStyle = '#e7dcc8';
  ctx.fillRect(156, 170, 200, 180);
  ctx.fillStyle = '#4a3d33';
  ctx.beginPath();
  ctx.arc(256, 232, 38, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(256, 336, 56, Math.PI, Math.PI * 2);
  ctx.fill();

  // Name lines
  ctx.fillStyle = '#3a2c20';
  ctx.font = 'bold 42px sans-serif';
  ctx.fillText('VIP ACCESS', size / 2, 412);

  // Mini barcode
  ctx.fillStyle = '#2c2c2c';
  for (let x = 110; x < 402; x += 14) {
    const w = (x * 7) % 10 > 4 ? 7 : 3;
    ctx.fillRect(x, 440, w, 40);
  }

  return finalizeTexture(key, canvas, 1, 1, false);
}

/**
 * Classic Indonesian red-and-white striped plastic takeaway bag (Kresek) texture.
 */
export function getKresekTexture(): THREE.CanvasTexture {
  const key = 'kresek_stripes';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 512;
  const { canvas, ctx } = createCanvas(size);

  ctx.fillStyle = '#fffaf5';
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = '#e5454b';
  const stripeW = 32;
  for (let x = 0; x < size; x += stripeW * 2) {
    ctx.fillRect(x, 0, stripeW, size);
  }

  // Subtle plastic crinkle highlights
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  for (let i = 0; i < 18; i++) {
    ctx.beginPath();
    ctx.ellipse(
      (i * 73) % size,
      (i * 119) % size,
      60,
      10,
      0.6,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }

  return finalizeTexture(key, canvas, 2, 1, true);
}

/**
 * Pelaminan inner sage-green backdrop panel with ornate painted gold scrollwork.
 */
export function getPelaminanPanelTexture(): THREE.CanvasTexture {
  const key = 'pelaminan_panel';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 512;
  const { canvas, ctx } = createCanvas(size);

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#b0c9b7');
  grad.addColorStop(1, '#98b4a1');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Ornate gold double arch frame & decorative swirls
  ctx.strokeStyle = '#d3a854';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(256, 268, 210, Math.PI, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#e8c775';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(256, 268, 194, Math.PI, Math.PI * 2);
  ctx.stroke();

  // Crown scroll motif at top center
  ctx.save();
  ctx.translate(256, 108);
  ctx.strokeStyle = '#d8ae58';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(dir * 38, -24, dir * 70, 12, dir * 56, 36);
    ctx.bezierCurveTo(dir * 42, 52, dir * 20, 32, dir * 32, 18);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(dir * 62, 22);
    ctx.bezierCurveTo(dir * 100, 12, dir * 130, 56, dir * 110, 82);
    ctx.stroke();
  }
  ctx.fillStyle = '#ebd082';
  ctx.beginPath();
  ctx.arc(0, -4, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  return finalizeTexture(key, canvas, 1, 1, false);
}


/**
 * Crisp ceramic subway-tile kitchen backsplash texture for Zone 3 Dapur Katering!
 */
export function getKitchenBacksplashTexture(): THREE.CanvasTexture {
  const key = 'kitchen_backsplash_tile';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 512;
  const { canvas, ctx } = createCanvas(size);

  // Soft hygienic mint-white grout background
  ctx.fillStyle = '#aebbb4';
  ctx.fillRect(0, 0, size, size);

  const rows = 8;
  const cols = 4;
  const tileH = size / rows;
  const tileW = size / cols;
  const gap = 4;

  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : tileW * 0.5;
    for (let c = -1; c <= cols; c++) {
      const x = c * tileW + offset + gap * 0.5;
      const y = r * tileH + gap * 0.5;
      const w = tileW - gap;
      const h = tileH - gap;

      const grad = ctx.createLinearGradient(x, y, x, y + h);
      grad.addColorStop(0, '#f4faf7');
      grad.addColorStop(0.55, '#e6f0eb');
      grad.addColorStop(1, '#d6e4dd');
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, w, h);

      // Subtle ceramic top highlight
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.fillRect(x + 2, y + 2, w - 4, 4);
    }
  }

  // Stainless steel decorative horizontal divider strip
  ctx.fillStyle = '#8b99a3';
  ctx.fillRect(0, size * 0.48, size, 12);
  ctx.fillStyle = '#d8e2e8';
  ctx.fillRect(0, size * 0.48 + 3, size, 4);

  return finalizeTexture(key, canvas, 3, 2, true);
}
