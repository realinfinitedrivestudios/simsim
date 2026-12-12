import { useMemo, useState } from 'react';
import {
  ClipboardCheck,
  Coins,
  Flame,
  RefreshCw,
  Search,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { getAllMaterials, getMaterialDef } from '../../data/materialMatrix';
import { MICROCOPY } from '../../data/microcopy';
import { useSimStore } from '../../store/useSimStore';
import { computePolicyMultipliers } from '../../systems/economyEngine';
import { getLiveMaterialMarketQuote } from '../../systems/marketAndContracts';
import { TactileButton } from '../TactileButton';

type MarketTab = 'exchange' | 'contracts';

export function MarketExchangeModal() {
  const [tab, setTab] = useState<MarketTab>('exchange');
  const [query, setQuery] = useState('');
  const [tierFilter, setTierFilter] = useState<number>(0);

  const credits = useSimStore((s) => s.economy.credits);
  const marketFlowRatios = useSimStore((s) => s.economy.marketFlowRatios);
  const marketCostBasis = useSimStore((s) => s.economy.marketCostBasis);
  const activeMarketEvent = useSimStore((s) => s.economy.activeMarketEvent);
  const activeContracts = useSimStore((s) => s.economy.activeContracts);
  const policies = useSimStore((s) => s.economy.policies);
  const materials = useSimStore((s) => s.crafting.materials);

  const buyMarketMaterial = useSimStore((s) => s.economy.buyMarketMaterial);
  const sellMarketMaterial = useSimStore((s) => s.economy.sellMarketMaterial);
  const deliverContract = useSimStore((s) => s.economy.deliverContract);
  const advanceContracts = useSimStore((s) => s.economy.advanceContracts);
  const executeCraftMissing = useSimStore((s) => s.crafting.executeCraftMissing);

  const qualitySellMult = useMemo(
    () => computePolicyMultipliers(policies).qualitySellMult,
    [policies],
  );

  const filteredMaterials = useMemo(() => {
    const q = query.trim().toLowerCase();
    return getAllMaterials()
      .filter((m) => (tierFilter === 0 ? true : m.tier === tierFilter))
      .filter((m) =>
        q.length === 0
          ? true
          : m.name.toLowerCase().includes(q) || m.id.toLowerCase().includes(q),
      )
      .slice(0, 28);
  }, [query, tierFilter]);

  const eventRemainingMin = activeMarketEvent
    ? Math.max(0, Math.ceil((activeMarketEvent.endsAtMs - Date.now()) / 60000))
    : 0;

  return (
    <div className="space-y-4" data-testid="market-exchange-modal">
      {/* Credits + Active Galactic Market Event Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-base)] p-3">
        <div className="flex items-center gap-2">
          <Coins className="h-4 w-4 text-[var(--color-accent-solar)]" />
          <div>
            <div className="font-numeric text-sm font-bold text-[var(--color-ink-primary)]">
              {Math.round(credits).toLocaleString()} Credits
            </div>
            <div className="text-[11px] text-[var(--color-ink-muted)]">
              Sell multiplier {qualitySellMult.toFixed(2)}× · Elasticity 0.45×–2.20×
            </div>
          </div>
        </div>

        {activeMarketEvent && (
          <div className="rounded-lg border border-[var(--color-accent-solar)] bg-[var(--color-surface-panel)] px-2.5 py-1.5 text-right">
            <div className="text-xs font-semibold text-[var(--color-accent-solar)]">
              {activeMarketEvent.title}
            </div>
            <div className="text-[10px] text-[var(--color-ink-muted)]">
              {activeMarketEvent.priceMultiplier.toFixed(2)}× · ~{eventRemainingMin}m left
            </div>
          </div>
        )}
      </div>

      {/* Sub-Tabs */}
      <div className="grid grid-cols-2 gap-2">
        <TactileButton
          variant={tab === 'exchange' ? 'primary' : 'secondary'}
          size="sm"
          active={tab === 'exchange'}
          data-testid="market-tab-exchange"
          className="min-h-[44px] text-xs"
          onClick={() => setTab('exchange')}
        >
          <span>{MICROCOPY.market.tabExchange}</span>
        </TactileButton>
        <TactileButton
          variant={tab === 'contracts' ? 'primary' : 'secondary'}
          size="sm"
          active={tab === 'contracts'}
          data-testid="market-tab-contracts"
          className="min-h-[44px] text-xs"
          onClick={() => setTab('contracts')}
        >
          <span>
            {MICROCOPY.market.tabContracts} ({activeContracts.filter((c) => !c.completed).length})
          </span>
        </TactileButton>
      </div>

      {/* EXCHANGE TAB */}
      {tab === 'exchange' && (
        <div className="space-y-3">
          {/* Search + Tier filter */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-ink-muted)]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={MICROCOPY.market.searchPlaceholder}
                className="min-h-[44px] w-full rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] pl-9 pr-3 text-xs text-[var(--color-ink-primary)] placeholder:text-[var(--color-ink-muted)]"
              />
            </div>

            <div className="flex items-center gap-1">
              {[0, 1, 2, 3, 4].map((t) => (
                <TactileButton
                  key={t}
                  variant={tierFilter === t ? 'primary' : 'secondary'}
                  size="sm"
                  className="min-h-[40px] px-2.5 text-xs"
                  onClick={() => setTierFilter(t)}
                >
                  <span>{t === 0 ? 'All' : `T${t}`}</span>
                </TactileButton>
              ))}
            </div>
          </div>

          {/* Tradable Rows */}
          <div className="space-y-2">
            {filteredMaterials.map((mat) => {
              const quote = getLiveMaterialMarketQuote(
                mat.id,
                marketFlowRatios,
                activeMarketEvent,
              );
              const stock = Math.floor(materials[mat.id] ?? 0);
              const avgBuy = marketCostBasis[mat.id] ?? 0;
              const isDip = quote.ratioToBase <= 0.85;
              const isSurge = quote.ratioToBase >= 1.15;
              const sellUnit = Math.max(1, Math.round(quote.marketPrice * qualitySellMult));
              const profitPerUnit = avgBuy > 0 ? Math.round(sellUnit - avgBuy) : 0;

              return (
                <div
                  key={mat.id}
                  className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs font-semibold text-[var(--color-ink-primary)]">
                        <span>{mat.name}</span>
                        <span className="rounded bg-[var(--color-surface-panel)] px-1.5 py-0.5 font-numeric text-[10px] text-[var(--color-ink-muted)]">
                          T{mat.tier}
                        </span>
                        <span
                          className={
                            isDip
                              ? 'inline-flex items-center gap-0.5 font-numeric text-[11px] font-semibold text-[var(--color-accent-bio)]'
                              : isSurge
                                ? 'inline-flex items-center gap-0.5 font-numeric text-[11px] font-semibold text-[var(--color-accent-solar)]'
                                : 'font-numeric text-[11px] text-[var(--color-ink-secondary)]'
                          }
                        >
                          {isDip && <TrendingDown className="h-3 w-3" />}
                          {isSurge && <TrendingUp className="h-3 w-3" />}
                          {quote.ratioToBase.toFixed(2)}×
                        </span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 font-numeric text-[11px] text-[var(--color-ink-muted)]">
                        <span>Stock: {stock.toLocaleString()}</span>
                        <span>· Price: {quote.marketPrice} Cr</span>
                        {avgBuy > 0 && (
                          <span>
                            · {MICROCOPY.market.avgBuy}: {avgBuy.toFixed(1)} Cr (
                            {profitPerUnit >= 0 ? `+${profitPerUnit}` : profitPerUnit})
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1">
                      <TactileButton
                        variant="secondary"
                        size="sm"
                        data-testid={`market-buy-1-${mat.id}`}
                        className="min-h-[38px] px-2 text-xs"
                        disabled={credits < quote.marketPrice}
                        onClick={() => buyMarketMaterial(mat.id, 1)}
                      >
                        <span>Buy 1</span>
                      </TactileButton>
                      <TactileButton
                        variant="secondary"
                        size="sm"
                        className="min-h-[38px] px-2 text-xs"
                        disabled={credits < quote.marketPrice * 10}
                        onClick={() => buyMarketMaterial(mat.id, 10)}
                      >
                        <span>+10</span>
                      </TactileButton>
                      <TactileButton
                        variant="primary"
                        size="sm"
                        data-testid={`market-sell-1-${mat.id}`}
                        className="min-h-[38px] px-2 text-xs"
                        disabled={stock < 1}
                        onClick={() => sellMarketMaterial(mat.id, 1)}
                      >
                        <span>Sell 1</span>
                      </TactileButton>
                      <TactileButton
                        variant="bio"
                        size="sm"
                        className="min-h-[38px] px-2 text-xs"
                        disabled={stock < 1}
                        onClick={() => sellMarketMaterial(mat.id, stock)}
                      >
                        <span>Sell all</span>
                      </TactileButton>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* CONTRACTS TAB */}
      {tab === 'contracts' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--color-ink-primary)]">
              Active delivery contracts
            </span>
            <TactileButton
              variant="secondary"
              size="sm"
              className="min-h-[40px] text-xs"
              onClick={() => advanceContracts()}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{MICROCOPY.market.refreshContracts}</span>
            </TactileButton>
          </div>

          <div className="space-y-2.5">
            {activeContracts.map((ct) => {
              const mat = getMaterialDef(ct.materialId);
              const stock = Math.floor(materials[ct.materialId] ?? 0);
              const remaining = Math.max(0, ct.qtyRequired - ct.qtyDelivered);
              const canDeliver = !ct.completed && stock >= remaining;
              return (
                <div
                  key={ct.id}
                  className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-ink-primary)]">
                        <ClipboardCheck className="h-4 w-4 text-[var(--color-accent-cyan)]" />
                        <span>{ct.clientName}</span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-[var(--color-ink-secondary)]">
                        Deliver {ct.qtyRequired} {mat?.name ?? ct.materialId} · In stock:{' '}
                        <span className="font-numeric font-semibold">{stock}</span>
                      </div>
                      <div className="mt-1 font-numeric text-[11px] text-[var(--color-accent-solar)]">
                        Reward: +{ct.rewardCredits.toLocaleString()} Cr · +{ct.rewardBlueprints} BP · +
                        {ct.rewardLicenseSeals} Seal
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {!ct.completed && remaining > stock && (
                        <TactileButton
                          variant="secondary"
                          size="sm"
                          className="min-h-[40px] text-xs"
                          onClick={() => executeCraftMissing(ct.materialId, remaining - stock)}
                        >
                          <Flame className="h-3.5 w-3.5" />
                          <span>{MICROCOPY.market.craftMissing}</span>
                        </TactileButton>
                      )}
                      <TactileButton
                        variant={ct.completed ? 'ghost' : 'primary'}
                        size="sm"
                        className="min-h-[40px] text-xs"
                        disabled={!canDeliver}
                        onClick={() => deliverContract(ct.id)}
                      >
                        <span>{ct.completed ? 'Completed' : MICROCOPY.market.deliver}</span>
                      </TactileButton>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
