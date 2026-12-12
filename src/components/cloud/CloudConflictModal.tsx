import { Cloud, HardDrive } from 'lucide-react';
import { MICROCOPY } from '../../data/microcopy';
import { useSimStore } from '../../store/useSimStore';
import { TactileButton } from '../TactileButton';

function formatPlayDuration(sec: number): string {
  const mins = Math.floor(sec / 60);
  const hrs = Math.floor(mins / 60);
  if (hrs > 0) return `${hrs}h ${mins % 60}m`;
  return `${mins}m`;
}

export function CloudConflictModal() {
  const conflict = useSimStore((s) => s.ui.pendingCloudConflict);
  const resolveCloudConflictChoice = useSimStore((s) => s.ui.resolveCloudConflictChoice);

  if (!conflict) return null;

  const { localMeta, remoteMeta } = conflict;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={MICROCOPY.cloudSync.conflictTitle}
      data-testid="cloud-conflict-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--color-surface-scrim)] p-4"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface-panel)] p-5 shadow-2xl">
        <h2 className="font-display text-lg font-bold text-[var(--color-ink-primary)]">
          {MICROCOPY.cloudSync.conflictTitle}
        </h2>
        <p className="mt-1 text-xs text-[var(--color-ink-secondary)]">
          {MICROCOPY.cloudSync.conflictSubtitle}
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {/* Local Device Card */}
          <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] p-3.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--color-accent-bio)]">
              <HardDrive className="h-4 w-4" />
              <span>{MICROCOPY.cloudSync.deviceLabel}</span>
            </div>
            <div className="mt-2 text-sm font-bold text-[var(--color-ink-primary)]">
              {localMeta.colonyName}
            </div>
            <div className="mt-1.5 space-y-1 text-xs text-[var(--color-ink-secondary)]">
              <div>Structures: {localMeta.buildingCount}</div>
              <div>Playtime: {formatPlayDuration(localMeta.totalPlaySeconds)}</div>
              <div className="font-numeric text-[11px] text-[var(--color-ink-muted)]">
                {new Date(localMeta.savedAt).toLocaleString()}
              </div>
            </div>
          </div>

          {/* Cloud Backup Card */}
          <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] p-3.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--color-accent-cyan)]">
              <Cloud className="h-4 w-4" />
              <span>{MICROCOPY.cloudSync.cloudLabel}</span>
            </div>
            <div className="mt-2 text-sm font-bold text-[var(--color-ink-primary)]">
              {remoteMeta.colonyName}
            </div>
            <div className="mt-1.5 space-y-1 text-xs text-[var(--color-ink-secondary)]">
              <div>Structures: {remoteMeta.buildingCount}</div>
              <div>Playtime: {formatPlayDuration(remoteMeta.totalPlaySeconds)}</div>
              <div className="font-numeric text-[11px] text-[var(--color-ink-muted)]">
                {new Date(remoteMeta.savedAt).toLocaleString()}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <TactileButton
            variant="secondary"
            size="md"
            data-testid="cloud-conflict-keep-btn"
            onClick={() => void resolveCloudConflictChoice('keep_local')}
          >
            <HardDrive className="h-4 w-4" />
            <span>{MICROCOPY.cloudSync.keepDeviceBtn}</span>
          </TactileButton>
          <TactileButton
            variant="primary"
            size="md"
            data-testid="cloud-conflict-load-btn"
            onClick={() => void resolveCloudConflictChoice('load_remote')}
          >
            <Cloud className="h-4 w-4" />
            <span>{MICROCOPY.cloudSync.loadCloudBtn}</span>
          </TactileButton>
        </div>
      </div>
    </div>
  );
}
