import { useEffect, useState } from 'react';
import {
  Bookmark,
  Check,
  ExternalLink,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  capacitorDownloadBridge,
  type FederatedSearchItem,
  runFederatedSearch,
} from '../../services/federatedSearch';
import { useI18n } from '../../services/i18n';
import { useSimStore } from '../../store/useSimStore';
import type { SearchProviderId } from '../../types/simContract';
import { TactileButton } from '../TactileButton';

const PROVIDERS: { id: SearchProviderId | 'all'; labelKey?: string; label?: string }[] = [
  { id: 'all', labelKey: 'search.allProviders' },
  { id: 'atlas', label: 'Starter Atlas' },
  { id: 'iconify', label: 'Iconify' },
  { id: 'polyhaven', label: 'Poly Haven' },
  { id: 'ambientcg', label: 'ambientCG' },
  { id: 'fontsource', label: 'Fontsource' },
  { id: 'openverse', label: 'Openverse' },
  { id: 'sketchfab', label: 'Sketchfab' },
  { id: 'icosa', label: 'Icosa' },
];

export function FederatedSearchDrawer() {
  const { t, tip } = useI18n();
  const searchBookmarks = useSimStore((s) => s.meta.searchBookmarks);
  const toggleSearchBookmark = useSimStore((s) => s.meta.toggleSearchBookmark);
  const pushToast = useSimStore((s) => s.ui.pushToast);

  const [viewMode, setViewMode] = useState<'results' | 'bookmarks'>('results');
  const [query, setQuery] = useState('');
  const [provider, setProvider] = useState<SearchProviderId | 'all'>('all');
  const [allowAmber, setAllowAmber] = useState(false);
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<FederatedSearchItem[]>([]);
  const [statusMessage, setStatusMessage] = useState<string>('');

  const executeSearch = async (explicitSubmit: boolean) => {
    setLoading(true);
    try {
      const res = await runFederatedSearch({
        query,
        provider,
        allowUnverifiedAmber: allowAmber,
        explicitSubmit,
      });
      setItems(res.items);
      setStatusMessage(res.statusMessage);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void executeSearch(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provider, allowAmber]);

  const bookmarkedIds = new Set(searchBookmarks.map((b) => b.id));

  const handleDownloadAction = async (item: FederatedSearchItem) => {
    if (item.provider === 'ambientcg' && !capacitorDownloadBridge.isNativeCapable()) {
      const stub = await capacitorDownloadBridge.enqueueNativeZipTransfer(
        item.downloadUrl,
        `${item.id}.zip`,
      );
      pushToast(stub.note, 'neutral');
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Mode & Green License Filter */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <TactileButton
            variant={viewMode === 'results' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setViewMode('results')}
          >
            <Search className="h-3.5 w-3.5" />
            <span>Discover</span>
          </TactileButton>
          <TactileButton
            variant={viewMode === 'bookmarks' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setViewMode('bookmarks')}
          >
            <Bookmark className="h-3.5 w-3.5" />
            <span>{t('search.savedBookmarks')} ({searchBookmarks.length})</span>
          </TactileButton>
        </div>

        <TactileButton
          variant={allowAmber ? 'secondary' : 'bio'}
          size="sm"
          role="switch"
          aria-checked={!allowAmber}
          data-testid="search-license-filter-btn"
          dataTip="Keep strictly verified commercial CC0 and CC BY assets"
          onClick={() => setAllowAmber((v) => !v)}
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>{allowAmber ? 'Green + Amber' : t('search.greenOnly')}</span>
        </TactileButton>
      </div>

      {viewMode === 'results' ? (
        <>
          {/* Explicit Submit Form (Protects Openverse API Rate Quota) */}
          <form
            className="flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void executeSearch(true);
            }}
          >
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('search.placeholder')}
              data-testid="federated-search-input"
              aria-label={t('search.placeholder')}
              className="min-w-[180px] flex-1 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] px-3 py-2 text-xs text-[var(--color-ink-primary)] placeholder:text-[var(--color-ink-muted)]"
            />
            <TactileButton
              type="submit"
              variant="primary"
              size="sm"
              disabled={loading}
              data-testid="federated-search-submit"
              dataTip={tip('searchTab')}
            >
              <Search className="h-3.5 w-3.5" />
              <span>{loading ? 'Searching…' : t('search.submitBtn')}</span>
            </TactileButton>
          </form>

          {/* Provider Chips */}
          <div className="flex flex-wrap gap-1.5">
            {PROVIDERS.map((p) => (
              <TactileButton
                key={p.id}
                variant={provider === p.id ? 'orbital' : 'ghost'}
                size="sm"
                className="min-h-[34px] px-2.5 text-[11px]"
                data-testid={`search-provider-${p.id}`}
                onClick={() => setProvider(p.id)}
              >
                {p.labelKey ? t(p.labelKey) : p.label}
              </TactileButton>
            ))}
          </div>

          <div className="flex items-center justify-between text-[11px] text-[var(--color-ink-secondary)]">
            <span>{statusMessage || t('search.emptyState')}</span>
            <span>No NC / ND / SA / Editorial results shown</span>
          </div>

          {/* Results Grid */}
          <div className="space-y-2" data-testid="federated-search-results">
            {items.length === 0 ? (
              <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-4 text-center text-xs text-[var(--color-ink-muted)]">
                {t('search.emptyState')}
              </div>
            ) : (
              items.map((item) => {
                const isSaved = bookmarkedIds.has(item.id);
                const previewSrc = item.sanitizedPreviewSvg
                  ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(item.sanitizedPreviewSvg)}`
                  : item.previewUrl;

                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-panel)]">
                        {previewSrc ? (
                          <img
                            src={previewSrc}
                            alt={item.title}
                            className="h-full w-full object-contain p-1"
                            loading="lazy"
                          />
                        ) : (
                          <Sparkles className="h-4 w-4 text-[var(--color-accent-cyan)]" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-[var(--color-ink-primary)]">
                          {item.title}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--color-ink-secondary)]">
                          <span className="rounded bg-[var(--color-surface-panel)] px-1.5 py-0.5 font-medium text-[var(--color-accent-bio)]">
                            {item.licenseLabel}
                          </span>
                          <span>{item.provider}</span>
                          <span>· {item.author}</span>
                        </div>
                        {(item.attributionNotice || item.licenseUrl) && (
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[10px] text-[var(--color-ink-muted)]">
                            {item.attributionNotice && <span>{item.attributionNotice}</span>}
                            {item.licenseUrl && (
                              <a
                                href={item.licenseUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="underline hover:text-[var(--color-ink-primary)]"
                              >
                                License link
                              </a>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <TactileButton
                        variant={isSaved ? 'bio' : 'secondary'}
                        size="icon"
                        className="min-h-[38px] min-w-[38px]"
                        aria-label={isSaved ? 'Remove bookmark' : 'Bookmark asset'}
                        dataTip={isSaved ? 'Saved to bookmarks' : 'Save bookmark'}
                        onClick={() =>
                          toggleSearchBookmark({
                            id: item.id,
                            provider: item.provider,
                            title: item.title,
                            assetClass: item.assetClass,
                            licenseLabel: item.licenseLabel,
                            legalTrust: item.legalTrust,
                            previewUrl: item.previewUrl,
                            downloadUrl: item.downloadUrl,
                            sourceUrl: item.sourceUrl,
                            savedAt: Date.now(),
                          })
                        }
                      >
                        {isSaved ? <Check className="h-3.5 w-3.5" /> : <Bookmark className="h-3.5 w-3.5" />}
                      </TactileButton>

                      <a
                        href={item.downloadUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => void handleDownloadAction(item)}
                        data-tip="Open source or download externally"
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-[var(--radius-keycap)] border border-[var(--color-border-strong)] bg-[var(--color-keycap-neutral)] px-2.5 text-[11px] font-semibold text-[var(--color-ink-primary)] hover:bg-[var(--color-surface-hover)]"
                      >
                        <ExternalLink className="h-3 w-3" />
                        <span>Get</span>
                      </a>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </>
      ) : (
        <div className="space-y-2">
          {searchBookmarks.length === 0 ? (
            <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-4 text-center text-xs text-[var(--color-ink-muted)]">
              No saved bookmarks yet.
            </div>
          ) : (
            searchBookmarks.map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3"
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-[var(--color-ink-primary)]">
                    {b.title}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[var(--color-ink-secondary)]">
                    {b.provider} · {b.licenseLabel}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <a
                    href={b.downloadUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-[var(--radius-keycap)] border border-[var(--color-border-strong)] bg-[var(--color-keycap-neutral)] px-2.5 text-[11px] font-semibold text-[var(--color-ink-primary)]"
                  >
                    <ExternalLink className="h-3 w-3" />
                    <span>Open</span>
                  </a>
                  <TactileButton
                    variant="ghost"
                    size="sm"
                    className="min-h-[36px] px-2 text-[11px]"
                    onClick={() => toggleSearchBookmark(b)}
                  >
                    Remove
                  </TactileButton>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
