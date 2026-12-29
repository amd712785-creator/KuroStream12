import { Capacitor } from '@capacitor/core';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { db, logFirestoreError, OperationType } from '@/src/lib/firebase';

export type DevicePlatform = 'web' | 'android' | 'ios';

export interface DeviceSessionRecord {
  id: string;
  ownerId: string;
  deviceName: string;
  deviceModel: string;
  platform: DevicePlatform;
  trusted: boolean;
  revoked: boolean;
  lastActiveAt: number;
  createdAt: number;
  updatedAt: number;
  isCurrent: boolean;
}

const DEVICE_ID_STORAGE_KEY = 'cineflix_device_id_v1';
const DEVICE_CUSTOM_NAME_KEY = 'cineflix_device_custom_name_v1';

function generateSafeDeviceId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `dev_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
  }
  return `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function getCurrentDeviceId(): string {
  if (typeof window === 'undefined') return 'dev_ssr';
  try {
    const existing = localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{6,64}$/.test(existing)) {
      return existing;
    }
    const created = generateSafeDeviceId();
    localStorage.setItem(DEVICE_ID_STORAGE_KEY, created);
    return created;
  } catch {
    return generateSafeDeviceId();
  }
}

export function detectCurrentDeviceInfo(): {
  deviceName: string;
  deviceModel: string;
  platform: DevicePlatform;
} {
  if (typeof navigator === 'undefined') {
    return { deviceName: 'Web Browser', deviceModel: 'Unknown', platform: 'web' };
  }
  const ua = navigator.userAgent || '';
  const nativePlatform = Capacitor.isNativePlatform() ? Capacitor.getPlatform() : 'web';
  const platform: DevicePlatform =
    nativePlatform === 'android' || /Android/i.test(ua)
      ? 'android'
      : nativePlatform === 'ios' || /iPhone|iPad|iPod/i.test(ua)
        ? 'ios'
        : 'web';

  let os = 'Unknown OS';
  if (/Android\s+([\d.]+)/i.test(ua)) {
    os = `Android ${RegExp.$1}`;
  } else if (/Android/i.test(ua)) {
    os = 'Android';
  } else if (/iPhone OS\s+([\d_]+)/i.test(ua)) {
    os = `iOS ${RegExp.$1.replace(/_/g, '.')}`;
  } else if (/iPad.*OS\s+([\d_]+)/i.test(ua)) {
    os = `iPadOS ${RegExp.$1.replace(/_/g, '.')}`;
  } else if (/Windows NT 10\.0/i.test(ua)) {
    os = 'Windows 10/11';
  } else if (/Mac OS X\s+([\d_]+)/i.test(ua)) {
    os = `macOS ${RegExp.$1.replace(/_/g, '.')}`;
  } else if (/CrOS/i.test(ua)) {
    os = 'ChromeOS';
  } else if (/Linux/i.test(ua)) {
    os = 'Linux';
  }

  let browser = 'Browser';
  if (Capacitor.isNativePlatform()) {
    browser = 'CINEFLIX App';
  } else if (/Edg\//i.test(ua)) {
    browser = 'Edge';
  } else if (/OPR\/|Opera/i.test(ua)) {
    browser = 'Opera';
  } else if (/Firefox\//i.test(ua)) {
    browser = 'Firefox';
  } else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) {
    browser = 'Chrome';
  } else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) {
    browser = 'Safari';
  }

  // Extract device model hint on Android if present (e.g., "Android 14; Pixel 8 Build/...")
  let model = `${browser} · ${os}`;
  const androidModelMatch = ua.match(/Android[^;)]*;\s*([^;)]+?)(?:\s+Build\/|\))/i);
  if (androidModelMatch && androidModelMatch[1]) {
    const cleaned = androidModelMatch[1].trim().slice(0, 60);
    if (cleaned && cleaned.toLowerCase() !== 'k' && cleaned.toLowerCase() !== 'wv') {
      model = `${cleaned} (${os})`;
    }
  } else if (/iPhone/i.test(ua)) {
    model = `iPhone (${os})`;
  } else if (/iPad/i.test(ua)) {
    model = `iPad (${os})`;
  }

  let customName = '';
  try {
    customName = (localStorage.getItem(DEVICE_CUSTOM_NAME_KEY) || '').trim();
  } catch {
    // ignore
  }

  return {
    deviceName: (customName || `${browser} on ${os}`).slice(0, 80),
    deviceModel: model.slice(0, 100),
    platform,
  };
}

function toMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof (ts as Timestamp).toMillis === 'function') {
    return (ts as Timestamp).toMillis();
  }
  return 0;
}

export async function registerOrHeartbeatCurrentDevice(uid: string): Promise<'ok' | 'revoked' | 'error'> {
  if (!uid || !db) return 'error';
  const deviceId = getCurrentDeviceId();
  const path = `users/${uid}/devices/${deviceId}`;
  const ref = doc(db, path);
  const info = detectCurrentDeviceInfo();

  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        id: deviceId,
        ownerId: uid,
        deviceName: info.deviceName,
        deviceModel: info.deviceModel,
        platform: info.platform,
        trusted: false,
        revoked: false,
        lastActiveAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return 'ok';
    }

    const data = existing.data();
    if (data.revoked === true) {
      return 'revoked';
    }

    await updateDoc(ref, {
      deviceModel: info.deviceModel,
      platform: info.platform,
      lastActiveAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return 'ok';
  } catch (err) {
    const code = (err as { code?: string } | null)?.code || '';
    if (code !== 'unavailable') {
      logFirestoreError(err, OperationType.WRITE, path);
    }
    return 'error';
  }
}

export function subscribeToCurrentDeviceRevocation(
  uid: string,
  onRevoked: () => void
): () => void {
  if (!uid || !db) return () => {};
  const deviceId = getCurrentDeviceId();
  const path = `users/${uid}/devices/${deviceId}`;
  return onSnapshot(
    doc(db, path),
    (snap) => {
      if (snap.exists() && snap.data()?.revoked === true) {
        onRevoked();
      }
    },
    (error) => {
      const code = (error as { code?: string } | null)?.code || '';
      if (code !== 'unavailable' && code !== 'permission-denied') {
        logFirestoreError(error, OperationType.GET, path);
      }
    }
  );
}

export async function listUserDevices(uid: string): Promise<DeviceSessionRecord[]> {
  if (!uid || !db) return [];
  const currentId = getCurrentDeviceId();
  const path = `users/${uid}/devices`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    const items: DeviceSessionRecord[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId || uid),
        deviceName: String(data.deviceName || 'Unknown Device'),
        deviceModel: String(data.deviceModel || 'Unknown Model'),
        platform: (data.platform === 'android' || data.platform === 'ios' ? data.platform : 'web') as DevicePlatform,
        trusted: Boolean(data.trusted),
        revoked: Boolean(data.revoked),
        lastActiveAt: toMillis(data.lastActiveAt),
        createdAt: toMillis(data.createdAt),
        updatedAt: toMillis(data.updatedAt),
        isCurrent: d.id === currentId,
      };
    });
    items.sort((a, b) => {
      if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
      if (a.revoked !== b.revoked) return a.revoked ? 1 : -1;
      return b.lastActiveAt - a.lastActiveAt;
    });
    return items;
  } catch (err) {
    logFirestoreError(err, OperationType.LIST, path);
    throw err;
  }
}

export async function renameDeviceSession(
  uid: string,
  deviceId: string,
  nextName: string
): Promise<void> {
  if (!uid || !db) throw new Error('Sign in required.');
  const trimmed = nextName.trim().slice(0, 80);
  if (trimmed.length < 1) throw new Error('Device name cannot be empty.');
  const path = `users/${uid}/devices/${deviceId}`;
  await updateDoc(doc(db, path), {
    deviceName: trimmed,
    updatedAt: serverTimestamp(),
  });
  if (deviceId === getCurrentDeviceId()) {
    try {
      localStorage.setItem(DEVICE_CUSTOM_NAME_KEY, trimmed);
    } catch {
      // ignore
    }
  }
}

export async function setDeviceTrusted(
  uid: string,
  deviceId: string,
  trusted: boolean
): Promise<void> {
  if (!uid || !db) throw new Error('Sign in required.');
  const path = `users/${uid}/devices/${deviceId}`;
  await updateDoc(doc(db, path), {
    trusted,
    updatedAt: serverTimestamp(),
  });
}

export async function revokeDeviceSession(uid: string, deviceId: string): Promise<void> {
  if (!uid || !db) throw new Error('Sign in required.');
  const path = `users/${uid}/devices/${deviceId}`;
  await updateDoc(doc(db, path), {
    revoked: true,
    trusted: false,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteDeviceSessionRecord(uid: string, deviceId: string): Promise<void> {
  if (!uid || !db) throw new Error('Sign in required.');
  const path = `users/${uid}/devices/${deviceId}`;
  await deleteDoc(doc(db, path));
}

export async function revokeAllOtherDevices(uid: string): Promise<number> {
  if (!uid || !db) throw new Error('Sign in required.');
  const currentId = getCurrentDeviceId();
  const path = `users/${uid}/devices`;
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(50));
  const snap = await getDocs(q);
  const targets = snap.docs.filter((d) => d.id !== currentId && d.data()?.revoked !== true);
  if (targets.length === 0) return 0;

  const batch = writeBatch(db);
  targets.forEach((d) => {
    batch.update(d.ref, {
      revoked: true,
      trusted: false,
      updatedAt: serverTimestamp(),
    });
  });
  await batch.commit();
  return targets.length;
}
