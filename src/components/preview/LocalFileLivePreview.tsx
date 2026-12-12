import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import lottie, { type AnimationItem } from 'lottie-web';
import {
  AlertTriangle,
  CheckCircle2,
  Lock,
  MapPin,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { resolveBuildingCatalogEntry } from '../../data/catalogCompiler';
import { MICROCOPY } from '../../data/microcopy';
import { detectSoftwareGl, disposeObject3D } from '../../engine/gpuDispose';
import { sanitizeSvgMarkup } from '../../services/contentDnaEngine';
import { triggerAudioDuck } from '../../services/audioMixer';
import {
  acquireBlobUrl,
  readVaultBinary,
  readVaultThumb,
  releaseBlobUrl,
} from '../../services/localAssetVault';
import { pausePlaylistAudioElement } from '../../services/musicPlayerEngine';
import { useSimStore } from '../../store/useSimStore';
import type { VaultAssetRecord } from '../../types/simContract';
import { TactileButton } from '../TactileButton';

export interface LocalPreviewTurntableStats {
  mountCount: number;
  unmountCount: number;
  forcedContextLosses: number;
}

const previewStats: LocalPreviewTurntableStats = {
  mountCount: 0,
  unmountCount: 0,
  forcedContextLosses: 0,
};

export function getLocalPreviewTurntableStats(): LocalPreviewTurntableStats {
  return { ...previewStats };
}

function ModelStage({
  ext,
  buffer,
  isSoftwareGl,
}: {
  ext: string;
  buffer: ArrayBuffer;
  isSoftwareGl: boolean;
}) {
  const { gl, invalidate } = useThree();
  const pivotRef = useRef<THREE.Group>(null);
  const [loadedRoot, setLoadedRoot] = useState<THREE.Object3D | null>(null);
  const [parseError, setParseError] = useState(false);

  useEffect(() => {
    let active = true;
    let builtRoot: THREE.Object3D | null = null;
    setParseError(false);

    const normalizeAndMount = (obj: THREE.Object3D) => {
      const box = new THREE.Box3().setFromObject(obj);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);
      const maxDim = Math.max(0.001, size.x, size.y, size.z);
      const scale = 2.4 / maxDim;
      obj.scale.multiplyScalar(scale);
      obj.position.set(-center.x * scale, -center.y * scale, -center.z * scale);
      builtRoot = obj;
      if (active) {
        setLoadedRoot(obj);
        invalidate();
      } else {
        disposeObject3D(obj);
      }
    };

    const load = async () => {
      try {
        if (ext === 'glb') {
          await MeshoptDecoder.ready;
          const loader = new GLTFLoader();
          loader.setMeshoptDecoder(MeshoptDecoder);
          const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
            loader.parse(buffer.slice(0), '', resolve, reject);
          });
          normalizeAndMount(gltf.scene);
        } else if (ext === 'obj') {
          const text = new TextDecoder().decode(new Uint8Array(buffer));
          const obj = new OBJLoader().parse(text);
          normalizeAndMount(obj);
        } else if (ext === 'stl') {
          const geo = new STLLoader().parse(buffer.slice(0));
          geo.computeVertexNormals();
          const mat = new THREE.MeshStandardMaterial({
            color: '#94a3b8',
            roughness: 0.42,
            metalness: 0.55,
          });
          const mesh = new THREE.Mesh(geo, mat);
          normalizeAndMount(mesh);
        } else {
          setParseError(true);
        }
      } catch {
        if (active) setParseError(true);
      }
    };

    void load();

    return () => {
      active = false;
      if (builtRoot) {
        disposeObject3D(builtRoot);
      }
    };
  }, [ext, buffer, invalidate]);

  useEffect(() => {
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = 1.1;
    gl.outputColorSpace = THREE.SRGBColorSpace;
  }, [gl]);

  useEffect(() => {
    if (isSoftwareGl) {
      invalidate();
      return;
    }
    const id = window.setInterval(() => {
      if (!document.hidden) invalidate();
    }, 66);
    return () => window.clearInterval(id);
  }, [isSoftwareGl, invalidate]);

  useFrame((_, dt) => {
    if (!pivotRef.current) return;
    if (isSoftwareGl) {
      pivotRef.current.rotation.y = 0.6;
      return;
    }
    pivotRef.current.rotation.y += Math.min(dt, 0.1) * 0.6;
  });

  if (parseError) return null;

  return (
    <>
      <color attach="background" args={['#0d1726']} />
      {/* Strictly <= 2 lights per mobile preview rules */}
      <ambientLight intensity={0.85} />
      <directionalLight position={[4, 6, 5]} intensity={1.75} color="#fff5db" />
      <group ref={pivotRef}>
        {loadedRoot && <primitive object={loadedRoot} />}
      </group>
    </>
  );
}

function Model3DPreviewBox({ asset, buffer }: { asset: VaultAssetRecord; buffer: ArrayBuffer }) {
  const isSoftwareGl = useMemo(() => detectSoftwareGl(), []);
  const glRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);

  useEffect(() => {
    previewStats.mountCount += 1;
    return () => {
      previewStats.unmountCount += 1;
      if (sceneRef.current) {
        disposeObject3D(sceneRef.current);
        sceneRef.current = null;
      }
      if (glRef.current) {
        try {
          glRef.current.dispose();
          glRef.current.forceContextLoss();
          previewStats.forcedContextLosses += 1;
        } catch {
          // Already lost
        }
        glRef.current = null;
      }
    };
  }, []);

  return (
    <div
      data-testid="live-preview-3d-canvas"
      className="h-44 w-full overflow-hidden rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-base)]"
    >
      <Canvas
        frameloop="demand"
        dpr={isSoftwareGl ? 1 : [1, 1.5]}
        camera={{ fov: 38, position: [3.2, 2.1, 3.6], near: 0.1, far: 30 }}
        gl={{ antialias: !isSoftwareGl, powerPreference: 'high-performance' }}
        onCreated={({ gl, scene }) => {
          glRef.current = gl;
          sceneRef.current = scene;
        }}
      >
        <ModelStage ext={asset.ext} buffer={buffer} isSoftwareGl={isSoftwareGl} />
      </Canvas>
    </div>
  );
}

function AssetContentViewport({ asset }: { asset: VaultAssetRecord }) {
  const [buffer, setBuffer] = useState<ArrayBuffer | null>(null);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [thumbUrl, setThumbUrl] = useState<string | null>(null);
  const [fontLoadedName, setFontLoadedName] = useState<string | null>(null);
  const [codeSnippet, setCodeSnippet] = useState<string | null>(null);
  const [svgDataUrl, setSvgDataUrl] = useState<string | null>(null);
  const lottieHostRef = useRef<HTMLDivElement>(null);
  const waveformCanvasRef = useRef<HTMLCanvasElement>(null);

  // Load primary binary & ref-counted blob URL
  useEffect(() => {
    let active = true;
    const urlKey = `preview:${asset.id}`;
    const thumbKey = `preview-thumb:${asset.id}`;
    let hasBlob = false;
    let hasThumb = false;
    let loadedFontFace: FontFace | null = null;
    let lottieInstance: AnimationItem | null = null;

    setBuffer(null);
    setBlobUrl(null);
    setThumbUrl(null);
    setFontLoadedName(null);
    setCodeSnippet(null);
    setSvgDataUrl(null);

    void readVaultBinary(asset.id).then(async (rec) => {
      if (!active || !rec) return;
      const buf = rec.buffer;
      setBuffer(buf);

      if (asset.assetClass === 'image' || asset.assetClass === 'texture') {
        if (asset.ext === 'hdr') {
          const th = await readVaultThumb(asset.id);
          if (active && th) {
            hasThumb = true;
            setThumbUrl(acquireBlobUrl(thumbKey, th.buffer, th.mimeType));
          }
        } else {
          hasBlob = true;
          setBlobUrl(acquireBlobUrl(urlKey, buf, asset.mimeType));
        }
      } else if (asset.assetClass === 'audio') {
        hasBlob = true;
        setBlobUrl(acquireBlobUrl(urlKey, buf, asset.mimeType));
      } else if (asset.assetClass === 'svg') {
        const clean = sanitizeSvgMarkup(new TextDecoder().decode(new Uint8Array(buf)));
        setSvgDataUrl(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(clean)}`);
      } else if (asset.assetClass === 'code') {
        const raw = new TextDecoder().decode(new Uint8Array(buf));
        setCodeSnippet(raw.slice(0, 3200));
      } else if (asset.assetClass === 'font' && typeof FontFace !== 'undefined') {
        const fName = `SimPreviewFont_${asset.id.replace(/[^a-zA-Z0-9]/g, '')}`;
        try {
          const face = new FontFace(fName, buf.slice(0));
          await face.load();
          if (active) {
            document.fonts?.add(face);
            loadedFontFace = face;
            setFontLoadedName(fName);
          }
        } catch {
          // Graceful fallback text rendering
        }
      } else if (asset.assetClass === 'animation') {
        if (asset.ext === 'json' || asset.ext === 'lottie') {
          try {
            const parsed = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as object;
            if (active && lottieHostRef.current) {
              lottieInstance = lottie.loadAnimation({
                container: lottieHostRef.current,
                renderer: 'svg',
                loop: true,
                autoplay: true,
                animationData: parsed,
              });
            }
          } catch {
            // Invalid Lottie JSON fallback
          }
        } else {
          hasBlob = true;
          setBlobUrl(acquireBlobUrl(urlKey, buf, asset.mimeType));
        }
      }
    });

    return () => {
      active = false;
      if (hasBlob) releaseBlobUrl(urlKey);
      if (hasThumb) releaseBlobUrl(thumbKey);
      if (loadedFontFace) document.fonts?.delete(loadedFontFace);
      if (lottieInstance) lottieInstance.destroy();
    };
  }, [asset.id, asset.assetClass, asset.ext, asset.mimeType]);

  // Draw audio RMS waveform onto 2D canvas
  useEffect(() => {
    if (asset.assetClass !== 'audio') return;
    const canvas = waveformCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const bars = asset.metrics.rmsProfile ?? [];
    ctx.fillStyle = '#0f1726';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#38bdf8';
    const maxV = Math.max(0.1, ...bars);
    const barW = Math.max(3, Math.floor((canvas.width - 16) / Math.max(1, bars.length)) - 2);
    for (let i = 0; i < bars.length; i++) {
      const h = Math.max(4, Math.round(((bars[i] ?? 0) / maxV) * (canvas.height - 14)));
      ctx.fillRect(8 + i * (barW + 2), canvas.height / 2 - h / 2, barW, h);
    }
  }, [asset.assetClass, asset.metrics.rmsProfile]);

  if (asset.assetClass === 'model3d') {
    return buffer ? (
      <Model3DPreviewBox asset={asset} buffer={buffer} />
    ) : (
      <div className="flex h-44 items-center justify-center rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] text-xs text-[var(--color-ink-muted)]">
        Loading 3D geometry…
      </div>
    );
  }

  if (asset.assetClass === 'image' || asset.assetClass === 'texture') {
    const src = asset.ext === 'hdr' ? thumbUrl : blobUrl;
    return src ? (
      <div className="flex h-44 items-center justify-center overflow-hidden rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)]">
        <img src={src} alt={asset.name} className="max-h-44 max-w-full object-contain" />
      </div>
    ) : (
      <div className="flex h-36 items-center justify-center rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] text-xs text-[var(--color-ink-muted)]">
        Decoding texture…
      </div>
    );
  }

  if (asset.assetClass === 'svg') {
    return svgDataUrl ? (
      <div className="flex h-36 items-center justify-center rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3">
        <img src={svgDataUrl} alt={asset.name} className="max-h-28 max-w-full object-contain" />
      </div>
    ) : null;
  }

  if (asset.assetClass === 'audio') {
    return (
      <div className="space-y-2 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3">
        <canvas ref={waveformCanvasRef} width={380} height={64} className="h-16 w-full rounded-lg" />
        {blobUrl && (
          <audio
            controls
            src={blobUrl}
            onPlay={() => {
              pausePlaylistAudioElement();
              triggerAudioDuck(1800, 0.55);
            }}
            className="w-full"
          />
        )}
      </div>
    );
  }

  if (asset.assetClass === 'font') {
    return (
      <div
        className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-4 text-center"
        style={fontLoadedName ? { fontFamily: `"${fontLoadedName}", sans-serif` } : undefined}
      >
        <div className="text-2xl font-bold text-[var(--color-ink-primary)]">
          Aa Bb Cc 0123
        </div>
        <div className="mt-1 text-xs text-[var(--color-ink-secondary)]">
          Living-Machine Colony Specimen · {asset.metrics.fontFamily ?? asset.name}
        </div>
      </div>
    );
  }

  if (asset.assetClass === 'animation') {
    if (asset.ext === 'json' || asset.ext === 'lottie') {
      return (
        <div
          ref={lottieHostRef}
          className="flex h-40 w-full items-center justify-center overflow-hidden rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-2"
        />
      );
    }
    if (asset.ext === 'gif' && blobUrl) {
      return (
        <div className="flex h-40 items-center justify-center overflow-hidden rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)]">
          <img src={blobUrl} alt={asset.name} className="max-h-40 object-contain" />
        </div>
      );
    }
    return blobUrl ? (
      <video controls loop muted playsInline src={blobUrl} className="max-h-44 w-full rounded-xl bg-black" />
    ) : null;
  }

  return (
    <pre className="max-h-44 overflow-auto whitespace-pre-wrap rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3 font-mono text-[11px] text-[var(--color-ink-secondary)]">
      {codeSnippet ?? 'Reading text snippet…'}
    </pre>
  );
}

/**
 * Root-mounted Singleton Live Preview Card rendered via React Portal to document.body.
 * Clamped safely inside the viewport with 12px margin + safe-area insets on desktop & mobile.
 */
export function LocalFileLivePreview() {
  const activePreviewAssetId = useSimStore((s) => s.ui.activePreviewAssetId);
  const vaultAssets = useSimStore((s) => s.meta.vaultAssets);
  const shipStars = useSimStore((s) => s.meta.shipStars);
  const buildings = useSimStore((s) => s.world.buildings);
  const activePortalCode = useSimStore((s) => s.world.activePortalCode);

  const closePreviewCard = useSimStore((s) => s.ui.closePreviewCard);
  const placeVaultAssetAsLandmark = useSimStore((s) => s.meta.placeVaultAssetAsLandmark);
  const removeLandmarkWithUndo = useSimStore((s) => s.meta.removeLandmarkWithUndo);
  const deleteVaultAssetWithUndo = useSimStore((s) => s.meta.deleteVaultAssetWithUndo);
  const toggleVaultAssetSubStatLock = useSimStore((s) => s.meta.toggleVaultAssetSubStatLock);
  const rerollVaultAssetSubStats = useSimStore((s) => s.meta.rerollVaultAssetSubStats);
  const attachAssetToBuilding = useSimStore((s) => s.meta.attachAssetToBuilding);
  const updateVaultAssetProof = useSimStore((s) => s.meta.updateVaultAssetProof);

  const asset = activePreviewAssetId
    ? vaultAssets.find((a) => a.id === activePreviewAssetId) ?? null
    : null;

  const [licDraft, setLicDraft] = useState('');
  const [proofDraft, setProofDraft] = useState('');

  useEffect(() => {
    if (asset) {
      setLicDraft(asset.licenseLabel);
      setProofDraft(asset.proofNote);
    }
  }, [asset]);

  useEffect(() => {
    if (!asset) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        e.preventDefault();
        closePreviewCard();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [asset, closePreviewCard]);

  if (!asset || typeof document === 'undefined') return null;

  const worldBuildings = buildings.filter((b) => !b.isGhost && b.worldCode === activePortalCode);

  const trustBadge =
    asset.legalTrust === 'red_flag_blocked'
      ? { label: MICROCOPY.vault.blockedBadge, cls: 'text-[var(--color-accent-danger)]', Icon: ShieldAlert }
      : asset.legalTrust === 'verified_green'
        ? { label: MICROCOPY.vault.verifiedBadge, cls: 'text-[var(--color-accent-bio)]', Icon: CheckCircle2 }
        : asset.legalTrust === 'attested_proof'
          ? { label: MICROCOPY.vault.attestedBadge, cls: 'text-[var(--color-accent-cyan)]', Icon: CheckCircle2 }
          : { label: MICROCOPY.vault.unverifiedBadge, cls: 'text-[var(--color-accent-solar)]', Icon: AlertTriangle };

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-3"
      style={{
        paddingTop: 'max(12px, env(safe-area-inset-top))',
        paddingBottom: 'max(12px, env(safe-area-inset-bottom))',
      }}
    >
      <div
        className="fixed inset-0 bg-[var(--color-surface-scrim)] backdrop-blur-[2px]"
        onClick={() => closePreviewCard()}
        aria-hidden="true"
      />

      <section
        role="dialog"
        aria-modal="true"
        aria-label={asset.name}
        data-testid="local-file-live-preview"
        className="relative z-10 flex max-h-[calc(100vh-24px)] w-[min(460px,calc(100vw-24px))] flex-col overflow-hidden rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface-panel)] shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--color-border-subtle)] px-4 py-3">
          <div className="min-w-0">
            <h3 className="truncate font-display text-base font-bold text-[var(--color-ink-primary)]">
              {asset.name}
            </h3>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px]">
              <span className="rounded bg-[var(--color-surface-base)] px-1.5 py-0.5 font-semibold text-[var(--color-accent-solar)]">
                {asset.rarity} · {asset.craftScore}/100
              </span>
              <span className={`inline-flex items-center gap-1 font-medium ${trustBadge.cls}`}>
                <trustBadge.Icon className="h-3 w-3" />
                {trustBadge.label}
              </span>
              <span className="font-numeric text-[var(--color-ink-muted)]">
                {(asset.byteSize / 1024).toFixed(1)} KB · .{asset.ext}
              </span>
            </div>
          </div>

          <TactileButton
            variant="ghost"
            size="icon"
            aria-label={MICROCOPY.vault.closePreview}
            data-testid="close-live-preview-btn"
            className="min-h-[40px] min-w-[40px]"
            onClick={() => closePreviewCard()}
          >
            <X className="h-4 w-4" />
          </TactileButton>
        </div>

        <div className="sheet-scroll flex-1 space-y-3 overflow-y-auto p-4 text-xs">
          <AssetContentViewport asset={asset} />

          {/* Metrics & Warnings */}
          <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3 space-y-1">
            <div className="flex flex-wrap gap-2 text-[11px] text-[var(--color-ink-secondary)]">
              <span>Class: <strong>{asset.assetClass}</strong></span>
              {asset.metrics.polyCount !== undefined && (
                <span>Polys: <strong>{asset.metrics.polyCount.toLocaleString()}</strong></span>
              )}
              {asset.metrics.widthPx !== undefined && (
                <span>Size: <strong>{asset.metrics.widthPx}×{asset.metrics.heightPx}</strong></span>
              )}
              {asset.metrics.durationSec !== undefined && (
                <span>Duration: <strong>{asset.metrics.durationSec}s</strong></span>
              )}
              {asset.metrics.shannonEntropy !== undefined && (
                <span>Entropy: <strong>{asset.metrics.shannonEntropy} b/B</strong></span>
              )}
            </div>
            <div className="text-[11px] text-[var(--color-ink-muted)]">
              License: {asset.licenseLabel}
            </div>
            {asset.metrics.warnings.map((w, i) => (
              <div key={i} className="text-[11px] text-[var(--color-accent-solar)]">
                • {w}
              </div>
            ))}
          </div>

          {/* Sub-Stats Tuning */}
          {asset.tuningSubStats.length > 0 && (
            <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[var(--color-ink-primary)]">
                  Artifact Resonances
                </span>
                <TactileButton
                  variant="starlight"
                  size="sm"
                  className="min-h-[32px] px-2.5 text-[11px]"
                  disabled={shipStars < 1}
                  dataTip="Reroll unlocked stats for 1 Ship Star"
                  onClick={() => rerollVaultAssetSubStats(asset.id)}
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>{MICROCOPY.vault.rerollSubStats}</span>
                </TactileButton>
              </div>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {asset.tuningSubStats.map((sub) => (
                  <TactileButton
                    key={sub.id}
                    variant={sub.locked ? 'primary' : 'secondary'}
                    size="sm"
                    className="min-h-[34px] w-full justify-between px-2.5 text-[11px]"
                    dataTip="Toggle sub-stat lock"
                    onClick={() => toggleVaultAssetSubStatLock(asset.id, sub.id)}
                  >
                    <span className="min-w-0 truncate">+{sub.value}% {sub.label}</span>
                    {sub.locked ? (
                      <Lock className="h-3 w-3 shrink-0" />
                    ) : (
                      <Unlock className="h-3 w-3 shrink-0" />
                    )}
                  </TactileButton>
                ))}
              </div>
            </div>
          )}

          {/* Attach to Building & Proof Attestation */}
          <div className="grid grid-cols-1 gap-2 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3">
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-[var(--color-ink-secondary)]">
                {MICROCOPY.vault.attachBuilding}
              </span>
              <select
                value={asset.attachedBuildingId ?? ''}
                onChange={(e) => attachAssetToBuilding(asset.id, e.target.value || null)}
                className="w-full rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-panel)] px-2.5 py-1.5 text-xs text-[var(--color-ink-primary)]"
              >
                <option value="">None (Free-standing)</option>
                {worldBuildings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {resolveBuildingCatalogEntry(b).name} (Lv {b.level})
                  </option>
                ))}
              </select>
            </label>

            {asset.legalTrust !== 'red_flag_blocked' && (
              <div className="space-y-1.5 pt-1">
                <span className="text-[11px] font-semibold text-[var(--color-ink-secondary)]">
                  Provenance / License Note
                </span>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={licDraft}
                    onChange={(e) => setLicDraft(e.target.value)}
                    placeholder="License (e.g. CC0 1.0, MIT, Own Work)"
                    className="min-w-0 flex-1 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-panel)] px-2 py-1 text-xs text-[var(--color-ink-primary)]"
                  />
                  <input
                    type="text"
                    value={proofDraft}
                    onChange={(e) => setProofDraft(e.target.value)}
                    placeholder="Author / receipt note"
                    className="min-w-0 flex-1 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-panel)] px-2 py-1 text-xs text-[var(--color-ink-primary)]"
                  />
                </div>
                <TactileButton
                  variant="secondary"
                  size="sm"
                  className="min-h-[32px] w-full text-[11px]"
                  onClick={() => void updateVaultAssetProof(asset.id, licDraft, proofDraft)}
                >
                  <Sparkles className="h-3 w-3" />
                  <span>Save license attestation</span>
                </TactileButton>
              </div>
            )}
          </div>

          {/* Primary Actions */}
          <div className="flex flex-wrap items-center gap-2">
            {asset.placedAsLandmark ? (
              <TactileButton
                variant="secondary"
                size="sm"
                className="flex-1"
                onClick={() => removeLandmarkWithUndo(asset.id)}
              >
                <MapPin className="h-3.5 w-3.5" />
                <span>{MICROCOPY.vault.packLandmark}</span>
              </TactileButton>
            ) : (
              <TactileButton
                variant="primary"
                size="sm"
                className="flex-1"
                disabled={asset.rarity === 'Clone' || asset.legalTrust === 'red_flag_blocked'}
                data-testid="preview-place-landmark-btn"
                onClick={() => placeVaultAssetAsLandmark(asset.id)}
              >
                <MapPin className="h-3.5 w-3.5" />
                <span>{MICROCOPY.vault.placeLandmark}</span>
              </TactileButton>
            )}

            <TactileButton
              variant="danger"
              size="sm"
              onClick={() => {
                deleteVaultAssetWithUndo(asset.id);
                closePreviewCard();
              }}
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{MICROCOPY.vault.deleteAsset}</span>
            </TactileButton>
          </div>
        </div>
      </section>
    </div>,
    document.body,
  );
}
