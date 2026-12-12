import * as THREE from 'three';

/**
 * Generates a tileable 512x512 grayscale regolith micro-relief texture
 * (strictly capped at 512px per Sim Sim mobile WebGL2 VRAM ceiling).
 */
export function createTerrainMicroReliefTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);

    // Deterministic LCG speckle + terraced dust ripples
    let s = 48271;
    const rand = () => {
      s = (Math.imul(s, 16807) + 12345) >>> 0;
      return (s & 0xffff) / 0xffff;
    };

    for (let i = 0; i < 4200; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 1 + rand() * 3.5;
      const v = Math.floor(92 + rand() * 84);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle concentric wind-carved dust striations
    ctx.strokeStyle = 'rgba(215, 215, 215, 0.08)';
    ctx.lineWidth = 2;
    for (let y = 0; y < size; y += 16) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= size; x += 32) {
        ctx.lineTo(x, y + Math.sin((x / size) * Math.PI * 4 + y * 0.1) * 4);
      }
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 14);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Soft radial contact-shadow texture for grounding colony buildings cleanly on terrain.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.12,
      size / 2,
      size / 2,
      size * 0.5,
    );
    grad.addColorStop(0, 'rgba(5, 8, 14, 0.72)');
    grad.addColorStop(0.58, 'rgba(5, 8, 14, 0.34)');
    grad.addColorStop(1, 'rgba(5, 8, 14, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}
