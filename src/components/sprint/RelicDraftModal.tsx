import { Ban, RefreshCw, ShieldAlert, SkipForward, Sparkles } from 'lucide-react';
import { MICROCOPY } from '../../data/microcopy';
import { getEvoRecipeForCatalyst, getRelicById } from '../../data/relicCatalog';
import { useSimStore } from '../../store/useSimStore';
import { TactileButton } from '../TactileButton';

const CATEGORY_LABEL: Record<string, string> = {
  standard: 'Standard Relic',
  synergy: 'Synergy Relic',
  catalyst: 'EVO Catalyst',
  cursed: 'Cursed Relic',
};

export function RelicDraftModal() {
  const combat = useSimStore((s) => s.sprint.combat);
  const pickRelicChoice = useSimStore((s) => s.sprint.pickRelicChoice);
  const rerollRelicDraft = useSimStore((s) => s.sprint.rerollRelicDraft);
  const skipRelicDraft = useSimStore((s) => s.sprint.skipRelicDraft);
  const banRelicAndReplace = useSimStore((s) => s.sprint.banRelicAndReplace);
  const bannedCount = useSimStore((s) => s.meta.bannedRelicIds.length);

  if (!combat.active || combat.pendingDraftChoices.length === 0) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm"
      data-testid="relic-draft-modal"
    >
      <div className="w-full max-w-3xl rounded-3xl border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] p-4 sm:p-5 shadow-2xl">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-[var(--color-accent-solar)]" />
              <h2 className="font-display text-lg font-bold text-[var(--color-ink-primary)]">
                {MICROCOPY.sprintCombat.relicDraftTitle}
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-[var(--color-ink-secondary)]">
              {MICROCOPY.sprintCombat.relicDraftSubtitle}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <TactileButton
              variant="secondary"
              size="sm"
              disabled={combat.rerollsRemaining <= 0}
              dataTip="Roll 3 fresh Relics from your unlocked pool"
              data-testid="relic-draft-reroll-btn"
              onClick={() => rerollRelicDraft()}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>
                {MICROCOPY.sprintCombat.rerollDraft} ({combat.rerollsRemaining})
              </span>
            </TactileButton>
            <TactileButton
              variant="ghost"
              size="sm"
              dataTip="Skip this Relic draft and gain +20 Shards immediately"
              data-testid="relic-draft-skip-btn"
              onClick={skipRelicDraft}
            >
              <SkipForward className="h-3.5 w-3.5" />
              <span>{MICROCOPY.sprintCombat.skipDraft} (+20)</span>
            </TactileButton>
          </div>
        </div>

        {/* Choice-of-3 Relic Cards */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {combat.pendingDraftChoices.map((relicId, idx) => {
            const relic = getRelicById(relicId);
            if (!relic) return null;
            const evoRecipe = getEvoRecipeForCatalyst(relic.id);
            const isCursed = relic.category === 'cursed';
            const canBan = bannedCount < 6;

            return (
              <div
                key={relic.id}
                className="flex flex-col justify-between rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3.5"
                data-testid={`relic-card-${idx}`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={
                        isCursed
                          ? 'rounded-md bg-[var(--color-accent-danger)]/20 px-2 py-0.5 text-[10px] font-bold text-[var(--color-accent-danger)]'
                          : evoRecipe
                            ? 'rounded-md bg-[var(--color-accent-solar)]/20 px-2 py-0.5 text-[10px] font-bold text-[var(--color-accent-solar)]'
                            : 'rounded-md bg-[var(--color-accent-cyan)]/15 px-2 py-0.5 text-[10px] font-bold text-[var(--color-accent-cyan)]'
                      }
                    >
                      {CATEGORY_LABEL[relic.category] ?? relic.category}
                    </span>
                    <span className="text-[10px] uppercase tracking-wide text-[var(--color-ink-muted)]">
                      {relic.rarity}
                    </span>
                  </div>

                  <h3 className="text-sm font-bold text-[var(--color-ink-primary)]">
                    {relic.name}
                  </h3>
                  <p className="text-xs leading-relaxed text-[var(--color-ink-secondary)]">
                    {relic.summary}
                  </p>

                  {evoRecipe && (
                    <div className="rounded-xl border border-[var(--color-accent-solar)]/40 bg-[var(--color-accent-solar)]/10 px-2.5 py-1.5 text-[11px] text-[var(--color-accent-solar)]">
                      <span className="font-bold">{MICROCOPY.sprintCombat.evoReadyBadge}:</span>{' '}
                      Pairs with Lv 3 weapon to forge {evoRecipe.name}
                    </div>
                  )}

                  {isCursed && relic.downside && (
                    <div className="flex items-start gap-1.5 rounded-xl border border-[var(--color-accent-danger)]/40 bg-[var(--color-accent-danger)]/10 px-2.5 py-1.5 text-[11px] text-[var(--color-accent-danger)]">
                      <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{relic.downside}</span>
                    </div>
                  )}
                </div>

                <div className="mt-3 flex items-center gap-1.5">
                  <TactileButton
                    variant={evoRecipe ? 'primary' : 'bio'}
                    size="sm"
                    className="flex-1"
                    dataTip={`Draft ${relic.name} for this Launch Sprint`}
                    data-testid={`relic-pick-btn-${idx}`}
                    onClick={() => pickRelicChoice(relic.id)}
                  >
                    <span>Pick relic</span>
                  </TactileButton>
                  <TactileButton
                    variant="ghost"
                    size="sm"
                    disabled={!canBan}
                    dataTip="Ban this Relic from future drafts and draw a replacement"
                    onClick={() => banRelicAndReplace(relic.id)}
                  >
                    <Ban className="h-3.5 w-3.5 text-[var(--color-ink-muted)]" />
                  </TactileButton>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
