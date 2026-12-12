import { EVO_TURRET_RECIPES, getDoctrineById, getRelicById } from '../data/relicCatalog';
import type { SprintRecap } from '../types/simContract';
import { shareOrDownloadFile } from './nativeBridge';

/**
 * Pure offline HTML5 2D <canvas> 1200x675 PNG Build Summary Card exporter.
 * Zero WebGL context creation — safe on mobile WebViews and Safari.
 */
export function generateBuildSummaryPng(
  recap: SprintRecap,
  colonyName = 'Aurelia Frontier',
): string {
  if (typeof document === 'undefined') {
    return 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  }

  const width = 1200;
  const height = 675;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return 'data:image/png;base64,';
  }

  // Deep cosmic slate gradient backdrop
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#070b14');
  bg.addColorStop(0.55, '#0f172a');
  bg.addColorStop(1, '#1e1b4b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle geometric blueprint grid
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= width; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = 0; y <= height; y += 48) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // Framing border
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(26, 26, width - 52, height - 52);

  // Header brand & title
  ctx.fillStyle = '#fbbf24';
  ctx.font = '700 18px system-ui, -apple-system, sans-serif';
  ctx.fillText('SIM SIM · LAUNCH SPRINT BUILD CARD', 58, 76);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 40px system-ui, -apple-system, sans-serif';
  const titleText =
    recap.outcome === 'victory'
      ? `${colonyName} — Wave ${recap.waveReached} Cleared`
      : `${colonyName} — Wave ${recap.waveReached} Reached`;
  ctx.fillText(titleText.slice(0, 44), 58, 128);

  const doctrine = getDoctrineById(recap.doctrineId);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 20px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    `Doctrine: ${doctrine.name}  ·  Anomaly Heat ${recap.heatLevel}  ·  Seed: ${recap.runSeed}`,
    58,
    166,
  );

  // Stat cards row
  const statCards = [
    { label: 'WAVE REACHED', value: `W${recap.waveReached}`, accent: '#38bdf8' },
    { label: 'BOSSES FELLED', value: String(recap.bossesDefeated), accent: '#f97316' },
    { label: 'SHIP STARS', value: `+${recap.shipStarsEarned}`, accent: '#fbbf24' },
    { label: 'CREDITS', value: `+${Math.round(recap.creditsEarned)}`, accent: '#34d399' },
  ];

  statCards.forEach((card, idx) => {
    const cx = 58 + idx * 276;
    const cy = 198;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.fillRect(cx, cy, 256, 102);
    ctx.strokeStyle = card.accent;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(cx, cy, 256, 102);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 13px system-ui, -apple-system, sans-serif';
    ctx.fillText(card.label, cx + 18, cy + 32);

    ctx.fillStyle = card.accent;
    ctx.font = '800 36px system-ui, -apple-system, sans-serif';
    ctx.fillText(card.value, cx + 18, cy + 80);
  });

  // Evolved Turrets section
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '700 18px system-ui, -apple-system, sans-serif';
  ctx.fillText('EVOLVED TURRETS', 58, 344);

  if (recap.evolvedTurretIds.length === 0) {
    ctx.fillStyle = '#64748b';
    ctx.font = '500 16px system-ui, -apple-system, sans-serif';
    ctx.fillText('No EVO fusions triggered this run', 58, 376);
  } else {
    recap.evolvedTurretIds.slice(0, 4).forEach((evoId, idx) => {
      const recipe = EVO_TURRET_RECIPES.find((r) => r.id === evoId);
      const ex = 58 + idx * 276;
      ctx.fillStyle = 'rgba(30, 41, 59, 0.9)';
      ctx.fillRect(ex, 358, 256, 52);
      ctx.strokeStyle = recipe?.colorHex ?? '#fbbf24';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(ex, 358, 256, 52);
      ctx.fillStyle = recipe?.colorHex ?? '#fbbf24';
      ctx.font = '700 16px system-ui, -apple-system, sans-serif';
      ctx.fillText(recipe?.name ?? evoId, ex + 14, 390);
    });
  }

  // Drafted Relics list
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '700 18px system-ui, -apple-system, sans-serif';
  ctx.fillText(`DRAFTED RELICS (${recap.draftedRelicIds.length})`, 58, 456);

  const relicNames = recap.draftedRelicIds
    .slice(0, 9)
    .map((id) => getRelicById(id)?.name ?? id);
  if (relicNames.length === 0) {
    ctx.fillStyle = '#64748b';
    ctx.font = '500 16px system-ui, -apple-system, sans-serif';
    ctx.fillText('Frontier baseline loadout', 58, 488);
  } else {
    relicNames.forEach((name, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const rx = 58 + col * 368;
      const ry = 472 + row * 40;
      ctx.fillStyle = 'rgba(30, 41, 59, 0.78)';
      ctx.fillRect(rx, ry, 348, 30);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '600 14px system-ui, -apple-system, sans-serif';
      ctx.fillText(`• ${name}`, rx + 12, ry + 20);
    });
  }

  // Footer with tactical note & portal code
  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 14px system-ui, -apple-system, sans-serif';
  ctx.fillText(`World Portal: ${recap.worldCode}  ·  ${recap.tacticalTip.slice(0, 74)}`, 58, 626);

  return canvas.toDataURL('image/png');
}

export function downloadBuildSummaryPng(
  recap: SprintRecap,
  colonyName = 'Aurelia Frontier',
): string {
  const dataUrl = generateBuildSummaryPng(recap, colonyName);
  if (dataUrl.startsWith('data:image/png;base64,')) {
    void shareOrDownloadFile({
      fileName: `simsim-sprint-${recap.runSeed.toLowerCase()}-w${recap.waveReached}.png`,
      data: dataUrl,
      mimeType: 'image/png',
      shareTitle: 'Sim Sim Sprint Build Card',
    });
  }
  return dataUrl;
}
