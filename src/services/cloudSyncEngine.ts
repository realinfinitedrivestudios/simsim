import {
  type ColonySaveData,
  migrateSave,
} from '../types/simContract';

/**
 * Optional $0 Firebase Spark Cloud Sync (Identity Toolkit + Firestore REST v1).
 * - Zero monolithic Firebase SDK (pure tiny fetch + 8s AbortController client)
 * - 100% disabled & silent offline unless user explicitly signs in with Email/Password
 * - Strict 950,000-byte single-document cap (zero raw ArrayBuffers, thumbnails, or music bytes)
 * - 60,000 ms write throttle + SHA-256 identical-hash skip
 */

export const MAX_FIRESTORE_DOC_BYTES = 950_000;
export const MIN_CLOUD_PUSH_INTERVAL_MS = 60_000;
export const CLOUD_FETCH_TIMEOUT_MS = 8_000;
const CLOUD_AUTH_STORAGE_KEY = 'simsim_cloud_auth_v1';

export interface CloudFirebaseConfig {
  apiKey: string;
  projectId: string;
}

export interface CloudAuthSession {
  uid: string;
  email: string;
  idToken: string;
  refreshToken: string;
  expiresAtMs: number;
}

export interface CloudSaveMeta {
  schemaVersion: number;
  colonyName: string;
  portalCode: string;
  savedAt: number;
  totalPlaySeconds: number;
  buildingCount: number;
  payloadHash: string;
  byteLength: number;
}

export type CloudConflictResolution =
  | 'identical'
  | 'push_local'
  | 'pull_remote'
  | 'conflict';

export interface PackedCloudPayloadResult {
  ok: boolean;
  reason?: string;
  packedSave: ColonySaveData;
  json: string;
  byteLength: number;
  hash: string;
}

export interface CloudPushResult {
  ok: boolean;
  status: 'pushed' | 'skipped_unchanged' | 'throttled' | 'oversize' | 'not_configured' | 'signed_out' | 'error';
  reason?: string;
  hash?: string;
  byteLength?: number;
  retryAfterMs?: number;
  pushedAtMs?: number;
  meta?: CloudSaveMeta;
}

export interface CloudPullResult {
  ok: boolean;
  notFound: boolean;
  reason?: string;
  meta?: CloudSaveMeta;
  save?: ColonySaveData;
}

type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

let customFetchImpl: FetchLike | null = null;
let inMemorySession: CloudAuthSession | null = null;
let lastThrottlePushAtMs: number | null = null;
let lastPushedHashMemo: string | null = null;

export function setCloudSyncFetchImplementation(fn: FetchLike | null): void {
  customFetchImpl = fn;
}

export function resetCloudSyncRuntimeForTest(): void {
  customFetchImpl = null;
  inMemorySession = null;
  lastThrottlePushAtMs = null;
  lastPushedHashMemo = null;
}

function getFetch(): FetchLike {
  if (customFetchImpl) return customFetchImpl;
  return fetch;
}

export function getFirebaseCloudConfig(): CloudFirebaseConfig {
  const viteEnv =
    typeof import.meta !== 'undefined' &&
    (import.meta as unknown as { env?: Record<string, unknown> }).env
      ? (import.meta as unknown as { env: Record<string, unknown> }).env
      : {};

  const procEnv =
    typeof process !== 'undefined' && process.env ? process.env : {};

  const apiKey = String(
    viteEnv.VITE_FIREBASE_API_KEY ?? procEnv.VITE_FIREBASE_API_KEY ?? '',
  ).trim();
  const projectId = String(
    viteEnv.VITE_FIREBASE_PROJECT_ID ?? procEnv.VITE_FIREBASE_PROJECT_ID ?? '',
  ).trim();

  return { apiKey, projectId };
}

export function isCloudSyncConfigured(): boolean {
  const cfg = getFirebaseCloudConfig();
  return cfg.apiKey.length > 0 && cfg.projectId.length > 0;
}

export function getCloudSession(): CloudAuthSession | null {
  if (inMemorySession) return inMemorySession;
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(CLOUD_AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CloudAuthSession;
    if (parsed && parsed.uid && parsed.idToken && parsed.email) {
      inMemorySession = parsed;
      return parsed;
    }
  } catch {
    // Ignore storage read failure
  }
  return null;
}

function persistCloudSession(session: CloudAuthSession | null): void {
  inMemorySession = session;
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    if (!session) {
      window.localStorage.removeItem(CLOUD_AUTH_STORAGE_KEY);
    } else {
      window.localStorage.setItem(CLOUD_AUTH_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function signOutCloud(): void {
  persistCloudSession(null);
  lastThrottlePushAtMs = null;
  lastPushedHashMemo = null;
}

async function fetchJsonTimeout<T>(url: string, init: RequestInit): Promise<{ status: number; ok: boolean; data: T }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CLOUD_FETCH_TIMEOUT_MS);
  try {
    const res = await getFetch()(url, {
      ...init,
      signal: controller.signal,
    });
    let data = {} as T;
    try {
      data = (await res.json()) as T;
    } catch {
      // Ignore empty body
    }
    return { status: res.status, ok: res.ok, data };
  } finally {
    clearTimeout(timer);
  }
}

export async function computeStringSha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    const digest = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < bytes.length; i++) {
    h1 ^= bytes[i]!;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= bytes[i]! + (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`.repeat(4);
}

/**
 * Deeply strips any accidental binary buffers, typed arrays, thumbnails, or data URLs
 * so cloud sync strictly stores lean metadata (< 950,000 bytes).
 */
function stripBinaryFieldsForCloud(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (value instanceof ArrayBuffer || ArrayBuffer.isView(value)) {
    return undefined;
  }
  if (typeof value === 'string') {
    if (value.startsWith('data:') && value.length > 256) {
      return '[stripped_binary_url]';
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value
      .map((item) => stripBinaryFieldsForCloud(item))
      .filter((item) => item !== undefined);
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (
        k === 'buffer' ||
        k === 'thumbnailBuffer' ||
        k === 'thumbBuffer' ||
        k === 'rawBytes' ||
        k === 'binary' ||
        k === 'blobUrl' ||
        k === 'nativeUri'
      ) {
        continue;
      }
      const cleaned = stripBinaryFieldsForCloud(v);
      if (cleaned !== undefined) {
        out[k] = cleaned;
      }
    }
    return out;
  }
  return value;
}

export async function packCloudSyncPayload(save: ColonySaveData): Promise<PackedCloudPayloadResult> {
  const sanitizedRaw = stripBinaryFieldsForCloud({
    ...save,
    vaultState: {
      ...save.vaultState,
      assets: save.vaultState.assets.map((a) => ({
        ...a,
        hasThumbnail: false,
      })),
    },
    musicAudio: {
      ...save.musicAudio,
      trackLibrary: Object.fromEntries(
        Object.entries(save.musicAudio.trackLibrary).map(([sha, meta]) => [
          sha,
          {
            sha256: meta.sha256,
            title: meta.title,
            ext: meta.ext,
            mimeType: meta.mimeType,
            byteSize: meta.byteSize,
            durationSec: meta.durationSec,
            storageMode: meta.storageMode === 'memory' ? 'idb_blob' : meta.storageMode,
            addedAt: meta.addedAt,
          },
        ]),
      ),
    },
  });

  const packedSave = migrateSave(sanitizedRaw) ?? save;
  const json = JSON.stringify(packedSave);
  const byteLength = new TextEncoder().encode(json).byteLength;
  const hash = await computeStringSha256Hex(json);

  if (byteLength > MAX_FIRESTORE_DOC_BYTES) {
    return {
      ok: false,
      reason: `Cloud payload (${(byteLength / 1024).toFixed(1)} KB) exceeds ${(MAX_FIRESTORE_DOC_BYTES / 1024).toFixed(0)} KB Spark document cap`,
      packedSave,
      json,
      byteLength,
      hash,
    };
  }

  return {
    ok: true,
    packedSave,
    json,
    byteLength,
    hash,
  };
}

export function buildCloudSaveMeta(
  save: ColonySaveData,
  hash: string,
  byteLength?: number,
): CloudSaveMeta {
  const safeByteLength =
    typeof byteLength === 'number'
      ? byteLength
      : new TextEncoder().encode(JSON.stringify(save)).byteLength;
  return {
    schemaVersion: save.schemaVersion,
    colonyName: save.colonyName,
    portalCode: save.universe.activePortalCode || save.seed,
    savedAt: save.savedAt,
    totalPlaySeconds: Number(save.totalPlaySeconds.toFixed(1)),
    buildingCount: save.buildings.length,
    payloadHash: hash,
    byteLength: safeByteLength,
  };
}

/**
 * Deterministic Cloud Conflict Resolver:
 * - 'identical': matching payload hashes
 * - 'push_local': no remote save or local timestamp & playtime are both strictly ahead (> 5s margin)
 * - 'pull_remote': remote timestamp & playtime are both strictly ahead (> 5s margin)
 * - 'conflict': diverged offline states across devices requiring symmetrical user prompt
 */
export function resolveCloudConflict(
  localMeta: CloudSaveMeta,
  remoteMeta: CloudSaveMeta | null,
): CloudConflictResolution {
  if (!remoteMeta) return 'push_local';
  if (localMeta.payloadHash === remoteMeta.payloadHash) return 'identical';

  const localTimeAhead = localMeta.savedAt > remoteMeta.savedAt + 5_000;
  const remoteTimeAhead = remoteMeta.savedAt > localMeta.savedAt + 5_000;

  if (localTimeAhead && localMeta.totalPlaySeconds >= remoteMeta.totalPlaySeconds) {
    return 'push_local';
  }
  if (remoteTimeAhead && remoteMeta.totalPlaySeconds >= localMeta.totalPlaySeconds) {
    return 'pull_remote';
  }
  return 'conflict';
}

interface FirebaseAuthErrorResponse {
  error?: { message?: string };
}

interface FirebaseAuthSuccessResponse {
  localId: string;
  email: string;
  idToken: string;
  refreshToken: string;
  expiresIn: string;
}

export async function signUpWithEmail(
  email: string,
  password: string,
): Promise<{ ok: boolean; session?: CloudAuthSession; reason?: string }> {
  const cfg = getFirebaseCloudConfig();
  if (!cfg.apiKey || !cfg.projectId) {
    return { ok: false, reason: 'Firebase Spark env variables are not configured' };
  }
  try {
    const res = await fetchJsonTimeout<FirebaseAuthSuccessResponse & FirebaseAuthErrorResponse>(
      `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${encodeURIComponent(cfg.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password, returnSecureToken: true }),
      },
    );
    if (!res.ok || !res.data.idToken) {
      return { ok: false, reason: res.data.error?.message || `Auth failed (${res.status})` };
    }
    const session: CloudAuthSession = {
      uid: res.data.localId,
      email: res.data.email || email.trim(),
      idToken: res.data.idToken,
      refreshToken: res.data.refreshToken,
      expiresAtMs: Date.now() + Number(res.data.expiresIn || 3600) * 1000,
    };
    persistCloudSession(session);
    return { ok: true, session };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function signInWithEmail(
  email: string,
  password: string,
): Promise<{ ok: boolean; session?: CloudAuthSession; reason?: string }> {
  const cfg = getFirebaseCloudConfig();
  if (!cfg.apiKey || !cfg.projectId) {
    return { ok: false, reason: 'Firebase Spark env variables are not configured' };
  }
  try {
    const res = await fetchJsonTimeout<FirebaseAuthSuccessResponse & FirebaseAuthErrorResponse>(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(cfg.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password, returnSecureToken: true }),
      },
    );
    if (!res.ok || !res.data.idToken) {
      return { ok: false, reason: res.data.error?.message || `Sign-in failed (${res.status})` };
    }
    const session: CloudAuthSession = {
      uid: res.data.localId,
      email: res.data.email || email.trim(),
      idToken: res.data.idToken,
      refreshToken: res.data.refreshToken,
      expiresAtMs: Date.now() + Number(res.data.expiresIn || 3600) * 1000,
    };
    persistCloudSession(session);
    return { ok: true, session };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function refreshIdToken(): Promise<CloudAuthSession | null> {
  const cfg = getFirebaseCloudConfig();
  const cur = getCloudSession();
  if (!cfg.apiKey || !cur?.refreshToken) return null;
  try {
    const res = await fetchJsonTimeout<{
      id_token?: string;
      refresh_token?: string;
      user_id?: string;
      expires_in?: string;
    }>(
      `https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(cfg.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(cur.refreshToken)}`,
      },
    );
    if (!res.ok || !res.data.id_token) return null;
    const next: CloudAuthSession = {
      uid: res.data.user_id || cur.uid,
      email: cur.email,
      idToken: res.data.id_token,
      refreshToken: res.data.refresh_token || cur.refreshToken,
      expiresAtMs: Date.now() + Number(res.data.expires_in || 3600) * 1000,
    };
    persistCloudSession(next);
    return next;
  } catch {
    return null;
  }
}

function getFirestoreDocUrl(projectId: string, uid: string): string {
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/users/${encodeURIComponent(uid)}/saves/simsim_meta_v1`;
}

interface FirestoreDocResponse {
  fields?: {
    schemaVersion?: { integerValue?: string };
    colonyName?: { stringValue?: string };
    portalCode?: { stringValue?: string };
    savedAt?: { integerValue?: string };
    totalPlaySeconds?: { doubleValue?: number };
    buildingCount?: { integerValue?: string };
    payloadHash?: { stringValue?: string };
    byteLength?: { integerValue?: string };
    payloadJson?: { stringValue?: string };
  };
  error?: { message?: string; status?: string };
}

export async function pushCloudSave(opts: {
  save: ColonySaveData;
  lastHash?: string | null;
  lastPushAtMs?: number | null;
  force?: boolean;
  nowMs?: number;
}): Promise<CloudPushResult> {
  const nowMs = opts.nowMs ?? Date.now();
  const packed = await packCloudSyncPayload(opts.save);
  if (!packed.ok) {
    return {
      ok: false,
      status: 'oversize',
      reason: packed.reason,
      hash: packed.hash,
      byteLength: packed.byteLength,
    };
  }

  const effectiveLastHash = opts.lastHash ?? lastPushedHashMemo;
  if (!opts.force && effectiveLastHash && effectiveLastHash === packed.hash) {
    return {
      ok: true,
      status: 'skipped_unchanged',
      reason: 'Save matches latest synced hash',
      hash: packed.hash,
      byteLength: packed.byteLength,
    };
  }

  const effectiveLastAt = opts.lastPushAtMs ?? lastThrottlePushAtMs;
  if (!opts.force && effectiveLastAt !== null && nowMs - effectiveLastAt < MIN_CLOUD_PUSH_INTERVAL_MS) {
    const retryAfterMs = MIN_CLOUD_PUSH_INTERVAL_MS - (nowMs - effectiveLastAt);
    return {
      ok: true,
      status: 'throttled',
      reason: 'Cloud push throttled to conserve Spark daily write quota',
      hash: packed.hash,
      byteLength: packed.byteLength,
      retryAfterMs,
    };
  }

  const cfg = getFirebaseCloudConfig();
  if (!cfg.apiKey || !cfg.projectId) {
    return {
      ok: false,
      status: 'not_configured',
      reason: 'Firebase Spark keys not set',
      hash: packed.hash,
      byteLength: packed.byteLength,
    };
  }

  let session = getCloudSession();
  if (!session) {
    return {
      ok: false,
      status: 'signed_out',
      reason: 'Sign in with Email/Password first to sync cloud metadata',
      hash: packed.hash,
      byteLength: packed.byteLength,
    };
  }

  if (Date.now() > session.expiresAtMs - 30_000) {
    session = (await refreshIdToken()) ?? session;
  }

  const meta = buildCloudSaveMeta(packed.packedSave, packed.hash, packed.byteLength);
  const body = {
    fields: {
      schemaVersion: { integerValue: String(meta.schemaVersion) },
      colonyName: { stringValue: meta.colonyName },
      portalCode: { stringValue: meta.portalCode },
      savedAt: { integerValue: String(Math.round(meta.savedAt)) },
      totalPlaySeconds: { doubleValue: meta.totalPlaySeconds },
      buildingCount: { integerValue: String(meta.buildingCount) },
      payloadHash: { stringValue: meta.payloadHash },
      byteLength: { integerValue: String(meta.byteLength) },
      payloadJson: { stringValue: packed.json },
    },
  };

  try {
    const docUrl = getFirestoreDocUrl(cfg.projectId, session.uid);
    let res = await fetchJsonTimeout<FirestoreDocResponse>(docUrl, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.idToken}`,
      },
      body: JSON.stringify(body),
    });

    if (res.status === 401) {
      const refreshed = await refreshIdToken();
      if (refreshed) {
        res = await fetchJsonTimeout<FirestoreDocResponse>(docUrl, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${refreshed.idToken}`,
          },
          body: JSON.stringify(body),
        });
      }
    }

    if (!res.ok) {
      return {
        ok: false,
        status: 'error',
        reason: res.data.error?.message || `Firestore write failed (${res.status})`,
        hash: packed.hash,
        byteLength: packed.byteLength,
      };
    }

    lastThrottlePushAtMs = nowMs;
    lastPushedHashMemo = packed.hash;

    return {
      ok: true,
      status: 'pushed',
      hash: packed.hash,
      byteLength: packed.byteLength,
      pushedAtMs: nowMs,
      meta,
    };
  } catch (err) {
    return {
      ok: false,
      status: 'error',
      reason: err instanceof Error ? err.message : 'Cloud upload failed',
      hash: packed.hash,
      byteLength: packed.byteLength,
    };
  }
}

export async function pullCloudSave(): Promise<CloudPullResult> {
  const cfg = getFirebaseCloudConfig();
  if (!cfg.apiKey || !cfg.projectId) {
    return { ok: false, notFound: false, reason: 'Firebase Spark keys not set' };
  }

  let session = getCloudSession();
  if (!session) {
    return { ok: false, notFound: false, reason: 'Sign in with Email/Password first' };
  }

  if (Date.now() > session.expiresAtMs - 30_000) {
    session = (await refreshIdToken()) ?? session;
  }

  try {
    const docUrl = getFirestoreDocUrl(cfg.projectId, session.uid);
    let res = await fetchJsonTimeout<FirestoreDocResponse>(docUrl, {
      method: 'GET',
      headers: { Authorization: `Bearer ${session.idToken}` },
    });

    if (res.status === 401) {
      const refreshed = await refreshIdToken();
      if (refreshed) {
        res = await fetchJsonTimeout<FirestoreDocResponse>(docUrl, {
          method: 'GET',
          headers: { Authorization: `Bearer ${refreshed.idToken}` },
        });
      }
    }

    if (res.status === 404) {
      return { ok: true, notFound: true };
    }

    if (!res.ok || !res.data.fields?.payloadJson?.stringValue) {
      return {
        ok: false,
        notFound: false,
        reason: res.data.error?.message || `Cloud fetch failed (${res.status})`,
      };
    }

    const jsonStr = res.data.fields.payloadJson.stringValue;
    const migrated = migrateSave(JSON.parse(jsonStr));
    if (!migrated) {
      return { ok: false, notFound: false, reason: 'Cloud payload failed schema migration' };
    }

    const hash = res.data.fields.payloadHash?.stringValue || (await computeStringSha256Hex(jsonStr));
    const byteLength = Number(res.data.fields.byteLength?.integerValue ?? new TextEncoder().encode(jsonStr).byteLength);
    const meta = buildCloudSaveMeta(migrated, hash, byteLength);

    return {
      ok: true,
      notFound: false,
      meta,
      save: migrated,
    };
  } catch (err) {
    return {
      ok: false,
      notFound: false,
      reason: err instanceof Error ? err.message : 'Cloud pull error',
    };
  }
}
