import { useEffect, useRef, useState } from 'react';
import {
  Box,
  Code2,
  Film,
  Image as ImageIcon,
  Layers,
  Music,
  Shapes,
  Type,
} from 'lucide-react';
import {
  acquireBlobUrl,
  readVaultThumb,
  releaseBlobUrl,
} from '../../services/localAssetVault';
import type { AssetClass, VaultAssetRecord } from '../../types/simContract';

const CLASS_ICON: Record<AssetClass, typeof Box> = {
  model3d: Box,
  texture: Layers,
  image: ImageIcon,
  audio: Music,
  font: Type,
  svg: Shapes,
  animation: Film,
  code: Code2,
};

interface AssetPreviewThumbProps {
  asset: VaultAssetRecord;
  className?: string;
}

/**
 * Lazy-loaded, ref-counted Blob URL thumbnail for Creator Vault rows.
 * Only reads IDB thumb bytes while scrolled near the viewport and revokes
 * cleanly on unmount so zero Blob URLs leak.
 */
export function AssetPreviewThumb({ asset, className = '' }: AssetPreviewThumbProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [isVisible, setIsVisible] = useState(typeof IntersectionObserver === 'undefined');
  const [thumbUrl, setThumbUrl] = useState<string | null>(null);

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') {
      setIsVisible(true);
      return;
    }
    const el = hostRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            setIsVisible(true);
            obs.disconnect();
            break;
          }
        }
      },
      { rootMargin: '80px' },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (!isVisible || !asset.hasThumbnail) return;
    let active = true;
    const urlKey = `thumb:${asset.id}`;
    let acquired = false;

    void readVaultThumb(asset.id).then((rec) => {
      if (!active || !rec || rec.buffer.byteLength === 0) return;
      const url = acquireBlobUrl(urlKey, rec.buffer, rec.mimeType);
      acquired = true;
      setThumbUrl(url);
    });

    return () => {
      active = false;
      if (acquired) {
        releaseBlobUrl(urlKey);
      }
    };
  }, [isVisible, asset.id, asset.hasThumbnail]);

  const Icon = CLASS_ICON[asset.assetClass] ?? Box;

  return (
    <div
      ref={hostRef}
      className={[
        'flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)]',
        className || 'h-12 w-12',
      ].join(' ')}
    >
      {thumbUrl ? (
        <img
          src={thumbUrl}
          alt={asset.name}
          className="h-full w-full object-cover"
          loading="lazy"
        />
      ) : (
        <Icon className="h-5 w-5 text-[var(--color-accent-cyan)]" aria-hidden="true" />
      )}
    </div>
  );
}
