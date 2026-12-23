import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { resolveApiUrl } from '@/src/config/env';
import { db, logFirestoreError, OperationType } from '@/src/lib/firebase';
import type {
  GlobalNotificationRecord,
  LibraryAnimeItem,
  MergedCalendarEvent,
  NotificationCategory,
  NotificationCategorySettings,
  NotificationContentType,
  NotificationDigestFrequency,
  NotificationReminderRecord,
  NotificationSchedulePreferences,
  NotificationSoundOption,
  NotificationTargetType,
  UnifiedNotificationItem,
  UserNotificationPreferences,
  UserNotificationStateRecord,
  UserPersonalNotification,
} from '@/src/types/anime';

export const NOTIFICATION_CATEGORY_LABELS: Record<NotificationCategory, string> = {
  new_episode: 'New Episode',
  new_release: 'New Release',
  new_movie: 'New Movie',
  new_content: 'New Content',
  app_update: 'App Update',
  admin_announcement: 'Admin Announcement',
  maintenance: 'Maintenance',
  service_alert: 'Service Alert',
  account_alert: 'Account Alert',
};

export const ALL_NOTIFICATION_CATEGORIES: NotificationCategory[] = [
  'new_episode',
  'new_release',
  'new_movie',
  'new_content',
  'app_update',
  'admin_announcement',
  'maintenance',
  'service_alert',
  'account_alert',
];

export const DEFAULT_ENABLED_CATEGORIES: Record<NotificationCategory, boolean> = {
  new_episode: true,
  new_release: true,
  new_movie: true,
  new_content: true,
  app_update: true,
  admin_announcement: true,
  maintenance: true,
  service_alert: true,
  account_alert: true,
};

export const DEFAULT_USER_NOTIFICATION_PREFERENCES: UserNotificationPreferences = {
  ...DEFAULT_ENABLED_CATEGORIES,
};

export const DEFAULT_NOTIFICATION_SCHEDULE: NotificationSchedulePreferences = {
  enabled: true,
  quietHoursEnabled: false,
  quietHoursStart: '23:00',
  quietHoursEnd: '07:00',
  sound: 'cineflix_pulse',
  posterNotificationsEnabled: true,
  digestFrequency: 'off',
  dailyDigestTime: '20:00',
  weeklyDigestDay: 5, // Friday
  remindBeforeEpisode: true,
  reminderLeadMinutes: 30,
  snoozeMinutes: 60,
};

export const VALID_NOTIFICATION_SOUNDS = new Set<NotificationSoundOption>([
  'cineflix_pulse',
  'cinematic_chime',
  'subtle_ping',
  'default',
  'silent',
]);

export const VALID_DIGEST_FREQUENCIES = new Set<NotificationDigestFrequency>([
  'off',
  'daily',
  'weekly',
]);

export const NOTIFICATION_SOUND_OPTIONS: Array<{
  id: NotificationSoundOption;
  label: string;
  description: string;
  channelId: string;
}> = [
  {
    id: 'cineflix_pulse',
    label: 'CINEFLIX Pulse',
    description: 'Signature deep theater double-pulse',
    channelId: 'cineflix_pulse_channel',
  },
  {
    id: 'cinematic_chime',
    label: 'Cinematic Chime',
    description: 'Smooth ascending shimmer chord',
    channelId: 'cineflix_chime_channel',
  },
  {
    id: 'subtle_ping',
    label: 'Subtle Ping',
    description: 'Minimal crisp glass tone',
    channelId: 'cineflix_streaming_channel',
  },
  {
    id: 'default',
    label: 'System Default',
    description: 'Standard two-note notification chime',
    channelId: 'cineflix_streaming_channel',
  },
  {
    id: 'silent',
    label: 'Silent',
    description: 'Visual alerts only without sound',
    channelId: 'cineflix_silent_channel',
  },
];

export const DIGEST_FREQUENCY_OPTIONS: Array<{
  id: NotificationDigestFrequency;
  label: string;
  description: string;
}> = [
  { id: 'off', label: 'Real-Time', description: 'Deliver alerts as soon as they arrive' },
  { id: 'daily', label: 'Daily Digest', description: 'Bundle releases into one daily summary' },
  { id: 'weekly', label: 'Weekly Digest', description: 'Receive one curated roundup each week' },
];

export const WEEKDAY_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 0, label: 'Sunday' },
  { value: 1, label: 'Monday' },
  { value: 2, label: 'Tuesday' },
  { value: 3, label: 'Wednesday' },
  { value: 4, label: 'Thursday' },
  { value: 5, label: 'Friday' },
  { value: 6, label: 'Saturday' },
];

const TIME_HH_MM_RE = /^[0-2][0-9]:[0-5][0-9]$/;
const VALID_CONTENT_TYPES = new Set<NotificationContentType>([
  'anime',
  'movie',
  'episode',
  'series',
  'announcement',
]);

export function sanitizeNotificationSchedule(
  raw: unknown
): Partial<NotificationSchedulePreferences> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const r = raw as Record<string, unknown>;
  const out: Partial<NotificationSchedulePreferences> = {};

  if (typeof r.enabled === 'boolean') out.enabled = r.enabled;
  if (typeof r.quietHoursEnabled === 'boolean') out.quietHoursEnabled = r.quietHoursEnabled;
  if (typeof r.quietHoursStart === 'string' && TIME_HH_MM_RE.test(r.quietHoursStart)) {
    out.quietHoursStart = r.quietHoursStart;
  }
  if (typeof r.quietHoursEnd === 'string' && TIME_HH_MM_RE.test(r.quietHoursEnd)) {
    out.quietHoursEnd = r.quietHoursEnd;
  }
  if (typeof r.sound === 'string' && VALID_NOTIFICATION_SOUNDS.has(r.sound as NotificationSoundOption)) {
    out.sound = r.sound as NotificationSoundOption;
  }
  if (typeof r.posterNotificationsEnabled === 'boolean') {
    out.posterNotificationsEnabled = r.posterNotificationsEnabled;
  }
  if (
    typeof r.digestFrequency === 'string' &&
    VALID_DIGEST_FREQUENCIES.has(r.digestFrequency as NotificationDigestFrequency)
  ) {
    out.digestFrequency = r.digestFrequency as NotificationDigestFrequency;
  }
  if (typeof r.dailyDigestTime === 'string' && TIME_HH_MM_RE.test(r.dailyDigestTime)) {
    out.dailyDigestTime = r.dailyDigestTime;
  }
  if (typeof r.weeklyDigestDay === 'number' && Number.isFinite(r.weeklyDigestDay)) {
    const day = Math.round(r.weeklyDigestDay);
    if (day >= 0 && day <= 6) out.weeklyDigestDay = day;
  }
  if (typeof r.remindBeforeEpisode === 'boolean') {
    out.remindBeforeEpisode = r.remindBeforeEpisode;
  }
  if (typeof r.reminderLeadMinutes === 'number' && Number.isFinite(r.reminderLeadMinutes)) {
    out.reminderLeadMinutes = Math.max(0, Math.min(1440, Math.round(r.reminderLeadMinutes)));
  }
  if (typeof r.snoozeMinutes === 'number' && Number.isFinite(r.snoozeMinutes)) {
    out.snoozeMinutes = Math.max(5, Math.min(1440, Math.round(r.snoozeMinutes)));
  }

  return out;
}

export function resolveNotificationSchedule(
  partial?: Partial<NotificationSchedulePreferences> | null
): NotificationSchedulePreferences {
  return {
    ...DEFAULT_NOTIFICATION_SCHEDULE,
    ...(partial || {}),
  };
}

export function isWithinQuietHours(
  schedule: NotificationSchedulePreferences,
  nowDate: Date = new Date()
): boolean {
  if (!schedule.enabled || !schedule.quietHoursEnabled) return false;
  const parseMinutes = (hhmm: string): number => {
    const [h, m] = hhmm.split(':').map((n) => Number(n));
    if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
    return h * 60 + m;
  };
  const startMin = parseMinutes(schedule.quietHoursStart);
  const endMin = parseMinutes(schedule.quietHoursEnd);
  const currentMin = nowDate.getHours() * 60 + nowDate.getMinutes();

  if (startMin === endMin) return false;
  if (startMin < endMin) {
    return currentMin >= startMin && currentMin < endMin;
  }
  // Overnight quiet window (e.g. 23:00 -> 07:00)
  return currentMin >= startMin || currentMin < endMin;
}

export function getChannelIdForSound(sound: NotificationSoundOption): string {
  const match = NOTIFICATION_SOUND_OPTIONS.find((s) => s.id === sound);
  return match?.channelId || 'cineflix_streaming_channel';
}

export function resolveNotificationRoute(item: {
  actionUrl?: string;
  animeId?: number;
  movieId?: string;
  contentType?: NotificationContentType;
  contentId?: string;
}): string {
  if (item.actionUrl && item.actionUrl.trim()) {
    return item.actionUrl.trim();
  }
  if (item.movieId && item.movieId.trim()) {
    return `/movie/${encodeURIComponent(item.movieId.trim())}`;
  }
  if (item.contentType === 'movie' && item.contentId) {
    return `/movie/${encodeURIComponent(item.contentId.trim())}`;
  }
  if (item.contentType === 'series' && item.contentId) {
    return `/animeworld-india/series/${encodeURIComponent(item.contentId.trim())}`;
  }
  if (typeof item.animeId === 'number' && item.animeId > 0) {
    return `/anime/${item.animeId}`;
  }
  return '/notifications';
}

export function resolveNotificationWatchRoute(item: {
  actionUrl?: string;
  animeId?: number;
  movieId?: string;
  episodeNumber?: number;
  contentType?: NotificationContentType;
  contentId?: string;
}): string {
  if (item.movieId && item.movieId.trim()) {
    return `/movie/watch/${encodeURIComponent(item.movieId.trim())}`;
  }
  if (item.contentType === 'movie' && item.contentId) {
    return `/movie/watch/${encodeURIComponent(item.contentId.trim())}`;
  }
  if (typeof item.animeId === 'number' && item.animeId > 0) {
    if (typeof item.episodeNumber === 'number' && item.episodeNumber > 0) {
      return `/anime/${item.animeId}?ep=${item.episodeNumber}`;
    }
    return `/anime/${item.animeId}`;
  }
  if (item.actionUrl && item.actionUrl.trim()) {
    return item.actionUrl.trim();
  }
  return '/notifications';
}

export function inferContentType(item: {
  contentType?: NotificationContentType;
  category: NotificationCategory;
  movieId?: string;
  episodeNumber?: number;
  animeId?: number;
}): NotificationContentType {
  if (item.contentType && VALID_CONTENT_TYPES.has(item.contentType)) return item.contentType;
  if (item.movieId || item.category === 'new_movie') return 'movie';
  if (item.episodeNumber || item.category === 'new_episode') return 'episode';
  if (item.animeId || item.category === 'new_release') return 'anime';
  return 'announcement';
}

export interface NotificationGroupBucket {
  groupKey: string;
  label: string;
  category: NotificationCategory;
  posterUrl?: string;
  latestCreatedAt: number;
  unreadCount: number;
  items: UnifiedNotificationItem[];
}

export function buildNotificationGroupKey(item: UnifiedNotificationItem): string {
  if (item.groupKey && item.groupKey.trim()) return item.groupKey.trim();
  if (typeof item.animeId === 'number' && item.animeId > 0 && item.category === 'new_episode') {
    return `anime_ep_${item.animeId}`;
  }
  if (item.movieId && item.movieId.trim()) {
    return `movie_${item.movieId.trim()}`;
  }
  const dayKey = new Date(item.createdAt).toISOString().slice(0, 10);
  return `cat_${item.category}_${dayKey}`;
}

export function groupSimilarNotifications(items: UnifiedNotificationItem[]): NotificationGroupBucket[] {
  const map = new Map<string, NotificationGroupBucket>();
  for (const item of items) {
    const key = buildNotificationGroupKey(item);
    const existing = map.get(key);
    if (existing) {
      existing.items.push(item);
      if (!existing.posterUrl && item.posterUrl) existing.posterUrl = item.posterUrl;
      if (item.createdAt > existing.latestCreatedAt) existing.latestCreatedAt = item.createdAt;
      if (!item.read) existing.unreadCount += 1;
    } else {
      const label =
        item.animeId && item.category === 'new_episode'
          ? item.title.replace(/^(New Episode Released:|Episode Releasing Soon:)\s*/i, '').trim() ||
            NOTIFICATION_CATEGORY_LABELS[item.category]
          : NOTIFICATION_CATEGORY_LABELS[item.category];
      map.set(key, {
        groupKey: key,
        label,
        category: item.category,
        posterUrl: item.posterUrl,
        latestCreatedAt: item.createdAt,
        unreadCount: item.read ? 0 : 1,
        items: [item],
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => b.latestCreatedAt - a.latestCreatedAt);
}

function toMillis(val: unknown): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof val === 'object' && 'seconds' in val) {
    return Number((val as { seconds: number }).seconds) * 1000;
  }
  if (typeof val === 'string') {
    const parsed = Date.parse(val);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return Date.now();
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128);
}

function sanitizeOptionalUrl(val: unknown): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  if (!trimmed) return undefined;
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/')) {
    return trimmed.slice(0, 500);
  }
  return undefined;
}

export function isNotificationScheduleActive(item: GlobalNotificationRecord, now = Date.now()): boolean {
  if (!item.enabled) return false;
  if (item.startAt) {
    const startMs = Date.parse(item.startAt);
    if (!Number.isNaN(startMs) && now < startMs) return false;
  }
  if (item.expiresAt) {
    const endMs = Date.parse(item.expiresAt);
    if (!Number.isNaN(endMs) && now > endMs) return false;
  }
  return true;
}

export function subscribeNotificationCategorySettings(
  callback: (settings: NotificationCategorySettings) => void
): () => void {
  const fallback: NotificationCategorySettings = {
    id: 'global',
    enabledCategories: { ...DEFAULT_ENABLED_CATEGORIES },
    updatedBy: 'system',
    updatedAt: 0,
  };
  if (!db) {
    callback(fallback);
    return () => {};
  }

  return onSnapshot(
    doc(db, 'notification_settings', 'global'),
    (snap) => {
      if (!snap.exists()) {
        callback(fallback);
        return;
      }
      const d = snap.data();
      const rawMap = (d.enabledCategories || {}) as Record<string, unknown>;
      const merged: Record<NotificationCategory, boolean> = { ...DEFAULT_ENABLED_CATEGORIES };
      for (const cat of ALL_NOTIFICATION_CATEGORIES) {
        if (typeof rawMap[cat] === 'boolean') {
          merged[cat] = rawMap[cat] as boolean;
        }
      }
      callback({
        id: 'global',
        enabledCategories: merged,
        updatedBy: String(d.updatedBy || 'admin'),
        updatedAt: toMillis(d.updatedAt),
      });
    },
    (err) => {
      logFirestoreError(err, OperationType.GET, 'notification_settings/global');
      callback(fallback);
    }
  );
}

export async function updateNotificationCategorySettings(
  adminUid: string,
  enabledCategories: Record<NotificationCategory, boolean>
): Promise<void> {
  if (!db) throw new Error('Firestore is not initialized.');
  await setDoc(doc(db, 'notification_settings', 'global'), {
    id: 'global',
    enabledCategories,
    updatedBy: adminUid,
    updatedAt: serverTimestamp(),
  });
}

function mapGlobalDoc(id: string, d: Record<string, unknown>): GlobalNotificationRecord {
  const contentTypeRaw = typeof d.contentType === 'string' ? d.contentType : undefined;
  return {
    id,
    category: (d.category || 'admin_announcement') as NotificationCategory,
    title: String(d.title || 'Announcement'),
    message: String(d.message || ''),
    targetType: d.targetType === 'selected' ? 'selected' : 'all',
    targetUserIds: Array.isArray(d.targetUserIds)
      ? d.targetUserIds.filter((v): v is string => typeof v === 'string')
      : [],
    actionUrl: typeof d.actionUrl === 'string' && d.actionUrl.trim() ? d.actionUrl.trim() : undefined,
    animeId: typeof d.animeId === 'number' ? d.animeId : undefined,
    movieId: typeof d.movieId === 'string' && d.movieId.trim() ? d.movieId.trim() : undefined,
    episodeNumber: typeof d.episodeNumber === 'number' ? d.episodeNumber : undefined,
    posterUrl: sanitizeOptionalUrl(d.posterUrl),
    contentType:
      contentTypeRaw && VALID_CONTENT_TYPES.has(contentTypeRaw as NotificationContentType)
        ? (contentTypeRaw as NotificationContentType)
        : undefined,
    contentId: typeof d.contentId === 'string' && d.contentId.trim() ? d.contentId.trim() : undefined,
    groupKey: typeof d.groupKey === 'string' && d.groupKey.trim() ? d.groupKey.trim() : undefined,
    enabled: Boolean(d.enabled),
    startAt: typeof d.startAt === 'string' && d.startAt.trim() ? d.startAt.trim() : undefined,
    expiresAt: typeof d.expiresAt === 'string' && d.expiresAt.trim() ? d.expiresAt.trim() : undefined,
    createdBy: String(d.createdBy || ''),
    createdAt: toMillis(d.createdAt),
    updatedAt: toMillis(d.updatedAt),
  };
}

export function subscribeGlobalNotificationsForUser(
  uid: string,
  callback: (items: GlobalNotificationRecord[]) => void
): () => void {
  if (!db || !uid) {
    callback([]);
    return () => {};
  }

  let allList: GlobalNotificationRecord[] = [];
  let targetedList: GlobalNotificationRecord[] = [];

  const emit = () => {
    const map = new Map<string, GlobalNotificationRecord>();
    [...allList, ...targetedList].forEach((n) => map.set(n.id, n));
    const merged = Array.from(map.values()).sort((a, b) => b.createdAt - a.createdAt);
    callback(merged);
  };

  const unsubAll = onSnapshot(
    query(collection(db, 'notifications'), where('targetType', '==', 'all')),
    (snap) => {
      allList = snap.docs.map((d) => mapGlobalDoc(d.id, d.data()));
      emit();
    },
    (err) => logFirestoreError(err, OperationType.LIST, 'notifications[all]')
  );

  const unsubTargeted = onSnapshot(
    query(collection(db, 'notifications'), where('targetUserIds', 'array-contains', uid)),
    (snap) => {
      targetedList = snap.docs.map((d) => mapGlobalDoc(d.id, d.data()));
      emit();
    },
    (err) => logFirestoreError(err, OperationType.LIST, 'notifications[selected]')
  );

  return () => {
    unsubAll();
    unsubTargeted();
  };
}

export function subscribeAllGlobalNotificationsForAdmin(
  callback: (items: GlobalNotificationRecord[]) => void,
  onError?: (msg: string) => void
): () => void {
  if (!db) {
    callback([]);
    return () => {};
  }
  return onSnapshot(
    collection(db, 'notifications'),
    (snap) => {
      const list = snap.docs
        .map((d) => mapGlobalDoc(d.id, d.data()))
        .sort((a, b) => b.createdAt - a.createdAt);
      callback(list);
    },
    (err) => {
      logFirestoreError(err, OperationType.LIST, 'notifications[admin]');
      if (onError) onError(err instanceof Error ? err.message : 'Unable to load announcements.');
      callback([]);
    }
  );
}

export function subscribeUserPersonalNotifications(
  uid: string,
  callback: (items: UserPersonalNotification[]) => void
): () => void {
  if (!db || !uid) {
    callback([]);
    return () => {};
  }
  const path = `users/${uid}/notifications`;
  return onSnapshot(
    query(collection(db, path), where('ownerId', '==', uid)),
    (snap) => {
      const list: UserPersonalNotification[] = snap.docs
        .map((dSnap) => {
          const d = dSnap.data();
          const contentTypeRaw = typeof d.contentType === 'string' ? d.contentType : undefined;
          return {
            id: dSnap.id,
            ownerId: String(d.ownerId || uid),
            category: (d.category || 'new_episode') as NotificationCategory,
            title: String(d.title || 'Notification'),
            message: String(d.message || ''),
            read: Boolean(d.read),
            actionUrl: typeof d.actionUrl === 'string' ? d.actionUrl : undefined,
            animeId: typeof d.animeId === 'number' ? d.animeId : undefined,
            movieId: typeof d.movieId === 'string' ? d.movieId : undefined,
            episodeNumber: typeof d.episodeNumber === 'number' ? d.episodeNumber : undefined,
            posterUrl: sanitizeOptionalUrl(d.posterUrl),
            contentType:
              contentTypeRaw && VALID_CONTENT_TYPES.has(contentTypeRaw as NotificationContentType)
                ? (contentTypeRaw as NotificationContentType)
                : undefined,
            contentId: typeof d.contentId === 'string' ? d.contentId : undefined,
            groupKey: typeof d.groupKey === 'string' ? d.groupKey : undefined,
            createdAt: toMillis(d.createdAt),
            updatedAt: toMillis(d.updatedAt),
          };
        })
        .sort((a, b) => b.createdAt - a.createdAt);
      callback(list);
    },
    (err) => {
      logFirestoreError(err, OperationType.LIST, path);
      callback([]);
    }
  );
}

export function subscribeUserNotificationStates(
  uid: string,
  callback: (stateMap: Record<string, UserNotificationStateRecord>) => void
): () => void {
  if (!db || !uid) {
    callback({});
    return () => {};
  }
  const path = `users/${uid}/notificationStates`;
  return onSnapshot(
    query(collection(db, path), where('ownerId', '==', uid)),
    (snap) => {
      const next: Record<string, UserNotificationStateRecord> = {};
      snap.docs.forEach((dSnap) => {
        const d = dSnap.data();
        next[dSnap.id] = {
          id: dSnap.id,
          ownerId: String(d.ownerId || uid),
          notificationId: String(d.notificationId || dSnap.id),
          read: Boolean(d.read),
          deleted: Boolean(d.deleted),
          updatedAt: toMillis(d.updatedAt),
        };
      });
      callback(next);
    },
    (err) => {
      logFirestoreError(err, OperationType.LIST, path);
      callback({});
    }
  );
}

export function mergeUserNotifications(
  globalItems: GlobalNotificationRecord[],
  personalItems: UserPersonalNotification[],
  stateMap: Record<string, UserNotificationStateRecord>,
  settings: NotificationCategorySettings | null,
  userPreferences?: Partial<UserNotificationPreferences> | null
): UnifiedNotificationItem[] {
  const now = Date.now();
  const enabledCats = settings?.enabledCategories || DEFAULT_ENABLED_CATEGORIES;
  const merged: UnifiedNotificationItem[] = [];
  const seenIds = new Set<string>();
  const seenSemanticKeys = new Set<string>();

  const pushUnique = (item: UnifiedNotificationItem) => {
    if (seenIds.has(item.id)) return;
    const semanticKey = `${item.category}:${item.title.trim().toLowerCase()}:${item.animeId ?? ''}:${item.movieId ?? ''}:${item.episodeNumber ?? ''}`;
    if (seenSemanticKeys.has(semanticKey)) return;
    seenIds.add(item.id);
    seenSemanticKeys.add(semanticKey);
    merged.push(item);
  };

  for (const g of globalItems) {
    if (!isNotificationScheduleActive(g, now)) continue;
    if (enabledCats[g.category] === false) continue;
    if (userPreferences && userPreferences[g.category] === false) continue;
    const state = stateMap[g.id];
    if (state?.deleted) continue;
    pushUnique({
      id: g.id,
      source: 'global',
      category: g.category,
      title: g.title,
      message: g.message,
      read: Boolean(state?.read),
      actionUrl: g.actionUrl,
      animeId: g.animeId,
      movieId: g.movieId,
      episodeNumber: g.episodeNumber,
      posterUrl: g.posterUrl,
      contentType: g.contentType,
      contentId: g.contentId,
      groupKey: g.groupKey,
      createdAt: g.createdAt,
      updatedAt: g.updatedAt,
    });
  }

  for (const p of personalItems) {
    if (enabledCats[p.category] === false) continue;
    if (userPreferences && userPreferences[p.category] === false) continue;
    pushUnique({
      id: p.id,
      source: 'personal',
      category: p.category,
      title: p.title,
      message: p.message,
      read: p.read,
      actionUrl: p.actionUrl,
      animeId: p.animeId,
      movieId: p.movieId,
      episodeNumber: p.episodeNumber,
      posterUrl: p.posterUrl,
      contentType: p.contentType,
      contentId: p.contentId,
      groupKey: p.groupKey,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
    });
  }

  merged.sort((a, b) => b.createdAt - a.createdAt);
  return merged;
}

export async function markNotificationAsRead(
  uid: string,
  item: UnifiedNotificationItem
): Promise<void> {
  if (!db || !uid || item.read) return;
  if (item.source === 'personal') {
    await updateDoc(doc(db, `users/${uid}/notifications/${item.id}`), {
      read: true,
      updatedAt: serverTimestamp(),
    });
  } else {
    await setDoc(doc(db, `users/${uid}/notificationStates/${item.id}`), {
      id: item.id,
      ownerId: uid,
      notificationId: item.id,
      read: true,
      deleted: false,
      updatedAt: serverTimestamp(),
    });
  }
}

export async function markNotificationAsUnread(
  uid: string,
  item: UnifiedNotificationItem
): Promise<void> {
  if (!db || !uid || !item.read) return;
  if (item.source === 'personal') {
    await updateDoc(doc(db, `users/${uid}/notifications/${item.id}`), {
      read: false,
      updatedAt: serverTimestamp(),
    });
  } else {
    await setDoc(doc(db, `users/${uid}/notificationStates/${item.id}`), {
      id: item.id,
      ownerId: uid,
      notificationId: item.id,
      read: false,
      deleted: false,
      updatedAt: serverTimestamp(),
    });
  }
}

export async function markAllNotificationsAsRead(
  uid: string,
  items: UnifiedNotificationItem[]
): Promise<void> {
  if (!db || !uid) return;
  const unread = items.filter((i) => !i.read).slice(0, 450);
  if (unread.length === 0) return;

  const batch = writeBatch(db);
  for (const item of unread) {
    if (item.source === 'personal') {
      batch.update(doc(db!, `users/${uid}/notifications/${item.id}`), {
        read: true,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(doc(db!, `users/${uid}/notificationStates/${item.id}`), {
        id: item.id,
        ownerId: uid,
        notificationId: item.id,
        read: true,
        deleted: false,
        updatedAt: serverTimestamp(),
      });
    }
  }
  await batch.commit();
}

export async function deleteSingleNotification(
  uid: string,
  item: UnifiedNotificationItem
): Promise<void> {
  if (!db || !uid) return;
  if (item.source === 'personal') {
    await deleteDoc(doc(db, `users/${uid}/notifications/${item.id}`));
  } else {
    await setDoc(doc(db, `users/${uid}/notificationStates/${item.id}`), {
      id: item.id,
      ownerId: uid,
      notificationId: item.id,
      read: true,
      deleted: true,
      updatedAt: serverTimestamp(),
    });
  }
}

export async function clearAllUserNotifications(
  uid: string,
  items: UnifiedNotificationItem[]
): Promise<void> {
  if (!db || !uid || items.length === 0) return;
  const chunkSize = 400;
  for (let i = 0; i < items.length; i += chunkSize) {
    const chunk = items.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    for (const item of chunk) {
      if (item.source === 'personal') {
        batch.delete(doc(db, `users/${uid}/notifications/${item.id}`));
      } else {
        batch.set(doc(db, `users/${uid}/notificationStates/${item.id}`), {
          id: item.id,
          ownerId: uid,
          notificationId: item.id,
          read: true,
          deleted: true,
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
  }
}

// ==========================================
// REMIND ME LATER (FIRESTORE-PERSISTED)
// ==========================================
export function subscribeNotificationReminders(
  uid: string,
  callback: (items: NotificationReminderRecord[]) => void
): () => void {
  if (!db || !uid) {
    callback([]);
    return () => {};
  }
  const path = `users/${uid}/notificationReminders`;
  return onSnapshot(
    query(collection(db, path), where('ownerId', '==', uid)),
    (snap) => {
      const list: NotificationReminderRecord[] = snap.docs
        .map((dSnap) => {
          const d = dSnap.data();
          const ct = typeof d.contentType === 'string' ? d.contentType : undefined;
          return {
            id: dSnap.id,
            ownerId: String(d.ownerId || uid),
            notificationId: String(d.notificationId || ''),
            title: String(d.title || 'Reminder'),
            message: String(d.message || ''),
            posterUrl: sanitizeOptionalUrl(d.posterUrl),
            contentType:
              ct && VALID_CONTENT_TYPES.has(ct as NotificationContentType)
                ? (ct as NotificationContentType)
                : undefined,
            animeId: typeof d.animeId === 'number' ? d.animeId : undefined,
            movieId: typeof d.movieId === 'string' ? d.movieId : undefined,
            episodeNumber: typeof d.episodeNumber === 'number' ? d.episodeNumber : undefined,
            actionUrl: sanitizeOptionalUrl(d.actionUrl),
            remindAt: typeof d.remindAt === 'number' ? d.remindAt : toMillis(d.remindAt),
            status: (d.status === 'triggered' || d.status === 'dismissed'
              ? d.status
              : 'pending') as NotificationReminderRecord['status'],
            createdAt: toMillis(d.createdAt),
            updatedAt: toMillis(d.updatedAt),
          };
        })
        .sort((a, b) => a.remindAt - b.remindAt);
      callback(list);
    },
    (err) => {
      logFirestoreError(err, OperationType.LIST, path);
      callback([]);
    }
  );
}

export async function scheduleNotificationReminder(
  uid: string,
  item: {
    id: string;
    title: string;
    message: string;
    posterUrl?: string;
    contentType?: NotificationContentType;
    animeId?: number;
    movieId?: string;
    episodeNumber?: number;
    actionUrl?: string;
  },
  remindAtMs: number
): Promise<string> {
  if (!db || !uid) throw new Error('Sign in to save reminders.');
  const safeBase = item.id.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 64);
  const reminderId = `rem_${safeBase}_${Math.floor(Date.now() / 1000)}`.slice(0, 128);
  const payload: Record<string, unknown> = {
    id: reminderId,
    ownerId: uid,
    notificationId: item.id.slice(0, 128),
    title: item.title.trim().slice(0, 160),
    message: (item.message || 'Scheduled reminder from CINEFLIX').trim().slice(0, 1200),
    remindAt: Math.max(Date.now() + 60_000, Math.round(remindAtMs)),
    status: 'pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const safePoster = sanitizeOptionalUrl(item.posterUrl);
  if (safePoster) payload.posterUrl = safePoster;
  if (item.contentType && VALID_CONTENT_TYPES.has(item.contentType)) {
    payload.contentType = item.contentType;
  }
  if (typeof item.animeId === 'number' && item.animeId >= 0) {
    payload.animeId = Math.round(item.animeId);
  }
  if (item.movieId && item.movieId.trim()) {
    payload.movieId = item.movieId.trim().slice(0, 64);
  }
  if (typeof item.episodeNumber === 'number' && item.episodeNumber >= 0) {
    payload.episodeNumber = Math.round(item.episodeNumber);
  }
  const safeActionUrl = sanitizeOptionalUrl(item.actionUrl);
  if (safeActionUrl) payload.actionUrl = safeActionUrl;

  await setDoc(doc(db, `users/${uid}/notificationReminders/${reminderId}`), payload);
  return reminderId;
}

export async function markReminderTriggered(
  uid: string,
  reminder: NotificationReminderRecord
): Promise<void> {
  if (!db || !uid) return;
  await updateDoc(doc(db, `users/${uid}/notificationReminders/${reminder.id}`), {
    status: 'triggered',
    updatedAt: serverTimestamp(),
  });
  const notifId = `rem_fire_${reminder.id}`.slice(0, 128);
  const payload: Record<string, unknown> = {
    id: notifId,
    ownerId: uid,
    category: reminder.contentType === 'movie' ? 'new_movie' : reminder.episodeNumber ? 'new_episode' : 'admin_announcement',
    title: `Reminder: ${reminder.title}`.slice(0, 160),
    message: reminder.message.slice(0, 1200),
    read: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (reminder.posterUrl) payload.posterUrl = reminder.posterUrl;
  if (reminder.contentType) payload.contentType = reminder.contentType;
  if (typeof reminder.animeId === 'number') payload.animeId = reminder.animeId;
  if (reminder.movieId) payload.movieId = reminder.movieId;
  if (typeof reminder.episodeNumber === 'number') payload.episodeNumber = reminder.episodeNumber;
  if (reminder.actionUrl) payload.actionUrl = reminder.actionUrl;
  await setDoc(doc(db, `users/${uid}/notifications/${notifId}`), payload);
}

export async function dismissNotificationReminder(
  uid: string,
  reminderId: string
): Promise<void> {
  if (!db || !uid || !reminderId) return;
  await deleteDoc(doc(db, `users/${uid}/notificationReminders/${reminderId}`));
}

// ==========================================
// PER-USER FCM TOKEN PERSISTENCE
// ==========================================
function buildTokenDocId(token: string): string {
  // Deterministic compact hash so token refreshes update the same doc cleanly
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < token.length; i++) {
    const ch = token.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  const part1 = (h1 >>> 0).toString(36);
  const part2 = (h2 >>> 0).toString(36);
  return `fcm_${part1}_${part2}`.slice(0, 128);
}

export async function saveUserFcmToken(
  uid: string,
  token: string,
  platform: 'android' | 'ios' | 'web' = 'android',
  sound: NotificationSoundOption = 'cineflix_pulse'
): Promise<string | null> {
  if (!db || !uid || !token || token.length < 16 || token.length > 512) return null;
  const tokenId = buildTokenDocId(token);
  await setDoc(doc(db, `users/${uid}/fcmTokens/${tokenId}`), {
    id: tokenId,
    ownerId: uid,
    token,
    platform,
    sound,
    enabled: true,
    updatedAt: serverTimestamp(),
  });
  return tokenId;
}

export async function deleteUserFcmToken(uid: string, token: string): Promise<void> {
  if (!db || !uid || !token) return;
  const tokenId = buildTokenDocId(token);
  try {
    await deleteDoc(doc(db, `users/${uid}/fcmTokens/${tokenId}`));
  } catch {
    // Non-fatal during logout
  }
}

export async function sendPersonalTestNotification(
  uid: string,
  input: {
    category: NotificationCategory;
    title: string;
    message: string;
    posterUrl?: string;
    contentType?: NotificationContentType;
    contentId?: string;
    animeId?: number;
    movieId?: string;
    episodeNumber?: number;
    actionUrl?: string;
  }
): Promise<string> {
  if (!db || !uid) throw new Error('Admin account required.');
  const id = makeDocId('test');
  const payload: Record<string, unknown> = {
    id,
    ownerId: uid,
    category: input.category,
    title: `[Test] ${input.title.trim()}`.slice(0, 160),
    message: input.message.trim().slice(0, 1200),
    read: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const poster = sanitizeOptionalUrl(input.posterUrl);
  if (poster) payload.posterUrl = poster;
  if (input.contentType && VALID_CONTENT_TYPES.has(input.contentType)) {
    payload.contentType = input.contentType;
  }
  if (input.contentId?.trim()) payload.contentId = input.contentId.trim().slice(0, 128);
  if (typeof input.animeId === 'number' && input.animeId >= 0) payload.animeId = Math.round(input.animeId);
  if (input.movieId?.trim()) payload.movieId = input.movieId.trim().slice(0, 64);
  if (typeof input.episodeNumber === 'number' && input.episodeNumber >= 0) {
    payload.episodeNumber = Math.round(input.episodeNumber);
  }
  const safeUrl = sanitizeOptionalUrl(input.actionUrl);
  if (safeUrl) payload.actionUrl = safeUrl;

  await setDoc(doc(db, `users/${uid}/notifications/${id}`), payload);
  return id;
}

export interface AdminAnnouncementInput {
  category: NotificationCategory;
  title: string;
  message: string;
  targetType: NotificationTargetType;
  targetUserIds: string[];
  actionUrl?: string;
  animeId?: number;
  movieId?: string;
  episodeNumber?: number;
  posterUrl?: string;
  contentType?: NotificationContentType;
  contentId?: string;
  groupKey?: string;
  enabled: boolean;
  startAt?: string;
  expiresAt?: string;
}

export interface AdminPushDispatchResult {
  pushDispatched: boolean;
  deliveredCount: number;
  failureCount: number;
  reason?: string;
}

export async function dispatchAdminPushBroadcast(
  idToken: string | null,
  input: AdminAnnouncementInput & { notificationId: string }
): Promise<AdminPushDispatchResult> {
  if (!idToken) {
    return {
      pushDispatched: false,
      deliveredCount: 0,
      failureCount: 0,
      reason: 'Missing auth token for server push dispatch.',
    };
  }
  try {
    const res = await fetch(resolveApiUrl('/api/notifications/send'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(input),
    });
    const data = (await res.json().catch(() => ({}))) as Partial<AdminPushDispatchResult> & {
      error?: string;
    };
    if (!res.ok) {
      return {
        pushDispatched: false,
        deliveredCount: 0,
        failureCount: 0,
        reason: data.error || `Server returned ${res.status}`,
      };
    }
    return {
      pushDispatched: Boolean(data.pushDispatched),
      deliveredCount: typeof data.deliveredCount === 'number' ? data.deliveredCount : 0,
      failureCount: typeof data.failureCount === 'number' ? data.failureCount : 0,
      reason: data.reason,
    };
  } catch (err) {
    return {
      pushDispatched: false,
      deliveredCount: 0,
      failureCount: 0,
      reason: err instanceof Error ? err.message : 'Unable to reach push dispatch endpoint.',
    };
  }
}

export async function createAnnouncementNotification(
  adminUid: string,
  input: AdminAnnouncementInput
): Promise<string> {
  if (!db) throw new Error('Firestore is not initialized.');
  const id = makeDocId('notif');
  const payload: Record<string, unknown> = {
    id,
    category: input.category,
    title: input.title.trim().slice(0, 160),
    message: input.message.trim().slice(0, 1200),
    targetType: input.targetType,
    targetUserIds:
      input.targetType === 'selected'
        ? Array.from(new Set(input.targetUserIds)).slice(0, 100)
        : [],
    enabled: Boolean(input.enabled),
    createdBy: adminUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const safeUrl = sanitizeOptionalUrl(input.actionUrl);
  if (safeUrl) payload.actionUrl = safeUrl;
  if (typeof input.animeId === 'number' && input.animeId >= 0) {
    payload.animeId = Math.round(input.animeId);
  }
  if (input.movieId && input.movieId.trim()) {
    payload.movieId = input.movieId.trim().slice(0, 64);
  }
  if (typeof input.episodeNumber === 'number' && input.episodeNumber >= 0) {
    payload.episodeNumber = Math.round(input.episodeNumber);
  }
  const safePoster = sanitizeOptionalUrl(input.posterUrl);
  if (safePoster) payload.posterUrl = safePoster;
  if (input.contentType && VALID_CONTENT_TYPES.has(input.contentType)) {
    payload.contentType = input.contentType;
  }
  if (input.contentId && input.contentId.trim()) {
    payload.contentId = input.contentId.trim().slice(0, 128);
  }
  if (input.groupKey && input.groupKey.trim()) {
    payload.groupKey = input.groupKey.trim().slice(0, 160);
  }
  if (input.startAt && input.startAt.trim()) {
    payload.startAt = input.startAt.trim().slice(0, 40);
  }
  if (input.expiresAt && input.expiresAt.trim()) {
    payload.expiresAt = input.expiresAt.trim().slice(0, 40);
  }

  await setDoc(doc(db, 'notifications', id), payload);
  return id;
}

export async function updateAnnouncementNotification(
  notifId: string,
  input: Partial<AdminAnnouncementInput>
): Promise<void> {
  if (!db) throw new Error('Firestore is not initialized.');
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (input.category) payload.category = input.category;
  if (typeof input.title === 'string') payload.title = input.title.trim().slice(0, 160);
  if (typeof input.message === 'string') payload.message = input.message.trim().slice(0, 1200);
  if (input.targetType) {
    payload.targetType = input.targetType;
    payload.targetUserIds =
      input.targetType === 'selected' && Array.isArray(input.targetUserIds)
        ? Array.from(new Set(input.targetUserIds)).slice(0, 100)
        : [];
  } else if (Array.isArray(input.targetUserIds)) {
    payload.targetUserIds = Array.from(new Set(input.targetUserIds)).slice(0, 100);
  }
  if (typeof input.enabled === 'boolean') payload.enabled = input.enabled;
  if (typeof input.actionUrl === 'string') payload.actionUrl = input.actionUrl.trim().slice(0, 500);
  if (typeof input.animeId === 'number' && input.animeId >= 0) {
    payload.animeId = Math.round(input.animeId);
  }
  if (typeof input.movieId === 'string') payload.movieId = input.movieId.trim().slice(0, 64);
  if (typeof input.episodeNumber === 'number' && input.episodeNumber >= 0) {
    payload.episodeNumber = Math.round(input.episodeNumber);
  }
  if (typeof input.posterUrl === 'string') {
    const cleaned = sanitizeOptionalUrl(input.posterUrl);
    payload.posterUrl = cleaned || '';
  }
  if (input.contentType && VALID_CONTENT_TYPES.has(input.contentType)) {
    payload.contentType = input.contentType;
  }
  if (typeof input.contentId === 'string') payload.contentId = input.contentId.trim().slice(0, 128);
  if (typeof input.groupKey === 'string') payload.groupKey = input.groupKey.trim().slice(0, 160);
  if (typeof input.startAt === 'string') payload.startAt = input.startAt.trim().slice(0, 40);
  if (typeof input.expiresAt === 'string') payload.expiresAt = input.expiresAt.trim().slice(0, 40);

  await updateDoc(doc(db, 'notifications', notifId), payload);
}

export async function deleteAnnouncementNotification(notifId: string): Promise<void> {
  if (!db) throw new Error('Firestore is not initialized.');
  await deleteDoc(doc(db, 'notifications', notifId));
}

export interface TargetableUserOption {
  uid: string;
  displayName: string;
  email?: string;
}

export async function fetchUsersForNotificationTargeting(): Promise<TargetableUserOption[]> {
  if (!db) return [];
  const snap = await getDocs(collection(db, 'users'));
  return snap.docs
    .map((dSnap) => {
      const d = dSnap.data();
      return {
        uid: dSnap.id,
        displayName: String(d.displayName || 'Anonymous User'),
        email: typeof d.email === 'string' ? d.email : undefined,
      };
    })
    .sort((a, b) => a.displayName.localeCompare(b.displayName));
}

/**
 * Deduplicated followed-anime new episode notifications.
 * Uses deterministic doc IDs (ep_<animeId>_<ep>) so notifications never duplicate across reloads.
 */
export async function syncFollowedAnimeEpisodeNotifications(
  uid: string,
  watchlist: LibraryAnimeItem[],
  calendarEvents: MergedCalendarEvent[],
  existingPersonalIds: Set<string>
): Promise<void> {
  if (!db || !uid || watchlist.length === 0 || calendarEvents.length === 0) return;

  const watchedById = new Map<number, LibraryAnimeItem>(
    watchlist.map((w) => [w.animeId, w])
  );
  const now = Date.now();
  const threeDaysAgo = now - 3 * 86400_000;
  const oneDayAhead = now + 86400_000;

  for (const ev of calendarEvents) {
    if (!ev.animeId || !watchedById.has(ev.animeId)) continue;
    if (ev.status === 'delayed') continue;
    if (ev.releaseAtMs < threeDaysAgo || ev.releaseAtMs > oneDayAhead) continue;

    const notifId = `ep_${ev.animeId}_${ev.episodeNumber}`;
    if (existingPersonalIds.has(notifId)) continue;

    const isAlreadyOut = ev.status === 'released' || ev.releaseAtMs <= now;
    const title = isAlreadyOut
      ? `New Episode Released: ${ev.title}`
      : `Episode Releasing Soon: ${ev.title}`;
    const releaseStr = new Date(ev.releaseAtMs).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
    const message = isAlreadyOut
      ? `Episode ${ev.episodeNumber} of ${ev.title} (on your Watchlist) is now available!`
      : `Episode ${ev.episodeNumber} of ${ev.title} releases at ${releaseStr}.`;

    const poster = sanitizeOptionalUrl(
      ev.posterUrl || watchedById.get(ev.animeId)?.coverImage
    );

    const payload: Record<string, unknown> = {
      id: notifId,
      ownerId: uid,
      category: 'new_episode',
      title: title.slice(0, 160),
      message: message.slice(0, 1200),
      read: false,
      actionUrl: `/anime/${ev.animeId}?ep=${ev.episodeNumber}`,
      animeId: ev.animeId,
      episodeNumber: ev.episodeNumber,
      contentType: 'episode',
      contentId: String(ev.animeId),
      groupKey: `anime_ep_${ev.animeId}`,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (poster) payload.posterUrl = poster;

    try {
      await setDoc(doc(db, `users/${uid}/notifications/${notifId}`), payload);
    } catch {
      // Ignore concurrent write conflicts or duplicate id attempts
    }
  }
}

export async function ensureAppUpdatePersonalNotification(
  uid: string,
  latestVersion: string,
  title: string,
  description: string,
  existingPersonalIds: Set<string>
): Promise<void> {
  if (!db || !uid || !latestVersion) return;
  const safeVer = latestVersion.replace(/[^a-zA-Z0-9_\-]/g, '_');
  const notifId = `app_update_${safeVer}`;
  if (existingPersonalIds.has(notifId)) return;

  try {
    await setDoc(doc(db, `users/${uid}/notifications/${notifId}`), {
      id: notifId,
      ownerId: uid,
      category: 'app_update',
      title: (title || `CINEFLIX ${latestVersion} Available`).slice(0, 160),
      message: (description || `Version ${latestVersion} is ready to download.`).slice(0, 1200),
      read: false,
      actionUrl: '/settings',
      contentType: 'announcement',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal
  }
}
