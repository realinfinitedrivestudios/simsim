import { resolvePlanetProfile } from '../universe/archetypes';
import { portalCodeToGlyphIndices } from '../universe/seedEngine';
import { shareOrDownloadFile } from './nativeBridge';

export interface SeedPostcardOptions {
  portalCode: string;
  worldName?: string;
  speciesName?: string;
  category?: 'world' | 'flora' | 'fauna' | 'mineral' | 'wonder';
  niche?: string;
  massKg?: number;
  yieldMaterial?: string;
  paletteHex?: [string, string, string];
}

/**
 * Draws one of the 16 geometric cosmic glyph symbols onto a 2D canvas cell (zero external assets).
 */
function drawGlyphSymbol(
  ctx: CanvasRenderingContext2D,
  glyphIndex: number,
  cx: number,
  cy: number,
  r: number,
): void {
  ctx.beginPath();
  const shape = glyphIndex % 8;
  const inner = glyphIndex >= 8;

  if (shape === 0) {
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
  } else if (shape === 1) {
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r, cy);
    ctx.closePath();
  } else if (shape === 2) {
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r * 0.9, cy + r * 0.8);
    ctx.lineTo(cx - r * 0.9, cy + r * 0.8);
    ctx.closePath();
  } else if (shape === 3) {
    ctx.rect(cx - r * 0.78, cy - r * 0.78, r * 1.56, r * 1.56);
  } else if (shape === 4) {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  } else if (shape === 5) {
    ctx.moveTo(cx - r, cy);
    ctx.lineTo(cx + r, cy);
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx, cy + r);
  } else if (shape === 6) {
    ctx.arc(cx, cy, r * 0.88, -Math.PI * 0.85, Math.PI * 0.45);
  } else {
    ctx.moveTo(cx - r * 0.8, cy - r * 0.8);
    ctx.lineTo(cx + r * 0.8, cy + r * 0.8);
    ctx.moveTo(cx + r * 0.8, cy - r * 0.8);
    ctx.lineTo(cx - r * 0.8, cy + r * 0.8);
  }
  ctx.stroke();

  if (inner) {
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.28, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Generates a framed 1200x675 PNG Seed + Coordinate Postcard purely via an offscreen HTML5 2D <canvas>.
 * Strictly zero WebGL contexts, zero external network assets, 100% offline-ready.
 */
export function generateSeedPostcardPng(options: SeedPostcardOptions): string {
  const profile = resolvePlanetProfile(options.portalCode);
  const atm = profile.archetype.atmosphere;
  const glyphs = portalCodeToGlyphIndices(profile.portalCode);

  if (typeof document === 'undefined') {
    // Deterministic valid minimal 1x1 PNG data URL fallback for headless Node unit tests
    return 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  }

  const width = 1200;
  const height = 675;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  }

  // 1. Stylized biome sky gradient
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, atm.skyTop);
  grad.addColorStop(0.55, atm.fogColor);
  grad.addColorStop(1, '#09111f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // 2. Twin cosmic suns
  ctx.fillStyle = atm.sunColor;
  ctx.globalAlpha = 0.88;
  ctx.beginPath();
  ctx.arc(960, 175, 78, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = atm.companionSunColor;
  ctx.globalAlpha = 0.78;
  ctx.beginPath();
  ctx.arc(1055, 220, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // 3. Layered biome horizon ridges
  const drawRidge = (yBase: number, amp: number, freq: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let x = 0; x <= width; x += 24) {
      const y =
        yBase -
        Math.sin(x * freq + profile.coords.planetIdx * 1.7) * amp -
        Math.cos(x * freq * 2.1 + profile.coords.systemIdx) * (amp * 0.45);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();
  };

  drawRidge(465, 36, 0.005, atm.strataColors[3]);
  drawRidge(515, 24, 0.008, atm.strataColors[2]);
  drawRidge(575, 14, 0.011, atm.strataColors[0]);

  // 4. Crisp editorial dark glass frame card
  ctx.fillStyle = 'rgba(10, 17, 30, 0.78)';
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(44, 44, width - 88, height - 88, 28);
  ctx.fill();
  ctx.stroke();

  // 5. Header badge & title
  ctx.fillStyle = atm.sunColor;
  ctx.font = '700 18px system-ui, -apple-system, sans-serif';
  ctx.fillText('SIM SIM · COSMIC DISCOVERY POSTCARD', 86, 108);

  const primaryTitle = options.speciesName || options.worldName || profile.planetName;
  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 54px system-ui, -apple-system, sans-serif';
  ctx.fillText(primaryTitle.slice(0, 32), 86, 182);

  const subtitle = options.speciesName
    ? `${options.worldName ?? profile.planetName} · ${profile.archetype.name}`
    : `${profile.archetype.name} · ${profile.galaxyType.toUpperCase()} GALAXY #${profile.coords.galaxy}`;
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '500 24px system-ui, -apple-system, sans-serif';
  ctx.fillText(subtitle, 86, 224);

  // 6. Species / World Stats Badges
  const statsLines: string[] = [];
  if (options.category && options.category !== 'world') {
    statsLines.push(`Category: ${options.category.toUpperCase()}`);
  }
  if (options.niche) {
    statsLines.push(`Ecological niche: ${options.niche}`);
  }
  if (typeof options.massKg === 'number') {
    statsLines.push(`Estimated mass: ${options.massKg.toLocaleString()} kg`);
  }
  if (options.yieldMaterial) {
    statsLines.push(`Primary composition: ${options.yieldMaterial}`);
  }
  if (statsLines.length === 0) {
    statsLines.push(`Rule: ${profile.archetype.ruleSummary}`);
    statsLines.push(`Hazard tier: ${profile.archetype.hazardTier} · Veins: ${profile.archetype.veins.slice(0, 3).join(', ')}`);
  }

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '500 21px system-ui, -apple-system, sans-serif';
  statsLines.slice(0, 3).forEach((line, i) => {
    ctx.fillText(line.slice(0, 74), 86, 290 + i * 36);
  });

  // 7. Palette Swatches
  const palette = options.paletteHex ?? [
    atm.strataColors[2],
    atm.floraColors[0],
    atm.sunColor,
  ];
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 15px system-ui, -apple-system, sans-serif';
  ctx.fillText('BIOME PALETTE', 86, 424);
  palette.forEach((hex, idx) => {
    ctx.fillStyle = hex;
    ctx.beginPath();
    ctx.roundRect(86 + idx * 72, 438, 56, 26, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  });

  // 8. 20-Symbol Portal Glyph Strip + Shareable Portal Code Footer
  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(86, 494, width - 172, 108, 18);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#38bdf8';
  ctx.font = '700 26px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText(profile.portalCode, 114, 536);

  ctx.strokeStyle = '#e2e8f0';
  ctx.fillStyle = atm.sunColor;
  ctx.lineWidth = 2;
  const glyphCount = Math.min(20, glyphs.length);
  const startX = 122;
  const stepX = (width - 244) / Math.max(1, glyphCount - 1);
  for (let i = 0; i < glyphCount; i++) {
    drawGlyphSymbol(ctx, glyphs[i]!, startX + i * stepX, 574, 11);
  }

  return canvas.toDataURL('image/png');
}

export function downloadSeedPostcardPng(options: SeedPostcardOptions): string {
  const dataUrl = generateSeedPostcardPng(options);
  const slug = (options.speciesName ?? options.worldName ?? options.portalCode)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);
  void shareOrDownloadFile({
    fileName: `simsim-postcard-${slug || 'world'}.png`,
    data: dataUrl,
    mimeType: 'image/png',
    shareTitle: 'Sim Sim Discovery Postcard',
  });
  return dataUrl;
}
