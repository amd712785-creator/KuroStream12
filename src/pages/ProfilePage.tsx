import React, { Suspense, lazy, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  Camera,
  Check,
  ChevronRight,
  Crown,
  Download,
  Flame,
  HardDrive,
  Info,
  LogOut,
  Pause,
  Play,
  RefreshCw,
  Search,
  Send,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Trophy,
  User,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { AchievementsSection } from '@/src/components/AchievementsSection';
import { AnimeImage } from '@/src/components/AnimeImage';
import { OptimizedBannerImage } from '@/src/components/OptimizedBannerImage';
import { ProfileSwitcherModal } from '@/src/components/ProfileSwitcherModal';
import { StreakCalendarSection } from '@/src/components/StreakCalendarSection';
import { handleTelegramSupportClick } from '@/src/components/TelegramSupportButton';
import { DailyCheckinSection } from '@/src/components/DailyCheckinSection';
import { ProfileFramesSection } from '@/src/components/ProfileFramesSection';
import { UserLevelBadge } from '@/src/components/UserLevelXpSection';
import { useAuth } from '@/src/context/AuthContext';

const AdminDashboardSection = lazy(() =>
  import('@/src/components/AdminDashboardSection').then((m) => ({
    default: m.AdminDashboardSection,
  }))
);
const AvatarGalleryModal = lazy(() =>
  import('@/src/components/AvatarGalleryModal').then((m) => ({
    default: m.AvatarGalleryModal,
  }))
);
const DownloadManagerModal = lazy(() =>
  import('@/src/components/DownloadManagerModal').then((m) => ({
    default: m.DownloadManagerModal,
  }))
);
const OfflinePlayerModal = lazy(() =>
  import('@/src/components/OfflinePlayerModal').then((m) => ({
    default: m.OfflinePlayerModal,
  }))
);

function formatDownloadBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}
import {
  ACHIEVEMENT_BADGES,
  formatWatchDuration,
  getEffectiveCurrentStreak,
  MAX_EQUIPPED_BADGES,
  resolveEffectiveBadges,
} from '@/src/services/achievementService';
import {
  cancelOrDeleteDownload,
  getStoredDownloads,
  pauseDownload,
  resumeDownload,
  retryDownload,
  type DownloadItem,
} from '@/src/services/downloadService';

type ProfileSection =
  | 'overview'
  | 'checkin'
  | 'frames'
  | 'streak'
  | 'achievements'
  | 'continue'
  | 'downloads'
  | 'watchlist'
  | 'favorites'
  | 'history'
  | 'admin';

type ProfileThemeAccentSpec = {
  border: string;
  avatarRing: string;
};

const PROFILE_THEME_ACCENTS: Record<string, ProfileThemeAccentSpec> = {
  purple: {
    border: 'border-purple-500/35 shadow-[0_0_52px_-12px_rgba(168,85,247,0.3)]',
    avatarRing: 'border-purple-400 shadow-[0_0_28px_rgba(168,85,247,0.5)] focus-visible:ring-purple-400',
  },
  red: {
    border: 'border-rose-500/35 shadow-[0_0_52px_-12px_rgba(244,63,94,0.3)]',
    avatarRing: 'border-rose-400 shadow-[0_0_28px_rgba(244,63,94,0.5)] focus-visible:ring-rose-400',
  },
  blue: {
    border: 'border-blue-500/35 shadow-[0_0_52px_-12px_rgba(59,130,246,0.3)]',
    avatarRing: 'border-blue-400 shadow-[0_0_28px_rgba(59,130,246,0.5)] focus-visible:ring-blue-400',
  },
  pink: {
    border: 'border-pink-500/35 shadow-[0_0_52px_-12px_rgba(236,72,153,0.3)]',
    avatarRing: 'border-pink-400 shadow-[0_0_28px_rgba(236,72,153,0.5)] focus-visible:ring-pink-400',
  },
  gold: {
    border: 'border-amber-500/35 shadow-[0_0_52px_-12px_rgba(245,158,11,0.3)]',
    avatarRing: 'border-amber-400 shadow-[0_0_28px_rgba(245,158,11,0.5)] focus-visible:ring-amber-400',
  },
  cyan: {
    border: 'border-cyan-500/35 shadow-[0_0_52px_-12px_rgba(6,182,212,0.3)]',
    avatarRing: 'border-cyan-400 shadow-[0_0_28px_rgba(6,182,212,0.5)] focus-visible:ring-cyan-400',
  },
  emerald: {
    border: 'border-emerald-500/35 shadow-[0_0_52px_-12px_rgba(16,185,129,0.3)]',
    avatarRing: 'border-emerald-400 shadow-[0_0_28px_rgba(16,185,129,0.5)] focus-visible:ring-emerald-400',
  },
};

export const ProfilePage: React.FC = () => {
  const {
    user,
    isAdmin,
    firebaseEnabled,
    preferences,
    profiles,
    activeProfile,
    isKidsProfile,
    watchlist,
    favorites,
    favoriteCharacters,
    history,
    watchStats,
    equippedBadges,
    equippingBadgeId,
    openAuthModal,
    signOut,
    updatePreferences,
    updateProfileSlot,
    toggleWatchlist,
    toggleFavorite,
    toggleEquipBadge,
    removeHistoryItem,
    clearHistory,
  } = useAuth();

  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = (searchParams.get('tab') as ProfileSection) || 'overview';

  const [downloads, setDownloads] = useState<DownloadItem[]>(() => getStoredDownloads());
  const [showAvatarGallery, setShowAvatarGallery] = useState(false);
  const [showProfileSwitcher, setShowProfileSwitcher] = useState(false);
  const [avatarSavedToast, setAvatarSavedToast] = useState(false);
  const [showDownloadManager, setShowDownloadManager] = useState(false);
  const [offlinePlayerItem, setOfflinePlayerItem] = useState<DownloadItem | null>(null);
  const [downloadsFilter, setDownloadsFilter] = useState<'all' | 'completed' | 'active'>('all');

  const [watchlistQuery, setWatchlistQuery] = useState('');
  const [watchlistSort, setWatchlistSort] = useState<'recent' | 'title'>('recent');
  const [favoritesQuery, setFavoritesQuery] = useState('');
  const [favoritesSort, setFavoritesSort] = useState<'recent' | 'title'>('recent');

  const profileAccent =
    PROFILE_THEME_ACCENTS[preferences.themeColor || 'purple'] || PROFILE_THEME_ACCENTS.purple;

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

  const selectTab = (tab: ProfileSection) => {
    if (tab === 'admin' && !isAdmin) return;
    if (tab === 'overview') {
      setSearchParams({}, { replace: true });
    } else {
      setSearchParams({ tab }, { replace: true });
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveAvatar = async (photoURL: string) => {
    if (!user) {
      openAuthModal();
      throw new Error('Please sign in to save your profile picture.');
    }
    if (activeProfile.isPrimary) {
      await updatePreferences({ photoURL });
    } else {
      await updateProfileSlot(activeProfile.id, { avatarUrl: photoURL });
    }
    setAvatarSavedToast(true);
    window.setTimeout(() => setAvatarSavedToast(false), 2500);
  };

  const displayAvatar = user ? activeProfile.avatarUrl : preferences.photoURL;
  const displayProfileName = user ? activeProfile.name : preferences.displayName;

  const completedDownloadsCount = downloads.filter((d) => d.status === 'completed').length;
  const totalDownloadsBytes = downloads.reduce(
    (sum, d) => sum + (d.status === 'completed' ? d.fileSize || d.downloadedBytes : d.downloadedBytes),
    0
  );

  const totalEpisodesCount = watchStats.totalEpisodesCompleted || 0;
  const watchTimeFormatted = formatWatchDuration(watchStats.totalWatchSeconds || 0, 'long');
  const currentStreak = getEffectiveCurrentStreak(watchStats);
  const effectiveBadges = resolveEffectiveBadges(watchStats, isAdmin);
  const unlockedBadgesCount = effectiveBadges.filter((b) => b.progress.unlocked).length;
  const totalBadgesCount = ACHIEVEMENT_BADGES.length;

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-6 sm:px-6 sm:py-10">
      {/* Cosmic Purple & Obsidian Profile Header (Reference Row 2 Col 4) */}
      <section className={`kuro-liquid-sheet relative overflow-hidden rounded-[28px] p-5 sm:p-7 ${profileAccent.border}`}>
        {preferences.bannerURL ? (
          <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
            <OptimizedBannerImage
              src={preferences.bannerURL}
              alt="Profile Banner Backdrop"
              priority
              className="h-full w-full object-cover filter brightness-[0.34] scale-105"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-[#070512]/80 via-[#05040a]/85 to-black/95 pointer-events-none" />
          </div>
        ) : (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(147,51,234,0.28),transparent_65%),radial-gradient(circle_at_bottom_right,rgba(239,68,68,0.12),transparent_55%)]"
          />
        )}

        {/* Top Corners: Back & Settings */}
        <div className="relative z-10 flex items-center justify-between">
          <button
            type="button"
            onClick={() => (activeTab !== 'overview' ? selectTab('overview') : navigate(-1))}
            aria-label="Back"
            className="kuro-btn-glass flex h-10 w-10 items-center justify-center rounded-full"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>

          <div className="flex items-center gap-2">
            {user && (
              <>
                <button
                  type="button"
                  onClick={() => setShowProfileSwitcher(true)}
                  className="kuro-crimson-pill inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-bold"
                >
                  <Users className="h-3.5 w-3.5" />
                  <span>Switch Profile</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/profile/edit')}
                  className="kuro-glass-chip-dark inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold"
                >
                  <Camera className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Edit Profile</span>
                </button>
              </>
            )}
            <Link
              to="/settings"
              aria-label="Settings"
              className="kuro-btn-glass flex h-10 w-10 items-center justify-center rounded-full"
            >
              <Settings className="h-4.5 w-4.5" />
            </Link>
          </div>
        </div>

        {/* Centered Avatar + Name + Crown + Handle */}
        <div className="relative z-10 mt-2 flex flex-col items-center text-center">
          <button
            type="button"
            onClick={() => (user ? setShowAvatarGallery(true) : openAuthModal())}
            aria-label="Change profile picture"
            className={`group relative h-24 w-24 shrink-0 overflow-hidden rounded-full border-2 bg-[#06070d] transition-transform duration-300 hover:scale-105 focus-visible:outline-none focus-visible:ring-2 ${profileAccent.avatarRing}`}
          >
            <AnimeImage
              src={displayAvatar}
              alt={displayProfileName}
              variant="avatar"
              className="h-full w-full object-cover object-top"
            />
            <span className="absolute inset-0 flex items-center justify-center bg-black/60 opacity-0 transition-opacity group-hover:opacity-100">
              <Camera className="h-6 w-6 text-white" />
            </span>
          </button>

          <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">
            <h1
              className={`font-display text-xl sm:text-2xl font-black tracking-tight ${
                preferences.bannerURL ? 'text-white' : 'text-slate-900 dark:text-white'
              }`}
            >
              {displayProfileName}
            </h1>
            {isKidsProfile ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-red-500/40 bg-red-600/20 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-red-300">
                Kids Mode
              </span>
            ) : (
              <Crown className="h-4.5 w-4.5 text-amber-400 fill-amber-400/80 shrink-0" />
            )}
            <UserLevelBadge />
          </div>

          <p
            className={`mt-0.5 text-xs sm:text-sm truncate max-w-full ${
              preferences.bannerURL ? 'text-slate-300' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {user ? user.email : 'Guest Session · Sign in to sync across devices'}
          </p>

          {preferences.status && (
            <p
              className={`mt-1 text-xs italic truncate max-w-md ${
                preferences.bannerURL ? 'text-slate-200' : 'text-slate-700 dark:text-slate-300/90'
              }`}
            >
              &ldquo;{preferences.status}&rdquo;
            </p>
          )}

          {avatarSavedToast && (
            <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-500 dark:text-emerald-400">
              <Check className="h-3.5 w-3.5" />
              <span>Profile picture updated successfully</span>
            </p>
          )}

          {/* 3-Column Stats Strip */}
          <div className="mt-5 grid w-full max-w-md grid-cols-3 divide-x divide-slate-200/70 dark:divide-white/10 rounded-2xl border border-slate-200/70 dark:border-white/[0.08] bg-slate-100/60 dark:bg-black/45 px-2 py-3 backdrop-blur-md">
            <div className="px-2 text-center">
              <p className={`font-display text-base sm:text-lg font-extrabold tabular-nums ${preferences.bannerURL ? 'text-white' : 'text-slate-900 dark:text-white'}`}>
                {watchTimeFormatted}
              </p>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Watch Time</p>
            </div>
            <button
              type="button"
              onClick={() => selectTab('favorites')}
              className="px-2 text-center transition-opacity hover:opacity-80"
            >
              <p className={`font-display text-base sm:text-lg font-extrabold tabular-nums ${preferences.bannerURL ? 'text-white' : 'text-slate-900 dark:text-white'}`}>
                {favorites.length + favoriteCharacters.length}
              </p>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Favorites</p>
            </button>
            <button
              type="button"
              onClick={() => selectTab('downloads')}
              className="px-2 text-center transition-opacity hover:opacity-80"
            >
              <p className={`font-display text-base sm:text-lg font-extrabold tabular-nums ${preferences.bannerURL ? 'text-white' : 'text-slate-900 dark:text-white'}`}>
                {downloads.length}
              </p>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Downloads</p>
            </button>
          </div>

          {!user && firebaseEnabled && (
            <button
              type="button"
              onClick={openAuthModal}
              className="kuro-crimson-cta mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-full px-6 py-2.5 text-xs sm:text-sm font-bold whitespace-nowrap"
            >
              <User className="h-4 w-4" />
              <span>Sign In / Create Account</span>
            </button>
          )}
        </div>
      </section>

      {/* Subheader if viewing subsection */}
      {activeTab !== 'overview' && (
        <div className="kuro-liquid-glass flex items-center justify-between gap-3 rounded-2xl px-5 py-3.5">
          <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-900 dark:text-white capitalize">
            <span>Viewing: {activeTab.replace('-', ' ')}</span>
          </div>
          <button
            type="button"
            onClick={() => selectTab('overview')}
            className="kuro-btn-glass min-h-[40px] rounded-full px-4 py-1.5 text-xs font-semibold text-purple-700 dark:text-purple-300 whitespace-nowrap shrink-0"
          >
            ← Back to My Profile
          </button>
        </div>
      )}

      {/* Overview Dashboard */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Profile Switcher + Profile Customize + Main Top Menu Items */}
          <section className="kuro-liquid-glass overflow-hidden rounded-[26px] divide-y divide-slate-200/70 dark:divide-white/[0.08]">
            <ProfileMenuRow
              icon={Users}
              title="Switch / Manage Profiles"
              badge={`${activeProfile.name} (${profiles.length}/5)`}
              onClick={() => setShowProfileSwitcher(true)}
            />
            <ProfileMenuLinkRow
              icon={SlidersHorizontal}
              title="Profile Customize"
              badge="ID, Name & Theme"
              to="/profile/customize"
            />
            <ProfileMenuRow
              icon={Flame}
              title="Watch Streak"
              badge={`${currentStreak} Days · ${totalEpisodesCount} eps`}
              onClick={() => selectTab('streak')}
            />
            <ProfileMenuRow
              icon={Sparkles}
              title="Daily Check-in"
              badge="7-Day Streak"
              onClick={() => selectTab('checkin')}
            />
            <ProfileMenuRow
              icon={Award}
              title="Profile Frames"
              badge="8 Styles"
              onClick={() => selectTab('frames')}
            />
            <ProfileMenuRow
              icon={Trophy}
              title="Achievements"
              badge={`${unlockedBadgesCount} / ${totalBadgesCount}`}
              onClick={() => selectTab('achievements')}
            />
            <ProfileMenuLinkRow
              icon={Settings}
              title="Settings"
              to="/settings"
            />
            <ProfileMenuLinkRow
              icon={Info}
              title="About CINEFLIX"
              to="/settings?section=about"
            />
            <ProfileMenuRow
              icon={Send}
              title="Telegram Support"
              badge="@rifat_hossain125"
              onClick={handleTelegramSupportClick}
            />
            {isAdmin && (
              <ProfileMenuRow
                icon={ShieldCheck}
                title="Admin Dashboard"
                badge="Admin"
                tone="amber"
                onClick={() => selectTab('admin')}
              />
            )}
            {user && (
              <ProfileMenuRow
                icon={LogOut}
                title="Log Out"
                tone="danger"
                onClick={signOut}
              />
            )}
          </section>
        </div>
      )}

      {/* SUB-SECTION VIEWS */}
      {activeTab === 'streak' && <StreakCalendarSection stats={watchStats} isAdmin={isAdmin} />}
      {activeTab === 'checkin' && (
        <DailyCheckinSection userData={watchStats as unknown as Record<string, unknown>} onCheckinSuccess={() => {}} />
      )}
      {activeTab === 'frames' && (
        <ProfileFramesSection
          currentFrame={preferences.equippedFrame || 'none'}
          userXp={watchStats.totalWatchSeconds || 0}
          userLevel={1}
          totalEpisodes={watchStats.totalEpisodesCompleted || 0}
          streakCurrent={getEffectiveCurrentStreak(watchStats)}
          watchedAnimeCount={watchStats.watchedAnimeIds?.length || 0}
          onFrameChanged={(f) => updatePreferences({ equippedFrame: f })}
        />
      )}
      {activeTab === 'achievements' && (
        <AchievementsSection
          stats={watchStats}
          isAdmin={isAdmin}
          variant="full"
          equippedBadgeIds={equippedBadges}
          maxEquipped={MAX_EQUIPPED_BADGES}
          onToggleEquipBadge={toggleEquipBadge}
          equippingBadgeId={equippingBadgeId}
        />
      )}

      {activeTab === 'continue' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">Continue Watching ({history.length})</h2>
            {history.length > 0 && (
              <button
                type="button"
                onClick={clearHistory}
                className="kuro-btn-glass inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-rose-600 dark:text-rose-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear History</span>
              </button>
            )}
          </div>

          {history.length === 0 ? (
            <EmptyProfileState
              title="No continue watching history"
              description="Start playing any episode to automatically track your progress here."
            />
          ) : (
            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
              {history.map((item) => {
                const pct =
                  item.durationSeconds > 0
                    ? Math.min(100, Math.round((item.progressSeconds / item.durationSeconds) * 100))
                    : 0;
                return (
                  <div
                    key={`${item.animeId}-${item.episodeId}`}
                    className="kuro-card-glass-rim flex items-center justify-between gap-4 rounded-2xl p-4"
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
                      aria-label="Remove item"
                      className="kuro-btn-glass flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-300"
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

      {activeTab === 'downloads' && (() => {
        const filteredDownloads =
          downloadsFilter === 'completed'
            ? downloads.filter((d) => d.status === 'completed')
            : downloadsFilter === 'active'
              ? downloads.filter((d) => d.status === 'downloading' || d.status === 'queued' || d.status === 'paused' || d.status === 'error')
              : downloads;
        const activeCount = downloads.filter(
          (d) => d.status === 'downloading' || d.status === 'queued' || d.status === 'paused'
        ).length;
        const softQuotaBytes = 8 * 1024 * 1024 * 1024;
        const storagePct = Math.min(
          100,
          Math.max(totalDownloadsBytes > 0 ? 4 : 0, Math.round((totalDownloadsBytes / softQuotaBytes) * 100))
        );

        return (
          <div className="space-y-4">
            {/* Segmented Crimson Pills */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {(
                  [
                    { id: 'all', label: `All (${downloads.length})` },
                    { id: 'completed', label: `Ready (${completedDownloadsCount})` },
                    { id: 'active', label: `Active (${activeCount})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setDownloadsFilter(tab.id)}
                    className={`rounded-full px-4 py-2 text-xs font-bold transition-all ${
                      downloadsFilter === tab.id ? 'kuro-crimson-cta text-white' : 'kuro-glass-chip-dark'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setShowDownloadManager(true)}
                className="kuro-glass-chip-dark inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold"
              >
                <Download className="h-3.5 w-3.5 text-red-500" />
                <span>Download Manager</span>
              </button>
            </div>

            {filteredDownloads.length === 0 ? (
              <EmptyProfileState
                title="No offline downloads"
                description="Download episodes to watch them without an internet connection."
              />
            ) : (
              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                {filteredDownloads.map((item) => {
                  const isCompleted = item.status === 'completed';
                  const isDownloading = item.status === 'downloading';
                  const isQueued = item.status === 'queued';
                  const isPaused = item.status === 'paused';
                  const isError = item.status === 'error';

                  return (
                    <div
                      key={item.id}
                      className="kuro-card-glass-rim flex flex-col justify-between gap-3 rounded-[22px] p-3.5"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="relative h-16 w-24 shrink-0 overflow-hidden rounded-2xl bg-slate-200 dark:bg-[#080910]">
                          <AnimeImage
                            src={item.coverImage}
                            alt={item.animeTitle}
                            className="h-full w-full object-cover"
                          />
                          {isCompleted && (
                            <button
                              type="button"
                              onClick={() => setOfflinePlayerItem(item)}
                              aria-label={`Play ${item.animeTitle} offline`}
                              className="absolute inset-0 flex items-center justify-center bg-black/35 hover:bg-black/50 transition-colors"
                            >
                              <span className="flex h-8 w-8 items-center justify-center rounded-full border border-white/40 bg-black/60 text-white backdrop-blur-sm">
                                <Play className="h-3.5 w-3.5 fill-current translate-x-[1px]" />
                              </span>
                            </button>
                          )}
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="truncate text-sm font-bold text-slate-900 dark:text-white">{item.animeTitle}</p>
                            <span className="shrink-0 font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                              {formatDownloadBytes(item.fileSize || item.downloadedBytes)}
                            </span>
                          </div>
                          <p className="truncate text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                            EP {item.episodeNumber} · {item.audioMode.toUpperCase()}
                          </p>

                          {isCompleted && (
                            <p className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                              <WifiOff className="h-3.5 w-3.5 shrink-0" />
                              <span>Offline Ready</span>
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2 border-t border-slate-200 dark:border-white/[0.06] pt-2.5">
                        {isCompleted && (
                          <button
                            type="button"
                            onClick={() => setOfflinePlayerItem(item)}
                            className="kuro-crimson-cta inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold"
                          >
                            <Play className="h-3.5 w-3.5 fill-current" />
                            <span>Play Offline</span>
                          </button>
                        )}
                        {(isDownloading || isQueued) && (
                          <button
                            type="button"
                            onClick={() => pauseDownload(item.id)}
                            className="kuro-btn-glass min-h-[38px] rounded-full px-3.5 py-1.5 text-xs font-semibold"
                          >
                            Pause
                          </button>
                        )}
                        {isPaused && (
                          <button
                            type="button"
                            onClick={() => resumeDownload(item.id)}
                            className="kuro-crimson-cta min-h-[38px] rounded-full px-4 py-1.5 text-xs font-semibold"
                          >
                            Resume
                          </button>
                        )}
                        {isError && (
                          <button
                            type="button"
                            onClick={() => void retryDownload(item.id)}
                            className="kuro-crimson-cta min-h-[38px] rounded-full px-4 py-1.5 text-xs font-semibold"
                          >
                            Retry
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void cancelOrDeleteDownload(item.id)}
                          aria-label="Delete download"
                          className="kuro-btn-glass flex h-10 w-10 items-center justify-center rounded-full text-rose-600 hover:text-rose-700 dark:text-rose-300 dark:hover:text-rose-200"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Bottom Storage Used Card */}
            <div className="kuro-liquid-glass rounded-[22px] p-4 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                <span className="inline-flex items-center gap-1.5">
                  <HardDrive className="h-4 w-4 text-purple-500" />
                  <span>Storage Used: {formatDownloadBytes(totalDownloadsBytes)}</span>
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                  {completedDownloadsCount} offline ready
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-red-500 via-rose-500 to-purple-500 transition-all duration-300"
                  style={{ width: `${storagePct}%` }}
                />
              </div>
            </div>
          </div>
        );
      })()}

      {activeTab === 'watchlist' && (() => {
        const filteredWatchlist = watchlist
          .filter((w) => w.title.toLowerCase().includes(watchlistQuery.trim().toLowerCase()))
          .sort((a, b) =>
            watchlistSort === 'title' ? a.title.localeCompare(b.title) : b.addedAt - a.addedAt
          );
        return (
          <div className="space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2.5">
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">Watchlist</h2>
                <span className="font-mono text-xs font-semibold text-purple-700 dark:text-purple-300 tabular-nums">
                  ({watchlist.length})
                </span>
              </div>

              {watchlist.length > 0 && (
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="relative flex-1 sm:w-56">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="search"
                      value={watchlistQuery}
                      onChange={(e) => setWatchlistQuery(e.target.value)}
                      placeholder="Filter watchlist..."
                      className="kuro-liquid-input h-10 w-full rounded-full pl-9 pr-3.5 text-xs"
                    />
                  </div>
                  <select
                    value={watchlistSort}
                    onChange={(e) => setWatchlistSort(e.target.value as 'recent' | 'title')}
                    aria-label="Sort watchlist"
                    className="kuro-liquid-input h-10 rounded-full px-3.5 text-xs font-medium"
                  >
                    <option value="recent" className="bg-white text-slate-900 dark:bg-[#080910] dark:text-slate-100">Recently Added</option>
                    <option value="title" className="bg-white text-slate-900 dark:bg-[#080910] dark:text-slate-100">Title A–Z</option>
                  </select>
                </div>
              )}
            </div>

            {watchlist.length === 0 ? (
              <EmptyProfileState
                title="Your watchlist is empty"
                description="Bookmark series or movies while exploring the catalog."
              />
            ) : filteredWatchlist.length === 0 ? (
              <div className="kuro-liquid-glass rounded-3xl p-8 text-center">
                <p className="text-sm text-slate-600 dark:text-slate-300">No watchlist titles match &ldquo;{watchlistQuery}&rdquo;.</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                {filteredWatchlist.map((item) => {
                  const isTmdbMovie =
                    item.format === 'TMDB_MOVIE' && item.animeId > 9_000_000_000;
                  const targetPath = isTmdbMovie
                    ? `/movie/${item.animeId - 9_000_000_000}`
                    : `/anime/${item.animeId}`;
                  return (
                  <div
                    key={item.animeId}
                    className="kuro-card-glass-rim group relative flex flex-col overflow-hidden rounded-2xl p-2"
                  >
                    <Link to={targetPath} className="block">
                      <div className="relative aspect-[2/3] overflow-hidden rounded-xl bg-slate-200 dark:bg-[#080910]">
                        <AnimeImage
                          src={item.coverImage}
                          alt={item.title}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      </div>
                      <p className="mt-2 truncate px-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-purple-700 dark:group-hover:text-purple-300">
                        {item.title}
                      </p>
                    </Link>
                    <button
                      type="button"
                      aria-label={`Remove ${item.title} from watchlist`}
                      title="Remove from watchlist"
                      onClick={() =>
                        void toggleWatchlist({
                          id: item.animeId,
                          title: { romaji: item.title, english: item.title },
                          coverImage: { large: item.coverImage },
                        })
                      }
                      className="absolute right-3.5 top-3.5 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/85 text-slate-200 transition-colors hover:border-rose-400/60 hover:bg-rose-500/25 hover:text-rose-200"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {activeTab === 'favorites' && (() => {
        const filteredFavorites = favorites
          .filter((f) => f.title.toLowerCase().includes(favoritesQuery.trim().toLowerCase()))
          .sort((a, b) =>
            favoritesSort === 'title' ? a.title.localeCompare(b.title) : b.addedAt - a.addedAt
          );
        return (
          <div className="space-y-8">
            {/* Favorite Anime */}
            <div className="space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2.5">
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">Favorite Anime ({favorites.length})</h2>
                  <Link to="/anime" className="text-xs font-semibold text-purple-600 hover:text-rose-600 dark:text-purple-400 dark:hover:text-rose-300 transition-colors">
                    Explore &rarr;
                  </Link>
                </div>

                {favorites.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="relative flex-1 sm:w-56">
                      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="search"
                        value={favoritesQuery}
                        onChange={(e) => setFavoritesQuery(e.target.value)}
                        placeholder="Filter favorites..."
                        className="kuro-liquid-input h-10 w-full rounded-full pl-9 pr-3.5 text-xs"
                      />
                    </div>
                    <select
                      value={favoritesSort}
                      onChange={(e) => setFavoritesSort(e.target.value as 'recent' | 'title')}
                      aria-label="Sort favorites"
                      className="kuro-liquid-input h-10 rounded-full px-3.5 text-xs font-medium"
                    >
                      <option value="recent" className="bg-white text-slate-900 dark:bg-[#080910] dark:text-slate-100">Recently Added</option>
                      <option value="title" className="bg-white text-slate-900 dark:bg-[#080910] dark:text-slate-100">Title A–Z</option>
                    </select>
                  </div>
                )}
              </div>

              {favorites.length === 0 ? (
                <EmptyProfileState
                  title="No favorite anime yet"
                  description="Tap Favorite on anime detail pages to keep them here."
                />
              ) : filteredFavorites.length === 0 ? (
                <div className="kuro-liquid-glass rounded-3xl p-8 text-center">
                  <p className="text-sm text-slate-600 dark:text-slate-300">No favorite anime match &ldquo;{favoritesQuery}&rdquo;.</p>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                  {filteredFavorites.map((item) => (
                    <div
                      key={item.animeId}
                      className="kuro-card-glass-rim group relative flex flex-col overflow-hidden rounded-2xl p-2"
                    >
                      <Link to={`/anime/${item.animeId}`} className="block">
                        <div className="relative aspect-[2/3] overflow-hidden rounded-xl bg-slate-200 dark:bg-[#080910]">
                          <AnimeImage
                            src={item.coverImage}
                            alt={item.title}
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                        </div>
                        <p className="mt-2 truncate px-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-rose-600 dark:group-hover:text-rose-300">
                          {item.title}
                        </p>
                      </Link>
                      <button
                        type="button"
                        aria-label={`Remove ${item.title} from favorites`}
                        title="Remove from favorites"
                        onClick={() =>
                          void toggleFavorite({
                            id: item.animeId,
                            title: { romaji: item.title, english: item.title },
                            coverImage: { large: item.coverImage },
                          })
                        }
                        className="absolute right-3.5 top-3.5 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/85 text-rose-300 transition-colors hover:border-rose-400/60 hover:bg-rose-500/25 hover:text-rose-200"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Favorite Characters */}
            <div className="space-y-4 pt-6 border-t border-slate-200 dark:border-white/[0.06]">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-purple-600 dark:text-purple-400" />
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    Favorite Characters ({favoriteCharacters.length})
                  </h2>
                </div>
                <Link to="/characters" className="text-xs font-semibold text-purple-600 hover:text-rose-600 dark:text-purple-400 dark:hover:text-rose-300 transition-colors">
                  Browse Characters &rarr;
                </Link>
              </div>
              {favoriteCharacters.length === 0 ? (
                <EmptyProfileState
                  title="No favorite characters yet"
                  description="Browse the Character Database and star your favorite heroes and waifus."
                />
              ) : (
                <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                  {favoriteCharacters.map((char) => (
                    <Link
                      key={char.characterKey}
                      to={`/characters/${char.characterKey}`}
                      className="kuro-card-glass-rim group relative flex flex-col overflow-hidden rounded-2xl p-2.5"
                    >
                      <div className="aspect-[3/4] w-full overflow-hidden rounded-xl bg-slate-200 dark:bg-[#080910]">
                        <img
                          src={char.imageUrl}
                          alt={char.name}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      </div>
                      <div className="mt-2 min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900 dark:text-white group-hover:text-purple-700 dark:group-hover:text-purple-300">
                          {char.name}
                        </p>
                        {char.animeTitle && (
                          <p className="truncate text-xs text-slate-600 dark:text-slate-400">
                            {char.animeTitle}
                          </p>
                        )}
                        {char.role && (
                          <span className="mt-1 inline-block text-[10px] font-semibold text-purple-700 dark:text-purple-300">
                            {char.role}
                          </span>
                        )}
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {activeTab === 'history' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">Watch History ({history.length})</h2>
            {history.length > 0 && (
              <button
                type="button"
                onClick={clearHistory}
                className="kuro-btn-glass inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-rose-600 dark:text-rose-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear History</span>
              </button>
            )}
          </div>
          {history.length === 0 ? (
            <EmptyProfileState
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
                    className="kuro-btn-glass flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-300"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'admin' && isAdmin && (
        <div className="space-y-6">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">Admin Dashboard</h2>
          <Suspense fallback={<div className="kuro-skeleton h-64 rounded-3xl" />}>
            <AdminDashboardSection />
          </Suspense>
        </div>
      )}

      {/* Modals */}
      {showAvatarGallery && (
        <Suspense fallback={null}>
          <AvatarGalleryModal
            isOpen={showAvatarGallery}
            currentAvatarUrl={displayAvatar}
            displayName={displayProfileName}
            onClose={() => setShowAvatarGallery(false)}
            onSave={handleSaveAvatar}
          />
        </Suspense>
      )}

      {showProfileSwitcher && (
        <ProfileSwitcherModal
          isOpen={showProfileSwitcher}
          onClose={() => setShowProfileSwitcher(false)}
        />
      )}

      {showDownloadManager && (
        <Suspense fallback={null}>
          <DownloadManagerModal
            isOpen={showDownloadManager}
            onClose={() => setShowDownloadManager(false)}
            onPlayOffline={(item) => setOfflinePlayerItem(item)}
          />
        </Suspense>
      )}

      {offlinePlayerItem && (
        <Suspense fallback={null}>
          <OfflinePlayerModal
            item={offlinePlayerItem}
            onClose={() => setOfflinePlayerItem(null)}
          />
        </Suspense>
      )}
    </div>
  );
};

interface ProfileMenuRowProps {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  badge?: string;
  tone?: 'default' | 'amber' | 'danger';
  onClick: () => void;
}

const ProfileMenuRow: React.FC<ProfileMenuRowProps> = ({
  icon: Icon,
  title,
  badge,
  tone = 'default',
  onClick,
}) => (
  <button
    type="button"
    onClick={onClick}
    className="group flex min-h-[54px] w-full items-center justify-between gap-3 px-4 sm:px-5 py-3.5 text-left transition-colors hover:bg-slate-100/70 dark:hover:bg-white/[0.04]"
  >
    <div className="flex items-center gap-3.5 min-w-0">
      <Icon
        className={`h-5 w-5 shrink-0 transition-colors ${
          tone === 'danger'
            ? 'text-red-500 dark:text-red-400'
            : tone === 'amber'
              ? 'text-amber-500 dark:text-amber-400'
              : 'text-slate-600 dark:text-slate-300 group-hover:text-red-500 dark:group-hover:text-red-400'
        }`}
      />
      <span
        className={`truncate text-sm font-semibold ${
          tone === 'danger'
            ? 'text-red-600 dark:text-red-400'
            : 'text-slate-900 dark:text-white'
        }`}
      >
        {title}
      </span>
    </div>
    <div className="flex items-center gap-2 shrink-0">
      {badge && (
        <span className="max-w-[140px] truncate rounded-full bg-slate-200/70 dark:bg-white/[0.06] px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 tabular-nums">
          {badge}
        </span>
      )}
      <ChevronRight className="h-4 w-4 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
    </div>
  </button>
);

interface ProfileMenuLinkRowProps {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  badge?: string;
  to: string;
}

const ProfileMenuLinkRow: React.FC<ProfileMenuLinkRowProps> = ({
  icon: Icon,
  title,
  badge,
  to,
}) => (
  <Link
    to={to}
    className="group flex min-h-[54px] w-full items-center justify-between gap-3 px-4 sm:px-5 py-3.5 text-left transition-colors hover:bg-slate-100/70 dark:hover:bg-white/[0.04]"
  >
    <div className="flex items-center gap-3.5 min-w-0">
      <Icon className="h-5 w-5 shrink-0 text-slate-600 dark:text-slate-300 group-hover:text-red-500 dark:group-hover:text-red-400 transition-colors" />
      <span className="truncate text-sm font-semibold text-slate-900 dark:text-white">
        {title}
      </span>
    </div>
    <div className="flex items-center gap-2 shrink-0">
      {badge && (
        <span className="max-w-[140px] truncate rounded-full bg-slate-200/70 dark:bg-white/[0.06] px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 tabular-nums">
          {badge}
        </span>
      )}
      <ChevronRight className="h-4 w-4 text-slate-400 group-hover:translate-x-0.5 transition-transform shrink-0" />
    </div>
  </Link>
);

const EmptyProfileState: React.FC<{ title: string; description: string }> = ({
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
