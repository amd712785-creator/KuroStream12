import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  Download,
  Eye,
  Gauge,
  Globe,
  HardDrive,
  Laptop,
  Loader2,
  LogOut,
  Monitor,
  Pencil,
  RefreshCw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  SlidersHorizontal,
  Sparkles,
  Subtitles,
  Trash2,
  Wifi,
  WifiOff,
  X,
  XCircle,
} from 'lucide-react';
import { useAuth } from '@/src/context/AuthContext';
import {
  ADVANCED_SETTINGS_EVENT,
  ANIME_CATEGORY_OPTIONS,
  DEFAULT_ADVANCED_SETTINGS,
  MOVIE_INDUSTRY_OPTIONS,
  PLAYER_DIAGNOSTICS_EVENT,
  SEARCH_HISTORY_EVENT,
  announceForScreenReader,
  clearStoredSearchHistory,
  getAdvancedSettings,
  getLatestPlayerDiagnostics,
  getSearchHistoryEntries,
  getSubtitleCssFontFamily,
  getSubtitleCssFontSize,
  hexToRgba,
  isHapticsSupported,
  triggerHaptic,
  updateAdvancedSettings,
  type AdvancedSettingsState,
  type LivePlayerDiagnostics,
  type PreferredCountryOption,
  type PreferredSubtitleLangOption,
  type RecommendationModeOption,
  type StartupPageOption,
  type SubtitleFontFamilyOption,
  type SubtitleFontSizeOption,
  type SubtitlePositionOption,
  type TextScaleOption,
} from '@/src/services/advancedSettingsService';
import {
  clearAllPlaybackActivity,
  deleteAccountAndData,
  exportPersonalDataJson,
  exportWatchlistJson,
} from '@/src/services/dataPrivacyService';
import {
  deleteDeviceSessionRecord,
  listUserDevices,
  renameDeviceSession,
  revokeAllOtherDevices,
  revokeDeviceSession,
  setDeviceTrusted,
  type DeviceSessionRecord,
} from '@/src/services/deviceSessionService';
import {
  getNetworkInformationObject,
  readNetworkConnectionSnapshot,
  readSessionDataUsage,
  runConnectionTroubleshooting,
  runLiveSpeedTest,
  type NetworkConnectionSnapshot,
  type SessionDataUsage,
  type SpeedTestResult,
  type TroubleshootingCheck,
} from '@/src/services/networkIntelligenceService';

export type AdvancedSettingsCategory =
  | 'privacy'
  | 'accessibility'
  | 'behavior'
  | 'devices'
  | 'subtitles'
  | 'content'
  | 'network';

const GENRE_OPTIONS = [
  'Action',
  'Adventure',
  'Comedy',
  'Drama',
  'Fantasy',
  'Horror',
  'Mystery',
  'Romance',
  'Sci-Fi',
  'Slice of Life',
  'Sports',
  'Supernatural',
  'Thriller',
];

const SUB_TEXT_COLORS = [
  { value: '#ffffff', label: 'White' },
  { value: '#fde047', label: 'Yellow' },
  { value: '#67e8f9', label: 'Cyan' },
  { value: '#86efac', label: 'Mint' },
  { value: '#fca5a5', label: 'Soft Red' },
];

const SUB_BG_COLORS = [
  { value: '#000000', label: 'Black' },
  { value: '#0f172a', label: 'Slate' },
  { value: '#3b0764', label: 'Plum' },
  { value: '#7f1d1d', label: 'Crimson' },
];

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatRelativeTime(ms: number): string {
  if (!ms) return 'Unknown';
  const diffSec = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.round(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return new Date(ms).toLocaleDateString();
}

const SwitchRow: React.FC<{
  title: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  badge?: string;
  onChange: (next: boolean) => void;
}> = ({ title, description, checked, disabled, badge, onChange }) => (
  <div className="flex items-start justify-between gap-4 py-3.5 first:pt-0 last:pb-0">
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-semibold text-slate-900 dark:text-white">{title}</p>
        {badge && (
          <span className="rounded-md border border-white/15 bg-white/[0.06] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-300">
            {badge}
          </span>
        )}
      </div>
      <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
        {description}
      </p>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={title}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative mt-0.5 inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
        checked
          ? 'border-red-400/70 bg-red-600'
          : 'border-slate-300 bg-slate-200 dark:border-white/20 dark:bg-white/[0.1]'
      } ${disabled ? 'cursor-not-allowed opacity-50' : ''}`}
    >
      <span
        className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  </div>
);

const FeedbackBanner: React.FC<{
  kind: 'success' | 'error' | 'info';
  message: string;
  onClose?: () => void;
}> = ({ kind, message, onClose }) => {
  const styles =
    kind === 'success'
      ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-200'
      : kind === 'error'
        ? 'border-rose-500/40 bg-rose-500/12 text-rose-700 dark:text-rose-200'
        : 'border-amber-500/35 bg-amber-500/12 text-amber-800 dark:text-amber-200';
  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-medium ${styles}`}
    >
      <div className="flex items-start gap-2.5">
        {kind === 'success' ? (
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
        ) : kind === 'error' ? (
          <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
        ) : (
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
        )}
        <span>{message}</span>
      </div>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Dismiss message"
          className="shrink-0 opacity-75 hover:opacity-100"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
};

export const AdvancedSettingsSection: React.FC<{
  category: AdvancedSettingsCategory;
}> = ({ category }) => {
  const {
    user,
    preferences,
    profiles,
    activeProfile,
    watchlist,
    favorites,
    history,
    updatePreferences,
    clearHistory,
    openAuthModal,
    signOut,
  } = useAuth();

  const [settings, setSettings] = useState<AdvancedSettingsState>(() => getAdvancedSettings());
  const [feedback, setFeedback] = useState<{
    kind: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Sync external updates
  useEffect(() => {
    const sync = () => setSettings(getAdvancedSettings());
    window.addEventListener(ADVANCED_SETTINGS_EVENT, sync);
    return () => window.removeEventListener(ADVANCED_SETTINGS_EVENT, sync);
  }, []);

  const showMsg = useCallback((kind: 'success' | 'error' | 'info', message: string) => {
    setFeedback({ kind, message });
    announceForScreenReader(message);
  }, []);

  const applyPatch = useCallback(
    async (
      patch: Parameters<typeof updateAdvancedSettings>[0],
      successLabel?: string
    ) => {
      try {
        const res = await updateAdvancedSettings(patch, user?.uid || null);
        setSettings(res.settings);
        if (successLabel) {
          showMsg(
            'success',
            user
              ? res.cloudSynced
                ? `${successLabel} (synced to cloud).`
                : `${successLabel} (saved locally; cloud sync pending).`
              : `${successLabel} (saved on this device).`
          );
        }
      } catch (err) {
        showMsg('error', err instanceof Error ? err.message : 'Unable to save setting.');
      }
    },
    [user, showMsg]
  );

  // --- Data & Privacy state ---
  const [searchCount, setSearchCount] = useState(() => getSearchHistoryEntries().length);
  const [confirmClearWatch, setConfirmClearWatch] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  useEffect(() => {
    const syncSearch = () => setSearchCount(getSearchHistoryEntries().length);
    window.addEventListener(SEARCH_HISTORY_EVENT, syncSearch);
    return () => window.removeEventListener(SEARCH_HISTORY_EVENT, syncSearch);
  }, []);

  // --- Devices state ---
  const [devices, setDevices] = useState<DeviceSessionRecord[]>([]);
  const [devicesLoading, setDevicesLoading] = useState(false);
  const [devicesError, setDevicesError] = useState<string | null>(null);
  const [editingDeviceId, setEditingDeviceId] = useState<string | null>(null);
  const [editingDeviceName, setEditingDeviceName] = useState('');
  const [confirmRevokeAll, setConfirmRevokeAll] = useState(false);

  const fetchDevices = useCallback(async () => {
    if (!user) {
      setDevices([]);
      return;
    }
    setDevicesLoading(true);
    setDevicesError(null);
    try {
      const list = await listUserDevices(user.uid);
      setDevices(list);
    } catch (err) {
      setDevicesError(err instanceof Error ? err.message : 'Failed to load active devices.');
    } finally {
      setDevicesLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (category === 'devices') {
      void fetchDevices();
    }
  }, [category, fetchDevices]);

  // --- Network state ---
  const [netSnapshot, setNetSnapshot] = useState<NetworkConnectionSnapshot>(() =>
    readNetworkConnectionSnapshot()
  );
  const [dataUsage, setDataUsage] = useState<SessionDataUsage>(() => readSessionDataUsage());
  const [playerDiag, setPlayerDiag] = useState<LivePlayerDiagnostics | null>(() =>
    getLatestPlayerDiagnostics()
  );
  const [speedTesting, setSpeedTesting] = useState(false);
  const [speedProgress, setSpeedProgress] = useState(0);
  const [speedStage, setSpeedStage] = useState('');
  const [speedResult, setSpeedResult] = useState<SpeedTestResult | null>(null);
  const [troubleshooting, setTroubleshooting] = useState<TroubleshootingCheck[] | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);

  useEffect(() => {
    if (category !== 'network') return;
    const refresh = () => {
      setNetSnapshot(readNetworkConnectionSnapshot());
      setDataUsage(readSessionDataUsage());
      setPlayerDiag(getLatestPlayerDiagnostics());
    };
    refresh();
    const conn = getNetworkInformationObject();
    conn?.addEventListener?.('change', refresh);
    window.addEventListener('online', refresh);
    window.addEventListener('offline', refresh);
    const onDiag = () => setPlayerDiag(getLatestPlayerDiagnostics());
    window.addEventListener(PLAYER_DIAGNOSTICS_EVENT, onDiag);
    const timer = window.setInterval(() => setDataUsage(readSessionDataUsage()), 3000);
    return () => {
      conn?.removeEventListener?.('change', refresh);
      window.removeEventListener('online', refresh);
      window.removeEventListener('offline', refresh);
      window.removeEventListener(PLAYER_DIAGNOSTICS_EVENT, onDiag);
      window.clearInterval(timer);
    };
  }, [category]);

  // ---------------------------------------------------------------------------
  // 1. DATA & PRIVACY
  // ---------------------------------------------------------------------------
  if (category === 'privacy') {
    const handleClearSearch = () => {
      const removed = clearStoredSearchHistory();
      setSearchCount(0);
      triggerHaptic(18);
      showMsg(
        'success',
        removed > 0
          ? `Cleared ${removed} saved search ${removed === 1 ? 'entry' : 'entries'}.`
          : 'Search history is already empty.'
      );
    };

    const handleClearWatchHistory = async () => {
      setBusyKey('clear-watch');
      try {
        await clearHistory();
        const extra = await clearAllPlaybackActivity(user?.uid || null);
        setConfirmClearWatch(false);
        showMsg(
          'success',
          user
            ? `Watch history cleared (${extra.historyDeleted} history & ${extra.watchLogsDeleted} playback log records removed).`
            : 'Local watch history cleared.'
        );
      } catch (err) {
        showMsg('error', err instanceof Error ? err.message : 'Unable to clear watch history.');
      } finally {
        setBusyKey(null);
      }
    };

    const handleExportWatchlist = () => {
      try {
        const count = exportWatchlistJson({
          watchlist,
          favorites,
          profileName: activeProfile.name,
        });
        showMsg('success', `Exported ${count} watchlist & favorite entries to JSON.`);
      } catch (err) {
        showMsg('error', err instanceof Error ? err.message : 'Failed to export watchlist.');
      }
    };

    const handleExportPersonalData = async () => {
      setBusyKey('export-all');
      try {
        const res = await exportPersonalDataJson({
          user,
          profileName: activeProfile.name,
          profiles,
          watchlist,
          favorites,
          history,
        });
        showMsg(
          'success',
          `Exported personal data archive (${formatBytes(res.sizeBytes)}) covering ${res.sections} sections.`
        );
      } catch (err) {
        showMsg('error', err instanceof Error ? err.message : 'Failed to export personal data.');
      } finally {
        setBusyKey(null);
      }
    };

    const handleDeleteAccount = async () => {
      if (!user) {
        openAuthModal();
        return;
      }
      if (deleteConfirmText.trim().toUpperCase() !== 'DELETE') {
        showMsg('error', 'Type DELETE in capital letters to confirm permanent account deletion.');
        return;
      }
      setBusyKey('delete-account');
      try {
        const res = await deleteAccountAndData(user, clearHistory);
        setShowDeleteModal(false);
        setDeleteConfirmText('');
        if (res.ok) {
          showMsg('success', res.message);
        } else if (res.requiresRecentLogin) {
          showMsg('info', res.message);
          await signOut();
        }
      } catch (err) {
        showMsg(
          'error',
          err instanceof Error ? err.message : 'Unable to delete account data right now.'
        );
      } finally {
        setBusyKey(null);
      }
    };

    return (
      <div className="space-y-5">
        <div className="flex items-center gap-2.5">
          <Shield className="h-5 w-5 text-red-500" />
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Data &amp; Privacy
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Manage real stored records, JSON exports, privacy switches, and account deletion.
            </p>
          </div>
        </div>

        {feedback && (
          <FeedbackBanner
            kind={feedback.kind}
            message={feedback.message}
            onClose={() => setFeedback(null)}
          />
        )}

        <section className="kuro-liquid-glass divide-y divide-slate-200/70 rounded-[26px] p-5 dark:divide-white/[0.08]">
          <SwitchRow
            title="Save Search History"
            description="Store recent searches locally so you can jump back to previous queries."
            checked={settings.privacy.saveSearchHistory}
            onChange={(val) => void applyPatch({ privacy: { saveSearchHistory: val } })}
          />
          <SwitchRow
            title="Track Playback Activity"
            description="Record watch progress, streaks, and watch logs in your account."
            checked={settings.privacy.trackPlaybackActivity}
            onChange={(val) => void applyPatch({ privacy: { trackPlaybackActivity: val } })}
          />
          <SwitchRow
            title="Private Presence Mode"
            description="Hide online presence heartbeats and visit pings from the live activity tracker."
            checked={settings.privacy.profilePrivate}
            onChange={(val) => void applyPatch({ privacy: { profilePrivate: val } })}
          />
          <SwitchRow
            title="Personalized Recommendations"
            description="Use your genres, watchlist, and favorites to rank Home recommendations."
            checked={settings.privacy.personalizedRecommendations}
            onChange={(val) =>
              void applyPatch({ privacy: { personalizedRecommendations: val } })
            }
          />
        </section>

        <section className="kuro-liquid-glass space-y-3 rounded-[26px] p-5">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Stored Data &amp; Exports
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={handleClearSearch}
              className="kuro-btn-glass flex min-h-[48px] items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left text-xs font-semibold text-slate-900 dark:text-white"
            >
              <span className="flex items-center gap-2.5">
                <Trash2 className="h-4 w-4 text-rose-400" />
                Clear Search History
              </span>
              <span className="tabular-nums text-slate-500 dark:text-slate-400">
                {searchCount} saved
              </span>
            </button>

            <button
              type="button"
              onClick={() => setConfirmClearWatch(true)}
              className="kuro-btn-glass flex min-h-[48px] items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left text-xs font-semibold text-slate-900 dark:text-white"
            >
              <span className="flex items-center gap-2.5">
                <Trash2 className="h-4 w-4 text-rose-400" />
                Clear Watch History
              </span>
              <span className="tabular-nums text-slate-500 dark:text-slate-400">
                {history.length} items
              </span>
            </button>

            <button
              type="button"
              onClick={handleExportWatchlist}
              className="kuro-btn-glass flex min-h-[48px] items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left text-xs font-semibold text-slate-900 dark:text-white"
            >
              <span className="flex items-center gap-2.5">
                <Download className="h-4 w-4 text-sky-400" />
                Export Watchlist (JSON)
              </span>
              <span className="tabular-nums text-slate-500 dark:text-slate-400">
                {watchlist.length + favorites.length} entries
              </span>
            </button>

            <button
              type="button"
              disabled={busyKey === 'export-all'}
              onClick={() => void handleExportPersonalData()}
              className="kuro-btn-glass flex min-h-[48px] items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left text-xs font-semibold text-slate-900 dark:text-white disabled:opacity-60"
            >
              <span className="flex items-center gap-2.5">
                {busyKey === 'export-all' ? (
                  <Loader2 className="h-4 w-4 animate-spin text-emerald-400" />
                ) : (
                  <Download className="h-4 w-4 text-emerald-400" />
                )}
                Export Personal Data
              </span>
              <span className="text-slate-500 dark:text-slate-400">JSON</span>
            </button>
          </div>

          {confirmClearWatch && (
            <div className="rounded-2xl border border-rose-500/35 bg-rose-500/10 p-4 space-y-3">
              <p className="text-xs font-medium text-rose-800 dark:text-rose-200">
                This permanently removes your Continue Watching history and cloud playback logs
                for this account.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busyKey === 'clear-watch'}
                  onClick={() => void handleClearWatchHistory()}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-full bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-500 disabled:opacity-60"
                >
                  {busyKey === 'clear-watch' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Confirm Clear History
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearWatch(false)}
                  className="kuro-btn-glass min-h-[40px] rounded-full px-4 py-2 text-xs font-semibold"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </section>

        <section className="rounded-[26px] border border-red-500/35 bg-red-500/[0.06] p-5 space-y-3">
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-500" />
            <div>
              <h3 className="text-sm font-bold text-red-700 dark:text-red-300">
                Account Data Deletion
              </h3>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                Permanently deletes your CINEFLIX profile, secondary profiles, watchlist, favorites,
                history, device sessions, notifications, settings, and Firebase login.
              </p>
            </div>
          </div>

          {!showDeleteModal ? (
            <button
              type="button"
              onClick={() => {
                if (!user) {
                  openAuthModal();
                  return;
                }
                setShowDeleteModal(true);
              }}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-red-500/50 bg-red-600/20 px-5 py-2 text-xs font-bold text-red-700 transition hover:bg-red-600 hover:text-white dark:text-red-200"
            >
              <Trash2 className="h-4 w-4" />
              Delete Account &amp; Data
            </button>
          ) : (
            <div className="rounded-2xl border border-red-500/45 bg-black/70 p-4 space-y-3">
              <p className="text-xs font-semibold text-white">
                Type <span className="font-mono text-red-400">DELETE</span> below to permanently
                erase your account ({user?.email || user?.uid}).
              </p>
              <input
                type="text"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder="Type DELETE"
                aria-label="Type DELETE to confirm account deletion"
                className="kuro-input-glass min-h-[44px] w-full rounded-xl px-3.5 text-sm font-mono uppercase tracking-wider"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busyKey === 'delete-account'}
                  onClick={() => void handleDeleteAccount()}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-red-600 px-5 py-2 text-xs font-bold text-white hover:bg-red-500 disabled:opacity-60"
                >
                  {busyKey === 'delete-account' && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  Permanently Delete Everything
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowDeleteModal(false);
                    setDeleteConfirmText('');
                  }}
                  className="kuro-btn-glass min-h-[42px] rounded-full px-4 py-2 text-xs font-semibold"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // 2. ACCESSIBILITY
  // ---------------------------------------------------------------------------
  if (category === 'accessibility') {
    const hapticsOk = isHapticsSupported();
    const textScales: Array<{ id: TextScaleOption; label: string }> = [
      { id: 'small', label: 'Small (90%)' },
      { id: 'default', label: 'Default (100%)' },
      { id: 'large', label: 'Large (112%)' },
      { id: 'xlarge', label: 'Extra Large (124%)' },
    ];

    return (
      <div className="space-y-5">
        <div className="flex items-center gap-2.5">
          <Eye className="h-5 w-5 text-red-500" />
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Accessibility
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              All changes apply immediately across the CINEFLIX interface.
            </p>
          </div>
        </div>

        {feedback && (
          <FeedbackBanner
            kind={feedback.kind}
            message={feedback.message}
            onClose={() => setFeedback(null)}
          />
        )}

        <section className="kuro-liquid-glass divide-y divide-slate-200/70 rounded-[26px] p-5 dark:divide-white/[0.08]">
          <SwitchRow
            title="Reduce Motion"
            description="Minimizes page transitions, shimmer animations, and smooth scrolling."
            checked={settings.accessibility.reduceMotion}
            onChange={(val) => void applyPatch({ accessibility: { reduceMotion: val } })}
          />
          <SwitchRow
            title="High Contrast Mode"
            description="Boosts contrast and strengthens glass borders for better readability."
            checked={settings.accessibility.highContrast}
            onChange={(val) => void applyPatch({ accessibility: { highContrast: val } })}
          />
          <SwitchRow
            title="Screen Reader Announcements"
            description="Publishes live ARIA status updates when settings or actions complete."
            checked={settings.accessibility.screenReaderEnhanced}
            onChange={(val) =>
              void applyPatch({ accessibility: { screenReaderEnhanced: val } })
            }
          />
          <SwitchRow
            title="Haptic Feedback"
            description={
              hapticsOk
                ? 'Triggers subtle tactile vibration on supported Android/mobile devices.'
                : 'Your current browser or desktop does not expose the Vibration API.'
            }
            badge={hapticsOk ? 'Supported' : 'Unsupported'}
            checked={settings.accessibility.hapticFeedback}
            disabled={!hapticsOk}
            onChange={(val) => {
              void applyPatch({ accessibility: { hapticFeedback: val } });
              if (val) triggerHaptic([12, 20, 12]);
            }}
          />
          <SwitchRow
            title="Larger Touch Targets"
            description="Enforces a 48px minimum height for buttons, selectors, and form controls."
            checked={settings.accessibility.largerTouchTargets}
            onChange={(val) => void applyPatch({ accessibility: { largerTouchTargets: val } })}
          />
          <SwitchRow
            title="Improved Focus Navigation"
            description="Shows high-visibility red focus rings for keyboard and TV D-pad navigation."
            checked={settings.accessibility.enhancedFocus}
            onChange={(val) => void applyPatch({ accessibility: { enhancedFocus: val } })}
          />
        </section>

        <section className="kuro-liquid-glass space-y-3 rounded-[26px] p-5">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Adjustable Text Size
            </h3>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              Scales base typography across cards, menus, and details pages.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {textScales.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => void applyPatch({ accessibility: { textScale: opt.id } })}
                className={`min-h-[44px] rounded-2xl px-3 py-2 text-xs font-semibold transition ${
                  settings.accessibility.textScale === opt.id
                    ? 'kuro-btn-active'
                    : 'kuro-btn-glass'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </section>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // 3. SMART APP BEHAVIOR
  // ---------------------------------------------------------------------------
  if (category === 'behavior') {
    const startupOptions: Array<{ id: StartupPageOption; label: string }> = [
      { id: '/', label: 'Home' },
      { id: '/anime', label: 'Anime Catalog' },
      { id: '/movie', label: 'Movies' },
      { id: '/tv-series', label: 'TV Series' },
      { id: '/schedule', label: 'Schedule' },
      { id: '/profile', label: 'Profile' },
    ];

    return (
      <div className="space-y-5">
        <div className="flex items-center gap-2.5">
          <Sparkles className="h-5 w-5 text-red-500" />
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Smart App Behavior
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Control startup routing, catalog filtering, background media controls, and exit guards.
            </p>
          </div>
        </div>

        {feedback && (
          <FeedbackBanner
            kind={feedback.kind}
            message={feedback.message}
            onClose={() => setFeedback(null)}
          />
        )}

        <section className="kuro-liquid-glass space-y-3 rounded-[26px] p-5">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Default Startup Page
            </h3>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              Opens automatically when launching CINEFLIX signed in.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {startupOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => void applyPatch({ behavior: { defaultStartupPage: opt.id } })}
                className={`min-h-[42px] rounded-2xl px-3 py-2 text-xs font-semibold ${
                  settings.behavior.defaultStartupPage === opt.id
                    ? 'kuro-btn-active'
                    : 'kuro-btn-glass'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </section>

        <section className="kuro-liquid-glass divide-y divide-slate-200/70 rounded-[26px] p-5 dark:divide-white/[0.08]">
          <SwitchRow
            title="Remember Last Opened Tab"
            description="Returns to the last main tab you visited before closing CINEFLIX."
            checked={settings.behavior.rememberLastTab}
            onChange={(val) => void applyPatch({ behavior: { rememberLastTab: val } })}
          />
          <SwitchRow
            title="Auto Resume Last Session"
            description="Jumps straight to your latest Continue Watching episode on launch."
            checked={settings.behavior.autoResumeLastSession}
            onChange={(val) => void applyPatch({ behavior: { autoResumeLastSession: val } })}
          />
          <SwitchRow
            title="Auto Refresh Home"
            description="Refreshes Home catalogs automatically every 15 minutes and when returning after 5+ minutes."
            checked={settings.behavior.autoRefreshHome}
            onChange={(val) => void applyPatch({ behavior: { autoRefreshHome: val } })}
          />
          <SwitchRow
            title="Hide Watched Content"
            description="Hides titles already in your Watch History across Home and Movies."
            checked={settings.behavior.hideWatchedContent}
            onChange={(val) => void applyPatch({ behavior: { hideWatchedContent: val } })}
          />
          <SwitchRow
            title="Hide Unavailable Content"
            description="Filters out catalog entries missing artwork or playable media links."
            checked={settings.behavior.hideUnavailableContent}
            onChange={(val) => void applyPatch({ behavior: { hideUnavailableContent: val } })}
          />
          <SwitchRow
            title="Background Playback Controls"
            description="Registers Media Session lock-screen metadata and playback controls. Actual background audio depends on Android/browser OS limits and does not apply inside third-party embed iframes."
            checked={settings.behavior.backgroundPlayback}
            onChange={(val) => void applyPatch({ behavior: { backgroundPlayback: val } })}
          />
          <SwitchRow
            title="Confirm Before Exiting Player"
            description="Triggers the browser/tab exit confirmation warning while video is actively playing."
            checked={settings.behavior.confirmBeforeExitPlayer}
            onChange={(val) => void applyPatch({ behavior: { confirmBeforeExitPlayer: val } })}
          />
        </section>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // 4. DEVICE MANAGEMENT
  // ---------------------------------------------------------------------------
  if (category === 'devices') {
    const otherActiveCount = devices.filter((d) => !d.isCurrent && !d.revoked).length;

    const handleRename = async (deviceId: string) => {
      if (!user) return;
      setBusyKey(`rename-${deviceId}`);
      try {
        await renameDeviceSession(user.uid, deviceId, editingDeviceName);
        setEditingDeviceId(null);
        await fetchDevices();
        showMsg('success', 'Device name updated.');
      } catch (err) {
        showMsg('error', err instanceof Error ? err.message : 'Unable to rename device.');
      } finally {
        setBusyKey(null);
      }
    };

    const handleTrustToggle = async (dev: DeviceSessionRecord) => {
      if (!user) return;
      setBusyKey(`trust-${dev.id}`);
      try {
        await setDeviceTrusted(user.uid, dev.id, !dev.trusted);
        await fetchDevices();
        showMsg(
          'success',
          !dev.trusted ? `${dev.deviceName} marked as trusted.` : `${dev.deviceName} removed from trusted devices.`
        );
      } catch (err) {
        showMsg('error', err instanceof Error ? err.message : 'Unable to update trust status.');
      } finally {
        setBusyKey(null);
      }
    };

    const handleRevoke = async (dev: DeviceSessionRecord) => {
      if (!user) return;
      setBusyKey(`revoke-${dev.id}`);
      try {
        await revokeDeviceSession(user.uid, dev.id);
        await fetchDevices();
        showMsg('success', `Revoked session for ${dev.deviceName}.`);
      } catch (err) {
        showMsg('error', err instanceof Error ? err.message : 'Unable to revoke device session.');
      } finally {
        setBusyKey(null);
      }
    };

    const handleDeleteRecord = async (dev: DeviceSessionRecord) => {
      if (!user) return;
      setBusyKey(`delete-${dev.id}`);
      try {
        await deleteDeviceSessionRecord(user.uid, dev.id);
        await fetchDevices();
        showMsg('success', `Removed record for ${dev.deviceName}.`);
      } catch (err) {
        showMsg('error', err instanceof Error ? err.message : 'Unable to remove record.');
      } finally {
        setBusyKey(null);
      }
    };

    const handleRevokeAllOthers = async () => {
      if (!user) return;
      setBusyKey('revoke-all');
      try {
        const count = await revokeAllOtherDevices(user.uid);
        setConfirmRevokeAll(false);
        await fetchDevices();
        showMsg('success', `Signed out ${count} other device ${count === 1 ? 'session' : 'sessions'}.`);
      } catch (err) {
        showMsg('error', err instanceof Error ? err.message : 'Unable to revoke other devices.');
      } finally {
        setBusyKey(null);
      }
    };

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Laptop className="h-5 w-5 text-red-500" />
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Device Management
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Real Firestore device sessions linked to your account.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {otherActiveCount > 0 && (
              <button
                type="button"
                onClick={() => setConfirmRevokeAll(true)}
                className="kuro-btn-glass inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold text-rose-500"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out Others ({otherActiveCount})
              </button>
            )}
            <button
              type="button"
              onClick={() => void fetchDevices()}
              disabled={devicesLoading}
              aria-label="Refresh devices"
              className="kuro-btn-glass inline-flex h-10 w-10 items-center justify-center rounded-full"
            >
              <RefreshCw className={`h-4 w-4 ${devicesLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        <p className="rounded-2xl border border-amber-500/25 bg-amber-500/[0.07] px-4 py-2.5 text-[11px] leading-relaxed text-amber-800 dark:text-amber-200/90">
          Remote sign-out enforces real-time app-side logout when a revoked device is online with
          CINEFLIX open. It does not invalidate raw server-side Firebase refresh tokens.
        </p>

        {feedback && (
          <FeedbackBanner
            kind={feedback.kind}
            message={feedback.message}
            onClose={() => setFeedback(null)}
          />
        )}

        {confirmRevokeAll && (
          <div className="rounded-2xl border border-rose-500/35 bg-rose-500/10 p-4 space-y-3">
            <p className="text-xs font-medium text-rose-800 dark:text-rose-200">
              Revoke all {otherActiveCount} other active device sessions? Those devices will be
              signed out immediately on next sync.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busyKey === 'revoke-all'}
                onClick={() => void handleRevokeAllOthers()}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-full bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-500"
              >
                {busyKey === 'revoke-all' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Confirm Sign Out Others
              </button>
              <button
                type="button"
                onClick={() => setConfirmRevokeAll(false)}
                className="kuro-btn-glass min-h-[40px] rounded-full px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {!user ? (
          <div className="kuro-liquid-glass rounded-[26px] p-8 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              Sign in to view and manage your devices
            </p>
            <button
              type="button"
              onClick={openAuthModal}
              className="kuro-crimson-cta min-h-[44px] rounded-full px-6 py-2 text-xs font-bold"
            >
              Sign In
            </button>
          </div>
        ) : devicesLoading && devices.length === 0 ? (
          <div className="kuro-liquid-glass flex items-center justify-center gap-2 rounded-[26px] p-10 text-xs text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading active devices...
          </div>
        ) : devicesError ? (
          <FeedbackBanner kind="error" message={devicesError} />
        ) : devices.length === 0 ? (
          <div className="kuro-liquid-glass rounded-[26px] p-8 text-center text-xs text-slate-400">
            No device sessions registered yet. Refresh after staying signed in for a few seconds.
          </div>
        ) : (
          <div className="space-y-3">
            {devices.map((dev) => {
              const Icon =
                dev.platform === 'android' || dev.platform === 'ios' ? Smartphone : Monitor;
              const isEditing = editingDeviceId === dev.id;
              return (
                <article
                  key={dev.id}
                  className="kuro-liquid-glass rounded-[24px] p-4 sm:p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border ${
                          dev.revoked
                            ? 'border-white/10 bg-white/[0.04] text-slate-500'
                            : dev.isCurrent
                              ? 'border-red-500/40 bg-red-500/15 text-red-400'
                              : 'border-white/15 bg-white/[0.06] text-slate-200'
                        }`}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        {isEditing ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              value={editingDeviceName}
                              onChange={(e) => setEditingDeviceName(e.target.value)}
                              maxLength={80}
                              aria-label="Device name"
                              className="kuro-input-glass min-h-[38px] flex-1 min-w-[160px] rounded-xl px-3 text-xs"
                            />
                            <button
                              type="button"
                              disabled={busyKey === `rename-${dev.id}`}
                              onClick={() => void handleRename(dev.id)}
                              className="kuro-btn-active min-h-[38px] rounded-full px-3.5 text-xs font-semibold"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingDeviceId(null)}
                              className="kuro-btn-glass min-h-[38px] rounded-full px-3 text-xs"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-bold text-slate-900 dark:text-white">
                              {dev.deviceName}
                            </p>
                            {dev.isCurrent && (
                              <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
                                This Device
                              </span>
                            )}
                            {dev.trusted && !dev.revoked && (
                              <span className="inline-flex items-center gap-1 rounded-md bg-sky-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-sky-300">
                                <ShieldCheck className="h-3 w-3" />
                                Trusted
                              </span>
                            )}
                            {dev.revoked && (
                              <span className="rounded-md bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-rose-300">
                                Revoked
                              </span>
                            )}
                          </div>
                        )}
                        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                          {dev.deviceModel} · Last active {formatRelativeTime(dev.lastActiveAt)}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {!isEditing && !dev.revoked && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingDeviceId(dev.id);
                            setEditingDeviceName(dev.deviceName);
                          }}
                          className="kuro-btn-glass inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Rename
                        </button>
                      )}
                      {!dev.revoked && (
                        <button
                          type="button"
                          disabled={busyKey === `trust-${dev.id}`}
                          onClick={() => void handleTrustToggle(dev)}
                          className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold ${
                            dev.trusted ? 'kuro-btn-active' : 'kuro-btn-glass'
                          }`}
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                          {dev.trusted ? 'Trusted' : 'Trust'}
                        </button>
                      )}
                      {!dev.isCurrent && !dev.revoked && (
                        <button
                          type="button"
                          disabled={busyKey === `revoke-${dev.id}`}
                          onClick={() => void handleRevoke(dev)}
                          className="kuro-btn-glass inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold text-rose-500"
                        >
                          <LogOut className="h-3.5 w-3.5" />
                          Log Out
                        </button>
                      )}
                      {dev.revoked && (
                        <button
                          type="button"
                          disabled={busyKey === `delete-${dev.id}`}
                          onClick={() => void handleDeleteRecord(dev)}
                          className="kuro-btn-glass inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold text-slate-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // 5. SUBTITLE CUSTOMIZATION
  // ---------------------------------------------------------------------------
  if (category === 'subtitles') {
    const sub = settings.subtitles;
    const positionClasses: Record<SubtitlePositionOption, string> = {
      top: 'items-start pt-5',
      middle: 'items-center',
      lower: 'items-end pb-10',
      bottom: 'items-end pb-4',
    };
    const fontSizes: Array<{ id: SubtitleFontSizeOption; label: string }> = [
      { id: 'xs', label: 'XS' },
      { id: 'sm', label: 'SM' },
      { id: 'md', label: 'MD' },
      { id: 'lg', label: 'LG' },
      { id: 'xl', label: 'XL' },
    ];
    const fontFamilies: Array<{ id: SubtitleFontFamilyOption; label: string }> = [
      { id: 'sans', label: 'Sans' },
      { id: 'serif', label: 'Serif' },
      { id: 'mono', label: 'Mono' },
      { id: 'display', label: 'Display' },
    ];
    const positions: Array<{ id: SubtitlePositionOption; label: string }> = [
      { id: 'bottom', label: 'Bottom' },
      { id: 'lower', label: 'Lower Third' },
      { id: 'middle', label: 'Center' },
      { id: 'top', label: 'Top' },
    ];

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Subtitles className="h-5 w-5 text-red-500" />
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Subtitle Customization
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Applies to CINEFLIX HLS &amp; direct video players in real time.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              void applyPatch(
                { subtitles: DEFAULT_ADVANCED_SETTINGS.subtitles },
                'Subtitles reset to default'
              )
            }
            className="kuro-btn-glass min-h-[38px] rounded-full px-4 text-xs font-semibold"
          >
            Reset Defaults
          </button>
        </div>

        {feedback && (
          <FeedbackBanner
            kind={feedback.kind}
            message={feedback.message}
            onClose={() => setFeedback(null)}
          />
        )}

        {/* Live Subtitle Preview */}
        <section
          aria-label="Live subtitle preview"
          className={`relative flex h-44 w-full justify-center overflow-hidden rounded-[26px] border border-white/15 bg-gradient-to-br from-slate-900 via-black to-red-950/60 px-6 ${positionClasses[sub.position]}`}
        >
          <span
            className="max-w-[90%] rounded-lg px-3 py-1 text-center leading-snug shadow-lg"
            style={{
              fontSize: getSubtitleCssFontSize(sub.fontSize),
              fontFamily: getSubtitleCssFontFamily(sub.fontFamily),
              color: sub.textColor,
              backgroundColor: hexToRgba(sub.backgroundColor, sub.backgroundOpacity),
              textShadow: '0 1px 3px rgba(0,0,0,0.9)',
            }}
          >
            The story begins tonight on CINEFLIX.
          </span>
          <span className="absolute top-3 left-4 rounded-md bg-black/55 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-300">
            Live Preview
          </span>
        </section>

        <section className="kuro-liquid-glass space-y-5 rounded-[26px] p-5">
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Font Size
            </p>
            <div className="grid grid-cols-5 gap-2">
              {fontSizes.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => void applyPatch({ subtitles: { fontSize: opt.id } })}
                  className={`min-h-[40px] rounded-xl text-xs font-bold ${
                    sub.fontSize === opt.id ? 'kuro-btn-active' : 'kuro-btn-glass'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Font Family
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {fontFamilies.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => void applyPatch({ subtitles: { fontFamily: opt.id } })}
                  className={`min-h-[40px] rounded-xl text-xs font-semibold ${
                    sub.fontFamily === opt.id ? 'kuro-btn-active' : 'kuro-btn-glass'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Text Color
              </p>
              <div className="flex flex-wrap gap-2">
                {SUB_TEXT_COLORS.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    aria-label={`Text color ${c.label}`}
                    onClick={() => void applyPatch({ subtitles: { textColor: c.value } })}
                    className={`flex h-9 items-center gap-2 rounded-full border px-3 text-xs font-semibold ${
                      sub.textColor === c.value
                        ? 'border-red-500 bg-red-500/15 text-white'
                        : 'border-white/15 bg-white/[0.05] text-slate-300'
                    }`}
                  >
                    <span
                      className="h-3.5 w-3.5 rounded-full border border-white/30"
                      style={{ backgroundColor: c.value }}
                    />
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Background Color
              </p>
              <div className="flex flex-wrap gap-2">
                {SUB_BG_COLORS.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    aria-label={`Background color ${c.label}`}
                    onClick={() => void applyPatch({ subtitles: { backgroundColor: c.value } })}
                    className={`flex h-9 items-center gap-2 rounded-full border px-3 text-xs font-semibold ${
                      sub.backgroundColor === c.value
                        ? 'border-red-500 bg-red-500/15 text-white'
                        : 'border-white/15 bg-white/[0.05] text-slate-300'
                    }`}
                  >
                    <span
                      className="h-3.5 w-3.5 rounded-full border border-white/30"
                      style={{ backgroundColor: c.value }}
                    />
                    {c.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <label className="space-y-2 block">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Background Opacity
                </span>
                <span className="tabular-nums text-white">{sub.backgroundOpacity}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={sub.backgroundOpacity}
                onChange={(e) =>
                  void applyPatch({ subtitles: { backgroundOpacity: Number(e.target.value) } })
                }
                className="w-full accent-red-500"
              />
            </label>

            <label className="space-y-2 block">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Timing Delay
                </span>
                <span className="tabular-nums text-white">
                  {sub.delaySeconds > 0 ? `+${sub.delaySeconds.toFixed(2)}s` : `${sub.delaySeconds.toFixed(2)}s`}
                </span>
              </div>
              <input
                type="range"
                min={-5}
                max={5}
                step={0.25}
                value={sub.delaySeconds}
                onChange={(e) =>
                  void applyPatch({ subtitles: { delaySeconds: Number(e.target.value) } })
                }
                className="w-full accent-red-500"
              />
            </label>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Position
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {positions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => void applyPatch({ subtitles: { position: opt.id } })}
                  className={`min-h-[40px] rounded-xl text-xs font-semibold ${
                    sub.position === opt.id ? 'kuro-btn-active' : 'kuro-btn-glass'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
            Note: Third-party embedded iframe players control their own closed captions inside a
            sandboxed frame and do not expose subtitle tracks to CINEFLIX styling or timing delay.
          </p>
        </section>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // 6. CONTENT PREFERENCES (reuses existing preferredAudio, favoriteGenres, hideWatchedContent)
  // ---------------------------------------------------------------------------
  if (category === 'content') {
    const subLangs: Array<{ id: PreferredSubtitleLangOption; label: string }> = [
      { id: 'en', label: 'English' },
      { id: 'hi', label: 'Hindi' },
      { id: 'bn', label: 'Bengali' },
      { id: 'ja', label: 'Japanese' },
      { id: 'es', label: 'Spanish' },
      { id: 'off', label: 'Off by default' },
    ];
    const countries: Array<{ id: PreferredCountryOption; label: string }> = [
      { id: 'all', label: 'All Regions' },
      { id: 'IN', label: 'India' },
      { id: 'JP', label: 'Japan' },
      { id: 'US', label: 'United States' },
      { id: 'KR', label: 'South Korea' },
      { id: 'CN', label: 'China' },
      { id: 'GB', label: 'United Kingdom' },
    ];
    const recModes: Array<{ id: RecommendationModeOption; label: string; desc: string }> = [
      { id: 'balanced', label: 'Balanced', desc: 'Mix of rating, recency & your taste' },
      { id: 'trending', label: 'Trending First', desc: 'Prioritize currently hot titles' },
      { id: 'genre-match', label: 'Genre Match', desc: 'Heavily weight your favorite genres' },
      { id: 'hindi-first', label: 'Hindi First', desc: 'Boost Hindi-dubbed releases' },
      { id: 'recent', label: 'Newest Releases', desc: 'Boost 2020+ recent titles' },
    ];

    const toggleGenre = async (genre: string) => {
      const current = preferences.favoriteGenres || [];
      const next = current.includes(genre)
        ? current.filter((g) => g !== genre)
        : [...current, genre].slice(0, 10);
      try {
        await updatePreferences({ favoriteGenres: next });
        showMsg('success', 'Favorite genres updated.');
      } catch (err) {
        showMsg('error', err instanceof Error ? err.message : 'Unable to save genres.');
      }
    };

    const toggleListItem = (
      key: 'preferredAnimeCategories' | 'preferredMovieIndustries',
      value: string
    ) => {
      const current = settings.content[key];
      const next = current.includes(value)
        ? current.filter((x) => x !== value)
        : [...current, value];
      void applyPatch({ content: { [key]: next } });
    };

    return (
      <div className="space-y-5">
        <div className="flex items-center gap-2.5">
          <SlidersHorizontal className="h-5 w-5 text-red-500" />
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Content Preferences
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Directly shapes Home recommendations, Movies ranking, and initial player track
              selection.
            </p>
          </div>
        </div>

        {feedback && (
          <FeedbackBanner
            kind={feedback.kind}
            message={feedback.message}
            onClose={() => setFeedback(null)}
          />
        )}

        <section className="kuro-liquid-glass space-y-4 rounded-[26px] p-5">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Preferred Audio Language
            </h3>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              Shared with your account&apos;s Default Audio Language setting.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            {(['sub', 'dub', 'hindi'] as const).map((audio) => (
              <button
                key={audio}
                type="button"
                onClick={() => void updatePreferences({ preferredAudio: audio })}
                className={`min-h-[42px] rounded-2xl text-xs font-bold uppercase ${
                  preferences.preferredAudio === audio ? 'kuro-btn-active' : 'kuro-btn-glass'
                }`}
              >
                {audio}
              </button>
            ))}
          </div>

          <div className="pt-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Preferred Subtitle Language
            </h3>
            <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {subLangs.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    void applyPatch({ content: { preferredSubtitleLanguage: opt.id } })
                  }
                  className={`min-h-[40px] rounded-xl text-xs font-semibold ${
                    settings.content.preferredSubtitleLanguage === opt.id
                      ? 'kuro-btn-active'
                      : 'kuro-btn-glass'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-2">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <Globe className="h-4 w-4 text-slate-400" />
              Preferred Content Country
            </h3>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {countries.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    void applyPatch({ content: { preferredContentCountry: opt.id } })
                  }
                  className={`min-h-[38px] rounded-full px-3.5 text-xs font-semibold ${
                    settings.content.preferredContentCountry === opt.id
                      ? 'kuro-btn-active'
                      : 'kuro-btn-glass'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="kuro-liquid-glass space-y-4 rounded-[26px] p-5">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Preferred Genres
            </h3>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              Select up to 10 genres synced to your account profile.
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {GENRE_OPTIONS.map((g) => {
                const active = (preferences.favoriteGenres || []).includes(g);
                return (
                  <button
                    key={g}
                    type="button"
                    onClick={() => void toggleGenre(g)}
                    className={`min-h-[36px] rounded-full px-3.5 text-xs font-semibold ${
                      active ? 'kuro-btn-active' : 'kuro-btn-glass'
                    }`}
                  >
                    {active && <Check className="mr-1 inline h-3 w-3" />}
                    {g}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Preferred Anime Categories
            </h3>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {ANIME_CATEGORY_OPTIONS.map((cat) => {
                const active = settings.content.preferredAnimeCategories.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => toggleListItem('preferredAnimeCategories', cat)}
                    className={`min-h-[36px] rounded-full px-3.5 text-xs font-semibold ${
                      active ? 'kuro-btn-active' : 'kuro-btn-glass'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Preferred Movie Industries
            </h3>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {MOVIE_INDUSTRY_OPTIONS.map((ind) => {
                const active = settings.content.preferredMovieIndustries.includes(ind.id);
                return (
                  <button
                    key={ind.id}
                    type="button"
                    onClick={() => toggleListItem('preferredMovieIndustries', ind.id)}
                    className={`min-h-[36px] rounded-full px-3.5 text-xs font-semibold ${
                      active ? 'kuro-btn-active' : 'kuro-btn-glass'
                    }`}
                  >
                    {ind.label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        <section className="kuro-liquid-glass space-y-4 rounded-[26px] p-5">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Recommendation Ranking Mode
            </h3>
            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {recModes.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => void applyPatch({ content: { recommendationMode: m.id } })}
                  className={`rounded-2xl p-3 text-left transition ${
                    settings.content.recommendationMode === m.id
                      ? 'kuro-btn-active'
                      : 'kuro-btn-glass'
                  }`}
                >
                  <p className="text-xs font-bold">{m.label}</p>
                  <p className="mt-0.5 text-[11px] opacity-80">{m.desc}</p>
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-white/[0.08] pt-3">
            <SwitchRow
              title="Hide Watched Titles"
              description="Synced with Smart App Behavior — hides watched items across Home and Movies."
              checked={settings.behavior.hideWatchedContent}
              onChange={(val) => void applyPatch({ behavior: { hideWatchedContent: val } })}
            />
          </div>
        </section>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // 7. NETWORK INTELLIGENCE
  // ---------------------------------------------------------------------------
  const handleRunSpeedTest = async () => {
    setSpeedTesting(true);
    setSpeedProgress(0);
    setSpeedStage('Starting speed test...');
    setFeedback(null);
    try {
      const result = await runLiveSpeedTest((pct, stage) => {
        setSpeedProgress(pct);
        setSpeedStage(stage);
      });
      setSpeedResult(result);
      showMsg(
        'success',
        `Speed test complete: ${result.downloadMbps} Mbps download, ${result.pingAvgMs} ms ping (${result.qualityLabel}).`
      );
    } catch (err) {
      showMsg('error', err instanceof Error ? err.message : 'Speed test failed.');
    } finally {
      setSpeedTesting(false);
    }
  };

  const handleRunDiagnostics = async () => {
    setCheckingHealth(true);
    try {
      const checks = await runConnectionTroubleshooting(Boolean(user && user.emailVerified));
      setTroubleshooting(checks);
    } catch (err) {
      showMsg('error', err instanceof Error ? err.message : 'Diagnostics failed.');
    } finally {
      setCheckingHealth(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2.5">
        <Wifi className="h-5 w-5 text-red-500" />
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Network Intelligence
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Live bandwidth measurements, player buffering telemetry, and adaptive HLS optimization.
          </p>
        </div>
      </div>

      {feedback && (
        <FeedbackBanner
          kind={feedback.kind}
          message={feedback.message}
          onClose={() => setFeedback(null)}
        />
      )}

      {/* Live Connection Status */}
      <section className="kuro-liquid-glass grid grid-cols-2 gap-3 rounded-[26px] p-5 sm:grid-cols-4">
        <div className="rounded-2xl border border-white/10 bg-black/25 p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Status
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-sm font-bold text-white">
            {netSnapshot.online ? (
              <>
                <Wifi className="h-4 w-4 text-emerald-400" /> Online
              </>
            ) : (
              <>
                <WifiOff className="h-4 w-4 text-rose-400" /> Offline
              </>
            )}
          </p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-black/25 p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Network Type
          </p>
          <p className="mt-1 text-sm font-bold uppercase text-white">
            {netSnapshot.supported
              ? netSnapshot.type !== 'unknown'
                ? netSnapshot.type
                : netSnapshot.effectiveType !== 'unknown'
                  ? netSnapshot.effectiveType
                  : 'N/A'
              : 'Unsupported'}
          </p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-black/25 p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Quality
          </p>
          <p className="mt-1 text-sm font-bold text-white">{netSnapshot.qualityLabel}</p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-black/25 p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Est. Downlink / RTT
          </p>
          <p className="mt-1 text-sm font-bold tabular-nums text-white">
            {netSnapshot.downlinkMbps !== null ? `${netSnapshot.downlinkMbps} Mbps` : '—'}
            {netSnapshot.rttMs !== null ? ` · ${netSnapshot.rttMs}ms` : ''}
          </p>
        </div>
        {!netSnapshot.supported && (
          <p className="col-span-2 text-[11px] text-amber-300/90 sm:col-span-4">
            This browser does not expose the Network Information API (Wi-Fi/Cellular radio type).
            Use the real Speed Test below to measure throughput directly.
          </p>
        )}
      </section>

      {/* Live Speed Test */}
      <section className="kuro-liquid-glass space-y-4 rounded-[26px] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Gauge className="h-4 w-4 text-red-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Live Internet Speed Test
            </h3>
          </div>
          <button
            type="button"
            disabled={speedTesting}
            onClick={() => void handleRunSpeedTest()}
            className="kuro-crimson-cta inline-flex min-h-[42px] items-center gap-2 rounded-full px-5 py-2 text-xs font-bold disabled:opacity-60"
          >
            {speedTesting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Gauge className="h-4 w-4" />
            )}
            {speedTesting ? 'Testing...' : 'Run Speed Test (2 MB)'}
          </button>
        </div>

        {speedTesting && (
          <div className="space-y-1.5">
            <div className="flex justify-between text-[11px] text-slate-400">
              <span>{speedStage}</span>
              <span className="tabular-nums">{speedProgress}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-red-600 to-rose-400 transition-all duration-150"
                style={{ width: `${speedProgress}%` }}
              />
            </div>
          </div>
        )}

        {speedResult && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.07] p-3">
              <p className="text-[10px] uppercase tracking-wider text-emerald-300">Download</p>
              <p className="mt-1 text-lg font-extrabold tabular-nums text-white">
                {speedResult.downloadMbps} <span className="text-xs font-medium">Mbps</span>
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-black/25 p-3">
              <p className="text-[10px] uppercase tracking-wider text-slate-400">Avg Ping</p>
              <p className="mt-1 text-lg font-extrabold tabular-nums text-white">
                {speedResult.pingAvgMs} <span className="text-xs font-medium">ms</span>
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-black/25 p-3">
              <p className="text-[10px] uppercase tracking-wider text-slate-400">Jitter</p>
              <p className="mt-1 text-lg font-extrabold tabular-nums text-white">
                {speedResult.jitterMs} <span className="text-xs font-medium">ms</span>
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-black/25 p-3">
              <p className="text-[10px] uppercase tracking-wider text-slate-400">Quality</p>
              <p className="mt-1 text-lg font-extrabold text-white">{speedResult.qualityLabel}</p>
            </div>
          </div>
        )}
      </section>

      {/* Auto Network Optimization */}
      <section className="kuro-liquid-glass divide-y divide-slate-200/70 rounded-[26px] p-5 dark:divide-white/[0.08]">
        <SwitchRow
          title="Auto Network Optimization"
          description="Automatically matches HLS buffering and resolution capping to your viewport and detected connection speed."
          checked={settings.network.autoOptimizeNetwork}
          onChange={(val) => void applyPatch({ network: { autoOptimizeNetwork: val } })}
        />
        <SwitchRow
          title="Data Saver Mode"
          description="Starts HLS streams at lower quality, disables fragment prefetch, and caps resolution to save mobile data."
          checked={settings.network.dataSaverMode}
          onChange={(val) => void applyPatch({ network: { dataSaverMode: val } })}
        />
      </section>

      {/* Live Player Buffering & Video Diagnostics */}
      <section className="kuro-liquid-glass space-y-3 rounded-[26px] p-5">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-sky-400" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Stream Buffering &amp; Video Diagnostics
          </h3>
        </div>
        {!playerDiag ? (
          <p className="text-xs text-slate-400">
            Play any HLS or direct MP4 video to populate live buffering, bitrate, and dropped-frame
            diagnostics.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-white/10 bg-black/25 p-3">
              <p className="text-[10px] uppercase text-slate-400">Stream / Quality</p>
              <p className="mt-1 text-xs font-bold uppercase text-white">
                {playerDiag.streamType} · {playerDiag.qualityLabel}
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-black/25 p-3">
              <p className="text-[10px] uppercase text-slate-400">Resolution</p>
              <p className="mt-1 text-xs font-bold tabular-nums text-white">
                {playerDiag.resolution}
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-black/25 p-3">
              <p className="text-[10px] uppercase text-slate-400">Buffered Ahead</p>
              <p className="mt-1 text-xs font-bold tabular-nums text-white">
                {playerDiag.bufferedAheadSec}s
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-black/25 p-3">
              <p className="text-[10px] uppercase text-slate-400">HLS Bandwidth Est.</p>
              <p className="mt-1 text-xs font-bold tabular-nums text-white">
                {playerDiag.estimatedBandwidthMbps !== null
                  ? `${playerDiag.estimatedBandwidthMbps} Mbps`
                  : '—'}
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-black/25 p-3">
              <p className="text-[10px] uppercase text-slate-400">Last Frag Latency</p>
              <p className="mt-1 text-xs font-bold tabular-nums text-white">
                {playerDiag.lastFragLatencyMs !== null ? `${playerDiag.lastFragLatencyMs} ms` : '—'}
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-black/25 p-3">
              <p className="text-[10px] uppercase text-slate-400">Dropped / Stalls</p>
              <p className="mt-1 text-xs font-bold tabular-nums text-white">
                {playerDiag.droppedFrames ?? '—'} frames · {playerDiag.stallCount} stalls
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Session Data Usage */}
      <section className="kuro-liquid-glass space-y-3 rounded-[26px] p-5">
        <div className="flex items-center gap-2">
          <HardDrive className="h-4 w-4 text-purple-400" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Session Network Usage
          </h3>
        </div>
        {dataUsage.supported ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-white/10 bg-black/25 p-3">
              <p className="text-[10px] uppercase text-slate-400">Total (This Tab)</p>
              <p className="mt-1 text-xs font-bold tabular-nums text-white">
                {formatBytes(dataUsage.totalTransferBytes)}
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-black/25 p-3">
              <p className="text-[10px] uppercase text-slate-400">Video Streams</p>
              <p className="mt-1 text-xs font-bold tabular-nums text-white">
                {formatBytes(dataUsage.videoBytes)}
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-black/25 p-3">
              <p className="text-[10px] uppercase text-slate-400">Images</p>
              <p className="mt-1 text-xs font-bold tabular-nums text-white">
                {formatBytes(dataUsage.imageBytes)}
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-black/25 p-3">
              <p className="text-[10px] uppercase text-slate-400">API Calls</p>
              <p className="mt-1 text-xs font-bold tabular-nums text-white">
                {formatBytes(dataUsage.apiBytes)}
              </p>
            </div>
          </div>
        ) : (
          <p className="text-xs text-slate-400">
            Performance Resource Timing is not supported in this browser.
          </p>
        )}
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          Measures resources transferred during the current app session only (cross-origin media
          without Timing-Allow-Origin headers may report 0 bytes).
        </p>
      </section>

      {/* Connection Troubleshooting */}
      <section className="kuro-liquid-glass space-y-4 rounded-[26px] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Connection Troubleshooting
          </h3>
          <button
            type="button"
            disabled={checkingHealth}
            onClick={() => void handleRunDiagnostics()}
            className="kuro-btn-glass inline-flex min-h-[40px] items-center gap-2 rounded-full px-4 text-xs font-semibold"
          >
            {checkingHealth ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            Run Health Checks
          </button>
        </div>

        {troubleshooting && (
          <div className="space-y-2">
            {troubleshooting.map((check) => (
              <div
                key={check.id}
                className="flex items-start justify-between gap-3 rounded-2xl border border-white/10 bg-black/25 px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white">{check.label}</p>
                  <p className="mt-0.5 text-[11px] text-slate-400">{check.detail}</p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                    check.status === 'ok'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : check.status === 'warn'
                        ? 'bg-amber-500/20 text-amber-300'
                        : 'bg-rose-500/20 text-rose-300'
                  }`}
                >
                  {check.status === 'ok'
                    ? check.latencyMs
                      ? `OK · ${check.latencyMs}ms`
                      : 'OK'
                    : check.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
