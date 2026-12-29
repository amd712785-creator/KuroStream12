import { Capacitor } from '@capacitor/core';
import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { db, logFirestoreError, OperationType } from '@/src/lib/firebase';
import { getLatestPlayerDiagnostics } from '@/src/services/advancedSettingsService';
import { readNetworkConnectionSnapshot } from '@/src/services/networkIntelligenceService';
import { APP_VERSION_NAME, CURRENT_CLIENT_VERSION_CODE } from '@/src/services/updateService';

export type SupportTicketType = 'general' | 'bug' | 'playback';
export type SupportTicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed';
export type SupportSeverity = 'low' | 'medium' | 'high';
export type PlaybackIssueKind =
  | 'buffering'
  | 'no_audio'
  | 'wrong_subtitles'
  | 'broken_link'
  | 'crash'
  | 'other';

export interface SupportTicketRecord {
  id: string;
  ownerId: string;
  userEmail?: string;
  userName?: string;
  type: SupportTicketType;
  category: string;
  severity?: SupportSeverity;
  subject: string;
  message: string;
  stepsToReproduce?: string;
  contentType?: 'anime' | 'movie' | 'series';
  contentId?: string;
  contentTitle?: string;
  serverName?: string;
  episodeNumber?: number;
  issueKind?: PlaybackIssueKind;
  diagnostics?: string;
  status: SupportTicketStatus;
  adminResponse?: string;
  respondedBy?: string;
  respondedAt: number | null;
  appVersion: string;
  versionCode: number;
  platform: 'web' | 'android' | 'ios';
  createdAt: number;
  updatedAt: number;
}

export type BetaFeedbackArea = 'player' | 'ui_preview' | 'performance' | 'feature_idea' | 'other';
export type BetaFeedbackStatus = 'new' | 'reviewed' | 'planned' | 'closed';

export interface BetaFeedbackRecord {
  id: string;
  ownerId: string;
  userEmail?: string;
  userName?: string;
  area: BetaFeedbackArea;
  rating: number;
  message: string;
  betaEnrolled: boolean;
  enabledFlags: string[];
  status: BetaFeedbackStatus;
  adminNote?: string;
  respondedAt: number | null;
  appVersion: string;
  platform: 'web' | 'android' | 'ios';
  createdAt: number;
  updatedAt: number;
}

function getPlatformName(): 'web' | 'android' | 'ios' {
  if (Capacitor.isNativePlatform()) {
    const p = Capacitor.getPlatform();
    if (p === 'android' || p === 'ios') return p;
  }
  if (typeof navigator !== 'undefined') {
    if (/Android/i.test(navigator.userAgent)) return 'android';
    if (/iPhone|iPad|iPod/i.test(navigator.userAgent)) return 'ios';
  }
  return 'web';
}

function toMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'number') return val;
  if (typeof (val as Timestamp).toMillis === 'function') {
    return (val as Timestamp).toMillis();
  }
  return 0;
}

function makeSafeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 12);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_');
}

export function buildOptionalDiagnosticsSnapshot(includePlayerStats = false): string {
  const net = readNetworkConnectionSnapshot();
  const parts: Record<string, unknown> = {
    appVersion: APP_VERSION_NAME,
    versionCode: CURRENT_CLIENT_VERSION_CODE,
    platform: getPlatformName(),
    online: net.online,
    networkType: net.supported ? net.type || net.effectiveType : 'unsupported',
    downlinkMbps: net.downlinkMbps,
    rttMs: net.rttMs,
    viewport:
      typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : 'unknown',
    route: typeof window !== 'undefined' ? window.location.pathname : 'unknown',
    language: typeof navigator !== 'undefined' ? navigator.language : 'unknown',
  };
  if (includePlayerStats) {
    const player = getLatestPlayerDiagnostics();
    if (player) {
      parts.player = {
        streamType: player.streamType,
        qualityLabel: player.qualityLabel,
        resolution: player.resolution,
        bufferedAheadSec: player.bufferedAheadSec,
        stallCount: player.stallCount,
        droppedFrames: player.droppedFrames,
      };
    }
  }
  return JSON.stringify(parts, null, 2).slice(0, 2400);
}

function mapSupportTicket(id: string, data: Record<string, unknown>): SupportTicketRecord {
  return {
    id,
    ownerId: String(data.ownerId || ''),
    userEmail: typeof data.userEmail === 'string' ? data.userEmail : undefined,
    userName: typeof data.userName === 'string' ? data.userName : undefined,
    type: (data.type === 'bug' || data.type === 'playback' ? data.type : 'general') as SupportTicketType,
    category: String(data.category || 'General'),
    severity:
      data.severity === 'low' || data.severity === 'medium' || data.severity === 'high'
        ? data.severity
        : undefined,
    subject: String(data.subject || ''),
    message: String(data.message || ''),
    stepsToReproduce: typeof data.stepsToReproduce === 'string' ? data.stepsToReproduce : undefined,
    contentType:
      data.contentType === 'anime' || data.contentType === 'movie' || data.contentType === 'series'
        ? data.contentType
        : undefined,
    contentId: typeof data.contentId === 'string' ? data.contentId : undefined,
    contentTitle: typeof data.contentTitle === 'string' ? data.contentTitle : undefined,
    serverName: typeof data.serverName === 'string' ? data.serverName : undefined,
    episodeNumber: typeof data.episodeNumber === 'number' ? data.episodeNumber : undefined,
    issueKind:
      typeof data.issueKind === 'string' ? (data.issueKind as PlaybackIssueKind) : undefined,
    diagnostics: typeof data.diagnostics === 'string' ? data.diagnostics : undefined,
    status: (['open', 'in_progress', 'resolved', 'closed'].includes(String(data.status))
      ? data.status
      : 'open') as SupportTicketStatus,
    adminResponse: typeof data.adminResponse === 'string' ? data.adminResponse : undefined,
    respondedBy: typeof data.respondedBy === 'string' ? data.respondedBy : undefined,
    respondedAt: data.respondedAt ? toMs(data.respondedAt) : null,
    appVersion: String(data.appVersion || APP_VERSION_NAME),
    versionCode: Number(data.versionCode || CURRENT_CLIENT_VERSION_CODE),
    platform: (data.platform === 'android' || data.platform === 'ios' ? data.platform : 'web') as
      | 'web'
      | 'android'
      | 'ios',
    createdAt: toMs(data.createdAt),
    updatedAt: toMs(data.updatedAt),
  };
}

export async function createSupportTicket(input: {
  uid: string;
  userEmail?: string | null;
  userName?: string | null;
  type: SupportTicketType;
  category: string;
  severity?: SupportSeverity;
  subject: string;
  message: string;
  stepsToReproduce?: string;
  contentType?: 'anime' | 'movie' | 'series';
  contentId?: string;
  contentTitle?: string;
  serverName?: string;
  episodeNumber?: number;
  issueKind?: PlaybackIssueKind;
  diagnostics?: string;
}): Promise<string> {
  if (!db) throw new Error('Database is unavailable.');
  const subject = input.subject.trim().slice(0, 160);
  const message = input.message.trim().slice(0, 3000);
  if (subject.length < 3) throw new Error('Subject must be at least 3 characters.');
  if (message.length < 5) throw new Error('Please provide at least 5 characters in your message.');

  const id = makeSafeId(input.type === 'bug' ? 'bug' : input.type === 'playback' ? 'play' : 'tkt');
  const payload: Record<string, unknown> = {
    id,
    ownerId: input.uid,
    type: input.type,
    category: (input.category.trim() || 'General').slice(0, 60),
    subject,
    message,
    status: 'open',
    appVersion: APP_VERSION_NAME,
    versionCode: CURRENT_CLIENT_VERSION_CODE,
    platform: getPlatformName(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.userEmail?.trim()) payload.userEmail = input.userEmail.trim().slice(0, 160);
  if (input.userName?.trim()) payload.userName = input.userName.trim().slice(0, 120);
  if (input.severity) payload.severity = input.severity;
  if (input.stepsToReproduce?.trim()) {
    payload.stepsToReproduce = input.stepsToReproduce.trim().slice(0, 2000);
  }
  if (input.contentType) payload.contentType = input.contentType;
  if (input.contentId?.trim()) payload.contentId = input.contentId.trim().slice(0, 120);
  if (input.contentTitle?.trim()) payload.contentTitle = input.contentTitle.trim().slice(0, 240);
  if (input.serverName?.trim()) payload.serverName = input.serverName.trim().slice(0, 120);
  if (typeof input.episodeNumber === 'number' && Number.isFinite(input.episodeNumber) && input.episodeNumber >= 0) {
    payload.episodeNumber = Math.min(10000, Math.round(input.episodeNumber));
  }
  if (input.issueKind) payload.issueKind = input.issueKind;
  if (input.diagnostics?.trim()) payload.diagnostics = input.diagnostics.trim().slice(0, 2500);

  const path = `support_tickets/${id}`;
  try {
    await setDoc(doc(db, path), payload);
    return id;
  } catch (err) {
    logFirestoreError(err, OperationType.CREATE, path);
    throw err;
  }
}

export async function listMySupportTickets(uid: string): Promise<SupportTicketRecord[]> {
  if (!db || !uid) return [];
  const path = 'support_tickets';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapSupportTicket(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch (err) {
    logFirestoreError(err, OperationType.LIST, path);
    throw err;
  }
}

export async function listAllSupportTicketsForAdmin(): Promise<SupportTicketRecord[]> {
  if (!db) return [];
  const path = 'support_tickets';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapSupportTicket(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAt - a.createdAt);
  } catch (err) {
    logFirestoreError(err, OperationType.LIST, path);
    throw err;
  }
}

export async function respondToSupportTicketAsAdmin(input: {
  ticketId: string;
  adminUid: string;
  status: SupportTicketStatus;
  adminResponse: string;
}): Promise<void> {
  if (!db) throw new Error('Database is unavailable.');
  const path = `support_tickets/${input.ticketId}`;
  try {
    const patch: Record<string, unknown> = {
      status: input.status,
      respondedBy: input.adminUid,
      respondedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    const trimmed = input.adminResponse.trim().slice(0, 3000);
    if (trimmed) {
      patch.adminResponse = trimmed;
    }
    await updateDoc(doc(db, path), patch);
  } catch (err) {
    logFirestoreError(err, OperationType.UPDATE, path);
    throw err;
  }
}

function mapBetaFeedback(id: string, data: Record<string, unknown>): BetaFeedbackRecord {
  return {
    id,
    ownerId: String(data.ownerId || ''),
    userEmail: typeof data.userEmail === 'string' ? data.userEmail : undefined,
    userName: typeof data.userName === 'string' ? data.userName : undefined,
    area: (['player', 'ui_preview', 'performance', 'feature_idea', 'other'].includes(String(data.area))
      ? data.area
      : 'other') as BetaFeedbackArea,
    rating: Number(data.rating || 5),
    message: String(data.message || ''),
    betaEnrolled: Boolean(data.betaEnrolled),
    enabledFlags: Array.isArray(data.enabledFlags)
      ? data.enabledFlags.filter((x): x is string => typeof x === 'string')
      : [],
    status: (['new', 'reviewed', 'planned', 'closed'].includes(String(data.status))
      ? data.status
      : 'new') as BetaFeedbackStatus,
    adminNote: typeof data.adminNote === 'string' ? data.adminNote : undefined,
    respondedAt: data.respondedAt ? toMs(data.respondedAt) : null,
    appVersion: String(data.appVersion || APP_VERSION_NAME),
    platform: (data.platform === 'android' || data.platform === 'ios' ? data.platform : 'web') as
      | 'web'
      | 'android'
      | 'ios',
    createdAt: toMs(data.createdAt),
    updatedAt: toMs(data.updatedAt),
  };
}

export async function submitBetaFeedback(input: {
  uid: string;
  userEmail?: string | null;
  userName?: string | null;
  area: BetaFeedbackArea;
  rating: number;
  message: string;
  betaEnrolled: boolean;
  enabledFlags: string[];
}): Promise<string> {
  if (!db) throw new Error('Database is unavailable.');
  const message = input.message.trim().slice(0, 2500);
  if (message.length < 5) throw new Error('Feedback must be at least 5 characters.');
  const rating = Math.max(1, Math.min(5, Math.round(input.rating || 5)));

  const id = makeSafeId('beta');
  const payload: Record<string, unknown> = {
    id,
    ownerId: input.uid,
    area: input.area,
    rating,
    message,
    betaEnrolled: input.betaEnrolled,
    enabledFlags: input.enabledFlags.slice(0, 12),
    status: 'new',
    appVersion: APP_VERSION_NAME,
    platform: getPlatformName(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.userEmail?.trim()) payload.userEmail = input.userEmail.trim().slice(0, 160);
  if (input.userName?.trim()) payload.userName = input.userName.trim().slice(0, 120);

  const path = `beta_feedback/${id}`;
  try {
    await setDoc(doc(db, path), payload);
    return id;
  } catch (err) {
    logFirestoreError(err, OperationType.CREATE, path);
    throw err;
  }
}

export async function listMyBetaFeedback(uid: string): Promise<BetaFeedbackRecord[]> {
  if (!db || !uid) return [];
  const path = 'beta_feedback';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapBetaFeedback(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAt - a.createdAt);
  } catch (err) {
    logFirestoreError(err, OperationType.LIST, path);
    throw err;
  }
}

export async function listAllBetaFeedbackForAdmin(): Promise<BetaFeedbackRecord[]> {
  if (!db) return [];
  const path = 'beta_feedback';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapBetaFeedback(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAt - a.createdAt);
  } catch (err) {
    logFirestoreError(err, OperationType.LIST, path);
    throw err;
  }
}

export async function updateBetaFeedbackAsAdmin(input: {
  feedbackId: string;
  status: BetaFeedbackStatus;
  adminNote: string;
}): Promise<void> {
  if (!db) throw new Error('Database is unavailable.');
  const path = `beta_feedback/${input.feedbackId}`;
  try {
    const patch: Record<string, unknown> = {
      status: input.status,
      respondedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    const trimmed = input.adminNote.trim().slice(0, 2000);
    if (trimmed) patch.adminNote = trimmed;
    await updateDoc(doc(db, path), patch);
  } catch (err) {
    logFirestoreError(err, OperationType.UPDATE, path);
    throw err;
  }
}

export interface SupportFaqItem {
  id: string;
  category: string;
  question: string;
  answer: string;
}

export const CINEFLIX_FAQ_ITEMS: SupportFaqItem[] = [
  {
    id: 'faq-profiles',
    category: 'Accounts & Profiles',
    question: 'How do multiple profiles and Kids Mode work?',
    answer:
      'Open Settings → Profiles & Kids Mode (or tap your avatar switcher) to create up to 5 separate viewer profiles under one CINEFLIX account. Watchlist, Favorites, and Continue Watching are kept strictly isolated per profile. Enabling Kids Mode filters out restricted anime and movie titles.',
  },
  {
    id: 'faq-audio',
    category: 'Streaming',
    question: 'Why does Hindi Dub or English Sub sometimes not appear for a title?',
    answer:
      'Available audio and subtitle tracks depend on the upstream streaming server for that specific episode or movie. Try switching audio mode inside the player or selecting another server. You can set your preferred defaults in Settings → Content Preferences.',
  },
  {
    id: 'faq-buffering',
    category: 'Streaming',
    question: 'How can I fix video buffering or slow playback?',
    answer:
      'Open Settings → Network Intelligence to run a real speed test and check live HLS buffering stats. Enabling Auto Network Optimization or Data Saver Mode caps startup bitrate on slower mobile networks.',
  },
  {
    id: 'faq-downloads',
    category: 'Downloads',
    question: 'Why can some videos not be downloaded?',
    answer:
      'CINEFLIX only downloads direct playable media files permitted by the source server. Embedded third-party iframe players and protected manifests cannot be saved as offline video files.',
  },
  {
    id: 'faq-notifications',
    category: 'Notifications',
    question: 'Why am I not receiving background push notifications?',
    answer:
      'Open Settings → Notification Delivery to check your OS/browser permission, registered FCM device tokens, Quiet Hours schedule, and server push status. Background FCM delivery requires notification permission on Android and server FCM credentials.',
  },
  {
    id: 'faq-subtitles',
    category: 'Streaming',
    question: 'Why do my subtitle customizations not change inside an embedded player?',
    answer:
      'Custom font size, color, background opacity, position, and timing delay apply directly to CINEFLIX HLS and MP4 players. Third-party iframe embeds render their own closed captions in a sandboxed frame that CINEFLIX cannot modify.',
  },
  {
    id: 'faq-devices',
    category: 'Privacy & Security',
    question: 'What does remote Sign Out do in Device Management?',
    answer:
      'Revoking a device marks its session record in Firestore as revoked. Any online CINEFLIX app instance on that device detects the change immediately and signs out locally. It does not revoke raw server-side Firebase refresh tokens.',
  },
  {
    id: 'faq-labs',
    category: 'CINEFLIX Labs',
    question: 'Are CINEFLIX Labs features safe to turn on?',
    answer:
      'Yes. All Labs toggles are real client-side feature flags (such as the Live Player Stats HUD, ±15s skip gestures, and compact UI density) that you can turn off at any time with no loss of account data.',
  },
  {
    id: 'faq-delete',
    category: 'Privacy & Security',
    question: 'How do I export my data or permanently delete my account?',
    answer:
      'Visit Settings → Data & Privacy to export your Watchlist or full Personal Data archive as JSON. Account Data Deletion removes your Firestore profile, secondary profiles, history, devices, and login after typing DELETE to confirm.',
  },
];
