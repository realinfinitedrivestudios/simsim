import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  MAX_FIRESTORE_DOC_BYTES,
  MIN_CLOUD_PUSH_INTERVAL_MS,
  buildCloudSaveMeta,
  getCloudSession,
  packCloudSyncPayload,
  pullCloudSave,
  pushCloudSave,
  refreshIdToken,
  resetCloudSyncRuntimeForTest,
  resolveCloudConflict,
  setCloudSyncFetchImplementation,
  signInWithEmail,
  signOutCloud,
  signUpWithEmail,
} from '../services/cloudSyncEngine';
import {
  NOTIF_ID_EXPEDITION,
  NOTIF_ID_OFFLINE_CAP,
  NOTIF_ID_REFINER,
  cancelAllColonyNotifications,
  getLocalNotificationDiagnostics,
  requestOptInNotificationPermission,
  resetLocalNotificationStateForTest,
  scheduleExpeditionNotification,
  scheduleOfflineCapNotification,
  scheduleRefinerNotification,
} from '../services/localNotifications';
import {
  convertNativeFileSrc,
  downloadExternalAssetNative,
  getPlatformKind,
  getSplashHiddenState,
  handleAppStateChange,
  handleNativeBackButton,
  hideNativeSplash,
  initEdgeToEdgeSafeAreas,
  initNativeSplashFailsafe,
  persistNativeMusicTrack,
  registerNativeLifecycleFlushHandler,
  resetNativeBridgeForTest,
  sanitizeScopedPath,
  shareOrDownloadFile,
} from '../services/nativeBridge';
import {
  PLAY_BILLING_ENABLED,
  PLAY_BILLING_TARGET_VERSION,
  PLAY_STORE_FUTURE_COSMETIC_SKUS,
  getPlayBillingStatus,
  isPlayBillingAvailable,
  preparePlayStoreOffer,
} from '../services/playBillingHook';
import {
  CURRENT_SCHEMA_VERSION,
  type ColonySaveData,
  createDefaultSettings,
  createDefaultSprintState,
  migrateSave,
} from '../types/simContract';

function makeSave(colonyName: string, schemaVersion = 12): ColonySaveData {
  const migrated = migrateSave({
    schemaVersion,
    slotId: 1,
    colonyName,
    seed: 'SIM-0202-MZWR-0XM0-1QH2-20X7',
    savedAt: 1_750_000_000_000,
    totalPlaySeconds: 900,
    resources: { regolith: '400', alloy: '90', energy: '160', biogel: '48', starlight: '24' },
    totalHarvested: { regolith: '400', alloy: '90', energy: '160', biogel: '48', starlight: '24' },
    buildings: [],
    flattenedPads: [],
    craftQueue: [],
    craftedCounts: {},
    drones: [],
    sprint: createDefaultSprintState(1),
    metaUpgradeLevels: {},
    sprintsCompleted: 2,
    unlockedTabs: ['build', 'craft'],
  });
  assert.ok(migrated);
  return migrated;
}

test('P13.1: Android 16 (API 36) / Capacitor 8 packaging & compliance artifacts match exact specs', () => {
  const capConfig = JSON.parse(fs.readFileSync(path.resolve('capacitor.config.json'), 'utf8')) as {
    appId: string;
    appName: string;
    webDir: string;
    bundledWebRuntime: boolean;
    plugins?: { SplashScreen?: { launchAutoHide?: boolean }; StatusBar?: { overlaysWebView?: boolean } };
  };
  assert.equal(capConfig.appId, 'com.simsim.frontier');
  assert.equal(capConfig.appName, 'Sim Sim');
  assert.equal(capConfig.webDir, 'dist');
  assert.equal(capConfig.bundledWebRuntime, false);
  assert.equal(capConfig.plugins?.SplashScreen?.launchAutoHide, false);
  assert.equal(capConfig.plugins?.StatusBar?.overlaysWebView, true);

  const varsGradle = fs.readFileSync(path.resolve('packaging/android/variables.gradle'), 'utf8');
  assert.ok(varsGradle.includes('compileSdkVersion = 36'));
  assert.ok(varsGradle.includes('targetSdkVersion = 36'));
  assert.ok(varsGradle.includes('minSdkVersion = 26'));

  const proguard = fs.readFileSync(path.resolve('packaging/android/proguard-rules.pro'), 'utf8');
  assert.ok(proguard.includes('com.getcapacitor'));

  const manifestAdd = fs.readFileSync(
    path.resolve('packaging/android/AndroidManifest.additions.xml'),
    'utf8',
  );
  assert.ok(manifestAdd.includes('android.permission.POST_NOTIFICATIONS'));
  assert.ok(manifestAdd.includes('READ_EXTERNAL_STORAGE'));
  assert.ok(manifestAdd.includes('WRITE_EXTERNAL_STORAGE'));
  assert.ok(manifestAdd.includes('enableOnBackInvokedCallback="true"'));

  const pluginsSpec = JSON.parse(
    fs.readFileSync(path.resolve('packaging/android/capacitor-plugins.json'), 'utf8'),
  ) as { capacitorVersion: string; androidTargetApi: number; plugins: Array<{ name: string }> };
  assert.equal(pluginsSpec.capacitorVersion, '^8.0.0');
  assert.equal(pluginsSpec.androidTargetApi, 36);
  assert.equal(pluginsSpec.plugins.length, 7);

  const playChecklist = fs.readFileSync(
    path.resolve('packaging/android/PLAY_STORE_COMPLIANCE_CHECKLIST.md'),
    'utf8',
  );
  assert.ok(playChecklist.includes('API 36'));
  assert.ok(playChecklist.includes('9.1.0'));

  const envExample = fs.readFileSync(path.resolve('.env.example'), 'utf8');
  assert.ok(envExample.includes('VITE_FIREBASE_API_KEY'));
  assert.ok(envExample.includes('VITE_FIREBASE_PROJECT_ID'));
});

test('P13.2: Scoped storage traversal guard, Share/Download fallback, and Capacitor file URI conversion', async () => {
  resetNativeBridgeForTest();
  assert.equal(getPlatformKind(), 'web');

  const okData = sanitizeScopedPath('DATA', 'music_vault/orbit_theme.mp3');
  assert.equal(okData.safe, true);
  if (okData.safe) {
    assert.equal(okData.path, 'music_vault/orbit_theme.mp3');
  }

  for (const dangerous of [
    '../secret.txt',
    'saves/../../escape.json',
    '/etc/passwd',
    '\\windows\\system.ini',
    'content://media/external/file/9',
    'file:///data/local/tmp',
    'bad\0name.json',
    '   ',
  ]) {
    const res = sanitizeScopedPath('CACHE', dangerous);
    assert.equal(res.safe, false, `Expected traversal rejection for: ${dangerous}`);
  }

  const shareRes = await shareOrDownloadFile({
    fileName: 'simsim_test.json',
    data: '{"ok":true}',
    mimeType: 'application/json',
  });
  assert.equal(shareRes.ok, true);
  assert.equal(shareRes.mode, 'headless');

  const dlWeb = await downloadExternalAssetNative('https://example.com/basalt.png', 'basalt.png');
  assert.equal(dlWeb.queued, false);
  assert.ok(dlWeb.note.includes('browser'));

  const httpBlocked = await downloadExternalAssetNative('http://insecure.local/a.png', 'a.png');
  assert.equal(httpBlocked.queued, false);
  assert.ok(httpBlocked.note.includes('HTTPS'));

  // Mock Capacitor 8 native Android runtime for Share + scoped music write
  const nativeCalls: string[] = [];
  (globalThis as unknown as { Capacitor?: unknown }).Capacitor = {
    isNativePlatform: () => true,
    getPlatform: () => 'android',
    convertFileSrc: (p: string) => `https://localhost/_capacitor_file_${p.replace('file://', '')}`,
    Plugins: {
      Filesystem: {
        writeFile: async (opts: { path: string; directory: string }) => {
          nativeCalls.push(`write:${opts.directory}:${opts.path}`);
          return { uri: `file:///data/user/0/com.simsim.colony/${opts.path}` };
        },
        downloadFile: async (opts: { path: string }) => {
          nativeCalls.push(`download:${opts.path}`);
          return { path: `file:///cache/${opts.path}` };
        },
      },
      Share: {
        share: async (opts: { files?: string[] }) => {
          nativeCalls.push(`share:${opts.files?.[0] ?? ''}`);
        },
      },
    },
  };

  try {
    assert.equal(getPlatformKind(), 'android');
    assert.equal(
      convertNativeFileSrc('file:///data/music/a.mp3'),
      'https://localhost/_capacitor_file_/data/music/a.mp3',
    );
    const nativeShare = await shareOrDownloadFile({
      fileName: 'colony_export.pdf',
      data: new Uint8Array([37, 80, 68, 70]),
      mimeType: 'application/pdf',
    });
    assert.equal(nativeShare.mode, 'native_share');

    const persistedTrack = await persistNativeMusicTrack('orbit.mp3', new ArrayBuffer(64));
    assert.equal(persistedTrack.ok, true);
    assert.ok(persistedTrack.nativeUri?.startsWith('file://'));
    assert.ok(nativeCalls.some((c) => c.startsWith('share:')));
    assert.ok(nativeCalls.some((c) => c.startsWith('write:DATA:music_vault/orbit.mp3')));
  } finally {
    delete (globalThis as unknown as { Capacitor?: unknown }).Capacitor;
    resetNativeBridgeForTest();
  }
});

test('P13.3: Splash failsafe, LIFO Back stack, 2,000ms double-tap exit, and background flush lifecycle', async () => {
  resetNativeBridgeForTest();

  initNativeSplashFailsafe(500);
  await initEdgeToEdgeSafeAreas();
  assert.equal(getSplashHiddenState().failsafeArmed, true);
  assert.equal(hideNativeSplash(), true);
  assert.equal(hideNativeSplash(), false); // idempotent once hidden
  assert.equal(getSplashHiddenState().hidden, true);

  let closedConflict = false;
  let closedSync = false;
  let closedDrawer = false;
  let clearedTools = false;
  let exitToast = '';
  let exitFlushed = false;

  const baseCtx = (overrides: Partial<Parameters<typeof handleNativeBackButton>[0]>) => ({
    phase: 'playing' as const,
    hasCloudConflict: false,
    cloudSyncModalOpen: false,
    shortcutHelpOpen: false,
    activePreviewAssetId: null,
    hasRunRecap: false,
    hasOfflineReceipt: false,
    photoMode: false,
    visorActive: false,
    exocraftDriving: false,
    movingBuildingId: null,
    activeStampId: null,
    placementCatalogId: null,
    placementType: null,
    activeTerraformTool: 'none' as const,
    flattenMode: false,
    activeDrawer: 'none' as const,
    focusMode: false,
    nowMs: 1000,
    closeCloudConflict: () => {
      closedConflict = true;
    },
    closeCloudSyncModal: () => {
      closedSync = true;
    },
    closeShortcutHelp: () => {},
    closePreviewCard: () => {},
    closeRunRecap: () => {},
    closeOfflineReceipt: () => {},
    exitPhotoMode: () => {},
    exitVisor: () => {},
    exitExocraft: () => {},
    clearPlacementAndTools: () => {
      clearedTools = true;
    },
    closeDrawer: () => {
      closedDrawer = true;
    },
    exitFocusMode: () => {},
    resumeFromPause: () => {},
    showExitPromptToast: (msg: string) => {
      exitToast = msg;
    },
    onFlushBeforeExit: () => {
      exitFlushed = true;
    },
    ...overrides,
  });

  // Top of LIFO wins over lower layers
  const step1 = handleNativeBackButton(
    baseCtx({ hasCloudConflict: true, cloudSyncModalOpen: true, activeDrawer: 'build' }),
  );
  assert.equal(step1.closedLayer, 'cloud_conflict');
  assert.equal(closedConflict, true);

  const step2 = handleNativeBackButton(
    baseCtx({ cloudSyncModalOpen: true, activeDrawer: 'build' }),
  );
  assert.equal(step2.closedLayer, 'cloud_sync');
  assert.equal(closedSync, true);

  const step3 = handleNativeBackButton(
    baseCtx({ placementType: 'habitat', activeDrawer: 'build' }),
  );
  assert.equal(step3.closedLayer, 'active_tool');
  assert.equal(clearedTools, true);

  const step4 = handleNativeBackButton(baseCtx({ activeDrawer: 'build' }));
  assert.equal(step4.closedLayer, 'drawer:build');
  assert.equal(closedDrawer, true);

  // Root: tap 1 arms prompt, tap > 2,000 ms later still arms, tap <= 2,000 ms exits + flushes
  const root1 = handleNativeBackButton(baseCtx({ nowMs: 10_000 }));
  assert.equal(root1.armedExitPrompt, true);
  assert.equal(root1.exited, false);
  assert.ok(exitToast.includes('Back'));

  const rootExpired = handleNativeBackButton(baseCtx({ nowMs: 12_500 }));
  assert.equal(rootExpired.armedExitPrompt, true);
  assert.equal(rootExpired.exited, false);

  const rootConfirm = handleNativeBackButton(baseCtx({ nowMs: 13_400 }));
  assert.equal(rootConfirm.exited, true);
  assert.equal(exitFlushed, true);

  // Lifecycle background flush + foreground notification clear
  let flushRuns = 0;
  registerNativeLifecycleFlushHandler(() => {
    flushRuns += 1;
  });
  const bg = await handleAppStateChange(false);
  assert.equal(bg.flushed, true);
  assert.equal(flushRuns, 1);

  await scheduleOfflineCapNotification({
    title: 'Cap',
    body: 'Full',
    delaySec: 60,
    enabled: true,
  });
  assert.equal(getLocalNotificationDiagnostics().scheduledCount, 1);
  const fg = await handleAppStateChange(true);
  assert.equal(fg.flushed, false);
  assert.equal(getLocalNotificationDiagnostics().scheduledCount, 0);
});

test('P13.4: Opt-in local notifications default disabled with deterministic IDs 1001, 1002, 1003', async () => {
  resetLocalNotificationStateForTest();
  const defaults = createDefaultSettings();
  assert.equal(defaults.notificationsEnabled, false);
  assert.equal(defaults.notifyOnExpedition, true);
  assert.equal(defaults.notifyOnRefiner, true);
  assert.equal(defaults.notifyOnOfflineCap, true);

  assert.equal(getLocalNotificationDiagnostics().coldBootPromptRequested, false);

  const blocked = await scheduleExpeditionNotification({
    title: 'Fleet',
    body: 'Returned',
    delaySec: 30,
    enabled: defaults.notificationsEnabled,
  });
  assert.equal(blocked.scheduled, false);

  const perm = await requestOptInNotificationPermission();
  assert.equal(perm.granted, true);
  assert.equal(getLocalNotificationDiagnostics().explicitPromptCount, 1);

  const exp = await scheduleExpeditionNotification({
    title: 'Frigate ready',
    body: 'Survey done',
    delaySec: 45,
    enabled: true,
  });
  const ref = await scheduleRefinerNotification({
    title: 'Refiner done',
    body: 'Alloy ready',
    delaySec: 45,
    enabled: true,
  });
  const cap = await scheduleOfflineCapNotification({
    title: 'Offline storage full',
    body: 'Collect haul',
    delaySec: 3600,
    enabled: true,
  });

  assert.equal(exp.id, NOTIF_ID_EXPEDITION);
  assert.equal(ref.id, NOTIF_ID_REFINER);
  assert.equal(cap.id, NOTIF_ID_OFFLINE_CAP);
  assert.deepEqual(getLocalNotificationDiagnostics().scheduledIds, [1001, 1002, 1003]);

  await cancelAllColonyNotifications();
  assert.equal(getLocalNotificationDiagnostics().scheduledCount, 0);
});

test('P13.5: Spark cloud sync packer enforces <950 KB limit and strips nativeUri/thumbnails/buffers', async () => {
  const base = makeSave('Cloud Forge');
  base.vaultState.assets.push({
    id: 'v-cloud-1',
    name: 'panel.png',
    assetClass: 'texture',
    ext: 'png',
    mimeType: 'image/png',
    byteSize: 2048,
    sha256: 'abc1234567',
    rarity: 'Rare',
    craftScore: 78,
    legalTrust: 'verified_green',
    licenseLabel: 'CC0 1.0',
    sourceUrl: 'https://polyhaven.com',
    proofNote: '',
    attachedBuildingId: null,
    worldCode: null,
    tileX: null,
    tileZ: null,
    placedAsLandmark: false,
    hasThumbnail: true,
    mobileOptimized: true,
    createdAt: 1750000000000,
    tags: [],
    tuningSubStats: [],
    metrics: { warnings: [] },
  });
  base.musicAudio.trackLibrary.track1 = {
    sha256: 'track1sha',
    title: 'Solar.mp3',
    ext: 'mp3',
    mimeType: 'audio/mpeg',
    byteSize: 4500000,
    durationSec: 180,
    storageMode: 'uri_pointer',
    nativeUri: 'file:///private/var/mobile/track1.mp3',
    addedAt: 1750000000000,
  };

  const packed = await packCloudSyncPayload(base);
  assert.equal(packed.ok, true);
  assert.ok(packed.byteLength < MAX_FIRESTORE_DOC_BYTES);
  assert.equal(packed.packedSave.vaultState.assets[0]?.hasThumbnail, false);
  assert.equal(packed.json.includes('file:///private/var/mobile'), false);

  const hugeNotes = Array.from({ length: 20 }, (_, i) => ({
    id: `oversize-${i}`,
    title: `Note ${i}`,
    category: 'design' as const,
    bodyMarkdown: 'A'.repeat(55_000),
    checklist: [],
    tags: [],
    worldCode: null,
    attachedBuildingId: null,
    attachedAssetId: null,
    pinned: false,
    createdAt: 1750000000000,
    updatedAt: 1750000000000,
  }));
  const oversize = await packCloudSyncPayload({
    ...base,
    vaultState: { ...base.vaultState, notes: hugeNotes },
  });
  assert.equal(oversize.ok, false);
  assert.ok(oversize.byteLength > MAX_FIRESTORE_DOC_BYTES);
});

test('P13.6: Spark REST sync client signs up/in, skips identical hash, throttles 60s, pulls & refreshes tokens', async () => {
  resetCloudSyncRuntimeForTest();
  const prevKey = process.env.VITE_FIREBASE_API_KEY;
  const prevProj = process.env.VITE_FIREBASE_PROJECT_ID;
  process.env.VITE_FIREBASE_API_KEY = 'test-spark-key';
  process.env.VITE_FIREBASE_PROJECT_ID = 'test-spark-project';

  const requests: Array<{ url: string; method: string; auth?: string }> = [];
  let storedDoc: Record<string, unknown> | null = null;
  let force401Once = false;

  setCloudSyncFetchImplementation(async (input, init) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    const headers = (init?.headers ?? {}) as Record<string, string>;
    requests.push({ url, method, auth: headers.Authorization });

    if (url.includes('accounts:signUp')) {
      return new Response(
        JSON.stringify({
          localId: 'uid_spark_1',
          email: 'pilot@simsim.test',
          idToken: 'tok_v1',
          refreshToken: 'ref_v1',
          expiresIn: '3600',
        }),
        { status: 200 },
      );
    }
    if (url.includes('accounts:signInWithPassword')) {
      return new Response(
        JSON.stringify({
          localId: 'uid_spark_1',
          email: 'pilot@simsim.test',
          idToken: 'tok_v2',
          refreshToken: 'ref_v2',
          expiresIn: '3600',
        }),
        { status: 200 },
      );
    }
    if (url.includes('securetoken.googleapis.com')) {
      return new Response(
        JSON.stringify({
          id_token: 'tok_refreshed',
          refresh_token: 'ref_v3',
          user_id: 'uid_spark_1',
          expires_in: '3600',
        }),
        { status: 200 },
      );
    }
    if (url.includes('firestore.googleapis.com')) {
      if (force401Once) {
        force401Once = false;
        return new Response(JSON.stringify({ error: { message: 'UNAUTHENTICATED' } }), {
          status: 401,
        });
      }
      if (method === 'PATCH') {
        storedDoc = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
        return new Response(JSON.stringify(storedDoc), { status: 200 });
      }
      if (method === 'GET') {
        if (!storedDoc) {
          return new Response(JSON.stringify({ error: { status: 'NOT_FOUND' } }), { status: 404 });
        }
        return new Response(JSON.stringify(storedDoc), { status: 200 });
      }
    }
    return new Response('{}', { status: 404 });
  });

  try {
    const up = await signUpWithEmail('pilot@simsim.test', 'StrongPass123!');
    assert.equal(up.ok, true);
    assert.equal(up.session?.uid, 'uid_spark_1');

    const save = makeSave('Orbit One');
    const push1 = await pushCloudSave({ save, nowMs: 1_000_000 });
    assert.equal(push1.ok, true);
    assert.equal(push1.status, 'pushed');
    assert.ok(push1.hash);

    // Same hash skipped without writing
    const skipped = await pushCloudSave({
      save,
      lastHash: push1.hash,
      lastPushAtMs: 1_000_000,
      nowMs: 1_100_000,
    });
    assert.equal(skipped.status, 'skipped_unchanged');

    // Different save within 60,000 ms throttled
    const saveModified = { ...save, colonyName: 'Orbit Two' };
    const throttled = await pushCloudSave({
      save: saveModified,
      lastHash: push1.hash,
      lastPushAtMs: 1_000_000,
      nowMs: 1_000_000 + MIN_CLOUD_PUSH_INTERVAL_MS - 5000,
    });
    assert.equal(throttled.status, 'throttled');

    // Push after 60s with simulated 401 token refresh retry
    force401Once = true;
    const pushRetry = await pushCloudSave({
      save: saveModified,
      lastHash: push1.hash,
      lastPushAtMs: 1_000_000,
      nowMs: 1_000_000 + MIN_CLOUD_PUSH_INTERVAL_MS + 1000,
    });
    assert.equal(pushRetry.status, 'pushed');
    assert.equal(getCloudSession()?.idToken, 'tok_refreshed');

    // Pull restored payload
    const pulled = await pullCloudSave();
    assert.equal(pulled.ok, true);
    assert.equal(pulled.notFound, false);
    assert.equal(pulled.save?.colonyName, 'Orbit Two');

    const signIn = await signInWithEmail('pilot@simsim.test', 'StrongPass123!');
    assert.equal(signIn.ok, true);
    const refreshed = await refreshIdToken();
    assert.equal(refreshed?.idToken, 'tok_refreshed');

    signOutCloud();
    assert.equal(getCloudSession(), null);
  } finally {
    resetCloudSyncRuntimeForTest();
    if (prevKey === undefined) delete process.env.VITE_FIREBASE_API_KEY;
    else process.env.VITE_FIREBASE_API_KEY = prevKey;
    if (prevProj === undefined) delete process.env.VITE_FIREBASE_PROJECT_ID;
    else process.env.VITE_FIREBASE_PROJECT_ID = prevProj;
  }
});

test('P13.7: Cloud conflict resolver & disabled Play Billing v9.1.0 EU fairness gate', () => {
  const localMeta = buildCloudSaveMeta(makeSave('Delta'), 'hash_a', 12_000);
  assert.equal(resolveCloudConflict(localMeta, null), 'push_local');
  assert.equal(resolveCloudConflict(localMeta, { ...localMeta }), 'identical');
  assert.equal(
    resolveCloudConflict(
      { ...localMeta, savedAt: 500_000, totalPlaySeconds: 1200 },
      { ...localMeta, payloadHash: 'hash_b', savedAt: 400_000, totalPlaySeconds: 1000 },
    ),
    'push_local',
  );
  assert.equal(
    resolveCloudConflict(
      { ...localMeta, savedAt: 400_000, totalPlaySeconds: 1000 },
      { ...localMeta, payloadHash: 'hash_b', savedAt: 500_000, totalPlaySeconds: 1200 },
    ),
    'pull_remote',
  );
  assert.equal(
    resolveCloudConflict(
      { ...localMeta, savedAt: 500_000, totalPlaySeconds: 800 },
      { ...localMeta, payloadHash: 'hash_b', savedAt: 400_000, totalPlaySeconds: 1200 },
    ),
    'conflict',
  );

  assert.equal(PLAY_BILLING_ENABLED, false);
  assert.equal(isPlayBillingAvailable(), false);
  assert.equal(PLAY_BILLING_TARGET_VERSION, '9.1.0');
  const status = getPlayBillingStatus();
  assert.equal(status.enabled, false);
  assert.equal(status.compliantCatalogReady, true);

  const offer = preparePlayStoreOffer(PLAY_STORE_FUTURE_COSMETIC_SKUS[0]!);
  assert.equal(offer.billingEnabled, false);
  assert.equal(offer.allowedToDisplay, false);
  assert.equal(offer.card.compliantWithEu2026, true);
});

test('P13.8: Lossless Schema v12 -> v13+ migration and strict UI hygiene across Phase 13 views', () => {
  assert.ok(CURRENT_SCHEMA_VERSION >= 13);

  const v12Save = makeSave('Android Beacon', 12);
  const migrated = migrateSave({
    ...v12Save,
    schemaVersion: 12,
    settings: {
      reducedMotion: v12Save.settings.reducedMotion,
      muted: v12Save.settings.muted,
      volume: v12Save.settings.volume,
      showAllTabs: v12Save.settings.showAllTabs,
      cameraSensitivity: v12Save.settings.cameraSensitivity,
      activeTerraformTool: v12Save.settings.activeTerraformTool,
    },
  });
  assert.ok(migrated);
  assert.equal(migrated.schemaVersion, CURRENT_SCHEMA_VERSION);
  assert.equal(migrated.colonyName, 'Android Beacon');
  assert.equal(migrated.settings.notificationsEnabled, false);
  assert.equal(migrated.settings.notifyOnExpedition, true);
  assert.equal(migrated.settings.notifyOnRefiner, true);
  assert.equal(migrated.settings.notifyOnOfflineCap, true);
  assert.equal(migrated.settings.cloudSyncEnabled, false);
  assert.equal(migrated.settings.cloudSyncLastAt, null);
  assert.equal(migrated.settings.cloudSyncLastHash, null);
  assert.equal(migrated.settings.cloudAccountEmail, null);

  for (const relPath of [
    'src/components/cloud/CloudSyncModal.tsx',
    'src/components/cloud/CloudConflictModal.tsx',
    'src/components/drawers/SettingsDrawer.tsx',
  ]) {
    const src = fs.readFileSync(path.resolve(relPath), 'utf8');
    assert.equal(/\btitle=/.test(src), false, `Native title= forbidden in ${relPath}`);
    assert.equal(/#[0-9a-fA-F]{3,8}\b/.test(src), false, `Raw #hex forbidden in ${relPath}`);
  }
});
