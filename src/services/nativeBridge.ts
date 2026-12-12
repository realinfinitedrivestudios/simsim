import type { DrawerTab, GamePhase, TerraformTool } from '../types/simContract';
import { handleVisibilityAudioChange } from './audioMixer';
import { cancelAllColonyNotifications } from './localNotifications';

/**
 * Web + Android 16 (API 36 / Capacitor 8) native capability bridge.
 * Uses strictly typed globalThis.Capacitor runtime detection with zero heavy native npm bloat.
 */

export type PlatformKind = 'web' | 'android' | 'ios';
export type ScopedRootKind = 'DATA' | 'CACHE';
export type HapticPattern = 'tap' | 'confirm' | 'warning' | 'light' | 'medium' | 'heavy';

interface CapacitorAppPlugin {
  addListener?: (
    eventName: 'backButton' | 'appStateChange',
    listener: (payload: { canGoBack?: boolean; isActive?: boolean }) => void,
  ) => Promise<{ remove: () => void }> | { remove: () => void };
  exitApp?: () => Promise<void> | void;
}

interface CapacitorSplashPlugin {
  hide?: (opts?: { fadeOutDuration?: number }) => Promise<void> | void;
}

interface CapacitorStatusBarPlugin {
  setOverlaysWebView?: (opts: { overlay: boolean }) => Promise<void> | void;
  setStyle?: (opts: { style: 'DARK' | 'LIGHT' | 'DEFAULT' }) => Promise<void> | void;
}

interface CapacitorHapticsPlugin {
  impact?: (opts: { style: 'LIGHT' | 'MEDIUM' | 'HEAVY' }) => Promise<void> | void;
}

interface CapacitorFilesystemPlugin {
  writeFile?: (opts: {
    path: string;
    data: string;
    directory: 'DATA' | 'CACHE';
    recursive?: boolean;
    encoding?: 'utf8';
  }) => Promise<{ uri: string }>;
  getUri?: (opts: { path: string; directory: 'DATA' | 'CACHE' }) => Promise<{ uri: string }>;
  downloadFile?: (opts: {
    url: string;
    path: string;
    directory: 'DATA' | 'CACHE';
  }) => Promise<{ path?: string }>;
}

interface CapacitorSharePlugin {
  share?: (opts: {
    title?: string;
    text?: string;
    files?: string[];
    dialogTitle?: string;
  }) => Promise<unknown>;
}

interface CapacitorRuntime {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  convertFileSrc?: (path: string) => string;
  Plugins?: {
    App?: CapacitorAppPlugin;
    SplashScreen?: CapacitorSplashPlugin;
    StatusBar?: CapacitorStatusBarPlugin;
    Haptics?: CapacitorHapticsPlugin;
    Filesystem?: CapacitorFilesystemPlugin;
    Share?: CapacitorSharePlugin;
  };
}

function getCapacitorRuntime(): CapacitorRuntime | null {
  const cap = (globalThis as unknown as { Capacitor?: CapacitorRuntime }).Capacitor;
  return cap ?? null;
}

export function getPlatformKind(): PlatformKind {
  const cap = getCapacitorRuntime();
  if (cap?.isNativePlatform?.()) {
    const plat = cap.getPlatform?.();
    if (plat === 'ios') return 'ios';
    return 'android';
  }
  return 'web';
}

export function isNativeAndroid(): boolean {
  return getPlatformKind() === 'android';
}

export function convertNativeFileSrc(pathOrUri: string): string {
  if (!pathOrUri) return '';
  const cap = getCapacitorRuntime();
  if (cap?.convertFileSrc && (pathOrUri.startsWith('file://') || pathOrUri.startsWith('content://'))) {
    return cap.convertFileSrc(pathOrUri);
  }
  return pathOrUri;
}

// --- Haptics & Coarse Pointer Detection ---

let hapticsEnabledFlag = true;

export function setNativeHapticsEnabled(enabled: boolean): void {
  hapticsEnabledFlag = enabled;
}

export function triggerHaptic(pattern: HapticPattern = 'tap'): void {
  if (!hapticsEnabledFlag) return;

  const cap = getCapacitorRuntime();
  if (cap?.isNativePlatform?.() && cap.Plugins?.Haptics?.impact) {
    const style =
      pattern === 'heavy' || pattern === 'warning'
        ? 'HEAVY'
        : pattern === 'medium' || pattern === 'confirm'
          ? 'MEDIUM'
          : 'LIGHT';
    void cap.Plugins.Haptics.impact({ style });
    return;
  }

  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
    return;
  }
  try {
    if (pattern === 'tap' || pattern === 'light') navigator.vibrate(10);
    else if (pattern === 'confirm' || pattern === 'medium') navigator.vibrate([14, 24, 18]);
    else navigator.vibrate([30, 30, 30]);
  } catch {
    // Ignore vibration denial
  }
}

export function isCoarsePointerDevice(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(pointer: coarse)').matches;
}

// --- Edge-to-Edge Safe Areas ---

export async function initEdgeToEdgeSafeAreas(): Promise<void> {
  const cap = getCapacitorRuntime();
  if (cap?.isNativePlatform?.() && cap.Plugins?.StatusBar) {
    try {
      await cap.Plugins.StatusBar.setOverlaysWebView?.({ overlay: true });
      await cap.Plugins.StatusBar.setStyle?.({ style: 'DARK' });
    } catch {
      // Safe fallback
    }
  }
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.dataset.platform = getPlatformKind();
  }
}

// --- Native Splash Screen First-Frame Hide + 2,500 ms Safety Failsafe ---

let splashHiddenState = false;
let splashFailsafeArmed = false;
let splashFailsafeTimer: ReturnType<typeof setTimeout> | null = null;

export function hideNativeSplash(): boolean {
  if (splashFailsafeTimer !== null) {
    clearTimeout(splashFailsafeTimer);
    splashFailsafeTimer = null;
  }
  if (splashHiddenState) {
    return false;
  }
  splashHiddenState = true;
  const cap = getCapacitorRuntime();
  if (cap?.isNativePlatform?.() && cap.Plugins?.SplashScreen?.hide) {
    try {
      void cap.Plugins.SplashScreen.hide({ fadeOutDuration: 250 });
    } catch {
      // Ignore splash hide errors
    }
  }
  return true;
}

export function initNativeSplashFailsafe(timeoutMs = 2500): void {
  if (splashHiddenState || splashFailsafeTimer !== null) return;
  splashFailsafeArmed = true;
  const safeTimeout = Math.max(250, timeoutMs);
  splashFailsafeTimer = setTimeout(() => {
    splashFailsafeTimer = null;
    hideNativeSplash();
  }, safeTimeout);
}

export function getSplashHiddenState(): { hidden: boolean; failsafeArmed: boolean } {
  return {
    hidden: splashHiddenState,
    failsafeArmed: splashFailsafeArmed,
  };
}

// --- Scoped Storage Path Guard (Android 16 DATA / CACHE) ---

export type ScopedPathResult =
  | { safe: true; directory: ScopedRootKind; path: string }
  | { safe: false; reason: string };

export function sanitizeScopedPath(
  root: ScopedRootKind,
  relativePath: string,
): ScopedPathResult {
  if (root !== 'DATA' && root !== 'CACHE') {
    return { safe: false, reason: 'Unsupported scoped root directory' };
  }
  if (typeof relativePath !== 'string') {
    return { safe: false, reason: 'Path must be a string' };
  }
  const trimmed = relativePath.trim();
  if (!trimmed) {
    return { safe: false, reason: 'Path cannot be empty' };
  }
  if (trimmed.includes('\0')) {
    return { safe: false, reason: 'Null bytes rejected' };
  }
  if (/^[a-zA-Z]+:/.test(trimmed) || trimmed.startsWith('/') || trimmed.startsWith('\\')) {
    return { safe: false, reason: 'Absolute paths and URI schemes are blocked outside scoped root' };
  }

  const normalizedSlashes = trimmed.replace(/\\/g, '/');
  const rawSegments = normalizedSlashes.split('/').filter((seg) => seg.length > 0 && seg !== '.');
  if (rawSegments.length === 0) {
    return { safe: false, reason: 'Path resolves to empty target' };
  }

  const cleanSegments: string[] = [];
  for (const seg of rawSegments) {
    if (seg === '..') {
      return { safe: false, reason: 'Path traversal (..) blocked' };
    }
    const safeSeg = seg.replace(/[<>:"|?*]/g, '_');
    cleanSegments.push(safeSeg);
  }

  return {
    safe: true,
    directory: root,
    path: cleanSegments.join('/'),
  };
}

// --- Deterministic Android Hardware Back-Button LIFO Stack ---

export interface BackButtonStateContext {
  phase: GamePhase;
  hasCloudConflict: boolean;
  cloudSyncModalOpen: boolean;
  shortcutHelpOpen: boolean;
  activePreviewAssetId: string | null;
  hasRunRecap: boolean;
  hasOfflineReceipt: boolean;
  photoMode: boolean;
  visorActive: boolean;
  exocraftDriving: boolean;
  movingBuildingId: string | null;
  activeStampId: string | null;
  placementCatalogId: string | null;
  placementType: string | null;
  activeTerraformTool: TerraformTool;
  flattenMode: boolean;
  activeDrawer: DrawerTab;
  focusMode: boolean;
  nowMs?: number;
  closeCloudConflict: () => void;
  closeCloudSyncModal: () => void;
  closeShortcutHelp: () => void;
  closePreviewCard: () => void;
  closeRunRecap: () => void;
  closeOfflineReceipt: () => void;
  exitPhotoMode: () => void;
  exitVisor: () => void;
  exitExocraft: () => void;
  clearPlacementAndTools: () => void;
  closeDrawer: () => void;
  exitFocusMode: () => void;
  resumeFromPause: () => void;
  showExitPromptToast: (text: string) => void;
  onFlushBeforeExit?: () => Promise<void> | void;
}

export interface BackButtonResult {
  handled: boolean;
  closedLayer: string;
  armedExitPrompt: boolean;
  exited: boolean;
}

let lastRootBackTapMs: number | null = null;
const EXIT_DOUBLE_TAP_WINDOW_MS = 2000;

export function handleNativeBackButton(ctx: BackButtonStateContext): BackButtonResult {
  const nowMs = ctx.nowMs ?? Date.now();

  if (ctx.hasCloudConflict) {
    ctx.closeCloudConflict();
    lastRootBackTapMs = null;
    return { handled: true, closedLayer: 'cloud_conflict', armedExitPrompt: false, exited: false };
  }
  if (ctx.cloudSyncModalOpen) {
    ctx.closeCloudSyncModal();
    lastRootBackTapMs = null;
    return { handled: true, closedLayer: 'cloud_sync', armedExitPrompt: false, exited: false };
  }
  if (ctx.shortcutHelpOpen) {
    ctx.closeShortcutHelp();
    lastRootBackTapMs = null;
    return { handled: true, closedLayer: 'shortcut_help', armedExitPrompt: false, exited: false };
  }
  if (ctx.activePreviewAssetId) {
    ctx.closePreviewCard();
    lastRootBackTapMs = null;
    return { handled: true, closedLayer: 'live_preview', armedExitPrompt: false, exited: false };
  }
  if (ctx.hasRunRecap) {
    ctx.closeRunRecap();
    lastRootBackTapMs = null;
    return { handled: true, closedLayer: 'sprint_recap', armedExitPrompt: false, exited: false };
  }
  if (ctx.hasOfflineReceipt) {
    ctx.closeOfflineReceipt();
    lastRootBackTapMs = null;
    return { handled: true, closedLayer: 'offline_receipt', armedExitPrompt: false, exited: false };
  }
  if (ctx.photoMode) {
    ctx.exitPhotoMode();
    lastRootBackTapMs = null;
    return { handled: true, closedLayer: 'photo_mode', armedExitPrompt: false, exited: false };
  }
  if (ctx.phase === 'paused') {
    ctx.resumeFromPause();
    lastRootBackTapMs = null;
    return { handled: true, closedLayer: 'pause_modal', armedExitPrompt: false, exited: false };
  }
  if (ctx.exocraftDriving) {
    ctx.exitExocraft();
    lastRootBackTapMs = null;
    return { handled: true, closedLayer: 'exocraft', armedExitPrompt: false, exited: false };
  }
  if (ctx.visorActive) {
    ctx.exitVisor();
    lastRootBackTapMs = null;
    return { handled: true, closedLayer: 'bio_visor', armedExitPrompt: false, exited: false };
  }
  if (
    ctx.movingBuildingId ||
    ctx.activeStampId ||
    ctx.placementCatalogId ||
    ctx.placementType ||
    ctx.activeTerraformTool !== 'none' ||
    ctx.flattenMode
  ) {
    ctx.clearPlacementAndTools();
    lastRootBackTapMs = null;
    return { handled: true, closedLayer: 'active_tool', armedExitPrompt: false, exited: false };
  }
  if (ctx.activeDrawer !== 'none') {
    ctx.closeDrawer();
    lastRootBackTapMs = null;
    return { handled: true, closedLayer: `drawer:${ctx.activeDrawer}`, armedExitPrompt: false, exited: false };
  }
  if (ctx.focusMode) {
    ctx.exitFocusMode();
    lastRootBackTapMs = null;
    return { handled: true, closedLayer: 'focus_mode', armedExitPrompt: false, exited: false };
  }

  // Root HUD / Title: 2-tap exit confirmation window (2,000 ms)
  if (lastRootBackTapMs !== null && nowMs - lastRootBackTapMs <= EXIT_DOUBLE_TAP_WINDOW_MS) {
    lastRootBackTapMs = null;
    void ctx.onFlushBeforeExit?.();
    const cap = getCapacitorRuntime();
    if (cap?.isNativePlatform?.() && cap.Plugins?.App?.exitApp) {
      void cap.Plugins.App.exitApp();
    }
    return { handled: true, closedLayer: 'root_exit', armedExitPrompt: false, exited: true };
  }

  lastRootBackTapMs = nowMs;
  ctx.showExitPromptToast('Press Back again to exit');
  return { handled: true, closedLayer: 'root_prompt', armedExitPrompt: true, exited: false };
}

// --- Background Lifecycle Flush ---

type LifecycleFlushHandler = () => Promise<void> | void;
let registeredFlushHandler: LifecycleFlushHandler | null = null;
let lastLifecycleFlushAt: number | null = null;
let lifecycleFlushCount = 0;

export function registerNativeLifecycleFlushHandler(handler: LifecycleFlushHandler | null): void {
  registeredFlushHandler = handler;
}

export async function handleAppStateChange(
  isActive: boolean,
): Promise<{ flushed: boolean; savedAt: number | null; flushCount: number }> {
  handleVisibilityAudioChange(!isActive);
  if (isActive) {
    await cancelAllColonyNotifications();
    return { flushed: false, savedAt: lastLifecycleFlushAt, flushCount: lifecycleFlushCount };
  }

  if (registeredFlushHandler) {
    await registeredFlushHandler();
    lastLifecycleFlushAt = Date.now();
    lifecycleFlushCount += 1;
    return { flushed: true, savedAt: lastLifecycleFlushAt, flushCount: lifecycleFlushCount };
  }

  return { flushed: false, savedAt: lastLifecycleFlushAt, flushCount: lifecycleFlushCount };
}

export function getNativeBridgeDiagnostics(): {
  platform: PlatformKind;
  splashHidden: boolean;
  splashFailsafeArmed: boolean;
  lastLifecycleFlushAt: number | null;
  lifecycleFlushCount: number;
} {
  return {
    platform: getPlatformKind(),
    splashHidden: splashHiddenState,
    splashFailsafeArmed,
    lastLifecycleFlushAt,
    lifecycleFlushCount,
  };
}

export function registerNativeAppListeners(
  buildBackCtx: () => BackButtonStateContext,
): () => void {
  const cap = getCapacitorRuntime();
  const appPlugin = cap?.Plugins?.App;
  if (!cap?.isNativePlatform?.() || !appPlugin?.addListener) {
    return () => {};
  }

  const handles: Array<{ remove: () => void }> = [];
  const trackHandle = (maybe: Promise<{ remove: () => void }> | { remove: () => void }) => {
    if (maybe && typeof (maybe as Promise<{ remove: () => void }>).then === 'function') {
      void (maybe as Promise<{ remove: () => void }>).then((h) => handles.push(h));
    } else if (maybe && 'remove' in maybe) {
      handles.push(maybe);
    }
  };

  trackHandle(
    appPlugin.addListener('backButton', () => {
      handleNativeBackButton(buildBackCtx());
    }),
  );
  trackHandle(
    appPlugin.addListener('appStateChange', ({ isActive }) => {
      void handleAppStateChange(Boolean(isActive));
    }),
  );

  return () => {
    for (const h of handles) {
      try {
        h.remove();
      } catch {
        // Ignore cleanup failure
      }
    }
  };
}

// --- Unified Share / Download + Native Scoped Storage Transfers ---

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function dataUrlToUint8AndMime(dataUrl: string): { bytes: Uint8Array; mimeType: string } | null {
  const match = /^data:([^;]+);base64,(.+)$/.exec(dataUrl);
  if (!match) return null;
  const mimeType = match[1] || 'application/octet-stream';
  const raw = atob(match[2] || '');
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) {
    bytes[i] = raw.charCodeAt(i);
  }
  return { bytes, mimeType };
}

export async function shareOrDownloadFile(opts: {
  fileName: string;
  data: Uint8Array | string;
  mimeType: string;
  shareTitle?: string;
  shareText?: string;
}): Promise<{ ok: boolean; mode: 'native_share' | 'web_download' | 'headless'; detail: string }> {
  const cap = getCapacitorRuntime();
  const safeCachePath = sanitizeScopedPath('CACHE', opts.fileName);

  // Native Android 16 Capacitor Filesystem -> FileProvider Share sheet
  if (
    cap?.isNativePlatform?.() &&
    cap.Plugins?.Filesystem?.writeFile &&
    cap.Plugins?.Share?.share &&
    safeCachePath.safe
  ) {
    try {
      let base64Payload: string;
      if (typeof opts.data === 'string') {
        if (opts.data.startsWith('data:')) {
          const decoded = dataUrlToUint8AndMime(opts.data);
          base64Payload = decoded
            ? uint8ToBase64(decoded.bytes)
            : btoa(unescape(encodeURIComponent(opts.data)));
        } else {
          base64Payload = btoa(unescape(encodeURIComponent(opts.data)));
        }
      } else {
        base64Payload = uint8ToBase64(opts.data);
      }

      const written = await cap.Plugins.Filesystem.writeFile({
        path: safeCachePath.path,
        data: base64Payload,
        directory: 'CACHE',
        recursive: true,
      });

      await cap.Plugins.Share.share({
        title: opts.shareTitle ?? opts.fileName,
        text: opts.shareText ?? 'Exported from Sim Sim',
        files: [written.uri],
        dialogTitle: opts.shareTitle ?? 'Share Sim Sim Export',
      });
      return { ok: true, mode: 'native_share', detail: written.uri };
    } catch {
      // Fall through cleanly to web download fallback
    }
  }

  if (typeof document === 'undefined') {
    return { ok: true, mode: 'headless', detail: safeCachePath.safe ? safeCachePath.path : opts.fileName };
  }

  let hrefUrl: string;
  let shouldRevoke = false;
  if (typeof opts.data === 'string' && opts.data.startsWith('data:')) {
    hrefUrl = opts.data;
  } else {
    const blobPart: BlobPart =
      typeof opts.data === 'string'
        ? opts.data
        : (opts.data.buffer.slice(opts.data.byteOffset, opts.data.byteOffset + opts.data.byteLength) as ArrayBuffer);
    hrefUrl = URL.createObjectURL(new Blob([blobPart], { type: opts.mimeType }));
    shouldRevoke = true;
  }

  const a = document.createElement('a');
  a.href = hrefUrl;
  a.download = opts.fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  if (shouldRevoke) {
    setTimeout(() => URL.revokeObjectURL(hrefUrl), 1200);
  }
  return { ok: true, mode: 'web_download', detail: opts.fileName };
}

export async function downloadExternalAssetNative(
  url: string,
  fileName: string,
): Promise<{ queued: boolean; localUri?: string; note: string }> {
  if (!/^https:\/\//i.test(url)) {
    return { queued: false, note: 'Only HTTPS asset URLs are permitted' };
  }
  const safePath = sanitizeScopedPath('CACHE', `downloads/${fileName}`);
  if (!safePath.safe) {
    return { queued: false, note: safePath.reason };
  }

  const cap = getCapacitorRuntime();
  if (cap?.isNativePlatform?.() && cap.Plugins?.Filesystem?.downloadFile) {
    try {
      const res = await cap.Plugins.Filesystem.downloadFile({
        url,
        path: safePath.path,
        directory: 'CACHE',
      });
      return {
        queued: true,
        localUri: res.path,
        note: `Downloaded into scoped cache (${safePath.path})`,
      };
    } catch {
      return {
        queued: false,
        note: `Open ${url} in browser to save ${fileName}`,
      };
    }
  }

  return {
    queued: false,
    note: `Open ${url} in browser to save ${fileName} (Web CORS safety mode)`,
  };
}

export async function persistNativeMusicTrack(
  fileName: string,
  buffer: ArrayBuffer,
): Promise<{ ok: boolean; nativeUri?: string; scopedPath?: string }> {
  const safePath = sanitizeScopedPath('DATA', `music_vault/${fileName}`);
  if (!safePath.safe) return { ok: false };

  const cap = getCapacitorRuntime();
  if (!cap?.isNativePlatform?.() || !cap.Plugins?.Filesystem?.writeFile) {
    return { ok: false };
  }

  try {
    const written = await cap.Plugins.Filesystem.writeFile({
      path: safePath.path,
      data: uint8ToBase64(new Uint8Array(buffer)),
      directory: 'DATA',
      recursive: true,
    });
    return {
      ok: true,
      nativeUri: written.uri,
      scopedPath: safePath.path,
    };
  } catch {
    return { ok: false };
  }
}

export function resolveNativeTrackUrl(nativeUri: string): string {
  return convertNativeFileSrc(nativeUri);
}

export function resetNativeBridgeForTest(): void {
  if (splashFailsafeTimer !== null) {
    clearTimeout(splashFailsafeTimer);
    splashFailsafeTimer = null;
  }
  splashHiddenState = false;
  splashFailsafeArmed = false;
  lastRootBackTapMs = null;
  registeredFlushHandler = null;
  lastLifecycleFlushAt = null;
  lifecycleFlushCount = 0;
  hapticsEnabledFlag = true;
}
