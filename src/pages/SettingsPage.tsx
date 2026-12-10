import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bookmark,
  Camera,
  Check,
  Clock,
  Download,
  HardDrive,
  Heart,
  Info,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Settings2,
  ShieldCheck,
  Trash2,
  User,
  WifiOff,
  Sliders,
} from 'lucide-react';
import { AdminDashboardSection } from '@/src/components/AdminDashboardSection';
import { AnimeImage } from '@/src/components/AnimeImage';
import { AvatarGalleryModal } from '@/src/components/AvatarGalleryModal';
import {
  DownloadManagerModal,
  formatDownloadBytes,
  formatDownloadSpeed,
} from '@/src/components/DownloadManagerModal';
import { OfflinePlayerModal } from '@/src/components/OfflinePlayerModal';
import { ThemeModeSelector, ThemeSelector } from '@/src/components/ThemeSelector';
import { ASSETS } from '@/src/config/env';
import { LOADING_STYLE_DEFINITIONS } from '@/src/services/dynamicLoadingService';
import { useAuth } from '@/src/context/AuthContext';
import { CURRENT_CLIENT_VERSION_CODE } from '@/src/services/updateService';
import {
  cancelOrDeleteDownload,
  getStoredDownloads,
  pauseDownload,
  resumeDownload,
  retryDownload,
  type DownloadItem,
} from '@/src/services/downloadService';

type SettingsSectionId =
  | 'overview'
  | 'continue'
  | 'downloads'
  | 'watchlist'
  | 'favorites'
  | 'history'
  | 'general-settings'
  | 'about'
  | 'admin';

export const SettingsPage: React.FC = () => {
  const {
    user,
    authReady,
    isAdmin,
    preferences,
    watchlist,
    favorites,
    history,
    openAuthModal,
    updatePreferences,
    removeHistoryItem,
    clearHistory,
  } = useAuth();

  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeSection = (searchParams.get('section') as SettingsSectionId) || 'overview';

  const [downloads, setDownloads] = useState<DownloadItem[]>(() => getStoredDownloads());
  const [showAvatarGallery, setShowAvatarGallery] = useState(false);
  const [avatarSavedToast, setAvatarSavedToast] = useState(false);
  const [nameInput, setNameInput] = useState(preferences.displayName);
  const [nameSaving, setNameSaving] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState(false);
  const [showDownloadManager, setShowDownloadManager] = useState(false);
  const [offlinePlayerItem, setOfflinePlayerItem] = useState<DownloadItem | null>(null);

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
      <div className="kuro-liquid-sheet flex items-center justify-between gap-4 rounded-[28px] p-5 sm:p-6">
        <div className="flex items-center gap-3.5">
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
            className="kuro-btn-glass flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div>
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-purple-600/15 to-pink-600/10 dark:from-purple-600/25 dark:to-pink-600/20 text-violet-700 dark:text-purple-300 border border-purple-500/30 dark:border-purple-500/35">
                <Settings2 className="h-4 w-4" />
              </span>
              <h1 className="font-display text-xl sm:text-2xl font-black text-slate-900 dark:text-white">KuroStream Settings</h1>
            </div>
            <p className="mt-0.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              {activeSection === 'overview'
                ? 'Manage your theme mode, streaming library, playback preferences, and account settings.'
                : `Viewing ${activeSection.replace('-', ' ')}`}
            </p>
          </div>
        </div>

        {activeSection !== 'overview' && (
          <button
            type="button"
            onClick={() => setSection('overview')}
            className="kuro-btn-glass inline-flex min-h-[42px] items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-violet-700 dark:text-purple-300 whitespace-nowrap shrink-0"
          >
            <span>All Settings</span>
          </button>
        )}
      </div>

      {/* Overview Dashboard Menu Grid (when activeSection === 'overview') */}
      {activeSection === 'overview' && (
        <div className="space-y-8">
          {/* APPEARANCE & THEME MODE */}
          <section className="space-y-3">
            <h2 className="font-display text-sm font-bold text-violet-700 dark:text-violet-300 px-1">
              Appearance
            </h2>
            <div className="kuro-liquid-glass rounded-[28px] p-5 sm:p-6">
              <ThemeModeSelector />
            </div>
          </section>

          {/* MY LIBRARY */}
          <section className="space-y-3">
            <h2 className="font-display text-sm font-bold text-violet-700 dark:text-violet-300 px-1">
              My Library
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <SettingsCard
                icon={Play}
                title="Continue Watching"
                subtitle={`${history.length} active show${history.length === 1 ? '' : 's'}`}
                badge={history.length}
                onClick={() => setSection('continue')}
              />
              <SettingsCard
                icon={Download}
                title="Downloads"
                subtitle={`${completedDownloadsCount} ready · ${formatDownloadBytes(totalDownloadsBytes)}`}
                badge={downloads.length}
                onClick={() => setSection('downloads')}
              />
              <SettingsCard
                icon={Bookmark}
                title="Watchlist"
                subtitle={`${watchlist.length} saved anime`}
                badge={watchlist.length}
                onClick={() => setSection('watchlist')}
              />
              <SettingsCard
                icon={Heart}
                title="Favorites"
                subtitle={`${favorites.length} favorited items`}
                badge={favorites.length}
                onClick={() => setSection('favorites')}
              />
              <SettingsCard
                icon={Clock}
                title="Watch History"
                subtitle={`${history.length} watched entries`}
                badge={history.length}
                onClick={() => setSection('history')}
              />
            </div>
          </section>

          {/* APP SETTINGS */}
          <section className="space-y-3">
            <h2 className="font-display text-sm font-bold text-violet-700 dark:text-violet-300 px-1">
              App Settings
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <SettingsCard
                icon={User}
                title="General Settings"
                subtitle="Display name, avatar & profile info"
                onClick={() => setSection('general-settings')}
              />
              <SettingsCard
                icon={Settings2}
                title="Playback & Audio"
                subtitle={`Audio: ${preferences.preferredAudio.toUpperCase()} · Auto Next: ${preferences.autoNext ? 'On' : 'Off'}`}
                onClick={() => setSection('general-settings')}
              />
              <SettingsCard
                icon={Sliders}
                title="Custom Themes & Accent Colors"
                subtitle="Personalize Dark/Light mode and accent color themes"
                onClick={() => setSection('general-settings')}
              />
            </div>
          </section>

          {/* ADMINISTRATION */}
          {isAdmin && (
            <section className="space-y-3">
              <h2 className="font-display text-sm font-bold text-amber-600 dark:text-amber-300 px-1">
                Administration
              </h2>
              <div className="grid grid-cols-1 gap-3">
                <SettingsCard
                  icon={ShieldCheck}
                  title="Admin Dashboard"
                  subtitle="System telemetry, presence metrics, and user management"
                  badge="Admin"
                  onClick={() => setSection('admin')}
                />
              </div>
            </section>
          )}

          {/* ABOUT KUROSTREAM */}
          <section className="space-y-3">
            <h2 className="font-display text-sm font-bold text-violet-700 dark:text-violet-300 px-1">
              About
            </h2>
            <button
              type="button"
              onClick={() => setSection('about')}
              className="kuro-card-glass-rim group flex w-full items-center justify-between gap-4 rounded-3xl p-5 text-left transition-all duration-300"
            >
              <div className="flex items-center gap-4 min-w-0">
                <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-2xl border border-purple-400/45 bg-slate-100 dark:bg-[#080910] shadow-[0_0_20px_rgba(168,85,247,0.28)] dark:shadow-[0_0_20px_rgba(168,85,247,0.42)] transition-transform duration-300 group-hover:scale-105">
                  <img
                    src={ASSETS.officialLogo}
                    alt="KuroStream Official Logo"
                    className="h-full w-full object-cover object-center"
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-white group-hover:text-violet-700 dark:group-hover:text-purple-300 transition-colors">
                      About KuroStream
                    </h3>
                    <span className="font-mono text-[11px] font-semibold text-violet-700 dark:text-purple-300 tabular-nums">
                      v2.0.1 · Build {CURRENT_CLIENT_VERSION_CODE}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    Official app info, streaming architecture &amp; release details
                  </p>
                </div>
              </div>
              <Info className="h-5 w-5 shrink-0 text-slate-500 dark:text-slate-400 group-hover:text-violet-700 dark:group-hover:text-purple-300 transition-colors" />
            </button>
          </section>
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
                            className="h-full rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500"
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
                                className="h-full bg-gradient-to-r from-violet-500 to-fuchsia-500"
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
                  <div className="aspect-[2/3] overflow-hidden rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-100 dark:bg-[#080910] group-hover:border-pink-500/50 transition-colors">
                    <AnimeImage
                      src={item.coverImage}
                      alt={item.title}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  </div>
                  <p className="mt-2 truncate text-sm font-semibold text-slate-800 dark:text-slate-100 group-hover:text-pink-600 dark:group-hover:text-pink-300">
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

      {activeSection === 'about' && (
        <div className="space-y-6">
          <section className="kuro-liquid-sheet relative overflow-hidden rounded-[28px] p-6 sm:p-8">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-violet-600/15 dark:bg-violet-600/20 blur-3xl"
            />
            <div className="relative z-10 flex flex-col items-center text-center sm:flex-row sm:items-start sm:text-left gap-6">
              <div className="relative h-24 w-24 sm:h-28 sm:w-28 shrink-0 overflow-hidden rounded-[26px] border border-violet-400/50 bg-slate-100 dark:bg-[#120e1e] shadow-[0_0_24px_rgba(168,85,247,0.28)] dark:shadow-[0_0_32px_rgba(168,85,247,0.48),0_0_20px_rgba(236,72,153,0.28)]">
                <img
                  src={ASSETS.officialLogo}
                  alt="KuroStream Official Logo"
                  className="h-full w-full object-cover object-center"
                />
              </div>
              <div className="flex-1 space-y-3">
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
                  <h2 className="font-display text-2xl font-black tracking-tight text-slate-900 dark:text-white">
                    <span className="text-slate-900 dark:text-white">Kuro</span>
                    <span className="bg-gradient-to-r from-violet-600 via-fuchsia-600 to-pink-600 dark:from-violet-300 dark:via-fuchsia-300 dark:to-pink-300 bg-clip-text text-transparent">
                      Stream
                    </span>
                  </h2>
                  <span className="kuro-liquid-pill rounded-full border-violet-400/40 bg-violet-500/15 dark:bg-violet-500/20 px-3 py-1 text-xs font-bold text-violet-700 dark:text-violet-200 tabular-nums">
                    v2.0.1 (Build {CURRENT_CLIENT_VERSION_CODE})
                  </span>
                </div>
                <p className="max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  KuroStream is a Liquid Glass anime streaming platform engineered for smooth playback
                  across Web and Android, powered by AnimeWorld India with offline downloads, daily
                  check-in XP rewards, and community feeds.
                </p>
                <div className="grid grid-cols-1 gap-2.5 pt-2 sm:grid-cols-2 text-left">
                  <div className="kuro-card-glass-rim rounded-2xl px-3.5 py-2.5">
                    <p className="text-[11px] font-semibold text-amber-600 dark:text-amber-300">
                      Streaming Server
                    </p>
                    <p className="mt-0.5 text-xs font-bold text-slate-900 dark:text-white">AnimeWorld India</p>
                  </div>
                  <div className="kuro-card-glass-rim rounded-2xl px-3.5 py-2.5">
                    <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      Android Package
                    </p>
                    <p className="mt-0.5 text-xs font-mono text-slate-900 dark:text-white">com.kurostream.app</p>
                  </div>
                </div>
                <p className="pt-1 text-xs text-slate-500">
                  Metadata powered by AniList · Cloud sync powered by Firebase.
                </p>
              </div>
            </div>
          </section>
        </div>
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
    </div>
  );
};

interface SettingsCardProps {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  subtitle: string;
  badge?: string | number;
  onClick: () => void;
}

const SettingsCard: React.FC<SettingsCardProps> = ({
  icon: Icon,
  title,
  subtitle,
  badge,
  onClick,
}) => (
  <button
    type="button"
    onClick={onClick}
    className="kuro-card-glass-rim group relative flex items-start gap-4 rounded-3xl p-5 text-left transition-all duration-300 hover:-translate-y-0.5"
  >
    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-purple-600/15 to-pink-600/10 dark:from-purple-600/30 dark:to-pink-600/20 text-violet-700 dark:text-purple-300 border border-purple-500/30 dark:border-purple-500/35 transition-transform duration-300 group-hover:scale-110">
      <Icon className="h-6 w-6" />
    </div>
    <div className="min-w-0 flex-1">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-display truncate text-base font-bold text-slate-900 dark:text-white group-hover:text-violet-700 dark:group-hover:text-purple-300 transition-colors">
          {title}
        </h3>
        {badge !== undefined && (
          <span className="shrink-0 rounded-full bg-purple-500/12 dark:bg-purple-500/20 px-2.5 py-0.5 text-xs font-semibold text-violet-700 dark:text-purple-300 border border-purple-500/25 dark:border-purple-500/30 tabular-nums">
            {badge}
          </span>
        )}
      </div>
      <p className="mt-1 line-clamp-2 text-xs text-slate-600 dark:text-slate-400">{subtitle}</p>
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
      className="kuro-btn-primary mt-4 inline-flex min-h-[44px] items-center rounded-full px-6 py-2 text-sm font-semibold"
    >
      Explore Anime Catalog
    </Link>
  </div>
);
