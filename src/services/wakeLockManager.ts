interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
  addEventListener?: (type: 'release', listener: () => void) => void;
}

interface NavigatorWithWakeLock {
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockSentinelLike>;
  };
}

let activeSentinel: WakeLockSentinelLike | null = null;
let desiredWakeLock = false;
let initializedListener = false;

export interface WakeLockDiagnostics {
  supported: boolean;
  desired: boolean;
  active: boolean;
}

export function isWakeLockSupported(): boolean {
  if (typeof navigator === 'undefined') return false;
  return Boolean((navigator as unknown as NavigatorWithWakeLock).wakeLock?.request);
}

export async function syncWakeLock(enabled: boolean): Promise<boolean> {
  desiredWakeLock = enabled;

  if (typeof document !== 'undefined' && !initializedListener) {
    initializedListener = true;
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && desiredWakeLock) {
        void syncWakeLock(true);
      }
    });
  }

  if (!enabled) {
    if (activeSentinel) {
      try {
        await activeSentinel.release();
      } catch {
        // Ignore already-released sentinel
      }
      activeSentinel = null;
    }
    return false;
  }

  if (typeof document !== 'undefined' && document.hidden) {
    return false;
  }

  const nav =
    typeof navigator !== 'undefined'
      ? (navigator as unknown as NavigatorWithWakeLock)
      : undefined;
  if (!nav?.wakeLock?.request) {
    return false;
  }

  if (activeSentinel && !activeSentinel.released) {
    return true;
  }

  try {
    const sentinel = await nav.wakeLock.request('screen');
    activeSentinel = sentinel;
    sentinel.addEventListener?.('release', () => {
      if (activeSentinel === sentinel) {
        activeSentinel = null;
      }
    });
    return true;
  } catch {
    return false;
  }
}

export function getWakeLockDiagnostics(): WakeLockDiagnostics {
  return {
    supported: isWakeLockSupported(),
    desired: desiredWakeLock,
    active: Boolean(activeSentinel && !activeSentinel.released),
  };
}
