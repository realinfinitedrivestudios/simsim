import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  FastForward,
  Flame,
  GitBranch,
  Package,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {
  MATERIAL_TIER_LABELS,
  getAllMaterials,
  getMaterialDef,
  type MaterialTier,
} from '../../data/materialMatrix';
import { MICROCOPY } from '../../data/microcopy';
import { useSimStore } from '../../store/useSimStore';
import {
  getAllRefinerRecipes,
  getRefinerRecipe,
  planMissingCraftChain,
  type RefinerTier,
} from '../../systems/refinerEngine';
import { TactileButton } from '../TactileButton';

type RefinerTab = 'materials' | 'refiners' | 'chain';

export function RefinerDrawer() {
  const materials = useSimStore((s) => s.crafting.materials);
  const refinerQueues = useSimStore((s) => s.crafting.refinerQueues);
  const enqueueRefinerJob = useSimStore((s) => s.crafting.enqueueRefinerJob);
  const cancelRefinerJob = useSimStore((s) => s.crafting.cancelRefinerJob);
  const executeCraftMissing = useSimStore((s) => s.crafting.executeCraftMissing);
  const completeActiveRefinerJobs = useSimStore((s) => s.crafting.completeActiveRefinerJobs);

  const [tab, setTab] = useState<RefinerTab>('materials');
  const [tierFilter, setTierFilter] = useState<MaterialTier | 0>(0);
  const [refinerTierFilter, setRefinerTierFilter] = useState<RefinerTier | 0>(0);
  const [query, setQuery] = useState('');
  const [chainTargetId, setChainTargetId] = useState('stasis_module');
  const [chainQty, setChainQty] = useState(1);

  const allMaterials = useMemo(() => getAllMaterials(), []);
  const allRecipes = useMemo(() => getAllRefinerRecipes(), []);

  const filteredMaterials = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allMaterials.filter((m) => {
      if (tierFilter !== 0 && m.tier !== tierFilter) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.id.toLowerCase().includes(q) ||
        m.sourceHint.toLowerCase().includes(q)
      );
    });
  }, [allMaterials, tierFilter, query]);

  const filteredRecipes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allRecipes.filter((r) => {
      if (refinerTierFilter !== 0 && r.tier !== refinerTierFilter) return false;
      if (!q) return true;
      const outName = getMaterialDef(r.outputId)?.name.toLowerCase() ?? r.outputId;
      return (
        r.label.toLowerCase().includes(q) ||
        outName.includes(q) ||
        r.inputs.some((ing) => (getMaterialDef(ing.materialId)?.name.toLowerCase() ?? ing.materialId).includes(q))
      );
    });
  }, [allRecipes, refinerTierFilter, query]);

  const craftableChainTargets = useMemo(
    () => allMaterials.filter((m) => m.tier >= 2),
    [allMaterials],
  );

  const chainPlan = useMemo(
    () => planMissingCraftChain(chainTargetId, chainQty, materials),
    [chainTargetId, chainQty, materials],
  );

  const stockedCount = useMemo(
    () => allMaterials.filter((m) => (materials[m.id] ?? 0) > 0).length,
    [allMaterials, materials],
  );

  return (
    <div className="space-y-4" data-testid="refiner-drawer">
      {/* Top 3-Tab Switcher */}
      <div className="grid grid-cols-3 gap-2">
        <TactileButton
          variant={tab === 'materials' ? 'primary' : 'secondary'}
          size="sm"
          data-testid="refiner-tab-materials"
          onClick={() => setTab('materials')}
        >
          <Package className="h-4 w-4" />
          <span>{MICROCOPY.refiner.tabMaterials} ({allMaterials.length})</span>
        </TactileButton>
        <TactileButton
          variant={tab === 'refiners' ? 'primary' : 'secondary'}
          size="sm"
          data-testid="refiner-tab-refiners"
          onClick={() => setTab('refiners')}
        >
          <Flame className="h-4 w-4" />
          <span>{MICROCOPY.refiner.tabRefiners} ({refinerQueues.length}/3)</span>
        </TactileButton>
        <TactileButton
          variant={tab === 'chain' ? 'primary' : 'secondary'}
          size="sm"
          data-testid="refiner-tab-chain"
          onClick={() => setTab('chain')}
        >
          <GitBranch className="h-4 w-4" />
          <span>{MICROCOPY.refiner.tabCraftMissing}</span>
        </TactileButton>
      </div>

      {/* TAB 1: 120-MATERIAL MATRIX */}
      {tab === 'materials' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] px-3 py-2 text-xs">
            <span className="font-semibold text-[var(--color-ink-primary)]">
              {allMaterials.length} canonical materials · 6 tiers
            </span>
            <span className="font-numeric text-[var(--color-accent-cyan)]">
              {stockedCount} stocked in colony vault
            </span>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-ink-muted)]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={MICROCOPY.refiner.searchPlaceholder}
              aria-label="Search materials"
              className="w-full rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-base)] py-2.5 pl-9 pr-3 text-sm text-[var(--color-ink-primary)] placeholder:text-[var(--color-ink-muted)] focus:border-[var(--color-accent-cyan)] focus:outline-none"
            />
          </div>

          {/* Tier Filter Bar */}
          <div className="flex flex-wrap gap-1.5">
            <TactileButton
              variant={tierFilter === 0 ? 'primary' : 'ghost'}
              size="sm"
              className="min-h-[34px] px-2.5 text-xs"
              onClick={() => setTierFilter(0)}
            >
              {MICROCOPY.refiner.allTiers}
            </TactileButton>
            {([1, 2, 3, 4, 5, 6] as MaterialTier[]).map((t) => (
              <TactileButton
                key={t}
                variant={tierFilter === t ? 'primary' : 'ghost'}
                size="sm"
                className="min-h-[34px] px-2.5 text-xs"
                onClick={() => setTierFilter(t)}
              >
                T{t} · {MATERIAL_TIER_LABELS[t]}
              </TactileButton>
            ))}
          </div>

          {/* Material Grid */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {filteredMaterials.map((mat) => {
              const qty = Math.floor(materials[mat.id] ?? 0);
              return (
                <div
                  key={mat.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] p-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/25"
                      style={{ backgroundColor: mat.colorHex }}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-[var(--color-ink-primary)]">
                        {mat.name}
                      </div>
                      <div className="truncate text-[11px] text-[var(--color-ink-muted)]">
                        T{mat.tier} · {mat.sourceHint}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={
                        qty > 0
                          ? 'font-numeric text-xs font-bold text-[var(--color-accent-bio)]'
                          : 'font-numeric text-xs text-[var(--color-ink-muted)]'
                      }
                    >
                      {qty}
                    </span>
                    {mat.tier >= 2 && (
                      <TactileButton
                        variant="secondary"
                        size="sm"
                        className="min-h-[32px] px-2 text-[11px]"
                        dataTip={`Plan multi-step synthesis for ${mat.name}`}
                        onClick={() => {
                          setChainTargetId(mat.id);
                          setChainQty(1);
                          setTab('chain');
                        }}
                      >
                        Plan
                      </TactileButton>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: 1/2/3-INPUT REFINER CHAMBERS & 188 RECIPES */}
      {tab === 'refiners' && (
        <div className="space-y-3">
          {/* Active Refiner Chambers */}
          <div className="rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface-card)] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold text-[var(--color-ink-primary)]">
                Active refiner chambers ({refinerQueues.length}/3)
              </div>
              {refinerQueues.length > 0 && (
                <TactileButton
                  variant="bio"
                  size="sm"
                  className="min-h-[32px] px-2.5 text-xs"
                  dataTip="Complete active refiner jobs immediately"
                  onClick={() => completeActiveRefinerJobs()}
                >
                  <FastForward className="h-3.5 w-3.5" />
                  <span>{MICROCOPY.refiner.completeJobs}</span>
                </TactileButton>
              )}
            </div>

            {refinerQueues.length === 0 ? (
              <p className="text-xs text-[var(--color-ink-muted)]">
                {MICROCOPY.refiner.emptyQueue}
              </p>
            ) : (
              <div className="space-y-2">
                {refinerQueues.map((job) => {
                  const recipe = getRefinerRecipe(job.recipeId);
                  const outDef = recipe ? getMaterialDef(recipe.outputId) : undefined;
                  const pct = Math.min(1, job.progressSec / Math.max(0.1, job.secPerBatch));
                  return (
                    <div
                      key={job.jobId}
                      className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-2.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[var(--color-ink-primary)]">
                          {job.tier}-Input · {outDef?.name ?? recipe?.label ?? job.recipeId}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="font-numeric text-[var(--color-accent-solar)]">
                            {job.batchesDone}/{job.batchesTotal} batches
                          </span>
                          <TactileButton
                            variant="ghost"
                            size="sm"
                            className="min-h-[28px] px-2 text-[11px]"
                            aria-label="Cancel refiner job"
                            onClick={() => cancelRefinerJob(job.jobId)}
                          >
                            <X className="h-3.5 w-3.5" />
                          </TactileButton>
                        </div>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-surface-card)]">
                        <div
                          className="h-full origin-left bg-[var(--color-accent-cyan)] transition-transform duration-150"
                          style={{ transform: `scaleX(${pct})` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Search & Refiner Tier Filter */}
          <div className="flex flex-wrap items-center gap-1.5">
            <TactileButton
              variant={refinerTierFilter === 0 ? 'primary' : 'ghost'}
              size="sm"
              className="min-h-[34px] px-2.5 text-xs"
              onClick={() => setRefinerTierFilter(0)}
            >
              All ({allRecipes.length})
            </TactileButton>
            {([1, 2, 3] as RefinerTier[]).map((rt) => (
              <TactileButton
                key={rt}
                variant={refinerTierFilter === rt ? 'primary' : 'ghost'}
                size="sm"
                className="min-h-[34px] px-2.5 text-xs"
                onClick={() => setRefinerTierFilter(rt)}
              >
                {rt === 1
                  ? MICROCOPY.refiner.portableTier
                  : rt === 2
                    ? MICROCOPY.refiner.mediumTier
                    : MICROCOPY.refiner.largeTier}
              </TactileButton>
            ))}
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-ink-muted)]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter 188 refiner recipes"
              aria-label="Filter refiner recipes"
              className="w-full rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-base)] py-2 pl-9 pr-3 text-sm text-[var(--color-ink-primary)] placeholder:text-[var(--color-ink-muted)] focus:border-[var(--color-accent-cyan)] focus:outline-none"
            />
          </div>

          <div className="space-y-2">
            {filteredRecipes.slice(0, 48).map((recipe) => {
              const outDef = getMaterialDef(recipe.outputId);
              const affordable = recipe.inputs.every(
                (ing) => (materials[ing.materialId] ?? 0) >= ing.qty,
              );
              return (
                <div
                  key={recipe.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] p-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[var(--color-ink-primary)]">
                      <span className="rounded bg-[var(--color-surface-base)] px-1.5 py-0.5 font-numeric text-[10px] text-[var(--color-accent-cyan)]">
                        {recipe.tier}-In
                      </span>
                      <span className="truncate">
                        {recipe.outputQty}× {outDef?.name ?? recipe.outputId}
                      </span>
                      <span className="font-numeric text-[11px] text-[var(--color-ink-muted)]">
                        ({recipe.secPerBatch}s)
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-2 text-[11px] text-[var(--color-ink-secondary)]">
                      {recipe.inputs.map((ing) => {
                        const have = Math.floor(materials[ing.materialId] ?? 0);
                        const ok = have >= ing.qty;
                        const def = getMaterialDef(ing.materialId);
                        return (
                          <span
                            key={ing.materialId}
                            className={
                              ok
                                ? 'font-numeric text-[var(--color-accent-bio)]'
                                : 'font-numeric text-[var(--color-accent-danger)]'
                            }
                          >
                            {ing.qty}× {def?.name ?? ing.materialId} ({have})
                          </span>
                        );
                      })}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <TactileButton
                      variant={affordable ? 'primary' : 'secondary'}
                      size="sm"
                      disabled={!affordable || refinerQueues.length >= 3}
                      className="min-h-[36px] px-3 text-xs"
                      onClick={() => enqueueRefinerJob(recipe.id, 1)}
                    >
                      {MICROCOPY.refiner.queueRecipe}
                    </TactileButton>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: 1-TAP CRAFT MISSING DAG PLANNER */}
      {tab === 'chain' && (
        <div className="space-y-3" data-testid="craft-missing-panel">
          <div className="rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface-card)] p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold text-[var(--color-ink-primary)]" htmlFor="chain-target-select">
                Target material
              </label>
              <div className="flex items-center gap-1">
                {[1, 2, 5].map((q) => (
                  <TactileButton
                    key={q}
                    variant={chainQty === q ? 'primary' : 'ghost'}
                    size="sm"
                    className="min-h-[30px] px-2.5 text-xs"
                    onClick={() => setChainQty(q)}
                  >
                    ×{q}
                  </TactileButton>
                ))}
              </div>
            </div>

            <select
              id="chain-target-select"
              value={chainTargetId}
              onChange={(e) => setChainTargetId(e.target.value)}
              className="w-full rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-base)] px-3 py-2.5 text-sm text-[var(--color-ink-primary)] focus:border-[var(--color-accent-cyan)] focus:outline-none"
            >
              {craftableChainTargets.map((m) => (
                <option key={m.id} value={m.id}>
                  T{m.tier} · {m.name} (Stock: {Math.floor(materials[m.id] ?? 0)})
                </option>
              ))}
            </select>

            {/* Status Banner */}
            <div
              className={
                chainPlan.canCraftNow
                  ? 'flex items-center justify-between gap-2 rounded-xl border border-[var(--color-accent-bio)]/50 bg-[var(--color-surface-base)] px-3 py-2 text-xs'
                  : 'flex items-center justify-between gap-2 rounded-xl border border-[var(--color-accent-solar)]/50 bg-[var(--color-surface-base)] px-3 py-2 text-xs'
              }
            >
              <span className="flex items-center gap-1.5 font-semibold text-[var(--color-ink-primary)]">
                {chainPlan.canCraftNow ? (
                  <CheckCircle2 className="h-4 w-4 text-[var(--color-accent-bio)]" />
                ) : (
                  <Sparkles className="h-4 w-4 text-[var(--color-accent-solar)]" />
                )}
                <span>
                  {chainPlan.canCraftNow
                    ? MICROCOPY.refiner.chainReady
                    : MICROCOPY.refiner.chainMissing}
                </span>
              </span>
              <span className="font-numeric text-[var(--color-ink-muted)]">
                {chainPlan.steps.length} synthesis step{chainPlan.steps.length === 1 ? '' : 's'}
              </span>
            </div>

            {/* Missing raw materials breakdown */}
            {!chainPlan.canCraftNow && (
              <div className="space-y-1.5 rounded-xl bg-[var(--color-surface-base)] p-3">
                <div className="text-[11px] font-semibold text-[var(--color-accent-solar)]">
                  Gather these planetary raw materials first:
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(chainPlan.missingRawMaterials).map(([id, deficit]) => {
                    const def = getMaterialDef(id);
                    return (
                      <span
                        key={id}
                        className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] px-2 py-1 text-[11px] font-numeric text-[var(--color-ink-primary)]"
                      >
                        +{deficit} {def?.name ?? id}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Topological Steps */}
            {chainPlan.steps.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
                  Ordered synthesis chain
                </div>
                {chainPlan.steps.map((step, i) => {
                  const outDef = getMaterialDef(step.outputId);
                  return (
                    <div
                      key={`${step.recipeId}-${i}`}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] px-3 py-2 text-xs"
                    >
                      <span className="font-medium text-[var(--color-ink-primary)]">
                        {i + 1}. {outDef?.name ?? step.outputId} ({step.batches}×)
                      </span>
                      <span className="font-numeric text-[11px] text-[var(--color-ink-muted)]">
                        {Object.entries(step.inputsNeeded)
                          .map(([k, v]) => `${v} ${getMaterialDef(k)?.name ?? k}`)
                          .join(' + ')}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            <TactileButton
              variant="primary"
              className="w-full"
              data-testid="execute-craft-missing-btn"
              disabled={!chainPlan.canCraftNow || chainPlan.steps.length === 0}
              onClick={() => executeCraftMissing(chainTargetId, chainQty)}
            >
              <GitBranch className="h-4 w-4" />
              <span>
                {MICROCOPY.refiner.craftChainBtn} · {getMaterialDef(chainTargetId)?.name ?? chainTargetId}
              </span>
            </TactileButton>
          </div>
        </div>
      )}
    </div>
  );
}
