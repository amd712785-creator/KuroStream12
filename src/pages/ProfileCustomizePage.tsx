import React, { Suspense, lazy, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  Camera,
  Check,
  Image as ImageIcon,
  Loader2,
  ShieldCheck,
  Sparkles,
  User,
  Users,
  X,
} from 'lucide-react';
import { BADGE_ARTWORK_MAP } from '@/src/assets/badgeArtwork';
import { AchievementsSection } from '@/src/components/AchievementsSection';
import { AnimeImage } from '@/src/components/AnimeImage';
import { KuroStreamIdCard } from '@/src/components/KuroStreamIdCard';
import { ProfileSwitcherModal } from '@/src/components/ProfileSwitcherModal';
import { StreakCalendarSection } from '@/src/components/StreakCalendarSection';
import { UserLevelBadge, UserLevelXpSection } from '@/src/components/UserLevelXpSection';
import { useAuth } from '@/src/context/AuthContext';
import {
  MAX_EQUIPPED_BADGES,
  resolveEquippedBadgeObjects,
} from '@/src/services/achievementService';

const AvatarGalleryModal = lazy(() =>
  import('@/src/components/AvatarGalleryModal').then((m) => ({
    default: m.AvatarGalleryModal,
  }))
);

type ProfileThemeAccentSpec = {
  border: string;
  avatarRing: string;
  heading: string;
};

const PROFILE_THEME_ACCENTS: Record<string, ProfileThemeAccentSpec> = {
  purple: {
    border: 'border-purple-500/35 shadow-[0_0_52px_-12px_rgba(168,85,247,0.3)]',
    avatarRing: 'border-purple-400 shadow-[0_0_28px_rgba(168,85,247,0.5)] focus-visible:ring-purple-400',
    heading: 'text-purple-700 dark:text-purple-400',
  },
  red: {
    border: 'border-rose-500/35 shadow-[0_0_52px_-12px_rgba(244,63,94,0.3)]',
    avatarRing: 'border-rose-400 shadow-[0_0_28px_rgba(244,63,94,0.5)] focus-visible:ring-rose-400',
    heading: 'text-rose-700 dark:text-rose-400',
  },
  blue: {
    border: 'border-blue-500/35 shadow-[0_0_52px_-12px_rgba(59,130,246,0.3)]',
    avatarRing: 'border-blue-400 shadow-[0_0_28px_rgba(59,130,246,0.5)] focus-visible:ring-blue-400',
    heading: 'text-blue-700 dark:text-blue-400',
  },
  pink: {
    border: 'border-pink-500/35 shadow-[0_0_52px_-12px_rgba(236,72,153,0.3)]',
    avatarRing: 'border-pink-400 shadow-[0_0_28px_rgba(236,72,153,0.5)] focus-visible:ring-pink-400',
    heading: 'text-pink-700 dark:text-pink-400',
  },
  gold: {
    border: 'border-amber-500/35 shadow-[0_0_52px_-12px_rgba(245,158,11,0.3)]',
    avatarRing: 'border-amber-400 shadow-[0_0_28px_rgba(245,158,11,0.5)] focus-visible:ring-amber-400',
    heading: 'text-amber-700 dark:text-amber-400',
  },
  cyan: {
    border: 'border-cyan-500/35 shadow-[0_0_52px_-12px_rgba(6,182,212,0.3)]',
    avatarRing: 'border-cyan-400 shadow-[0_0_28px_rgba(6,182,212,0.5)] focus-visible:ring-cyan-400',
    heading: 'text-cyan-700 dark:text-cyan-400',
  },
  emerald: {
    border: 'border-emerald-500/35 shadow-[0_0_52px_-12px_rgba(16,185,129,0.3)]',
    avatarRing: 'border-emerald-400 shadow-[0_0_28px_rgba(16,185,129,0.5)] focus-visible:ring-emerald-400',
    heading: 'text-emerald-700 dark:text-emerald-400',
  },
};

export const ProfileCustomizePage: React.FC = () => {
  const {
    user,
    isAdmin,
    firebaseEnabled,
    preferences,
    profiles,
    activeProfile,
    isKidsProfile,
    watchStats,
    equippedBadges,
    equippingBadgeId,
    openAuthModal,
    updatePreferences,
    updateProfileSlot,
    toggleEquipBadge,
    unequipBadge,
  } = useAuth();

  const navigate = useNavigate();

  const [showAvatarGallery, setShowAvatarGallery] = useState(false);
  const [showProfileSwitcher, setShowProfileSwitcher] = useState(false);
  const [avatarSavedToast, setAvatarSavedToast] = useState(false);
  const [nameInput, setNameInput] = useState(activeProfile.name);
  const [nameSaving, setNameSaving] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState(false);

  const [statusInput, setStatusInput] = useState(preferences.status || '');
  const [selectedQuality, setSelectedQuality] = useState(preferences.defaultQuality || 'auto');
  const [selectedThemeColor, setSelectedThemeColor] = useState(preferences.themeColor || 'purple');
  const [selectedLanguage, setSelectedLanguage] = useState(preferences.preferredLanguage || 'sub');
  const [selectedGenres, setSelectedGenres] = useState<string[]>(
    preferences.favoriteGenres || ['Action', 'Romance']
  );
  const [prefsSaving, setPrefsSaving] = useState(false);
  const [prefsSavedToast, setPrefsSavedToast] = useState(false);

  const profileAccent =
    PROFILE_THEME_ACCENTS[preferences.themeColor || 'purple'] || PROFILE_THEME_ACCENTS.purple;

  useEffect(() => {
    setNameInput(activeProfile.name);
  }, [activeProfile.name]);

  useEffect(() => {
    setStatusInput(preferences.status || '');
    setSelectedQuality(preferences.defaultQuality || 'auto');
    setSelectedThemeColor(preferences.themeColor || 'purple');
    setSelectedLanguage(preferences.preferredLanguage || 'sub');
    setSelectedGenres(preferences.favoriteGenres || ['Action', 'Romance']);
  }, [preferences]);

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
    const minLen = 2;
    const maxLen = activeProfile.isPrimary ? 60 : 40;
    if (trimmed.length < minLen || trimmed.length > maxLen) {
      setNameError(`Profile name must be between ${minLen} and ${maxLen} characters.`);
      return;
    }

    setNameSaving(true);
    setNameError(null);
    setSavedToast(false);
    try {
      await updateProfileSlot(activeProfile.id, { name: trimmed });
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

  const handleSaveAvatar = async (photoURL: string) => {
    if (!user) {
      openAuthModal();
      throw new Error('Please sign in to save your profile picture.');
    }
    await updateProfileSlot(activeProfile.id, { avatarUrl: photoURL });
    setAvatarSavedToast(true);
    window.setTimeout(() => setAvatarSavedToast(false), 2500);
  };

  const equippedBadgeEntries = resolveEquippedBadgeObjects(equippedBadges, watchStats, isAdmin);

  const scrollToBadgeCollection = () => {
    const el = document.getElementById('badge-collection');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      navigate('/profile?tab=achievements');
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 sm:space-y-8 px-4 py-6 sm:px-6 sm:py-8">
      {/* Top Bar */}
      <div className={`kuro-liquid-sheet flex flex-wrap items-center justify-between gap-4 rounded-[26px] p-4 sm:p-5 ${profileAccent.border}`}>
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => navigate('/profile')}
            aria-label="Back to My Profile"
            className="kuro-btn-glass flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-lg sm:text-2xl font-black text-slate-900 dark:text-white truncate">
              Profile Customize
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              Manage your Display Name, CINEFLIX ID Card, Avatar &amp; Preferences
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowProfileSwitcher(true)}
            className="kuro-crimson-pill inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold whitespace-nowrap shrink-0"
          >
            <Users className="h-3.5 w-3.5" />
            <span>Switch Profile ({profiles.length}/5)</span>
          </button>
          <Link
            to="/profile/edit"
            className="kuro-glass-chip-dark inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <ImageIcon className="h-3.5 w-3.5 text-purple-400" />
            <span>Banner &amp; Avatar Studio</span>
          </Link>
        </div>
      </div>

      {/* Profile Avatar & Display Name Card */}
      <section className="kuro-liquid-glass rounded-[28px] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4 min-w-0">
            <button
              type="button"
              onClick={() => (user ? setShowAvatarGallery(true) : openAuthModal())}
              aria-label="Change profile avatar"
              className={`group relative h-20 w-20 shrink-0 overflow-hidden rounded-full border-2 bg-[#06070d] transition-transform duration-300 hover:scale-105 ${profileAccent.avatarRing}`}
            >
              <AnimeImage
                src={user ? activeProfile.avatarUrl : preferences.photoURL}
                alt={user ? activeProfile.name : preferences.displayName}
                variant="avatar"
                className="h-full w-full object-cover object-top"
              />
              <span className="absolute inset-0 flex items-center justify-center bg-black/60 opacity-0 transition-opacity group-hover:opacity-100">
                <Camera className="h-5 w-5 text-white" />
              </span>
            </button>

            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-base sm:text-lg font-extrabold text-slate-900 dark:text-white truncate">
                  {user ? activeProfile.name : preferences.displayName}
                </h2>
                {isKidsProfile && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-red-500/40 bg-red-600/20 px-2 py-0.5 text-[10px] font-bold uppercase text-red-300">
                    <ShieldCheck className="h-3 w-3" />
                    Kids
                  </span>
                )}
                <UserLevelBadge />
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                {user ? user.email : 'Guest Session · Sign in to sync across devices'}
              </p>
              {avatarSavedToast && (
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-500 dark:text-emerald-400">
                  <Check className="h-3.5 w-3.5" />
                  <span>Profile picture updated successfully</span>
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {user ? (
              <>
                <button
                  type="button"
                  onClick={() => setShowAvatarGallery(true)}
                  className="kuro-glass-chip-dark inline-flex min-h-[42px] items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
                >
                  <Camera className="h-3.5 w-3.5 text-red-400" />
                  <span>Change Avatar</span>
                </button>
                <Link
                  to="/profile/edit"
                  className="kuro-crimson-cta inline-flex min-h-[42px] items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0"
                >
                  <ImageIcon className="h-3.5 w-3.5" />
                  <span>Edit Profile Banner</span>
                </Link>
              </>
            ) : (
              firebaseEnabled && (
                <button
                  type="button"
                  onClick={openAuthModal}
                  className="kuro-crimson-cta inline-flex min-h-[42px] items-center gap-2 rounded-full px-5 py-2 text-xs font-bold text-white whitespace-nowrap shrink-0"
                >
                  <User className="h-4 w-4" />
                  <span>Sign In / Create Account</span>
                </button>
              )
            )}
          </div>
        </div>

        {/* Display Name & Update Name Form */}
        <form
          onSubmit={handleSaveProfile}
          className="border-t border-slate-200 dark:border-white/[0.08] pt-4 space-y-2"
        >
          <div className="flex flex-col sm:flex-row sm:items-end gap-3">
            <div className="w-full sm:max-w-md flex-1">
              <label
                htmlFor="profile-name-input"
                className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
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
              className="kuro-crimson-cta inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center gap-2 rounded-full px-5 text-xs font-bold text-white disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {nameSaving ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : savedToast ? (
                <>
                  <Check className="h-4 w-4" />
                  <span>Name Saved</span>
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
      </section>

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
              <label
                htmlFor="profile-status-input"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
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
              <span className="mt-1 block text-[10px] text-slate-500 dark:text-slate-400 text-right tabular-nums">
                {statusInput.length}/100
              </span>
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
                        ? 'kuro-crimson-cta text-white'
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
                    onClick={() =>
                      setSelectedThemeColor(
                        c.id as 'purple' | 'red' | 'blue' | 'pink' | 'gold' | 'cyan' | 'emerald'
                      )
                    }
                    className={`h-10 rounded-full ${c.bg} flex items-center justify-center transition-transform hover:scale-105 ${
                      selectedThemeColor === c.id
                        ? 'ring-2 ring-slate-900 dark:ring-white shadow-lg scale-105'
                        : 'opacity-70'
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
                    onClick={() =>
                      setSelectedLanguage(lang.id as 'sub' | 'dub' | 'hindi' | 'bengali')
                    }
                    className={`min-h-[40px] rounded-full px-2.5 py-2 text-xs font-bold transition-all truncate ${
                      selectedLanguage === lang.id
                        ? 'kuro-crimson-cta text-white'
                        : 'kuro-glass-chip-dark'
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
                  'Action',
                  'Romance',
                  'Comedy',
                  'Fantasy',
                  'Horror',
                  'Adventure',
                  'Mystery',
                  'Sci-Fi',
                  'Drama',
                  'Thriller',
                  'Sports',
                  'Slice of Life',
                  'Supernatural',
                  'Isekai',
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
                        isSelected ? 'kuro-crimson-pill' : 'kuro-glass-chip-dark'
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
              ) : (
                <span />
              )}
              <button
                type="submit"
                disabled={prefsSaving}
                className="kuro-crimson-cta inline-flex min-h-[44px] items-center gap-2 rounded-full px-6 py-2.5 text-xs font-extrabold text-white whitespace-nowrap shrink-0"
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
          className="pointer-events-none absolute -right-14 -top-14 h-44 w-44 rounded-full bg-rose-600/15 blur-3xl"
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

      {/* EMBEDDED MONTHLY WATCH CALENDAR & ACHIEVEMENT BADGES */}
      <section className="space-y-4 pt-2">
        <div className="flex items-center justify-between px-1">
          <h2 className="font-display text-sm font-bold text-violet-700 dark:text-violet-300">
            Daily Watch Activity &amp; Streak Calendar
          </h2>
          <Link
            to="/profile?tab=streak"
            className="text-xs font-semibold text-violet-700 hover:text-slate-900 dark:text-violet-300 dark:hover:text-white transition-colors"
          >
            Full View →
          </Link>
        </div>
        <StreakCalendarSection stats={watchStats} isAdmin={isAdmin} />
      </section>

      <section id="badge-collection" className="space-y-4 pt-2">
        <AchievementsSection
          stats={watchStats}
          isAdmin={isAdmin}
          variant="compact"
          onViewAll={() => navigate('/profile?tab=achievements')}
          equippedBadgeIds={equippedBadges}
          maxEquipped={MAX_EQUIPPED_BADGES}
          onToggleEquipBadge={toggleEquipBadge}
          equippingBadgeId={equippingBadgeId}
        />
      </section>

      {showAvatarGallery && (
        <Suspense fallback={null}>
          <AvatarGalleryModal
            isOpen={showAvatarGallery}
            currentAvatarUrl={user ? activeProfile.avatarUrl : preferences.photoURL}
            displayName={user ? activeProfile.name : preferences.displayName}
            onClose={() => setShowAvatarGallery(false)}
            onSave={handleSaveAvatar}
          />
        </Suspense>
      )}

      <ProfileSwitcherModal
        isOpen={showProfileSwitcher}
        onClose={() => setShowProfileSwitcher(false)}
      />
    </div>
  );
};

export default ProfileCustomizePage;
