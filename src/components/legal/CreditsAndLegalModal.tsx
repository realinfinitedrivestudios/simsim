import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Database,
  Download,
  ExternalLink,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { MICROCOPY } from '../../data/microcopy';
import {
  ATLAS_CATEGORIES,
  RECONCILED_RESOURCE_ATLAS,
  type AtlasCategoryId,
  searchReconciledAtlas,
} from '../../data/reconciledResourceAtlas';
import {
  OPTIONAL_SHELL_ASSET_SLOTS,
  SHIPPED_NPM_BOM,
  verifyShellZero404Slots,
} from '../../data/verifiedAssetBom';
import { runCopyQualityAudit } from '../../services/copyQualityAuditor';
import {
  compileAssetManifest,
  downloadAssetManifestJson,
  downloadCreditsMarkdown,
  syncLicensesToDexie,
} from '../../services/creditsCompiler';
import {
  SIM_SIM_CORE_FAIRNESS_OFFER,
  formatTransparentStoreOffer,
  getDisclosedOddsTables,
  runEthicsComplianceAudit,
} from '../../services/ethicsComplianceGate';
import { useI18n } from '../../services/i18n';
import {
  type FirewallTier,
  LATE_2026_RED_LIST,
  runEightGateAudit,
} from '../../services/licenseFirewall';
import { useSimStore } from '../../store/useSimStore';
import { TactileButton } from '../TactileButton';

type LegalHubTab = 'credits' | 'atlas' | 'firewall' | 'ethics';

const FIREWALL_PRESETS: readonly {
  id: string;
  label: string;
  name: string;
  tier: FirewallTier;
  licenseSpdx: string;
  sourceUrl: string;
  attributionNotice: string;
  mitElected?: boolean;
}[] = [
  {
    id: 'preset_polyhaven',
    label: 'Poly Haven CC0',
    name: 'basalt_strata_pbr.png',
    tier: 'tier2_user_export',
    licenseSpdx: 'CC0 1.0',
    sourceUrl: 'https://polyhaven.com/textures',
    attributionNotice: 'Powered by Poly Haven',
  },
  {
    id: 'preset_jszip',
    label: 'JSZip (MIT Elected)',
    name: 'jszip',
    tier: 'tier1_shell',
    licenseSpdx: 'MIT OR GPL-3.0-or-later',
    sourceUrl: 'https://github.com/Stuk/jszip',
    attributionNotice: 'JSZip — Stuart Knightley (MIT Elected)',
    mitElected: true,
  },
  {
    id: 'preset_mixkit',
    label: 'Mixkit Music (Red-List)',
    name: 'space_theme_loop.mp3',
    tier: 'tier2_user_export',
    licenseSpdx: 'Mixkit Music Free',
    sourceUrl: 'https://mixkit.co/free-stock-music/',
    attributionNotice: '',
  },
  {
    id: 'preset_freepbr',
    label: 'FreePBR Free (Red-List)',
    name: 'metal_floor.png',
    tier: 'tier2_user_export',
    licenseSpdx: 'Free Tier',
    sourceUrl: 'https://freepbr.com/materials/rusted-metal',
    attributionNotice: '',
  },
  {
    id: 'preset_cc_nc',
    label: 'CC BY-NC (Blocked)',
    name: 'concept_station.glb',
    tier: 'tier2_user_export',
    licenseSpdx: 'CC BY-NC 4.0',
    sourceUrl: 'https://example.org/station',
    attributionNotice: 'Author X',
  },
];

export function CreditsAndLegalModal() {
  const { t, tip } = useI18n();
  const vaultAssets = useSimStore((s) => s.meta.vaultAssets);
  const lastManifestAuditAt = useSimStore((s) => s.meta.lastManifestAuditAt);
  const acknowledgedLegalTermsVersion = useSimStore(
    (s) => s.meta.acknowledgedLegalTermsVersion,
  );
  const recordManifestAudit = useSimStore((s) => s.meta.recordManifestAudit);
  const acknowledgeLegalTerms = useSimStore((s) => s.meta.acknowledgeLegalTerms);
  const pushToast = useSimStore((s) => s.ui.pushToast);

  const [activeTab, setActiveTab] = useState<LegalHubTab>('credits');
  const [atlasCat, setAtlasCat] = useState<AtlasCategoryId | 'all'>('all');
  const [atlasQuery, setAtlasQuery] = useState('');
  const [redListOnly, setRedListOnly] = useState(false);

  const [probeTier, setProbeTier] = useState<FirewallTier>('tier2_user_export');
  const [probeName, setProbeName] = useState('orbital_beacon.glb');
  const [probeLicense, setProbeLicense] = useState('CC0 1.0');
  const [probeUrl, setProbeUrl] = useState('https://polyhaven.com/models');
  const [probeNotice, setProbeNotice] = useState('Powered by Poly Haven');
  const [probeMitElected, setProbeMitElected] = useState(false);

  const [syncedCount, setSyncedCount] = useState<number | null>(null);

  const slotStatus = useMemo(() => verifyShellZero404Slots(), []);
  const manifest = useMemo(
    () => compileAssetManifest(vaultAssets),
    [vaultAssets],
  );
  const filteredAtlas = useMemo(
    () => searchReconciledAtlas(atlasQuery, atlasCat, redListOnly),
    [atlasQuery, atlasCat, redListOnly],
  );
  const gateReport = useMemo(
    () =>
      runEightGateAudit({
        name: probeName,
        tier: probeTier,
        licenseSpdx: probeLicense,
        sourceUrl: probeUrl,
        attributionNotice: probeNotice,
        mitElected: probeMitElected,
      }),
    [probeName, probeTier, probeLicense, probeUrl, probeNotice, probeMitElected],
  );

  const oddsTables = useMemo(() => getDisclosedOddsTables(), []);
  const euOffer = useMemo(
    () => formatTransparentStoreOffer(SIM_SIM_CORE_FAIRNESS_OFFER),
    [],
  );
  const ethicsAudit = useMemo(() => runEthicsComplianceAudit(), []);
  const copyAudit = useMemo(() => runCopyQualityAudit(), []);

  const tabs: { id: LegalHubTab; label: string }[] = [
    { id: 'credits', label: t('legal.tabCredits') },
    { id: 'atlas', label: t('legal.tabAtlas') },
    { id: 'firewall', label: t('legal.tabFirewall') },
    { id: 'ethics', label: t('legal.tabEthics') },
  ];

  const handleSyncDb = async () => {
    const res = await syncLicensesToDexie(vaultAssets);
    setSyncedCount(res.syncedCount);
    recordManifestAudit();
    pushToast(
      `${t('notices.licensesSynced')} (${res.syncedCount} entries)`,
      'success',
    );
  };

  const handleCopyNotice = (notice: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(notice);
    }
    pushToast(t('notices.noticeCopied'), 'success');
  };

  return (
    <div className="space-y-4" data-testid="credits-legal-modal">
      {/* Navigation Tab Bar */}
      <div
        role="tablist"
        aria-label="Credits and Compliance Hub sections"
        className="grid grid-cols-2 gap-1.5 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-1.5 sm:grid-cols-4"
      >
        {tabs.map((tab) => {
          const selected = activeTab === tab.id;
          return (
            <TactileButton
              key={tab.id}
              variant={selected ? 'primary' : 'ghost'}
              size="sm"
              role="tab"
              aria-selected={selected}
              data-testid={`legal-tab-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
            >
              <span>{tab.label}</span>
            </TactileButton>
          );
        })}
      </div>

      {/* TAB 1: CREDITS & BOM */}
      {activeTab === 'credits' && (
        <div
          role="tabpanel"
          aria-label={t('legal.tabCredits')}
          className="space-y-3"
        >
          <div className="rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[var(--color-accent-bio)]" />
                <span className="text-sm font-semibold text-[var(--color-ink-primary)]">
                  {t('legal.zero404Title')}
                </span>
              </div>
              <span className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] px-2 py-0.5 font-numeric text-[11px] font-semibold text-[var(--color-accent-bio)]">
                {slotStatus.proceduralActiveCount}/{slotStatus.totalSlots} procedural_active
              </span>
            </div>
            <p className="text-xs text-[var(--color-ink-secondary)]">
              {t('legal.zero404Sub')} · Schema v{manifest.schemaVersion} ·{' '}
              {manifest.summaryStats.shippedNpmCount} Tier 1 packages ·{' '}
              {manifest.summaryStats.tier2VerifiedCount} verified Vault assets
            </p>
            <div className="flex flex-wrap gap-1.5 pt-1">
              <TactileButton
                variant="primary"
                size="sm"
                data-testid="legal-download-credits-btn"
                dataTip={tip('downloadCredits')}
                onClick={() => {
                  downloadCreditsMarkdown(vaultAssets);
                  recordManifestAudit();
                  pushToast(t('notices.creditsReady'), 'success');
                }}
              >
                <Download className="h-3.5 w-3.5" />
                <span>{t('legal.downloadCreditsBtn')}</span>
              </TactileButton>

              <TactileButton
                variant="secondary"
                size="sm"
                data-testid="legal-download-manifest-btn"
                dataTip={tip('downloadManifest')}
                onClick={() => {
                  downloadAssetManifestJson(vaultAssets);
                  recordManifestAudit();
                  pushToast(t('notices.manifestReady'), 'success');
                }}
              >
                <Download className="h-3.5 w-3.5 text-[var(--color-accent-cyan)]" />
                <span>{t('legal.downloadManifestBtn')}</span>
              </TactileButton>

              <TactileButton
                variant="bio"
                size="sm"
                data-testid="legal-sync-dexie-btn"
                dataTip={tip('syncLicenseDb')}
                onClick={() => void handleSyncDb()}
              >
                <Database className="h-3.5 w-3.5" />
                <span>{t('legal.syncDbBtn')}</span>
              </TactileButton>
            </div>
            {(syncedCount !== null || lastManifestAuditAt) && (
              <div className="text-[11px] text-[var(--color-ink-muted)] font-numeric">
                Terms v{acknowledgedLegalTermsVersion}
                {syncedCount !== null ? ` · Synced ${syncedCount} license records` : ''}
                {lastManifestAuditAt
                  ? ` · Last audit ${new Date(lastManifestAuditAt).toLocaleTimeString()}`
                  : ''}
              </div>
            )}
          </div>

          {/* Tier 1 Shipped NPM BOM */}
          <div className="space-y-1.5">
            <div className="text-xs font-semibold uppercase tracking-wide text-[var(--color-ink-muted)]">
              Shipped Runtime BOM ({SHIPPED_NPM_BOM.length} MIT / Apache-2.0 / ISC)
            </div>
            <div className="space-y-1.5">
              {SHIPPED_NPM_BOM.map((pkg) => (
                <div
                  key={pkg.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] px-3 py-2 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-[var(--color-ink-primary)]">
                        {pkg.packageName}
                      </span>
                      <span className="font-numeric text-[11px] text-[var(--color-ink-muted)]">
                        {pkg.versionRange}
                      </span>
                      <span className="rounded bg-[var(--color-surface-elevated)] px-1.5 py-0.5 font-numeric text-[10px] text-[var(--color-accent-bio)]">
                        {pkg.licenseSpdx}
                        {pkg.mitElected ? ' (MIT Elected)' : ''}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-[var(--color-ink-secondary)]">
                      {pkg.attributionNotice}
                    </div>
                  </div>
                  <TactileButton
                    variant="ghost"
                    size="sm"
                    dataTip={MICROCOPY.tooltips.copyAttribution}
                    onClick={() => handleCopyNotice(pkg.attributionNotice)}
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>{MICROCOPY.legal.copyNoticeBtn}</span>
                  </TactileButton>
                </div>
              ))}
            </div>
          </div>

          {/* 12 Procedural Shell Asset Slots */}
          <div className="space-y-1.5">
            <div className="text-xs font-semibold uppercase tracking-wide text-[var(--color-ink-muted)]">
              Optional Shell Slots ({OPTIONAL_SHELL_ASSET_SLOTS.length} Procedural Fallbacks)
            </div>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {OPTIONAL_SHELL_ASSET_SLOTS.map((slot) => (
                <div
                  key={slot.id}
                  className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--color-ink-primary)] truncate">
                      {slot.slotName}
                    </span>
                    <span className="shrink-0 font-numeric text-[10px] font-semibold text-[var(--color-accent-bio)]">
                      {slot.status}
                    </span>
                  </div>
                  <div className="mt-0.5 truncate font-numeric text-[11px] text-[var(--color-ink-muted)]">
                    {slot.virtualPath}
                  </div>
                  <div className="mt-0.5 truncate text-[11px] text-[var(--color-ink-secondary)]">
                    {slot.fallbackEngine}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: RECONCILED 7-CATEGORY ATLAS */}
      {activeTab === 'atlas' && (
        <div
          role="tabpanel"
          aria-label={MICROCOPY.legal.tabAtlas}
          className="space-y-3"
        >
          <div className="space-y-2 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--color-ink-primary)]">
                {RECONCILED_RESOURCE_ATLAS.length} Reconciled Sources across {ATLAS_CATEGORIES.length} Categories
              </span>
              <TactileButton
                variant={redListOnly ? 'danger' : 'secondary'}
                size="sm"
                data-testid="atlas-redlist-toggle"
                onClick={() => setRedListOnly((v) => !v)}
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                <span>{MICROCOPY.legal.redListOnlyToggle}</span>
              </TactileButton>
            </div>
            <input
              type="search"
              value={atlasQuery}
              onChange={(e) => setAtlasQuery(e.target.value)}
              placeholder={MICROCOPY.legal.searchAtlasPlaceholder}
              className="w-full rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] px-3 py-1.5 text-xs text-[var(--color-ink-primary)] placeholder:text-[var(--color-ink-muted)]"
            />
            <div className="flex flex-wrap gap-1">
              <TactileButton
                variant={atlasCat === 'all' ? 'primary' : 'ghost'}
                size="sm"
                onClick={() => setAtlasCat('all')}
              >
                All ({RECONCILED_RESOURCE_ATLAS.length})
              </TactileButton>
              {ATLAS_CATEGORIES.map((cat) => (
                <TactileButton
                  key={cat.id}
                  variant={atlasCat === cat.id ? 'primary' : 'ghost'}
                  size="sm"
                  data-testid={`atlas-cat-${cat.id}`}
                  onClick={() => setAtlasCat(cat.id)}
                >
                  {cat.shortTitle}
                </TactileButton>
              ))}
            </div>
          </div>

          <div className="space-y-2" data-testid="reconciled-atlas-list">
            {filteredAtlas.map((item) => {
              const isRed = item.isRedListOverride || item.trustBadge === 'red_flag_blocked';
              return (
                <div
                  key={item.id}
                  data-testid={`atlas-item-${item.id}`}
                  className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3 text-xs space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {isRed ? (
                        <ShieldAlert className="h-4 w-4 shrink-0 text-[var(--color-accent-danger)]" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--color-accent-bio)]" />
                      )}
                      <span className="font-semibold text-[var(--color-ink-primary)]">
                        {item.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={
                          isRed
                            ? 'rounded bg-[var(--color-surface-elevated)] px-1.5 py-0.5 font-numeric text-[10px] font-semibold text-[var(--color-accent-danger)]'
                            : 'rounded bg-[var(--color-surface-elevated)] px-1.5 py-0.5 font-numeric text-[10px] font-semibold text-[var(--color-accent-bio)]'
                        }
                      >
                        {item.licenseSpdx}
                      </span>
                      <span className="text-[10px] text-[var(--color-ink-muted)]">
                        {item.attributionRequired ? 'Credit req.' : 'Zero credit'}
                      </span>
                    </div>
                  </div>
                  <p className="text-[11px] text-[var(--color-ink-secondary)]">
                    {isRed ? item.overrideReason ?? item.notes : item.notes}
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <span className="truncate font-numeric text-[10px] text-[var(--color-ink-muted)]">
                      {item.attributionNotice}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {!isRed && (
                        <TactileButton
                          variant="ghost"
                          size="sm"
                          dataTip={MICROCOPY.tooltips.copyAttribution}
                          onClick={() => handleCopyNotice(item.attributionNotice)}
                        >
                          <Copy className="h-3 w-3" />
                          <span>{MICROCOPY.legal.copyNoticeBtn}</span>
                        </TactileButton>
                      )}
                      {item.url.startsWith('https://') && (
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--color-border-subtle)] px-2 py-1 text-[11px] font-medium text-[var(--color-accent-cyan)] hover:bg-[var(--color-surface-elevated)]"
                        >
                          <ExternalLink className="h-3 w-3" />
                          <span>Source</span>
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: 8-GATE FIREWALL & RED-LIST PROBE */}
      {activeTab === 'firewall' && (
        <div
          role="tabpanel"
          aria-label={MICROCOPY.legal.tabFirewall}
          className="space-y-3"
        >
          <div className="rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-[var(--color-ink-primary)]">
                Live 8-Gate Commercial License Probe
              </div>
              <div className="flex gap-1.5">
                <TactileButton
                  variant={probeTier === 'tier1_shell' ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={() => setProbeTier('tier1_shell')}
                >
                  Tier 1 Shell
                </TactileButton>
                <TactileButton
                  variant={probeTier === 'tier2_user_export' ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={() => setProbeTier('tier2_user_export')}
                >
                  Tier 2 Vault
                </TactileButton>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {FIREWALL_PRESETS.map((p) => (
                <TactileButton
                  key={p.id}
                  variant="ghost"
                  size="sm"
                  data-testid={`firewall-${p.id}`}
                  onClick={() => {
                    setProbeTier(p.tier);
                    setProbeName(p.name);
                    setProbeLicense(p.licenseSpdx);
                    setProbeUrl(p.sourceUrl);
                    setProbeNotice(p.attributionNotice);
                    setProbeMitElected(Boolean(p.mitElected));
                  }}
                >
                  {p.label}
                </TactileButton>
              ))}
            </div>

            <div
              data-testid="firewall-verdict-banner"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] px-3 py-2 text-xs"
            >
              <div className="flex items-center gap-2 min-w-0">
                {gateReport.trustBadge === 'red_flag_blocked' ? (
                  <ShieldAlert className="h-4 w-4 shrink-0 text-[var(--color-accent-danger)]" />
                ) : (
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--color-accent-bio)]" />
                )}
                <span className="font-semibold text-[var(--color-ink-primary)]">
                  {gateReport.summaryReason}
                </span>
              </div>
              <span className="shrink-0 font-numeric font-semibold text-[var(--color-accent-solar)]">
                {gateReport.passedGates}/{gateReport.totalGates} · {gateReport.trustBadge}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input
                type="text"
                value={probeName}
                onChange={(e) => setProbeName(e.target.value)}
                placeholder="Asset / package name…"
                className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] px-2.5 py-1.5 text-xs text-[var(--color-ink-primary)]"
              />
              <input
                type="text"
                value={probeLicense}
                onChange={(e) => setProbeLicense(e.target.value)}
                placeholder="SPDX / license string…"
                className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] px-2.5 py-1.5 text-xs text-[var(--color-ink-primary)]"
              />
              <input
                type="text"
                value={probeUrl}
                onChange={(e) => setProbeUrl(e.target.value)}
                placeholder="Source URL…"
                className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] px-2.5 py-1.5 text-xs text-[var(--color-ink-primary)]"
              />
              <input
                type="text"
                value={probeNotice}
                onChange={(e) => setProbeNotice(e.target.value)}
                placeholder="Attribution notice…"
                className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] px-2.5 py-1.5 text-xs text-[var(--color-ink-primary)]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            {gateReport.gates.map((g) => (
              <div
                key={g.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] px-3 py-1.5 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {g.passed ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--color-accent-bio)]" />
                  ) : (
                    <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-[var(--color-accent-danger)]" />
                  )}
                  <span className="font-semibold text-[var(--color-ink-primary)]">
                    G{g.gateNumber} · {g.name}
                  </span>
                </div>
                <span className="truncate text-[11px] text-[var(--color-ink-secondary)]">
                  {g.detail}
                </span>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3 space-y-1.5">
            <div className="text-xs font-semibold text-[var(--color-ink-primary)]">
              Late-2026 Commercial Red-List ({LATE_2026_RED_LIST.length} Active Rules)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {LATE_2026_RED_LIST.map((rule) => (
                <span
                  key={rule.id}
                  className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] px-2 py-0.5 text-[11px] text-[var(--color-ink-secondary)]"
                >
                  {rule.label}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: DISCLOSED DROP ODDS & 2026 ETHICS GATE */}
      {activeTab === 'ethics' && (
        <div
          role="tabpanel"
          aria-label={t('legal.tabEthics')}
          className="space-y-3"
        >
          {/* Phase 14 Automated 6-Gate Copy & Ethics Audit Card */}
          <div
            data-testid="legal-copy-audit-card"
            className="rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] p-3.5 space-y-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[var(--color-accent-bio)]" />
                <span className="text-sm font-semibold text-[var(--color-ink-primary)]">
                  {t('legal.copyAuditTitle')}
                </span>
              </div>
              <span
                data-testid="legal-copy-audit-badge"
                className="rounded-lg bg-[var(--color-surface-base)] px-2 py-0.5 font-numeric text-[11px] font-semibold text-[var(--color-accent-bio)]"
              >
                {copyAudit.summary} · {t('legal.copyAuditPassBadge')}
              </span>
            </div>
            <p className="text-xs text-[var(--color-ink-secondary)]">
              {t('legal.copyAuditSubtitle')}
            </p>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {copyAudit.gates.map((gate) => (
                <div
                  key={gate.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] px-2.5 py-1.5 text-[11px]"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    {gate.passed ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--color-accent-bio)]" />
                    ) : (
                      <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-[var(--color-accent-danger)]" />
                    )}
                    <span className="truncate font-semibold text-[var(--color-ink-primary)]">
                      {gate.name}
                    </span>
                  </div>
                  <span className="shrink-0 font-numeric text-[10px] text-[var(--color-accent-bio)]">
                    {gate.passed ? 'Pass' : `${gate.violations.length} issue`}
                  </span>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px] text-[var(--color-ink-secondary)]">
              <span className="rounded border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] px-2 py-0.5">
                {t('legal.attributionPolyHaven')}
              </span>
              <span className="rounded border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] px-2 py-0.5">
                {t('legal.attributionOpenverse')}
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Scale className="h-4 w-4 text-[var(--color-accent-solar)]" />
                <span className="text-sm font-semibold text-[var(--color-ink-primary)]">
                  {euOffer.title} · {euOffer.priceDisplay}
                </span>
              </div>
              <span className="rounded-lg bg-[var(--color-surface-base)] px-2 py-0.5 font-numeric text-[11px] font-semibold text-[var(--color-accent-bio)]">
                {ethicsAudit.summary}
              </span>
            </div>
            <p className="text-xs text-[var(--color-ink-secondary)]">
              {euOffer.description}
            </p>
            <div className="grid grid-cols-1 gap-1.5 pt-1 sm:grid-cols-2">
              {euOffer.principles.map((p) => (
                <div
                  key={p.principleNumber}
                  className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] px-2.5 py-1.5 text-[11px]"
                >
                  <div className="flex items-center gap-1.5 font-semibold text-[var(--color-ink-primary)]">
                    <CheckCircle2 className="h-3 w-3 shrink-0 text-[var(--color-accent-bio)]" />
                    <span>P{p.principleNumber}: {p.name}</span>
                  </div>
                  <div className="mt-0.5 text-[var(--color-ink-secondary)]">{p.detail}</div>
                </div>
              ))}
            </div>
            <div className="flex justify-end pt-1">
              <TactileButton
                variant="bio"
                size="sm"
                data-testid="ethics-confirm-notice-btn"
                onClick={() => {
                  acknowledgeLegalTerms('2026.12');
                  recordManifestAudit();
                  pushToast(ethicsAudit.summary, 'success');
                }}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{t('legal.acknowledgeBtn')}</span>
              </TactileButton>
            </div>
          </div>

          {oddsTables.map((table) => (
            <div
              key={table.id}
              data-testid={`odds-table-${table.id}`}
              className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-[var(--color-ink-primary)]">
                    {table.title}
                  </div>
                  <div className="text-[11px] text-[var(--color-ink-secondary)]">
                    {table.mechanism}
                  </div>
                </div>
                <span className="rounded bg-[var(--color-surface-elevated)] px-2 py-0.5 font-numeric text-[11px] font-semibold text-[var(--color-accent-bio)]">
                  Sum: {table.totalPct.toFixed(2)}%
                </span>
              </div>
              <div className="space-y-1">
                {table.rows.map((row) => (
                  <div
                    key={row.label}
                    className="flex items-center justify-between gap-2 rounded-lg bg-[var(--color-surface-elevated)] px-2.5 py-1 text-[11px]"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-[var(--color-ink-primary)]">
                        {row.label}
                      </span>
                      <span className="ml-1.5 text-[var(--color-ink-muted)]">
                        ({row.countOrRange})
                      </span>
                    </div>
                    <span className="shrink-0 font-numeric font-semibold text-[var(--color-accent-solar)]">
                      {row.probabilityPct.toFixed(2)}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
