import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { ASSETS } from '@/src/config/env';
import { useAuth } from '@/src/context/AuthContext';
import {
  DEFAULT_ENABLED_CATEGORIES,
  DEFAULT_NOTIFICATION_SCHEDULE,
  clearAllUserNotifications,
  deleteSingleNotification,
  dismissNotificationReminder,
  ensureAppUpdatePersonalNotification,
  isWithinQuietHours,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  markNotificationAsUnread,
  markReminderTriggered,
  mergeUserNotifications,
  resolveNotificationSchedule,
  scheduleNotificationReminder,
  subscribeGlobalNotificationsForUser,
  subscribeNotificationCategorySettings,
  subscribeNotificationReminders,
  subscribeUserNotificationStates,
  subscribeUserPersonalNotifications,
  syncFollowedAnimeEpisodeNotifications,
} from '@/src/services/notificationService';
import { playNotificationSound } from '@/src/services/notificationSoundService';
import {
  syncPushTokenSoundPreference,
  updatePushClientHandlers,
} from '@/src/services/pushNotificationsClient';
import {
  CURRENT_CLIENT_VERSION_CODE,
  subscribeAppUpdateConfig,
} from '@/src/services/updateService';
import type {
  GlobalNotificationRecord,
  MergedCalendarEvent,
  NotificationCategorySettings,
  NotificationReminderRecord,
  NotificationSchedulePreferences,
  UnifiedNotificationItem,
  UserNotificationStateRecord,
  UserPersonalNotification,
} from '@/src/types/anime';

interface NotificationContextValue {
  notifications: UnifiedNotificationItem[];
  reminders: NotificationReminderRecord[];
  unreadCount: number;
  loading: boolean;
  categorySettings: NotificationCategorySettings;
  scheduleSettings: NotificationSchedulePreferences;
  isQuietHoursActive: boolean;
  markRead: (item: UnifiedNotificationItem) => Promise<void>;
  markUnread: (item: UnifiedNotificationItem) => Promise<void>;
  markAllRead: () => Promise<void>;
  removeNotification: (item: UnifiedNotificationItem) => Promise<void>;
  clearAllNotifications: () => Promise<void>;
  scheduleReminder: (item: UnifiedNotificationItem, remindAtMs: number) => Promise<string>;
  dismissReminder: (reminderId: string) => Promise<void>;
  syncCalendarAlerts: (events: MergedCalendarEvent[]) => Promise<void>;
}

const DEFAULT_SETTINGS: NotificationCategorySettings = {
  id: 'global',
  enabledCategories: { ...DEFAULT_ENABLED_CATEGORIES },
  updatedBy: 'system',
  updatedAt: 0,
};

const NotificationContext = createContext<NotificationContextValue | null>(null);

export const NotificationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, authReady, watchlist, preferences, toggleWatchlist } = useAuth();
  const verifiedUid = authReady && user && user.emailVerified ? user.uid : '';

  const [categorySettings, setCategorySettings] =
    useState<NotificationCategorySettings>(DEFAULT_SETTINGS);
  const [globalItems, setGlobalItems] = useState<GlobalNotificationRecord[]>([]);
  const [personalItems, setPersonalItems] = useState<UserPersonalNotification[]>([]);
  const [reminders, setReminders] = useState<NotificationReminderRecord[]>([]);
  const [stateMap, setStateMap] = useState<Record<string, UserNotificationStateRecord>>({});
  const [loading, setLoading] = useState<boolean>(true);
  const [personalLoaded, setPersonalLoaded] = useState<boolean>(false);
  const [quietClockTick, setQuietClockTick] = useState<number>(() => Date.now());

  const syncedUpdateVersionsRef = useRef<Set<string>>(new Set());
  const syncedCalendarKeysRef = useRef<Set<string>>(new Set());
  const initializedNotifIdsRef = useRef<boolean>(false);
  const alertedNotifIdsRef = useRef<Set<string>>(new Set());
  const firingReminderIdsRef = useRef<Set<string>>(new Set());

  const scheduleSettings = useMemo<NotificationSchedulePreferences>(() => {
    return resolveNotificationSchedule(preferences.notificationSchedule);
  }, [preferences.notificationSchedule]);

  const isQuietHoursActive = useMemo(() => {
    return isWithinQuietHours(scheduleSettings, new Date(quietClockTick));
  }, [scheduleSettings, quietClockTick]);

  // Keep quiet-hours status accurate across minute boundaries
  useEffect(() => {
    const id = window.setInterval(() => setQuietClockTick(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  // Wire push client quick action callbacks with real AuthContext actions
  useEffect(() => {
    updatePushClientHandlers({
      snoozeMinutes: scheduleSettings.snoozeMinutes,
      onAddAnimeToWatchlist: async ({ animeId, title, posterUrl, episodeNumber }) => {
        if (!animeId) return;
        await toggleWatchlist({
          id: animeId,
          title: { english: title, romaji: title },
          coverImage: { large: posterUrl || ASSETS.officialLogo, medium: posterUrl || ASSETS.officialLogo },
          episodes: episodeNumber,
        });
      },
    });
  }, [scheduleSettings.snoozeMinutes, toggleWatchlist]);

  // Sync preferred sound to user's saved FCM token doc when changed
  useEffect(() => {
    if (!verifiedUid) return;
    void syncPushTokenSoundPreference(verifiedUid, scheduleSettings.sound);
  }, [verifiedUid, scheduleSettings.sound]);

  // Reset per-user local caches on uid change
  useEffect(() => {
    syncedUpdateVersionsRef.current.clear();
    syncedCalendarKeysRef.current.clear();
    initializedNotifIdsRef.current = false;
    alertedNotifIdsRef.current.clear();
    firingReminderIdsRef.current.clear();
    if (verifiedUid) {
      try {
        const stored = localStorage.getItem(`cineflix_alerted_notifs_${verifiedUid}`);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) {
            parsed.forEach((id) => {
              if (typeof id === 'string') alertedNotifIdsRef.current.add(id);
            });
          }
        }
      } catch {
        // ignore storage errors
      }
    }
    if (!verifiedUid) {
      setGlobalItems([]);
      setPersonalItems([]);
      setReminders([]);
      setStateMap({});
      setPersonalLoaded(false);
      setLoading(false);
      return;
    }
    setLoading(true);
    setPersonalLoaded(false);
  }, [verifiedUid]);

  // Global notification settings subscription
  useEffect(() => {
    if (!verifiedUid) {
      setCategorySettings(DEFAULT_SETTINGS);
      return;
    }
    const unsub = subscribeNotificationCategorySettings((settings) => {
      setCategorySettings(settings);
    });
    return () => unsub();
  }, [verifiedUid]);

  // Real-time global announcements, personal notifications, states & reminders
  useEffect(() => {
    if (!verifiedUid) return;

    let gotGlobal = false;
    let gotPersonal = false;
    let gotStates = false;

    const markReadyIfAllLoaded = () => {
      if (gotGlobal && gotPersonal && gotStates) {
        setLoading(false);
      }
    };

    const unsubGlobal = subscribeGlobalNotificationsForUser(verifiedUid, (items) => {
      setGlobalItems(items);
      gotGlobal = true;
      markReadyIfAllLoaded();
    });

    const unsubPersonal = subscribeUserPersonalNotifications(verifiedUid, (items) => {
      setPersonalItems(items);
      setPersonalLoaded(true);
      gotPersonal = true;
      markReadyIfAllLoaded();
    });

    const unsubStates = subscribeUserNotificationStates(verifiedUid, (nextStates) => {
      setStateMap(nextStates);
      gotStates = true;
      markReadyIfAllLoaded();
    });

    const unsubReminders = subscribeNotificationReminders(verifiedUid, (list) => {
      setReminders(list);
    });

    const fallbackTimer = window.setTimeout(() => {
      setLoading(false);
    }, 2500);

    return () => {
      window.clearTimeout(fallbackTimer);
      unsubGlobal();
      unsubPersonal();
      unsubStates();
      unsubReminders();
    };
  }, [verifiedUid]);

  // Trigger due pending "Remind Me Later" reminders
  useEffect(() => {
    if (!verifiedUid || reminders.length === 0) return;
    const now = Date.now();
    const due = reminders.filter(
      (r) => r.status === 'pending' && r.remindAt <= now && !firingReminderIdsRef.current.has(r.id)
    );
    if (due.length === 0) return;

    due.forEach((rem) => {
      firingReminderIdsRef.current.add(rem.id);
      void markReminderTriggered(verifiedUid, rem).catch(() => {
        firingReminderIdsRef.current.delete(rem.id);
      });
    });
  }, [verifiedUid, reminders, quietClockTick]);

  const personalIdSet = useMemo(() => {
    return new Set(personalItems.map((p) => p.id));
  }, [personalItems]);

  // Auto-sync app update notifications when an active newer APK update is configured
  useEffect(() => {
    if (!verifiedUid || !personalLoaded) return;
    if (categorySettings.enabledCategories.app_update === false) return;

    const unsub = subscribeAppUpdateConfig((cfg) => {
      if (!cfg.enabled || cfg.versionCode <= CURRENT_CLIENT_VERSION_CODE) return;
      const versionKey = `${cfg.latestVersion}:${cfg.versionCode}`;
      if (syncedUpdateVersionsRef.current.has(versionKey)) return;
      syncedUpdateVersionsRef.current.add(versionKey);

      const safeVer = cfg.latestVersion.replace(/[^a-zA-Z0-9_\-]/g, '_');
      const expectedId = `app_update_${safeVer}`;
      if (personalIdSet.has(expectedId)) return;

      void ensureAppUpdatePersonalNotification(
        verifiedUid,
        cfg.latestVersion,
        cfg.title,
        cfg.description || `CINEFLIX ${cfg.latestVersion} is now available for download.`,
        personalIdSet
      );
    });

    return () => unsub();
  }, [verifiedUid, personalLoaded, categorySettings.enabledCategories.app_update, personalIdSet]);

  const notifications = useMemo(() => {
    return mergeUserNotifications(
      globalItems,
      personalItems,
      stateMap,
      categorySettings,
      preferences.notificationPreferences
    );
  }, [
    globalItems,
    personalItems,
    stateMap,
    categorySettings,
    preferences.notificationPreferences,
  ]);

  // Trigger optional native browser notification ONLY for genuinely new unread notifications
  // while respecting master toggle, quiet hours, poster setting, and sound choice.
  useEffect(() => {
    if (!verifiedUid || loading) return;
    if (!initializedNotifIdsRef.current) {
      initializedNotifIdsRef.current = true;
      notifications.forEach((n) => alertedNotifIdsRef.current.add(n.id));
      return;
    }

    const newlyArrived = notifications.filter(
      (n) => !n.read && !alertedNotifIdsRef.current.has(n.id)
    );
    if (newlyArrived.length === 0) return;

    newlyArrived.forEach((n) => alertedNotifIdsRef.current.add(n.id));
    try {
      const recentIds = Array.from(alertedNotifIdsRef.current).slice(-200);
      localStorage.setItem(`cineflix_alerted_notifs_${verifiedUid}`, JSON.stringify(recentIds));
    } catch {
      // ignore storage errors
    }

    if (!scheduleSettings.enabled) return;
    if (isWithinQuietHours(scheduleSettings)) return;

    if (scheduleSettings.sound !== 'silent') {
      playNotificationSound(scheduleSettings.sound);
    }

    if (
      typeof window !== 'undefined' &&
      'Notification' in window &&
      window.Notification.permission === 'granted'
    ) {
      newlyArrived.slice(0, 2).forEach((item) => {
        try {
          const opts: NotificationOptions & { image?: string } = {
            body: item.message.slice(0, 140),
            icon: ASSETS.officialLogo,
            tag: `cineflix-${item.id}`,
          };
          if (scheduleSettings.posterNotificationsEnabled && item.posterUrl) {
            opts.image = item.posterUrl;
          }
          new window.Notification(`CINEFLIX · ${item.title}`, opts);
        } catch {
          // Notification constructor may be unavailable in some Android WebViews
        }
      });
    }
  }, [verifiedUid, loading, notifications, scheduleSettings]);

  const unreadCount = useMemo(() => {
    return notifications.reduce((count, item) => (item.read ? count : count + 1), 0);
  }, [notifications]);

  const markRead = useCallback(
    async (item: UnifiedNotificationItem) => {
      if (!verifiedUid || item.read) return;
      await markNotificationAsRead(verifiedUid, item);
    },
    [verifiedUid]
  );

  const markUnread = useCallback(
    async (item: UnifiedNotificationItem) => {
      if (!verifiedUid || !item.read) return;
      await markNotificationAsUnread(verifiedUid, item);
    },
    [verifiedUid]
  );

  const markAllRead = useCallback(async () => {
    if (!verifiedUid) return;
    await markAllNotificationsAsRead(verifiedUid, notifications);
  }, [verifiedUid, notifications]);

  const removeNotification = useCallback(
    async (item: UnifiedNotificationItem) => {
      if (!verifiedUid) return;
      await deleteSingleNotification(verifiedUid, item);
    },
    [verifiedUid]
  );

  const clearAllNotifications = useCallback(async () => {
    if (!verifiedUid) return;
    await clearAllUserNotifications(verifiedUid, notifications);
  }, [verifiedUid, notifications]);

  const scheduleReminder = useCallback(
    async (item: UnifiedNotificationItem, remindAtMs: number): Promise<string> => {
      if (!verifiedUid) throw new Error('Sign in to schedule reminders.');
      return scheduleNotificationReminder(verifiedUid, item, remindAtMs);
    },
    [verifiedUid]
  );

  const dismissReminder = useCallback(
    async (reminderId: string) => {
      if (!verifiedUid) return;
      await dismissNotificationReminder(verifiedUid, reminderId);
    },
    [verifiedUid]
  );

  const syncCalendarAlerts = useCallback(
    async (events: MergedCalendarEvent[]) => {
      if (!verifiedUid || !personalLoaded || events.length === 0 || watchlist.length === 0) {
        return;
      }
      if (!scheduleSettings.enabled) return;
      if (categorySettings.enabledCategories.new_episode === false) {
        return;
      }
      if (preferences.notificationPreferences?.new_episode === false) {
        return;
      }

      const unseenIds = new Set(personalIdSet);
      const pendingEvents: MergedCalendarEvent[] = [];
      for (const ev of events) {
        if (!ev.animeId) continue;
        const notifId = `ep_${ev.animeId}_${ev.episodeNumber}`;
        if (unseenIds.has(notifId) || syncedCalendarKeysRef.current.has(notifId)) continue;
        syncedCalendarKeysRef.current.add(notifId);
        pendingEvents.push(ev);
      }

      if (pendingEvents.length === 0) return;

      await syncFollowedAnimeEpisodeNotifications(
        verifiedUid,
        watchlist,
        pendingEvents,
        unseenIds
      );
    },
    [
      verifiedUid,
      personalLoaded,
      watchlist,
      personalIdSet,
      categorySettings.enabledCategories.new_episode,
      preferences.notificationPreferences?.new_episode,
      scheduleSettings.enabled,
    ]
  );

  const value = useMemo<NotificationContextValue>(
    () => ({
      notifications,
      reminders,
      unreadCount,
      loading,
      categorySettings,
      scheduleSettings: scheduleSettings || DEFAULT_NOTIFICATION_SCHEDULE,
      isQuietHoursActive,
      markRead,
      markUnread,
      markAllRead,
      removeNotification,
      clearAllNotifications,
      scheduleReminder,
      dismissReminder,
      syncCalendarAlerts,
    }),
    [
      notifications,
      reminders,
      unreadCount,
      loading,
      categorySettings,
      scheduleSettings,
      isQuietHoursActive,
      markRead,
      markUnread,
      markAllRead,
      removeNotification,
      clearAllNotifications,
      scheduleReminder,
      dismissReminder,
      syncCalendarAlerts,
    ]
  );

  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
};

export function useNotifications(): NotificationContextValue {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error('useNotifications must be used inside NotificationProvider.');
  }
  return ctx;
}
