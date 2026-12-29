import { Capacitor } from '@capacitor/core';
import { collection, getDocs, limit, query, where, type Timestamp } from 'firebase/firestore';
import { db } from '@/src/lib/firebase';
import { authorizedApiFetch } from '@/src/services/authorizedFetch';
import { sendPersonalTestNotification } from '@/src/services/notificationService';
import {
  checkNativePushPermission,
  requestNativePushPermission,
} from '@/src/services/pushNotificationsClient';
import type { NotificationCategory } from '@/src/types/anime';

export interface RegisteredFcmTokenInfo {
  id: string;
  platform: 'android' | 'ios' | 'web';
  sound: string;
  enabled: boolean;
  updatedAt: number;
  tokenPreview: string;
}

export interface ServerPushStatus {
  reachable: boolean;
  fcmServerConfigured: boolean;
  reason: string;
}

export interface NotificationDiagnosticItem {
  id: string;
  label: string;
  status: 'ok' | 'warn' | 'fail';
  detail: string;
}

export interface TestNotificationOutcome {
  inboxSaved: boolean;
  browserShown: boolean;
  pushDispatched: boolean;
  deliveredCount: number;
  summary: string;
}

function toMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'number') return val;
  if (typeof (val as Timestamp).toMillis === 'function') {
    return (val as Timestamp).toMillis();
  }
  return 0;
}

export async function getUnifiedNotificationPermission(): Promise<
  'granted' | 'denied' | 'prompt' | 'unsupported'
> {
  if (Capacitor.isNativePlatform()) {
    return checkNativePushPermission();
  }
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  const perm = window.Notification.permission;
  if (perm === 'granted') return 'granted';
  if (perm === 'denied') return 'denied';
  return 'prompt';
}

export async function requestUnifiedNotificationPermission(): Promise<
  'granted' | 'denied' | 'prompt' | 'unsupported'
> {
  if (Capacitor.isNativePlatform()) {
    return requestNativePushPermission();
  }
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const perm = await window.Notification.requestPermission();
    if (perm === 'granted') return 'granted';
    if (perm === 'denied') return 'denied';
    return 'prompt';
  } catch {
    return 'unsupported';
  }
}

export async function fetchUserRegisteredFcmTokens(
  uid: string
): Promise<RegisteredFcmTokenInfo[]> {
  if (!db || !uid) return [];
  try {
    const q = query(
      collection(db, `users/${uid}/fcmTokens`),
      where('ownerId', '==', uid),
      limit(20)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const rawTok = typeof data.token === 'string' ? data.token : '';
      return {
        id: d.id,
        platform: (data.platform === 'ios' || data.platform === 'web'
          ? data.platform
          : 'android') as 'android' | 'ios' | 'web',
        sound: String(data.sound || 'cineflix_pulse'),
        enabled: Boolean(data.enabled),
        updatedAt: toMs(data.updatedAt),
        tokenPreview:
          rawTok.length > 14 ? `${rawTok.slice(0, 8)}...${rawTok.slice(-6)}` : rawTok || 'N/A',
      };
    });
  } catch {
    return [];
  }
}

export async function fetchServerPushStatus(): Promise<ServerPushStatus> {
  try {
    const res = await authorizedApiFetch('/api/notifications/status', { method: 'GET' });
    if (!res.ok) {
      return {
        reachable: false,
        fcmServerConfigured: false,
        reason: `Status check returned HTTP ${res.status}.`,
      };
    }
    const data = (await res.json()) as {
      fcmServerConfigured?: boolean;
      reason?: string;
    };
    return {
      reachable: true,
      fcmServerConfigured: Boolean(data.fcmServerConfigured),
      reason:
        data.reason ||
        (data.fcmServerConfigured
          ? 'Server FCM credentials are configured.'
          : 'Server FCM credentials are not configured.'),
    };
  } catch (err) {
    return {
      reachable: false,
      fcmServerConfigured: false,
      reason: err instanceof Error ? err.message : 'Unable to reach notification server.',
    };
  }
}

export async function sendRealSelfTestNotification(uid: string): Promise<TestNotificationOutcome> {
  // 1. Write a real personal notification into the user's Firestore inbox
  let inboxSaved = false;
  try {
    await sendPersonalTestNotification(uid, {
      category: 'admin_announcement' as NotificationCategory,
      title: 'Delivery Test Successful',
      message: 'This real test notification was delivered to your CINEFLIX Smart Inbox.',
      contentType: 'announcement',
      actionUrl: '/settings?section=notification-delivery',
    });
    inboxSaved = true;
  } catch (err) {
    throw new Error(
      err instanceof Error ? err.message : 'Failed to write test notification to Firestore.'
    );
  }

  // 2. If running in a browser with granted Notification permission, fire a real OS notification
  let browserShown = false;
  if (
    !Capacitor.isNativePlatform() &&
    typeof window !== 'undefined' &&
    'Notification' in window &&
    window.Notification.permission === 'granted'
  ) {
    try {
      new window.Notification('CINEFLIX Test Notification', {
        body: 'Browser notification delivery is active on this device.',
        tag: 'cineflix-test-notification',
      });
      browserShown = true;
    } catch {
      browserShown = false;
    }
  }

  // 3. Request backend FCM push self-test for user's own registered device tokens
  let pushDispatched = false;
  let deliveredCount = 0;
  let serverNote = '';
  try {
    const res = await authorizedApiFetch('/api/notifications/test', { method: 'POST' });
    if (res.ok) {
      const data = (await res.json()) as {
        pushDispatched?: boolean;
        deliveredCount?: number;
        reason?: string;
      };
      pushDispatched = Boolean(data.pushDispatched);
      deliveredCount = Number(data.deliveredCount || 0);
      serverNote = data.reason || '';
    }
  } catch {
    serverNote = 'Could not contact FCM push endpoint; in-app test still succeeded.';
  }

  const parts: string[] = [];
  if (inboxSaved) parts.push('Saved to Smart Inbox');
  if (browserShown) parts.push('displayed OS browser alert');
  if (pushDispatched) parts.push(`FCM push sent to ${deliveredCount} device(s)`);
  const summary = serverNote ? `${parts.join(' · ')}. ${serverNote}` : `${parts.join(' · ')}.`;

  return {
    inboxSaved,
    browserShown,
    pushDispatched,
    deliveredCount,
    summary,
  };
}

export async function runNotificationDiagnostics(input: {
  uid: string | null;
  quietHoursActive: boolean;
  enabledCategoriesCount: number;
  totalCategoriesCount: number;
}): Promise<NotificationDiagnosticItem[]> {
  const items: NotificationDiagnosticItem[] = [];
  const online = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;

  items.push({
    id: 'online',
    label: 'Network Connection',
    status: online ? 'ok' : 'fail',
    detail: online
      ? 'Device is online and can sync notifications.'
      : 'Device is offline. Push alerts cannot arrive until connectivity resumes.',
  });

  const perm = await getUnifiedNotificationPermission();
  items.push({
    id: 'permission',
    label: 'OS / Browser Permission',
    status: perm === 'granted' ? 'ok' : perm === 'denied' ? 'fail' : 'warn',
    detail:
      perm === 'granted'
        ? 'Notification permission is granted.'
        : perm === 'denied'
          ? 'Notifications are blocked in device or browser settings. Re-enable them manually.'
          : perm === 'prompt'
            ? 'Permission has not been granted yet. Tap "Enable Notifications" above.'
            : 'This browser does not support native push notifications. In-app Smart Inbox still works.',
  });

  items.push({
    id: 'categories',
    label: 'Category Subscriptions',
    status: input.enabledCategoriesCount > 0 ? 'ok' : 'warn',
    detail: `${input.enabledCategoriesCount}/${input.totalCategoriesCount} notification categories are enabled.`,
  });

  items.push({
    id: 'quiet-hours',
    label: 'Quiet Hours Window',
    status: input.quietHoursActive ? 'warn' : 'ok',
    detail: input.quietHoursActive
      ? 'Quiet Hours are currently active—alerts may be silenced until the window ends.'
      : 'Quiet Hours are not suppressing alerts right now.',
  });

  if (input.uid && online) {
    const tokens = await fetchUserRegisteredFcmTokens(input.uid);
    const activeTokens = tokens.filter((t) => t.enabled);
    items.push({
      id: 'fcm-token',
      label: 'Registered Device Push Tokens',
      status: activeTokens.length > 0 ? 'ok' : 'warn',
      detail:
        activeTokens.length > 0
          ? `${activeTokens.length} active device token(s) registered in Firestore.`
          : 'No FCM token registered yet. Native Android app login registers tokens automatically once permission is granted.',
    });

    const serverStatus = await fetchServerPushStatus();
    items.push({
      id: 'server-fcm',
      label: 'Backend FCM Push Service',
      status: !serverStatus.reachable ? 'fail' : serverStatus.fcmServerConfigured ? 'ok' : 'warn',
      detail: serverStatus.reason,
    });
  } else if (!input.uid) {
    items.push({
      id: 'auth',
      label: 'Account Sign-In',
      status: 'warn',
      detail: 'Sign in to verify Firestore FCM tokens and server push status.',
    });
  }

  return items;
}
