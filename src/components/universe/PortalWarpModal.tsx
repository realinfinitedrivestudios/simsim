import { useMemo, useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  Compass,
  Copy,
  Dices,
  MapPin,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { MICROCOPY } from '../../data/microcopy';
import { useSimStore } from '../../store/useSimStore';
import { resolvePlanetProfile } from '../../universe/archetypes';
import { createSeededRng } from '../../universe/prng';
import {
  decodePortalCode,
  generateRandomPortalCode,
  normalizePortalInput,
  portalCodeToGlyphIndices,
} from '../../universe/seedEngine';
import { TactileButton } from '../TactileButton';

/**
 * Deterministic 16-symbol geometric SVG portal glyph renderer.
 */
function PortalGlyph({ index }: { index: number }) {
  const glyph = index & 0xf;
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5 text-[var(--color-accent-cyan)]"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {glyph % 4 === 0 && <polygon points="12,3 20,12 12,21 4,12" />}
      {glyph % 4 === 1 && <circle cx="12" cy="12" r="7" />}
      {glyph % 4 === 2 && <polygon points="12,3 21,19 3,19" />}
      {glyph % 4 === 3 && <rect x="5" y="5" width="14" height="14" rx="2" />}
      {glyph >= 8 && <circle cx="12" cy="12" r="2.2" fill="currentColor" />}
      {glyph >= 4 && glyph < 12 && <line x1="6" y1="12" x2="18" y2="12" />}
      {glyph % 2 === 1 && <line x1="12" y1="5" x2="12" y2="19" />}
    </svg>
  );
}

export function PortalWarpModal() {
  const activePortalCode = useSimStore((s) => s.world.activePortalCode);
  const bookmarkedWorlds = useSimStore((s) => s.world.bookmarkedWorlds);
  const buildings = useSimStore((s) => s.world.buildings);
  const warpToWorld = useSimStore((s) => s.world.warpToWorld);
  const toggleBookmarkWorld = useSimStore((s) => s.world.toggleBookmarkWorld);
  const pushToast = useSimStore((s) => s.ui.pushToast);

  const [inputCode, setInputCode] = useState<string>(activePortalCode);
  const [rollCount, setRollCount] = useState<number>(1);

  const decoded = useMemo(() => decodePortalCode(inputCode), [inputCode]);
  const previewProfile = useMemo(
    () => (decoded.ok ? resolvePlanetProfile(decoded.canonicalCode) : null),
    [decoded],
  );
  const glyphs = useMemo(
    () => (decoded.ok ? portalCodeToGlyphIndices(decoded.canonicalCode) : []),
    [decoded],
  );

  const activeProfile = useMemo(() => resolvePlanetProfile(activePortalCode), [activePortalCode]);
  const isCurrentBookmarked = bookmarkedWorlds.some((b) => b.portalCode === activePortalCode);

  const colonizedWorlds = useMemo(() => {
    const counts = new Map<string, number>();
    for (const b of buildings) {
      counts.set(b.worldCode, (counts.get(b.worldCode) ?? 0) + 1);
    }
    return Array.from(counts.entries()).map(([code, count]) => ({
      code,
      count,
      profile: resolvePlanetProfile(code),
    }));
  }, [buildings]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activePortalCode);
      pushToast(MICROCOPY.notices.copiedPortal, 'success');
    } catch {
      pushToast(activePortalCode, 'neutral');
    }
  };

  const handleRandom = () => {
    const nextRoll = rollCount + 1;
    setRollCount(nextRoll);
    const randomCode = generateRandomPortalCode(createSeededRng(`portal-roll-${Date.now()}-${nextRoll}`));
    setInputCode(randomCode);
  };

  return (
    <div className="space-y-4" data-testid="portal-warp-modal">
      {/* Portal Code Entry */}
      <div className="space-y-2.5 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] p-3.5">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="portal-code-input"
            className="text-xs font-semibold uppercase tracking-wide text-[var(--color-ink-secondary)]"
          >
            {MICROCOPY.title.seedLabel}
          </label>
          <span
            className={
              decoded.ok
                ? 'inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-accent-bio)]'
                : 'inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-accent-danger)]'
            }
          >
            {decoded.ok ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <ShieldAlert className="h-3.5 w-3.5" />
            )}
            {decoded.ok ? MICROCOPY.universe.checksumValid : MICROCOPY.universe.checksumInvalid}
          </span>
        </div>

        <input
          id="portal-code-input"
          data-testid="portal-code-input"
          type="text"
          value={inputCode}
          onChange={(e) => setInputCode(e.target.value.toUpperCase())}
          onBlur={() => {
            const norm = normalizePortalInput(inputCode);
            if (norm.length === 20) {
              setInputCode(
                `SIM-${norm.slice(0, 4)}-${norm.slice(4, 8)}-${norm.slice(8, 12)}-${norm.slice(12, 16)}-${norm.slice(16, 20)}`,
              );
            }
          }}
          placeholder={MICROCOPY.universe.portalInputPlaceholder}
          className="w-full rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-base)] px-3.5 py-2.5 font-numeric text-sm font-semibold tracking-wider text-[var(--color-ink-primary)] outline-none focus:border-[var(--color-accent-solar)]"
        />

        {/* 20-Glyph Portal Sequence */}
        {glyphs.length === 20 && (
          <div className="space-y-1">
            <div className="text-[10px] uppercase tracking-wider text-[var(--color-ink-muted)]">
              {MICROCOPY.universe.glyphStripLabel}
            </div>
            <div className="grid grid-cols-10 gap-1 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-2">
              {glyphs.map((g, idx) => (
                <div key={idx} className="flex items-center justify-center">
                  <PortalGlyph index={g} />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Decoded Destination Preview */}
        {previewProfile && (
          <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-[var(--color-ink-primary)]">
                {previewProfile.planetName}
              </span>
              <span className="rounded-md bg-[var(--color-surface-elevated)] px-2 py-0.5 font-medium text-[var(--color-accent-bio)]">
                {previewProfile.archetype.name}
              </span>
            </div>
            <div className="mt-1.5 flex items-center gap-1.5 text-[var(--color-ink-secondary)]">
              <Sparkles className="h-3.5 w-3.5 text-[var(--color-accent-solar)]" />
              <span>{previewProfile.archetype.ruleSummary}</span>
            </div>
          </div>
        )}

        {/* Primary Action Row */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <TactileButton
            variant="primary"
            size="sm"
            disabled={!decoded.ok || decoded.canonicalCode === activePortalCode}
            dataTip={MICROCOPY.tooltips.warpHere}
            onClick={() => {
              if (decoded.ok) {
                void warpToWorld(decoded.canonicalCode);
              }
            }}
          >
            <Compass className="h-3.5 w-3.5" />
            <span>{MICROCOPY.universe.warpHere}</span>
          </TactileButton>

          <TactileButton
            variant="secondary"
            size="sm"
            dataTip={MICROCOPY.tooltips.rollSeed}
            onClick={handleRandom}
          >
            <Dices className="h-3.5 w-3.5" />
            <span>{MICROCOPY.universe.randomWorld}</span>
          </TactileButton>

          <TactileButton
            variant="ghost"
            size="sm"
            dataTip={MICROCOPY.tooltips.copySeed}
            onClick={() => void handleCopy()}
          >
            <Copy className="h-3.5 w-3.5" />
            <span>{MICROCOPY.universe.copySeed}</span>
          </TactileButton>

          <TactileButton
            variant={isCurrentBookmarked ? 'bio' : 'ghost'}
            size="sm"
            dataTip={MICROCOPY.tooltips.bookmarkWorld}
            onClick={() =>
              toggleBookmarkWorld(
                activePortalCode,
                activeProfile.planetName,
                activeProfile.archetype.id,
              )
            }
          >
            <Bookmark className="h-3.5 w-3.5" />
            <span>
              {isCurrentBookmarked
                ? MICROCOPY.universe.removeBookmark
                : MICROCOPY.universe.bookmarkWorld}
            </span>
          </TactileButton>
        </div>
      </div>

      {/* Colonized Outposts Quick-Jump */}
      <div className="space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--color-ink-secondary)]">
          {MICROCOPY.universe.colonizedHeader}
        </h3>
        <div className="space-y-1.5">
          {colonizedWorlds.map(({ code, count, profile }) => (
            <div
              key={code}
              className="flex items-center justify-between gap-2 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] px-3 py-2"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-sm font-semibold text-[var(--color-ink-primary)]">
                  <MapPin className="h-3.5 w-3.5 text-[var(--color-accent-solar)]" />
                  <span className="truncate">{profile.planetName}</span>
                  <span className="font-numeric text-xs text-[var(--color-ink-muted)]">
                    ({count} modules)
                  </span>
                </div>
                <div className="truncate font-numeric text-[11px] text-[var(--color-ink-muted)]">
                  {code}
                </div>
              </div>
              <TactileButton
                variant={code === activePortalCode ? 'secondary' : 'primary'}
                size="sm"
                disabled={code === activePortalCode}
                onClick={() => void warpToWorld(code, profile.planetName)}
              >
                <span>
                  {code === activePortalCode
                    ? MICROCOPY.universe.currentWorld
                    : MICROCOPY.universe.warpHere}
                </span>
              </TactileButton>
            </div>
          ))}
        </div>
      </div>

      {/* Bookmarked Worlds */}
      {bookmarkedWorlds.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--color-ink-secondary)]">
            {MICROCOPY.universe.bookmarkedHeader}
          </h3>
          <div className="space-y-1.5">
            {bookmarkedWorlds.map((bm) => (
              <div
                key={bm.portalCode}
                className="flex items-center justify-between gap-2 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] px-3 py-2"
              >
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-[var(--color-ink-primary)]">
                    {bm.label}
                  </div>
                  <div className="truncate font-numeric text-[11px] text-[var(--color-ink-muted)]">
                    {bm.portalCode}
                  </div>
                </div>
                <TactileButton
                  variant={bm.portalCode === activePortalCode ? 'secondary' : 'primary'}
                  size="sm"
                  disabled={bm.portalCode === activePortalCode}
                  onClick={() => void warpToWorld(bm.portalCode, bm.label)}
                >
                  <span>
                    {bm.portalCode === activePortalCode
                      ? MICROCOPY.universe.currentWorld
                      : MICROCOPY.universe.warpHere}
                  </span>
                </TactileButton>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
