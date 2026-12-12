import { useEffect, useState, type FormEvent } from 'react';
import { Cloud, CloudDownload, CloudUpload, Info, LogOut, ShieldCheck, X } from 'lucide-react';
import { MICROCOPY } from '../../data/microcopy';
import {
  MAX_FIRESTORE_DOC_BYTES,
  buildCloudSaveMeta,
  getCloudSession,
  isCloudSyncConfigured,
  packCloudSyncPayload,
  pullCloudSave,
  pushCloudSave,
  resolveCloudConflict,
  signInWithEmail,
  signOutCloud,
  signUpWithEmail,
  type CloudAuthSession,
} from '../../services/cloudSyncEngine';
import { useSimStore } from '../../store/useSimStore';
import { TactileButton } from '../TactileButton';

export function CloudSyncModal() {
  const open = useSimStore((s) => s.ui.cloudSyncModalOpen);
  const closeCloudSyncModal = useSimStore((s) => s.ui.closeCloudSyncModal);
  const openCloudConflict = useSimStore((s) => s.ui.openCloudConflict);
  const importSaveData = useSimStore((s) => s.ui.importSaveData);
  const pushToast = useSimStore((s) => s.ui.pushToast);
  const buildSaveSnapshot = useSimStore((s) => s.buildSaveSnapshot);
  const settings = useSimStore((s) => s.settings.settings);
  const updateSettings = useSimStore((s) => s.settings.updateSettings);

  const [session, setSession] = useState<CloudAuthSession | null>(() => getCloudSession());
  const [email, setEmail] = useState(() => settings.cloudAccountEmail ?? getCloudSession()?.email ?? '');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [payloadKb, setPayloadKb] = useState<number>(0);

  const configured = isCloudSyncConfigured();

  useEffect(() => {
    if (!open) return;
    setSession(getCloudSession());
    setStatusMsg(null);
    const snap = buildSaveSnapshot();
    void packCloudSyncPayload(snap).then((res) => {
      setPayloadKb(Number((res.byteLength / 1024).toFixed(1)));
    });
  }, [open, buildSaveSnapshot]);

  if (!open) return null;

  const handleAuth = async (mode: 'signin' | 'signup', e?: FormEvent) => {
    if (e) e.preventDefault();
    if (!configured) {
      setStatusMsg(MICROCOPY.cloudSync.notConfiguredHint);
      return;
    }
    setBusy(true);
    setStatusMsg(null);
    const fn = mode === 'signup' ? signUpWithEmail : signInWithEmail;
    const res = await fn(email, password);
    setBusy(false);
    if (!res.ok || !res.session) {
      setStatusMsg(res.reason || 'Authentication failed');
      return;
    }
    setSession(res.session);
    setPassword('');
    updateSettings({
      cloudSyncEnabled: true,
      cloudAccountEmail: res.session.email,
    });
    pushToast(`Signed in as ${res.session.email}`, 'success');
  };

  const handleSyncNow = async () => {
    setBusy(true);
    setStatusMsg(null);
    const snap = buildSaveSnapshot();
    const packed = await packCloudSyncPayload(snap);
    setPayloadKb(Number((packed.byteLength / 1024).toFixed(1)));

    const pullRes = await pullCloudSave();
    if (pullRes.ok && !pullRes.notFound && pullRes.meta && pullRes.save) {
      const localMeta = buildCloudSaveMeta(packed.packedSave, packed.hash, packed.byteLength);
      const resolution = resolveCloudConflict(localMeta, pullRes.meta);
      if (resolution === 'identical') {
        setBusy(false);
        updateSettings({
          cloudSyncEnabled: true,
          cloudSyncLastAt: Date.now(),
          cloudSyncLastHash: packed.hash,
        });
        pushToast(MICROCOPY.notices.cloudUpToDate, 'neutral');
        return;
      }
      if (resolution === 'conflict') {
        setBusy(false);
        closeCloudSyncModal();
        openCloudConflict({
          localMeta,
          remoteMeta: pullRes.meta,
          remotePayload: pullRes.save,
        });
        return;
      }
      if (resolution === 'pull_remote') {
        await importSaveData(pullRes.save);
        setBusy(false);
        updateSettings({
          cloudSyncEnabled: true,
          cloudSyncLastAt: Date.now(),
          cloudSyncLastHash: pullRes.meta.payloadHash,
        });
        pushToast(MICROCOPY.notices.cloudPulled, 'success');
        return;
      }
    }

    const pushRes = await pushCloudSave({
      save: snap,
      lastHash: settings.cloudSyncLastHash,
      lastPushAtMs: settings.cloudSyncLastAt,
    });
    setBusy(false);

    if (pushRes.status === 'pushed') {
      updateSettings({
        cloudSyncEnabled: true,
        cloudSyncLastAt: pushRes.pushedAtMs ?? Date.now(),
        cloudSyncLastHash: pushRes.hash ?? null,
      });
      pushToast(MICROCOPY.notices.cloudSynced, 'success');
    } else if (pushRes.status === 'skipped_unchanged') {
      pushToast(MICROCOPY.notices.cloudUpToDate, 'neutral');
    } else if (pushRes.status === 'throttled') {
      const waitSec = Math.ceil((pushRes.retryAfterMs ?? 60_000) / 1000);
      setStatusMsg(`Quota protection active · Try again in ${waitSec}s`);
    } else {
      setStatusMsg(pushRes.reason || 'Sync could not complete');
    }
  };

  const handlePullCloud = async () => {
    setBusy(true);
    setStatusMsg(null);
    const res = await pullCloudSave();
    setBusy(false);
    if (!res.ok) {
      setStatusMsg(res.reason || 'Could not reach cloud backup');
      return;
    }
    if (res.notFound || !res.save || !res.meta) {
      setStatusMsg('No cloud save stored on this account yet');
      return;
    }
    const snap = buildSaveSnapshot();
    const packed = await packCloudSyncPayload(snap);
    const localMeta = buildCloudSaveMeta(packed.packedSave, packed.hash, packed.byteLength);
    const resolution = resolveCloudConflict(localMeta, res.meta);

    if (resolution === 'identical') {
      pushToast(MICROCOPY.notices.cloudUpToDate, 'neutral');
      return;
    }
    if (resolution === 'conflict' || resolution === 'push_local') {
      closeCloudSyncModal();
      openCloudConflict({
        localMeta,
        remoteMeta: res.meta,
        remotePayload: res.save,
      });
      return;
    }
    await importSaveData(res.save);
    updateSettings({
      cloudSyncEnabled: true,
      cloudSyncLastAt: Date.now(),
      cloudSyncLastHash: res.meta.payloadHash,
    });
    pushToast(MICROCOPY.notices.cloudPulled, 'success');
  };

  const handleSignOut = () => {
    signOutCloud();
    setSession(null);
    updateSettings({
      cloudSyncEnabled: false,
      cloudAccountEmail: null,
    });
    pushToast(MICROCOPY.notices.cloudSignedOut, 'neutral');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={MICROCOPY.cloudSync.title}
      data-testid="cloud-sync-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--color-surface-scrim)] p-4"
    >
      <div className="w-full max-w-md rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface-panel)] p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--color-accent-orbital-soft)] text-[var(--color-accent-cyan)]">
              <Cloud className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-[var(--color-ink-primary)]">
                {MICROCOPY.cloudSync.title}
              </h2>
              <p className="text-xs text-[var(--color-ink-secondary)]">
                {MICROCOPY.cloudSync.subtitle}
              </p>
            </div>
          </div>
          <TactileButton
            variant="ghost"
            size="sm"
            aria-label={MICROCOPY.sheets.closeDialog}
            data-testid="cloud-sync-close-btn"
            onClick={() => closeCloudSyncModal()}
          >
            <X className="h-4 w-4" />
          </TactileButton>
        </div>

        <div className="mt-4 space-y-3">
          <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] p-3 text-xs">
            <div className="flex items-center justify-between font-medium text-[var(--color-ink-primary)]">
              <span>Packed cloud payload</span>
              <span className="font-numeric text-[var(--color-accent-cyan)]">
                {payloadKb.toFixed(1)} / {(MAX_FIRESTORE_DOC_BYTES / 1024).toFixed(0)} KB
              </span>
            </div>
            <p className="mt-1 text-[11px] text-[var(--color-ink-secondary)]">
              {MICROCOPY.cloudSync.payloadCapNote}
            </p>
          </div>

          {!configured && (
            <div className="flex items-start gap-2.5 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-base)] p-3 text-xs">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-accent-solar)]" />
              <div>
                <div className="font-semibold text-[var(--color-ink-primary)]">
                  {MICROCOPY.cloudSync.notConfiguredTitle}
                </div>
                <p className="mt-0.5 text-[var(--color-ink-secondary)]">
                  {MICROCOPY.cloudSync.notConfiguredHint}
                </p>
              </div>
            </div>
          )}

          {session ? (
            <div className="space-y-3 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--color-accent-bio)]" />
                  <span className="truncate font-semibold text-[var(--color-ink-primary)]">
                    {session.email}
                  </span>
                </div>
                {settings.cloudSyncLastAt && (
                  <span className="shrink-0 font-numeric text-[11px] text-[var(--color-ink-muted)]">
                    {new Date(settings.cloudSyncLastAt).toLocaleTimeString()}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <TactileButton
                  variant="primary"
                  size="sm"
                  disabled={busy}
                  data-testid="cloud-sync-push-btn"
                  onClick={() => void handleSyncNow()}
                >
                  <CloudUpload className="h-3.5 w-3.5" />
                  <span>{MICROCOPY.cloudSync.syncNowBtn}</span>
                </TactileButton>
                <TactileButton
                  variant="secondary"
                  size="sm"
                  disabled={busy}
                  data-testid="cloud-sync-pull-btn"
                  onClick={() => void handlePullCloud()}
                >
                  <CloudDownload className="h-3.5 w-3.5" />
                  <span>{MICROCOPY.cloudSync.pullCloudBtn}</span>
                </TactileButton>
              </div>

              <div className="flex justify-end border-t border-[var(--color-border-subtle)] pt-2">
                <TactileButton
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  data-testid="cloud-sync-signout-btn"
                  onClick={handleSignOut}
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>{MICROCOPY.cloudSync.signOutBtn}</span>
                </TactileButton>
              </div>
            </div>
          ) : (
            <form
              onSubmit={(e) => void handleAuth('signin', e)}
              className="space-y-2.5 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3.5"
            >
              <label className="block text-xs">
                <span className="font-semibold text-[var(--color-ink-secondary)]">
                  {MICROCOPY.cloudSync.emailLabel}
                </span>
                <input
                  type="email"
                  value={email}
                  autoComplete="email"
                  disabled={!configured || busy}
                  data-testid="cloud-email-input"
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] px-3 py-2 text-sm text-[var(--color-ink-primary)] outline-none focus:border-[var(--color-accent-cyan)] disabled:opacity-60"
                />
              </label>

              <label className="block text-xs">
                <span className="font-semibold text-[var(--color-ink-secondary)]">
                  {MICROCOPY.cloudSync.passwordLabel}
                </span>
                <input
                  type="password"
                  value={password}
                  autoComplete="current-password"
                  disabled={!configured || busy}
                  data-testid="cloud-password-input"
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] px-3 py-2 text-sm text-[var(--color-ink-primary)] outline-none focus:border-[var(--color-accent-cyan)] disabled:opacity-60"
                />
              </label>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <TactileButton
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={!configured || busy || !email.trim() || password.length < 6}
                  data-testid="cloud-signin-btn"
                >
                  <span>{MICROCOPY.cloudSync.signInBtn}</span>
                </TactileButton>
                <TactileButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={!configured || busy || !email.trim() || password.length < 6}
                  data-testid="cloud-signup-btn"
                  onClick={() => void handleAuth('signup')}
                >
                  <span>{MICROCOPY.cloudSync.signUpBtn}</span>
                </TactileButton>
              </div>
            </form>
          )}

          {statusMsg && (
            <div
              data-testid="cloud-sync-status"
              className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] px-3 py-2 text-xs text-[var(--color-ink-secondary)]"
            >
              {statusMsg}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
