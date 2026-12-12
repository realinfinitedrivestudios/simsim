import { useMemo, useState } from 'react';
import {
  Ban,
  Calendar,
  CheckCircle2,
  Flame,
  Lock,
  Palette,
  RefreshCw,
  Shield,
  Sparkles,
  Star,
  Unlock,
} from 'lucide-react';
import { MICROCOPY } from '../../data/microcopy';
import {
  COMMANDER_DOCTRINES,
  UNLOCK_CHECKLIST,
  getAllRelics,
  getUnlockedRelicPool,
} from '../../data/relicCatalog';
import { useSimStore } from '../../store/useSimStore';
import {
  CONSTELLATION_BRANCHES,
  CONSTELLATION_NODES,
  PARAGON_STAGE_META,
  SHOWCASE_BIOME_THEMES,
  canAscendWorld,
  canPurchaseConstellationNode,
  computeWorldParagonOutputMult,
  getActiveFrontierEvent,
  getConstellationNodeCost,
  type ConstellationBranchId,
} from '../../systems/metaConstellation';
import type { ShowcaseBiomeId } from '../../types/simContract';
import { TactileButton } from '../TactileButton';

type ConstellationSubTab = 'tree' | 'ascend' | 'checklist' | 'bounties';

export function ConstellationTreeModal() {
  const [subTab, setSubTab] = useState<ConstellationSubTab>('tree');
  const [branchFilter, setBranchFilter] = useState<ConstellationBranchId>('architecture');

  const shipStars = useSimStore((s) => s.meta.shipStars);
  const constellationNodes = useSimStore((s) => s.meta.constellationNodes);
  const planetAscensionTiers = useSimStore((s) => s.meta.planetAscensionTiers);
  const bossWavesClearedByWorld = useSimStore((s) => s.meta.bossWavesClearedByWorld);
  const paragonRank = useSimStore((s) => s.meta.paragonRank);
  const maxUnlockedHeat = useSimStore((s) => s.meta.maxUnlockedHeat);
  const bannedRelicIds = useSimStore((s) => s.meta.bannedRelicIds);
  const completedChecklistIds = useSimStore((s) => s.meta.completedChecklistIds);
  const flagshipTuningStats = useSimStore((s) => s.meta.flagshipTuningStats);
  const dailyBounties = useSimStore((s) => s.meta.dailyBounties);
  const activeEventProgress = useSimStore((s) => s.meta.activeEventProgress);
  const unlockedShowcaseBiomes = useSimStore((s) => s.meta.unlockedShowcaseBiomes);
  const activeShowcaseOverride = useSimStore((s) => s.meta.activeShowcaseOverride);

  const activePortalCode = useSimStore((s) => s.world.activePortalCode);
  const buildings = useSimStore((s) => s.world.buildings);

  const activeHeatLevel = useSimStore((s) => s.sprint.activeHeatLevel);
  const activeDoctrineId = useSimStore((s) => s.sprint.activeDoctrineId);

  const purchaseConstellationNode = useSimStore((s) => s.meta.purchaseConstellationNode);
  const ascendActiveWorld = useSimStore((s) => s.meta.ascendActiveWorld);
  const toggleTuningLock = useSimStore((s) => s.meta.toggleTuningLock);
  const rerollTuningStats = useSimStore((s) => s.meta.rerollTuningStats);
  const toggleBanRelic = useSimStore((s) => s.meta.toggleBanRelic);
  const claimDailyBounty = useSimStore((s) => s.meta.claimDailyBounty);
  const claimFrontierEventTier = useSimStore((s) => s.meta.claimFrontierEventTier);
  const setWorldShowcaseBiome = useSimStore((s) => s.meta.setWorldShowcaseBiome);
  const setActiveHeatLevel = useSimStore((s) => s.sprint.setActiveHeatLevel);
  const setActiveDoctrine = useSimStore((s) => s.sprint.setActiveDoctrine);

  const branchNodes = useMemo(
    () => CONSTELLATION_NODES.filter((n) => n.branch === branchFilter),
    [branchFilter],
  );

  const currentWorldTier = planetAscensionTiers[activePortalCode] ?? 0;
  const ascendCheck = useMemo(
    () => canAscendWorld(activePortalCode, buildings, bossWavesClearedByWorld, planetAscensionTiers),
    [activePortalCode, buildings, bossWavesClearedByWorld, planetAscensionTiers],
  );

  const unlockedRelics = useMemo(
    () => getUnlockedRelicPool(completedChecklistIds, []),
    [completedChecklistIds],
  );
  const allRelicsCount = getAllRelics().length;
  const activeEvent = useMemo(() => getActiveFrontierEvent(), []);
  const activeBiomeOverride: ShowcaseBiomeId =
    activeShowcaseOverride[activePortalCode] ?? 'none';

  return (
    <div className="space-y-4" data-testid="constellation-tree-modal">
      {/* Top Permanent Currency Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] px-3.5 py-2.5">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            <Star className="h-4 w-4 text-[var(--color-accent-solar)]" />
            <span className="font-numeric text-base font-bold text-[var(--color-accent-solar)]" data-testid="constellation-ship-stars">
              {shipStars} Ship Stars
            </span>
          </div>
          <span className="text-xs text-[var(--color-ink-muted)]">·</span>
          <span className="text-xs text-[var(--color-ink-secondary)]">
            Paragon Rank <strong className="font-numeric text-[var(--color-ink-primary)]">{paragonRank}</strong>
          </span>
        </div>
        <span className="text-xs text-[var(--color-ink-secondary)]">
          World Tier <strong className="font-numeric text-[var(--color-accent-cyan)]">{currentWorldTier}/5</strong> (×{computeWorldParagonOutputMult(currentWorldTier).toFixed(2)})
        </span>
      </div>

      {/* 4 Sub-Tabs */}
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        {(
          [
            ['tree', MICROCOPY.constellation.tabTree],
            ['ascend', MICROCOPY.constellation.tabAscend],
            ['checklist', MICROCOPY.constellation.tabChecklist],
            ['bounties', MICROCOPY.constellation.tabBounties],
          ] as Array<[ConstellationSubTab, string]>
        ).map(([id, label]) => (
          <TactileButton
            key={id}
            variant={subTab === id ? 'primary' : 'secondary'}
            size="sm"
            dataTip={`Open ${label}`}
            data-testid={`constellation-tab-${id}`}
            onClick={() => setSubTab(id)}
          >
            <span>{label}</span>
          </TactileButton>
        ))}
      </div>

      {/* TAB 1: 24-NODE 4-BRANCH CONSTELLATION TREE */}
      {subTab === 'tree' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {CONSTELLATION_BRANCHES.map((br) => (
              <TactileButton
                key={br.id}
                variant={branchFilter === br.id ? 'bio' : 'ghost'}
                size="sm"
                dataTip={br.summary}
                onClick={() => setBranchFilter(br.id)}
              >
                <span className="truncate">{br.name}</span>
              </TactileButton>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {branchNodes.map((node) => {
              const rank = constellationNodes[node.id] ?? 0;
              const check = canPurchaseConstellationNode(node.id, constellationNodes, shipStars);
              const cost = getConstellationNodeCost(node, rank);
              const maxed = rank >= node.maxRank;

              return (
                <div
                  key={node.id}
                  className="flex flex-col justify-between rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3"
                  data-testid={`constellation-node-${node.id}`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[var(--color-ink-primary)]">
                        {node.name}
                      </span>
                      <span className="font-numeric text-xs font-semibold text-[var(--color-accent-cyan)]">
                        {rank}/{node.maxRank}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[var(--color-ink-secondary)]">
                      {node.summary}
                    </p>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[var(--color-ink-muted)]">
                      {maxed
                        ? 'Maxed permanently'
                        : check.reason ?? `Next rank: ${cost} ★`}
                    </span>
                    <TactileButton
                      variant={check.ok ? 'primary' : 'secondary'}
                      size="sm"
                      disabled={!check.ok}
                      dataTip={`Invest ${cost} Ship Stars into ${node.name}`}
                      onClick={() => purchaseConstellationNode(node.id)}
                    >
                      <Star className="h-3.5 w-3.5" />
                      <span>{maxed ? 'Maxed' : `${cost} ★`}</span>
                    </TactileButton>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: NESTED PER-PLANET PARAGON ASCENSION, FLAGSHIP TUNING & SHOWCASE BIOMES */}
      {subTab === 'ascend' && (
        <div className="space-y-4">
          {/* Per-Planet Paragon Ascension Card */}
          <div className="rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3.5 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[var(--color-ink-primary)]">
                  Nested Per-Planet Paragon Ascension
                </h3>
                <p className="mt-0.5 text-xs text-[var(--color-ink-secondary)]">
                  Resets ONLY non-Wonder building levels on this planet to Lv 1 for a permanent +75% output multiplier and Paragon Material upgrade. Wonders and other planets stay 100% untouched.
                </p>
              </div>
              <span className="shrink-0 rounded-lg border border-[var(--color-accent-solar)]/40 bg-[var(--color-accent-solar)]/15 px-2 py-1 font-numeric text-xs font-bold text-[var(--color-accent-solar)]">
                Tier {currentWorldTier}/5
              </span>
            </div>

            <div className="grid grid-cols-5 gap-1">
              {PARAGON_STAGE_META.slice(1).map((meta) => {
                const reached = currentWorldTier >= meta.stage;
                return (
                  <div
                    key={meta.stage}
                    className={
                      reached
                        ? 'rounded-xl border border-[var(--color-accent-solar)]/50 bg-[var(--color-accent-solar)]/15 p-1.5 text-center'
                        : 'rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] p-1.5 text-center opacity-60'
                    }
                  >
                    <div className="font-numeric text-[10px] font-bold text-[var(--color-ink-primary)]">
                      T{meta.stage}
                    </div>
                    <div className="truncate text-[10px] text-[var(--color-ink-secondary)]">
                      {meta.name}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-[var(--color-ink-secondary)]">
                {ascendCheck.reason}
              </div>
              <TactileButton
                variant={ascendCheck.eligible ? 'primary' : 'secondary'}
                size="sm"
                disabled={!ascendCheck.eligible}
                dataTip="Ascend only the active planet for a permanent +75% output tier"
                data-testid="ascend-world-btn"
                onClick={() => ascendActiveWorld()}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{MICROCOPY.constellation.ascendAction}</span>
              </TactileButton>
            </div>
          </div>

          {/* Flagship Sub-Stat Tuning */}
          <div className="rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[var(--color-ink-primary)]">
                  Flagship Sub-Stat Tuning
                </h3>
                <p className="text-xs text-[var(--color-ink-secondary)]">
                  Lock preferred stats before rerolling (1 Ship Star per tune).
                </p>
              </div>
              <TactileButton
                variant="bio"
                size="sm"
                disabled={shipStars < 1}
                dataTip="Reroll unlocked Flagship sub-stats for 1 Ship Star"
                data-testid="tune-stats-btn"
                onClick={() => rerollTuningStats()}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>{MICROCOPY.constellation.tuneStatsAction} (1 ★)</span>
              </TactileButton>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {flagshipTuningStats.map((slot) => (
                <div
                  key={slot.id}
                  className="flex items-center justify-between rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] px-3 py-2"
                >
                  <div>
                    <div className="text-xs font-semibold text-[var(--color-ink-primary)]">
                      {slot.label}
                    </div>
                    <div className="font-numeric text-sm font-bold text-[var(--color-accent-cyan)]">
                      +{slot.value}%
                    </div>
                  </div>
                  <TactileButton
                    variant={slot.locked ? 'primary' : 'ghost'}
                    size="sm"
                    dataTip={slot.locked ? 'Unlock this stat slot' : 'Lock this stat slot before rerolling'}
                    onClick={() => toggleTuningLock(slot.id)}
                  >
                    {slot.locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                  </TactileButton>
                </div>
              ))}
            </div>
          </div>

          {/* Unlocked Showcase Planetary Themes */}
          <div className="rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3.5 space-y-2.5">
            <div className="flex items-center gap-2">
              <Palette className="h-4 w-4 text-[var(--color-accent-cyan)]" />
              <h3 className="text-sm font-bold text-[var(--color-ink-primary)]">
                {MICROCOPY.constellation.showcaseBiomeLabel}
              </h3>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {Object.values(SHOWCASE_BIOME_THEMES).map((theme) => {
                const isUnlocked =
                  theme.id === 'none' || unlockedShowcaseBiomes.includes(theme.id);
                const isSelected = activeBiomeOverride === theme.id;
                return (
                  <TactileButton
                    key={theme.id}
                    variant={isSelected ? 'primary' : 'secondary'}
                    size="sm"
                    disabled={!isUnlocked}
                    dataTip={theme.summary}
                    onClick={() => setWorldShowcaseBiome(activePortalCode, theme.id)}
                  >
                    <span className="truncate">
                      {theme.name} {isUnlocked ? '' : '(Locked)'}
                    </span>
                  </TactileButton>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: 16-MILESTONE UNLOCK CHECKLIST & RELIC BANS */}
      {subTab === 'checklist' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] px-3 py-2 text-xs">
            <span className="text-[var(--color-ink-secondary)]">
              Relic Pool Unlocked:{' '}
              <strong className="font-numeric text-[var(--color-ink-primary)]">
                {unlockedRelics.length} / {allRelicsCount}
              </strong>
            </span>
            <span className="text-[var(--color-ink-secondary)]">
              Milestones:{' '}
              <strong className="font-numeric text-[var(--color-accent-bio)]">
                {completedChecklistIds.length} / {UNLOCK_CHECKLIST.length}
              </strong>
            </span>
          </div>

          <div className="space-y-1.5">
            {UNLOCK_CHECKLIST.map((item) => {
              const done = completedChecklistIds.includes(item.id);
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <CheckCircle2
                      className={
                        done
                          ? 'h-4 w-4 shrink-0 text-[var(--color-accent-bio)]'
                          : 'h-4 w-4 shrink-0 text-[var(--color-ink-muted)] opacity-45'
                      }
                    />
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-[var(--color-ink-primary)]">
                        {item.title}
                      </div>
                      <div className="truncate text-[11px] text-[var(--color-ink-secondary)]">
                        {item.requirement}
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 font-numeric text-[11px] font-semibold text-[var(--color-accent-solar)]">
                    +{item.unlocksRelicIds.length} Relics
                  </span>
                </div>
              );
            })}
          </div>

          {/* Relic Ban Pool (up to 6) */}
          <div className="rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-[var(--color-ink-primary)]">
                {MICROCOPY.constellation.relicBansLabel} ({bannedRelicIds.length}/6)
              </span>
              <span className="text-[var(--color-ink-muted)]">
                Tap a Relic to exclude it from drafts
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {unlockedRelics.slice(0, 18).map((rel) => {
                const banned = bannedRelicIds.includes(rel.id);
                return (
                  <TactileButton
                    key={rel.id}
                    variant={banned ? 'danger' : 'ghost'}
                    size="sm"
                    className="!min-h-[30px] !px-2 text-[11px]"
                    dataTip={banned ? `Unban ${rel.name}` : `Ban ${rel.name} from Sprint drafts`}
                    onClick={() => toggleBanRelic(rel.id)}
                  >
                    <Ban className="h-3 w-3" />
                    <span>{rel.name}</span>
                  </TactileButton>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: OFFLINE DAILY BOUNTIES, 4-DAY FRONTIER EVENT, HEAT & DOCTRINES */}
      {subTab === 'bounties' && (
        <div className="space-y-4">
          {/* 3 Offline Date-Seeded Daily Bounties */}
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--color-ink-primary)]">
              <Calendar className="h-4 w-4 text-[var(--color-accent-cyan)]" />
              <span>Daily Bounties (Offline Date-Seeded)</span>
            </div>
            {dailyBounties.map((b) => {
              const ready = !b.claimed && b.progress >= b.target;
              return (
                <div
                  key={b.id}
                  className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] px-3 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[var(--color-ink-primary)]">{b.title}</div>
                    <div className="font-numeric text-[11px] text-[var(--color-ink-secondary)]">
                      {b.progress}/{b.target} · +{b.rewardShipStars} ★ · +{b.rewardCredits} Cr
                    </div>
                  </div>
                  <TactileButton
                    variant={ready ? 'primary' : 'secondary'}
                    size="sm"
                    disabled={!ready}
                    dataTip="Claim your Daily Bounty Ship Stars and Credits"
                    onClick={() => claimDailyBounty(b.id)}
                  >
                    <span>{b.claimed ? 'Claimed' : MICROCOPY.constellation.claimBounty}</span>
                  </TactileButton>
                </div>
              );
            })}
          </div>

          {/* 4-Day Rotating Frontier Event */}
          <div className="rounded-2xl border border-[var(--color-accent-solar)]/35 bg-[var(--color-surface-base)] p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-sm font-bold text-[var(--color-accent-solar)]">
                  {activeEvent.title}
                </div>
                <div className="text-xs text-[var(--color-ink-secondary)]">
                  {activeEvent.subtitle} · {activeEvent.bonusLabel}
                </div>
              </div>
              <span className="shrink-0 font-numeric text-xs text-[var(--color-ink-muted)]">
                {activeEvent.remainingHours}h left
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="font-numeric text-[var(--color-ink-secondary)]">
                Event Score: {activeEventProgress?.score ?? 0} · Claimed Tier {activeEventProgress?.claimedTier ?? 0}/3
              </span>
              <TactileButton
                variant="bio"
                size="sm"
                dataTip="Claim the next completed 4-Day Frontier Event milestone tier"
                onClick={() => claimFrontierEventTier()}
              >
                <span>{MICROCOPY.constellation.claimEventTier}</span>
              </TactileButton>
            </div>
          </div>

          {/* Anomaly Heat & Commander Doctrine Selectors */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 font-bold text-[var(--color-ink-primary)]">
                  <Flame className="h-3.5 w-3.5 text-[var(--color-accent-danger)]" />
                  {MICROCOPY.constellation.heatSelectorLabel}
                </span>
                <span className="font-numeric text-[var(--color-accent-solar)]">
                  Heat {activeHeatLevel} / {maxUnlockedHeat}
                </span>
              </div>
              <div className="flex flex-wrap gap-1">
                {Array.from({ length: 11 }, (_, h) => (
                  <TactileButton
                    key={h}
                    variant={activeHeatLevel === h ? 'primary' : 'ghost'}
                    size="sm"
                    disabled={h > maxUnlockedHeat}
                    className="!min-h-[30px] !px-2 font-numeric text-[11px]"
                    dataTip={`Set Anomaly Heat to ${h} (+${h * 20}% Ship Stars)`}
                    onClick={() => setActiveHeatLevel(h)}
                  >
                    {h}
                  </TactileButton>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--color-ink-primary)]">
                <Shield className="h-3.5 w-3.5 text-[var(--color-accent-cyan)]" />
                <span>{MICROCOPY.constellation.doctrineSelectorLabel}</span>
              </div>
              <div className="space-y-1">
                {COMMANDER_DOCTRINES.map((doc) => (
                  <TactileButton
                    key={doc.id}
                    variant={activeDoctrineId === doc.id ? 'bio' : 'ghost'}
                    size="sm"
                    className="w-full justify-between text-left"
                    dataTip={doc.summary}
                    onClick={() => setActiveDoctrine(doc.id)}
                  >
                    <span className="font-semibold">{doc.name}</span>
                    <span className="truncate text-[10px] text-[var(--color-ink-muted)]">
                      {doc.tagline}
                    </span>
                  </TactileButton>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
