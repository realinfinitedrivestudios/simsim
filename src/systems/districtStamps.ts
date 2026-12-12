import type { DistrictStamp, DistrictStampItem } from '../types/catalogTypes';
import type { PlacedBuilding } from '../types/simContract';
import { TILE_SIZE } from '../universe/chunkManager';
import { resolveBuildingCatalogEntry } from '../data/catalogCompiler';

export const STARTER_DISTRICT_STAMPS: readonly DistrictStamp[] = [
  {
    id: 'stamp_solar_microgrid',
    name: 'Solar micro-grid',
    isStarter: true,
    items: [
      { catalogId: 'solar_array', relX: -2, relZ: -2, rotQuarter: 0 },
      { catalogId: 'solar_array', relX: 2, relZ: -2, rotQuarter: 0 },
      { catalogId: 'solar_array', relX: -2, relZ: 2, rotQuarter: 0 },
      { catalogId: 'starter_capacitor_pad', relX: 2, relZ: 2, rotQuarter: 0 },
      { catalogId: 'cryo_tower', relX: 0, relZ: 0, rotQuarter: 0 },
    ],
  },
  {
    id: 'stamp_cryo_refiner_cluster',
    name: 'Cryo refiner cluster',
    isStarter: true,
    items: [
      { catalogId: 'portable_refiner', relX: -2, relZ: 0, rotQuarter: 0 },
      { catalogId: 'portable_refiner', relX: 2, relZ: 0, rotQuarter: 2 },
      { catalogId: 'starter_ore_auger', relX: 0, relZ: -2, rotQuarter: 0 },
      { catalogId: 'cryo_tower', relX: 0, relZ: 0, rotQuarter: 0 },
      { catalogId: 'starter_storage_silo', relX: 0, relZ: 2, rotQuarter: 0 },
    ],
  },
  {
    id: 'stamp_civic_habitat_plaza',
    name: 'Civic habitat plaza',
    isStarter: true,
    items: [
      { catalogId: 'habitat_dome', relX: 0, relZ: 0, rotQuarter: 0 },
      { catalogId: 'starter_lantern_plaza', relX: -3, relZ: 0, rotQuarter: 0 },
      { catalogId: 'starter_lantern_plaza', relX: 3, relZ: 0, rotQuarter: 0 },
      { catalogId: 'starter_hydro_pod', relX: 0, relZ: -3, rotQuarter: 0 },
      { catalogId: 'starter_water_pump', relX: 0, relZ: 3, rotQuarter: 0 },
    ],
  },
];

/**
 * Pure 90-degree clockwise grid rotation around local (0, 0):
 * Each quarter turn maps (relX, relZ) -> (-relZ, relX).
 */
export function rotateStampItems90(
  items: readonly DistrictStampItem[],
  quarters: number,
): DistrictStampItem[] {
  const q = ((quarters % 4) + 4) % 4;
  return items.map((item) => {
    let x = item.relX;
    let z = item.relZ;
    for (let i = 0; i < q; i++) {
      const nextX = -z;
      const nextZ = x;
      x = nextX === 0 ? 0 : nextX;
      z = nextZ === 0 ? 0 : nextZ;
    }
    return {
      catalogId: item.catalogId,
      relX: x,
      relZ: z,
      rotQuarter: (((item.rotQuarter + q) % 4 + 4) % 4) as 0 | 1 | 2 | 3,
    };
  });
}

export interface ExpandedStampPlacement {
  catalogId: string;
  worldX: number;
  worldZ: number;
  rotation: number;
  rotQuarter: 0 | 1 | 2 | 3;
}

export function expandStampWorldPlacements(
  stamp: DistrictStamp,
  originWorldX: number,
  originWorldZ: number,
  rotQuarter: 0 | 1 | 2 | 3,
): ExpandedStampPlacement[] {
  const rotated = rotateStampItems90(stamp.items, rotQuarter);
  return rotated.map((item) => ({
    catalogId: item.catalogId,
    worldX: Number((originWorldX + item.relX * TILE_SIZE).toFixed(2)),
    worldZ: Number((originWorldZ + item.relZ * TILE_SIZE).toFixed(2)),
    rotation: item.rotQuarter * (Math.PI / 2),
    rotQuarter: item.rotQuarter,
  }));
}

export function captureAreaAsStamp(
  name: string,
  anchor: Pick<PlacedBuilding, 'x' | 'z'>,
  buildings: readonly PlacedBuilding[],
  worldCode: string,
  radiusTiles = 6,
): DistrictStamp {
  const maxDist = radiusTiles * TILE_SIZE;
  const items: DistrictStampItem[] = [];

  for (const b of buildings) {
    if (b.worldCode !== worldCode) continue;
    const dx = b.x - anchor.x;
    const dz = b.z - anchor.z;
    if (Math.hypot(dx, dz) > maxDist) continue;
    const entry = resolveBuildingCatalogEntry(b);
    const relX = Math.round(dx / TILE_SIZE);
    const relZ = Math.round(dz / TILE_SIZE);
    const q = (((Math.round(b.rotationY / (Math.PI / 2)) % 4) + 4) % 4) as 0 | 1 | 2 | 3;
    items.push({
      catalogId: entry.id,
      relX: relX === 0 ? 0 : relX,
      relZ: relZ === 0 ? 0 : relZ,
      rotQuarter: q,
    });
    if (items.length >= 16) break;
  }

  return {
    id: `stamp_custom_${Date.now().toString(36)}`,
    name: name.trim().slice(0, 36) || 'Custom district',
    items,
  };
}

export function getAllDistrictStamps(savedStamps: readonly DistrictStamp[]): DistrictStamp[] {
  return [...STARTER_DISTRICT_STAMPS, ...savedStamps];
}
