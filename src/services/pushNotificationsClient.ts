import { Capacitor } from '@capacitor/core';
import {
  PushNotifications,
  type ActionPerformed,
  type PushNotificationSchema,
  type Token,
} from '@capacitor/push-notifications';
import { getAuth } from 'firebase/auth';
import { resolveApiUrl } from '@/src/config/env';
import {
  DEFAULT_NOTIFICATION_SCHEDULE,
  deleteUserFcmToken,
  resolveNotificationRoute,
  resolveNotificationWatchRoute,
  saveUserFcmToken,
  scheduleNotificationReminder,
} from '@/src/services/notificationService';
import type { NotificationContentType, NotificationSoundOption } from '@/src/types/anime';

let initializedForUid: string | null = null;
let listenersAttached = false;
let currentRegisteredToken: string | null = null;
let activeNavigateHandler: ((url: string) => void) | null = null;
let activeWatchlistHandler:
  | ((payload: {
      animeId: number;
      title: string;
      posterUrl?: string;
      episodeNumber?: number;
    }) => Promise<void>)
  | null = null;
let activeSnoozeMinutes = DEFAULT_NOTIFICATION_SCHEDULE.snoozeMinutes;

export interface PushClientCallbacks {
  onNavigate?: (url: string) => void;
  onAddAnimeToWatchlist?: (payload: {
    animeId: number;
    title: string;
    posterUrl?: string;
    episodeNumber?: number;
  }) => Promise<void>;
  sound?: NotificationSoundOption;
  snoozeMinutes?: number;
}

export function updatePushClientHandlers(callbacks: PushClientCallbacks): void {
  if (callbacks.onNavigate) activeNavigateHandler = callbacks.onNavigate;
  if (callbacks.onAddAnimeToWatchlist) activeWatchlistHandler = callbacks.onAddAnimeToWatchlist;
  if (typeof callbacks.snoozeMinutes === 'number' && callbacks.snoozeMinutes >= 5) {
    activeSnoozeMinutes = callbacks.snoozeMinutes;
  }
}

async function createAndroidNotificationChannels(): Promise<void> {
  if (Capacitor.getPlatform() !== 'android') return;

  const channels = [
    {
      id: 'cineflix_streaming_channel',
      name: 'CINEFLIX Releases & Announcements',
      description: 'New movies, anime episodes, series releases and announcements',
      importance: 5 as const,
      visibility: 1 as const,
      sound: 'default',
      vibration: true,
      lights: true,
      lightColor: '#EF4444',
    },
    {
      id: 'cineflix_pulse_channel',
      name: 'CINEFLIX Pulse Alerts',
      description: 'High-priority movie and anime release alerts',
      importance: 5 as const,
      visibility: 1 as const,
      sound: 'default',
      vibration: true,
      lights: true,
      lightColor: '#E11D48',
    },
    {
      id: 'cineflix_chime_channel',
      name: 'CINEFLIX Chime Alerts',
      description: 'Standard alerts for followed anime and series',
      importance: 4 as const,
      visibility: 1 as const,
      sound: 'default',
      vibration: true,
      lights: true,
      lightColor: '#EF4444',
    },
    {
      id: 'cineflix_silent_channel',
      name: 'CINEFLIX Silent Alerts',
      description: 'Visual-only notifications without sound or vibration',
      importance: 2 as const,
      visibility: 1 as const,
      vibration: false,
      lights: false,
    },
  ];

  for (const ch of channels) {
    try {
      await PushNotifications.createChannel(ch);
    } catch {
      // Channel creation unsupported or already configured
    }
  }
}

function handleActionPayload(action: ActionPerformed): void {
  const data = (action.notification?.data || {}) as Record<string, unknown>;
  const actionId = String(action.actionId || 'tap');
  const title = String(data.title || action.notification?.title || 'CINEFLIX');
  const message = String(data.message || action.notification?.body || '');
  const rawAnimeId = data.animeId !== undefined ? Number(data.animeId) : undefined;
  const animeId =
    rawAnimeId !== undefined && Number.isFinite(rawAnimeId) && rawAnimeId > 0
      ? Math.round(rawAnimeId)
      : undefined;
  const rawEp = data.episodeNumber !== undefined ? Number(data.episodeNumber) : undefined;
  const episodeNumber =
    rawEp !== undefined && Number.isFinite(rawEp) && rawEp >= 0 ? Math.round(rawEp) : undefined;
  const movieId =
    typeof data.movieId === 'string' && data.movieId.trim() ? data.movieId.trim() : undefined;
  const posterUrl =
    typeof data.posterUrl === 'string' && data.posterUrl.trim()
      ? data.posterUrl.trim()
      : undefined;
  const contentType =
    typeof data.contentType === 'string'
      ? (data.contentType as NotificationContentType)
      : undefined;
  const contentId =
    typeof data.contentId === 'string' && data.contentId.trim()
      ? data.contentId.trim()
      : undefined;
  const actionUrl =
    typeof data.actionUrl === 'string'
      ? data.actionUrl
      : typeof data.url === 'string'
        ? data.url
        : undefined;
  const notifId = String(data.notificationId || action.notification?.id || `push_${Date.now()}`);

  const routeItem = {
    actionUrl,
    animeId,
    movieId,
    episodeNumber,
    contentType,
    contentId,
  };

  const nav = (url: string) => {
    if (activeNavigateHandler) {
      activeNavigateHandler(url);
    } else {
      window.location.assign(url);
    }
  };

  if (actionId === 'add_watchlist') {
    if (animeId && activeWatchlistHandler) {
      void activeWatchlistHandler({
        animeId,
        title,
        posterUrl,
        episodeNumber,
      }).catch(() => {});
    }
    nav(resolveNotificationRoute(routeItem));
    return;
  }

  if (actionId === 'remind_later') {
    const authUser = getAuth().currentUser;
    if (authUser && authUser.emailVerified) {
      const remindAt = Date.now() + activeSnoozeMinutes * 60_000;
      void scheduleNotificationReminder(
        authUser.uid,
        {
          id: notifId,
          title,
          message,
          posterUrl,
          contentType,
          animeId,
          movieId,
          episodeNumber,
          actionUrl: resolveNotificationRoute(routeItem),
        },
        remindAt
      ).catch(() => {});
    }
    nav('/notifications');
    return;
  }

  if (actionId === 'watch_now' || actionId === 'open_episode') {
    nav(resolveNotificationWatchRoute(routeItem));
    return;
  }

  if (actionId === 'view_details') {
    nav(resolveNotificationRoute(routeItem));
    return;
  }

  // Default notification tap
  nav(resolveNotificationRoute(routeItem));
}

export async function initPushNotifications(
  onNavigateOrOptions?: ((url: string) => void) | PushClientCallbacks
): Promise<void> {
  if (typeof onNavigateOrOptions === 'function') {
    updatePushClientHandlers({ onNavigate: onNavigateOrOptions });
  } else if (onNavigateOrOptions) {
    updatePushClientHandlers(onNavigateOrOptions);
  }

  if (!Capacitor.isNativePlatform()) {
    return;
  }

  const currentUser = getAuth().currentUser;
  const uid = currentUser && currentUser.emailVerified ? currentUser.uid : null;
  if (!uid) return;
  if (initializedForUid === uid && listenersAttached) {
    return;
  }

  try {
    const permStatus = await PushNotifications.checkPermissions();

    if (permStatus.receive === 'prompt') {
      const reqStatus = await PushNotifications.requestPermissions();
      if (reqStatus.receive !== 'granted') {
        console.warn('Push notification permission not granted.');
        return;
      }
    } else if (permStatus.receive !== 'granted') {
      return;
    }

    await createAndroidNotificationChannels();

    if (!listenersAttached) {
      listenersAttached = true;

      await PushNotifications.addListener('registration', async (token: Token) => {
        try {
          currentRegisteredToken = token.value;
          const authUser = getAuth().currentUser;
          if (!authUser || !authUser.emailVerified) return;

          const sound =
            (typeof onNavigateOrOptions === 'object' && onNavigateOrOptions?.sound) ||
            DEFAULT_NOTIFICATION_SCHEDULE.sound;

          await saveUserFcmToken(
            authUser.uid,
            token.value,
            Capacitor.getPlatform() === 'ios' ? 'ios' : 'android',
            sound
          ).catch(() => {});

          const idToken = await authUser.getIdToken();
          if (!idToken) return;

          await fetch(resolveApiUrl('/api/notifications/register-token'), {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({
              token: token.value,
              platform: Capacitor.getPlatform() === 'ios' ? 'ios' : 'android',
              sound,
            }),
          }).catch(() => {});
        } catch (err) {
          console.error('Failed to register FCM token:', err);
        }
      });

      await PushNotifications.addListener('registrationError', (err: unknown) => {
        console.error('Push registration error:', err);
      });

      await PushNotifications.addListener(
        'pushNotificationReceived',
        (notification: PushNotificationSchema) => {
          window.dispatchEvent(
            new CustomEvent('cineflix:push-received', { detail: notification })
          );
        }
      );

      await PushNotifications.addListener(
        'pushNotificationActionPerformed',
        (action: ActionPerformed) => {
          handleActionPayload(action);
        }
      );
    }

    initializedForUid = uid;
    await PushNotifications.register();
  } catch (err) {
    console.info('Push notifications not supported or unavailable in this environment:', err);
  }
}

export async function syncPushTokenSoundPreference(
  uid: string,
  sound: NotificationSoundOption
): Promise<void> {
  if (!uid || !currentRegisteredToken) return;
  try {
    await saveUserFcmToken(
      uid,
      currentRegisteredToken,
      Capacitor.getPlatform() === 'ios' ? 'ios' : 'android',
      sound
    );
  } catch {
    // Non-fatal
  }
}

export async function unregisterPushNotifications(uid?: string): Promise<void> {
  const tokenToClear = currentRegisteredToken;
  currentRegisteredToken = null;
  initializedForUid = null;

  if (uid && tokenToClear) {
    await deleteUserFcmToken(uid, tokenToClear);
  }

  if (Capacitor.isNativePlatform()) {
    try {
      await PushNotifications.removeAllListeners();
      listenersAttached = false;
    } catch {
      // Non-fatal
    }
  }
}

export async function checkNativePushPermission(): Promise<
  'granted' | 'denied' | 'prompt' | 'unsupported'
> {
  if (!Capacitor.isNativePlatform()) return 'unsupported';
  try {
    const status = await PushNotifications.checkPermissions();
    if (status.receive === 'granted') return 'granted';
    if (status.receive === 'denied') return 'denied';
    return 'prompt';
  } catch {
    return 'unsupported';
  }
}

export async function requestNativePushPermission(): Promise<
  'granted' | 'denied' | 'prompt' | 'unsupported'
> {
  if (!Capacitor.isNativePlatform()) return 'unsupported';
  try {
    const status = await PushNotifications.requestPermissions();
    if (status.receive === 'granted') {
      await createAndroidNotificationChannels();
      await PushNotifications.register();
      return 'granted';
    }
    if (status.receive === 'denied') return 'denied';
    return 'prompt';
  } catch {
    return 'unsupported';
  }
}
