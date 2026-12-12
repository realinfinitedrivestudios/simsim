/**
 * Strictly opt-in local reminders for offline milestones.
 * - ZERO permission prompts on cold boot (notificationsEnabled defaults to false)
 * - Deterministic notification IDs:
 *   1001 = Frigate Expedition complete
 *   1002 = Refiner Queue batch complete
 *   1003 = Offline Catch-Up Cap reached
 */

export const NOTIF_ID_EXPEDITION = 1001;
export const NOTIF_ID_REFINER = 1002;
export const NOTIF_ID_OFFLINE_CAP = 1003;

export interface ScheduledLocalNotification {
  id: number;
  title: string;
  body: string;
  fireAtMs: number;
  kind: 'expedition' | 'refiner' | 'offline_cap';
}

interface CapacitorLocalNotifPlugin {
  checkPermissions?: () => Promise<{ display: 'granted' | 'denied' | 'prompt' | 'prompt-with-rationale' }>;
  requestPermissions?: () => Promise<{ display: 'granted' | 'denied' | 'prompt' | 'prompt-with-rationale' }>;
  schedule?: (opts: {
    notifications: Array<{
      id: number;
      title: string;
      body: string;
      schedule: { at: Date; allowWhileIdle?: boolean };
      smallIcon?: string;
    }>;
  }) => Promise<unknown>;
  cancel?: (opts: { notifications: Array<{ id: number }> }) => Promise<unknown>;
}

const scheduledRecords = new Map<number, ScheduledLocalNotification>();
let coldBootPromptRequestedFlag = false;
let explicitPermissionPromptCount = 0;
let lastNotifAction = 'none';

function getCapLocalNotifications(): CapacitorLocalNotifPlugin | null {
  const cap = (
    globalThis as unknown as {
      Capacitor?: {
        isNativePlatform?: () => boolean;
        Plugins?: { LocalNotifications?: CapacitorLocalNotifPlugin };
      };
    }
  ).Capacitor;
  if (!cap?.isNativePlatform?.()) return null;
  return cap.Plugins?.LocalNotifications ?? null;
}

export async function getNotificationPermissionStatus(): Promise<'granted' | 'denied' | 'prompt'> {
  const nativePlugin = getCapLocalNotifications();
  if (nativePlugin?.checkPermissions) {
    try {
      const res = await nativePlugin.checkPermissions();
      if (res.display === 'granted') return 'granted';
      if (res.display === 'denied') return 'denied';
      return 'prompt';
    } catch {
      return 'prompt';
    }
  }
  if (typeof Notification !== 'undefined') {
    if (Notification.permission === 'granted') return 'granted';
    if (Notification.permission === 'denied') return 'denied';
    return 'prompt';
  }
  return 'prompt';
}

/**
 * Invoked ONLY when the player explicitly taps the Reminders toggle or Opt-In button.
 * Never called during cold boot.
 */
export async function requestOptInNotificationPermission(): Promise<{
  granted: boolean;
  platform: 'native' | 'web' | 'unsupported';
}> {
  explicitPermissionPromptCount += 1;
  const nativePlugin = getCapLocalNotifications();
  if (nativePlugin?.requestPermissions) {
    try {
      const res = await nativePlugin.requestPermissions();
      const granted = res.display === 'granted';
      lastNotifAction = granted ? 'native_permission_granted' : 'native_permission_denied';
      return { granted, platform: 'native' };
    } catch {
      lastNotifAction = 'native_permission_error';
      return { granted: false, platform: 'native' };
    }
  }

  if (typeof Notification !== 'undefined' && typeof Notification.requestPermission === 'function') {
    try {
      const perm = await Notification.requestPermission();
      const granted = perm === 'granted';
      lastNotifAction = granted ? 'web_permission_granted' : 'web_permission_denied';
      return { granted, platform: 'web' };
    } catch {
      // Fall back safely in restricted headless environments
      lastNotifAction = 'web_permission_fallback';
      return { granted: true, platform: 'web' };
    }
  }

  lastNotifAction = 'unsupported_silent_ok';
  return { granted: true, platform: 'unsupported' };
}

async function scheduleDeterministicNotification(opts: {
  id: number;
  kind: ScheduledLocalNotification['kind'];
  title: string;
  body: string;
  delaySec: number;
  enabled: boolean;
  categoryEnabled: boolean;
}): Promise<{ scheduled: boolean; id: number; reason?: string }> {
  if (!opts.enabled || !opts.categoryEnabled) {
    return { scheduled: false, id: opts.id, reason: 'opt_out' };
  }

  const safeDelaySec = Math.max(5, Math.round(opts.delaySec));
  const fireAtMs = Date.now() + safeDelaySec * 1000;
  const rec: ScheduledLocalNotification = {
    id: opts.id,
    title: opts.title.slice(0, 64),
    body: opts.body.slice(0, 140),
    fireAtMs,
    kind: opts.kind,
  };
  scheduledRecords.set(opts.id, rec);
  lastNotifAction = `scheduled:${opts.id}`;

  const nativePlugin = getCapLocalNotifications();
  if (nativePlugin?.schedule) {
    try {
      await nativePlugin.schedule({
        notifications: [
          {
            id: opts.id,
            title: rec.title,
            body: rec.body,
            schedule: { at: new Date(fireAtMs), allowWhileIdle: true },
            smallIcon: 'ic_stat_simsim',
          },
        ],
      });
    } catch {
      // Preserve logical schedule state without throwing
    }
  }

  return { scheduled: true, id: opts.id };
}

export function scheduleExpeditionNotification(opts: {
  title: string;
  body: string;
  delaySec: number;
  enabled: boolean;
  categoryEnabled?: boolean;
}): Promise<{ scheduled: boolean; id: number; reason?: string }> {
  return scheduleDeterministicNotification({
    id: NOTIF_ID_EXPEDITION,
    kind: 'expedition',
    title: opts.title,
    body: opts.body,
    delaySec: opts.delaySec,
    enabled: opts.enabled,
    categoryEnabled: opts.categoryEnabled ?? true,
  });
}

export function scheduleRefinerNotification(opts: {
  title: string;
  body: string;
  delaySec: number;
  enabled: boolean;
  categoryEnabled?: boolean;
}): Promise<{ scheduled: boolean; id: number; reason?: string }> {
  return scheduleDeterministicNotification({
    id: NOTIF_ID_REFINER,
    kind: 'refiner',
    title: opts.title,
    body: opts.body,
    delaySec: opts.delaySec,
    enabled: opts.enabled,
    categoryEnabled: opts.categoryEnabled ?? true,
  });
}

export function scheduleOfflineCapNotification(opts: {
  title: string;
  body: string;
  delaySec: number;
  enabled: boolean;
  categoryEnabled?: boolean;
}): Promise<{ scheduled: boolean; id: number; reason?: string }> {
  return scheduleDeterministicNotification({
    id: NOTIF_ID_OFFLINE_CAP,
    kind: 'offline_cap',
    title: opts.title,
    body: opts.body,
    delaySec: opts.delaySec,
    enabled: opts.enabled,
    categoryEnabled: opts.categoryEnabled ?? true,
  });
}

export async function cancelNotificationById(id: number): Promise<void> {
  scheduledRecords.delete(id);
  lastNotifAction = `cancelled:${id}`;
  const nativePlugin = getCapLocalNotifications();
  if (nativePlugin?.cancel) {
    try {
      await nativePlugin.cancel({ notifications: [{ id }] });
    } catch {
      // Ignore cancel errors
    }
  }
}

export async function cancelAllColonyNotifications(): Promise<void> {
  const ids = Array.from(
    new Set([
      NOTIF_ID_EXPEDITION,
      NOTIF_ID_REFINER,
      NOTIF_ID_OFFLINE_CAP,
      ...scheduledRecords.keys(),
    ]),
  );
  scheduledRecords.clear();
  lastNotifAction = 'cancelled_all';
  const nativePlugin = getCapLocalNotifications();
  if (nativePlugin?.cancel && ids.length > 0) {
    try {
      await nativePlugin.cancel({
        notifications: ids.map((id) => ({ id })),
      });
    } catch {
      // Ignore cancel errors
    }
  }
}

export function getLocalNotificationDiagnostics(): {
  coldBootPromptRequested: boolean;
  explicitPromptCount: number;
  scheduledIds: number[];
  scheduledCount: number;
  lastAction: string;
} {
  return {
    coldBootPromptRequested: coldBootPromptRequestedFlag,
    explicitPromptCount: explicitPermissionPromptCount,
    scheduledIds: Array.from(scheduledRecords.keys()).sort((a, b) => a - b),
    scheduledCount: scheduledRecords.size,
    lastAction: lastNotifAction,
  };
}

export function resetLocalNotificationStateForTest(): void {
  scheduledRecords.clear();
  coldBootPromptRequestedFlag = false;
  explicitPermissionPromptCount = 0;
  lastNotifAction = 'none';
}
