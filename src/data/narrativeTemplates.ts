import type { RelicDef } from './relicCatalog';
import type { DiscoveryCategory } from '../types/simContract';

export interface SprintDeathRecapContext {
  outcome: 'victory' | 'defeat' | 'extracted';
  waveReached: number;
  heatLevel: number;
  isBossWave: boolean;
  bossTemplateId?: string;
  bossName?: string;
  bossPhase?: 1 | 2;
  bossPhase2Title?: string;
  killerKind?: 'swarmer' | 'hulk' | 'splitter' | 'drainer';
  lastHitCause?: string;
  evolvedTurretCount: number;
}

export interface SprintDeathRecapCopy {
  cause: string;
  tip: string;
}

const BOSS_COUNTER_COPY: Readonly<
  Record<
    string,
    {
      name: string;
      phase1Cause: string;
      phase2Cause: string;
      tip: string;
    }
  >
> = {
  tectonic_rift_titan: {
    name: 'Tectonic Rift Titan',
    phase1Cause: 'Tectonic Rift Titan broke through colony shields with heavy ground strikes',
    phase2Cause: 'Tectonic Rift Titan overwhelmed shields during Seismic Core Overdrive',
    tip: 'Upgrade Cryo Field or save Cryo Lockdown to slow the Titan during Phase 2 Overdrive.',
  },
  prism_hydra: {
    name: 'Prism Hydra',
    phase1Cause: 'Prism Hydra focused multi-beam volleys faster than shields could recharge',
    phase2Cause: 'Prism Hydra overwhelmed shields during Tri-Beam Refraction',
    tip: 'Pair Arc Coil upgrades with Chain-Lightning Storm to clear Prism Hydra projections.',
  },
  thermal_meltdown_core: {
    name: 'Thermal Meltdown Core',
    phase1Cause: 'Thermal Meltdown Core scorched the outer defenses with sustained heat pulses',
    phase2Cause: 'Thermal Meltdown Core overwhelmed defenses during Supercritical Venting',
    tip: 'Use Cryo Singularity Core or Shieldwright plating to steady your hull through Phase 2.',
  },
  obsidian_monolith: {
    name: 'Obsidian Monolith',
    phase1Cause: 'Obsidian Monolith outlasted turret fire and crushed perimeter plating',
    phase2Cause: 'Obsidian Monolith collapsed colony shields during Gravitic Pulse Ring',
    tip: 'Solar Lance Beam and Boss-damage relics cut through the Monolith armor in Phase 2.',
  },
  vortex_leviathan: {
    name: 'Vortex Leviathan',
    phase1Cause: 'Vortex Leviathan circled too swiftly for unassisted turrets to track cleanly',
    phase2Cause: 'Vortex Leviathan overwhelmed colony defenses during Cyclone Surge',
    tip: 'Trigger Overdrive Surge right below half health to finish Cyclone Surge quickly.',
  },
  singularity_gatekeeper: {
    name: 'Singularity Gatekeeper',
    phase1Cause: 'Singularity Gatekeeper crushed defensive shields under intense gravity waves',
    phase2Cause: 'Singularity Gatekeeper overwhelmed defenses during Event Horizon Collapse',
    tip: 'Fuse two EVO Turrets and stack Hotfix Defy before facing the Gatekeeper.',
  },
};

const ENEMY_COUNTER_COPY: Readonly<
  Record<'swarmer' | 'hulk' | 'splitter' | 'drainer', { cause: string; tip: string }>
> = {
  swarmer: {
    cause: 'Fast Swarmer packs slipped past outer fire and wore down the hull',
    tip: 'Add Arc Coil chains or rapid fire rate relics to sweep packs before they close in.',
  },
  hulk: {
    cause: 'Armored Hulks soaked sustained turret fire and breached the perimeter',
    tip: 'Trigger Cryo Lockdown as Hulks approach, or fuse an EVO Turret for concentrated damage.',
  },
  splitter: {
    cause: 'Splitter waves multiplied near the hub and crowded defensive shields',
    tip: 'Blast radius and Cryo slow relics contain Splitter clusters cleanly.',
  },
  drainer: {
    cause: 'Shield Drainers sapped perimeter strength faster than repairs could restore it',
    tip: 'Boost turret range and invest Ship Stars into Constellation Hull durability.',
  },
};

/**
 * Pure deterministic builder generating calm, non-blaming Sprint recap copy
 * covering victory, extraction, all 6 multi-phase Bosses, and all 4 enemy types.
 */
export function buildSprintDeathRecapCopy(
  ctx: SprintDeathRecapContext,
): SprintDeathRecapCopy {
  if (ctx.outcome === 'victory') {
    return {
      cause: `Cleared Wave ${ctx.waveReached} cleanly and held the perimeter`,
      tip:
        ctx.heatLevel < 10
          ? `Step Anomaly Heat up to ${ctx.heatLevel + 1} next run for +25% Ship Stars per Boss.`
          : 'Your colonies stood firm at peak Anomaly Heat — ascend worlds for higher Paragon tiers.',
    };
  }

  if (ctx.outcome === 'extracted') {
    return {
      cause: `Orbital extraction secured at Wave ${ctx.waveReached}`,
      tip:
        ctx.evolvedTurretCount === 0
          ? 'All earned rewards are safe. Pair a Lv 3 weapon with its Catalyst Relic next run for an EVO Turret.'
          : 'All earned rewards are safe. Spend Ship Stars in Constellation before your next sprint.',
    };
  }

  // Defeat (calm fact + clear tactical next step)
  const bossEntry = ctx.bossTemplateId ? BOSS_COUNTER_COPY[ctx.bossTemplateId] : undefined;
  if (ctx.isBossWave && bossEntry) {
    return {
      cause: ctx.bossPhase === 2 ? bossEntry.phase2Cause : bossEntry.phase1Cause,
      tip: bossEntry.tip,
    };
  }

  if (ctx.isBossWave && ctx.bossName) {
    const cause =
      ctx.bossPhase === 2 && ctx.bossPhase2Title
        ? `${ctx.bossName} overwhelmed shields during ${ctx.bossPhase2Title}`
        : `${ctx.bossName} breached colony shields on Wave ${ctx.waveReached}`;
    return {
      cause,
      tip:
        ctx.evolvedTurretCount === 0
          ? 'Raise one weapon to Lv 3 and draft its Catalyst Relic to unlock a high-damage EVO Turret.'
          : 'Save Overdrive Surge and Cryo Lockdown for Phase 2 Boss transitions.',
    };
  }

  if (ctx.killerKind && ENEMY_COUNTER_COPY[ctx.killerKind]) {
    const ec = ENEMY_COUNTER_COPY[ctx.killerKind];
    return {
      cause: ec.cause,
      tip:
        ctx.evolvedTurretCount === 0
          ? 'Upgrade one weapon to Lv 3 and pair its Catalyst Relic to forge an EVO Turret.'
          : ec.tip,
    };
  }

  return {
    cause: ctx.lastHitCause?.trim() || `Colony shields reached zero on Wave ${ctx.waveReached}`,
    tip:
      ctx.evolvedTurretCount === 0
        ? 'Upgrade one weapon to Lv 3 and pair its Catalyst Relic to unlock an EVO Turret.'
        : 'Spend earned Ship Stars in Constellation Hull or trigger Cryo Lockdown before Hulks land.',
  };
}

export interface SpeciesFieldNoteInput {
  name: string;
  category: DiscoveryCategory;
  niche?: string;
  massKg?: number;
  yieldMaterial?: string;
  biomeName?: string;
}

/**
 * Generates concise plain-English natural history notes for scanned fauna, flora, minerals, and wonders.
 */
export function buildSpeciesFieldNote(species: SpeciesFieldNoteInput): string {
  const displayName = species.name || 'This specimen';
  const biomePart = species.biomeName ? ` across ${species.biomeName} terrain` : '';

  if (species.category === 'fauna') {
    const massNote = species.massKg ? ` (~${Math.round(species.massKg)} kg)` : '';
    switch (species.niche) {
      case 'grazer':
        return `${displayName}${massNote} grazes steadily${biomePart}, feeding near low mineral basins and staying gentle around habitats.`;
      case 'flyer':
        return `${displayName}${massNote} glides on warm updrafts${biomePart}, calling in clear rhythmic sweeps at dusk.`;
      case 'aquatic':
        return `${displayName}${massNote} navigates cool coastal currents${biomePart}, thriving wherever water canals stay clear.`;
      case 'megafauna':
        return `${displayName}${massNote} roams wide ridge lines${biomePart}, anchoring the local food web with deep resonant calls.`;
      default:
        return `${displayName}${massNote} adapts quietly${biomePart} and responds calmly to nearby colony domes.`;
    }
  }

  if (species.category === 'flora') {
    const matNote = species.yieldMaterial ? ` Stores trace ${species.yieldMaterial}.` : '';
    return `${displayName} roots deeply${biomePart}, stabilizing surface soil and cycling bio-nutrients.${matNote}`;
  }

  if (species.category === 'mineral') {
    const matNote = species.yieldMaterial ? ` Yields ${species.yieldMaterial} when refined.` : '';
    return `${displayName} forms dense crystalline veins${biomePart}.${matNote}`;
  }

  return `${displayName} stands as an ancient surface landmark${biomePart}, radiating steady resonance into nearby structures.`;
}

export type BottleneckKind = 'thermal' | 'power' | 'material' | 'bandwidth';

export interface BottleneckDetail {
  materialName?: string;
  structureName?: string;
}

/**
 * Builds calm `[Fact]. [Next step]` plain-English advice for colony grid bottlenecks.
 */
export function buildBottleneckAdvice(
  kind: BottleneckKind,
  detail: BottleneckDetail = {},
): string {
  switch (kind) {
    case 'material': {
      const mat = detail.materialName ?? 'raw stock';
      return `Needs ${mat}. Refine or gather more to restore full output.`;
    }
    case 'thermal':
      return 'Grid is running hot. Place a cooling node nearby or ease overclock.';
    case 'power':
      return 'Power demand exceeds supply. Build a solar array or reactor generator.';
    case 'bandwidth':
      return 'Logistics bandwidth is crowded. Add a relay spire to keep trade flowing.';
  }
}

/**
 * Formats a Relic's modifiers into clean plain English.
 */
export function formatRelicEffectSummary(relic: Pick<RelicDef, 'summary' | 'downside'>): string {
  const cleanSummary = relic.summary.replace(/\.\s*$/, '').trim();
  if (!relic.downside) return cleanSummary;
  const cleanDownside = relic.downside.replace(/\.\s*$/, '').trim();
  return `${cleanSummary} (${cleanDownside})`;
}

/**
 * Formats a calm Phase 2 Boss alert without jarring alarmist wording.
 */
export function formatBossPhaseWarning(bossName: string, phase2Title: string): string {
  return `${bossName} entered ${phase2Title} · Watch your perimeter`;
}
