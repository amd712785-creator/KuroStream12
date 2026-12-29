import { deleteUser, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '@/src/lib/firebase';
import {
  ADVANCED_SETTINGS_STORAGE_KEY,
  clearStoredSearchHistory,
  getAdvancedSettings,
  getSearchHistoryEntries,
  LAST_ROUTE_STORAGE_KEY,
} from '@/src/services/advancedSettingsService';
import { listUserDevices } from '@/src/services/deviceSessionService';
import type { LibraryAnimeItem, UserProfileSlot, WatchHistoryItem } from '@/src/types/anime';

function downloadJsonFile(fileName: string, payload: unknown): void {
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function exportWatchlistJson(input: {
  watchlist: LibraryAnimeItem[];
  favorites: LibraryAnimeItem[];
  profileName: string;
}): number {
  const payload = {
    app: 'CINEFLIX',
    exportType: 'watchlist',
    exportedAt: new Date().toISOString(),
    profile: input.profileName,
    counts: {
      watchlist: input.watchlist.length,
      favorites: input.favorites.length,
    },
    watchlist: input.watchlist,
    favorites: input.favorites,
  };
  const dateStamp = new Date().toISOString().slice(0, 10);
  downloadJsonFile(`cineflix-watchlist-${dateStamp}.json`, payload);
  return input.watchlist.length + input.favorites.length;
}

export async function exportPersonalDataJson(input: {
  user: User | null;
  profileName: string;
  profiles: UserProfileSlot[];
  watchlist: LibraryAnimeItem[];
  favorites: LibraryAnimeItem[];
  history: WatchHistoryItem[];
}): Promise<{ sizeBytes: number; sections: number }> {
  let cloudProfile: Record<string, unknown> | null = null;
  let devices: unknown[] = [];
  let watchLogs: unknown[] = [];

  if (input.user && db) {
    try {
      const userSnap = await getDoc(doc(db, 'users', input.user.uid));
      cloudProfile = userSnap.exists() ? (userSnap.data() as Record<string, unknown>) : null;
    } catch {
      cloudProfile = null;
    }
    try {
      devices = await listUserDevices(input.user.uid);
    } catch {
      devices = [];
    }
    try {
      const logsQ = query(
        collection(db, `users/${input.user.uid}/watchLogs`),
        where('ownerId', '==', input.user.uid),
        limit(200)
      );
      const logsSnap = await getDocs(logsQ);
      watchLogs = logsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    } catch {
      watchLogs = [];
    }
  }

  const payload = {
    app: 'CINEFLIX',
    exportType: 'personal-data',
    exportedAt: new Date().toISOString(),
    account: input.user
      ? {
          uid: input.user.uid,
          email: input.user.email,
          displayName: input.user.displayName,
          emailVerified: input.user.emailVerified,
        }
      : { mode: 'guest' },
    activeProfile: input.profileName,
    cloudProfile,
    profiles: input.profiles,
    watchlist: input.watchlist,
    favorites: input.favorites,
    watchHistory: input.history,
    watchLogs,
    searchHistory: getSearchHistoryEntries(),
    devices,
    advancedSettings: getAdvancedSettings(),
  };

  const json = JSON.stringify(payload, null, 2);
  const dateStamp = new Date().toISOString().slice(0, 10);
  downloadJsonFile(`cineflix-personal-data-${dateStamp}.json`, payload);
  return { sizeBytes: json.length, sections: 9 };
}

async function deleteSubcollectionDocs(
  uid: string,
  subcollectionPath: string,
  requiresOwnerField = true
): Promise<number> {
  if (!db) return 0;
  let deleted = 0;
  const colRef = collection(db, subcollectionPath);
  const q = requiresOwnerField
    ? query(colRef, where('ownerId', '==', uid), limit(150))
    : query(colRef, limit(150));

  while (true) {
    const snap = await getDocs(q);
    if (snap.empty) break;
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    deleted += snap.docs.length;
    if (snap.docs.length < 150) break;
  }
  return deleted;
}

export async function clearAllPlaybackActivity(uid: string | null | undefined): Promise<{
  historyDeleted: number;
  watchLogsDeleted: number;
}> {
  if (!uid || !db) {
    return { historyDeleted: 0, watchLogsDeleted: 0 };
  }
  const historyDeleted = await deleteSubcollectionDocs(uid, `users/${uid}/history`, true).catch(() => 0);
  const watchLogsDeleted = await deleteSubcollectionDocs(uid, `users/${uid}/watchLogs`, true).catch(() => 0);
  return { historyDeleted, watchLogsDeleted };
}

export async function deleteAccountAndData(
  user: User,
  clearLocalHistoryFn?: () => Promise<void>
): Promise<{ ok: boolean; requiresRecentLogin?: boolean; deletedDocs: number; message: string }> {
  let deletedDocs = 0;
  const uid = user.uid;

  if (db) {
    const subcollections = [
      'watchlist',
      'favorites',
      'favoriteCharacters',
      'history',
      'watchLogs',
      'watchActivity',
      'notifications',
      'notificationStates',
      'fcmTokens',
      'notificationReminders',
      'settings',
      'devices',
      'xpHistory',
    ];

    for (const sub of subcollections) {
      try {
        deletedDocs += await deleteSubcollectionDocs(uid, `users/${uid}/${sub}`, true);
      } catch {
        // continue cleaning remaining subcollections
      }
    }

    // Delete secondary profiles and their isolated subcollections
    try {
      const profilesSnap = await getDocs(
        query(collection(db, `users/${uid}/profiles`), where('ownerId', '==', uid), limit(20))
      );
      for (const pDoc of profilesSnap.docs) {
        for (const nested of ['watchlist', 'favorites', 'history']) {
          try {
            deletedDocs += await deleteSubcollectionDocs(
              uid,
              `users/${uid}/profiles/${pDoc.id}/${nested}`,
              true
            );
          } catch {
            // continue
          }
        }
        await deleteDoc(pDoc.ref).catch(() => {});
        deletedDocs += 1;
      }
    } catch {
      // continue
    }

    // Delete main user profile document & active session doc
    await deleteDoc(doc(db, 'active_sessions', uid)).catch(() => {});
    await deleteDoc(doc(db, 'users', uid)).catch(() => {});
    deletedDocs += 1;
  }

  // Clear local data
  clearStoredSearchHistory();
  await clearLocalHistoryFn?.().catch(() => {});
  try {
    localStorage.removeItem(ADVANCED_SETTINGS_STORAGE_KEY);
    localStorage.removeItem(LAST_ROUTE_STORAGE_KEY);
    localStorage.removeItem('cineflix_device_custom_name_v1');
  } catch {
    // ignore
  }

  try {
    await deleteUser(user);
    return {
      ok: true,
      deletedDocs,
      message: 'Your account and stored data have been permanently deleted.',
    };
  } catch (err) {
    const code = (err as { code?: string } | null)?.code || '';
    if (code === 'auth/requires-recent-login') {
      return {
        ok: false,
        requiresRecentLogin: true,
        deletedDocs,
        message:
          'Your Firestore data was deleted, but deleting your Firebase login requires a fresh sign-in. Please sign in again and repeat account deletion.',
      };
    }
    throw err;
  }
}
