import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Bell,
  BellOff,
  Bug,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FlaskConical,
  Globe,
  HelpCircle,
  History,
  Info,
  Loader2,
  MessageSquare,
  Play,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Wrench,
  XCircle,
} from 'lucide-react';
import { useAuth } from '@/src/context/AuthContext';
import { useNotifications } from '@/src/context/NotificationContext';
import {
  ADVANCED_SETTINGS_EVENT,
  getAdvancedSettings,
  getLatestPlayerDiagnostics,
  updateAdvancedSettings,
  type AdvancedSettingsState,
  type AppLanguageOption,
  type DateFormatOption,
  type LabsSettings,
  type LocaleSettings,
  type PreferredCountryOption,
  type RegionalContentFilterOption,
  type TimeFormatOption,
} from '@/src/services/advancedSettingsService';
import {
  APP_LANGUAGE_META,
  formatAppDate,
  formatAppTime,
  useAppLocale,
} from '@/src/services/i18nService';
import { ALL_NOTIFICATION_CATEGORIES } from '@/src/services/notificationService';
import {
  fetchServerPushStatus,
  fetchUserRegisteredFcmTokens,
  getUnifiedNotificationPermission,
  requestUnifiedNotificationPermission,
  runNotificationDiagnostics,
  sendRealSelfTestNotification,
  type NotificationDiagnosticItem,
  type RegisteredFcmTokenInfo,
  type ServerPushStatus,
} from '@/src/services/notificationDeliveryService';
import {
  CINEFLIX_FAQ_ITEMS,
  buildOptionalDiagnosticsSnapshot,
  createSupportTicket,
  listMyBetaFeedback,
  listMySupportTickets,
  submitBetaFeedback,
  type BetaFeedbackArea,
  type BetaFeedbackRecord,
  type PlaybackIssueKind,
  type SupportSeverity,
  type SupportTicketRecord,
  type SupportTicketStatus,
} from '@/src/services/supportAndLabsService';
import {
  APP_VERSION_NAME,
  CURRENT_CLIENT_VERSION_CODE,
  DEFAULT_APP_UPDATE_CONFIG,
  subscribeAppUpdateConfig,
  type AppUpdateConfig,
} from '@/src/services/updateService';

export type ExtendedSettingsCategory =
  | 'language-region'
  | 'notification-delivery'
  | 'labs'
  | 'support';

interface ExtendedSettingsSectionProps {
  category: ExtendedSettingsCategory;
}

const COUNTRY_OPTIONS: Array<{ value: PreferredCountryOption; label: string }> = [
  { value: 'all', label: 'All Regions (Global)' },
  { value: 'JP', label: 'Japan (JP)' },
  { value: 'IN', label: 'India (IN)' },
  { value: 'US', label: 'United States (US)' },
  { value: 'GB', label: 'United Kingdom (GB)' },
  { value: 'KR', label: 'South Korea (KR)' },
  { value: 'CN', label: 'China (CN)' },
];

const DATE_FORMAT_OPTIONS: DateFormatOption[] = [
  'auto',
  'DD/MM/YYYY',
  'MM/DD/YYYY',
  'YYYY-MM-DD',
  'DD MMM YYYY',
];

const TIME_FORMAT_OPTIONS: Array<{ value: TimeFormatOption; label: string }> = [
  { value: 'auto', label: 'Automatic (Device / Locale)' },
  { value: '12h', label: '12-hour (AM / PM)' },
  { value: '24h', label: '24-hour (Military)' },
];

const REGIONAL_FILTER_OPTIONS: Array<{
  value: RegionalContentFilterOption;
  title: string;
  description: string;
}> = [
  {
    value: 'global',
    title: 'Global Catalog',
    description: 'Show all titles in their default global order without country boosting.',
  },
  {
    value: 'prioritize',
    title: 'Prioritize Preferred Region',
    description: 'Keep every title visible, moving matches for your country higher in Movies.',
  },
  {
    value: 'strict',
    title: 'Filter to Preferred Region',
    description: 'Show only matching regional titles in Movies when available in that section.',
  },
];

const GlassToggleRow: React.FC<{
  title: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}> = ({ title, description, checked, disabled, onChange }) => (
  <div className="flex items-start justify-between gap-4 py-3.5 first:pt-1 last:pb-1">
    <div className="min-w-0 flex-1">
      <p className="text-sm font-semibold text-slate-900 dark:text-white">{title}</p>
      <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
        {description}
      </p>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative mt-0.5 inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 disabled:opacity-50 ${
        checked
          ? 'border-red-500/70 bg-red-600'
          : 'border-slate-300 bg-slate-200 dark:border-white/15 dark:bg-white/10'
      }`}
    >
      <span
        className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  </div>
);

function statusChipClass(status: SupportTicketStatus): string {
  switch (status) {
    case 'resolved':
      return 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
    case 'in_progress':
      return 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300';
    case 'closed':
      return 'border-slate-400/40 bg-slate-500/15 text-slate-700 dark:text-slate-300';
    case 'open':
    default:
      return 'border-red-500/40 bg-red-500/15 text-red-700 dark:text-red-300';
  }
}

export const ExtendedSettingsSection: React.FC<ExtendedSettingsSectionProps> = ({ category }) => {
  const { user, preferences, openAuthModal } = useAuth();
  const { notifications, isQuietHoursActive } = useNotifications();
  const { formatDate, formatTime, formatDateTime } = useAppLocale();

  const [settings, setSettings] = useState<AdvancedSettingsState>(() => getAdvancedSettings());
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [savingPatch, setSavingPatch] = useState(false);

  // Notification Delivery State
  const [notifPermission, setNotifPermission] = useState<
    'granted' | 'denied' | 'prompt' | 'unsupported'
  >('prompt');
  const [fcmTokens, setFcmTokens] = useState<RegisteredFcmTokenInfo[]>([]);
  const [serverStatus, setServerStatus] = useState<ServerPushStatus | null>(null);
  const [notifLoading, setNotifLoading] = useState(false);
  const [requestingPerm, setRequestingPerm] = useState(false);
  const [testingPush, setTestingPush] = useState(false);
  const [testOutcome, setTestOutcome] = useState<string | null>(null);
  const [diagnostics, setDiagnostics] = useState<NotificationDiagnosticItem[]>([]);
  const [runningDiag, setRunningDiag] = useState(false);

  // Labs State
  const [updateConfig, setUpdateConfig] = useState<AppUpdateConfig>(DEFAULT_APP_UPDATE_CONFIG);
  const [betaArea, setBetaArea] = useState<BetaFeedbackArea>('player');
  const [betaRating, setBetaRating] = useState(5);
  const [betaMessage, setBetaMessage] = useState('');
  const [betaSubmitting, setBetaSubmitting] = useState(false);
  const [myFeedback, setMyFeedback] = useState<BetaFeedbackRecord[]>([]);
  const [loadingFeedback, setLoadingFeedback] = useState(false);

  // Support State
  const [supportTab, setSupportTab] = useState<'ticket' | 'bug' | 'playback' | 'responses' | 'faq'>(
    'ticket'
  );
  const [ticketCategory, setTicketCategory] = useState('Account & Profiles');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');
  const [bugSeverity, setBugSeverity] = useState<SupportSeverity>('medium');
  const [bugSubject, setBugSubject] = useState('');
  const [bugMessage, setBugMessage] = useState('');
  const [bugSteps, setBugSteps] = useState('');
  const [bugIncludeDiag, setBugIncludeDiag] = useState(true);
  const [playContentType, setPlayContentType] = useState<'anime' | 'movie' | 'series'>('anime');
  const [playContentId, setPlayContentId] = useState('');
  const [playContentTitle, setPlayContentTitle] = useState('');
  const [playEpisodeNum, setPlayEpisodeNum] = useState('');
  const [playServerName, setPlayServerName] = useState('');
  const [playIssueKind, setPlayIssueKind] = useState<PlaybackIssueKind>('buffering');
  const [playMessage, setPlayMessage] = useState('');
  const [playIncludeDiag, setPlayIncludeDiag] = useState(true);
  const [submittingTicket, setSubmittingTicket] = useState(false);
  const [myTickets, setMyTickets] = useState<SupportTicketRecord[]>([]);
  const [loadingTickets, setLoadingTickets] = useState(false);
  const [faqQuery, setFaqQuery] = useState('');
  const [openFaqId, setOpenFaqId] = useState<string | null>(CINEFLIX_FAQ_ITEMS[0]?.id || null);

  useEffect(() => {
    const sync = () => setSettings(getAdvancedSettings());
    window.addEventListener(ADVANCED_SETTINGS_EVENT, sync);
    return () => window.removeEventListener(ADVANCED_SETTINGS_EVENT, sync);
  }, []);

  const flashNotice = useCallback((kind: 'ok' | 'error', text: string) => {
    setNotice({ kind, text });
    window.setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }, []);

  const applyPatch = useCallback(
    async (
      patch: {
        locale?: Partial<LocaleSettings>;
        labs?: Partial<LabsSettings>;
        content?: Partial<AdvancedSettingsState['content']>;
      },
      successMsg: string
    ) => {
      setSavingPatch(true);
      try {
        const res = await updateAdvancedSettings(patch, user?.uid);
        setSettings(res.settings);
        flashNotice(
          'ok',
          user
            ? res.cloudSynced
              ? `${successMsg} Synced to your account.`
              : `${successMsg} Saved on this device (cloud sync offline).`
            : `${successMsg} Saved on this device.`
        );
      } catch (err) {
        flashNotice('error', err instanceof Error ? err.message : 'Unable to save setting.');
      } finally {
        setSavingPatch(false);
      }
    },
    [user, flashNotice]
  );

  // Load real notification delivery status
  const enabledCategoriesCount = useMemo(
    () =>
      ALL_NOTIFICATION_CATEGORIES.filter((c) => preferences.notificationPreferences?.[c] ?? true)
        .length,
    [preferences.notificationPreferences]
  );

  const loadNotificationDelivery = useCallback(async () => {
    setNotifLoading(true);
    try {
      const perm = await getUnifiedNotificationPermission();
      setNotifPermission(perm);
      if (user) {
        const [tokens, status] = await Promise.all([
          fetchUserRegisteredFcmTokens(user.uid),
          fetchServerPushStatus(),
        ]);
        setFcmTokens(tokens);
        setServerStatus(status);
      } else {
        setFcmTokens([]);
        setServerStatus(null);
      }
    } finally {
      setNotifLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (category === 'notification-delivery') {
      void loadNotificationDelivery();
    }
  }, [category, loadNotificationDelivery]);

  // Subscribe to Early Access / App Update config for Labs
  useEffect(() => {
    if (category !== 'labs') return;
    const unsub = subscribeAppUpdateConfig(
      (cfg) => setUpdateConfig(cfg),
      () => setUpdateConfig(DEFAULT_APP_UPDATE_CONFIG)
    );
    return () => unsub();
  }, [category]);

  const loadMyBetaFeedback = useCallback(async () => {
    if (!user) {
      setMyFeedback([]);
      return;
    }
    setLoadingFeedback(true);
    try {
      setMyFeedback(await listMyBetaFeedback(user.uid));
    } catch (err) {
      flashNotice('error', err instanceof Error ? err.message : 'Unable to load beta feedback.');
    } finally {
      setLoadingFeedback(false);
    }
  }, [user, flashNotice]);

  useEffect(() => {
    if (category === 'labs') {
      void loadMyBetaFeedback();
    }
  }, [category, loadMyBetaFeedback]);

  const loadMyTickets = useCallback(async () => {
    if (!user) {
      setMyTickets([]);
      return;
    }
    setLoadingTickets(true);
    try {
      setMyTickets(await listMySupportTickets(user.uid));
    } catch (err) {
      flashNotice('error', err instanceof Error ? err.message : 'Unable to load support tickets.');
    } finally {
      setLoadingTickets(false);
    }
  }, [user, flashNotice]);

  useEffect(() => {
    if (category === 'support') {
      void loadMyTickets();
    }
  }, [category, loadMyTickets]);

  const sampleDate = useMemo(() => new Date(2026, 11, 29, 20, 45), []);
  const latestDiag = useMemo(() => getLatestPlayerDiagnostics(), [category]);
  const filteredFaqs = useMemo(() => {
    const q = faqQuery.trim().toLowerCase();
    if (!q) return CINEFLIX_FAQ_ITEMS;
    return CINEFLIX_FAQ_ITEMS.filter(
      (f) =>
        f.question.toLowerCase().includes(q) ||
        f.answer.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q)
    );
  }, [faqQuery]);

  const handleRequestPermission = async () => {
    setRequestingPerm(true);
    try {
      const next = await requestUnifiedNotificationPermission();
      setNotifPermission(next);
      flashNotice(
        next === 'granted' ? 'ok' : 'error',
        next === 'granted'
          ? 'Notification permission granted on this device.'
          : next === 'denied'
            ? 'Notification permission is blocked. Enable it in browser or Android settings.'
            : 'Notification permission is not supported or was dismissed.'
      );
      await loadNotificationDelivery();
    } finally {
      setRequestingPerm(false);
    }
  };

  const handleTestNotification = async () => {
    if (!user) {
      openAuthModal();
      return;
    }
    setTestingPush(true);
    setTestOutcome(null);
    try {
      const outcome = await sendRealSelfTestNotification(user.uid);
      setTestOutcome(outcome.summary);
      flashNotice('ok', 'Real test notification triggered.');
      await loadNotificationDelivery();
    } catch (err) {
      flashNotice('error', err instanceof Error ? err.message : 'Test notification failed.');
    } finally {
      setTestingPush(false);
    }
  };

  const handleRunDiagnostics = async () => {
    setRunningDiag(true);
    try {
      const result = await runNotificationDiagnostics({
        uid: user?.uid || null,
        quietHoursActive: isQuietHoursActive,
        enabledCategoriesCount,
        totalCategoriesCount: ALL_NOTIFICATION_CATEGORIES.length,
      });
      setDiagnostics(result);
    } finally {
      setRunningDiag(false);
    }
  };

  const handleSubmitBetaFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      openAuthModal();
      return;
    }
    setBetaSubmitting(true);
    try {
      const enabledFlags: string[] = [];
      if (settings.labs.playerStatsHud) enabledFlags.push('playerStatsHud');
      if (settings.labs.playerExtendedSkip) enabledFlags.push('playerExtendedSkip');
      if (settings.labs.playerLowLatency) enabledFlags.push('playerLowLatency');
      if (settings.labs.uiCompactCards) enabledFlags.push('uiCompactCards');
      if (settings.labs.uiAmbientGlow) enabledFlags.push('uiAmbientGlow');
      await submitBetaFeedback({
        uid: user.uid,
        userEmail: user.email,
        userName: preferences.displayName,
        area: betaArea,
        rating: betaRating,
        message: betaMessage,
        betaEnrolled: settings.labs.betaEnrolled,
        enabledFlags,
      });
      setBetaMessage('');
      flashNotice('ok', 'Beta feedback submitted to Firestore.');
      await loadMyBetaFeedback();
    } catch (err) {
      flashNotice('error', err instanceof Error ? err.message : 'Unable to send beta feedback.');
    } finally {
      setBetaSubmitting(false);
    }
  };

  const handleSubmitGeneralTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      openAuthModal();
      return;
    }
    setSubmittingTicket(true);
    try {
      await createSupportTicket({
        uid: user.uid,
        userEmail: user.email,
        userName: preferences.displayName,
        type: 'general',
        category: ticketCategory,
        subject: ticketSubject,
        message: ticketMessage,
      });
      setTicketSubject('');
      setTicketMessage('');
      flashNotice('ok', 'Support ticket submitted.');
      await loadMyTickets();
      setSupportTab('responses');
    } catch (err) {
      flashNotice('error', err instanceof Error ? err.message : 'Failed to submit ticket.');
    } finally {
      setSubmittingTicket(false);
    }
  };

  const handleSubmitBugReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      openAuthModal();
      return;
    }
    setSubmittingTicket(true);
    try {
      await createSupportTicket({
        uid: user.uid,
        userEmail: user.email,
        userName: preferences.displayName,
        type: 'bug',
        category: 'App Bug',
        severity: bugSeverity,
        subject: bugSubject,
        message: bugMessage,
        stepsToReproduce: bugSteps,
        diagnostics: bugIncludeDiag ? buildOptionalDiagnosticsSnapshot(false) : undefined,
      });
      setBugSubject('');
      setBugMessage('');
      setBugSteps('');
      flashNotice('ok', 'Bug report submitted.');
      await loadMyTickets();
      setSupportTab('responses');
    } catch (err) {
      flashNotice('error', err instanceof Error ? err.message : 'Failed to submit bug report.');
    } finally {
      setSubmittingTicket(false);
    }
  };

  const handleSubmitPlaybackReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      openAuthModal();
      return;
    }
    setSubmittingTicket(true);
    try {
      const epNum = playEpisodeNum.trim() ? Number(playEpisodeNum.trim()) : undefined;
      const computedSubject = playContentTitle.trim()
        ? `Playback: ${playContentTitle.trim()} (${playIssueKind.replace('_', ' ')})`
        : `Playback Issue (${playIssueKind.replace('_', ' ')})`;
      await createSupportTicket({
        uid: user.uid,
        userEmail: user.email,
        userName: preferences.displayName,
        type: 'playback',
        category: 'Playback Issue',
        severity: 'high',
        subject: computedSubject,
        message: playMessage,
        contentType: playContentType,
        contentId: playContentId.trim() || undefined,
        contentTitle: playContentTitle.trim() || undefined,
        serverName: playServerName.trim() || undefined,
        episodeNumber: epNum && Number.isFinite(epNum) ? epNum : undefined,
        issueKind: playIssueKind,
        diagnostics: playIncludeDiag ? buildOptionalDiagnosticsSnapshot(true) : undefined,
      });
      setPlayContentId('');
      setPlayContentTitle('');
      setPlayEpisodeNum('');
      setPlayServerName('');
      setPlayMessage('');
      flashNotice('ok', 'Playback issue report submitted.');
      await loadMyTickets();
      setSupportTab('responses');
    } catch (err) {
      flashNotice(
        'error',
        err instanceof Error ? err.message : 'Failed to submit playback report.'
      );
    } finally {
      setSubmittingTicket(false);
    }
  };

  return (
    <div className="space-y-5">
      {notice && (
        <div
          role="status"
          className={`flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-xs font-semibold ${
            notice.kind === 'ok'
              ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
              : 'border-red-500/40 bg-red-500/12 text-red-700 dark:text-red-300'
          }`}
        >
          {notice.kind === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* =================================================================
          1. LANGUAGE & REGION
          ================================================================= */}
      {category === 'language-region' && (
        <div className="space-y-5">
          {/* App Language */}
          <section className="kuro-liquid-glass rounded-[26px] p-5 space-y-4">
            <div className="flex items-start gap-3">
              <Globe className="mt-0.5 h-5 w-5 shrink-0 text-red-600 dark:text-red-400" />
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  App Language
                </h2>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                  Immediately updates navigation tabs, settings labels, and date locale formatting.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {APP_LANGUAGE_META.map((lang) => {
                const active = settings.locale.appLanguage === lang.code;
                return (
                  <button
                    key={lang.code}
                    type="button"
                    disabled={savingPatch}
                    onClick={() =>
                      applyPatch(
                        { locale: { appLanguage: lang.code as AppLanguageOption } },
                        `Language set to ${lang.label}.`
                      )
                    }
                    className={`flex min-h-[54px] items-center justify-between rounded-2xl px-4 py-3 text-left transition-all ${
                      active ? 'kuro-btn-active' : 'kuro-btn-glass'
                    }`}
                  >
                    <div>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        {lang.nativeLabel}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">{lang.label}</p>
                    </div>
                    {active && <CheckCircle2 className="h-4 w-4 shrink-0 text-red-500" />}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Date & Time Format */}
          <section className="kuro-liquid-glass rounded-[26px] p-5 space-y-5">
            <div className="flex items-start gap-3">
              <Clock className="mt-0.5 h-5 w-5 shrink-0 text-red-600 dark:text-red-400" />
              <div className="min-w-0 flex-1">
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Date &amp; Time Format
                </h2>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                  Applied across Notifications, Schedule, Support responses, and timestamps.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-slate-100/80 px-3 py-1.5 text-right font-mono text-[11px] font-semibold text-slate-800 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-200 tabular-nums shrink-0">
                {formatDate(sampleDate)} · {formatTime(sampleDate)}
              </div>
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Date Format
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {DATE_FORMAT_OPTIONS.map((fmt) => {
                  const active = settings.locale.dateFormat === fmt;
                  return (
                    <button
                      key={fmt}
                      type="button"
                      disabled={savingPatch}
                      onClick={() =>
                        applyPatch({ locale: { dateFormat: fmt } }, `Date format set to ${fmt}.`)
                      }
                      className={`flex min-h-[48px] items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-left ${
                        active ? 'kuro-btn-active' : 'kuro-btn-glass'
                      }`}
                    >
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        {fmt === 'auto' ? 'Automatic' : fmt}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {formatAppDate(sampleDate, fmt, settings.locale.appLanguage)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Time Format
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {TIME_FORMAT_OPTIONS.map((opt) => {
                  const active = settings.locale.timeFormat === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={savingPatch}
                      onClick={() =>
                        applyPatch(
                          { locale: { timeFormat: opt.value } },
                          `Time format set to ${opt.value}.`
                        )
                      }
                      className={`flex min-h-[48px] flex-col items-start justify-center rounded-2xl px-3.5 py-2.5 text-left ${
                        active ? 'kuro-btn-active' : 'kuro-btn-glass'
                      }`}
                    >
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        {opt.label}
                      </span>
                      <span className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {formatAppTime(sampleDate, opt.value, settings.locale.appLanguage)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Preferred Country (Single source of truth: content.preferredContentCountry) */}
          <section className="kuro-liquid-glass rounded-[26px] p-5 space-y-4">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Preferred Country
              </h2>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                Shared directly with Content Preferences so you never have conflicting country
                selections.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {COUNTRY_OPTIONS.map((c) => {
                const active = settings.content.preferredContentCountry === c.value;
                return (
                  <button
                    key={c.value}
                    type="button"
                    disabled={savingPatch}
                    onClick={() =>
                      applyPatch(
                        { content: { preferredContentCountry: c.value } },
                        `Preferred country set to ${c.label}.`
                      )
                    }
                    className={`min-h-[44px] rounded-2xl px-3 py-2 text-xs font-semibold transition-all ${
                      active ? 'kuro-btn-active' : 'kuro-btn-glass'
                    }`}
                  >
                    {c.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Regional Content Preferences */}
          <section className="kuro-liquid-glass rounded-[26px] p-5 space-y-4">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Regional Content Preferences
              </h2>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                Controls how your preferred country shapes Movies catalog ordering and filtering.
              </p>
            </div>
            <div className="space-y-2.5">
              {REGIONAL_FILTER_OPTIONS.map((opt) => {
                const active = settings.locale.regionalContentFilter === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={savingPatch}
                    onClick={() =>
                      applyPatch(
                        { locale: { regionalContentFilter: opt.value } },
                        `Regional filter set to ${opt.title}.`
                      )
                    }
                    className={`flex w-full items-start justify-between gap-3 rounded-2xl p-4 text-left transition-all ${
                      active ? 'kuro-btn-active' : 'kuro-btn-glass'
                    }`}
                  >
                    <div>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        {opt.title}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                        {opt.description}
                      </p>
                    </div>
                    {active && <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />}
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* =================================================================
          2. NOTIFICATION DELIVERY
          ================================================================= */}
      {category === 'notification-delivery' && (
        <div className="space-y-5">
          {/* Status Overview Cards */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Permission Status */}
            <section className="kuro-liquid-glass rounded-[26px] p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  {notifPermission === 'granted' ? (
                    <Bell className="h-5 w-5 text-emerald-500" />
                  ) : (
                    <BellOff className="h-5 w-5 text-amber-500" />
                  )}
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    Notification Permission
                  </h2>
                </div>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide ${
                    notifPermission === 'granted'
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : notifPermission === 'denied'
                        ? 'border-red-500/40 bg-red-500/15 text-red-700 dark:text-red-300'
                        : 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  }`}
                >
                  {notifPermission}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {notifPermission === 'granted'
                  ? 'Device or browser permission is enabled. New alerts can appear immediately.'
                  : notifPermission === 'denied'
                    ? 'Blocked in system/browser settings. Re-enable CINEFLIX notifications manually.'
                    : notifPermission === 'prompt'
                      ? 'Not yet requested on this device. Tap below to enable alerts.'
                      : 'Native push is unsupported here; your in-app Smart Inbox still updates normally.'}
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {notifPermission === 'prompt' && (
                  <button
                    type="button"
                    disabled={requestingPerm}
                    onClick={handleRequestPermission}
                    className="kuro-crimson-cta inline-flex min-h-[40px] items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold"
                  >
                    {requestingPerm ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Bell className="h-3.5 w-3.5" />
                    )}
                    <span>Enable Notifications</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={notifLoading}
                  onClick={loadNotificationDelivery}
                  className="kuro-btn-glass inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${notifLoading ? 'animate-spin' : ''}`} />
                  <span>Refresh Status</span>
                </button>
              </div>
            </section>

            {/* Push Delivery Status */}
            <section className="kuro-liquid-glass rounded-[26px] p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <Smartphone className="h-5 w-5 text-red-500" />
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    Push Notification Status
                  </h2>
                </div>
                <span className="font-mono text-xs font-bold text-slate-700 dark:text-slate-300 tabular-nums">
                  {fcmTokens.filter((t) => t.enabled).length} token(s)
                </span>
              </div>
              {!user ? (
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Sign in to inspect your registered FCM device tokens and server push readiness.
                </p>
              ) : (
                <div className="space-y-2 text-xs">
                  <p className="text-slate-700 dark:text-slate-300">
                    <span className="font-semibold">Backend FCM: </span>
                    {serverStatus === null
                      ? notifLoading
                        ? 'Checking...'
                        : 'Not checked yet'
                      : serverStatus.fcmServerConfigured
                        ? 'Configured & Ready'
                        : serverStatus.reachable
                          ? 'Credentials Not Configured'
                          : 'Unreachable'}
                  </p>
                  {serverStatus?.reason && (
                    <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                      {serverStatus.reason}
                    </p>
                  )}
                  {fcmTokens.length > 0 && (
                    <div className="mt-2 space-y-1.5 rounded-2xl border border-slate-200/70 bg-slate-50/70 p-2.5 dark:border-white/[0.08] dark:bg-white/[0.03]">
                      {fcmTokens.slice(0, 4).map((tok) => (
                        <div
                          key={tok.id}
                          className="flex items-center justify-between gap-2 font-mono text-[11px] tabular-nums"
                        >
                          <span className="uppercase text-slate-700 dark:text-slate-200">
                            {tok.platform} · {tok.tokenPreview}
                          </span>
                          <span
                            className={
                              tok.enabled
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-slate-400'
                            }
                          >
                            {tok.enabled ? 'ACTIVE' : 'OFF'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>

          {/* Test Notification */}
          <section className="kuro-liquid-glass rounded-[26px] p-5 space-y-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Send Test Notification
                </h2>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                  Writes a real notification to your Smart Inbox, shows a browser alert when
                  permitted, and attempts FCM push to your own registered device tokens.
                </p>
              </div>
              <button
                type="button"
                disabled={testingPush}
                onClick={handleTestNotification}
                className="kuro-crimson-cta inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-full px-5 py-2 text-xs font-bold"
              >
                {testingPush ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                <span>{user ? 'Send Test Notification' : 'Sign In to Test'}</span>
              </button>
            </div>
            {testOutcome && (
              <div className="rounded-2xl border border-slate-200/80 bg-slate-100/80 px-4 py-2.5 text-xs text-slate-700 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200">
                {testOutcome}
              </div>
            )}
          </section>

          {/* Device Notification Troubleshooting */}
          <section className="kuro-liquid-glass rounded-[26px] p-5 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5">
                <Wrench className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    Device Notification Troubleshooting
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                    Runs live checks across connectivity, OS permission, categories, Quiet Hours,
                    FCM tokens, and server configuration.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={runningDiag}
                onClick={handleRunDiagnostics}
                className="kuro-btn-glass inline-flex min-h-[40px] shrink-0 items-center justify-center gap-2 rounded-full px-4 py-2 text-xs font-semibold"
              >
                {runningDiag ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Activity className="h-3.5 w-3.5" />
                )}
                <span>Run Diagnostics</span>
              </button>
            </div>

            {diagnostics.length > 0 && (
              <div className="space-y-2">
                {diagnostics.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-start gap-3 rounded-2xl border border-slate-200/70 bg-slate-50/70 p-3.5 dark:border-white/[0.08] dark:bg-white/[0.03]"
                  >
                    {item.status === 'ok' ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                    ) : item.status === 'warn' ? (
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                    ) : (
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                        {item.label}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                        {item.detail}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Notification History */}
          <section className="kuro-liquid-glass rounded-[26px] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <History className="h-4.5 w-4.5 text-red-500" />
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Notification History
                </h2>
              </div>
              <Link
                to="/notifications"
                className="text-xs font-semibold text-red-600 hover:underline dark:text-red-400"
              >
                Open Smart Inbox
              </Link>
            </div>
            {notifications.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                No notification records found yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-200/70 dark:divide-white/[0.08]">
                {notifications.slice(0, 12).map((n) => (
                  <div key={n.id} className="flex items-start justify-between gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        {!n.read && (
                          <span className="h-2 w-2 shrink-0 rounded-full bg-red-500" />
                        )}
                        <p className="truncate text-xs font-bold text-slate-900 dark:text-white">
                          {n.title}
                        </p>
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-xs text-slate-600 dark:text-slate-400">
                        {n.message}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {formatDateTime(n.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* =================================================================
          3. CINEFLIX LABS
          ================================================================= */}
      {category === 'labs' && (
        <div className="space-y-5">
          {/* Experimental Player Features */}
          <section className="kuro-liquid-glass rounded-[26px] p-5 space-y-2">
            <div className="mb-2 flex items-start gap-2.5">
              <Play className="mt-0.5 h-5 w-5 shrink-0 text-red-500" />
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Experimental Player Features
                </h2>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                  Real playback engine toggles applied directly inside the CINEFLIX video player.
                </p>
              </div>
            </div>
            <div className="divide-y divide-slate-200/70 dark:divide-white/[0.08]">
              <GlassToggleRow
                title="Live Player Stats HUD"
                description="Overlays real stream type, resolution, buffer ahead, bandwidth, fragment latency, and dropped frames."
                checked={settings.labs.playerStatsHud}
                disabled={savingPatch}
                onChange={(v) =>
                  applyPatch({ labs: { playerStatsHud: v } }, 'Player Stats HUD updated.')
                }
              />
              <GlassToggleRow
                title="Extended Skip Controls (±15s)"
                description="Upgrades keyboard arrows, player buttons, and media session skip steps from 10s to 15s."
                checked={settings.labs.playerExtendedSkip}
                disabled={savingPatch}
                onChange={(v) =>
                  applyPatch({ labs: { playerExtendedSkip: v } }, 'Skip step updated.')
                }
              />
              <GlassToggleRow
                title="Low-Latency HLS Tuning"
                description="Enables lowLatencyMode and tighter buffer caps (12s) for faster channel switching on HLS streams."
                checked={settings.labs.playerLowLatency}
                disabled={savingPatch}
                onChange={(v) =>
                  applyPatch({ labs: { playerLowLatency: v } }, 'HLS latency tuning updated.')
                }
              />
            </div>
          </section>

          {/* New UI Features Preview */}
          <section className="kuro-liquid-glass rounded-[26px] p-5 space-y-3">
            <div className="flex items-start gap-2.5">
              <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-red-500" />
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  New UI Features Preview
                </h2>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                  Live CSS styling experiments applied across the CINEFLIX interface.
                </p>
              </div>
            </div>
            <div className="divide-y divide-slate-200/70 dark:divide-white/[0.08]">
              <GlassToggleRow
                title="Compact Glass Surfaces"
                description="Tightens spacing and corners on glass panels for higher information density."
                checked={settings.labs.uiCompactCards}
                disabled={savingPatch}
                onChange={(v) =>
                  applyPatch({ labs: { uiCompactCards: v } }, 'Compact UI preview updated.')
                }
              />
              <GlassToggleRow
                title="Ambient Red Edge Glow"
                description="Adds subtle cinematic crimson ambient edge lighting to primary glass cards."
                checked={settings.labs.uiAmbientGlow}
                disabled={savingPatch}
                onChange={(v) =>
                  applyPatch({ labs: { uiAmbientGlow: v } }, 'Ambient glow preview updated.')
                }
              />
            </div>
            <div className="kuro-liquid-glass mt-2 rounded-2xl border border-dashed border-red-500/35 p-4 text-xs text-slate-700 dark:text-slate-300">
              Live Preview Surface — Toggle Compact Glass or Ambient Red Edge Glow above to see the
              real CSS effect applied here and across Settings immediately.
            </div>
          </section>

          {/* Beta Enrollment + Early Access Updates */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <section className="kuro-liquid-glass rounded-[26px] p-5 space-y-3">
              <div className="flex items-center gap-2.5">
                <FlaskConical className="h-5 w-5 text-red-500" />
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Beta Feature Enrollment
                </h2>
              </div>
              <GlassToggleRow
                title="Enroll in CINEFLIX Beta"
                description="Opt your account into upcoming Labs experiments and tag your feedback as a beta tester."
                checked={settings.labs.betaEnrolled}
                disabled={savingPatch}
                onChange={(v) =>
                  applyPatch(
                    {
                      labs: {
                        betaEnrolled: v,
                        betaEnrolledAt: v ? Date.now() : null,
                      },
                    },
                    v ? 'Enrolled in CINEFLIX Beta.' : 'Opted out of Beta.'
                  )
                }
              />
              {settings.labs.betaEnrolled && settings.labs.betaEnrolledAt && (
                <p className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400 tabular-nums">
                  Enrolled since {formatDateTime(settings.labs.betaEnrolledAt)}
                </p>
              )}
            </section>

            <section className="kuro-liquid-glass rounded-[26px] p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Early Access Updates
                </h2>
                <span className="font-mono text-[11px] font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                  v{APP_VERSION_NAME} ({CURRENT_CLIENT_VERSION_CODE})
                </span>
              </div>
              {updateConfig.enabled && updateConfig.versionCode > CURRENT_CLIENT_VERSION_CODE ? (
                <div className="space-y-2 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-3.5 text-xs">
                  <p className="font-bold text-emerald-700 dark:text-emerald-300">
                    New build published: {updateConfig.latestVersion} ({updateConfig.versionCode})
                  </p>
                  <p className="text-slate-700 dark:text-slate-300">
                    {updateConfig.description || updateConfig.title}
                  </p>
                  {updateConfig.releaseNotes && (
                    <pre className="whitespace-pre-wrap font-sans text-[11px] text-slate-600 dark:text-slate-400">
                      {updateConfig.releaseNotes}
                    </pre>
                  )}
                </div>
              ) : (
                <div className="space-y-1.5 rounded-2xl border border-slate-200/70 bg-slate-50/70 p-3.5 text-xs dark:border-white/[0.08] dark:bg-white/[0.03]">
                  <p className="font-semibold text-slate-900 dark:text-white">
                    You are on the latest available build.
                  </p>
                  <p className="text-slate-600 dark:text-slate-400">
                    Latest published release in Firestore: {updateConfig.latestVersion} (code{' '}
                    {updateConfig.versionCode}).
                    {!updateConfig.enabled ? ' Rollout flag is currently disabled.' : ''}
                  </p>
                </div>
              )}
            </section>
          </div>

          {/* Send Beta Feedback */}
          <section className="kuro-liquid-glass rounded-[26px] p-5 space-y-4">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Send Beta Feedback
            </h2>
            <form onSubmit={handleSubmitBetaFeedback} className="space-y-3.5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Area
                  </span>
                  <select
                    value={betaArea}
                    onChange={(e) => setBetaArea(e.target.value as BetaFeedbackArea)}
                    className="kuro-liquid-input h-10 w-full rounded-xl px-3 text-xs"
                  >
                    <option value="player">Experimental Player</option>
                    <option value="ui_preview">UI Preview</option>
                    <option value="performance">Performance</option>
                    <option value="feature_idea">Feature Idea</option>
                    <option value="other">Other</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Rating (1–5)
                  </span>
                  <select
                    value={betaRating}
                    onChange={(e) => setBetaRating(Number(e.target.value))}
                    className="kuro-liquid-input h-10 w-full rounded-xl px-3 text-xs"
                  >
                    {[5, 4, 3, 2, 1].map((r) => (
                      <option key={r} value={r}>
                        {r} / 5
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <textarea
                rows={3}
                value={betaMessage}
                onChange={(e) => setBetaMessage(e.target.value)}
                placeholder="Share what worked well, glitches noticed, or ideas for upcoming builds..."
                className="kuro-liquid-input w-full rounded-2xl p-3 text-xs"
              />
              <button
                type="submit"
                disabled={betaSubmitting}
                className="kuro-crimson-cta inline-flex min-h-[42px] items-center gap-2 rounded-full px-5 py-2 text-xs font-bold"
              >
                {betaSubmitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                <span>{user ? 'Submit Feedback' : 'Sign In to Submit'}</span>
              </button>
            </form>

            {user && (
              <div className="space-y-2 border-t border-slate-200/70 pt-4 dark:border-white/[0.08]">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Your Submitted Feedback
                  </p>
                  {loadingFeedback && <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />}
                </div>
                {myFeedback.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No beta feedback submitted yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {myFeedback.map((fb) => (
                      <div
                        key={fb.id}
                        className="rounded-2xl border border-slate-200/70 bg-slate-50/70 p-3.5 text-xs dark:border-white/[0.08] dark:bg-white/[0.03]"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold uppercase text-slate-900 dark:text-white">
                            {fb.area.replace('_', ' ')} · {fb.rating}/5
                          </span>
                          <span className="rounded-full border border-slate-300/70 px-2 py-0.5 text-[10px] font-bold uppercase dark:border-white/15">
                            {fb.status}
                          </span>
                        </div>
                        <p className="mt-1.5 text-slate-700 dark:text-slate-300">{fb.message}</p>
                        {fb.adminNote && (
                          <p className="mt-2 rounded-xl bg-red-500/10 px-3 py-2 text-[11px] text-red-700 dark:text-red-300">
                            <span className="font-bold">Team Note: </span>
                            {fb.adminNote}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {/* =================================================================
          4. HELP & SUPPORT CENTER
          ================================================================= */}
      {category === 'support' && (
        <div className="space-y-5">
          {/* Sub-Navigation Pills */}
          <div className="flex gap-2 overflow-x-auto pb-1">
            {(
              [
                { id: 'ticket', label: 'Support Ticket', icon: MessageSquare },
                { id: 'bug', label: 'Report Bug', icon: Bug },
                { id: 'playback', label: 'Playback Issue', icon: ShieldAlert },
                { id: 'responses', label: `Responses (${myTickets.length})`, icon: Info },
                { id: 'faq', label: 'FAQ', icon: HelpCircle },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = supportTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSupportTab(tab.id)}
                  className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2 text-xs font-bold transition-all ${
                    active ? 'kuro-btn-active' : 'kuro-btn-glass'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {supportTab === 'ticket' && (
            <form
              onSubmit={handleSubmitGeneralTicket}
              className="kuro-liquid-glass rounded-[26px] p-5 space-y-4"
            >
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Submit Support Ticket
                </h2>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                  Saved directly to Firestore so admins can review and reply inside your ticket
                  history.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Category
                  </span>
                  <select
                    value={ticketCategory}
                    onChange={(e) => setTicketCategory(e.target.value)}
                    className="kuro-liquid-input h-10 w-full rounded-xl px-3 text-xs"
                  >
                    <option>Account &amp; Profiles</option>
                    <option>Watchlist &amp; Sync</option>
                    <option>Downloads</option>
                    <option>Notifications</option>
                    <option>Content Request</option>
                    <option>Other</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Subject
                  </span>
                  <input
                    type="text"
                    required
                    value={ticketSubject}
                    onChange={(e) => setTicketSubject(e.target.value)}
                    placeholder="Short summary of your request"
                    className="kuro-liquid-input h-10 w-full rounded-xl px-3 text-xs"
                  />
                </label>
              </div>
              <textarea
                rows={4}
                required
                value={ticketMessage}
                onChange={(e) => setTicketMessage(e.target.value)}
                placeholder="Describe how we can help..."
                className="kuro-liquid-input w-full rounded-2xl p-3 text-xs"
              />
              <button
                type="submit"
                disabled={submittingTicket}
                className="kuro-crimson-cta inline-flex min-h-[42px] items-center gap-2 rounded-full px-5 py-2 text-xs font-bold"
              >
                {submittingTicket ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                <span>{user ? 'Submit Ticket' : 'Sign In to Submit'}</span>
              </button>
            </form>
          )}

          {supportTab === 'bug' && (
            <form
              onSubmit={handleSubmitBugReport}
              className="kuro-liquid-glass rounded-[26px] p-5 space-y-4"
            >
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Report App Bugs
                </h2>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                  Includes app version v{APP_VERSION_NAME} and platform automatically.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Severity
                  </span>
                  <select
                    value={bugSeverity}
                    onChange={(e) => setBugSeverity(e.target.value as SupportSeverity)}
                    className="kuro-liquid-input h-10 w-full rounded-xl px-3 text-xs"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High (Crash / Blocker)</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Bug Title
                  </span>
                  <input
                    type="text"
                    required
                    value={bugSubject}
                    onChange={(e) => setBugSubject(e.target.value)}
                    placeholder="Where did the issue happen?"
                    className="kuro-liquid-input h-10 w-full rounded-xl px-3 text-xs"
                  />
                </label>
              </div>
              <textarea
                rows={3}
                required
                value={bugMessage}
                onChange={(e) => setBugMessage(e.target.value)}
                placeholder="What went wrong?"
                className="kuro-liquid-input w-full rounded-2xl p-3 text-xs"
              />
              <textarea
                rows={2}
                value={bugSteps}
                onChange={(e) => setBugSteps(e.target.value)}
                placeholder="Steps to reproduce (optional)"
                className="kuro-liquid-input w-full rounded-2xl p-3 text-xs"
              />
              <GlassToggleRow
                title="Attach Device Diagnostics Snapshot"
                description="Shares viewport size, network type, route, and app version only."
                checked={bugIncludeDiag}
                onChange={setBugIncludeDiag}
              />
              <button
                type="submit"
                disabled={submittingTicket}
                className="kuro-crimson-cta inline-flex min-h-[42px] items-center gap-2 rounded-full px-5 py-2 text-xs font-bold"
              >
                {submittingTicket ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Bug className="h-4 w-4" />
                )}
                <span>{user ? 'Send Bug Report' : 'Sign In to Report'}</span>
              </button>
            </form>
          )}

          {supportTab === 'playback' && (
            <form
              onSubmit={handleSubmitPlaybackReport}
              className="kuro-liquid-glass rounded-[26px] p-5 space-y-4"
            >
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Report Playback Issues
                </h2>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                  Help us fix broken streams, buffering, missing audio, or subtitle mismatches.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Content Type
                  </span>
                  <select
                    value={playContentType}
                    onChange={(e) =>
                      setPlayContentType(e.target.value as 'anime' | 'movie' | 'series')
                    }
                    className="kuro-liquid-input h-10 w-full rounded-xl px-3 text-xs"
                  >
                    <option value="anime">Anime</option>
                    <option value="movie">Movie</option>
                    <option value="series">Series</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Issue Type
                  </span>
                  <select
                    value={playIssueKind}
                    onChange={(e) => setPlayIssueKind(e.target.value as PlaybackIssueKind)}
                    className="kuro-liquid-input h-10 w-full rounded-xl px-3 text-xs"
                  >
                    <option value="buffering">Buffering / Stalling</option>
                    <option value="no_audio">No Audio / Wrong Language</option>
                    <option value="wrong_subtitles">Wrong / Missing Subtitles</option>
                    <option value="broken_link">Broken Stream / Error</option>
                    <option value="crash">Player Crash</option>
                    <option value="other">Other</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Episode # (optional)
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={playEpisodeNum}
                    onChange={(e) => setPlayEpisodeNum(e.target.value)}
                    placeholder="e.g. 5"
                    className="kuro-liquid-input h-10 w-full rounded-xl px-3 text-xs"
                  />
                </label>
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Title
                  </span>
                  <input
                    type="text"
                    required
                    value={playContentTitle}
                    onChange={(e) => setPlayContentTitle(e.target.value)}
                    placeholder="Movie, anime, or series name"
                    className="kuro-liquid-input h-10 w-full rounded-xl px-3 text-xs"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Server Name (optional)
                  </span>
                  <input
                    type="text"
                    value={playServerName}
                    onChange={(e) => setPlayServerName(e.target.value)}
                    placeholder="e.g. HD-1"
                    className="kuro-liquid-input h-10 w-full rounded-xl px-3 text-xs"
                  />
                </label>
              </div>
              <input
                type="text"
                value={playContentId}
                onChange={(e) => setPlayContentId(e.target.value)}
                placeholder="Content ID or URL slug (optional)"
                className="kuro-liquid-input h-10 w-full rounded-xl px-3 text-xs"
              />
              <textarea
                rows={3}
                required
                value={playMessage}
                onChange={(e) => setPlayMessage(e.target.value)}
                placeholder="Describe what happens when you press play..."
                className="kuro-liquid-input w-full rounded-2xl p-3 text-xs"
              />
              <GlassToggleRow
                title="Attach Latest Player Diagnostics"
                description={
                  latestDiag
                    ? `Available: ${latestDiag.streamType.toUpperCase()} · ${latestDiag.resolution || '—'} · ${latestDiag.stallCount} stall(s)`
                    : 'No active player snapshot yet; device network snapshot will still attach.'
                }
                checked={playIncludeDiag}
                onChange={setPlayIncludeDiag}
              />
              <button
                type="submit"
                disabled={submittingTicket}
                className="kuro-crimson-cta inline-flex min-h-[42px] items-center gap-2 rounded-full px-5 py-2 text-xs font-bold"
              >
                {submittingTicket ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                <span>{user ? 'Send Playback Report' : 'Sign In to Report'}</span>
              </button>
            </form>
          )}

          {supportTab === 'responses' && (
            <section className="kuro-liquid-glass rounded-[26px] p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Your Support Responses
                </h2>
                {user && (
                  <button
                    type="button"
                    disabled={loadingTickets}
                    onClick={loadMyTickets}
                    className="kuro-btn-glass inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${loadingTickets ? 'animate-spin' : ''}`} />
                    <span>Refresh</span>
                  </button>
                )}
              </div>
              {!user ? (
                <div className="space-y-3 py-6 text-center">
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Sign in to view your submitted support tickets and admin replies.
                  </p>
                  <button
                    type="button"
                    onClick={openAuthModal}
                    className="kuro-crimson-cta rounded-full px-5 py-2 text-xs font-bold"
                  >
                    Sign In
                  </button>
                </div>
              ) : myTickets.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  No tickets submitted yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {myTickets.map((tkt) => (
                    <div
                      key={tkt.id}
                      className="rounded-2xl border border-slate-200/70 bg-slate-50/70 p-4 space-y-2 dark:border-white/[0.08] dark:bg-white/[0.03]"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-slate-900 dark:text-white">
                            {tkt.subject}
                          </p>
                          <p className="font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {tkt.type.toUpperCase()} · {tkt.category} ·{' '}
                            {formatDateTime(tkt.createdAt)}
                          </p>
                        </div>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${statusChipClass(
                            tkt.status
                          )}`}
                        >
                          {tkt.status.replace('_', ' ')}
                        </span>
                      </div>
                      <p className="text-xs text-slate-700 dark:text-slate-300">{tkt.message}</p>
                      {tkt.adminResponse ? (
                        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs">
                          <p className="font-bold text-emerald-700 dark:text-emerald-300">
                            Support Reply
                            {tkt.respondedAt ? ` · ${formatDateTime(tkt.respondedAt)}` : ''}
                          </p>
                          <p className="mt-1 text-slate-800 dark:text-slate-100">
                            {tkt.adminResponse}
                          </p>
                        </div>
                      ) : (
                        <p className="text-[11px] italic text-slate-500 dark:text-slate-400">
                          Awaiting support team reply.
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {supportTab === 'faq' && (
            <section className="kuro-liquid-glass rounded-[26px] p-5 space-y-4">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={faqQuery}
                  onChange={(e) => setFaqQuery(e.target.value)}
                  placeholder="Search frequently asked questions..."
                  className="kuro-liquid-input h-10 w-full rounded-full pl-10 pr-4 text-xs"
                />
              </div>
              <div className="divide-y divide-slate-200/70 dark:divide-white/[0.08]">
                {filteredFaqs.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    No FAQ entries match your search.
                  </p>
                ) : (
                  filteredFaqs.map((faq) => {
                    const open = openFaqId === faq.id;
                    return (
                      <div key={faq.id} className="py-3">
                        <button
                          type="button"
                          onClick={() => setOpenFaqId(open ? null : faq.id)}
                          className="flex w-full items-center justify-between gap-3 text-left"
                        >
                          <div>
                            <p className="text-[10px] font-bold uppercase tracking-wider text-red-600 dark:text-red-400">
                              {faq.category}
                            </p>
                            <p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white">
                              {faq.question}
                            </p>
                          </div>
                          {open ? (
                            <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" />
                          ) : (
                            <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                          )}
                        </button>
                        {open && (
                          <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                            {faq.answer}
                          </p>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
