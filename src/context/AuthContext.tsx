import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { SocialLogin } from '@capgo/capacitor-social-login';
import {
  createUserWithEmailAndPassword,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocFromServer,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { ASSETS, getBackendApiOrigin, resolveApiUrl } from '@/src/config/env';
import {
  auth,
  db,
  firebaseDiagnostics,
  firebaseOAuthClientId,
  googleProvider,
  handleFirestoreError,
  isFirebaseConfigured,
  logFirestoreError,
  OperationType,
  testFirestoreConnection,
} from '@/src/lib/firebase';
import { getDisplayTitle } from '@/src/services/anilistApi';
import { getAdvancedSettings } from '@/src/services/advancedSettingsService';
import { SESSION_EXPIRED_EVENT } from '@/src/services/authorizedFetch';
import {
  ACHIEVEMENT_BADGES,
  DEFAULT_WATCH_STATS,
  getBadgeProgress,
  getStoredWatchStats,
  getTodayDateKey,
  MAX_EQUIPPED_BADGES,
  normalizeAchievementList,
  normalizeEquippedBadges,
  recordWatchPlaybackLocally,
  saveStoredWatchStats,
  type PlaybackRecordInput,
} from '@/src/services/achievementService';
import { syncAuthorCommunityProfiles } from '@/src/services/communityService';
import { applyTheme, applyThemeMode, getStoredTheme, getStoredThemeMode } from '@/src/services/themeService';
import {
  ALL_VALID_QUALITY_PREFERENCES,
  getStoredVideoQuality,
  isValidVideoQualityPreference,
  saveStoredVideoQuality,
} from '@/src/utils/videoQuality';
import {
  claimAndPersistVerifiedXp,
  computeLevelFromXp,
  subscribeXpHistory,
  XP_DAILY_GOAL_SECONDS,
  XP_REWARDS_CONFIG,
} from '@/src/services/xpService';
import {
  subscribeFavoriteCharacters,
  toggleFavoriteCharacterInFirestore,
} from '@/src/services/characterDatabaseService';
import type {
  AchievementId,
  AnimeSummary,
  EquipBadgeResult,
  LevelUpEventPayload,
  LibraryAnimeItem,
  NotificationCategory,
  ThemeId,
  ThemeMode,
  UserNotificationPreferences,
  UserPreferences,
  UserProfileSlot,
  UserWatchStats,
  WatchHistoryItem,
  XpHistoryItem,
  XpLevelInfo,
  CharacterProfile,
  FavoriteCharacterItem,
  DynamicLoadingStyleId,
} from '@/src/types/anime';
import type { ProfileFrameId } from '@/src/types/frames';

const NOTIFICATION_CATEGORY_KEYS: NotificationCategory[] = [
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

const VALID_NOTIFICATION_CATEGORY_SET = new Set<string>(NOTIFICATION_CATEGORY_KEYS);

const DEFAULT_NOTIFICATION_PREFERENCES: UserNotificationPreferences = {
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

function sanitizeNotificationPreferences(raw: unknown): Partial<UserNotificationPreferences> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const result: Partial<UserNotificationPreferences> = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (VALID_NOTIFICATION_CATEGORY_SET.has(key) && typeof val === 'boolean') {
      result[key as NotificationCategory] = val;
    }
  }
  return result;
}

const VALID_SCHEDULE_SOUNDS = new Set(['cineflix_pulse', 'cinematic_chime', 'subtle_ping', 'default', 'silent']);
const VALID_SCHEDULE_DIGESTS = new Set(['off', 'daily', 'weekly']);
const SCHEDULE_TIME_RE = /^[0-2][0-9]:[0-5][0-9]$/;
const DEFAULT_NOTIFICATION_SCHEDULE = {
  enabled: true,
  quietHoursEnabled: false,
  quietHoursStart: '23:00',
  quietHoursEnd: '07:00',
  sound: 'cineflix_pulse' as const,
  posterNotificationsEnabled: true,
  digestFrequency: 'off' as const,
  dailyDigestTime: '20:00',
  weeklyDigestDay: 5,
  remindBeforeEpisode: true,
  reminderLeadMinutes: 30,
  snoozeMinutes: 60,
};

function sanitizeNotificationSchedule(
  raw: unknown
): UserPreferences['notificationSchedule'] | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const r = raw as Record<string, unknown>;
  const out: NonNullable<UserPreferences['notificationSchedule']> = {};
  if (typeof r.enabled === 'boolean') out.enabled = r.enabled;
  if (typeof r.quietHoursEnabled === 'boolean') out.quietHoursEnabled = r.quietHoursEnabled;
  if (typeof r.quietHoursStart === 'string' && SCHEDULE_TIME_RE.test(r.quietHoursStart)) {
    out.quietHoursStart = r.quietHoursStart;
  }
  if (typeof r.quietHoursEnd === 'string' && SCHEDULE_TIME_RE.test(r.quietHoursEnd)) {
    out.quietHoursEnd = r.quietHoursEnd;
  }
  if (typeof r.sound === 'string' && VALID_SCHEDULE_SOUNDS.has(r.sound)) {
    out.sound = r.sound as NonNullable<UserPreferences['notificationSchedule']>['sound'];
  }
  if (typeof r.posterNotificationsEnabled === 'boolean') {
    out.posterNotificationsEnabled = r.posterNotificationsEnabled;
  }
  if (typeof r.digestFrequency === 'string' && VALID_SCHEDULE_DIGESTS.has(r.digestFrequency)) {
    out.digestFrequency = r.digestFrequency as NonNullable<UserPreferences['notificationSchedule']>['digestFrequency'];
  }
  if (typeof r.dailyDigestTime === 'string' && SCHEDULE_TIME_RE.test(r.dailyDigestTime)) {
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

const ACTIVE_PROFILE_STORAGE_KEY_PREFIX = 'cineflix_active_profile_v1_';
const MAX_SECONDARY_PROFILES = 4;

function readStoredActiveProfileId(uid: string): string {
  try {
    const raw = localStorage.getItem(`${ACTIVE_PROFILE_STORAGE_KEY_PREFIX}${uid}`);
    if (raw && /^[a-zA-Z0-9_-]{3,40}$/.test(raw)) {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'primary';
}

function writeStoredActiveProfileId(uid: string, profileId: string): void {
  try {
    localStorage.setItem(`${ACTIVE_PROFILE_STORAGE_KEY_PREFIX}${uid}`, profileId);
  } catch {
    // ignore storage errors
  }
}

function getProfileCollectionBasePath(uid: string, profileId: string): string {
  if (!profileId || profileId === 'primary') {
    return `users/${uid}`;
  }
  return `users/${uid}/profiles/${profileId}`;
}

const DEFAULT_SIGNED_OUT_PREFERENCES: UserPreferences = {
  displayName: 'CINEFLIX',
  photoURL: ASSETS.defaultAvatar,
  preferredAudio: 'sub',
  autoNext: true,
  theme: getStoredTheme() || 'midnight-purple',
  themeMode: getStoredThemeMode() || 'dark',
  loadingTheme: 'purple-galaxy',
  loadingAnimationsEnabled: true,
  loadingLightweightMode: false,
  kurostreamId: 'KS-0000-00',
  status: 'Ready for anime!',
  defaultQuality: getStoredVideoQuality() || 'auto',
  themeColor: 'purple',
  preferredLanguage: 'sub',
  favoriteGenres: ['Action', 'Romance', 'Fantasy'],
  favoriteAnimeIds: [],
  notificationPreferences: { ...DEFAULT_NOTIFICATION_PREFERENCES },
  notificationSchedule: { ...DEFAULT_NOTIFICATION_SCHEDULE },
};

const ALLOWED_PROFILE_KEYS = new Set([
  'uid',
  'displayName',
  'email',
  'photoURL',
  'bannerURL',
  'preferredAudio',
  'autoNext',
  'lastActiveDay',
  'lastActiveAt',
  'createdAt',
  'updatedAt',
  'theme',
  'themeMode',
  'streakCurrent',
  'streakLongest',
  'streakLastWatchedDate',
  'streakWatchedDays',
  'totalEpisodesCompleted',
  'todayEpisodesCompleted',
  'todayCompletedDate',
  'totalWatchSeconds',
  'todayWatchSeconds',
  'todayWatchDate',
  'watchedAnimeIds',
  'unlockedAchievements',
  'achievementUnlockDates',
  'equippedBadges',
  'xp',
  'level',
  'lastLoginXpDay',
  'lastGoalXpDay',
  'xpStreakMilestones',
  'xpUpdatedAt',
  'equippedFrame',
  'checkinStreak',
  'lastCheckinDate',
  'totalCheckins',
  'coins',
  'loadingTheme',
  'loadingAnimationsEnabled',
  'loadingLightweightMode',
  'onboardingCompleted',
  'onboardingCompletedAt',
  'favoriteAnimeIds',
  'kurostreamId',
  'status',
  'defaultQuality',
  'themeColor',
  'preferredLanguage',
  'favoriteGenres',
  'notificationPreferences',
  'notificationSchedule',
]);

const VALID_THEMES = new Set([
  'midnight-purple',
  'deep-black',
  'ocean-blue',
  'crimson-red',
  'emerald-green',
  'rose-pink',
  'amoled-black',
]);
const VALID_THEME_MODES = new Set(['dark', 'light']);

const PROFILE_DATE_KEY_FIELDS = [
  'lastActiveDay',
  'streakLastWatchedDate',
  'todayCompletedDate',
  'todayWatchDate',
  'lastLoginXpDay',
  'lastGoalXpDay',
  'lastCheckinDate',
] as const;

const PROFILE_DATE_RE = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const VALID_PROFILE_BADGE_IDS = new Set<string>(ACHIEVEMENT_BADGES.map((b) => b.id));
const VALID_PROFILE_LOADING_THEMES = new Set([
  'default',
  'purple-galaxy',
  'anime-aura',
  'neon-particles',
  'sakura-petals',
  'cinematic-glow',
  'minimal-dark',
]);
const VALID_PROFILE_QUALITIES = new Set<string>(ALL_VALID_QUALITY_PREFERENCES);
const VALID_PROFILE_THEME_COLORS = new Set(['purple', 'red', 'blue', 'pink', 'gold', 'cyan', 'emerald']);
const VALID_PROFILE_LANGUAGES = new Set(['sub', 'dub', 'hindi', 'bengali']);

function isStatEligibleForBadgeRule(stats: UserWatchStats, badgeId: string): boolean {
  switch (badgeId) {
    case 'first_watch':
      return stats.totalEpisodesCompleted >= 1 || stats.totalWatchSeconds >= 60;
    case 'streak_3':
      return stats.streakLongest >= 3 || stats.streakCurrent >= 3;
    case 'streak_7':
      return stats.streakLongest >= 7 || stats.streakCurrent >= 7;
    case 'streak_30':
      return stats.streakLongest >= 30 || stats.streakCurrent >= 30;
    case 'streak_100':
      return stats.streakLongest >= 100 || stats.streakCurrent >= 100;
    case 'anime_explorer':
      return stats.watchedAnimeIds.length >= 5;
    case 'anime_master':
      return stats.totalEpisodesCompleted >= 50;
    case 'anime_legend':
      return stats.totalEpisodesCompleted >= 250;
    case 'binge_watcher':
      return stats.todayEpisodesCompleted >= 5 || stats.todayWatchSeconds >= 7200;
    case 'marathon_legend':
      return stats.totalWatchSeconds >= 180000;
    default:
      return false;
  }
}

function generateKuroStreamId(uid: string): string {
  const randomCode = Math.random().toString(36).substring(2, 6).toUpperCase().padEnd(4, 'X');
  const userSnippet = (uid || 'KS').replace(/[^a-zA-Z0-9]/g, '').substring(0, 2).toUpperCase().padEnd(2, '0');
  return `KS-${randomCode}-${userSnippet}`;
}

function toMillis(val: unknown): number {
  if (typeof val === 'number') return val;
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof val === 'object' && 'seconds' in val) {
    return Number((val as { seconds: number }).seconds) * 1000;
  }
  return Date.now();
}

const ACTIVE_PING_STORAGE_KEY = 'kurostream_user_active_ping_v1';
const VPN_NOTICE_ACK_PREFIX = 'kurostream_vpn_notice_ack_v1_';

function getVpnNoticeSessionKey(u: Pick<User, 'uid' | 'metadata'>): string {
  const signInStamp = u.metadata?.lastSignInTime || 'session';
  return `${VPN_NOTICE_ACK_PREFIX}${u.uid}_${signInStamp}`;
}

function getTodayUtcKey(): string {
  return getTodayDateKey();
}

function buildUserProfileRepairPatch(
  existingData: Record<string, unknown>,
  firebaseUser: User,
  isAdminClaim: boolean,
  todayKey: string
): { repairPayload: Record<string, unknown>; needsRepair: boolean } {
  const repairPayload: Record<string, unknown> = {};
  let needsRepair = false;

  // 1. Strip any unknown/deprecated legacy keys that would fail strict schema rules
  for (const key of Object.keys(existingData)) {
    if (!ALLOWED_PROFILE_KEYS.has(key)) {
      repairPayload[key] = deleteField();
      needsRepair = true;
    }
  }

  // 2. Backfill or sanitize required fields
  if (existingData.uid !== firebaseUser.uid) {
    repairPayload.uid = firebaseUser.uid;
    needsRepair = true;
  }
  if (
    typeof existingData.displayName !== 'string' ||
    existingData.displayName.trim().length < 1 ||
    existingData.displayName.length > 80
  ) {
    const rawName =
      typeof existingData.displayName === 'string' && existingData.displayName.trim()
        ? existingData.displayName.trim()
        : firebaseUser.displayName?.trim() || 'Anime Fan';
    repairPayload.displayName = rawName.slice(0, 80);
    needsRepair = true;
  }
  if (
    existingData.preferredAudio !== 'sub' &&
    existingData.preferredAudio !== 'dub' &&
    existingData.preferredAudio !== 'hindi'
  ) {
    repairPayload.preferredAudio = 'sub';
    needsRepair = true;
  }
  if (typeof existingData.autoNext !== 'boolean') {
    repairPayload.autoNext = true;
    needsRepair = true;
  }
  const hasValidCreatedAt =
    existingData.createdAt instanceof Timestamp ||
    (typeof existingData.createdAt === 'string' && existingData.createdAt.length <= 40);
  if (!hasValidCreatedAt) {
    repairPayload.createdAt = serverTimestamp();
    needsRepair = true;
  }

  // 3. Sanitize optional fields if malformed (e.g., null, wrong type, oversized, invalid regex)
  const authEmail = firebaseUser.email?.trim().slice(0, 160);
  if (authEmail) {
    if (
      typeof existingData.email !== 'string' ||
      existingData.email.toLowerCase() !== authEmail.toLowerCase()
    ) {
      repairPayload.email = authEmail;
      needsRepair = true;
    }
  } else if ('email' in existingData && typeof existingData.email !== 'string') {
    repairPayload.email = deleteField();
    needsRepair = true;
  }

  if ('photoURL' in existingData) {
    if (
      typeof existingData.photoURL !== 'string' ||
      existingData.photoURL.startsWith('data:') ||
      existingData.photoURL.startsWith('blob:') ||
      existingData.photoURL.length > 500
    ) {
      repairPayload.photoURL = deleteField();
      needsRepair = true;
    }
  }
  if ('bannerURL' in existingData) {
    if (
      typeof existingData.bannerURL !== 'string' ||
      existingData.bannerURL.startsWith('data:') ||
      existingData.bannerURL.startsWith('blob:') ||
      existingData.bannerURL.length > 500
    ) {
      repairPayload.bannerURL = deleteField();
      needsRepair = true;
    }
  }
  if (
    'theme' in existingData &&
    (typeof existingData.theme !== 'string' || !VALID_THEMES.has(existingData.theme))
  ) {
    repairPayload.theme = deleteField();
    needsRepair = true;
  }
  if (
    'themeMode' in existingData &&
    (typeof existingData.themeMode !== 'string' || !VALID_THEME_MODES.has(existingData.themeMode))
  ) {
    repairPayload.themeMode = deleteField();
    needsRepair = true;
  }

  for (const dateField of PROFILE_DATE_KEY_FIELDS) {
    if (dateField in existingData) {
      const val = existingData[dateField];
      if (typeof val !== 'string' || !PROFILE_DATE_RE.test(val)) {
        repairPayload[dateField] = dateField === 'lastActiveDay' ? todayKey : deleteField();
        needsRepair = true;
      }
    }
  }

  if ('lastActiveAt' in existingData && !(existingData.lastActiveAt instanceof Timestamp)) {
    repairPayload.lastActiveAt = serverTimestamp();
    needsRepair = true;
  }
  if ('xpUpdatedAt' in existingData && !(existingData.xpUpdatedAt instanceof Timestamp)) {
    repairPayload.xpUpdatedAt = deleteField();
    needsRepair = true;
  }
  if (
    'onboardingCompletedAt' in existingData &&
    !(existingData.onboardingCompletedAt instanceof Timestamp)
  ) {
    repairPayload.onboardingCompletedAt = deleteField();
    needsRepair = true;
  }
  if (
    'onboardingCompleted' in existingData &&
    typeof existingData.onboardingCompleted !== 'boolean'
  ) {
    repairPayload.onboardingCompleted = deleteField();
    needsRepair = true;
  }
  if (
    'equippedFrame' in existingData &&
    (typeof existingData.equippedFrame !== 'string' || existingData.equippedFrame.length > 40)
  ) {
    repairPayload.equippedFrame = deleteField();
    needsRepair = true;
  }
  if (
    'kurostreamId' in existingData &&
    (typeof existingData.kurostreamId !== 'string' || existingData.kurostreamId.length > 32)
  ) {
    repairPayload.kurostreamId = generateKuroStreamId(firebaseUser.uid);
    needsRepair = true;
  }
  if (
    'status' in existingData &&
    (typeof existingData.status !== 'string' || existingData.status.length > 120)
  ) {
    repairPayload.status = deleteField();
    needsRepair = true;
  }
  if (
    'defaultQuality' in existingData &&
    (typeof existingData.defaultQuality !== 'string' ||
      !VALID_PROFILE_QUALITIES.has(existingData.defaultQuality))
  ) {
    repairPayload.defaultQuality = deleteField();
    needsRepair = true;
  }
  if (
    'themeColor' in existingData &&
    (typeof existingData.themeColor !== 'string' ||
      !VALID_PROFILE_THEME_COLORS.has(existingData.themeColor))
  ) {
    repairPayload.themeColor = deleteField();
    needsRepair = true;
  }
  if (
    'preferredLanguage' in existingData &&
    (typeof existingData.preferredLanguage !== 'string' ||
      !VALID_PROFILE_LANGUAGES.has(existingData.preferredLanguage))
  ) {
    repairPayload.preferredLanguage = deleteField();
    needsRepair = true;
  }
  if (
    'loadingTheme' in existingData &&
    (typeof existingData.loadingTheme !== 'string' ||
      !VALID_PROFILE_LOADING_THEMES.has(existingData.loadingTheme))
  ) {
    repairPayload.loadingTheme = deleteField();
    needsRepair = true;
  }
  if (
    'loadingAnimationsEnabled' in existingData &&
    typeof existingData.loadingAnimationsEnabled !== 'boolean'
  ) {
    repairPayload.loadingAnimationsEnabled = deleteField();
    needsRepair = true;
  }
  if (
    'loadingLightweightMode' in existingData &&
    typeof existingData.loadingLightweightMode !== 'boolean'
  ) {
    repairPayload.loadingLightweightMode = deleteField();
    needsRepair = true;
  }
  if ('notificationPreferences' in existingData) {
    const cleaned = sanitizeNotificationPreferences(existingData.notificationPreferences);
    if (!cleaned) {
      repairPayload.notificationPreferences = deleteField();
      needsRepair = true;
    } else {
      const rawEntries = Object.entries(existingData.notificationPreferences as Record<string, unknown>);
      const cleanEntries = Object.entries(cleaned);
      if (
        rawEntries.length !== cleanEntries.length ||
        cleanEntries.some(([k, v]) => (existingData.notificationPreferences as Record<string, unknown>)[k] !== v)
      ) {
        repairPayload.notificationPreferences = cleaned;
        needsRepair = true;
      }
    }
  }
  if ('notificationSchedule' in existingData) {
    const cleanedSchedule = sanitizeNotificationSchedule(existingData.notificationSchedule);
    if (!cleanedSchedule) {
      repairPayload.notificationSchedule = deleteField();
      needsRepair = true;
    } else {
      const rawEntries = Object.entries(existingData.notificationSchedule as Record<string, unknown>);
      const cleanEntries = Object.entries(cleanedSchedule);
      if (
        rawEntries.length !== cleanEntries.length ||
        cleanEntries.some(
          ([k, v]) => (existingData.notificationSchedule as Record<string, unknown>)[k] !== v
        )
      ) {
        repairPayload.notificationSchedule = cleanedSchedule;
        needsRepair = true;
      }
    }
  }

  if (
    'level' in existingData &&
    (typeof existingData.level !== 'number' ||
      !Number.isFinite(existingData.level) ||
      existingData.level < 1 ||
      existingData.level > 999)
  ) {
    const rawLv = Number(existingData.level);
    repairPayload.level =
      Number.isFinite(rawLv) && rawLv >= 1 ? Math.min(999, Math.floor(rawLv)) : 1;
    if (!('xp' in existingData) || typeof existingData.xp !== 'number' || existingData.xp < 0) {
      repairPayload.xp = 0;
    }
    needsRepair = true;
  }
  if (
    'xp' in existingData &&
    (typeof existingData.xp !== 'number' || !Number.isFinite(existingData.xp) || existingData.xp < 0)
  ) {
    repairPayload.xp = 0;
    needsRepair = true;
  }

  const NON_NEGATIVE_NUMBER_FIELDS = [
    'streakCurrent',
    'streakLongest',
    'totalEpisodesCompleted',
    'todayEpisodesCompleted',
    'totalWatchSeconds',
    'todayWatchSeconds',
    'checkinStreak',
    'totalCheckins',
    'coins',
  ] as const;
  for (const numField of NON_NEGATIVE_NUMBER_FIELDS) {
    if (numField in existingData) {
      const val = existingData[numField];
      if (typeof val !== 'number' || !Number.isFinite(val) || val < 0) {
        repairPayload[numField] = 0;
        needsRepair = true;
      }
    }
  }

  const LIST_FIELDS: Array<{ key: string; max: number }> = [
    { key: 'streakWatchedDays', max: 400 },
    { key: 'watchedAnimeIds', max: 500 },
    { key: 'unlockedAchievements', max: 30 },
    { key: 'xpStreakMilestones', max: 10 },
    { key: 'favoriteAnimeIds', max: 200 },
    { key: 'favoriteGenres', max: 20 },
  ];
  for (const { key, max } of LIST_FIELDS) {
    if (key in existingData) {
      const val = existingData[key];
      if (!Array.isArray(val)) {
        repairPayload[key] = deleteField();
        needsRepair = true;
      } else if (key === 'favoriteAnimeIds') {
        const cleaned = Array.from(
          new Set(
            val
              .map((id) => (typeof id === 'number' ? id : typeof id === 'string' && /^\d+$/.test(id.trim()) ? Number(id.trim()) : NaN))
              .filter((id): id is number => typeof id === 'number' && Number.isFinite(id) && id > 0)
          )
        ).slice(-max);
        if (cleaned.length !== val.length || cleaned.some((id, idx) => val[idx] !== id)) {
          repairPayload[key] = cleaned;
          needsRepair = true;
        }
      } else if (key === 'favoriteGenres') {
        const cleaned = val
          .filter((g): g is string => typeof g === 'string' && g.trim().length > 0 && g.length <= 40)
          .slice(-max);
        if (cleaned.length !== val.length) {
          repairPayload[key] = cleaned;
          needsRepair = true;
        }
      } else if (val.length > max) {
        repairPayload[key] = val.slice(-max);
        needsRepair = true;
      }
    }
  }

  // Normalize unlockedAchievements & achievementUnlockDates so legacy IDs align with Firestore rules
  const { unlockedAchievements: normUnlocked, achievementUnlockDates: normDates } =
    normalizeAchievementList(existingData.unlockedAchievements, existingData.achievementUnlockDates);
  const cappedUnlocked = normUnlocked.slice(0, 30);

  if ('unlockedAchievements' in existingData) {
    const rawUnlocked = existingData.unlockedAchievements;
    if (
      !Array.isArray(rawUnlocked) ||
      cappedUnlocked.length !== rawUnlocked.length ||
      cappedUnlocked.some((id, idx) => rawUnlocked[idx] !== id)
    ) {
      repairPayload.unlockedAchievements = cappedUnlocked;
      needsRepair = true;
    }
  }

  if ('achievementUnlockDates' in existingData) {
    const mapVal = existingData.achievementUnlockDates;
    if (!mapVal || typeof mapVal !== 'object' || Array.isArray(mapVal)) {
      repairPayload.achievementUnlockDates = deleteField();
      needsRepair = true;
    } else {
      const entries = Object.entries(normDates).slice(0, 30);
      const cappedDates = Object.fromEntries(entries);
      const rawEntries = Object.entries(mapVal as Record<string, unknown>);
      const differs =
        rawEntries.length !== entries.length ||
        entries.some(([k, v]) => (mapVal as Record<string, unknown>)[k] !== v);
      if (differs || rawEntries.length > 30) {
        repairPayload.achievementUnlockDates = cappedDates;
        needsRepair = true;
      }
    }
  }

  if ('equippedBadges' in existingData) {
    if (!Array.isArray(existingData.equippedBadges)) {
      repairPayload.equippedBadges = [];
      needsRepair = true;
    } else {
      const rawBadges = existingData.equippedBadges as unknown[];
      const evalStats: UserWatchStats = {
        streakCurrent: Number(repairPayload.streakCurrent ?? existingData.streakCurrent ?? 0) || 0,
        streakLongest: Number(repairPayload.streakLongest ?? existingData.streakLongest ?? 0) || 0,
        streakWatchedDays: [],
        totalEpisodesCompleted:
          Number(repairPayload.totalEpisodesCompleted ?? existingData.totalEpisodesCompleted ?? 0) || 0,
        todayEpisodesCompleted:
          Number(repairPayload.todayEpisodesCompleted ?? existingData.todayEpisodesCompleted ?? 0) || 0,
        totalWatchSeconds:
          Number(repairPayload.totalWatchSeconds ?? existingData.totalWatchSeconds ?? 0) || 0,
        todayWatchSeconds:
          Number(repairPayload.todayWatchSeconds ?? existingData.todayWatchSeconds ?? 0) || 0,
        watchedAnimeIds: Array.isArray(existingData.watchedAnimeIds)
          ? existingData.watchedAnimeIds.filter((x): x is string => typeof x === 'string')
          : [],
        dailyWatchSeconds: {},
        unlockedAchievements: cappedUnlocked,
        achievementUnlockDates: {},
      };
      const validOnly = Array.from(
        new Set(
          rawBadges.filter(
            (id): id is string => typeof id === 'string' && VALID_PROFILE_BADGE_IDS.has(id)
          )
        )
      ).slice(0, MAX_EQUIPPED_BADGES);
      const normalizedBadges = isAdminClaim
        ? validOnly
        : normalizeEquippedBadges(validOnly, evalStats, false);

      if (
        normalizedBadges.length !== rawBadges.length ||
        normalizedBadges.some((id, idx) => rawBadges[idx] !== id)
      ) {
        // When updating equippedBadges, Firestore rules check unlockedAchievements on existing() OR stat eligibility on incoming()
        const rawExistingUnlocked = new Set<string>(
          Array.isArray(existingData.unlockedAchievements)
            ? existingData.unlockedAchievements.filter((id): id is string => typeof id === 'string')
            : []
        );
        const safeOnUpdate = isAdminClaim
          ? normalizedBadges
          : normalizedBadges.filter(
              (id) => rawExistingUnlocked.has(id) || isStatEligibleForBadgeRule(evalStats, id)
            );
        repairPayload.equippedBadges = safeOnUpdate;
        needsRepair = true;
      }
    }
  }

  return { repairPayload, needsRepair };
}

let socialLoginInitPromise: Promise<void> | null = null;

async function ensureNativeSocialLoginInitialized(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  if (!firebaseOAuthClientId) {
    throw new Error('Google Web Client ID is missing in Firebase configuration.');
  }
  if (!socialLoginInitPromise) {
    socialLoginInitPromise = SocialLogin.initialize({
      google: {
        webClientId: firebaseOAuthClientId,
        mode: 'online',
        skipAuthOnlyAuthorizationAfterSignIn: true,
      },
    }).catch((err) => {
      socialLoginInitPromise = null;
      throw err;
    });
  }
  await socialLoginInitPromise;
}

function formatFirebaseAuthError(err: unknown, context: 'google' | 'email'): string {
  const code = (err as { code?: string } | null)?.code || '';
  const rawMessage = err instanceof Error ? err.message : String(err || 'Authentication failed.');
  const activeProject = auth?.app?.options?.projectId || firebaseDiagnostics.projectId || 'unknown';

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return context === 'google'
        ? 'Google credential could not be verified by Firebase. Verify that your Web Client ID and Android OAuth SHA-1/SHA-256 match your Firebase project.'
        : 'Invalid email or password. Please check your credentials and try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Switch to Sign In or reset your password.';
    case 'auth/weak-password':
      return 'Password is too weak. Please use at least 6 characters.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment before trying again.';
    case 'auth/operation-not-allowed':
      return context === 'google'
        ? `Firebase project "${activeProject}" returned auth/operation-not-allowed for Google Sign-In.`
        : `Firebase project "${activeProject}" returned auth/operation-not-allowed for Email/Password sign-in.`;
    case 'auth/network-request-failed':
      return 'Network error while contacting Firebase Authentication. Check your internet connection and try again.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with this email using a different sign-in method.';
    case 'auth/user-disabled':
      return 'This account has been disabled.';
    case 'auth/popup-closed-by-user':
      return '';
    default:
      break;
  }

  const lower = rawMessage.toLowerCase();
  if (
    lower.includes('user_cancelled') ||
    lower.includes('canceled') ||
    lower.includes('cancelled') ||
    lower.includes('getcredentialcancellationexception')
  ) {
    return '';
  }

  if (
    Capacitor.isNativePlatform() &&
    (lower.includes('[16]') || lower.includes('account reauth failed'))
  ) {
    return 'Google Sign-In failed: [16] Account reauth failed. Ensure com.kurostream.app + APK SHA-1/SHA-256 and Web Client ID belong to the same Google Cloud/Firebase project, or sign in with Email/Password.';
  }

  if (
    Capacitor.isNativePlatform() &&
    (lower.includes('nocredential') ||
      lower.includes('no credentials') ||
      lower.includes('developer_error') ||
      lower.includes('developer error') ||
      lower.includes('28404') ||
      lower.includes('28444') ||
      lower.includes('10:') ||
      lower.includes('16:'))
  ) {
    return 'Native Google Sign-In failed (' + rawMessage + '). Verify com.kurostream.app + APK SHA-1/SHA-256 and Web Client ID match your Firebase/Google Cloud project, or sign in with Email/Password.';
  }

  return rawMessage || 'Unable to sign in.';
}

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  firebaseEnabled: boolean;
  getIdToken: (forceRefresh?: boolean) => Promise<string | null>;
  preferences: UserPreferences;
  watchStats: UserWatchStats;
  equippedBadges: AchievementId[];
  equippingBadgeId: AchievementId | null;
  levelInfo: XpLevelInfo;
  xpHistory: XpHistoryItem[];
  levelUpEvent: LevelUpEventPayload | null;
  dismissLevelUp: () => void;
  watchlist: LibraryAnimeItem[];
  favorites: LibraryAnimeItem[];
  favoriteCharacters: FavoriteCharacterItem[];
  history: WatchHistoryItem[];
  isAuthModalOpen: boolean;
  authError: string | null;
  authNotice: string | null;
  authLoading: boolean;
  clearAuthMessages: () => void;
  openAuthModal: () => void;
  closeAuthModal: () => void;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (email: string, password: string, displayName?: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshEmailVerification: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
  isInWatchlist: (animeId: number) => boolean;
  isFavorite: (animeId: number) => boolean;
  isFavoriteCharacter: (characterKey: string) => boolean;
  getHistoryForAnime: (animeId: number) => WatchHistoryItem | undefined;
  toggleWatchlist: (anime: AnimeSummary) => Promise<void>;
  toggleFavorite: (anime: AnimeSummary) => Promise<void>;
  toggleFavoriteCharacter: (char: CharacterProfile) => Promise<void>;
  saveWatchProgress: (item: Omit<WatchHistoryItem, 'updatedAt'>) => Promise<void>;
  recordWatchPlayback: (input: PlaybackRecordInput) => Promise<void>;
  recordWatchCompletion: (animeId: number, episodeNumber: number) => Promise<void>;
  removeHistoryItem: (animeId: number) => Promise<void>;
  clearHistory: () => Promise<void>;
  updatePreferences: (patch: Partial<UserPreferences>) => Promise<void>;
  equipBadge: (badgeId: AchievementId) => Promise<EquipBadgeResult>;
  unequipBadge: (badgeId: AchievementId) => Promise<EquipBadgeResult>;
  toggleEquipBadge: (badgeId: AchievementId) => Promise<EquipBadgeResult>;
  showLoginVpnNotice: boolean;
  dismissLoginVpnNotice: () => void;
  profiles: UserProfileSlot[];
  activeProfile: UserProfileSlot;
  isKidsProfile: boolean;
  switchProfile: (profileId: string) => void;
  createProfile: (input: { name: string; avatarUrl?: string; isKids?: boolean }) => Promise<UserProfileSlot>;
  updateProfileSlot: (
    profileId: string,
    patch: { name?: string; avatarUrl?: string; isKids?: boolean }
  ) => Promise<void>;
  deleteProfileSlot: (profileId: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(!isFirebaseConfigured);
  const [authSessionRevision, setAuthSessionRevision] = useState(0);
  const [isAdmin, setIsAdmin] = useState(false);
  const [sessionPrefs, setSessionPrefs] = useState<UserPreferences>(DEFAULT_SIGNED_OUT_PREFERENCES);

  const [cloudPrefs, setCloudPrefs] = useState<UserPreferences>(DEFAULT_SIGNED_OUT_PREFERENCES);
  const [cloudWatchStats, setCloudWatchStats] = useState<UserWatchStats>(DEFAULT_WATCH_STATS);
  const [cloudEquippedBadges, setCloudEquippedBadges] = useState<AchievementId[]>([]);
  const [equippingBadgeId, setEquippingBadgeId] = useState<AchievementId | null>(null);
  const [cloudDailyActivity, setCloudDailyActivity] = useState<Record<string, number>>({});
  const [cloudWatchlist, setCloudWatchlist] = useState<LibraryAnimeItem[]>([]);
  const [cloudFavorites, setCloudFavorites] = useState<LibraryAnimeItem[]>([]);
  const [cloudFavoriteCharacters, setCloudFavoriteCharacters] = useState<FavoriteCharacterItem[]>([]);
  const [cloudHistory, setCloudHistory] = useState<WatchHistoryItem[]>([]);
  const [secondaryProfiles, setSecondaryProfiles] = useState<UserProfileSlot[]>([]);
  const [profilesLoaded, setProfilesLoaded] = useState(false);
  const [activeProfileId, setActiveProfileId] = useState<string>('primary');

  const [cloudXp, setCloudXp] = useState<number>(0);
  const [xpHistory, setXpHistory] = useState<XpHistoryItem[]>([]);
  const [levelUpEvent, setLevelUpEvent] = useState<LevelUpEventPayload | null>(null);
  const xpStateRef = useRef<{
    xp: number;
    lastLoginXpDay: string;
    lastGoalXpDay: string;
    awardedMilestones: number[];
    profileLoaded: boolean;
  }>({
    xp: 0,
    lastLoginXpDay: '',
    lastGoalXpDay: '',
    awardedMilestones: [],
    profileLoaded: false,
  });
  const claimedXpSessionKeysRef = useRef<Set<string>>(new Set());
  const xpHistoryRef = useRef<XpHistoryItem[]>([]);
  xpHistoryRef.current = xpHistory;

  const cloudWatchStatsRef = useRef<UserWatchStats>(cloudWatchStats);
  cloudWatchStatsRef.current = cloudWatchStats;
  const cloudEquippedBadgesRef = useRef<AchievementId[]>(cloudEquippedBadges);
  cloudEquippedBadgesRef.current = cloudEquippedBadges;
  const cloudDailyActivityRef = useRef<Record<string, number>>(cloudDailyActivity);
  cloudDailyActivityRef.current = cloudDailyActivity;

  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const lastSavedProgressRef = useRef<
    Map<
      number,
      {
        episodeId: string;
        episodeNumber: number;
        audioMode: string;
        serverName: string;
        progressSeconds: number;
        writtenAt: number;
      }
    >
  >(new Map());
  const lastSyncedArraysRef = useRef<{
    uid: string;
    streakDaysLen: number;
    watchedAnimeLen: number;
    achievementsLen: number;
  } | null>(null);
  const profileReadyPromiseRef = useRef<Promise<void>>(Promise.resolve());
  const playbackQueueRef = useRef<Promise<void>>(Promise.resolve());
  const watchLogSessionSecondsRef = useRef<Map<string, number>>(new Map());
  const createdWatchLogsRef = useRef<Set<string>>(new Set());
  const completedWatchLogsRef = useRef<Set<string>>(new Set());

  const [showLoginVpnNotice, setShowLoginVpnNotice] = useState(false);
  const hadUnauthenticatedStateRef = useRef(false);
  const pendingFreshLoginRef = useRef(false);
  const activeVpnNoticeKeyRef = useRef<string | null>(null);
  const dismissedVpnNoticeKeysRef = useRef<Set<string>>(new Set());

  const isVpnNoticeDismissed = useCallback((key: string): boolean => {
    if (dismissedVpnNoticeKeysRef.current.has(key)) return true;
    try {
      return sessionStorage.getItem(key) === '1';
    } catch {
      return false;
    }
  }, []);

  const clearVpnNoticeAcks = useCallback(() => {
    dismissedVpnNoticeKeysRef.current.clear();
    activeVpnNoticeKeyRef.current = null;
    try {
      const toRemove: string[] = [];
      for (let i = 0; i < sessionStorage.length; i += 1) {
        const k = sessionStorage.key(i);
        if (k && k.startsWith(VPN_NOTICE_ACK_PREFIX)) {
          toRemove.push(k);
        }
      }
      toRemove.forEach((k) => sessionStorage.removeItem(k));
    } catch {
      // ignore storage errors
    }
  }, []);

  const prepareFreshLoginVpnNotice = useCallback(() => {
    clearVpnNoticeAcks();
    pendingFreshLoginRef.current = true;
  }, [clearVpnNoticeAcks]);

  const ensureFreshLoginVpnNotice = useCallback(
    (firebaseUser: User | null | undefined) => {
      if (!firebaseUser || !firebaseUser.emailVerified) return;
      const key = getVpnNoticeSessionKey(firebaseUser);
      activeVpnNoticeKeyRef.current = key;
      if (!isVpnNoticeDismissed(key)) {
        pendingFreshLoginRef.current = false;
        hadUnauthenticatedStateRef.current = false;
        setShowLoginVpnNotice(true);
      }
    },
    [isVpnNoticeDismissed]
  );

  const dismissLoginVpnNotice = useCallback(() => {
    const fallbackUser = auth?.currentUser || user;
    const key =
      activeVpnNoticeKeyRef.current ||
      (fallbackUser ? getVpnNoticeSessionKey(fallbackUser) : null);
    if (key) {
      dismissedVpnNoticeKeysRef.current.add(key);
      try {
        sessionStorage.setItem(key, '1');
      } catch {
        // ignore storage errors
      }
    }
    pendingFreshLoginRef.current = false;
    setShowLoginVpnNotice(false);
  }, [user]);

  useEffect(() => {
    if (!isFirebaseConfigured) return;
    const runProbe = () => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      void testFirestoreConnection();
    };
    const timer = window.setTimeout(runProbe, 2500);
    window.addEventListener('online', runProbe);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('online', runProbe);
    };
  }, []);

  useEffect(() => {
    const handleSessionExpired = (e: Event) => {
      const detail = (e as CustomEvent<{ message?: string }>).detail;
      const msg = detail?.message || 'Your session has expired. Please sign in again.';
      setAuthError(msg);
      if (auth && auth.currentUser) {
        firebaseSignOut(auth).catch(() => {});
      }
      setIsAdmin(false);
      setIsAuthModalOpen(true);
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, handleSessionExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, handleSessionExpired);
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setAuthReady(true);
      return;
    }

    if (Capacitor.isNativePlatform()) {
      ensureNativeSocialLoginInitialized().catch(() => {
        // Retry and surface errors during explicit user sign-in
      });
    } else {
      getRedirectResult(auth)
        .then((result) => {
          if (result?.user) {
            setIsAuthModalOpen(false);
            if (result.user.emailVerified) {
              ensureFreshLoginVpnNotice(result.user);
            }
          }
        })
        .catch((err) => {
          const msg = formatFirebaseAuthError(err, 'google');
          if (msg) setAuthError(msg);
        });
    }

    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      console.info('[KuroStream Auth State]', {
        projectId: auth?.app?.options?.projectId || firebaseDiagnostics.projectId,
        authInitStatus: firebaseDiagnostics.authInitStatus,
        signedIn: Boolean(firebaseUser),
        emailVerified: Boolean(firebaseUser?.emailVerified),
        providers: firebaseUser?.providerData?.map((p) => p.providerId) || [],
      });
      setUser(firebaseUser);
      setAuthReady(true);

      if (!firebaseUser) {
        hadUnauthenticatedStateRef.current = true;
        pendingFreshLoginRef.current = false;
        activeVpnNoticeKeyRef.current = null;
        setShowLoginVpnNotice(false);
        setIsAdmin(false);
        setCloudEquippedBadges([]);
        cloudEquippedBadgesRef.current = [];
        setCloudWatchStats(DEFAULT_WATCH_STATS);
        cloudWatchStatsRef.current = DEFAULT_WATCH_STATS;
        setCloudDailyActivity({});
        cloudDailyActivityRef.current = {};
        setCloudWatchlist([]);
        setCloudFavorites([]);
        setCloudHistory([]);
        setSecondaryProfiles([]);
        setProfilesLoaded(false);
        setActiveProfileId('primary');
        setCloudXp(0);
        setXpHistory([]);
        setLevelUpEvent(null);
        xpStateRef.current = {
          xp: 0,
          lastLoginXpDay: '',
          lastGoalXpDay: '',
          awardedMilestones: [],
          profileLoaded: false,
        };
        claimedXpSessionKeysRef.current.clear();
        lastSavedProgressRef.current.clear();
        lastSyncedArraysRef.current = null;
        watchLogSessionSecondsRef.current.clear();
        createdWatchLogsRef.current.clear();
        completedWatchLogsRef.current.clear();
        return;
      }

      if (!firebaseUser.emailVerified) {
        hadUnauthenticatedStateRef.current = true;
      } else {
        setActiveProfileId(readStoredActiveProfileId(firebaseUser.uid));
        const vpnNoticeKey = getVpnNoticeSessionKey(firebaseUser);
        activeVpnNoticeKeyRef.current = vpnNoticeKey;
        if (
          (hadUnauthenticatedStateRef.current || pendingFreshLoginRef.current) &&
          !isVpnNoticeDismissed(vpnNoticeKey)
        ) {
          pendingFreshLoginRef.current = false;
          hadUnauthenticatedStateRef.current = false;
          setShowLoginVpnNotice(true);
        } else {
          hadUnauthenticatedStateRef.current = false;
          pendingFreshLoginRef.current = false;
        }

        const storedForUser = getStoredWatchStats(firebaseUser.uid);
        cloudWatchStatsRef.current = storedForUser;
        setCloudWatchStats(storedForUser);
        setAuthSessionRevision((v) => v + 1);
      }
    });

    return () => unsub();
  }, []);

  useEffect(() => {
    if (!authReady) return;
    const activeUser = auth?.currentUser || user;
    if (!activeUser || !activeUser.emailVerified) {
      setIsAdmin(false);
      return;
    }

    let cancelled = false;
    const firebaseUser = activeUser;

    // Ensure ID token claims reflect verified email & verify Admin privileges
    (async () => {
      try {
        let tokenResult = await firebaseUser.getIdTokenResult();
        if (cancelled || auth?.currentUser?.uid !== firebaseUser.uid) return;
        if (tokenResult?.claims?.email_verified !== true) {
          tokenResult = await firebaseUser.getIdTokenResult(true);
          if (cancelled || auth?.currentUser?.uid !== firebaseUser.uid) return;
        }

          if (tokenResult?.claims?.admin === true) {
            setIsAdmin(true);
          } else {
            fetch(resolveApiUrl('/api/auth/admin-status'), {
              method: 'GET',
              headers: {
                Authorization: `Bearer ${tokenResult.token}`,
              },
            })
              .then(async (adminRes) => {
                if (auth?.currentUser?.uid !== firebaseUser.uid) return;
                if (adminRes.ok) {
                  const adminJson = (await adminRes.json()) as {
                    isAdmin?: boolean;
                    claimSynced?: boolean;
                  };
                  const authorized = adminJson.isAdmin === true;
                  setIsAdmin(authorized);
                  if (authorized && adminJson.claimSynced) {
                    await firebaseUser.getIdTokenResult(true).catch(() => {});
                  }
                } else {
                  setIsAdmin(false);
                }
              })
              .catch(() => {
                if (auth?.currentUser?.uid === firebaseUser.uid) {
                  setIsAdmin(false);
                }
              });
          }
        } catch {
          if (!cancelled && auth?.currentUser?.uid === firebaseUser.uid) {
            setIsAdmin(false);
          }
        }
      })();

      if (db && firebaseUser.emailVerified) {
        const userRef = doc(db, 'users', firebaseUser.uid);
        const todayKey = getTodayUtcKey();

        const isOfflineError = (error: unknown): boolean => {
          const code = (error as { code?: string } | null)?.code || '';
          const msg = (error instanceof Error ? error.message : String(error || '')).toLowerCase();
          return (
            code === 'unavailable' ||
            msg.includes('the client is offline') ||
            msg.includes('could not reach cloud firestore') ||
            msg.includes("backend didn't respond")
          );
        };

        const ensureProfile = async (isRetry = false): Promise<void> => {
          let phase: OperationType = OperationType.GET;
          try {
            const tokenRes = await firebaseUser.getIdTokenResult().catch(() => null);
            if (tokenRes && tokenRes.claims?.email_verified !== true) {
              await firebaseUser.getIdToken(true).catch(() => {});
            }
            const isAdminClaim = tokenRes?.claims?.admin === true;

            let snap: Awaited<ReturnType<typeof getDoc>> | null = null;
            let resolvedFromServer = false;
            try {
              snap = await getDocFromServer(userRef);
              resolvedFromServer = true;
            } catch (serverErr) {
              try {
                snap = await getDoc(userRef);
              } catch (cacheErr) {
                if (isOfflineError(serverErr) || isOfflineError(cacheErr)) {
                  console.warn(
                    `[AuthContext] Firestore offline while loading users/${firebaseUser.uid}; deferring profile sync until reconnected.`
                  );
                  return;
                }
                throw cacheErr;
              }
            }

            if (!snap.exists()) {
              if (!resolvedFromServer) {
                return;
              }
              phase = OperationType.WRITE;
              const safeName = (firebaseUser.displayName?.trim() || 'Anime Fan').slice(0, 80);
              const kurostreamId = generateKuroStreamId(firebaseUser.uid);
              const payload: Record<string, unknown> = {
                uid: firebaseUser.uid,
                displayName: safeName,
                preferredAudio: 'sub',
                autoNext: true,
                equippedBadges: [],
                kurostreamId,
                status: 'Ready for legendary anime marathons!',
                defaultQuality: getStoredVideoQuality() || 'auto',
                themeColor: 'purple',
                preferredLanguage: 'sub',
                favoriteGenres: ['Action', 'Romance', 'Fantasy'],
                favoriteAnimeIds: [],
                lastActiveDay: todayKey,
                lastActiveAt: serverTimestamp(),
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              };
              if (firebaseUser.email && firebaseUser.email.trim()) {
                payload.email = firebaseUser.email.trim().slice(0, 160);
              }
              if (firebaseUser.photoURL) {
                payload.photoURL = firebaseUser.photoURL.slice(0, 500);
              }
              await setDoc(userRef, payload);
              return;
            } else {
              const existingData = snap.data() as Record<string, unknown>;
              const { repairPayload, needsRepair } = buildUserProfileRepairPatch(
                existingData,
                firebaseUser,
                isAdminClaim,
                todayKey
              );
              const authEmail = firebaseUser.email?.trim().slice(0, 160);

              // Update activity timestamp at most once per 5 minutes per browser session
              let shouldPing = true;
              try {
                const lastPingRaw = sessionStorage.getItem(ACTIVE_PING_STORAGE_KEY);
                if (lastPingRaw) {
                  const parsed = JSON.parse(lastPingRaw) as { uid?: string; ts?: number; day?: string };
                  if (
                    parsed.uid === firebaseUser.uid &&
                    parsed.day === todayKey &&
                    typeof parsed.ts === 'number' &&
                    Date.now() - parsed.ts < 5 * 60 * 1000
                  ) {
                    shouldPing = false;
                  }
                }
              } catch {
                // ignore sessionStorage access errors
              }

              if (shouldPing || needsRepair) {
                phase = OperationType.WRITE;
                const updatePayload: Record<string, unknown> = {
                  ...repairPayload,
                  updatedAt: serverTimestamp(),
                };
                if (shouldPing) {
                  updatePayload.lastActiveDay = todayKey;
                  updatePayload.lastActiveAt = serverTimestamp();
                  if (authEmail) {
                    updatePayload.email = authEmail;
                  }
                }
                await updateDoc(userRef, updatePayload);
                if (shouldPing) {
                  try {
                    sessionStorage.setItem(
                      ACTIVE_PING_STORAGE_KEY,
                      JSON.stringify({ uid: firebaseUser.uid, day: todayKey, ts: Date.now() })
                    );
                  } catch {
                    // ignore storage errors
                  }
                }
              }
            }
          } catch (err) {
            const code = (err as { code?: string } | null)?.code || '';
            if (!isRetry && code === 'permission-denied' && auth?.currentUser?.uid === firebaseUser.uid) {
              await firebaseUser.getIdToken(true).catch(() => {});
              return ensureProfile(true);
            }
            if (isOfflineError(err)) {
              console.warn(
                `[AuthContext] Firestore temporarily offline during ${phase} on users/${firebaseUser.uid}.`
              );
              return;
            }
            logFirestoreError(err, phase, `users/${firebaseUser.uid}`);
          }
        };
        profileReadyPromiseRef.current = ensureProfile();
        void profileReadyPromiseRef.current;
      }

    return () => {
      cancelled = true;
    };
  }, [authReady, user?.uid, authSessionRevision]);

  useEffect(() => {
    if (!authReady || !user || !user.emailVerified || !db) return;

    const uid = user.uid;
    const userPath = `users/${uid}`;
    const unsubUser = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          const userTheme = typeof d.theme === 'string' ? (d.theme as ThemeId) : undefined;
          const userThemeMode =
            d.themeMode === 'dark' || d.themeMode === 'light'
              ? (d.themeMode as ThemeMode)
              : undefined;
          if (userTheme) {
            applyTheme(userTheme);
          }
          if (userThemeMode) {
            applyThemeMode(userThemeMode);
          }
          setCloudPrefs({
            displayName: typeof d.displayName === 'string' ? d.displayName : user.displayName || 'Viewer',
            photoURL:
              typeof d.photoURL === 'string' && d.photoURL.trim()
                ? d.photoURL.trim()
                : user.photoURL || ASSETS.defaultAvatar,
            bannerURL:
              typeof d.bannerURL === 'string' && d.bannerURL.trim()
                ? d.bannerURL.trim()
                : undefined,
            preferredAudio:
              d.preferredAudio === 'dub'
                ? 'dub'
                : d.preferredAudio === 'hindi'
                  ? 'hindi'
                  : 'sub',
            autoNext: typeof d.autoNext === 'boolean' ? d.autoNext : true,
            theme: userTheme,
            themeMode: userThemeMode || getStoredThemeMode(),
            equippedFrame: typeof d.equippedFrame === 'string' ? (d.equippedFrame as ProfileFrameId) : 'none',
            loadingTheme: typeof d.loadingTheme === 'string' ? (d.loadingTheme as 'default' | DynamicLoadingStyleId) : 'purple-galaxy',
            loadingAnimationsEnabled: typeof d.loadingAnimationsEnabled === 'boolean' ? d.loadingAnimationsEnabled : true,
            loadingLightweightMode: typeof d.loadingLightweightMode === 'boolean' ? d.loadingLightweightMode : false,
            kurostreamId: typeof d.kurostreamId === 'string' ? d.kurostreamId : `KS-${user.uid.substring(0, 6).toUpperCase()}`,
            status: typeof d.status === 'string' ? d.status : 'Ready for anime!',
            defaultQuality: isValidVideoQualityPreference(d.defaultQuality)
              ? d.defaultQuality
              : getStoredVideoQuality(),
            themeColor: ['purple', 'red', 'blue', 'pink', 'gold', 'cyan', 'emerald'].includes(d.themeColor as string) ? d.themeColor : 'purple',
            preferredLanguage: ['sub', 'dub', 'hindi', 'bengali'].includes(d.preferredLanguage as string) ? d.preferredLanguage : 'sub',
            favoriteGenres: Array.isArray(d.favoriteGenres) ? d.favoriteGenres : ['Action', 'Romance', 'Fantasy'],
            favoriteAnimeIds: Array.isArray(d.favoriteAnimeIds) ? d.favoriteAnimeIds : [],
            notificationPreferences: {
              ...DEFAULT_NOTIFICATION_PREFERENCES,
              ...(sanitizeNotificationPreferences(d.notificationPreferences) || {}),
            },
            notificationSchedule: {
              ...DEFAULT_NOTIFICATION_SCHEDULE,
              ...(sanitizeNotificationSchedule(d.notificationSchedule) || {}),
            },
          });

          const { unlockedAchievements, achievementUnlockDates } = normalizeAchievementList(
            d.unlockedAchievements,
            d.achievementUnlockDates
          );
          const todayKey = getTodayDateKey();
          const mergedDaily = {
            ...(cloudDailyActivityRef.current || {}),
          };
          const loadedStats: UserWatchStats = {
            theme: userTheme,
            themeMode: userThemeMode,
            streakCurrent: typeof d.streakCurrent === 'number' ? d.streakCurrent : 0,
            streakLongest: typeof d.streakLongest === 'number' ? d.streakLongest : 0,
            streakLastWatchedDate:
              typeof d.streakLastWatchedDate === 'string' ? d.streakLastWatchedDate : undefined,
            streakWatchedDays: Array.isArray(d.streakWatchedDays) ? d.streakWatchedDays : [],
            totalEpisodesCompleted:
              typeof d.totalEpisodesCompleted === 'number' ? d.totalEpisodesCompleted : 0,
            todayEpisodesCompleted:
              d.todayCompletedDate === todayKey && typeof d.todayEpisodesCompleted === 'number'
                ? d.todayEpisodesCompleted
                : 0,
            todayCompletedDate:
              typeof d.todayCompletedDate === 'string' ? d.todayCompletedDate : todayKey,
            totalWatchSeconds:
              typeof d.totalWatchSeconds === 'number' && d.totalWatchSeconds >= 0
                ? d.totalWatchSeconds
                : 0,
            todayWatchSeconds:
              d.todayWatchDate === todayKey && typeof d.todayWatchSeconds === 'number'
                ? d.todayWatchSeconds
                : 0,
            todayWatchDate: typeof d.todayWatchDate === 'string' ? d.todayWatchDate : todayKey,
            watchedAnimeIds: Array.isArray(d.watchedAnimeIds)
              ? d.watchedAnimeIds.filter((id): id is string => typeof id === 'string')
              : [],
            dailyWatchSeconds: mergedDaily,
            unlockedAchievements,
            achievementUnlockDates,
            equippedFrame: typeof d.equippedFrame === 'string' ? (d.equippedFrame as ProfileFrameId) : 'none',
            lastCheckinDate: typeof d.lastCheckinDate === 'string' ? d.lastCheckinDate : undefined,
            checkinStreak: typeof d.checkinStreak === 'number' ? d.checkinStreak : 0,
            totalCheckins: typeof d.totalCheckins === 'number' ? d.totalCheckins : 0,
            coins: typeof d.coins === 'number' ? d.coins : 0,
          };
          cloudWatchStatsRef.current = loadedStats;
          setCloudWatchStats(loadedStats);
          saveStoredWatchStats(loadedStats, uid);

          const syncedEquipped = normalizeEquippedBadges(d.equippedBadges);
          cloudEquippedBadgesRef.current = syncedEquipped;
          setCloudEquippedBadges(syncedEquipped);

          const serverXp = typeof d.xp === 'number' && d.xp >= 0 ? Math.floor(d.xp) : 0;
          const serverLoginDay = typeof d.lastLoginXpDay === 'string' ? d.lastLoginXpDay : '';
          const serverGoalDay = typeof d.lastGoalXpDay === 'string' ? d.lastGoalXpDay : '';
          const serverMilestones = Array.isArray(d.xpStreakMilestones)
            ? d.xpStreakMilestones.filter((m): m is number => typeof m === 'number')
            : [];
          xpStateRef.current = {
            xp: Math.max(serverXp, xpStateRef.current.xp),
            lastLoginXpDay: serverLoginDay || xpStateRef.current.lastLoginXpDay,
            lastGoalXpDay: serverGoalDay || xpStateRef.current.lastGoalXpDay,
            awardedMilestones: Array.from(
              new Set([...serverMilestones, ...xpStateRef.current.awardedMilestones])
            ),
            profileLoaded: true,
          };
          setCloudXp(xpStateRef.current.xp);
        }
      },
      (error) => {
        logFirestoreError(error, OperationType.GET, userPath);
      }
    );

    const activityPath = `users/${uid}/watchActivity`;
    const unsubActivity = onSnapshot(
      query(collection(db, activityPath), where('ownerId', '==', uid)),
      (snap) => {
        const nextDaily: Record<string, number> = {};
        snap.docs.forEach((docSnap) => {
          const data = docSnap.data();
          const daysMap = data?.days;
          if (daysMap && typeof daysMap === 'object' && !Array.isArray(daysMap)) {
            for (const [dateKey, secs] of Object.entries(daysMap as Record<string, unknown>)) {
              if (
                /^\d{4}-\d{2}-\d{2}$/.test(dateKey) &&
                typeof secs === 'number' &&
                Number.isFinite(secs) &&
                secs >= 0
              ) {
                nextDaily[dateKey] = Math.round(secs);
              }
            }
          }
        });
        cloudDailyActivityRef.current = nextDaily;
        setCloudDailyActivity(nextDaily);
      },
      (error) => {
        logFirestoreError(error, OperationType.LIST, activityPath);
      }
    );

    const profilesPath = `users/${uid}/profiles`;
    const unsubProfiles = onSnapshot(
      query(collection(db, profilesPath), where('ownerId', '==', uid)),
      (snap) => {
        const list = snap.docs
          .map((docSnap): UserProfileSlot => {
            const d = docSnap.data();
            return {
              id: typeof d.id === 'string' && d.id ? d.id : docSnap.id,
              ownerId: typeof d.ownerId === 'string' ? d.ownerId : uid,
              name: typeof d.name === 'string' && d.name.trim() ? d.name.trim() : 'Profile',
              avatarUrl:
                typeof d.avatarUrl === 'string' && d.avatarUrl.trim()
                  ? d.avatarUrl.trim()
                  : ASSETS.defaultAvatar,
              isKids: Boolean(d.isKids),
              isPrimary: false,
              createdAt: toMillis(d.createdAt),
              updatedAt: toMillis(d.updatedAt),
            };
          })
          .sort((a, b) => a.createdAt - b.createdAt);
        setSecondaryProfiles(list);
        setProfilesLoaded(true);
      },
      (error) => {
        setProfilesLoaded(true);
        logFirestoreError(error, OperationType.LIST, profilesPath);
      }
    );

    const unsubXpHist = subscribeXpHistory(uid, (items) => {
      setXpHistory(items);
    });

    const unsubCharFav = subscribeFavoriteCharacters(uid, (items) => {
      setCloudFavoriteCharacters(items);
    });

    return () => {
      unsubUser();
      unsubActivity();
      unsubProfiles();
      unsubXpHist();
      unsubCharFav();
    };
  }, [authReady, user, authSessionRevision]);

  const effectiveActiveProfileId = useMemo(() => {
    if (!user || !user.emailVerified) return 'primary';
    if (activeProfileId === 'primary') return 'primary';
    if (!profilesLoaded) return activeProfileId;
    return secondaryProfiles.some((p) => p.id === activeProfileId) ? activeProfileId : 'primary';
  }, [user, activeProfileId, profilesLoaded, secondaryProfiles]);

  useEffect(() => {
    if (!user || !user.emailVerified || !profilesLoaded) return;
    if (activeProfileId !== 'primary' && !secondaryProfiles.some((p) => p.id === activeProfileId)) {
      setActiveProfileId('primary');
      writeStoredActiveProfileId(user.uid, 'primary');
    }
  }, [user, profilesLoaded, activeProfileId, secondaryProfiles]);

  useEffect(() => {
    if (!authReady || !user || !user.emailVerified || !db) return;

    const uid = user.uid;
    const basePath = getProfileCollectionBasePath(uid, effectiveActiveProfileId);
    lastSavedProgressRef.current.clear();

    const wlPath = `${basePath}/watchlist`;
    const unsubWl = onSnapshot(
      query(collection(db, wlPath), where('ownerId', '==', uid)),
      (snap) => {
        setCloudWatchlist(
          snap.docs
            .map((docSnap): LibraryAnimeItem => {
              const d = docSnap.data();
              return {
                animeId: Number(d.animeId),
                title: String(d.title),
                coverImage: String(d.coverImage || ''),
                format: typeof d.format === 'string' ? d.format : undefined,
                episodes: typeof d.episodes === 'number' ? d.episodes : undefined,
                averageScore: typeof d.averageScore === 'number' ? d.averageScore : undefined,
                addedAt: toMillis(d.addedAt),
              };
            })
            .sort((a, b) => b.addedAt - a.addedAt)
        );
      },
      (error) => {
        logFirestoreError(error, OperationType.LIST, wlPath);
      }
    );

    const favPath = `${basePath}/favorites`;
    const unsubFav = onSnapshot(
      query(collection(db, favPath), where('ownerId', '==', uid)),
      (snap) => {
        setCloudFavorites(
          snap.docs
            .map((docSnap): LibraryAnimeItem => {
              const d = docSnap.data();
              return {
                animeId: Number(d.animeId),
                title: String(d.title),
                coverImage: String(d.coverImage || ''),
                format: typeof d.format === 'string' ? d.format : undefined,
                episodes: typeof d.episodes === 'number' ? d.episodes : undefined,
                averageScore: typeof d.averageScore === 'number' ? d.averageScore : undefined,
                addedAt: toMillis(d.addedAt),
              };
            })
            .sort((a, b) => b.addedAt - a.addedAt)
        );
      },
      (error) => {
        logFirestoreError(error, OperationType.LIST, favPath);
      }
    );

    const histPath = `${basePath}/history`;
    const unsubHist = onSnapshot(
      query(collection(db, histPath), where('ownerId', '==', uid)),
      (snap) => {
        setCloudHistory(
          snap.docs
            .map((docSnap): WatchHistoryItem => {
              const d = docSnap.data();
              return {
                animeId: Number(d.animeId),
                title: String(d.title),
                coverImage: String(d.coverImage || ''),
                episodeId: String(d.episodeId),
                episodeNumber: Number(d.episodeNumber),
                episodeTitle: typeof d.episodeTitle === 'string' ? d.episodeTitle : undefined,
                serverName: typeof d.serverName === 'string' ? d.serverName : undefined,
                progressSeconds: Number(d.progressSeconds || 0),
                durationSeconds: Number(d.durationSeconds || 0),
                audioMode:
                  d.audioMode === 'dub'
                    ? 'dub'
                    : d.audioMode === 'hindi'
                      ? 'hindi'
                      : 'sub',
                updatedAt: toMillis(d.updatedAt),
              };
            })
            .sort((a, b) => b.updatedAt - a.updatedAt)
        );
      },
      (error) => {
        logFirestoreError(error, OperationType.LIST, histPath);
      }
    );

    return () => {
      unsubWl();
      unsubFav();
      unsubHist();
    };
  }, [authReady, user, authSessionRevision, effectiveActiveProfileId]);

  const clearAuthMessages = useCallback(() => {
    setAuthError(null);
    setAuthNotice(null);
  }, []);

  const signInWithGoogle = useCallback(async () => {
    if (!auth || !googleProvider) {
      setAuthError('Firebase Authentication is not configured.');
      return;
    }
    setAuthError(null);
    setAuthNotice(null);
    setAuthLoading(true);
    try {
      prepareFreshLoginVpnNotice();
      if (Capacitor.isNativePlatform()) {
        await ensureNativeSocialLoginInitialized();
        const response = await SocialLogin.login({
          provider: 'google',
          options: {
            style: 'standard',
          },
        });
        const idToken =
          response.result.responseType === 'online' ? response.result.idToken : null;
        if (!idToken) {
          throw new Error('Google Sign-In did not return an ID token.');
        }
        const credential = GoogleAuthProvider.credential(idToken);
        const cred = await signInWithCredential(auth, credential);
        setIsAuthModalOpen(false);
        ensureFreshLoginVpnNotice(cred.user);
        return;
      }

      const cred = await signInWithPopup(auth, googleProvider);
      setIsAuthModalOpen(false);
      ensureFreshLoginVpnNotice(cred.user);
    } catch (err) {
      pendingFreshLoginRef.current = false;
      const code = (err as { code?: string } | null)?.code;
      if (
        !Capacitor.isNativePlatform() &&
        (code === 'auth/popup-blocked' ||
          code === 'auth/operation-not-supported-in-this-environment')
      ) {
        try {
          prepareFreshLoginVpnNotice();
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirectErr) {
          pendingFreshLoginRef.current = false;
          const msg = formatFirebaseAuthError(redirectErr, 'google');
          if (msg) setAuthError(msg);
          return;
        }
      }
      const msg = formatFirebaseAuthError(err, 'google');
      if (msg) setAuthError(msg);
    } finally {
      setAuthLoading(false);
    }
  }, [ensureFreshLoginVpnNotice, prepareFreshLoginVpnNotice]);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    if (!auth) {
      setAuthError('Firebase Authentication is not configured.');
      return;
    }
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setAuthError('Please enter both your email and password.');
      return;
    }
    setAuthError(null);
    setAuthNotice(null);
    setAuthLoading(true);
    const projectId = auth.app.options.projectId || firebaseDiagnostics.projectId;
    console.info('[KuroStream Auth] Attempting Email/Password sign-in', {
      projectId,
      runtime: firebaseDiagnostics.runtime,
      authInitStatus: firebaseDiagnostics.authInitStatus,
    });
    try {
      prepareFreshLoginVpnNotice();
      const cred = await signInWithEmailAndPassword(auth, trimmedEmail, password);
      await cred.user.reload().catch(() => {});
      console.info('[KuroStream Auth] Email/Password sign-in succeeded', {
        projectId,
        emailVerified: cred.user.emailVerified,
      });
      if (cred.user.emailVerified) {
        setIsAuthModalOpen(false);
        ensureFreshLoginVpnNotice(cred.user);
      } else {
        pendingFreshLoginRef.current = false;
        setAuthNotice(
          'Signed in! Please verify your email address via the link sent to your inbox to enable Firestore cloud sync.'
        );
      }
    } catch (err) {
      pendingFreshLoginRef.current = false;
      const code = (err as { code?: string } | null)?.code || 'unknown';
      console.warn('[KuroStream Auth] Email/Password sign-in error', {
        projectId,
        code,
      });
      const msg = formatFirebaseAuthError(err, 'email');
      if (msg) setAuthError(msg);
    } finally {
      setAuthLoading(false);
    }
  }, [ensureFreshLoginVpnNotice, prepareFreshLoginVpnNotice]);

  const registerWithEmail = useCallback(
    async (email: string, password: string, displayName?: string) => {
      if (!auth) {
        setAuthError('Firebase Authentication is not configured.');
        return;
      }
      const trimmedEmail = email.trim();
      const trimmedName = displayName?.trim() || '';
      if (!trimmedEmail || !password) {
        setAuthError('Please enter an email address and password.');
        return;
      }
      setAuthError(null);
      setAuthNotice(null);
      setAuthLoading(true);
      const projectId = auth.app.options.projectId || firebaseDiagnostics.projectId;
      console.info('[KuroStream Auth] Attempting Email/Password registration', {
        projectId,
        runtime: firebaseDiagnostics.runtime,
      });
      try {
        const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
        if (trimmedName) {
          await updateProfile(cred.user, {
            displayName: trimmedName.slice(0, 80),
          }).catch(() => {});
        }
        await sendEmailVerification(cred.user).catch(() => {});
        console.info('[KuroStream Auth] Email/Password registration succeeded', {
          projectId,
          emailVerified: cred.user.emailVerified,
        });
        setAuthNotice(
          'Account created! A verification link has been sent to your email. Verify your email to activate Firestore cloud sync.'
        );
      } catch (err) {
        const code = (err as { code?: string } | null)?.code || 'unknown';
        console.warn('[KuroStream Auth] Email/Password registration error', {
          projectId,
          code,
        });
        const msg = formatFirebaseAuthError(err, 'email');
        if (msg) setAuthError(msg);
      } finally {
        setAuthLoading(false);
      }
    },
    []
  );

  const resendVerificationEmail = useCallback(async () => {
    if (!auth?.currentUser) return;
    setAuthError(null);
    setAuthNotice(null);
    setAuthLoading(true);
    try {
      await sendEmailVerification(auth.currentUser);
      setAuthNotice('Verification email sent. Check your inbox and spam folder.');
    } catch (err) {
      const msg = formatFirebaseAuthError(err, 'email');
      if (msg) setAuthError(msg);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const refreshEmailVerification = useCallback(async () => {
    if (!auth?.currentUser) return;
    setAuthError(null);
    setAuthNotice(null);
    setAuthLoading(true);
    try {
      await auth.currentUser.reload();
      await auth.currentUser.getIdToken(true);
      setUser(auth.currentUser);
      if (auth.currentUser.emailVerified) {
        setAuthSessionRevision((v) => v + 1);
        setAuthNotice('Email verified! Cloud sync is now active.');
        setIsAuthModalOpen(false);
        prepareFreshLoginVpnNotice();
        ensureFreshLoginVpnNotice(auth.currentUser);
      } else {
        setAuthError('Email is not verified yet. Please click the link sent to your email first.');
      }
    } catch (err) {
      const msg = formatFirebaseAuthError(err, 'email');
      if (msg) setAuthError(msg);
    } finally {
      setAuthLoading(false);
    }
  }, [ensureFreshLoginVpnNotice, prepareFreshLoginVpnNotice]);

  const sendPasswordReset = useCallback(async (email: string) => {
    if (!auth) {
      setAuthError('Firebase is not configured.');
      return;
    }
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setAuthError('Enter your email address first to reset your password.');
      return;
    }
    setAuthError(null);
    setAuthNotice(null);
    setAuthLoading(true);
    try {
      await sendPasswordResetEmail(auth, trimmedEmail);
      setAuthNotice('Password reset email sent. Check your inbox.');
    } catch (err) {
      const msg = formatFirebaseAuthError(err, 'email');
      if (msg) setAuthError(msg);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const signOut = useCallback(async () => {
    clearVpnNoticeAcks();
    setShowLoginVpnNotice(false);
    hadUnauthenticatedStateRef.current = true;
    pendingFreshLoginRef.current = false;
    if (auth && user) {
      try {
        const pushMod = await import('@/src/services/pushNotificationsClient');
        await pushMod.unregisterPushNotifications(user.uid);
      } catch {
        // Non-fatal cleanup
      }
      await firebaseSignOut(auth);
      setIsAdmin(false);
    }
    if (Capacitor.isNativePlatform()) {
      await SocialLogin.logout({ provider: 'google' }).catch(() => {});
    }
  }, [clearVpnNoticeAcks, user]);

  const getIdToken = useCallback(
    async (forceRefresh = false): Promise<string | null> => {
      const currentUser = auth?.currentUser || user;
      if (!currentUser) return null;
      try {
        let token = await currentUser.getIdToken(forceRefresh);
        if (typeof token !== 'string' || token.split('.').length !== 3) {
          if (!forceRefresh) {
            token = await currentUser.getIdToken(true);
          }
        }
        return typeof token === 'string' && token.split('.').length === 3 ? token : null;
      } catch (err) {
        const code = (err as { code?: string } | null)?.code || 'unknown';
        console.warn('[KuroStream Auth] Failed to obtain Firebase ID token', {
          projectId: auth?.app?.options?.projectId || firebaseDiagnostics.projectId,
          forceRefresh,
          code,
        });
        if (!forceRefresh) {
          try {
            const retried = await currentUser.getIdToken(true);
            return typeof retried === 'string' && retried.split('.').length === 3 ? retried : null;
          } catch {
            return null;
          }
        }
        return null;
      }
    },
    [user]
  );

  const hasVerifiedCloudSession = Boolean(user && user.emailVerified);
  const watchlist = hasVerifiedCloudSession ? cloudWatchlist : [];
  const favorites = hasVerifiedCloudSession ? cloudFavorites : [];
  const history = hasVerifiedCloudSession ? cloudHistory : [];
  const preferences = hasVerifiedCloudSession ? cloudPrefs : sessionPrefs;
  const watchStats = useMemo<UserWatchStats>(() => {
    if (!hasVerifiedCloudSession) return DEFAULT_WATCH_STATS;
    return {
      ...cloudWatchStats,
      dailyWatchSeconds: {
        ...(cloudWatchStats.dailyWatchSeconds || {}),
        ...cloudDailyActivity,
      },
    };
  }, [hasVerifiedCloudSession, cloudWatchStats, cloudDailyActivity]);
  const equippedBadges = useMemo<AchievementId[]>(() => {
    if (!hasVerifiedCloudSession) return [];
    return normalizeEquippedBadges(cloudEquippedBadges, watchStats, isAdmin);
  }, [hasVerifiedCloudSession, cloudEquippedBadges, watchStats, isAdmin]);

  const levelInfo = useMemo<XpLevelInfo>(
    () => computeLevelFromXp(cloudXp, isAdmin),
    [cloudXp, isAdmin]
  );

  const triggerVerifiedXpClaim = useCallback(
    async (
      params: Omit<Parameters<typeof claimAndPersistVerifiedXp>[0], 'uid' | 'idToken' | 'currentTotalXp'>
    ) => {
      if (!user || !user.emailVerified || isAdmin) return null;
      const safeKey = params.eventKey.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128);
      if (claimedXpSessionKeysRef.current.has(safeKey)) return null;
      if (xpHistoryRef.current.some((entry) => entry.eventKey === safeKey || entry.id === safeKey)) {
        claimedXpSessionKeysRef.current.add(safeKey);
        return null;
      }
      claimedXpSessionKeysRef.current.add(safeKey);

      const idToken = await getIdToken(false);
      if (!idToken) return null;

      const result = await claimAndPersistVerifiedXp({
        ...params,
        eventKey: safeKey,
        uid: user.uid,
        idToken,
        currentTotalXp: xpStateRef.current.xp,
        awardedMilestones: xpStateRef.current.awardedMilestones,
      });

      if (result?.awarded) {
        xpStateRef.current.xp = result.nextTotalXp;
        if (params.actionType === 'daily_login' && params.todayKey) {
          xpStateRef.current.lastLoginXpDay = params.todayKey;
        }
        if (params.actionType === 'daily_goal' && params.todayKey) {
          xpStateRef.current.lastGoalXpDay = params.todayKey;
        }
        if (params.actionType === 'streak_milestone' && params.milestoneDays) {
          xpStateRef.current.awardedMilestones = Array.from(
            new Set([...xpStateRef.current.awardedMilestones, params.milestoneDays])
          );
        }
        setCloudXp(result.nextTotalXp);
        if (result.leveledUp) {
          setLevelUpEvent({
            fromLevel: result.prevLevel,
            toLevel: result.nextLevel,
            title: result.levelTitle,
            xpGained: result.xpDelta,
            reason: result.reason || 'Level Up!',
          });
        }
      }
      return result;
    },
    [user, isAdmin, getIdToken]
  );

  // Automatic Daily Login XP (+5 XP) once profile finishes initial load
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified || isAdmin) return;
    const todayKey = getTodayUtcKey();
    const timer = window.setTimeout(() => {
      if (!xpStateRef.current.profileLoaded) return;
      if (xpStateRef.current.lastLoginXpDay === todayKey) return;
      void triggerVerifiedXpClaim({
        actionType: 'daily_login',
        eventKey: `login_${todayKey}`,
        todayKey,
      });
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [authReady, user, isAdmin, cloudXp, triggerVerifiedXpClaim]);

  const dismissLevelUp = useCallback(() => {
    setLevelUpEvent(null);
  }, []);

  const isInWatchlist = useCallback(
    (animeId: number) => watchlist.some((item) => item.animeId === animeId),
    [watchlist]
  );

  const isFavorite = useCallback(
    (animeId: number) => favorites.some((item) => item.animeId === animeId),
    [favorites]
  );

  const getHistoryForAnime = useCallback(
    (animeId: number) => history.find((item) => item.animeId === animeId),
    [history]
  );

  const toggleWatchlist = useCallback(
    async (anime: AnimeSummary) => {
      if (!user || !user.emailVerified || !db) {
        setAuthError(null);
        setAuthNotice(
          user && !user.emailVerified
            ? 'Verify your email address to save anime to your watchlist.'
            : 'Sign in with Google or Email to save anime to your watchlist.'
        );
        setIsAuthModalOpen(true);
        return;
      }

      const title = (getDisplayTitle(anime.title).trim() || 'Untitled').slice(0, 240);
      const coverImage = (anime.coverImage?.large || anime.coverImage?.extraLarge || '').slice(0, 500);
      const exists = watchlist.some((w) => w.animeId === anime.id);
      const path = `${getProfileCollectionBasePath(user.uid, effectiveActiveProfileId)}/watchlist/${anime.id}`;

      try {
        if (exists) {
          await deleteDoc(doc(db, path));
        } else {
          const payload: Record<string, unknown> = {
            ownerId: user.uid,
            animeId: anime.id,
            title,
            coverImage,
            addedAt: serverTimestamp(),
          };
          if (anime.format) payload.format = String(anime.format).slice(0, 40);
          if (typeof anime.episodes === 'number' && anime.episodes >= 0) {
            payload.episodes = anime.episodes;
          }
          if (
            typeof anime.averageScore === 'number' &&
            anime.averageScore >= 0 &&
            anime.averageScore <= 100
          ) {
            payload.averageScore = anime.averageScore;
          }
          await setDoc(doc(db, path), payload);
        }
      } catch (err) {
        handleFirestoreError(err, exists ? OperationType.DELETE : OperationType.CREATE, path);
      }
    },
    [user, watchlist, effectiveActiveProfileId]
  );

  const toggleFavorite = useCallback(
    async (anime: AnimeSummary) => {
      if (!user || !user.emailVerified || !db) {
        setAuthError(null);
        setAuthNotice(
          user && !user.emailVerified
            ? 'Verify your email address to save favorite anime.'
            : 'Sign in with Google or Email to save favorite anime.'
        );
        setIsAuthModalOpen(true);
        return;
      }

      const title = (getDisplayTitle(anime.title).trim() || 'Untitled').slice(0, 240);
      const coverImage = (anime.coverImage?.large || anime.coverImage?.extraLarge || '').slice(0, 500);
      const exists = favorites.some((f) => f.animeId === anime.id);
      const path = `${getProfileCollectionBasePath(user.uid, effectiveActiveProfileId)}/favorites/${anime.id}`;

      try {
        if (exists) {
          await deleteDoc(doc(db, path));
        } else {
          const payload: Record<string, unknown> = {
            ownerId: user.uid,
            animeId: anime.id,
            title,
            coverImage,
            addedAt: serverTimestamp(),
          };
          if (anime.format) payload.format = String(anime.format).slice(0, 40);
          if (typeof anime.episodes === 'number' && anime.episodes >= 0) {
            payload.episodes = anime.episodes;
          }
          if (
            typeof anime.averageScore === 'number' &&
            anime.averageScore >= 0 &&
            anime.averageScore <= 100
          ) {
            payload.averageScore = anime.averageScore;
          }
          await setDoc(doc(db, path), payload);
        }
      } catch (err) {
        handleFirestoreError(err, exists ? OperationType.DELETE : OperationType.CREATE, path);
      }
    },
    [user, favorites, effectiveActiveProfileId]
  );

  const isFavoriteCharacter = useCallback(
    (characterKey: string): boolean => {
      return cloudFavoriteCharacters.some((c) => c.characterKey === characterKey);
    },
    [cloudFavoriteCharacters]
  );

  const toggleFavoriteCharacter = useCallback(
    async (char: CharacterProfile) => {
      if (!user || !user.emailVerified || !db) {
        setAuthError(null);
        setAuthNotice(
          user && !user.emailVerified
            ? 'Verify your email address to save favorite characters.'
            : 'Sign in with Google or Email to save favorite characters.'
        );
        setIsAuthModalOpen(true);
        return;
      }
      const exists = isFavoriteCharacter(char.key);
      try {
        await toggleFavoriteCharacterInFirestore(user.uid, char, exists);
      } catch (err) {
        logFirestoreError(
          err,
          exists ? OperationType.DELETE : OperationType.CREATE,
          `users/${user.uid}/favoriteCharacters`
        );
      }
    },
    [user, isFavoriteCharacter]
  );

  const saveWatchProgress = useCallback(
    async (item: Omit<WatchHistoryItem, 'updatedAt'>) => {
      if (!user || !user.emailVerified || !db) {
        return;
      }

      const safeTitle = (item.title?.trim() || 'Untitled').slice(0, 240);
      const safeCover = (item.coverImage || '').slice(0, 500);
      const safeEpId = (item.episodeId?.trim() || 'ep-1').slice(0, 200);
      const safeEpTitle = item.episodeTitle ? item.episodeTitle.slice(0, 240) : undefined;
      const safeServerName = item.serverName ? item.serverName.slice(0, 80) : 'AnimeWorld India';
      const safeEpNumber = Number.isFinite(Number(item.episodeNumber))
        ? Math.max(0, Number(item.episodeNumber))
        : 0;
      const safeProgress = Number.isFinite(Number(item.progressSeconds))
        ? Math.max(0, Math.floor(Number(item.progressSeconds)))
        : 0;
      const safeDuration = Number.isFinite(Number(item.durationSeconds))
        ? Math.max(0, Math.floor(Number(item.durationSeconds)))
        : 0;

      const safeAudio =
        item.audioMode === 'dub'
          ? 'dub'
          : item.audioMode === 'hindi'
            ? 'hindi'
            : 'sub';
      const now = Date.now();
      const prevWrite = lastSavedProgressRef.current.get(item.animeId);
      const isSameTrack =
        prevWrite &&
        prevWrite.episodeId === safeEpId &&
        prevWrite.episodeNumber === safeEpNumber &&
        prevWrite.audioMode === safeAudio &&
        prevWrite.serverName === safeServerName;
      const isFirstRealProgress =
        prevWrite && prevWrite.progressSeconds === 0 && safeProgress > 0;
      const isCompletion = safeDuration > 0 && safeProgress >= safeDuration - 3;
      const deltaSeconds = prevWrite ? Math.abs(safeProgress - prevWrite.progressSeconds) : 999;

      if (
        isSameTrack &&
        !isFirstRealProgress &&
        !isCompletion &&
        deltaSeconds < 12 &&
        now - prevWrite.writtenAt < 12000
      ) {
        return;
      }

      lastSavedProgressRef.current.set(item.animeId, {
        episodeId: safeEpId,
        episodeNumber: safeEpNumber,
        audioMode: safeAudio,
        serverName: safeServerName,
        progressSeconds: safeProgress,
        writtenAt: now,
      });

      const path = `${getProfileCollectionBasePath(user.uid, effectiveActiveProfileId)}/history/${item.animeId}`;
      try {
        const payload: Record<string, unknown> = {
          ownerId: user.uid,
          animeId: item.animeId,
          title: safeTitle,
          coverImage: safeCover,
          episodeId: safeEpId,
          episodeNumber: safeEpNumber,
          serverName: safeServerName,
          progressSeconds: safeProgress,
          durationSeconds: safeDuration,
          audioMode: safeAudio,
          updatedAt: serverTimestamp(),
        };
        if (safeEpTitle) payload.episodeTitle = safeEpTitle;
        await setDoc(doc(db, path), payload);
      } catch (err) {
        logFirestoreError(err, OperationType.WRITE, path);
      }
    },
    [user, effectiveActiveProfileId]
  );

  const removeHistoryItem = useCallback(
    async (animeId: number) => {
      if (!user || !user.emailVerified || !db) return;
      const path = `${getProfileCollectionBasePath(user.uid, effectiveActiveProfileId)}/history/${animeId}`;
      try {
        await deleteDoc(doc(db, path));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user, effectiveActiveProfileId]
  );

  const clearHistory = useCallback(async () => {
    if (!user || !user.emailVerified || !db || cloudHistory.length === 0) return;
    const path = `${getProfileCollectionBasePath(user.uid, effectiveActiveProfileId)}/history`;
    try {
      const batch = writeBatch(db);
      cloudHistory.slice(0, 500).forEach((h) => {
        batch.delete(doc(db!, path, String(h.animeId)));
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  }, [user, cloudHistory, effectiveActiveProfileId]);

  const updatePreferences = useCallback(
    async (patch: Partial<UserPreferences>) => {
      if (patch.theme) {
        applyTheme(patch.theme);
      }
      if (patch.themeMode) {
        applyThemeMode(patch.themeMode);
      }
      if ((patch.theme || patch.themeMode) && (auth?.currentUser || user)) {
        setCloudPrefs((prev) => ({
          ...prev,
          ...(patch.theme ? { theme: patch.theme } : {}),
          ...(patch.themeMode ? { themeMode: patch.themeMode } : {}),
        }));
      }

      if (patch.defaultQuality && isValidVideoQualityPreference(patch.defaultQuality)) {
        saveStoredVideoQuality(patch.defaultQuality);
      }

      const hasDisplayNamePatch = patch.displayName !== undefined;
      const hasPhotoPatch = patch.photoURL !== undefined;
      const hasBannerPatch = patch.bannerURL !== undefined;
      const hasProfileSaveFields =
        hasDisplayNamePatch ||
        hasPhotoPatch ||
        hasBannerPatch ||
        patch.status !== undefined ||
        patch.themeColor !== undefined ||
        patch.preferredLanguage !== undefined ||
        patch.favoriteGenres !== undefined ||
        patch.favoriteAnimeIds !== undefined ||
        patch.kurostreamId !== undefined;

      let validatedName: string | undefined;
      if (hasDisplayNamePatch) {
        const trimmedName = (patch.displayName || '').trim();
        if (!trimmedName) {
          throw new Error('Display name cannot be empty.');
        }
        if (trimmedName.length < 2 || trimmedName.length > 60) {
          throw new Error('Display name must be between 2 and 60 characters.');
        }
        validatedName = trimmedName;
      }

      const validateStoredImageUrl = (rawUrl: string, label: string): string => {
        const trimmed = rawUrl.trim();
        if (!trimmed) {
          throw new Error(`${label} URL cannot be empty.`);
        }
        if (/^(data:|blob:|file:|content:)/i.test(trimmed)) {
          throw new Error(
            `${label} must be uploaded before saving so it persists across devices and restarts.`
          );
        }
        if (trimmed.length > 500) {
          throw new Error(`${label} URL is too long (maximum 500 characters).`);
        }
        return trimmed;
      };

      const validatedPhoto = hasPhotoPatch
        ? validateStoredImageUrl(patch.photoURL || '', 'Profile picture')
        : undefined;
      const validatedBanner = hasBannerPatch
        ? validateStoredImageUrl(patch.bannerURL || '', 'Profile banner')
        : undefined;

      const validatedStatus =
        patch.status !== undefined ? String(patch.status).trim().slice(0, 100) : undefined;
      const validatedKuroStreamId =
        patch.kurostreamId !== undefined ? String(patch.kurostreamId).trim().slice(0, 32) : undefined;
      const validatedQuality =
        patch.defaultQuality && isValidVideoQualityPreference(patch.defaultQuality)
          ? patch.defaultQuality
          : undefined;
      const validatedThemeColor =
        patch.themeColor && ['purple', 'red', 'blue', 'pink', 'gold', 'cyan', 'emerald'].includes(patch.themeColor)
          ? patch.themeColor
          : undefined;
      const validatedPreferredLanguage =
        patch.preferredLanguage && ['sub', 'dub', 'hindi', 'bengali'].includes(patch.preferredLanguage)
          ? patch.preferredLanguage
          : undefined;
      const validatedFavoriteGenres =
        Array.isArray(patch.favoriteGenres)
          ? Array.from(new Set(patch.favoriteGenres.map((g) => String(g).trim()).filter(Boolean))).slice(0, 20)
          : undefined;
      const validatedFavoriteAnimeIds =
        Array.isArray(patch.favoriteAnimeIds)
          ? Array.from(
              new Set(
                patch.favoriteAnimeIds
                  .map((id) => Number(id))
                  .filter((id) => Number.isFinite(id) && id > 0)
              )
            ).slice(0, 200)
          : undefined;

      const activeUser = auth?.currentUser || user;
      if (activeUser && !activeUser.emailVerified) {
        await activeUser.reload().catch(() => {});
      }

      if (activeUser && !activeUser.emailVerified) {
        if (hasProfileSaveFields) {
          setAuthError(null);
          setAuthNotice('Please verify your email address before saving profile changes.');
          setIsAuthModalOpen(true);
          throw new Error('Please verify your email address to update your profile.');
        }
      }

      if (activeUser && activeUser.emailVerified && db) {
        const path = `users/${activeUser.uid}`;
        const writeToFirestore = async () => {
          const tokenResult = await activeUser.getIdTokenResult().catch(() => null);
          if (tokenResult && tokenResult.claims?.email_verified !== true) {
            await activeUser.getIdToken(true).catch(() => {});
          }

          await profileReadyPromiseRef.current.catch(() => {});

          const userDocRef = doc(db!, path);
          let existingSnap: Awaited<ReturnType<typeof getDoc>> | null = null;
          try {
            existingSnap = await getDocFromServer(userDocRef);
          } catch {
            existingSnap = await getDoc(userDocRef);
          }

          const patchFields: Record<string, unknown> = {
            updatedAt: serverTimestamp(),
          };
          if (validatedName !== undefined) patchFields.displayName = validatedName;
          if (validatedPhoto !== undefined) patchFields.photoURL = validatedPhoto;
          if (validatedBanner !== undefined) patchFields.bannerURL = validatedBanner;
          if (patch.preferredAudio) patchFields.preferredAudio = patch.preferredAudio;
          if (typeof patch.autoNext === 'boolean') patchFields.autoNext = patch.autoNext;
          if (patch.theme) patchFields.theme = patch.theme;
          if (patch.themeMode && VALID_THEME_MODES.has(patch.themeMode)) {
            patchFields.themeMode = patch.themeMode;
          }
          if (patch.loadingTheme !== undefined) patchFields.loadingTheme = patch.loadingTheme;
          if (typeof patch.loadingAnimationsEnabled === 'boolean') {
            patchFields.loadingAnimationsEnabled = patch.loadingAnimationsEnabled;
          }
          if (typeof patch.loadingLightweightMode === 'boolean') {
            patchFields.loadingLightweightMode = patch.loadingLightweightMode;
          }
          if (validatedKuroStreamId !== undefined) patchFields.kurostreamId = validatedKuroStreamId;
          if (validatedStatus !== undefined) patchFields.status = validatedStatus;
          if (validatedQuality !== undefined) patchFields.defaultQuality = validatedQuality;
          if (validatedThemeColor !== undefined) patchFields.themeColor = validatedThemeColor;
          if (validatedPreferredLanguage !== undefined) {
            patchFields.preferredLanguage = validatedPreferredLanguage;
          }
          if (validatedFavoriteGenres !== undefined) {
            patchFields.favoriteGenres = validatedFavoriteGenres;
          }
          if (validatedFavoriteAnimeIds !== undefined) {
            patchFields.favoriteAnimeIds = validatedFavoriteAnimeIds;
          }
          if (patch.notificationPreferences !== undefined) {
            const sanitizedNotif = sanitizeNotificationPreferences(patch.notificationPreferences);
            if (sanitizedNotif) {
              patchFields.notificationPreferences = {
                ...DEFAULT_NOTIFICATION_PREFERENCES,
                ...sanitizedNotif,
              };
            }
          }
          if (patch.notificationSchedule !== undefined) {
            const sanitizedSched = sanitizeNotificationSchedule(patch.notificationSchedule);
            if (sanitizedSched) {
              patchFields.notificationSchedule = {
                ...DEFAULT_NOTIFICATION_SCHEDULE,
                ...cloudPrefs.notificationSchedule,
                ...sanitizedSched,
              };
            }
          }

          const buildCreatePayload = (): Record<string, unknown> => {
            const createPayload: Record<string, unknown> = {
              uid: activeUser.uid,
              displayName: validatedName || activeUser.displayName?.trim().slice(0, 80) || 'Anime Fan',
              preferredAudio: patch.preferredAudio || 'sub',
              autoNext: typeof patch.autoNext === 'boolean' ? patch.autoNext : true,
              equippedBadges: [],
              kurostreamId: validatedKuroStreamId || generateKuroStreamId(activeUser.uid),
              status: 'Ready for legendary anime marathons!',
              defaultQuality: getStoredVideoQuality() || 'auto',
              themeColor: 'purple',
              preferredLanguage: 'sub',
              favoriteGenres: ['Action', 'Romance', 'Fantasy'],
              favoriteAnimeIds: [],
              lastActiveDay: getTodayUtcKey(),
              lastActiveAt: serverTimestamp(),
              createdAt: serverTimestamp(),
              ...patchFields,
            };
            if (activeUser.email && activeUser.email.trim()) {
              createPayload.email = activeUser.email.trim().slice(0, 160);
            }
            if (validatedPhoto) {
              createPayload.photoURL = validatedPhoto;
            } else if (activeUser.photoURL) {
              createPayload.photoURL = activeUser.photoURL.slice(0, 500);
            }
            return createPayload;
          };

          if (!existingSnap.exists()) {
            await setDoc(userDocRef, buildCreatePayload());
          } else {
            const existingData = existingSnap.data() as Record<string, unknown>;
            const isAdminClaim = tokenResult?.claims?.admin === true;
            const { repairPayload } = buildUserProfileRepairPatch(
              existingData,
              activeUser,
              isAdminClaim,
              getTodayUtcKey()
            );
            const safeUpdatePayload: Record<string, unknown> = {
              ...repairPayload,
              ...patchFields,
              updatedAt: serverTimestamp(),
            };
            try {
              await updateDoc(userDocRef, safeUpdatePayload);
            } catch (updateErr) {
              const updateCode = (updateErr as { code?: string } | null)?.code || '';
              if (updateCode === 'not-found') {
                await setDoc(userDocRef, buildCreatePayload());
              } else {
                throw updateErr;
              }
            }
          }
        };

        try {
          try {
            await writeToFirestore();
          } catch (firstErr) {
            const firstCode = (firstErr as { code?: string } | null)?.code || '';
            if (firstCode === 'permission-denied') {
              await activeUser.getIdToken(true).catch(() => {});
              await writeToFirestore();
            } else {
              throw firstErr;
            }
          }

          if (validatedName !== undefined || validatedPhoto !== undefined) {
            const authUpdate: { displayName?: string; photoURL?: string } = {};
            if (validatedName !== undefined) {
              authUpdate.displayName = validatedName;
            }
            if (validatedPhoto !== undefined) {
              const authPhotoUrl = validatedPhoto.startsWith('/api/')
                ? `${getBackendApiOrigin()}${validatedPhoto}`
                : /^https?:\/\//i.test(validatedPhoto)
                  ? validatedPhoto
                  : undefined;
              if (authPhotoUrl && authPhotoUrl.length <= 500) {
                authUpdate.photoURL = authPhotoUrl;
              }
            }
            if (auth?.currentUser && Object.keys(authUpdate).length > 0) {
              try {
                await updateProfile(auth.currentUser, authUpdate);
              } catch (authProfileErr) {
                console.warn('[AuthContext] Firebase Auth updateProfile warning:', authProfileErr);
              }
            }

            void syncAuthorCommunityProfiles(activeUser.uid, {
              authorName: validatedName,
              authorAvatar: validatedPhoto,
            });
          }

          setCloudPrefs((prev) => ({
            ...prev,
            ...(validatedName !== undefined ? { displayName: validatedName } : {}),
            ...(validatedPhoto !== undefined ? { photoURL: validatedPhoto } : {}),
            ...(validatedBanner !== undefined ? { bannerURL: validatedBanner } : {}),
            ...(patch.preferredAudio ? { preferredAudio: patch.preferredAudio } : {}),
            ...(typeof patch.autoNext === 'boolean' ? { autoNext: patch.autoNext } : {}),
            ...(patch.theme ? { theme: patch.theme } : {}),
            ...(patch.themeMode ? { themeMode: patch.themeMode } : {}),
            ...(patch.loadingTheme !== undefined ? { loadingTheme: patch.loadingTheme } : {}),
            ...(typeof patch.loadingAnimationsEnabled === 'boolean'
              ? { loadingAnimationsEnabled: patch.loadingAnimationsEnabled }
              : {}),
            ...(typeof patch.loadingLightweightMode === 'boolean'
              ? { loadingLightweightMode: patch.loadingLightweightMode }
              : {}),
            ...(validatedKuroStreamId !== undefined ? { kurostreamId: validatedKuroStreamId } : {}),
            ...(validatedStatus !== undefined ? { status: validatedStatus } : {}),
            ...(validatedQuality !== undefined ? { defaultQuality: validatedQuality } : {}),
            ...(validatedThemeColor !== undefined ? { themeColor: validatedThemeColor } : {}),
            ...(validatedPreferredLanguage !== undefined
              ? { preferredLanguage: validatedPreferredLanguage }
              : {}),
            ...(validatedFavoriteGenres !== undefined ? { favoriteGenres: validatedFavoriteGenres } : {}),
            ...(validatedFavoriteAnimeIds !== undefined
              ? { favoriteAnimeIds: validatedFavoriteAnimeIds }
              : {}),
            ...(patch.notificationPreferences !== undefined
              ? {
                  notificationPreferences: {
                    ...DEFAULT_NOTIFICATION_PREFERENCES,
                    ...(sanitizeNotificationPreferences(patch.notificationPreferences) || {}),
                  },
                }
              : {}),
            ...(patch.notificationSchedule !== undefined
              ? {
                  notificationSchedule: {
                    ...DEFAULT_NOTIFICATION_SCHEDULE,
                    ...prev.notificationSchedule,
                    ...(sanitizeNotificationSchedule(patch.notificationSchedule) || {}),
                  },
                }
              : {}),
          }));
        } catch (err) {
          logFirestoreError(err, OperationType.UPDATE, path);
          const code = (err as { code?: string } | null)?.code || '';
          if (code === 'permission-denied') {
            throw new Error(
              'Unable to save your profile due to Firestore security rules permissions. Please sign out and sign in again, then retry.'
            );
          }
          if (code === 'unavailable') {
            throw new Error('Network unavailable. Please check your connection and try again.');
          }
          throw err instanceof Error ? err : new Error('Failed to save profile changes.');
        }
        return;
      }

      if (hasProfileSaveFields) {
        setAuthError(null);
        setAuthNotice('Sign in to customize and save your profile.');
        setIsAuthModalOpen(true);
        throw new Error('Please sign in to save your profile changes.');
      }

      setSessionPrefs((prev) => ({
        ...prev,
        ...patch,
      }));
    },
    [user, cloudPrefs.notificationSchedule]
  );

  const recordWatchPlayback = useCallback(
    async (input: PlaybackRecordInput) => {
      if (!user || !user.emailVerified || !db) return;
      if (!getAdvancedSettings().privacy.trackPlaybackActivity) return;

      const task = async () => {
        await profileReadyPromiseRef.current.catch(() => {});

        const currentBase: UserWatchStats = {
          ...cloudWatchStatsRef.current,
          dailyWatchSeconds: {
            ...(cloudWatchStatsRef.current.dailyWatchSeconds || {}),
            ...cloudDailyActivityRef.current,
          },
        };
        const res = recordWatchPlaybackLocally(input, currentBase, user.uid);

        const rawLogId = (input.sessionLogId || '').replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128);
        const shouldWriteLog = Boolean(rawLogId && (res.safeDelta > 0 || input.completed));

        if (!res.changed && !shouldWriteLog) return;

        if (res.changed) {
          cloudWatchStatsRef.current = res.stats;
          cloudDailyActivityRef.current = {
            ...cloudDailyActivityRef.current,
            [res.todayKey]: res.todayDaySeconds,
          };
          setCloudWatchStats(res.stats);
          setCloudDailyActivity(cloudDailyActivityRef.current);
        }

        const userPath = `users/${user.uid}`;
        const monthPath = `users/${user.uid}/watchActivity/${res.monthKey}`;

        const prevSynced = lastSyncedArraysRef.current;
        const isSameUid = prevSynced?.uid === user.uid;
        const streakDaysChanged =
          !isSameUid || prevSynced.streakDaysLen !== res.stats.streakWatchedDays.length;
        const watchedAnimeChanged =
          !isSameUid || prevSynced.watchedAnimeLen !== res.stats.watchedAnimeIds.length;
        const achievementsChanged =
          !isSameUid || prevSynced.achievementsLen !== res.stats.unlockedAchievements.length;

        const writes: Promise<unknown>[] = [];

        if (res.changed) {
          const updatePayload: Record<string, unknown> = {
            streakCurrent: res.stats.streakCurrent,
            streakLongest: res.stats.streakLongest,
            totalEpisodesCompleted: res.stats.totalEpisodesCompleted,
            todayEpisodesCompleted: res.stats.todayEpisodesCompleted,
            todayCompletedDate: res.stats.todayCompletedDate || res.todayKey,
            totalWatchSeconds: res.stats.totalWatchSeconds,
            todayWatchSeconds: res.stats.todayWatchSeconds,
            todayWatchDate: res.stats.todayWatchDate || res.todayKey,
            updatedAt: serverTimestamp(),
          };
          if (streakDaysChanged) {
            updatePayload.streakWatchedDays = res.stats.streakWatchedDays;
          }
          if (watchedAnimeChanged) {
            updatePayload.watchedAnimeIds = res.stats.watchedAnimeIds;
          }
          if (achievementsChanged) {
            updatePayload.unlockedAchievements = res.stats.unlockedAchievements;
            updatePayload.achievementUnlockDates = res.stats.achievementUnlockDates;
          }
          if (res.stats.streakLastWatchedDate) {
            updatePayload.streakLastWatchedDate = res.stats.streakLastWatchedDate;
          }

          lastSyncedArraysRef.current = {
            uid: user.uid,
            streakDaysLen: res.stats.streakWatchedDays.length,
            watchedAnimeLen: res.stats.watchedAnimeIds.length,
            achievementsLen: res.stats.unlockedAchievements.length,
          };

          const monthDays: Record<string, number> = {};
          for (const [dateKey, secs] of Object.entries(res.stats.dailyWatchSeconds || {})) {
            if (
              dateKey.startsWith(`${res.monthKey}-`) &&
              typeof secs === 'number' &&
              Number.isFinite(secs) &&
              secs >= 0
            ) {
              monthDays[dateKey] = Math.round(secs);
            }
          }
          monthDays[res.todayKey] = Math.round(res.todayDaySeconds);

          writes.push(
            updateDoc(doc(db!, userPath), updatePayload).catch(async (err) => {
              // Self-heal if users/{uid} was missing when playback flushed
              const code = (err as { code?: string } | null)?.code;
              if (code === 'not-found') {
                const safeName = (user.displayName?.trim() || 'Anime Fan').slice(0, 80);
                const fallbackCreate: Record<string, unknown> = {
                  uid: user.uid,
                  displayName: safeName,
                  preferredAudio: 'sub',
                  autoNext: true,
                  equippedBadges: [],
                  createdAt: serverTimestamp(),
                  ...updatePayload,
                };
                if (user.email && user.email.trim()) {
                  fallbackCreate.email = user.email.trim().slice(0, 160);
                }
                if (user.photoURL) {
                  fallbackCreate.photoURL = user.photoURL.slice(0, 500);
                }
                await setDoc(doc(db!, userPath), fallbackCreate);
              } else {
                throw err;
              }
            }),
            setDoc(
              doc(db!, monthPath),
              {
                ownerId: user.uid,
                monthKey: res.monthKey,
                days: monthDays,
                updatedAt: serverTimestamp(),
              },
              { merge: true }
            )
          );
        }

        if (shouldWriteLog) {
          const logPath = `users/${user.uid}/watchLogs/${rawLogId}`;
          const prevSecs = watchLogSessionSecondsRef.current.get(rawLogId) || 0;
          const nextWatchedSecs = prevSecs + res.safeDelta;
          watchLogSessionSecondsRef.current.set(rawLogId, nextWatchedSecs);

          const nextCompleted =
            Boolean(input.completed) || completedWatchLogsRef.current.has(rawLogId);
          if (nextCompleted) {
            completedWatchLogsRef.current.add(rawLogId);
          }

          const safeAudio: 'sub' | 'dub' | 'hindi' =
            input.audioMode === 'dub'
              ? 'dub'
              : input.audioMode === 'hindi'
                ? 'hindi'
                : 'sub';

          const logFields: Record<string, unknown> = {
            animeTitle: (input.animeTitle?.trim() || `Anime #${input.animeId}`).slice(0, 240),
            coverImage: (input.coverImage || '').slice(0, 500),
            episodeId: (input.episodeKey?.trim() || `ep-${input.episodeNumber}`).slice(0, 200),
            episodeNumber: Math.max(0, Number(input.episodeNumber) || 0),
            serverName: (input.serverName?.trim() || 'AnimeWorld India').slice(0, 80),
            audioMode: safeAudio,
            watchedSeconds: nextWatchedSecs,
            progressSeconds: Math.max(0, Math.round(Number(input.progressSeconds) || 0)),
            durationSeconds: Math.max(0, Math.round(Number(input.durationSeconds) || 0)),
            completed: nextCompleted,
            watchedDate: res.todayKey,
            updatedAt: serverTimestamp(),
          };
          if (input.episodeTitle && input.episodeTitle.trim()) {
            logFields.episodeTitle = input.episodeTitle.trim().slice(0, 240);
          }

          const writeWatchLog = async () => {
            if (!createdWatchLogsRef.current.has(rawLogId)) {
              await setDoc(doc(db!, logPath), {
                id: rawLogId,
                ownerId: user.uid,
                animeId: Number.isFinite(input.animeId) && input.animeId > 0 ? Math.round(input.animeId) : 1,
                ...logFields,
                startedAt: serverTimestamp(),
              });
              createdWatchLogsRef.current.add(rawLogId);
            } else {
              try {
                await updateDoc(doc(db!, logPath), logFields);
              } catch (err) {
                const code = (err as { code?: string } | null)?.code;
                if (code === 'not-found') {
                  await setDoc(doc(db!, logPath), {
                    id: rawLogId,
                    ownerId: user.uid,
                    animeId: Number.isFinite(input.animeId) && input.animeId > 0 ? Math.round(input.animeId) : 1,
                    ...logFields,
                    startedAt: serverTimestamp(),
                  });
                  createdWatchLogsRef.current.add(rawLogId);
                } else {
                  throw err;
                }
              }
            }
          };

          writes.push(
            writeWatchLog().catch((err) => {
              logFirestoreError(err, OperationType.WRITE, logPath);
            })
          );
        }

        try {
          await Promise.all(writes);
        } catch (err) {
          logFirestoreError(err, OperationType.UPDATE, userPath);
        }

        // Verified XP Rewards Evaluation (non-admin normal users)
        if (!isAdmin && res.changed) {
          const prevEpisodesTotal = currentBase.totalEpisodesCompleted || 0;
          const episodeWasCompletedNow =
            Boolean(input.completed) && res.stats.totalEpisodesCompleted > prevEpisodesTotal;

          if (episodeWasCompletedNow) {
            const isFirstEver = prevEpisodesTotal === 0;
            const epEventKey = `ep_${input.animeKey}_${input.episodeKey || input.episodeNumber}_${res.todayKey}`;
            const sessionSeconds = rawLogId
              ? watchLogSessionSecondsRef.current.get(rawLogId) || 0
              : 0;
            await triggerVerifiedXpClaim({
              actionType: isFirstEver ? 'first_episode' : 'episode_complete',
              eventKey: epEventKey,
              watchedSeconds: Math.max(sessionSeconds, res.safeDelta),
              progressSeconds: input.progressSeconds ?? 0,
              durationSeconds: input.durationSeconds ?? 0,
              animeTitle: input.animeTitle,
              episodeNumber: input.episodeNumber,
              todayKey: res.todayKey,
            });
          }

          if (
            res.todayDaySeconds >= XP_DAILY_GOAL_SECONDS &&
            xpStateRef.current.lastGoalXpDay !== res.todayKey
          ) {
            await triggerVerifiedXpClaim({
              actionType: 'daily_goal',
              eventKey: `goal_${res.todayKey}`,
              todayWatchSeconds: res.todayDaySeconds,
              todayKey: res.todayKey,
            });
          }

          const streakDaysNow = res.stats.streakCurrent || 0;
          for (const milestoneStr of Object.keys(XP_REWARDS_CONFIG.streak_milestones)) {
            const milestone = Number(milestoneStr);
            if (
              streakDaysNow >= milestone &&
              !xpStateRef.current.awardedMilestones.includes(milestone)
            ) {
              await triggerVerifiedXpClaim({
                actionType: 'streak_milestone',
                eventKey: `streak_${milestone}`,
                streakDays: streakDaysNow,
                milestoneDays: milestone,
              });
            }
          }
        }
      };

      playbackQueueRef.current = playbackQueueRef.current.then(task, task);
      await playbackQueueRef.current;
    },
    [user, isAdmin, triggerVerifiedXpClaim]
  );

  const recordWatchCompletion = useCallback(
    async (animeId: number, episodeNumber: number) => {
      await recordWatchPlayback({
        animeKey: `anilist:${animeId}`,
        animeId,
        episodeNumber,
        secondsWatched: 0,
        completed: true,
      });
    },
    [recordWatchPlayback]
  );

  const equipBadge = useCallback(
    async (badgeId: AchievementId): Promise<EquipBadgeResult> => {
      if (!user || !user.emailVerified || !db) {
        setAuthError(null);
        setAuthNotice(
          user && !user.emailVerified
            ? 'Verify your email address to equip badges on your profile.'
            : 'Sign in with Google or Email to equip badges on your profile.'
        );
        setIsAuthModalOpen(true);
        return {
          ok: false,
          equipped: false,
          reason: 'auth_required',
          message: 'Please sign in to equip badges on your profile.',
        };
      }

      const targetBadge = ACHIEVEMENT_BADGES.find((b) => b.id === badgeId);
      if (!targetBadge) {
        return {
          ok: false,
          equipped: false,
          reason: 'error',
          message: 'Unknown badge selected.',
        };
      }

      const currentStats: UserWatchStats = {
        ...cloudWatchStatsRef.current,
        dailyWatchSeconds: {
          ...(cloudWatchStatsRef.current.dailyWatchSeconds || {}),
          ...cloudDailyActivityRef.current,
        },
      };
      const progress = getBadgeProgress(targetBadge, currentStats, isAdmin);
      if (!isAdmin && !progress.unlocked) {
        return {
          ok: false,
          equipped: false,
          reason: 'locked',
          message: 'Unlock this badge before adding it to your profile.',
        };
      }

      const currentEquipped = normalizeEquippedBadges(
        cloudEquippedBadgesRef.current,
        currentStats,
        isAdmin
      );

      if (currentEquipped.includes(badgeId)) {
        return {
          ok: true,
          equipped: true,
          message: `${targetBadge.title} is already displayed on your profile.`,
        };
      }

      if (currentEquipped.length >= MAX_EQUIPPED_BADGES) {
        return {
          ok: false,
          equipped: false,
          reason: 'max_limit',
          message: `You can display up to ${MAX_EQUIPPED_BADGES} badges on your profile. Remove one first to add ${targetBadge.title}.`,
        };
      }

      const prevRaw = [...cloudEquippedBadgesRef.current];
      const nextEquipped = [...currentEquipped, badgeId];
      cloudEquippedBadgesRef.current = nextEquipped;
      setCloudEquippedBadges(nextEquipped);
      setEquippingBadgeId(badgeId);

      const userPath = `users/${user.uid}`;
      try {
        const updatePayload: Record<string, unknown> = {
          equippedBadges: nextEquipped,
          updatedAt: serverTimestamp(),
        };

        // Ensure stat-earned badges for non-admins are also reflected in unlockedAchievements
        if (!isAdmin && !currentStats.unlockedAchievements.includes(badgeId)) {
          const nextUnlocked = Array.from(
            new Set([...currentStats.unlockedAchievements, badgeId])
          );
          const nextDates = {
            ...currentStats.achievementUnlockDates,
            [badgeId]:
              currentStats.achievementUnlockDates[badgeId] || new Date().toISOString(),
          };
          updatePayload.unlockedAchievements = nextUnlocked;
          updatePayload.achievementUnlockDates = nextDates;
        }

        await updateDoc(doc(db, userPath), updatePayload);
        return {
          ok: true,
          equipped: true,
          message: `${targetBadge.title} added to My Badges.`,
        };
      } catch (err) {
        cloudEquippedBadgesRef.current = prevRaw;
        setCloudEquippedBadges(prevRaw);
        logFirestoreError(err, OperationType.UPDATE, userPath);
        return {
          ok: false,
          equipped: false,
          reason: 'error',
          message: 'Failed to save badge selection to Firebase. Please try again.',
        };
      } finally {
        setEquippingBadgeId((cur) => (cur === badgeId ? null : cur));
      }
    },
    [user, isAdmin]
  );

  const unequipBadge = useCallback(
    async (badgeId: AchievementId): Promise<EquipBadgeResult> => {
      if (!user || !user.emailVerified || !db) {
        setIsAuthModalOpen(true);
        return {
          ok: false,
          equipped: false,
          reason: 'auth_required',
          message: 'Please sign in to manage your profile badges.',
        };
      }

      const targetBadge = ACHIEVEMENT_BADGES.find((b) => b.id === badgeId);
      const currentStats: UserWatchStats = {
        ...cloudWatchStatsRef.current,
        dailyWatchSeconds: {
          ...(cloudWatchStatsRef.current.dailyWatchSeconds || {}),
          ...cloudDailyActivityRef.current,
        },
      };
      const currentEquipped = normalizeEquippedBadges(
        cloudEquippedBadgesRef.current,
        currentStats,
        isAdmin
      );

      if (!currentEquipped.includes(badgeId)) {
        return {
          ok: true,
          equipped: false,
        };
      }

      const prevRaw = [...cloudEquippedBadgesRef.current];
      const nextEquipped = currentEquipped.filter((id) => id !== badgeId);
      cloudEquippedBadgesRef.current = nextEquipped;
      setCloudEquippedBadges(nextEquipped);
      setEquippingBadgeId(badgeId);

      const userPath = `users/${user.uid}`;
      try {
        await updateDoc(doc(db, userPath), {
          equippedBadges: nextEquipped,
          updatedAt: serverTimestamp(),
        });
        return {
          ok: true,
          equipped: false,
          message: targetBadge
            ? `${targetBadge.title} removed from My Badges.`
            : 'Badge removed from My Badges.',
        };
      } catch (err) {
        cloudEquippedBadgesRef.current = prevRaw;
        setCloudEquippedBadges(prevRaw);
        logFirestoreError(err, OperationType.UPDATE, userPath);
        return {
          ok: false,
          equipped: true,
          reason: 'error',
          message: 'Failed to remove badge from profile. Please try again.',
        };
      } finally {
        setEquippingBadgeId((cur) => (cur === badgeId ? null : cur));
      }
    },
    [user, isAdmin]
  );

  const toggleEquipBadge = useCallback(
    async (badgeId: AchievementId): Promise<EquipBadgeResult> => {
      const currentStats: UserWatchStats = {
        ...cloudWatchStatsRef.current,
        dailyWatchSeconds: {
          ...(cloudWatchStatsRef.current.dailyWatchSeconds || {}),
          ...cloudDailyActivityRef.current,
        },
      };
      const currentEquipped = normalizeEquippedBadges(
        cloudEquippedBadgesRef.current,
        currentStats,
        isAdmin
      );
      if (currentEquipped.includes(badgeId)) {
        return unequipBadge(badgeId);
      }
      return equipBadge(badgeId);
    },
    [equipBadge, unequipBadge, isAdmin]
  );

  const primaryProfile = useMemo<UserProfileSlot>(
    () => ({
      id: 'primary',
      ownerId: user?.uid || 'guest',
      name: preferences.displayName || 'CINEFLIX',
      avatarUrl: preferences.photoURL || ASSETS.defaultAvatar,
      isKids: false,
      isPrimary: true,
      createdAt: 0,
      updatedAt: 0,
    }),
    [user?.uid, preferences.displayName, preferences.photoURL]
  );

  const profiles = useMemo<UserProfileSlot[]>(
    () => [primaryProfile, ...secondaryProfiles],
    [primaryProfile, secondaryProfiles]
  );

  const activeProfile = useMemo<UserProfileSlot>(
    () => profiles.find((p) => p.id === effectiveActiveProfileId) || primaryProfile,
    [profiles, effectiveActiveProfileId, primaryProfile]
  );

  const isKidsProfile = Boolean(activeProfile.isKids);

  const switchProfile = useCallback(
    (profileId: string) => {
      const target =
        profileId === 'primary' || secondaryProfiles.some((p) => p.id === profileId)
          ? profileId
          : 'primary';
      setActiveProfileId(target);
      if (user?.uid) {
        writeStoredActiveProfileId(user.uid, target);
      }
    },
    [secondaryProfiles, user?.uid]
  );

  const createProfile = useCallback(
    async (input: { name: string; avatarUrl?: string; isKids?: boolean }): Promise<UserProfileSlot> => {
      if (!user || !user.emailVerified || !db) {
        setIsAuthModalOpen(true);
        throw new Error('Sign in with a verified account to create a profile.');
      }
      if (secondaryProfiles.length >= MAX_SECONDARY_PROFILES) {
        throw new Error('Maximum of 5 profiles allowed per account.');
      }
      const trimmedName = input.name.trim();
      if (trimmedName.length < 2 || trimmedName.length > 40) {
        throw new Error('Profile name must be between 2 and 40 characters.');
      }
      const safeAvatar = (input.avatarUrl || ASSETS.defaultAvatar).trim().slice(0, 500);
      if (/^(data:|blob:|file:|content:)/i.test(safeAvatar)) {
        throw new Error('Please choose a preset or uploaded avatar URL.');
      }
      const profileId = `prof_${Math.random().toString(36).slice(2, 10)}`;
      const profilePath = `users/${user.uid}/profiles/${profileId}`;
      const isKids = Boolean(input.isKids);
      await setDoc(doc(db, profilePath), {
        id: profileId,
        ownerId: user.uid,
        name: trimmedName,
        avatarUrl: safeAvatar,
        isKids,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const createdSlot: UserProfileSlot = {
        id: profileId,
        ownerId: user.uid,
        name: trimmedName,
        avatarUrl: safeAvatar,
        isKids,
        isPrimary: false,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      setActiveProfileId(profileId);
      writeStoredActiveProfileId(user.uid, profileId);
      return createdSlot;
    },
    [user, secondaryProfiles.length]
  );

  const updateProfileSlot = useCallback(
    async (
      profileId: string,
      patch: { name?: string; avatarUrl?: string; isKids?: boolean }
    ): Promise<void> => {
      if (profileId === 'primary') {
        const prefPatch: Partial<UserPreferences> = {};
        if (patch.name !== undefined) prefPatch.displayName = patch.name;
        if (patch.avatarUrl !== undefined) prefPatch.photoURL = patch.avatarUrl;
        await updatePreferences(prefPatch);
        return;
      }
      if (!user || !user.emailVerified || !db) {
        throw new Error('Sign in with a verified account to update this profile.');
      }
      const profilePath = `users/${user.uid}/profiles/${profileId}`;
      const updatePayload: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };
      if (patch.name !== undefined) {
        const trimmedName = patch.name.trim();
        if (trimmedName.length < 2 || trimmedName.length > 40) {
          throw new Error('Profile name must be between 2 and 40 characters.');
        }
        updatePayload.name = trimmedName;
      }
      if (patch.avatarUrl !== undefined) {
        const safeAvatar = patch.avatarUrl.trim().slice(0, 500);
        if (!safeAvatar || /^(data:|blob:|file:|content:)/i.test(safeAvatar)) {
          throw new Error('Please choose a valid avatar URL.');
        }
        updatePayload.avatarUrl = safeAvatar;
      }
      if (typeof patch.isKids === 'boolean') {
        updatePayload.isKids = patch.isKids;
      }
      await updateDoc(doc(db, profilePath), updatePayload);
    },
    [user, updatePreferences]
  );

  const deleteProfileSlot = useCallback(
    async (profileId: string): Promise<void> => {
      if (profileId === 'primary') {
        throw new Error('The primary profile cannot be deleted.');
      }
      if (!user || !user.emailVerified || !db) {
        throw new Error('Sign in with a verified account to delete this profile.');
      }
      await deleteDoc(doc(db, `users/${user.uid}/profiles/${profileId}`));
      if (activeProfileId === profileId) {
        setActiveProfileId('primary');
        writeStoredActiveProfileId(user.uid, 'primary');
      }
    },
    [user, activeProfileId]
  );

  const openAuthModal = useCallback(() => setIsAuthModalOpen(true), []);
  const closeAuthModal = useCallback(() => setIsAuthModalOpen(false), []);

  const contextValue = useMemo<AuthContextValue>(
    () => ({
      user,
      authReady,
      isAdmin,
      firebaseEnabled: isFirebaseConfigured,
      getIdToken,
      preferences,
      watchStats,
      equippedBadges,
      equippingBadgeId,
      levelInfo,
      xpHistory,
      levelUpEvent,
      dismissLevelUp,
      watchlist,
      favorites,
      favoriteCharacters: cloudFavoriteCharacters,
      history,
      isAuthModalOpen,
      authError,
      authNotice,
      authLoading,
      clearAuthMessages,
      openAuthModal,
      closeAuthModal,
      signInWithGoogle,
      signInWithEmail,
      registerWithEmail,
      resendVerificationEmail,
      refreshEmailVerification,
      sendPasswordReset,
      signOut,
      isInWatchlist,
      isFavorite,
      isFavoriteCharacter,
      getHistoryForAnime,
      toggleWatchlist,
      toggleFavorite,
      toggleFavoriteCharacter,
      saveWatchProgress,
      recordWatchPlayback,
      recordWatchCompletion,
      removeHistoryItem,
      clearHistory,
      updatePreferences,
      equipBadge,
      unequipBadge,
      toggleEquipBadge,
      showLoginVpnNotice,
      dismissLoginVpnNotice,
      profiles,
      activeProfile,
      isKidsProfile,
      switchProfile,
      createProfile,
      updateProfileSlot,
      deleteProfileSlot,
    }),
    [
      user,
      authReady,
      isAdmin,
      getIdToken,
      preferences,
      watchStats,
      equippedBadges,
      equippingBadgeId,
      levelInfo,
      xpHistory,
      levelUpEvent,
      dismissLevelUp,
      watchlist,
      favorites,
      cloudFavoriteCharacters,
      history,
      isAuthModalOpen,
      authError,
      authNotice,
      authLoading,
      clearAuthMessages,
      openAuthModal,
      closeAuthModal,
      signInWithGoogle,
      signInWithEmail,
      registerWithEmail,
      resendVerificationEmail,
      refreshEmailVerification,
      sendPasswordReset,
      signOut,
      isInWatchlist,
      isFavorite,
      isFavoriteCharacter,
      getHistoryForAnime,
      toggleWatchlist,
      toggleFavorite,
      toggleFavoriteCharacter,
      saveWatchProgress,
      recordWatchPlayback,
      recordWatchCompletion,
      removeHistoryItem,
      clearHistory,
      updatePreferences,
      equipBadge,
      unequipBadge,
      toggleEquipBadge,
      showLoginVpnNotice,
      dismissLoginVpnNotice,
      profiles,
      activeProfile,
      isKidsProfile,
      switchProfile,
      createProfile,
      updateProfileSlot,
      deleteProfileSlot,
    ]
  );

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
