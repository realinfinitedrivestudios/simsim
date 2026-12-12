import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Edit3,
  Globe,
  Image as ImageIcon,
  Search,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { buildSpeciesFieldNote } from '../../data/narrativeTemplates';
import { useI18n } from '../../services/i18n';
import { downloadSeedPostcardPng } from '../../services/postcardExporter';
import { playSpeciesCall } from '../../services/proceduralAudioBio';
import { useSimStore } from '../../store/useSimStore';
import { planetDiscoveryBonusMult } from '../../systems/economy';
import type { DiscoveredSpecies, DiscoveryCategory } from '../../types/simContract';
import { resolvePlanetProfile } from '../../universe/archetypes';
import { generateWorldFaunaRoster } from '../../universe/faunaGenerator';
import { TactileButton } from '../TactileButton';
import { DiscoveryTurntableCanvas } from './DiscoveryTurntableCanvas';

type AtlasTab = 'worlds' | 'fauna' | 'flora' | 'minerals' | 'wonders';

const ATLAS_TABS: { id: AtlasTab; labelKey: string }[] = [
  { id: 'worlds', labelKey: 'discovery.tabWorlds' },
  { id: 'fauna', labelKey: 'discovery.tabFauna' },
  { id: 'flora', labelKey: 'discovery.tabFlora' },
  { id: 'minerals', labelKey: 'discovery.tabMinerals' },
  { id: 'wonders', labelKey: 'discovery.tabWonders' },
];

export function DiscoveryAtlasModal() {
  const { t, tip } = useI18n();
  const activePortalCode = useSimStore((s) => s.world.activePortalCode);
  const bookmarkedWorlds = useSimStore((s) => s.world.bookmarkedWorlds);
  const discoveredSpecies = useSimStore((s) => s.meta.discoveredSpecies);
  const completedPlanetFaunaBonus = useSimStore((s) => s.meta.completedPlanetFaunaBonus);
  const customWorldNames = useSimStore((s) => s.meta.customWorldNames);

  const renameSpecies = useSimStore((s) => s.meta.renameSpecies);
  const renameWorld = useSimStore((s) => s.meta.renameWorld);
  const warpToWorld = useSimStore((s) => s.world.warpToWorld);
  const pushToast = useSimStore((s) => s.ui.pushToast);

  const [activeTab, setActiveTab] = useState<AtlasTab>(
    discoveredSpecies.length > 0 ? 'fauna' : 'worlds',
  );
  const [query, setQuery] = useState('');
  const [selectedHash, setSelectedHash] = useState<string | null>(
    discoveredSpecies[0]?.dnaHash ?? null,
  );
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');

  // Active world fauna completion progress
  const activeFaunaRoster = useMemo(
    () => generateWorldFaunaRoster(activePortalCode),
    [activePortalCode],
  );
  const scannedActiveFaunaCount = useMemo(() => {
    const set = new Set(
      discoveredSpecies
        .filter((d) => d.portalCode === activePortalCode && d.category === 'fauna')
        .map((d) => d.dnaHash),
    );
    return activeFaunaRoster.species.filter((sp) => set.has(sp.dnaHash)).length;
  }, [discoveredSpecies, activePortalCode, activeFaunaRoster]);

  // Unique visited/bookmarked/discovered worlds list
  const worldsList = useMemo(() => {
    const codes = new Set<string>([activePortalCode]);
    for (const b of bookmarkedWorlds) codes.add(b.portalCode);
    for (const d of discoveredSpecies) codes.add(d.portalCode);
    return Array.from(codes).map((code) => {
      const profile = resolvePlanetProfile(code);
      const count = discoveredSpecies.filter((d) => d.portalCode === code).length;
      return {
        portalCode: code,
        displayName: customWorldNames[code] ?? profile.planetName,
        archetypeName: profile.archetype.name,
        hazardTier: profile.archetype.hazardTier,
        discoveredCount: count,
        faunaCompleted: completedPlanetFaunaBonus.includes(code),
      };
    });
  }, [
    activePortalCode,
    bookmarkedWorlds,
    discoveredSpecies,
    customWorldNames,
    completedPlanetFaunaBonus,
  ]);

  const filteredSpecies = useMemo(() => {
    if (activeTab === 'worlds') return [];
    const catMap: Record<Exclude<AtlasTab, 'worlds'>, DiscoveryCategory> = {
      fauna: 'fauna',
      flora: 'flora',
      minerals: 'mineral',
      wonders: 'wonder',
    };
    const cat = catMap[activeTab];
    const q = query.trim().toLowerCase();
    return discoveredSpecies.filter((d) => {
      if (d.category !== cat) return false;
      if (!q) return true;
      return (
        d.name.toLowerCase().includes(q) ||
        (d.customName?.toLowerCase().includes(q) ?? false) ||
        (d.niche?.toLowerCase().includes(q) ?? false) ||
        (d.yieldMaterial?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [activeTab, discoveredSpecies, query]);

  const filteredWorlds = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return worldsList;
    return worldsList.filter(
      (w) =>
        w.displayName.toLowerCase().includes(q) ||
        w.portalCode.toLowerCase().includes(q) ||
        w.archetypeName.toLowerCase().includes(q),
    );
  }, [worldsList, query]);

  const selectedSpecies: DiscoveredSpecies | null =
    activeTab !== 'worlds'
      ? filteredSpecies.find((d) => d.dnaHash === selectedHash) ?? filteredSpecies[0] ?? null
      : null;

  const bonusMult = planetDiscoveryBonusMult(completedPlanetFaunaBonus.length);
  const bonusPct = Math.round((bonusMult - 1) * 100);

  const handleCopyCode = (code: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(code).catch(() => {});
    }
    pushToast(t('notices.copiedPortal'), 'success');
  };

  return (
    <div className="space-y-4" data-testid="discovery-atlas-modal">
      {/* Planetary Fauna Progress & Permanent Bonus Bar */}
      <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-[var(--color-ink-primary)]">
            {scannedActiveFaunaCount} / {activeFaunaRoster.species.length} fauna found on this world
          </span>
          <span className="font-numeric font-semibold text-[var(--color-accent-bio)]">
            Global Atlas Bonus: +{bonusPct}%
          </span>
        </div>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-surface-base)]">
          <div
            className="h-full origin-left bg-[var(--color-accent-bio)] transition-transform duration-200"
            style={{
              transform: `scaleX(${
                activeFaunaRoster.species.length > 0
                  ? Math.min(1, scannedActiveFaunaCount / activeFaunaRoster.species.length)
                  : 0
              })`,
            }}
          />
        </div>
      </div>

      {/* 5 Offline Filter Tabs */}
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Discovery categories">
        {ATLAS_TABS.map((tab) => (
          <TactileButton
            key={tab.id}
            role="tab"
            aria-selected={activeTab === tab.id}
            variant={activeTab === tab.id ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setActiveTab(tab.id)}
          >
            <span>{t(tab.labelKey)}</span>
          </TactileButton>
        ))}
      </div>

      {/* Search Input */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-ink-muted)]" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('discovery.searchPlaceholder')}
          aria-label={t('discovery.searchPlaceholder')}
          className="w-full rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] py-2 pl-9 pr-3 text-sm text-[var(--color-ink-primary)] placeholder:text-[var(--color-ink-muted)] focus:border-[var(--color-accent-cyan)] focus:outline-none"
        />
      </div>

      {/* WORLDS TAB */}
      {activeTab === 'worlds' && (
        <div className="space-y-2.5">
          {filteredWorlds.map((w) => {
            const isEditing = editingKey === w.portalCode;
            return (
              <div
                key={w.portalCode}
                className="rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] p-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Globe className="h-4 w-4 shrink-0 text-[var(--color-accent-cyan)]" />
                      <span className="truncate font-display text-sm font-bold text-[var(--color-ink-primary)]">
                        {w.displayName}
                      </span>
                      {w.faunaCompleted && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-[var(--color-surface-base)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--color-accent-bio)]">
                          <Sparkles className="h-3 w-3" /> +5%
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 text-xs text-[var(--color-ink-secondary)]">
                      {w.archetypeName} · {w.hazardTier} · {w.discoveredCount} logged
                    </div>
                    <div className="mt-1 font-numeric text-[11px] text-[var(--color-accent-cyan)]">
                      {w.portalCode}
                    </div>
                  </div>
                </div>

                {isEditing ? (
                  <div className="mt-2.5 flex items-center gap-2">
                    <input
                      type="text"
                      maxLength={40}
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      aria-label="Custom world name"
                      className="flex-1 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-base)] px-2.5 py-1.5 text-xs text-[var(--color-ink-primary)]"
                    />
                    <TactileButton
                      variant="bio"
                      size="sm"
                      onClick={() => {
                        renameWorld(w.portalCode, draftName);
                        setEditingKey(null);
                      }}
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>{t('discovery.saveName')}</span>
                    </TactileButton>
                  </div>
                ) : (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <TactileButton
                      variant="secondary"
                      size="sm"
                      dataTip={tip('renameEntry')}
                      onClick={() => {
                        setEditingKey(w.portalCode);
                        setDraftName(w.displayName);
                      }}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>{t('discovery.rename')}</span>
                    </TactileButton>

                    <TactileButton
                      variant="secondary"
                      size="sm"
                      dataTip={tip('shareCard')}
                      onClick={() => {
                        downloadSeedPostcardPng({
                          portalCode: w.portalCode,
                          worldName: w.displayName,
                          category: 'world',
                        });
                        pushToast(t('notices.postcardReady'), 'success');
                      }}
                    >
                      <ImageIcon className="h-3.5 w-3.5" />
                      <span>{t('discovery.shareCard')}</span>
                    </TactileButton>

                    <TactileButton
                      variant="ghost"
                      size="sm"
                      dataTip={tip('copySeed')}
                      onClick={() => handleCopyCode(w.portalCode)}
                    >
                      <Copy className="h-3.5 w-3.5" />
                      <span>{t('discovery.copyCode')}</span>
                    </TactileButton>

                    {w.portalCode !== activePortalCode && (
                      <TactileButton
                        variant="primary"
                        size="sm"
                        dataTip={tip('warpHere')}
                        onClick={() => void warpToWorld(w.portalCode, w.displayName)}
                      >
                        <span>{t('universe.warpHere')}</span>
                      </TactileButton>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* SPECIES TABS (Fauna, Flora, Minerals, Wonders) */}
      {activeTab !== 'worlds' && (
        <>
          {selectedSpecies ? (
            <div className="space-y-3 rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] p-3.5">
              {/* Strict Singleton 3D Specimen Turntable (ONE mounted canvas for selected entry ONLY) */}
              <DiscoveryTurntableCanvas
                assetId={selectedSpecies.dnaHash}
                category={selectedSpecies.category}
                niche={selectedSpecies.niche}
                paletteHex={
                  selectedSpecies.paletteHex ?? ['#34d399', '#0ea5e9', '#fbbf24']
                }
                morphologySeed={selectedSpecies.morphologySeed ?? 1337}
              />

              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="font-display text-base font-bold text-[var(--color-ink-primary)]">
                    {selectedSpecies.customName ?? selectedSpecies.name}
                  </h3>
                  <p className="text-xs text-[var(--color-ink-secondary)]">
                    {selectedSpecies.niche
                      ? `${selectedSpecies.niche} · ${selectedSpecies.bioVoiceDna?.massKg ?? 0} kg · ${selectedSpecies.bioVoiceDna?.f0Hz ?? 0} Hz`
                      : selectedSpecies.yieldMaterial ?? selectedSpecies.category}
                  </p>
                  <p className="mt-0.5 font-numeric text-[11px] text-[var(--color-ink-muted)]">
                    DNA {selectedSpecies.dnaHash} · {selectedSpecies.portalCode}
                  </p>
                </div>
              </div>

              <div
                data-testid="atlas-species-field-note"
                className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] px-3 py-2 text-xs"
              >
                <div className="font-semibold text-[var(--color-accent-cyan)]">
                  {t('discovery.fieldNoteHeading')}
                </div>
                <p className="mt-0.5 leading-relaxed text-[var(--color-ink-secondary)]">
                  {buildSpeciesFieldNote({
                    name: selectedSpecies.customName ?? selectedSpecies.name,
                    category: selectedSpecies.category,
                    niche: selectedSpecies.niche,
                    massKg: selectedSpecies.bioVoiceDna?.massKg,
                    yieldMaterial: selectedSpecies.yieldMaterial,
                    biomeName: resolvePlanetProfile(selectedSpecies.portalCode).archetype.name,
                  })}
                </p>
              </div>

              {editingKey === selectedSpecies.dnaHash ? (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={40}
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    aria-label="Custom species name"
                    className="flex-1 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-base)] px-2.5 py-1.5 text-xs text-[var(--color-ink-primary)]"
                  />
                  <TactileButton
                    variant="bio"
                    size="sm"
                    onClick={() => {
                      renameSpecies(selectedSpecies.dnaHash, draftName);
                      setEditingKey(null);
                    }}
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>{t('discovery.saveName')}</span>
                  </TactileButton>
                </div>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {selectedSpecies.bioVoiceDna && (
                    <TactileButton
                      variant="primary"
                      size="sm"
                      dataTip={tip('playCall')}
                      onClick={() =>
                        void playSpeciesCall(selectedSpecies.bioVoiceDna!, {
                          distanceMeters: 8,
                          priority: 'user',
                        })
                      }
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                      <span>{t('discovery.playCall')}</span>
                    </TactileButton>
                  )}

                  <TactileButton
                    variant="secondary"
                    size="sm"
                    dataTip={tip('renameEntry')}
                    onClick={() => {
                      setEditingKey(selectedSpecies.dnaHash);
                      setDraftName(selectedSpecies.customName ?? selectedSpecies.name);
                    }}
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>{t('discovery.rename')}</span>
                  </TactileButton>

                  <TactileButton
                    variant="secondary"
                    size="sm"
                    dataTip={tip('shareCard')}
                    onClick={() => {
                      downloadSeedPostcardPng({
                        portalCode: selectedSpecies.portalCode,
                        worldName: customWorldNames[selectedSpecies.portalCode],
                        speciesName: selectedSpecies.customName ?? selectedSpecies.name,
                        category: selectedSpecies.category,
                        niche: selectedSpecies.niche,
                        massKg: selectedSpecies.bioVoiceDna?.massKg,
                        yieldMaterial: selectedSpecies.yieldMaterial,
                        paletteHex: selectedSpecies.paletteHex,
                      });
                      pushToast(t('notices.postcardReady'), 'success');
                    }}
                  >
                    <ImageIcon className="h-3.5 w-3.5" />
                    <span>{t('discovery.shareCard')}</span>
                  </TactileButton>

                  <TactileButton
                    variant="ghost"
                    size="sm"
                    dataTip={tip('copySeed')}
                    onClick={() => handleCopyCode(selectedSpecies.portalCode)}
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>{t('discovery.copyCode')}</span>
                  </TactileButton>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-6 text-center text-xs text-[var(--color-ink-secondary)]">
              {t('discovery.emptyTab')}
            </div>
          )}

          {/* Compact Offline Catalog Grid (strictly zero WebGL canvases per card) */}
          {filteredSpecies.length > 0 && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {filteredSpecies.map((sp) => {
                const isSelected = selectedSpecies?.dnaHash === sp.dnaHash;
                return (
                  <button
                    key={sp.dnaHash}
                    type="button"
                    onClick={() => {
                      setSelectedHash(sp.dnaHash);
                      setEditingKey(null);
                    }}
                    className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 text-left transition-colors ${
                      isSelected
                        ? 'border-[var(--color-accent-cyan)] bg-[var(--color-surface-elevated)]'
                        : 'border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] hover:border-[var(--color-border-strong)]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-[var(--color-ink-primary)]">
                        {sp.customName ?? sp.name}
                      </div>
                      <div className="truncate text-[11px] text-[var(--color-ink-muted)]">
                        {sp.niche ?? sp.yieldMaterial ?? sp.category}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {(sp.paletteHex ?? ['#34d399', '#38bdf8', '#fbbf24']).map((hex, i) => (
                        <span
                          key={i}
                          className="h-3 w-3 rounded-full border border-white/25"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
