import React, { Suspense, lazy, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Award,
  Bookmark,
  Camera,
  Check,
  Clock,
  Download,
  Flame,
  HardDrive,
  Heart,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Search,
  Send,
  Settings2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Trophy,
  User,
  WifiOff,
  X,
} from 'lucide-react';
import { BADGE_ARTWORK_MAP } from '@/src/assets/badgeArtwork';
import { AchievementsSection } from '@/src/components/AchievementsSection';
import { AnimeImage } from '@/src/components/AnimeImage';
import { OptimizedBannerImage } from '@/src/components/OptimizedBannerImage';
import { StreakCalendarSection } from '@/src/components/StreakCalendarSection';
import { handleTelegramSupportClick } from '@/src/components/TelegramSupportButton';
import { DailyCheckinSection } from '@/src/components/DailyCheckinSection';
import { ProfileFramesSection } from '@/src/components/ProfileFramesSection';
import { UserLevelBadge, UserLevelXpSection } from '@/src/components/UserLevelXpSection';
import { KuroStreamIdCard } from '@/src/components/KuroStreamIdCard';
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
  getTotalWatchedDaysCount,
  MAX_EQUIPPED_BADGES,
  resolveEffectiveBadges,
  resolveEquippedBadgeObjects,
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
  heading: string;
  activeChip: string;
};

const PROFILE_THEME_ACCENTS: Record<string, ProfileThemeAccentSpec> = {
  purple: {
    border: 'border-purple-500/35 shadow-[0_0_52px_-12px_rgba(168,85,247,0.3)]',
    avatarRing: 'border-purple-400 shadow-[0_0_28px_rgba(168,85,247,0.5)] focus-visible:ring-purple-400',
    heading: 'text-purple-700 dark:text-purple-400',
    activeChip: 'border-purple-400 bg-purple-600/30 text-white ring-2 ring-purple-500/40',
  },
  red: {
    border: 'border-rose-500/35 shadow-[0_0_52px_-12px_rgba(244,63,94,0.3)]',
    avatarRing: 'border-rose-400 shadow-[0_0_28px_rgba(244,63,94,0.5)] focus-visible:ring-rose-400',
    heading: 'text-rose-700 dark:text-rose-400',
    activeChip: 'border-rose-400 bg-rose-600/30 text-white ring-2 ring-rose-500/40',
  },
  blue: {
    border: 'border-blue-500/35 shadow-[0_0_52px_-12px_rgba(59,130,246,0.3)]',
    avatarRing: 'border-blue-400 shadow-[0_0_28px_rgba(59,130,246,0.5)] focus-visible:ring-blue-400',
    heading: 'text-blue-700 dark:text-blue-400',
    activeChip: 'border-blue-400 bg-blue-600/30 text-white ring-2 ring-blue-500/40',
  },
  pink: {
    border: 'border-pink-500/35 shadow-[0_0_52px_-12px_rgba(236,72,153,0.3)]',
    avatarRing: 'border-pink-400 shadow-[0_0_28px_rgba(236,72,153,0.5)] focus-visible:ring-pink-400',
    heading: 'text-pink-700 dark:text-pink-400',
    activeChip: 'border-pink-400 bg-pink-600/30 text-white ring-2 ring-pink-500/40',
  },
  gold: {
    border: 'border-amber-500/35 shadow-[0_0_52px_-12px_rgba(245,158,11,0.3)]',
    avatarRing: 'border-amber-400 shadow-[0_0_28px_rgba(245,158,11,0.5)] focus-visible:ring-amber-400',
    heading: 'text-amber-700 dark:text-amber-400',
    activeChip: 'border-amber-400 bg-amber-500/30 text-white ring-2 ring-amber-500/40',
  },
  cyan: {
    border: 'border-cyan-500/35 shadow-[0_0_52px_-12px_rgba(6,182,212,0.3)]',
    avatarRing: 'border-cyan-400 shadow-[0_0_28px_rgba(6,182,212,0.5)] focus-visible:ring-cyan-400',
    heading: 'text-cyan-700 dark:text-cyan-400',
    activeChip: 'border-cyan-400 bg-cyan-500/30 text-white ring-2 ring-cyan-500/40',
  },
  emerald: {
    border: 'border-emerald-500/35 shadow-[0_0_52px_-12px_rgba(16,185,129,0.3)]',
    avatarRing: 'border-emerald-400 shadow-[0_0_28px_rgba(16,185,129,0.5)] focus-visible:ring-emerald-400',
    heading: 'text-emerald-700 dark:text-emerald-400',
    activeChip: 'border-emerald-400 bg-emerald-600/30 text-white ring-2 ring-emerald-500/40',
  },
};

export const ProfilePage: React.FC = () => {
  const {
    user,
    authReady,
    isAdmin,
    firebaseEnabled,
    preferences,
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
    toggleWatchlist,
    toggleFavorite,
    toggleEquipBadge,
    unequipBadge,
    removeHistoryItem,
    clearHistory,
  } = useAuth();

  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = (searchParams.get('tab') as ProfileSection) || 'overview';

  const [downloads, setDownloads] = useState<DownloadItem[]>(() => getStoredDownloads());
  const [showAvatarGallery, setShowAvatarGallery] = useState(false);
  const [avatarSavedToast, setAvatarSavedToast] = useState(false);
  const [nameInput, setNameInput] = useState(preferences.displayName);
  const [nameSaving, setNameSaving] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState(false);
  const [showDownloadManager, setShowDownloadManager] = useState(false);
  const [offlinePlayerItem, setOfflinePlayerItem] = useState<DownloadItem | null>(null);

  const [watchlistQuery, setWatchlistQuery] = useState('');
  const [watchlistSort, setWatchlistSort] = useState<'recent' | 'title'>('recent');
  const [favoritesQuery, setFavoritesQuery] = useState('');
  const [favoritesSort, setFavoritesSort] = useState<'recent' | 'title'>('recent');

  const [statusInput, setStatusInput] = useState(preferences.status || '');
  const [selectedQuality, setSelectedQuality] = useState(preferences.defaultQuality || 'auto');
  const [selectedThemeColor, setSelectedThemeColor] = useState(preferences.themeColor || 'purple');
  const [selectedLanguage, setSelectedLanguage] = useState(preferences.preferredLanguage || 'sub');
  const [selectedGenres, setSelectedGenres] = useState<string[]>(preferences.favoriteGenres || ['Action', 'Romance']);
  const [prefsSaving, setPrefsSaving] = useState(false);
  const [prefsSavedToast, setPrefsSavedToast] = useState(false);

  const profileAccent =
    PROFILE_THEME_ACCENTS[preferences.themeColor || 'purple'] || PROFILE_THEME_ACCENTS.purple;

  useEffect(() => {
    setStatusInput(preferences.status || '');
    setSelectedQuality(preferences.defaultQuality || 'auto');
    setSelectedThemeColor(preferences.themeColor || 'purple');
    setSelectedLanguage(preferences.preferredLanguage || 'sub');
    setSelectedGenres(preferences.favoriteGenres || ['Action', 'Romance']);
  }, [preferences]);

  const handleSavePreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      openAuthModal();
      return;
    }
    setPrefsSaving(true);
    setPrefsSavedToast(false);
    try {
      await updatePreferences({
        status: statusInput.trim().substring(0, 100),
        defaultQuality: selectedQuality,
        themeColor: selectedThemeColor,
        preferredLanguage: selectedLanguage,
        favoriteGenres: selectedGenres,
      });
      setPrefsSavedToast(true);
      window.setTimeout(() => setPrefsSavedToast(false), 2500);
    } catch (err) {
      console.error('Failed to save preferences:', err);
    } finally {
      setPrefsSaving(false);
    }
  };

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

  const selectTab = (tab: ProfileSection) => {
    if (tab === 'admin' && !isAdmin) return;
    if (tab === 'overview') {
      setSearchParams({}, { replace: true });
    } else {
      setSearchParams({ tab }, { replace: true });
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

  const totalEpisodesCount = watchStats.totalEpisodesCompleted || 0;
  const watchTimeFormatted = formatWatchDuration(watchStats.totalWatchSeconds || 0, 'long');
  const currentStreak = getEffectiveCurrentStreak(watchStats);
  const totalWatchDaysCount = getTotalWatchedDaysCount(watchStats);
  const effectiveBadges = resolveEffectiveBadges(watchStats, isAdmin);
  const unlockedBadgesCount = effectiveBadges.filter((b) => b.progress.unlocked).length;
  const totalBadgesCount = ACHIEVEMENT_BADGES.length;
  const equippedBadgeEntries = resolveEquippedBadgeObjects(equippedBadges, watchStats, isAdmin);

  const scrollToBadgeCollection = () => {
    const el = document.getElementById('badge-collection');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      selectTab('achievements');
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-6 sm:px-6 sm:py-10">
      {/* Profile Header with Custom Profile Banner */}
      <section className={`kuro-liquid-sheet relative overflow-hidden rounded-[28px] p-6 sm:p-8 ${profileAccent.border}`}>
        {preferences.bannerURL && (
          <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
            <OptimizedBannerImage
              src={preferences.bannerURL}
              alt="Profile Banner Backdrop"
              priority
              className="h-full w-full object-cover filter brightness-[0.34] scale-105"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#020205]/95 via-[#020205]/82 to-[#020205]/60 pointer-events-none" />
          </div>
        )}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-purple-600/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-16 -bottom-16 h-48 w-48 rounded-full bg-pink-600/15 blur-3xl"
        />

        <div className="relative z-10 flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => (user ? setShowAvatarGallery(true) : openAuthModal())}
              aria-label="Change profile picture"
              className={`group relative h-20 w-20 sm:h-24 sm:w-24 shrink-0 overflow-hidden rounded-[26px] border-2 bg-[#06070d] transition-transform duration-300 hover:scale-105 focus-visible:outline-none focus-visible:ring-2 ${profileAccent.avatarRing}`}
            >
              <AnimeImage
                src={preferences.photoURL}
                alt={preferences.displayName}
                variant="avatar"
                className="h-full w-full object-cover object-top"
              />
              <span className="absolute inset-0 flex items-center justify-center bg-black/60 opacity-0 transition-opacity group-hover:opacity-100">
                <Camera className="h-6 w-6 text-white" />
              </span>
            </button>

            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1
                  className={`font-display text-xl sm:text-2xl font-black truncate ${
                    preferences.bannerURL ? 'text-white' : 'text-slate-900 dark:text-white'
                  }`}
                >
                  {preferences.displayName}
                </h1>
                <UserLevelBadge />
              </div>
              <p
                className={`text-xs sm:text-sm truncate ${
                  preferences.bannerURL ? 'text-slate-300' : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {user ? user.email : 'Guest Session (Sign in to sync across devices)'}
              </p>
              {preferences.status && (
                <p
                  className={`text-xs italic truncate max-w-md ${
                    preferences.bannerURL ? 'text-slate-200' : 'text-slate-700 dark:text-slate-300/90'
                  }`}
                >
                  &ldquo;{preferences.status}&rdquo;
                </p>
              )}
              {avatarSavedToast && (
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-500 dark:text-emerald-400">
                  <Check className="h-3.5 w-3.5" />
                  <span>Profile picture updated successfully</span>
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {user ? (
              <>
                <button
                  type="button"
                  onClick={() => navigate('/profile/edit')}
                  className="kuro-btn-active inline-flex min-h-[44px] items-center gap-2 rounded-full px-5 py-2 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 shadow-lg"
                >
                  <Camera className="h-4 w-4" />
                  <span>Edit Profile</span>
                </button>
                <button
                  type="button"
                  onClick={signOut}
                  className="kuro-btn-glass inline-flex min-h-[44px] items-center gap-2 rounded-full px-5 py-2 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 text-rose-600 hover:text-rose-700 dark:text-rose-300 dark:hover:text-rose-200"
                >
                  <span>Sign Out</span>
                </button>
              </>
            ) : (
              firebaseEnabled && (
                <button
                  type="button"
                  onClick={openAuthModal}
                  className="kuro-btn-primary inline-flex min-h-[44px] items-center gap-2 rounded-full px-5 py-2.5 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 shadow-lg shadow-purple-950/50"
                >
                  <User className="h-4 w-4" />
                  <span>Sign In / Create Account</span>
                </button>
              )
            )}
          </div>
        </div>

        {user && (
          <form
            onSubmit={handleSaveProfile}
            className={`relative z-10 mt-6 space-y-2 border-t pt-5 ${
              preferences.bannerURL ? 'border-white/[0.14]' : 'border-slate-200 dark:border-white/[0.08]'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-end gap-3">
              <div className="w-full sm:max-w-md flex-1">
                <label
                  htmlFor="profile-name-input"
                  className={`block text-xs font-medium mb-1.5 ${
                    preferences.bannerURL ? 'text-slate-300' : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Display Name
                </label>
                <input
                  id="profile-name-input"
                  type="text"
                  maxLength={60}
                  value={nameInput}
                  onChange={(e) => {
                    setNameInput(e.target.value);
                    if (nameError) setNameError(null);
                  }}
                  placeholder="Enter display name (2-60 chars)"
                  className="kuro-liquid-input h-11 w-full rounded-full px-4 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={nameSaving}
                className="kuro-btn-glass inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center gap-2 rounded-full px-5 text-xs font-semibold disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {nameSaving ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-purple-600 dark:text-purple-300" />
                    <span>Saving...</span>
                  </>
                ) : savedToast ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    <span className="text-emerald-700 dark:text-emerald-300">Name Saved</span>
                  </>
                ) : (
                  <span>Update Name</span>
                )}
              </button>
            </div>
            {nameError && (
              <p className="text-xs font-medium text-rose-500 dark:text-rose-300">{nameError}</p>
            )}
          </form>
        )}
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
        <div className="space-y-8">
          {/* KUROSTREAM DIGITAL ID CARD & PREFERENCES CUSTOMIZATION */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            <div>
              <h2 className={`font-display text-sm font-bold px-1 mb-3 ${profileAccent.heading}`}>
                Digital ID Card
              </h2>
              <KuroStreamIdCard />
            </div>

            <div className="space-y-4">
              <h2 className={`font-display text-sm font-bold px-1 ${profileAccent.heading}`}>
                Profile Customization &amp; Preferences
              </h2>
              <form onSubmit={handleSavePreferences} className="kuro-liquid-glass space-y-4 rounded-[28px] p-5 sm:p-6">
                {/* Status / Bio */}
                <div>
                  <label htmlFor="profile-status-input" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Profile Status / Bio (Max 100 chars)
                  </label>
                  <input
                    id="profile-status-input"
                    type="text"
                    maxLength={100}
                    value={statusInput}
                    onChange={(e) => setStatusInput(e.target.value)}
                    placeholder="e.g. Watching One Piece & solo leveling..."
                    className="kuro-liquid-input h-11 w-full rounded-full px-4 text-xs sm:text-sm"
                  />
                  <span className="mt-1 block text-[10px] text-slate-500 dark:text-slate-400 text-right tabular-nums">{statusInput.length}/100</span>
                </div>

                {/* Default Video Quality */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Default Video Quality
                  </label>
                  <div className="kuro-segment-track grid grid-cols-3 sm:grid-cols-6 gap-1 rounded-full p-1">
                    {(['auto', '480p', '720p', '1080p', '1440p', '2160p'] as const).map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => setSelectedQuality(q)}
                        className={`min-h-[38px] rounded-full py-1.5 text-[11px] sm:text-xs font-bold uppercase transition-all truncate px-1 ${
                          selectedQuality === q
                            ? 'kuro-segment-active text-white'
                            : 'kuro-segment-idle'
                        }`}
                      >
                        {q === 'auto' ? 'Auto' : q === '1440p' ? '2K' : q === '2160p' ? '4K' : q}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Profile Theme Color */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Profile Theme Color
                  </label>
                  <div className="grid grid-cols-7 gap-2">
                    {[
                      { id: 'purple', bg: 'bg-purple-600' },
                      { id: 'red', bg: 'bg-rose-600' },
                      { id: 'blue', bg: 'bg-blue-600' },
                      { id: 'pink', bg: 'bg-pink-600' },
                      { id: 'gold', bg: 'bg-amber-500' },
                      { id: 'cyan', bg: 'bg-cyan-500' },
                      { id: 'emerald', bg: 'bg-emerald-600' },
                    ].map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setSelectedThemeColor(c.id as 'purple' | 'red' | 'blue' | 'pink' | 'gold' | 'cyan' | 'emerald')}
                        className={`h-10 rounded-full ${c.bg} flex items-center justify-center transition-transform hover:scale-105 ${
                          selectedThemeColor === c.id ? 'ring-2 ring-slate-900 dark:ring-white shadow-lg scale-105' : 'opacity-70'
                        }`}
                        title={c.id}
                      >
                        {selectedThemeColor === c.id && <Check className="h-4 w-4 text-white" />}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Preferred Language */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Preferred Anime Audio / Language
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[
                      { id: 'sub', label: 'Japanese SUB' },
                      { id: 'dub', label: 'English DUB' },
                      { id: 'hindi', label: 'Hindi DUB' },
                      { id: 'bengali', label: 'Bengali DUB' },
                    ].map((lang) => (
                      <button
                        key={lang.id}
                        type="button"
                        onClick={() => setSelectedLanguage(lang.id as 'sub' | 'dub' | 'hindi' | 'bengali')}
                        className={`min-h-[40px] rounded-full px-2.5 py-2 text-xs font-bold transition-all truncate ${
                          selectedLanguage === lang.id
                            ? 'kuro-btn-active'
                            : 'kuro-btn-glass text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {lang.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Favorite Genres (Multi-select) */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Favorite Genres (Select up to 6)
                  </label>
                  <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto pr-1">
                    {[
                      'Action', 'Romance', 'Comedy', 'Fantasy', 'Horror', 'Adventure',
                      'Mystery', 'Sci-Fi', 'Drama', 'Thriller', 'Sports', 'Slice of Life',
                      'Supernatural', 'Isekai'
                    ].map((genre) => {
                      const isSelected = selectedGenres.includes(genre);
                      return (
                        <button
                          key={genre}
                          type="button"
                          onClick={() => {
                            if (isSelected) {
                              setSelectedGenres(selectedGenres.filter((g) => g !== genre));
                            } else if (selectedGenres.length < 6) {
                              setSelectedGenres([...selectedGenres, genre]);
                            }
                          }}
                          className={`min-h-[34px] rounded-full px-3.5 py-1.5 text-xs font-bold transition-all ${
                            isSelected
                              ? 'kuro-btn-active'
                              : 'kuro-btn-glass text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {genre}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Save Button */}
                <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
                  {prefsSavedToast ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      <Check className="h-4 w-4" />
                      <span>Preferences saved to Firebase!</span>
                    </span>
                  ) : <span />}
                  <button
                    type="submit"
                    disabled={prefsSaving}
                    className="kuro-btn-primary inline-flex min-h-[44px] items-center gap-2 rounded-full px-6 py-2.5 text-xs font-extrabold text-white shadow-lg whitespace-nowrap shrink-0"
                  >
                    {prefsSaving ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Saving...</span>
                      </>
                    ) : (
                      <>
                        <Check className="h-4 w-4" />
                        <span>Save Preferences</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>

          {/* USER LEVEL & XP SHOWCASE */}
          <UserLevelXpSection />

          {/* MY BADGES SHOWCASE */}
          <section className="kuro-liquid-glass relative overflow-hidden rounded-[28px] p-5 sm:p-6">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-14 -top-14 h-44 w-44 rounded-full bg-pink-600/15 blur-3xl"
            />
            <div className="relative z-10 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-purple-500/35 dark:border-purple-400/45 bg-purple-500/15 dark:bg-purple-500/20 text-purple-700 dark:text-purple-200 shadow-[0_0_18px_rgba(168,85,247,0.28)] dark:shadow-[0_0_18px_rgba(168,85,247,0.4)]">
                  <Award className="h-5 w-5" />
                </span>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                      My Badges
                    </h2>
                    <span className="kuro-liquid-pill rounded-full px-2.5 py-0.5 text-[11px] font-bold text-purple-700 dark:text-purple-200 tabular-nums">
                      {equippedBadgeEntries.length} / {MAX_EQUIPPED_BADGES}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Showcase up to {MAX_EQUIPPED_BADGES} unlocked achievement badges on your profile
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={scrollToBadgeCollection}
                className="kuro-btn-glass inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-purple-700 hover:text-purple-900 dark:text-purple-200 dark:hover:text-white whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5 text-purple-600 dark:text-purple-300" />
                <span>{equippedBadgeEntries.length > 0 ? 'Customize Badges' : 'Add Badges'}</span>
              </button>
            </div>

            {equippedBadgeEntries.length === 0 ? (
              <div className="relative z-10 mt-4 flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-300 bg-slate-50/80 dark:border-white/15 dark:bg-white/[0.02] px-4 py-6 text-center">
                <p className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200">
                  No badges added to your profile yet
                </p>
                <p className="max-w-md text-[11px] sm:text-xs text-slate-600 dark:text-slate-400">
                  {user
                    ? 'Tap "Add to Profile" on any unlocked badge in your Achievement Badge Collection below to display it here.'
                    : 'Sign in and unlock achievement badges to showcase them on your profile.'}
                </p>
              </div>
            ) : (
              <div className="relative z-10 mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
                {equippedBadgeEntries.map(({ badge }) => {
                  const artworkSrc = BADGE_ARTWORK_MAP[badge.id];
                  const isBusy = equippingBadgeId === badge.id;
                  return (
                    <div
                      key={badge.id}
                      className="group relative flex flex-col items-center rounded-2xl border p-3 text-center transition-all duration-300 hover:-translate-y-0.5"
                      style={{
                        borderColor: `${badge.accentHex}88`,
                        background: `linear-gradient(165deg, ${badge.accentHex}24 0%, rgba(10,12,22,0.96) 72%)`,
                        boxShadow: `0 0 26px -8px ${badge.accentHex}99, inset 0 1px 0 0 ${badge.secondaryHex}55`,
                      }}
                    >
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void unequipBadge(badge.id)}
                        aria-label={`Remove ${badge.title} from My Badges`}
                        title="Remove from Profile"
                        className="absolute right-2 top-2 z-10 flex h-7 w-7 items-center justify-center rounded-full border border-white/15 bg-black/65 text-slate-300 transition-colors hover:border-rose-400/60 hover:bg-rose-500/25 hover:text-rose-200 disabled:opacity-60"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <X className="h-3.5 w-3.5" />
                        )}
                      </button>

                      <div
                        className="relative h-16 w-16 sm:h-20 sm:w-20 overflow-hidden rounded-2xl border shadow-lg"
                        style={{
                          borderColor: `${badge.secondaryHex}aa`,
                          boxShadow: `0 0 22px -4px ${badge.accentHex}aa`,
                        }}
                      >
                        {artworkSrc ? (
                          <img
                            src={artworkSrc}
                            alt={badge.title}
                            loading="eager"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-110"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-[#0d1020] text-2xl">
                            {badge.emoji}
                          </div>
                        )}
                      </div>

                      <h3 className="mt-2.5 line-clamp-1 text-xs font-extrabold text-white">
                        {badge.title}
                      </h3>
                      <span
                        className="mt-0.5 text-[10px] font-semibold uppercase tracking-wide"
                        style={{ color: badge.secondaryHex }}
                      >
                        {badge.badgeLabel}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* MY ACTIVITY */}
          <section className="space-y-4">
            <h2 className="font-display text-sm font-bold text-violet-700 dark:text-violet-300 px-1">
              My Activity &amp; Streaks
            </h2>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <ProfileCard
                icon={Flame}
                title="Watch Streak"
                count={`${currentStreak} Days`}
                description={`${totalWatchDaysCount} watch days · ${watchTimeFormatted} · ${totalEpisodesCount} eps`}
                onClick={() => selectTab('streak')}
                isAmber
              />
              <ProfileCard
                icon={Trophy}
                title="Achievements"
                count={`${unlockedBadgesCount} / ${totalBadgesCount} Unlocked`}
                description={
                  isAdmin
                    ? 'Admin Privilege: All badges permanently unlocked'
                    : 'Collector badges & streaming milestones'
                }
                onClick={() => selectTab('achievements')}
              />
              <ProfileCard
                icon={Play}
                title="Continue Watching"
                count={history.length}
                description="Resume your currently playing shows"
                onClick={() => selectTab('continue')}
              />
              <ProfileCard
                icon={Download}
                title="Downloads"
                count={downloads.length}
                description={`${completedDownloadsCount} ready offline · ${formatDownloadBytes(totalDownloadsBytes)}`}
                onClick={() => selectTab('downloads')}
              />
              <ProfileCard
                icon={Bookmark}
                title="Watchlist"
                count={watchlist.length}
                description="Bookmarked series and movies queue"
                onClick={() => selectTab('watchlist')}
              />
              <ProfileCard
                icon={Heart}
                title="Favorites"
                count={favorites.length + favoriteCharacters.length}
                description="Saved anime titles and favorite characters"
                onClick={() => selectTab('favorites')}
              />
              <ProfileCard
                icon={Clock}
                title="Watch History"
                count={history.length}
                description="Previously watched episodes timeline"
                onClick={() => selectTab('history')}
              />
            </div>
          </section>

          {/* DAILY REWARDS & PROFILE FRAMES */}
          <section className="space-y-4">
            <h2 className="font-display text-sm font-bold text-purple-700 dark:text-purple-300 px-1">
              Daily Rewards &amp; Customization
            </h2>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <ProfileCard
                icon={Sparkles}
                title="Daily Check-in"
                count="7-Day Streak"
                description="Claim daily XP, coin bonuses and check-in rewards"
                onClick={() => selectTab('checkin')}
                isAmber
              />
              <ProfileCard
                icon={Award}
                title="Profile Frames"
                count="8 Styles"
                description="Equip neon, gold, demon, and galaxy avatar glow rings"
                onClick={() => selectTab('frames')}
              />
            </div>
          </section>

          {/* APP & STREAMING SETTINGS */}
          <section className="space-y-4">
            <h2 className="font-display text-sm font-bold text-violet-700 dark:text-violet-300 px-1">
              App &amp; Streaming Settings &amp; Support
            </h2>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <ProfileLinkCard
                icon={Settings2}
                title="Settings"
                description="General configuration, audio language & themes"
                to="/settings"
              />
              <ProfileCard
                icon={Send}
                title="Telegram Support"
                count="@rifat_hossain125"
                description="Need Help? Contact Support instantly on Telegram"
                onClick={handleTelegramSupportClick}
                isAmber
              />
            </div>
          </section>

          {/* ADMINISTRATION */}
          {isAdmin && (
            <section className="space-y-4">
              <h2 className="font-display text-sm font-bold text-amber-700 dark:text-amber-300 px-1">
                Administration
              </h2>
              <div className="grid grid-cols-1 gap-3.5">
                <ProfileCard
                  icon={ShieldCheck}
                  title="Admin Dashboard"
                  count="Protected"
                  description="Telemetry, user stats and presence monitoring"
                  onClick={() => selectTab('admin')}
                  isAmber
                />
              </div>
            </section>
          )}

          {/* EMBEDDED MONTHLY WATCH CALENDAR & ACHIEVEMENT BADGES INSIDE MY PROFILE */}
          <section className="space-y-4 pt-2">
            <div className="flex items-center justify-between px-1">
              <h2 className="font-display text-sm font-bold text-violet-700 dark:text-violet-300">
                Daily Watch Activity &amp; Streak Calendar
              </h2>
              <button
                type="button"
                onClick={() => selectTab('streak')}
                className="text-xs font-semibold text-violet-700 hover:text-slate-900 dark:text-violet-300 dark:hover:text-white transition-colors"
              >
                Full View →
              </button>
            </div>
            <StreakCalendarSection stats={watchStats} isAdmin={isAdmin} />
          </section>

          <section id="badge-collection" className="space-y-4 pt-2">
            <AchievementsSection
              stats={watchStats}
              isAdmin={isAdmin}
              variant="compact"
              onViewAll={() => selectTab('achievements')}
              equippedBadgeIds={equippedBadges}
              maxEquipped={MAX_EQUIPPED_BADGES}
              onToggleEquipBadge={toggleEquipBadge}
              equippingBadgeId={equippingBadgeId}
            />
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
                            className="h-full rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500"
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

      {activeTab === 'downloads' && (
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
            <EmptyProfileState
              title="No offline downloads"
              description="Download episodes to watch them without an internet connection."
            />
          ) : (
            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
              {downloads.map((item) => {
                const isCompleted = item.status === 'completed';
                const isDownloading = item.status === 'downloading';
                const isQueued = item.status === 'queued';
                const isPaused = item.status === 'paused';
                const isError = item.status === 'error';

                return (
                  <div
                    key={item.id}
                    className="kuro-card-glass-rim flex flex-col justify-between gap-3 rounded-2xl p-4"
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <AnimeImage
                        src={item.coverImage}
                        alt={item.animeTitle}
                        className="h-20 w-14 shrink-0 rounded-xl object-cover"
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-x-2 font-mono text-[11px] text-violet-700 dark:text-violet-300 tabular-nums">
                          <span className="font-semibold">
                            EP {item.episodeNumber} · {item.audioMode.toUpperCase()}
                          </span>
                          <span className="uppercase text-slate-500 dark:text-slate-400">
                            · {formatDownloadBytes(item.fileSize || item.downloadedBytes)}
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
                          className="kuro-btn-glass min-h-[38px] rounded-full px-3.5 py-1.5 text-xs font-semibold"
                        >
                          Pause
                        </button>
                      )}
                      {isPaused && (
                        <button
                          type="button"
                          onClick={() => resumeDownload(item.id)}
                          className="kuro-btn-primary min-h-[38px] rounded-full px-4 py-1.5 text-xs font-semibold"
                        >
                          Resume
                        </button>
                      )}
                      {isError && (
                        <button
                          type="button"
                          onClick={() => void retryDownload(item.id)}
                          className="kuro-btn-primary min-h-[38px] rounded-full px-4 py-1.5 text-xs font-semibold"
                        >
                          Retry
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void cancelOrDeleteDownload(item.id)}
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
        </div>
      )}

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
                      className="absolute right-3.5 top-3.5 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/75 text-slate-200 backdrop-blur-md transition-colors hover:border-rose-400/60 hover:bg-rose-500/25 hover:text-rose-200"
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
                  <Link to="/anime" className="text-xs font-semibold text-purple-600 hover:text-pink-600 dark:text-purple-400 dark:hover:text-pink-300 transition-colors">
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
                        <p className="mt-2 truncate px-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-pink-600 dark:group-hover:text-pink-300">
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
                        className="absolute right-3.5 top-3.5 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/75 text-rose-300 backdrop-blur-md transition-colors hover:border-rose-400/60 hover:bg-rose-500/25 hover:text-rose-200"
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
                <Link to="/characters" className="text-xs font-semibold text-purple-600 hover:text-pink-600 dark:text-purple-400 dark:hover:text-pink-300 transition-colors">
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
            currentAvatarUrl={preferences.photoURL}
            displayName={preferences.displayName}
            onClose={() => setShowAvatarGallery(false)}
            onSave={handleSaveAvatar}
          />
        </Suspense>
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

interface ProfileCardProps {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  count?: string | number;
  description: string;
  onClick: () => void;
  isAmber?: boolean;
}

const ProfileCard: React.FC<ProfileCardProps> = ({
  icon: Icon,
  title,
  count,
  description,
  onClick,
  isAmber = false,
}) => (
  <button
    type="button"
    onClick={onClick}
    className={`kuro-card-glass-rim group relative flex items-center justify-between gap-4 rounded-3xl p-5 text-left transition-all duration-300 hover:-translate-y-0.5 ${
      isAmber ? 'hover:border-amber-500/50' : 'hover:border-purple-500/50'
    }`}
  >
    <div className="flex items-center gap-4 min-w-0">
      <div
        className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border transition-transform duration-300 group-hover:scale-110 ${
          isAmber
            ? 'border-amber-500/35 dark:border-amber-400/35 bg-amber-500/15 text-amber-600 dark:text-amber-300'
            : 'border-purple-500/35 dark:border-purple-400/35 bg-purple-500/15 dark:bg-purple-600/20 text-purple-600 dark:text-purple-300'
        }`}
      >
        <Icon className="h-6 w-6" />
      </div>
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <h3 className="font-display truncate text-base font-bold text-slate-900 dark:text-white group-hover:text-purple-700 dark:group-hover:text-purple-300 transition-colors">
            {title}
          </h3>
          {count !== undefined && (
            <span
              className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold border tabular-nums ${
                isAmber
                  ? 'border-amber-500/35 dark:border-amber-400/35 bg-amber-500/15 text-amber-800 dark:text-amber-300'
                  : 'border-purple-500/35 dark:border-purple-400/35 bg-purple-500/15 dark:bg-purple-500/20 text-purple-700 dark:text-purple-300'
              }`}
            >
              {count}
            </span>
          )}
        </div>
        <p className="mt-0.5 truncate text-xs text-slate-600 dark:text-slate-400">{description}</p>
      </div>
    </div>
    <ArrowRight className="h-5 w-5 shrink-0 text-slate-400 transition-transform duration-200 group-hover:translate-x-1 group-hover:text-slate-900 dark:group-hover:text-white" />
  </button>
);

interface ProfileLinkCardProps {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  to: string;
}

const ProfileLinkCard: React.FC<ProfileLinkCardProps> = ({
  icon: Icon,
  title,
  description,
  to,
}) => (
  <Link
    to={to}
    className="kuro-card-glass-rim group relative flex items-center justify-between gap-4 rounded-3xl p-5 text-left transition-all duration-300 hover:-translate-y-0.5 hover:border-purple-500/50"
  >
    <div className="flex items-center gap-4 min-w-0">
      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-purple-500/35 dark:border-purple-400/35 bg-purple-500/15 dark:bg-purple-600/20 text-purple-600 dark:text-purple-300 transition-transform duration-300 group-hover:scale-110">
        <Icon className="h-6 w-6" />
      </div>
      <div className="min-w-0">
        <h3 className="font-display truncate text-base font-bold text-slate-900 dark:text-white group-hover:text-purple-700 dark:group-hover:text-purple-300 transition-colors">
          {title}
        </h3>
        <p className="mt-0.5 truncate text-xs text-slate-600 dark:text-slate-400">{description}</p>
      </div>
    </div>
    <ArrowRight className="h-5 w-5 shrink-0 text-slate-400 transition-transform duration-200 group-hover:translate-x-1 group-hover:text-slate-900 dark:group-hover:text-white" />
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
      className="kuro-btn-primary mt-4 inline-flex min-h-[44px] items-center rounded-full px-6 py-2 text-sm font-semibold"
    >
      Explore Anime Catalog
    </Link>
  </div>
);
