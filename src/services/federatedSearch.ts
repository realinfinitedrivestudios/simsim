import type {
  AssetClass,
  LegalTrust,
  SearchProviderId,
} from '../types/simContract';
import { sanitizeSvgMarkup } from './contentDnaEngine';
import { checkLate2026RedList } from './licenseFirewall';
import { readApiCache, writeApiCache } from './localAssetVault';
import { downloadExternalAssetNative, isNativeAndroid } from './nativeBridge';

export interface FederatedSearchItem {
  id: string;
  provider: SearchProviderId;
  title: string;
  author: string;
  assetClass: AssetClass;
  licenseLabel: string;
  licenseUrl?: string;
  attributionNotice?: string;
  legalTrust: LegalTrust;
  previewUrl: string;
  sanitizedPreviewSvg?: string;
  downloadUrl: string;
  sourceUrl: string;
  isExternalDeepLink?: boolean;
  tags: string[];
}

export interface SearchFilterOptions {
  query: string;
  provider: SearchProviderId | 'all';
  allowUnverifiedAmber: boolean;
  explicitSubmit?: boolean;
}

const RESTRICTED_LICENSE_REGEX =
  /\b(nc|nd|sa|non[-\s]?commercial|no[-\s]?deriv|sharealike|editorial|proprietary|all\s+rights\s+reserved)\b/i;

const GREEN_LICENSE_REGEX =
  /\b(cc0|cc[-\s]?by(\s*4\.0|\s*3\.0)?|sil\s+ofl|ofl|mit|apache[-\s]?2\.0|public\s+domain|royalty[-\s]?free\s+cc0)\b/i;

// Client-side Openverse rolling quota tracker (20 req/min, 200 req/day)
const openverseMinuteHits: number[] = [];
const openverseDayHits: number[] = [];

export function canCallOpenverseApi(nowMs = Date.now()): { ok: boolean; reason?: string } {
  while (openverseMinuteHits.length > 0 && nowMs - openverseMinuteHits[0]! > 60_000) {
    openverseMinuteHits.shift();
  }
  while (openverseDayHits.length > 0 && nowMs - openverseDayHits[0]! > 86_400_000) {
    openverseDayHits.shift();
  }
  if (openverseMinuteHits.length >= 20) {
    return { ok: false, reason: 'Openverse rate guard: max 20 searches/min reached' };
  }
  if (openverseDayHits.length >= 200) {
    return { ok: false, reason: 'Openverse daily quota (200/day) reached — using local cache' };
  }
  return { ok: true };
}

function recordOpenverseHit(nowMs = Date.now()): void {
  openverseMinuteHits.push(nowMs);
  openverseDayHits.push(nowMs);
}

/**
 * Android 16 Capacitor 8 native transfer stub for CORS-restricted Web libraries (ambientCG).
 */
export interface NativeDownloadBridgeStub {
  isNativeCapable: () => boolean;
  enqueueNativeZipTransfer: (url: string, fileName: string) => Promise<{ queued: boolean; note: string }>;
}

export const capacitorDownloadBridge: NativeDownloadBridgeStub = {
  isNativeCapable: () => isNativeAndroid(),
  enqueueNativeZipTransfer: async (url, fileName) => {
    const res = await downloadExternalAssetNative(url, fileName);
    return {
      queued: res.queued,
      note: res.note,
    };
  },
};

async function fetchJsonWithTimeout<T>(url: string, init?: RequestInit, timeoutMs = 8000): Promise<T> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...init,
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(id);
  }
}

async function fetchTextWithTimeout(url: string, timeoutMs = 8000): Promise<string> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(id);
  }
}

export function isLicenseAllowed(
  licenseLabel: string,
  legalTrust: LegalTrust,
  allowUnverifiedAmber: boolean,
  sourceUrl = '',
): boolean {
  if (legalTrust === 'red_flag_blocked') return false;
  if (RESTRICTED_LICENSE_REGEX.test(licenseLabel)) return false;
  const red = checkLate2026RedList({
    tier: 'tier2_user_export',
    license: licenseLabel,
    sourceUrl,
  });
  if (red.blocked) return false;
  if (legalTrust === 'verified_green' || legalTrust === 'attested_proof') return true;
  if (allowUnverifiedAmber && GREEN_LICENSE_REGEX.test(licenseLabel)) return true;
  return allowUnverifiedAmber;
}

const OFFLINE_STARTER_ATLAS: FederatedSearchItem[] = [
  {
    id: 'atlas-cc0-rover',
    provider: 'atlas',
    title: 'Orbital Survey Beacon (CC0 Mesh)',
    author: 'Kenney / Poly Haven Reference',
    assetClass: 'model3d',
    licenseLabel: 'CC0 1.0',
    attributionNotice: 'Bundled Starter Reference',
    legalTrust: 'verified_green',
    previewUrl: '',
    downloadUrl: 'https://polyhaven.com/models',
    sourceUrl: 'https://polyhaven.com/models',
    isExternalDeepLink: true,
    tags: ['beacon', 'scifi', 'mesh', '3d'],
  },
  {
    id: 'atlas-cc0-regolith-pbr',
    provider: 'atlas',
    title: 'Basalt Regolith PBR Material (CC0)',
    author: 'Poly Haven Archive',
    assetClass: 'texture',
    licenseLabel: 'CC0 1.0',
    attributionNotice: 'Powered by Poly Haven',
    legalTrust: 'verified_green',
    previewUrl: '',
    downloadUrl: 'https://polyhaven.com/textures',
    sourceUrl: 'https://polyhaven.com/textures',
    isExternalDeepLink: true,
    tags: ['terrain', 'rock', 'basalt', 'texture', 'pbr'],
  },
  {
    id: 'atlas-ofl-space-grotesk',
    provider: 'atlas',
    title: 'Space Grotesk Variable Display Font',
    author: 'Florian Karsten',
    assetClass: 'font',
    licenseLabel: 'SIL OFL 1.1',
    attributionNotice: 'Fontsource Directory',
    legalTrust: 'verified_green',
    previewUrl: '',
    downloadUrl: 'https://fontsource.org/fonts/space-grotesk',
    sourceUrl: 'https://fontsource.org/fonts/space-grotesk',
    isExternalDeepLink: true,
    tags: ['font', 'ui', 'hud', 'typography'],
  },
  {
    id: 'atlas-mit-lucide-icons',
    provider: 'atlas',
    title: 'Solar Telemetry Vector Glyph Pack',
    author: 'Iconify Open Icons',
    assetClass: 'svg',
    licenseLabel: 'MIT',
    attributionNotice: 'Iconify API',
    legalTrust: 'verified_green',
    previewUrl: '',
    sanitizedPreviewSvg: sanitizeSvgMarkup(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" stroke-width="2"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M4.93 4.93l2.12 2.12M16.95 16.95l2.12 2.12"/></svg>',
    ),
    downloadUrl: 'https://icon-sets.iconify.design/',
    sourceUrl: 'https://icon-sets.iconify.design/',
    isExternalDeepLink: true,
    tags: ['svg', 'icon', 'solar', 'vector'],
  },
];

async function searchIconify(query: string): Promise<FederatedSearchItem[]> {
  const cleanQ = query.trim() || 'planet';
  const cacheKey = `iconify:${cleanQ.toLowerCase()}`;
  const cached = await readApiCache<FederatedSearchItem[]>(cacheKey);
  if (cached) return cached;

  try {
    const json = await fetchJsonWithTimeout<{ icons?: string[] }>(
      `https://api.iconify.design/search?query=${encodeURIComponent(cleanQ)}&limit=12`,
    );
    const icons = (json.icons ?? []).slice(0, 8);
    const items: FederatedSearchItem[] = await Promise.all(
      icons.map(async (iconName) => {
        const [prefix = 'mdi', name = 'star'] = iconName.split(':');
        let sanitizedSvg: string | undefined;
        try {
          const rawSvg = await fetchTextWithTimeout(
            `https://api.iconify.design/${encodeURIComponent(prefix)}/${encodeURIComponent(name)}.svg`,
            4500,
          );
          sanitizedSvg = sanitizeSvgMarkup(rawSvg);
        } catch {
          // Optional inline SVG preview
        }
        return {
          id: `iconify-${iconName}`,
          provider: 'iconify' as const,
          title: `${name} (${prefix})`,
          author: `Iconify / ${prefix}`,
          assetClass: 'svg' as const,
          licenseLabel: 'MIT / Apache-2.0',
          attributionNotice: 'Iconify Public API',
          legalTrust: 'verified_green' as const,
          previewUrl: `https://api.iconify.design/${encodeURIComponent(prefix)}/${encodeURIComponent(name)}.svg`,
          sanitizedPreviewSvg: sanitizedSvg,
          downloadUrl: `https://api.iconify.design/${encodeURIComponent(prefix)}/${encodeURIComponent(name)}.svg`,
          sourceUrl: `https://icon-sets.iconify.design/${encodeURIComponent(prefix)}/${encodeURIComponent(name)}/`,
          tags: [prefix, name, 'svg', 'icon'],
        };
      }),
    );
    await writeApiCache(cacheKey, 'iconify', items, 60 * 60 * 1000);
    return items;
  } catch {
    return [];
  }
}

interface FontsourceEntry {
  id: string;
  family: string;
  category?: string;
  license?: string;
}

async function searchFontsource(query: string): Promise<FederatedSearchItem[]> {
  const cacheKey = 'fontsource:full-directory-v1';
  let list = await readApiCache<FontsourceEntry[]>(cacheKey);
  if (!list) {
    try {
      list = await fetchJsonWithTimeout<FontsourceEntry[]>('https://api.fontsource.org/v1/fonts');
      await writeApiCache(cacheKey, 'fontsource', list, 7 * 86_400_000);
    } catch {
      return [];
    }
  }
  const q = query.trim().toLowerCase();
  return list
    .filter((f) => !q || f.family.toLowerCase().includes(q) || (f.category ?? '').toLowerCase().includes(q))
    .slice(0, 12)
    .map((f) => ({
      id: `fontsource-${f.id}`,
      provider: 'fontsource' as const,
      title: f.family,
      author: 'Fontsource Directory',
      assetClass: 'font' as const,
      licenseLabel: f.license || 'SIL OFL 1.1',
      attributionNotice: 'Fontsource CDN',
      legalTrust: 'verified_green' as const,
      previewUrl: '',
      downloadUrl: `https://fontsource.org/fonts/${f.id}`,
      sourceUrl: `https://fontsource.org/fonts/${f.id}`,
      isExternalDeepLink: true,
      tags: ['font', f.category ?? 'sans-serif'],
    }));
}

interface PolyHavenAsset {
  name?: string;
  type?: number;
  categories?: string[];
  tags?: string[];
  authors?: Record<string, string>;
}

async function searchPolyHaven(query: string): Promise<FederatedSearchItem[]> {
  const cacheKey = 'polyhaven:assets-all-v1';
  let catalog = await readApiCache<Record<string, PolyHavenAsset>>(cacheKey);
  if (!catalog) {
    try {
      // Strictly omit forbidden browser User-Agent header; pass origin referrerPolicy cleanly
      catalog = await fetchJsonWithTimeout<Record<string, PolyHavenAsset>>(
        'https://api.polyhaven.com/assets?t=all',
        { referrerPolicy: 'origin' },
      );
      await writeApiCache(cacheKey, 'polyhaven', catalog, 24 * 60 * 60 * 1000);
    } catch {
      return [];
    }
  }

  const q = query.trim().toLowerCase();
  const out: FederatedSearchItem[] = [];
  for (const [slug, meta] of Object.entries(catalog)) {
    const title = meta.name || slug;
    const tags = [...(meta.categories ?? []), ...(meta.tags ?? [])];
    if (
      q &&
      !title.toLowerCase().includes(q) &&
      !slug.toLowerCase().includes(q) &&
      !tags.some((t) => t.toLowerCase().includes(q))
    ) {
      continue;
    }
    const assetClass: AssetClass = meta.type === 2 ? 'model3d' : 'texture';
    out.push({
      id: `polyhaven-${slug}`,
      provider: 'polyhaven',
      title,
      author: Object.keys(meta.authors ?? {}).join(', ') || 'Poly Haven',
      assetClass,
      licenseLabel: 'CC0 1.0',
      licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
      attributionNotice: 'Powered by Poly Haven',
      legalTrust: 'verified_green',
      previewUrl: `https://cdn.polyhaven.com/asset_img/thumbs/${encodeURIComponent(slug)}.png?height=180`,
      downloadUrl: `https://polyhaven.com/a/${encodeURIComponent(slug)}`,
      sourceUrl: `https://polyhaven.com/a/${encodeURIComponent(slug)}`,
      isExternalDeepLink: true,
      tags: tags.slice(0, 6),
    });
    if (out.length >= 12) break;
  }
  return out;
}

function buildAmbientCgDeepLink(query: string): FederatedSearchItem[] {
  const q = query.trim() || 'scifi metal';
  return [
    {
      id: `ambientcg-deeplink-${encodeURIComponent(q)}`,
      provider: 'ambientcg',
      title: `ambientCG CC0 Search: "${q}"`,
      author: 'ambientCG PBR Library',
      assetClass: 'texture',
      licenseLabel: 'CC0 1.0',
      licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
      attributionNotice: 'Open in browser (Web CORS safe) · Drop ZIP/PNG into Vault',
      legalTrust: 'verified_green',
      previewUrl: '',
      downloadUrl: `https://ambientcg.com/list?q=${encodeURIComponent(q)}`,
      sourceUrl: `https://ambientcg.com/list?q=${encodeURIComponent(q)}`,
      isExternalDeepLink: true,
      tags: ['pbr', 'cc0', 'texture'],
    },
  ];
}

async function searchOpenverse(query: string, explicitSubmit: boolean): Promise<FederatedSearchItem[]> {
  const q = query.trim();
  if (!q) return [];
  const cacheKey = `openverse:comm:${q.toLowerCase()}`;
  const cached = await readApiCache<FederatedSearchItem[]>(cacheKey);
  if (cached) return cached;

  if (!explicitSubmit) {
    return [];
  }

  const quota = canCallOpenverseApi();
  if (!quota.ok) {
    return [];
  }
  recordOpenverseHit();

  try {
    const json = await fetchJsonWithTimeout<{
      results?: {
        id: string;
        title?: string;
        creator?: string;
        license?: string;
        license_version?: string;
        license_url?: string;
        thumbnail?: string;
        url?: string;
        foreign_landing_url?: string;
      }[];
    }>(
      `https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&page_size=20&license_type=commercial`,
    );

    const items: FederatedSearchItem[] = [];
    for (const r of json.results ?? []) {
      const licStr = `CC ${(r.license ?? 'BY').toUpperCase()} ${r.license_version ?? ''}`.trim();
      if (RESTRICTED_LICENSE_REGEX.test(licStr)) continue;
      const isGreen = GREEN_LICENSE_REGEX.test(licStr);
      items.push({
        id: `openverse-${r.id}`,
        provider: 'openverse',
        title: r.title || 'Openverse Image',
        author: r.creator || 'Openverse Creator',
        assetClass: 'image',
        licenseLabel: licStr,
        licenseUrl: r.license_url,
        attributionNotice: 'Powered by Openverse',
        legalTrust: isGreen ? 'verified_green' : 'unverified_amber',
        previewUrl: r.thumbnail || r.url || '',
        downloadUrl: r.url || r.foreign_landing_url || '',
        sourceUrl: r.foreign_landing_url || r.url || '',
        tags: ['image', 'openverse'],
      });
      if (items.length >= 12) break;
    }
    await writeApiCache(cacheKey, 'openverse', items, 30 * 60 * 1000);
    return items;
  } catch {
    return [];
  }
}

async function searchSketchfabAndIcosa(
  provider: 'sketchfab' | 'icosa',
  query: string,
): Promise<FederatedSearchItem[]> {
  const q = query.trim() || 'spaceship';
  const cacheKey = `${provider}:${q.toLowerCase()}`;
  const cached = await readApiCache<FederatedSearchItem[]>(cacheKey);
  if (cached) return cached;

  if (provider === 'sketchfab') {
    try {
      const json = await fetchJsonWithTimeout<{
        results?: {
          uid: string;
          name?: string;
          user?: { displayName?: string };
          license?: { slug?: string; label?: string };
          thumbnails?: { images?: { url: string; width: number }[] };
          viewerUrl?: string;
        }[];
      }>(
        `https://api.sketchfab.com/v3/search?type=models&downloadable=true&q=${encodeURIComponent(q)}&count=12`,
      );
      const items: FederatedSearchItem[] = [];
      for (const m of json.results ?? []) {
        const lic = m.license?.label || m.license?.slug || 'Unknown';
        if (RESTRICTED_LICENSE_REGEX.test(lic)) continue;
        const thumb = m.thumbnails?.images?.[0]?.url ?? '';
        items.push({
          id: `sketchfab-${m.uid}`,
          provider: 'sketchfab',
          title: m.name || 'Sketchfab 3D Model',
          author: m.user?.displayName || 'Sketchfab Artist',
          assetClass: 'model3d',
          licenseLabel: lic,
          attributionNotice: 'Sketchfab Public Search',
          legalTrust: GREEN_LICENSE_REGEX.test(lic) ? 'verified_green' : 'unverified_amber',
          previewUrl: thumb,
          downloadUrl: m.viewerUrl || `https://sketchfab.com/3d-models/${m.uid}`,
          sourceUrl: m.viewerUrl || `https://sketchfab.com/3d-models/${m.uid}`,
          isExternalDeepLink: true,
          tags: ['3d', 'sketchfab'],
        });
      }
      await writeApiCache(cacheKey, 'sketchfab', items, 30 * 60 * 1000);
      return items;
    } catch {
      return [];
    }
  }

  try {
    const json = await fetchJsonWithTimeout<{
      assets?: {
        name?: string;
        displayName?: string;
        authorName?: string;
        license?: string;
        thumbnail?: { url?: string };
      }[];
    }>(`https://api.icosa.gallery/v1/assets?keywords=${encodeURIComponent(q)}&pageSize=10`);
    const items: FederatedSearchItem[] = (json.assets ?? [])
      .filter((a) => !RESTRICTED_LICENSE_REGEX.test(a.license ?? 'CC BY'))
      .map((a, idx) => ({
        id: `icosa-${idx}-${a.name ?? q}`,
        provider: 'icosa' as const,
        title: a.displayName || 'Icosa 3D Model',
        author: a.authorName || 'Icosa Gallery',
        assetClass: 'model3d' as const,
        licenseLabel: a.license || 'CC BY 4.0',
        attributionNotice: 'Icosa Public Archive',
        legalTrust: 'verified_green' as const,
        previewUrl: a.thumbnail?.url ?? '',
        downloadUrl: `https://icosa.gallery/view/${encodeURIComponent(a.name ?? '')}`,
        sourceUrl: `https://icosa.gallery/view/${encodeURIComponent(a.name ?? '')}`,
        isExternalDeepLink: true,
        tags: ['3d', 'icosa'],
      }));
    await writeApiCache(cacheKey, 'icosa', items, 30 * 60 * 1000);
    return items;
  } catch {
    return [];
  }
}

export async function runFederatedSearch(
  opts: SearchFilterOptions,
): Promise<{ items: FederatedSearchItem[]; statusMessage: string }> {
  const q = opts.query.trim().toLowerCase();
  const atlasMatches = OFFLINE_STARTER_ATLAS.filter(
    (item) =>
      !q ||
      item.title.toLowerCase().includes(q) ||
      item.tags.some((t) => t.toLowerCase().includes(q)),
  );

  const providers: SearchProviderId[] =
    opts.provider === 'all'
      ? ['atlas', 'iconify', 'polyhaven', 'ambientcg', 'fontsource', 'openverse']
      : [opts.provider];

  const batches = await Promise.all(
    providers.map(async (p) => {
      if (p === 'atlas') return atlasMatches;
      if (p === 'iconify') return searchIconify(opts.query);
      if (p === 'fontsource') return searchFontsource(opts.query);
      if (p === 'polyhaven') return searchPolyHaven(opts.query);
      if (p === 'ambientcg') return buildAmbientCgDeepLink(opts.query);
      if (p === 'openverse') return searchOpenverse(opts.query, Boolean(opts.explicitSubmit));
      if (p === 'sketchfab') return searchSketchfabAndIcosa('sketchfab', opts.query);
      if (p === 'icosa') return searchSketchfabAndIcosa('icosa', opts.query);
      return [];
    }),
  );

  const merged = batches
    .flat()
    .filter((item) =>
      isLicenseAllowed(
        item.licenseLabel,
        item.legalTrust,
        opts.allowUnverifiedAmber,
        item.sourceUrl || item.downloadUrl,
      ),
    );

  const openverseBlocked =
    providers.includes('openverse') && !opts.explicitSubmit && opts.query.trim().length > 0;

  return {
    items: merged,
    statusMessage: openverseBlocked
      ? 'Press Search or Enter to query Openverse live (prevents wasted quota)'
      : `${merged.length} commercial-friendly assets ready`,
  };
}
