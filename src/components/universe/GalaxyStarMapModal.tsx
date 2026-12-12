import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Compass,
  MapPin,
  Orbit,
  ShieldAlert,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { MICROCOPY } from '../../data/microcopy';
import { useSimStore } from '../../store/useSimStore';
import { resolvePlanetProfile } from '../../universe/archetypes';
import { createSeededRng } from '../../universe/prng';
import {
  decodePortalCode,
  encodePortalCode,
  getGalaxyType,
  getSystemInfo,
} from '../../universe/seedEngine';
import { TactileButton } from '../TactileButton';

interface StarNode {
  index: number;
  sectorX: number;
  sectorY: number;
  sectorZ: number;
  systemIdx: number;
  mapX: number;
  mapY: number;
  spectral: ReturnType<typeof getSystemInfo>['spectralClass'];
  color: string;
  planetCount: number;
  wealthTier: 1 | 2 | 3;
  conflictTier: 1 | 2 | 3;
  name: string;
}

const STAR_SYLLABLES_A = ['Aur', 'Vel', 'Kyr', 'Sol', 'Thal', 'Nyx', 'Cael', 'Orp', 'Vex', 'Lyr'];
const STAR_SYLLABLES_B = ['ion', 'ara', 'os', 'en', 'is', 'um', 'ex', 'al', 'or', 'ea'];

const SPECTRAL_COLOR: Record<ReturnType<typeof getSystemInfo>['spectralClass'], string> = {
  yellow_g: '#fde68a',
  red_m: '#fb923c',
  green_e: '#34d399',
  blue_o: '#7dd3fc',
  binary: '#e879f9',
};

const SPECTRAL_LABEL: Record<ReturnType<typeof getSystemInfo>['spectralClass'], string> = {
  yellow_g: 'Yellow G',
  red_m: 'Red M',
  green_e: 'Emerald E',
  blue_o: 'Blue O',
  binary: 'Binary',
};

function formatGalaxyTypeLabel(type: ReturnType<typeof getGalaxyType>): string {
  switch (type) {
    case 'normal':
      return 'Balanced galaxy';
    case 'lush':
      return 'Lush galaxy';
    case 'harsh':
      return 'Harsh galaxy';
    case 'exotic':
      return 'Exotic galaxy';
    case 'ancient_relic':
      return 'Ancient relic galaxy';
    case 'shattered':
      return 'Shattered galaxy';
  }
}

function buildGalaxyCluster(galaxy: number): StarNode[] {
  const rng = createSeededRng(`simsim:starmap:g${galaxy}`);
  const nodes: StarNode[] = [];

  // Always include the home starter system as Node 0 in Galaxy 0 for instant orientation
  if (galaxy === 0) {
    const info = getSystemInfo(0, 0, 0, 0, 0);
    nodes.push({
      index: 0,
      sectorX: 0,
      sectorY: 0,
      sectorZ: 0,
      systemIdx: 0,
      mapX: 0,
      mapY: 0,
      spectral: info.spectralClass,
      color: SPECTRAL_COLOR[info.spectralClass],
      planetCount: info.planetCount,
      wealthTier: info.wealthTier,
      conflictTier: info.conflictTier,
      name: 'Aurelia Core',
    });
  }

  const total = 34;
  for (let i = nodes.length; i < total; i++) {
    const angle = i * 2.39996 + rng.range(-0.18, 0.18);
    const radius = 0.14 + Math.sqrt(i / total) * 0.82;
    const mapX = Math.cos(angle) * radius;
    const mapY = Math.sin(angle) * radius;
    const sectorX = Math.round(mapX * 1400);
    const sectorY = Math.round(rng.range(-120, 120));
    const sectorZ = Math.round(mapY * 1400);
    const systemIdx = rng.int(0, 1023);
    const info = getSystemInfo(galaxy, sectorX, sectorY, sectorZ, systemIdx);
    const name = `${STAR_SYLLABLES_A[rng.int(0, STAR_SYLLABLES_A.length - 1)]}${STAR_SYLLABLES_B[rng.int(0, STAR_SYLLABLES_B.length - 1)]}-${(i + 1) * 11}`;
    nodes.push({
      index: i,
      sectorX,
      sectorY,
      sectorZ,
      systemIdx,
      mapX,
      mapY,
      spectral: info.spectralClass,
      color: SPECTRAL_COLOR[info.spectralClass],
      planetCount: info.planetCount,
      wealthTier: info.wealthTier,
      conflictTier: info.conflictTier,
      name,
    });
  }

  return nodes;
}

/**
 * Interactive HTML5 2D <canvas> Galaxy Star Map (strictly ZERO second WebGL context).
 */
export function GalaxyStarMapModal() {
  const activePortalCode = useSimStore((s) => s.world.activePortalCode);
  const buildings = useSimStore((s) => s.world.buildings);
  const warpToWorld = useSimStore((s) => s.world.warpToWorld);

  const activeDecoded = useMemo(() => decodePortalCode(activePortalCode), [activePortalCode]);
  const [galaxy, setGalaxy] = useState<number>(activeDecoded.ok ? activeDecoded.coords.galaxy : 0);
  const [selectedStarIdx, setSelectedStarIdx] = useState<number>(0);
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  const galaxyType = useMemo(() => getGalaxyType(galaxy), [galaxy]);
  const stars = useMemo(() => buildGalaxyCluster(galaxy), [galaxy]);
  const selectedStar = stars[selectedStarIdx] ?? stars[0]!;

  const colonizedWorldCodes = useMemo(() => {
    const set = new Set<string>();
    for (const b of buildings) set.add(b.worldCode);
    return set;
  }, [buildings]);

  // Generate planets orbiting the selected star
  const orbitingPlanets = useMemo(() => {
    return Array.from({ length: selectedStar.planetCount }, (_, planetIdx) => {
      const portalCode = encodePortalCode({
        galaxy,
        sectorX: selectedStar.sectorX,
        sectorY: selectedStar.sectorY,
        sectorZ: selectedStar.sectorZ,
        systemIdx: selectedStar.systemIdx,
        planetIdx,
        tileX: 0,
        tileZ: 0,
      });
      const profile = resolvePlanetProfile(portalCode);
      return {
        planetIdx,
        portalCode,
        profile,
        isCurrent: portalCode === activePortalCode,
        isColonized: colonizedWorldCodes.has(portalCode),
      };
    });
  }, [galaxy, selectedStar, activePortalCode, colonizedWorldCodes]);

  // Render crisp 2D canvas star map
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const width = canvas.clientWidth || 560;
    const height = canvas.clientHeight || 220;
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    // Deep cosmic backdrop
    const grad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.5,
      10,
      width * 0.5,
      height * 0.5,
      width * 0.72,
    );
    grad.addColorStop(0, '#142038');
    grad.addColorStop(1, '#090e1a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    const cx = width * 0.5 + pan.x;
    const cy = height * 0.5 + pan.y;
    const scaleX = width * 0.43 * zoom;
    const scaleY = height * 0.41 * zoom;

    // Subtle polar grid rings
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
    ctx.lineWidth = 1;
    for (let r = 0.3; r <= 0.95; r += 0.3) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, scaleX * r, scaleY * r, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Constellations / route links
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.beginPath();
    for (let i = 1; i < stars.length; i++) {
      const a = stars[i - 1]!;
      const b = stars[i]!;
      ctx.moveTo(cx + a.mapX * scaleX, cy + a.mapY * scaleY);
      ctx.lineTo(cx + b.mapX * scaleX, cy + b.mapY * scaleY);
    }
    ctx.stroke();

    // Draw star nodes
    for (const star of stars) {
      const sx = cx + star.mapX * scaleX;
      const sy = cy + star.mapY * scaleY;
      const isSel = star.index === selectedStar.index;

      if (isSel) {
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sx, sy, 11, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = star.color;
      ctx.beginPath();
      ctx.arc(sx, sy, isSel ? 5.2 : 3.4, 0, Math.PI * 2);
      ctx.fill();

      if (isSel || star.index === 0) {
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '600 11px system-ui, sans-serif';
        ctx.fillText(star.name, sx + 10, sy + 4);
      }
    }

    ctx.restore();
  }, [stars, selectedStar, zoom, pan]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    const cx = rect.width * 0.5 + pan.x;
    const cy = rect.height * 0.5 + pan.y;
    const scaleX = rect.width * 0.43 * zoom;
    const scaleY = rect.height * 0.41 * zoom;

    let closest = selectedStarIdx;
    let bestDist = 26;
    for (const star of stars) {
      const sx = cx + star.mapX * scaleX;
      const sy = cy + star.mapY * scaleY;
      const d = Math.hypot(px - sx, py - sy);
      if (d < bestDist) {
        bestDist = d;
        closest = star.index;
      }
    }
    setSelectedStarIdx(closest);
  };

  return (
    <div className="space-y-4" data-testid="galaxy-starmap-modal">
      {/* Galaxy Selector Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] p-2.5">
        <div className="flex items-center gap-2">
          <TactileButton
            variant="ghost"
            size="sm"
            aria-label="Previous galaxy"
            onClick={() => {
              setGalaxy((g) => (g + 255) % 256);
              setSelectedStarIdx(0);
            }}
          >
            <ChevronLeft className="h-4 w-4" />
          </TactileButton>
          <div>
            <div className="font-numeric text-sm font-bold text-[var(--color-ink-primary)]">
              {MICROCOPY.universe.galaxyLabel} #{galaxy} / 255
            </div>
            <div className="text-[11px] text-[var(--color-ink-secondary)]">
              {formatGalaxyTypeLabel(galaxyType)}
            </div>
          </div>
          <TactileButton
            variant="ghost"
            size="sm"
            aria-label="Next galaxy"
            onClick={() => {
              setGalaxy((g) => (g + 1) % 256);
              setSelectedStarIdx(0);
            }}
          >
            <ChevronRight className="h-4 w-4" />
          </TactileButton>
        </div>

        <div className="flex items-center gap-1.5">
          <TactileButton
            variant="ghost"
            size="sm"
            aria-label="Zoom out star map"
            onClick={() => setZoom((z) => Math.max(0.65, Number((z - 0.2).toFixed(2))))}
          >
            <ZoomOut className="h-4 w-4" />
          </TactileButton>
          <TactileButton
            variant="ghost"
            size="sm"
            aria-label="Zoom in star map"
            onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.2).toFixed(2))))}
          >
            <ZoomIn className="h-4 w-4" />
          </TactileButton>
        </div>
      </div>

      {/* Interactive HTML5 2D Star Cluster Canvas */}
      <div className="overflow-hidden rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-void)]">
        <canvas
          ref={canvasRef}
          data-testid="starmap-2d-canvas"
          className="block h-[200px] w-full cursor-crosshair sm:h-[220px]"
          onClick={handleCanvasClick}
          onPointerDown={(e) => {
            dragRef.current = {
              active: true,
              startX: e.clientX,
              startY: e.clientY,
              origX: pan.x,
              origY: pan.y,
            };
          }}
          onPointerMove={(e) => {
            if (!dragRef.current.active) return;
            setPan({
              x: dragRef.current.origX + (e.clientX - dragRef.current.startX),
              y: dragRef.current.origY + (e.clientY - dragRef.current.startY),
            });
          }}
          onPointerUp={() => {
            dragRef.current.active = false;
          }}
          onPointerLeave={() => {
            dragRef.current.active = false;
          }}
        />
      </div>

      {/* Selected Star System Summary */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <Orbit className="h-4 w-4 text-[var(--color-accent-solar)]" />
          <span className="text-sm font-semibold text-[var(--color-ink-primary)]">
            {selectedStar.name}
          </span>
          <span className="rounded-md bg-[var(--color-surface-elevated)] px-2 py-0.5 font-numeric text-[11px] font-semibold text-[var(--color-accent-cyan)]">
            {SPECTRAL_LABEL[selectedStar.spectral]}
          </span>
        </div>
        <div className="flex items-center gap-3 font-numeric text-xs text-[var(--color-ink-secondary)]">
          <span>
            {MICROCOPY.universe.wealthLabel} {selectedStar.wealthTier}/3
          </span>
          <span>
            {MICROCOPY.universe.conflictLabel} {selectedStar.conflictTier}/3
          </span>
          <span>{selectedStar.planetCount} worlds</span>
        </div>
      </div>

      {/* Orbiting Planets List */}
      <div className="space-y-2.5">
        {orbitingPlanets.map(({ planetIdx, portalCode, profile, isCurrent, isColonized }) => (
          <div
            key={portalCode}
            className="flex flex-col gap-2.5 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-[var(--color-ink-primary)]">
                  {planetIdx + 1}. {profile.planetName}
                </span>
                <span className="rounded-md bg-[var(--color-surface-elevated)] px-2 py-0.5 text-[11px] font-medium text-[var(--color-accent-bio)]">
                  {profile.archetype.name}
                </span>
                {isColonized && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-[var(--color-surface-elevated)] px-2 py-0.5 text-[11px] font-semibold text-[var(--color-accent-solar)]">
                    <MapPin className="h-3 w-3" />
                    {MICROCOPY.universe.colonizedBadge}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--color-ink-secondary)]">
                <span className="inline-flex items-center gap-1 text-[var(--color-ink-primary)]">
                  <Sparkles className="h-3 w-3 text-[var(--color-accent-solar)]" />
                  {profile.archetype.ruleSummary}
                </span>
                <span className="inline-flex items-center gap-1 text-[var(--color-ink-muted)]">
                  <ShieldAlert className="h-3 w-3" />
                  {MICROCOPY.universe.hazardLabel}: {profile.archetype.hazardTier}
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {profile.archetype.veins.map((vein) => (
                  <span
                    key={vein}
                    className="rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] px-1.5 py-0.5 text-[10px] text-[var(--color-ink-secondary)]"
                  >
                    {vein}
                  </span>
                ))}
              </div>
            </div>

            <div className="shrink-0">
              <TactileButton
                variant={isCurrent ? 'secondary' : 'primary'}
                size="sm"
                disabled={isCurrent}
                dataTip={MICROCOPY.tooltips.warpHere}
                onClick={() => void warpToWorld(portalCode, profile.planetName)}
              >
                <Compass className="h-3.5 w-3.5" />
                <span>
                  {isCurrent ? MICROCOPY.universe.currentWorld : MICROCOPY.universe.warpHere}
                </span>
              </TactileButton>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
