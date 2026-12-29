import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bell,
  Bookmark,
  Camera,
  Check,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  Eye,
  FlaskConical,
  Globe,
  HardDrive,
  Heart,
  HelpCircle,
  Info,
  Laptop,
  Loader2,
  Moon,
  Pause,
  Play,
  RefreshCw,
  Send,
  Settings2,
  Shield,
  ShieldCheck,
  Sliders,
  SlidersHorizontal,
  Sparkles,
  Subtitles,
  Trash2,
  User,
  Users,
  Volume2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { AdminDashboardSection } from '@/src/components/AdminDashboardSection';
import {
  AdvancedSettingsSection,
  type AdvancedSettingsCategory,
} from '@/src/components/AdvancedSettingsSection';
import {
  ExtendedSettingsSection,
  type ExtendedSettingsCategory,
} from '@/src/components/ExtendedSettingsSection';
import { useAppLocale } from '@/src/services/i18nService';
import { AnimeImage } from '@/src/components/AnimeImage';
import { AvatarGalleryModal } from '@/src/components/AvatarGalleryModal';
import {
  DownloadManagerModal,
  formatDownloadBytes,
  formatDownloadSpeed,
} from '@/src/components/DownloadManagerModal';
import { NotificationScheduleSection } from '@/src/components/NotificationScheduleSection';
import { OfflinePlayerModal } from '@/src/components/OfflinePlayerModal';
import { ProfileSwitcherModal } from '@/src/components/ProfileSwitcherModal';
import { ThemeModeSelector, ThemeSelector } from '@/src/components/ThemeSelector';
import { ASSETS } from '@/src/config/env';
import { LOADING_STYLE_DEFINITIONS } from '@/src/services/dynamicLoadingService';
import { useAuth } from '@/src/context/AuthContext';
import { ALL_NOTIFICATION_CATEGORIES } from '@/src/services/notificationService';
import { APP_VERSION_NAME, CURRENT_CLIENT_VERSION_CODE } from '@/src/services/updateService';
import {
  cancelOrDeleteDownload,
  getStoredDownloads,
  pauseDownload,
  resumeDownload,
  retryDownload,
  type DownloadItem,
} from '@/src/services/downloadService';

import {
  ADVANCED_SETTINGS_EVENT,
  getAdvancedSettings,
  type AdvancedSettingsState,
} from '@/src/services/advancedSettingsService';

const ADVANCED_SECTIONS = new Set<AdvancedSettingsCategory>([
  'privacy',
  'accessibility',
  'behavior',
  'devices',
  'subtitles',
  'content',
  'network',
]);

const EXTENDED_SECTIONS = new Set<ExtendedSettingsCategory>([
  'language-region',
  'notification-delivery',
  'labs',
  'support',
]);

type SettingsSectionId =
  | 'overview'
  | 'continue'
  | 'downloads'
  | 'watchlist'
  | 'favorites'
  | 'history'
  | 'notifications'
  | 'general-settings'
  | 'about'
  | 'admin'
  | AdvancedSettingsCategory
  | ExtendedSettingsCategory;

export const SettingsPage: React.FC = () => {
  const {
    user,
    authReady,
    isAdmin,
    preferences,
    profiles,
    activeProfile,
    isKidsProfile,
    watchlist,
    favorites,
    history,
    openAuthModal,
    updatePreferences,
    removeHistoryItem,
    clearHistory,
  } = useAuth();

  const navigate = useNavigate();
  const { t } = useAppLocale();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeSection = (searchParams.get('section') as SettingsSectionId) || 'overview';

  const [downloads, setDownloads] = useState<DownloadItem[]>(() => getStoredDownloads());
  const [showAvatarGallery, setShowAvatarGallery] = useState(false);
  const [profileSwitcherOpen, setProfileSwitcherOpen] = useState(false);
  const [browserNotifPermission, setBrowserNotifPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? window.Notification.permission : 'unsupported'
  );
  const [avatarSavedToast, setAvatarSavedToast] = useState(false);
  const [nameInput, setNameInput] = useState(preferences.displayName);
  const [nameSaving, setNameSaving] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState(false);
  const [showDownloadManager, setShowDownloadManager] = useState(false);
  const [offlinePlayerItem, setOfflinePlayerItem] = useState<DownloadItem | null>(null);
  const [advSettings, setAdvSettings] = useState<AdvancedSettingsState>(() =>
    getAdvancedSettings()
  );

  useEffect(() => {
    const syncAdv = () => setAdvSettings(getAdvancedSettings());
    window.addEventListener(ADVANCED_SETTINGS_EVENT, syncAdv);
    return () => window.removeEventListener(ADVANCED_SETTINGS_EVENT, syncAdv);
  }, []);

  useEffect(() => {
    const sync = () => setDownloads(getStoredDownloads());
    sync();
    window.addEventListener('kurostream:downloads-updated', sync);
    const timer = window.setInterval(sync, 1200);
    return () => {
      window.removeEventListener('kurostream:downloads-updated', sync);
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    setNameInput(preferences.displayName);
  }, [preferences.displayName]);

  const setSection = (sec: SettingsSectionId) => {
    if (sec === 'admin' && !isAdmin) return;
    if (sec === 'overview') {
      setSearchParams({}, { replace: true });
    } else {
      setSearchParams({ section: sec }, { replace: true });
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      openAuthModal();
      return;
    }
    const trimmed = nameInput.trim();
    if (!trimmed) {
      setNameError('Display name cannot be empty.');
      return;
    }
    if (trimmed.length < 2 || trimmed.length > 60) {
      setNameError('Display name must be between 2 and 60 characters.');
      return;
    }

    setNameSaving(true);
    setNameError(null);
    setSavedToast(false);
    try {
      await updatePreferences({ displayName: trimmed });
      setSavedToast(true);
      window.setTimeout(() => setSavedToast(false), 2500);
    } catch (err) {
      setNameError(
        err instanceof Error ? err.message : 'Unable to update display name. Please try again.'
      );
    } finally {
      setNameSaving(false);
    }
  };

  const handleSaveAvatar = async (photoURL: string) => {
    if (!user) {
      openAuthModal();
      throw new Error('Please sign in to save your profile picture.');
    }
    await updatePreferences({ photoURL });
    setAvatarSavedToast(true);
    window.setTimeout(() => setAvatarSavedToast(false), 2500);
  };

  const completedDownloadsCount = downloads.filter((d) => d.status === 'completed').length;
  const totalDownloadsBytes = downloads.reduce(
    (sum, d) => sum + (d.status === 'completed' ? d.fileSize || d.downloadedBytes : d.downloadedBytes),
    0
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6 sm:space-y-8 px-4 py-6 sm:px-6 sm:py-8">
      {/* Settings Header */}
      <div className="kuro-liquid-sheet flex items-center justify-between gap-4 rounded-[26px] p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              if (activeSection !== 'overview') {
                setSection('overview');
              } else {
                navigate(-1);
              }
            }}
            aria-label="Back"
            className="kuro-btn-glass flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
              {t('settings.title')}
            </h1>
            {activeSection !== 'overview' && (
              <p className="text-xs text-slate-500 dark:text-slate-400 capitalize">
                {activeSection === 'language-region'
                  ? t('cat.languageRegion')
                  : activeSection === 'notification-delivery'
                    ? t('cat.notificationDelivery')
                    : activeSection === 'labs'
                      ? t('cat.labs')
                      : activeSection === 'support'
                        ? t('cat.helpSupport')
                        : activeSection.replace('-', ' ')}
              </p>
            )}
          </div>
        </div>

        {activeSection !== 'overview' && (
          <button
            type="button"
            onClick={() => setSection('overview')}
            className="kuro-glass-chip-dark inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0"
          >
            All Settings
          </button>
        )}
      </div>

      {/* Overview iOS-style Black Glass Grouped Menu (Reference Row 3 Col 2) */}
      {activeSection === 'overview' && (
        <div className="space-y-6">
          {/* Primary App & Player Settings List */}
          <section className="kuro-liquid-glass overflow-hidden rounded-[26px] divide-y divide-slate-200/70 dark:divide-white/[0.08]">
            <SettingsMenuRow
              icon={Sliders}
              title="Player & Video Settings"
              value={(preferences.defaultQuality || 'auto').toUpperCase()}
              onClick={() => setSection('general-settings')}
            />
            <SettingsMenuRow
              icon={Volume2}
              title="Audio Language"
              value={preferences.preferredAudio.toUpperCase()}
              onClick={() => setSection('general-settings')}
            />
            <SettingsMenuRow
              icon={Moon}
              title="Appearance"
              value={preferences.themeMode === 'light' ? 'Light Mode' : 'Dark Mode'}
              onClick={() => setSection('general-settings')}
            />
            <SettingsMenuRow
              icon={Download}
              title="Downloads & Storage"
              value={
                downloads.length > 0
                  ? `${completedDownloadsCount} · ${formatDownloadBytes(totalDownloadsBytes)}`
                  : 'Empty'
              }
              onClick={() => setSection('downloads')}
            />
            <SettingsMenuRow
              icon={Sparkles}
              title="Dynamic Loading Themes"
              value={preferences.loadingTheme && preferences.loadingTheme !== 'default' ? preferences.loadingTheme : 'Default'}
              onClick={() => setSection('general-settings')}
            />
            <SettingsMenuRow
              icon={Users}
              title="Profiles & Kids Mode"
              value={`${profiles.length}/5 · ${activeProfile.name}${isKidsProfile ? ' (Kids)' : ''}`}
              onClick={() => setProfileSwitcherOpen(true)}
            />
            <SettingsMenuRow
              icon={Bell}
              title="Notification Preferences"
              value={`${ALL_NOTIFICATION_CATEGORIES.filter((c) => (preferences.notificationPreferences?.[c] ?? true)).length}/${ALL_NOTIFICATION_CATEGORIES.length} active`}
              onClick={() => setSection('notifications')}
            />
            <SettingsMenuRow
              icon={User}
              title="Account & Profile"
              value={preferences.displayName}
              onClick={() => setSection('general-settings')}
            />
            <SettingsMenuRow
              icon={Info}
              title="About CINEFLIX"
              value={`v${APP_VERSION_NAME}`}
              onClick={() => setSection('about')}
            />
          </section>

          {/* Instant Theme Mode Switcher */}
          <section className="kuro-liquid-glass rounded-[26px] p-4 sm:p-5">
            <ThemeModeSelector compact />
          </section>

          {/* My Library Grouped List */}
          <section className="space-y-2.5">
            <h2 className="font-display px-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {t('settings.myLibrary')}
            </h2>
            <div className="kuro-liquid-glass overflow-hidden rounded-[26px] divide-y divide-slate-200/70 dark:divide-white/[0.08]">
              <SettingsMenuRow
                icon={Play}
                title={t('settings.continueWatching')}
                value={`${history.length}`}
                onClick={() => setSection('continue')}
              />
              <SettingsMenuRow
                icon={Bookmark}
                title={t('settings.watchlist')}
                value={`${watchlist.length}`}
                onClick={() => setSection('watchlist')}
              />
              <SettingsMenuRow
                icon={Heart}
                title={t('settings.favorites')}
                value={`${favorites.length}`}
                onClick={() => setSection('favorites')}
              />
              <SettingsMenuRow
                icon={Clock}
                title={t('settings.watchHistory')}
                value={`${history.length}`}
                onClick={() => setSection('history')}
              />
            </div>
          </section>

          {/* Advanced Settings Grouped List */}
          <section className="space-y-2.5">
            <h2 className="font-display px-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {t('settings.advanced')}
            </h2>
            <div className="kuro-liquid-glass overflow-hidden rounded-[26px] divide-y divide-slate-200/70 dark:divide-white/[0.08]">
              <SettingsMenuRow
                icon={Shield}
                title="Data & Privacy"
                value={advSettings.privacy.profilePrivate ? 'Private' : 'Standard'}
                onClick={() => setSection('privacy')}
              />
              <SettingsMenuRow
                icon={Eye}
                title="Accessibility"
                value={
                  advSettings.accessibility.highContrast
                    ? 'High Contrast'
                    : advSettings.accessibility.textScale !== 'default'
                      ? `Text ${advSettings.accessibility.textScale}`
                      : 'Default'
                }
                onClick={() => setSection('accessibility')}
              />
              <SettingsMenuRow
                icon={Sparkles}
                title="Smart App Behavior"
                value={
                  advSettings.behavior.autoResumeLastSession
                    ? 'Auto Resume'
                    : advSettings.behavior.rememberLastTab
                      ? 'Last Tab'
                      : 'Home'
                }
                onClick={() => setSection('behavior')}
              />
              <SettingsMenuRow
                icon={Laptop}
                title="Device Management"
                value={user ? 'Active Sessions' : 'Sign in'}
                onClick={() => setSection('devices')}
              />
              <SettingsMenuRow
                icon={Subtitles}
                title="Subtitle Customization"
                value={`${advSettings.subtitles.fontSize.toUpperCase()} · ${advSettings.subtitles.position}`}
                onClick={() => setSection('subtitles')}
              />
              <SettingsMenuRow
                icon={SlidersHorizontal}
                title="Content Preferences"
                value={advSettings.content.preferredSubtitleLanguage.toUpperCase()}
                onClick={() => setSection('content')}
              />
              <SettingsMenuRow
                icon={Wifi}
                title="Network Intelligence"
                value={
                  advSettings.network.dataSaverMode
                    ? 'Data Saver'
                    : advSettings.network.autoOptimizeNetwork
                      ? 'Auto Optimize'
                      : 'Manual'
                }
                onClick={() => setSection('network')}
              />
              <SettingsMenuRow
                icon={Globe}
                title={t('cat.languageRegion')}
                value={`${advSettings.locale.appLanguage.toUpperCase()} · ${advSettings.content.preferredContentCountry === 'all' ? 'Global' : advSettings.content.preferredContentCountry}`}
                onClick={() => setSection('language-region')}
              />
              <SettingsMenuRow
                icon={Bell}
                title={t('cat.notificationDelivery')}
                value={browserNotifPermission === 'granted' ? 'Active' : 'Check Status'}
                onClick={() => setSection('notification-delivery')}
              />
              <SettingsMenuRow
                icon={FlaskConical}
                title={t('cat.labs')}
                value={advSettings.labs.betaEnrolled ? 'Beta On' : 'Standard'}
                onClick={() => setSection('labs')}
              />
              <SettingsMenuRow
                icon={HelpCircle}
                title={t('cat.helpSupport')}
                value="Tickets · FAQ"
                onClick={() => setSection('support')}
              />
            </div>
          </section>

          {/* Administration (Admin only) */}
          {isAdmin && (
            <section className="space-y-2.5">
              <h2 className="font-display px-2 text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                Administration
              </h2>
              <div className="kuro-liquid-glass overflow-hidden rounded-[26px]">
                <SettingsMenuRow
                  icon={ShieldCheck}
                  title="Admin Dashboard"
                  value="Admin"
                  accent="amber"
                  onClick={() => setSection('admin')}
                />
              </div>
            </section>
          )}
        </div>
      )}

      {/* Section Views */}
      {activeSection === 'continue' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">Continue Watching</h2>
            {history.length > 0 && (
              <button
                type="button"
                onClick={clearHistory}
                className="kuro-btn-glass inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold text-rose-600 dark:text-rose-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear History</span>
              </button>
            )}
          </div>

          {history.length === 0 ? (
            <EmptySectionState
              title="No continue watching history"
              description="Start playing any episode to resume playback automatically."
            />
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {history.map((item) => {
                const pct =
                  item.durationSeconds > 0
                    ? Math.min(100, Math.round((item.progressSeconds / item.durationSeconds) * 100))
                    : 0;
                return (
                  <div
                    key={`${item.animeId}-${item.episodeId}`}
                    className="kuro-card-glass-rim flex items-center justify-between gap-4 rounded-2xl p-3.5"
                  >
                    <Link
                      to={`/watch/${item.animeId}/${encodeURIComponent(item.episodeId)}?ep=${item.episodeNumber}`}
                      className="flex min-w-0 flex-1 items-center gap-3.5"
                    >
                      <AnimeImage
                        src={item.coverImage}
                        alt={item.title}
                        className="h-20 w-14 shrink-0 rounded-xl object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-900 dark:text-white hover:text-violet-700 dark:hover:text-violet-300">
                          {item.title}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                          Episode {item.episodeNumber} · {item.audioMode.toUpperCase()}
                        </p>
                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/[0.1]">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-purple-500 to-rose-500"
                            style={{ width: `${Math.max(8, pct)}%` }}
                          />
                        </div>
                      </div>
                    </Link>
                    <button
                      type="button"
                      onClick={() => removeHistoryItem(item.animeId)}
                      aria-label={`Remove ${item.title}`}
                      className="kuro-btn-glass flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-300"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeSection === 'downloads' && (
        <div className="space-y-4">
          <div className="kuro-liquid-glass flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3.5">
            <div className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 tabular-nums">
              <HardDrive className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <span>
                {completedDownloadsCount} ready for offline playback ·{' '}
                {formatDownloadBytes(totalDownloadsBytes)} used
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowDownloadManager(true)}
              className="kuro-btn-glass inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold text-violet-700 dark:text-violet-200"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Open Download Manager</span>
            </button>
          </div>

          {downloads.length === 0 ? (
            <EmptySectionState
              title="No offline downloads"
              description="Download episodes to watch them without internet connection."
            />
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {downloads.map((item) => {
                const isCompleted = item.status === 'completed';
                const isDownloading = item.status === 'downloading';
                const isQueued = item.status === 'queued';
                const isPaused = item.status === 'paused';
                const isError = item.status === 'error';
                const isUnsupported = item.status === 'unsupported';

                return (
                  <div
                    key={item.id}
                    className="kuro-card-glass-rim flex flex-col justify-between gap-3 rounded-2xl p-3.5 sm:p-4"
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <AnimeImage
                        src={item.coverImage}
                        alt={item.animeTitle}
                        className="h-20 w-14 shrink-0 rounded-xl object-cover"
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] text-violet-700 dark:text-violet-300 tabular-nums">
                          <span className="font-semibold">
                            EP {item.episodeNumber} · {item.audioMode.toUpperCase()}
                          </span>
                          <span className="uppercase text-slate-500 dark:text-slate-400">
                            · {item.format}
                            {item.serverName ? ` (${item.serverName})` : ''}
                          </span>
                        </div>
                        <p className="truncate text-sm font-bold text-slate-900 dark:text-white">{item.animeTitle}</p>
                        <p className="truncate text-xs text-slate-600 dark:text-slate-400">{item.episodeTitle}</p>

                        {isCompleted && (
                          <p className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                            <WifiOff className="h-3.5 w-3.5 shrink-0" />
                            <span>Offline Ready</span>
                          </p>
                        )}

                        {(isDownloading || isQueued || isPaused) && (
                          <div className="space-y-1 pt-1">
                            <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
                              <span>
                                {isQueued
                                  ? 'Queued...'
                                  : isDownloading
                                    ? `Downloading (${item.progress}%)`
                                    : `Paused (${item.progress}%)`}
                              </span>
                              {isDownloading && item.speedBytesPerSec > 0 && (
                                <span className="text-emerald-600 dark:text-emerald-400">
                                  {formatDownloadSpeed(item.speedBytesPerSec)}
                                </span>
                              )}
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                              <div
                                className="h-full bg-gradient-to-r from-purple-500 to-rose-500"
                                style={{ width: `${Math.max(2, item.progress)}%` }}
                              />
                            </div>
                          </div>
                        )}

                        {isUnsupported && (
                          <p className="text-[11px] text-amber-700 dark:text-amber-300">
                            {item.errorMessage || 'Download not supported for this stream format.'}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 border-t border-slate-200 dark:border-white/[0.06] pt-2.5">
                      {isCompleted && (
                        <button
                          type="button"
                          onClick={() => setOfflinePlayerItem(item)}
                          className="kuro-btn-primary inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold"
                        >
                          <Play className="h-3.5 w-3.5 fill-current" />
                          <span>Play Offline</span>
                        </button>
                      )}
                      {(isDownloading || isQueued) && (
                        <button
                          type="button"
                          onClick={() => pauseDownload(item.id)}
                          className="kuro-btn-glass inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold"
                        >
                          <Pause className="h-3.5 w-3.5" />
                          <span>Pause</span>
                        </button>
                      )}
                      {isPaused && (
                        <button
                          type="button"
                          onClick={() => resumeDownload(item.id)}
                          className="kuro-btn-primary inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold"
                        >
                          <Play className="h-3.5 w-3.5" />
                          <span>Resume</span>
                        </button>
                      )}
                      {isError && (
                        <button
                          type="button"
                          onClick={() => void retryDownload(item.id)}
                          className="kuro-btn-primary inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span>Retry</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void cancelOrDeleteDownload(item.id)}
                        className="kuro-btn-glass flex h-10 w-10 items-center justify-center rounded-full text-rose-600 dark:text-rose-300 hover:text-rose-700 dark:hover:text-rose-200"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeSection === 'watchlist' && (
        <div className="space-y-4">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Watchlist ({watchlist.length})</h2>
          {watchlist.length === 0 ? (
            <EmptySectionState
              title="Your watchlist is empty"
              description="Bookmark series or movies while exploring the catalog."
            />
          ) : (
            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-6">
              {watchlist.map((item) => (
                <Link
                  key={item.animeId}
                  to={`/anime/${item.animeId}`}
                  className="group flex flex-col"
                >
                  <div className="aspect-[2/3] overflow-hidden rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-100 dark:bg-[#080910] group-hover:border-purple-500/50 transition-colors">
                    <AnimeImage
                      src={item.coverImage}
                      alt={item.title}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  </div>
                  <p className="mt-2 truncate text-sm font-semibold text-slate-800 dark:text-slate-100 group-hover:text-violet-700 dark:group-hover:text-purple-300">
                    {item.title}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </div>
      )}

      {activeSection === 'favorites' && (
        <div className="space-y-4">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Favorites ({favorites.length})</h2>
          {favorites.length === 0 ? (
            <EmptySectionState
              title="No favorites yet"
              description="Tap Favorite on anime detail pages to keep them here."
            />
          ) : (
            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-6">
              {favorites.map((item) => (
                <Link
                  key={item.animeId}
                  to={`/anime/${item.animeId}`}
                  className="group flex flex-col"
                >
                  <div className="aspect-[2/3] overflow-hidden rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-100 dark:bg-[#080910] group-hover:border-rose-500/50 transition-colors">
                    <AnimeImage
                      src={item.coverImage}
                      alt={item.title}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  </div>
                  <p className="mt-2 truncate text-sm font-semibold text-slate-800 dark:text-slate-100 group-hover:text-rose-600 dark:group-hover:text-rose-300">
                    {item.title}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </div>
      )}

      {activeSection === 'history' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">Watch History ({history.length})</h2>
            {history.length > 0 && (
              <button
                type="button"
                onClick={clearHistory}
                className="kuro-btn-glass inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold text-rose-600 dark:text-rose-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear History</span>
              </button>
            )}
          </div>
          {history.length === 0 ? (
            <EmptySectionState
              title="No watch history"
              description="Your viewing history will appear here."
            />
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {history.map((item) => (
                <div
                  key={`${item.animeId}-${item.episodeId}`}
                  className="kuro-card-glass-rim flex items-center justify-between gap-4 rounded-2xl p-3.5"
                >
                  <Link
                    to={`/watch/${item.animeId}/${encodeURIComponent(item.episodeId)}?ep=${item.episodeNumber}`}
                    className="flex min-w-0 flex-1 items-center gap-3.5"
                  >
                    <AnimeImage
                      src={item.coverImage}
                      alt={item.title}
                      className="h-16 w-12 shrink-0 rounded-xl object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{item.title}</p>
                      <p className="text-xs text-slate-600 dark:text-slate-400">Episode {item.episodeNumber}</p>
                    </div>
                  </Link>
                  <button
                    type="button"
                    onClick={() => removeHistoryItem(item.animeId)}
                    className="kuro-btn-glass flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-300"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeSection === 'general-settings' && (
        <div className="space-y-6">
          {/* User Account / Profile Card */}
          <section className="kuro-liquid-glass rounded-3xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => (user ? setShowAvatarGallery(true) : openAuthModal())}
                  className="group relative h-16 w-16 shrink-0 overflow-hidden rounded-2xl border border-purple-400/35 bg-slate-100 dark:bg-[#080910]"
                >
                  <AnimeImage
                    src={preferences.photoURL}
                    alt={preferences.displayName}
                    variant="avatar"
                    className="h-full w-full object-cover object-top"
                  />
                  <span className="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity">
                    <Camera className="h-4 w-4 text-white" />
                  </span>
                </button>
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">{preferences.displayName}</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {user ? `Signed in as ${user.email}` : 'Guest / Not signed in'}
                  </p>
                  {avatarSavedToast && (
                    <p className="mt-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">Avatar updated</p>
                  )}
                </div>
              </div>

              {user ? (
                <button
                  type="button"
                  onClick={() => setShowAvatarGallery(true)}
                  className="kuro-btn-glass min-h-[42px] rounded-full px-5 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
                >
                  Change Avatar
                </button>
              ) : (
                <button
                  type="button"
                  onClick={openAuthModal}
                  className="kuro-btn-primary min-h-[42px] rounded-full px-5 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
                >
                  Sign In
                </button>
              )}
            </div>

            <form onSubmit={handleSaveProfile} className="border-t border-slate-200 dark:border-white/[0.08] pt-4 space-y-2.5">
              <label htmlFor="settings-display-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Display Name
              </label>
              <div className="flex gap-2 max-w-md">
                <input
                  id="settings-display-name"
                  type="text"
                  maxLength={60}
                  value={nameInput}
                  onChange={(e) => {
                    setNameInput(e.target.value);
                    if (nameError) setNameError(null);
                  }}
                  placeholder="Enter display name (2-60 chars)"
                  className="kuro-liquid-input h-11 flex-1 rounded-full px-4 text-sm"
                />
                <button
                  type="submit"
                  disabled={nameSaving}
                  className="kuro-btn-glass inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-5 text-xs font-semibold disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  {nameSaving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-violet-600 dark:text-purple-300" />
                  ) : savedToast ? (
                    <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    'Save'
                  )}
                </button>
              </div>
              {nameError && (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-300">{nameError}</p>
              )}
              {savedToast && (
                <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">Display name saved.</p>
              )}
            </form>
          </section>

          {/* Audio & Playback Preferences */}
          <section className="kuro-liquid-glass rounded-[28px] p-5 sm:p-6 space-y-6">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">Default Audio Language</h3>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                Choose your preferred audio track for streaming.
              </p>
            </div>
            <div className="kuro-segment-track inline-flex flex-wrap rounded-full p-1 gap-1">
              <button
                type="button"
                onClick={() => updatePreferences({ preferredAudio: 'sub' })}
                className={`rounded-full px-4 py-2 text-xs font-semibold ${
                  preferences.preferredAudio === 'sub' ? 'kuro-segment-active' : 'kuro-segment-idle'
                }`}
              >
                Japanese (Sub)
              </button>
              <button
                type="button"
                onClick={() => updatePreferences({ preferredAudio: 'dub' })}
                className={`rounded-full px-4 py-2 text-xs font-semibold ${
                  preferences.preferredAudio === 'dub' ? 'kuro-segment-active' : 'kuro-segment-idle'
                }`}
              >
                English (Dub)
              </button>
              <button
                type="button"
                onClick={() => updatePreferences({ preferredAudio: 'hindi' })}
                className={`rounded-full px-4 py-2 text-xs font-semibold ${
                  preferences.preferredAudio === 'hindi' ? 'kuro-segment-amber' : 'kuro-segment-idle'
                }`}
              >
                Hindi (Dub)
              </button>
            </div>

            <div className="border-t border-slate-200 dark:border-white/[0.08] pt-5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Auto Next Episode</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Automatically advance to the next episode after playback finishes.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => updatePreferences({ autoNext: !preferences.autoNext })}
                  className={`min-h-[42px] rounded-full px-5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 ${
                    preferences.autoNext ? 'kuro-btn-active' : 'kuro-btn-glass'
                  }`}
                >
                  Auto Play Next Episode: {preferences.autoNext ? 'Enabled' : 'Disabled'}
                </button>
              </div>
            </div>
          </section>

          {/* Dynamic Loading Preferences */}
          <section className="kuro-liquid-glass rounded-[28px] p-5 sm:p-6 space-y-6">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Dynamic Loading Themes</h3>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                Choose your preferred loading theme style, toggle effects, or lightweight mode.
              </p>
            </div>

            <div className="space-y-3">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Preferred Loading Theme</label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => updatePreferences({ loadingTheme: 'default' })}
                  className={`rounded-2xl p-3 text-left text-xs font-semibold transition-all ${
                    !preferences.loadingTheme || preferences.loadingTheme === 'default'
                      ? 'kuro-btn-active'
                      : 'kuro-btn-glass'
                  }`}
                >
                  <span className="block font-bold">Follow Global Default</span>
                  <span className="block text-[10px] opacity-75">Admin default theme</span>
                </button>
                {LOADING_STYLE_DEFINITIONS.map((st) => {
                  const active = preferences.loadingTheme === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => updatePreferences({ loadingTheme: st.id })}
                      className={`rounded-2xl p-3 text-left text-xs font-semibold transition-all ${
                        active ? 'kuro-btn-active' : 'kuro-btn-glass'
                      }`}
                    >
                      <span className="block font-bold">{st.name}</span>
                      <span className="block text-[10px] opacity-75 truncate">{st.tagline}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-slate-200 dark:border-white/[0.08] pt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">Loading Animations</h4>
                <button
                  type="button"
                  onClick={() =>
                    updatePreferences({
                      loadingAnimationsEnabled: !(preferences.loadingAnimationsEnabled ?? true),
                    })
                  }
                  className={`w-full min-h-[42px] rounded-full px-4 py-2 text-xs font-semibold ${
                    (preferences.loadingAnimationsEnabled ?? true) ? 'kuro-btn-active' : 'kuro-btn-glass'
                  }`}
                >
                  Animations: {(preferences.loadingAnimationsEnabled ?? true) ? 'Enabled' : 'Disabled'}
                </button>
              </div>

              <div className="space-y-2">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">Lightweight Mode</h4>
                <button
                  type="button"
                  onClick={() =>
                    updatePreferences({
                      loadingLightweightMode: !(preferences.loadingLightweightMode ?? false),
                    })
                  }
                  className={`w-full min-h-[42px] rounded-full px-4 py-2 text-xs font-semibold ${
                    (preferences.loadingLightweightMode ?? false) ? 'kuro-btn-active' : 'kuro-btn-glass'
                  }`}
                >
                  Lightweight Mode: {(preferences.loadingLightweightMode ?? false) ? 'Active (Low-End)' : 'Standard'}
                </button>
              </div>
            </div>
          </section>

          {/* Theme Selector */}
          <section className="kuro-liquid-glass rounded-[28px] p-5 sm:p-6">
            <ThemeSelector />
          </section>
        </div>
      )}

      {activeSection === 'notifications' && (
        <NotificationScheduleSection
          browserNotifPermission={browserNotifPermission}
          onBrowserPermissionChange={setBrowserNotifPermission}
        />
      )}

      {ADVANCED_SECTIONS.has(activeSection as AdvancedSettingsCategory) && (
        <AdvancedSettingsSection category={activeSection as AdvancedSettingsCategory} />
      )}

      {activeSection === 'about' && (
        <div className="space-y-6">
          <section className="kuro-liquid-sheet relative overflow-hidden rounded-[28px] border border-red-500/25 p-6 sm:p-8">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-16 -top-16 h-60 w-60 rounded-full bg-red-600/20 blur-3xl"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-20 left-6 h-52 w-52 rounded-full bg-red-600/10 blur-3xl"
            />
            <div className="relative z-10 flex flex-col items-center text-center sm:flex-row sm:items-start sm:text-left gap-6">
              <div className="relative h-24 w-24 sm:h-28 sm:w-28 shrink-0 overflow-hidden rounded-[26px] border border-red-500/50 bg-black shadow-[0_0_28px_rgba(239,68,68,0.36)]">
                <img
                  src={ASSETS.officialLogo}
                  alt="CINEFLIX Official Logo"
                  className="h-full w-full object-cover object-center"
                />
              </div>
              <div className="flex-1 space-y-3">
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
                  <h2 className="font-display text-2xl sm:text-3xl font-black tracking-tight text-slate-900 dark:text-white">
                    <span>CINE</span>
                    <span className="text-red-600 dark:text-red-500">FLIX</span>
                  </h2>
                  <span className="kuro-liquid-pill rounded-full border-red-500/45 bg-red-500/15 px-3 py-1 text-xs font-bold text-red-700 dark:text-red-200 tabular-nums">
                    v{APP_VERSION_NAME} · Build {CURRENT_CLIENT_VERSION_CODE}
                  </span>
                </div>
                <p className="text-xs font-bold uppercase tracking-[0.22em] text-slate-600 dark:text-slate-300">
                  Movies • Anime • Series
                </p>
                <p className="max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  CINEFLIX is a modern cinema and anime streaming platform built for seamless
                  playback on Android and Web—featuring multi-profile household accounts with Kids
                  Mode, movies, trending anime, offline downloads, and cloud sync.
                </p>

                <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-2 lg:grid-cols-3 text-left">
                  <div className="kuro-card-glass-rim rounded-2xl px-4 py-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-red-500">
                      Developer
                    </p>
                    <p className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
                      Rifat Hossain
                    </p>
                  </div>

                  <div className="kuro-card-glass-rim rounded-2xl px-4 py-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      App Version
                    </p>
                    <p className="mt-1 text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                      v{APP_VERSION_NAME} (Code {CURRENT_CLIENT_VERSION_CODE})
                    </p>
                  </div>

                  <a
                    href="https://t.me/rifat_hossain125"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="kuro-card-glass-rim group flex items-center justify-between rounded-2xl px-4 py-3 transition hover:border-red-500/45"
                  >
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-500">
                        Telegram Support
                      </p>
                      <p className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
                        @rifat_hossain125
                      </p>
                    </div>
                    <div className="flex h-8 w-8 items-center justify-center rounded-full border border-sky-500/35 bg-sky-500/15 text-sky-400 group-hover:scale-105 transition-transform">
                      <Send className="h-3.5 w-3.5" />
                    </div>
                  </a>

                  <div className="kuro-card-glass-rim rounded-2xl px-4 py-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-500">
                      Streaming Server
                    </p>
                    <p className="mt-1 text-xs font-bold text-slate-900 dark:text-white">
                      AnimeWorld India &amp; IMDbPlay
                    </p>
                  </div>

                  <div className="kuro-card-glass-rim rounded-2xl px-4 py-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Android Package
                    </p>
                    <p className="mt-1 text-xs font-mono text-slate-900 dark:text-white">
                      com.kurostream.app
                    </p>
                  </div>

                  <a
                    href="https://t.me/rifat_hossain125"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="kuro-crimson-cta flex items-center justify-center gap-2 rounded-2xl px-4 py-3 text-xs font-bold"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>Contact Support</span>
                    <ExternalLink className="h-3 w-3 opacity-80" />
                  </a>
                </div>

                <div className="border-t border-slate-200/80 dark:border-white/[0.08] pt-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>© 2026 CINEFLIX. All rights reserved.</span>
                  <span>Movies • Anime • Series</span>
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {EXTENDED_SECTIONS.has(activeSection as ExtendedSettingsCategory) && (
        <ExtendedSettingsSection category={activeSection as ExtendedSettingsCategory} />
      )}

      {activeSection === 'admin' && isAdmin && (
        <div className="space-y-6">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">Admin Dashboard</h2>
          <AdminDashboardSection />
        </div>
      )}

      {/* Modals */}
      <AvatarGalleryModal
        isOpen={showAvatarGallery}
        currentAvatarUrl={preferences.photoURL}
        displayName={preferences.displayName}
        onClose={() => setShowAvatarGallery(false)}
        onSave={handleSaveAvatar}
      />

      <DownloadManagerModal
        isOpen={showDownloadManager}
        onClose={() => setShowDownloadManager(false)}
        onPlayOffline={(item) => setOfflinePlayerItem(item)}
      />

      <OfflinePlayerModal
        item={offlinePlayerItem}
        onClose={() => setOfflinePlayerItem(null)}
      />

      <ProfileSwitcherModal
        isOpen={profileSwitcherOpen}
        onClose={() => setProfileSwitcherOpen(false)}
      />
    </div>
  );
};

interface SettingsMenuRowProps {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  value?: string;
  accent?: 'default' | 'amber';
  onClick: () => void;
}

const SettingsMenuRow: React.FC<SettingsMenuRowProps> = ({
  icon: Icon,
  title,
  value,
  accent = 'default',
  onClick,
}) => (
  <button
    type="button"
    onClick={onClick}
    className="group flex min-h-[54px] w-full items-center justify-between gap-3 px-4 sm:px-5 py-3.5 text-left transition-colors hover:bg-slate-100/70 dark:hover:bg-white/[0.04]"
  >
    <div className="flex items-center gap-3.5 min-w-0">
      <Icon
        className={`h-5 w-5 shrink-0 ${
          accent === 'amber'
            ? 'text-amber-500 dark:text-amber-400'
            : 'text-slate-600 dark:text-slate-300 group-hover:text-red-500 dark:group-hover:text-red-400'
        } transition-colors`}
      />
      <span className="truncate text-sm font-semibold text-slate-900 dark:text-white">
        {title}
      </span>
    </div>
    <div className="flex items-center gap-2 shrink-0">
      {value !== undefined && (
        <span className="max-w-[140px] truncate text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
          {value}
        </span>
      )}
      <ChevronRight className="h-4 w-4 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
    </div>
  </button>
);

const EmptySectionState: React.FC<{ title: string; description: string }> = ({
  title,
  description,
}) => (
  <div className="kuro-liquid-glass rounded-3xl p-12 text-center">
    <h3 className="text-base font-semibold text-slate-900 dark:text-white">{title}</h3>
    <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{description}</p>
    <Link
      to="/anime"
      className="kuro-crimson-cta mt-4 inline-flex min-h-[44px] items-center rounded-full px-6 py-2 text-sm font-semibold"
    >
      Explore Anime Catalog
    </Link>
  </div>
);
