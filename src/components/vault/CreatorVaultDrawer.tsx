import { useMemo, useRef, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Eye,
  FileText,
  FileUp,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { ingestVaultFile } from '../../services/contentDnaEngine';
import {
  computeVaultEconomyMultiplier,
  computeVaultSprintBuffs,
} from '../../services/craftGrader';
import {
  exportBlueprintMarkdown,
  exportBlueprintPdf,
  exportPortableZip,
  importPortableZip,
} from '../../services/exportEngine';
import { useI18n } from '../../services/i18n';
import { saveVaultBinary } from '../../services/localAssetVault';
import { useSimStore } from '../../store/useSimStore';
import type { AssetClass } from '../../types/simContract';
import { AssetPreviewThumb } from '../common/AssetPreviewThumb';
import { TactileButton } from '../TactileButton';

const CLASS_FILTERS: { id: AssetClass | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'model3d', label: '3D' },
  { id: 'texture', label: 'Texture' },
  { id: 'image', label: 'Image' },
  { id: 'audio', label: 'Audio' },
  { id: 'svg', label: 'SVG' },
  { id: 'font', label: 'Font' },
  { id: 'animation', label: 'Anim' },
  { id: 'code', label: 'Code' },
];

export function CreatorVaultDrawer() {
  const { t, tp, tip } = useI18n();
  const vaultAssets = useSimStore((s) => s.meta.vaultAssets);
  const notes = useSimStore((s) => s.meta.notes);
  const activePortalCode = useSimStore((s) => s.world.activePortalCode);

  const addVaultAsset = useSimStore((s) => s.meta.addVaultAsset);
  const deleteVaultAssetWithUndo = useSimStore((s) => s.meta.deleteVaultAssetWithUndo);
  const placeVaultAssetAsLandmark = useSimStore((s) => s.meta.placeVaultAssetAsLandmark);
  const removeLandmarkWithUndo = useSimStore((s) => s.meta.removeLandmarkWithUndo);
  const openPreviewCard = useSimStore((s) => s.ui.openPreviewCard);
  const pushToast = useSimStore((s) => s.ui.pushToast);
  const buildSaveSnapshot = useSimStore((s) => s.buildSaveSnapshot);
  const importSaveData = useSimStore((s) => s.ui.importSaveData);

  const [classFilter, setClassFilter] = useState<AssetClass | 'all'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [declaredLic, setDeclaredLic] = useState('');
  const [proofNote, setProofNote] = useState('');
  const [ingesting, setIngesting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const zipInputRef = useRef<HTMLInputElement>(null);

  const ecoSummary = useMemo(() => computeVaultEconomyMultiplier(vaultAssets), [vaultAssets]);
  const sprintBuffs = useMemo(
    () => computeVaultSprintBuffs(vaultAssets, activePortalCode),
    [vaultAssets, activePortalCode],
  );

  const filteredAssets = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return vaultAssets.filter((a) => {
      if (classFilter !== 'all' && a.assetClass !== classFilter) return false;
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.assetClass.toLowerCase().includes(q) ||
        a.rarity.toLowerCase().includes(q) ||
        a.licenseLabel.toLowerCase().includes(q)
      );
    });
  }, [vaultAssets, classFilter, searchTerm]);

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setIngesting(true);
    try {
      let currentList = useSimStore.getState().meta.vaultAssets;
      for (const file of Array.from(files)) {
        const buffer = await file.arrayBuffer();
        const res = await ingestVaultFile({
          fileName: file.name,
          buffer,
          mimeType: file.type,
          declaredLicense: declaredLic.trim() || undefined,
          proofNote: proofNote.trim() || undefined,
          existingAssets: currentList,
        });
        if (!res.ok) {
          pushToast(`${file.name}: ${res.reason}`, 'warning');
          continue;
        }
        addVaultAsset(res.asset, res.warning);
        currentList = useSimStore.getState().meta.vaultAssets;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to store asset';
      pushToast(msg, 'warning');
    } finally {
      setIngesting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleZipImport = async (file: File | undefined) => {
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const res = await importPortableZip(buf);
      if (!res.ok || !res.save) {
        pushToast(res.reason ?? t('notices.jsonInvalid'), 'warning');
        return;
      }
      for (const [assetId, bin] of res.verifiedBinaries.entries()) {
        await saveVaultBinary(assetId, bin.buffer, bin.mimeType);
      }
      await importSaveData(res.save);
      pushToast(
        `${t('notices.zipImported')}${res.droppedRedFlags > 0 ? ` (${res.droppedRedFlags} blocked files skipped)` : ''}`,
        'success',
      );
    } catch {
      pushToast(t('notices.jsonInvalid'), 'warning');
    } finally {
      if (zipInputRef.current) zipInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-4">
      {/* Zero-Upload Optional Baseline & Synergy Meter */}
      <div className="rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] p-3.5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5 text-sm font-bold text-[var(--color-ink-primary)]">
              <Sparkles className="h-4 w-4 text-[var(--color-accent-solar)]" />
              <span>Content-DNA Output Multiplier: {ecoSummary.multiplier.toFixed(2)}×</span>
            </div>
            <p className="mt-0.5 text-[11px] text-[var(--color-ink-secondary)]">
              {vaultAssets.length === 0
                ? t('vault.zeroBaselineNote')
                : `+${ecoSummary.bonusPct}% output across ${ecoSummary.verifiedCount} verified creations (max +250% at 3.50×)`}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {sprintBuffs.activeLandmarkCount > 0 && (
              <span className="rounded-lg bg-[var(--color-surface-base)] px-2 py-1 font-numeric text-[11px] font-semibold text-[var(--color-accent-bio)]">
                {tp('vault.landmark', sprintBuffs.activeLandmarkCount)}
              </span>
            )}
            <TactileButton
              variant="secondary"
              size="sm"
              data-testid="vault-open-legal-btn"
              dataTip={tip('legalTab')}
              onClick={() => useSimStore.getState().ui.openDrawer('legal')}
            >
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--color-accent-bio)]" />
              <span>{t('sheets.legalTitle')}</span>
            </TactileButton>
          </div>
        </div>
      </div>

      {/* Upload Dropzone + Optional Initial License Attestation */}
      <div className="space-y-2.5 rounded-2xl border border-dashed border-[var(--color-border-strong)] bg-[var(--color-surface-base)] p-3.5">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <input
            type="text"
            value={declaredLic}
            onChange={(e) => setDeclaredLic(e.target.value)}
            placeholder="Optional license (CC0 1.0, MIT, Own Work)"
            className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-panel)] px-2.5 py-1.5 text-xs text-[var(--color-ink-primary)]"
          />
          <input
            type="text"
            value={proofNote}
            onChange={(e) => setProofNote(e.target.value)}
            placeholder="Optional creator / receipt proof note"
            className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-panel)] px-2.5 py-1.5 text-xs text-[var(--color-ink-primary)]"
          />
        </div>

        <input
          ref={fileInputRef}
          type="file"
          multiple
          data-testid="vault-file-input"
          className="hidden"
          accept=".glb,.obj,.stl,.png,.webp,.jpg,.jpeg,.avif,.hdr,.gif,.mp4,.webm,.mp3,.wav,.m4a,.aac,.woff2,.ttf,.otf,.svg,.json,.lottie,.ts,.tsx,.js,.jsx,.glsl,.wgsl,.md,.css,.txt"
          onChange={(e) => void handleFilesSelected(e.target.files)}
        />

        <TactileButton
          variant="primary"
          size="md"
          className="w-full"
          disabled={ingesting}
          data-testid="vault-upload-btn"
          dataTip={tip('vaultTab')}
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload className="h-4 w-4" />
          <span>{ingesting ? 'Inspecting Content-DNA…' : t('vault.dropzoneBtn')}</span>
        </TactileButton>
        <p className="text-center text-[11px] text-[var(--color-ink-muted)]">
          {t('vault.dropzoneHint')} · Max 100 MB (25 MB mobile warning)
        </p>
      </div>

      {/* Offline PDF, Markdown & .simsim.zip Portability Bar */}
      <div className="space-y-2 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--color-ink-muted)]">
          Offline Exports &amp; Portable Bundles
        </div>
        <div className="flex flex-wrap gap-1.5">
          <TactileButton
            variant="secondary"
            size="sm"
            data-testid="vault-export-pdf-btn"
            onClick={() => {
              exportBlueprintPdf(buildSaveSnapshot(), vaultAssets);
              pushToast(t('notices.pdfReady'), 'success');
            }}
          >
            <FileText className="h-3.5 w-3.5 text-[var(--color-accent-solar)]" />
            <span>{t('vault.exportBlueprintPdf')}</span>
          </TactileButton>

          <TactileButton
            variant="secondary"
            size="sm"
            data-testid="vault-export-md-btn"
            onClick={() => {
              exportBlueprintMarkdown(buildSaveSnapshot(), vaultAssets);
              pushToast('Blueprint Markdown downloaded', 'success');
            }}
          >
            <FileText className="h-3.5 w-3.5 text-[var(--color-accent-cyan)]" />
            <span>{t('vault.exportBlueprintMd')}</span>
          </TactileButton>

          <TactileButton
            variant="bio"
            size="sm"
            data-testid="vault-export-zip-btn"
            onClick={() => {
              void exportPortableZip(buildSaveSnapshot(), vaultAssets, notes).then(() => {
                pushToast(t('notices.zipExported'), 'success');
              });
            }}
          >
            <Archive className="h-3.5 w-3.5" />
            <span>{t('vault.exportZip')}</span>
          </TactileButton>

          <input
            ref={zipInputRef}
            type="file"
            accept=".zip"
            data-testid="vault-zip-import"
            className="hidden"
            onChange={(e) => void handleZipImport(e.target.files?.[0])}
          />
          <TactileButton
            variant="secondary"
            size="sm"
            data-testid="vault-import-zip-btn"
            onClick={() => zipInputRef.current?.click()}
          >
            <FileUp className="h-3.5 w-3.5" />
            <span>{t('vault.importZip')}</span>
          </TactileButton>
        </div>
      </div>

      {/* Vault Search & Class Filter Chips */}
      <div className="space-y-2">
        <input
          type="search"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Filter stored vault creations…"
          className="w-full rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] px-3 py-1.5 text-xs text-[var(--color-ink-primary)] placeholder:text-[var(--color-ink-muted)]"
        />
        <div className="flex flex-wrap gap-1">
          {CLASS_FILTERS.map((f) => (
            <TactileButton
              key={f.id}
              variant={classFilter === f.id ? 'primary' : 'ghost'}
              size="sm"
              className="min-h-[32px] px-2.5 text-[11px]"
              onClick={() => setClassFilter(f.id)}
            >
              {f.label}
            </TactileButton>
          ))}
        </div>
      </div>

      {/* Vault Cards */}
      <div className="space-y-2" data-testid="vault-assets-list">
        {filteredAssets.length === 0 ? (
          <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-4 text-center text-xs text-[var(--color-ink-muted)]">
            {t('vault.emptyVault')}
          </div>
        ) : (
          filteredAssets.map((asset) => {
            const isBlocked = asset.legalTrust === 'red_flag_blocked';
            const isClone = asset.rarity === 'Clone';
            return (
              <div
                key={asset.id}
                data-testid="vault-asset-card"
                className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-2.5"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <AssetPreviewThumb asset={asset} />
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-[var(--color-ink-primary)]">
                      {asset.name}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span
                        className={
                          isClone
                            ? 'font-semibold text-[var(--color-accent-danger)]'
                            : 'font-semibold text-[var(--color-accent-solar)]'
                        }
                      >
                        {asset.rarity} ({asset.craftScore})
                      </span>
                      <span className="text-[var(--color-ink-muted)]">· {asset.assetClass}</span>
                      {isBlocked ? (
                        <span className="inline-flex items-center gap-0.5 font-semibold text-[var(--color-accent-danger)]">
                          <ShieldAlert className="h-3 w-3" /> Blocked
                        </span>
                      ) : asset.legalTrust === 'verified_green' ? (
                        <span className="inline-flex items-center gap-0.5 text-[var(--color-accent-bio)]">
                          <CheckCircle2 className="h-3 w-3" /> {asset.licenseLabel}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-0.5 text-[var(--color-accent-cyan)]">
                          <ShieldCheck className="h-3 w-3" /> {asset.licenseLabel}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <TactileButton
                    variant="secondary"
                    size="sm"
                    className="min-h-[36px] px-2.5 text-[11px]"
                    data-testid={`vault-inspect-${asset.id}`}
                    dataTip={t('vault.inspectPreview')}
                    onClick={() => openPreviewCard(asset.id)}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Inspect</span>
                  </TactileButton>

                  {asset.placedAsLandmark ? (
                    <TactileButton
                      variant="bio"
                      size="sm"
                      className="min-h-[36px] px-2.5 text-[11px]"
                      onClick={() => removeLandmarkWithUndo(asset.id)}
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      <span>Placed</span>
                    </TactileButton>
                  ) : (
                    <TactileButton
                      variant="primary"
                      size="sm"
                      disabled={isClone || isBlocked}
                      className="min-h-[36px] px-2.5 text-[11px]"
                      onClick={() => placeVaultAssetAsLandmark(asset.id)}
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      <span>Place</span>
                    </TactileButton>
                  )}

                  <TactileButton
                    variant="ghost"
                    size="icon"
                    className="min-h-[36px] min-w-[36px]"
                    aria-label={`Delete ${asset.name}`}
                    dataTip={t('vault.deleteAsset')}
                    onClick={() => deleteVaultAssetWithUndo(asset.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-[var(--color-accent-danger)]" />
                  </TactileButton>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
