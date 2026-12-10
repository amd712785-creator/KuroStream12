import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Image as ImageIcon,
  Loader2,
  Lock,
  Search,
  Sparkles,
  Upload,
  User,
  X,
} from 'lucide-react';
import { AnimeImage } from '@/src/components/AnimeImage';
import { OptimizedBannerImage } from '@/src/components/OptimizedBannerImage';
import { ASSETS } from '@/src/config/env';
import { useAuth } from '@/src/context/AuthContext';
import {
  ANIME_SERIES_FILTERS,
  fetchCharacterGalleryPage,
  type CharacterCategoryFilter,
} from '@/src/services/charactersApi';
import {
  BANNER_CATEGORIES,
  CURATED_PROFILE_BANNERS,
  isAvatarUnlocked,
  isBannerUnlocked,
  normalizeBannerCategory,
  subscribeCustomizationSettings,
  subscribeProfileBanners,
  type BannerCategory,
  type CustomizationSettings,
  type ProfileBanner,
} from '@/src/services/bannerService';
import { resolveMediaDisplayUrl } from '@/src/services/imageCacheService';
import { uploadUserProfileMedia, validateUserImageFile } from '@/src/services/userMediaService';
import type { AnimeCharacterAvatar } from '@/src/types/anime';

export const ProfileEditPage: React.FC = () => {
  const { user, isAdmin, preferences, updatePreferences, openAuthModal } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const initialTab = searchParams.get('tab') === 'avatars' ? 'avatars' : 'banners';
  const [activeTab, setActiveTab] = useState<'avatars' | 'banners'>(initialTab);
  const [selectedPhotoUrl, setSelectedPhotoUrl] = useState(
    preferences.photoURL || ASSETS.defaultAvatar
  );
  const [selectedBannerUrl, setSelectedBannerUrl] = useState(
    preferences.bannerURL || CURATED_PROFILE_BANNERS[0].imageUrl
  );
  const [displayNameInput, setDisplayNameInput] = useState(preferences.displayName || 'KuroStream User');
  const [isEditingName, setIsEditingName] = useState(false);

  // Pending device upload files & preview object URLs
  const [pendingAvatarFile, setPendingAvatarFile] = useState<File | null>(null);
  const [pendingBannerFile, setPendingBannerFile] = useState<File | null>(null);
  const avatarPreviewUrlRef = useRef<string | null>(null);
  const bannerPreviewUrlRef = useRef<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadStageLabel, setUploadStageLabel] = useState<string | null>(null);

  // Custom input states
  const [customAvatarInput, setCustomAvatarInput] = useState('');
  const [customBannerInput, setCustomBannerInput] = useState('');
  const [fileUploadError, setFileUploadError] = useState<string | null>(null);

  // Real-time custom profile banners & customization settings from Firestore
  const [banners, setBanners] = useState<ProfileBanner[]>(CURATED_PROFILE_BANNERS);
  const [customizationSettings, setCustomizationSettings] = useState<CustomizationSettings | null>(null);
  const [selectedBannerCategory, setSelectedBannerCategory] = useState<string>('All');
  const [bannerSearchQuery, setBannerSearchQuery] = useState('');

  // Progressive loading / pagination state (optimizes mobile/low-end device memory)
  const [visibleBannerCount, setVisibleBannerCount] = useState<number>(12);
  const bannerSentinelRef = useRef<HTMLDivElement>(null);
  const categoryScrollRef = useRef<HTMLDivElement>(null);

  // Save states
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [lockNotice, setLockNotice] = useState<string | null>(null);

  // Avatar Character Gallery state
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [seriesId, setSeriesId] = useState<string>('all');
  const [category, setCategory] = useState<CharacterCategoryFilter>('ALL');
  const [characters, setCharacters] = useState<AnimeCharacterAvatar[]>([]);
  const [page, setPage] = useState(1);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [loadingCharacters, setLoadingCharacters] = useState(false);
  const [loadingMoreCharacters, setLoadingMoreCharacters] = useState(false);
  const [characterError, setCharacterError] = useState<string | null>(null);

  const bannerFileInputRef = useRef<HTMLInputElement>(null);
  const avatarFileInputRef = useRef<HTMLInputElement>(null);

  // Clean up object URLs on unmount
  useEffect(() => {
    return () => {
      if (avatarPreviewUrlRef.current) URL.revokeObjectURL(avatarPreviewUrlRef.current);
      if (bannerPreviewUrlRef.current) URL.revokeObjectURL(bannerPreviewUrlRef.current);
    };
  }, []);

  // Sync initial preferences only when no unsaved local file preview is active
  useEffect(() => {
    if (preferences.photoURL && !pendingAvatarFile) setSelectedPhotoUrl(preferences.photoURL);
    if (preferences.bannerURL && !pendingBannerFile) setSelectedBannerUrl(preferences.bannerURL);
    if (preferences.displayName) setDisplayNameInput(preferences.displayName);
  }, [preferences, pendingAvatarFile, pendingBannerFile]);

  // Subscribe to real-time banners and unlock settings
  useEffect(() => {
    const unsubBanners = subscribeProfileBanners(
      (list) => {
        setBanners(list);
      },
      (err) => {
        console.warn('Failed to subscribe to profile banners:', err);
      }
    );

    const unsubSettings = subscribeCustomizationSettings(
      (settings) => {
        setCustomizationSettings(settings);
      },
      (err) => {
        console.warn('Failed to subscribe to customization settings:', err);
      }
    );

    return () => {
      unsubBanners();
      unsubSettings();
    };
  }, []);

  // Debounced avatar search
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Load avatar characters
  const loadCharacters = useCallback(
    async (targetPage: number, append: boolean) => {
      if (append) {
        setLoadingMoreCharacters(true);
      } else {
        setLoadingCharacters(true);
        setCharacterError(null);
      }
      try {
        const res = await fetchCharacterGalleryPage({
          search: debouncedSearch,
          seriesId,
          category,
          page: targetPage,
          perPage: 24,
        });
        setCharacters((prev) => {
          if (!append) return res.characters;
          const seen = new Set(prev.map((c) => c.id));
          const merged = [...prev];
          for (const item of res.characters) {
            if (!seen.has(item.id)) {
              seen.add(item.id);
              merged.push(item);
            }
          }
          return merged;
        });
        setPage(res.currentPage);
        setHasNextPage(res.hasNextPage);
      } catch (err) {
        setCharacterError(err instanceof Error ? err.message : 'Unable to load anime characters.');
      } finally {
        setLoadingCharacters(false);
        setLoadingMoreCharacters(false);
      }
    },
    [debouncedSearch, seriesId, category]
  );

  useEffect(() => {
    if (activeTab === 'avatars') {
      loadCharacters(1, false);
    }
  }, [activeTab, loadCharacters]);

  // Reset pagination on filter or category change
  useEffect(() => {
    setVisibleBannerCount(12);
  }, [selectedBannerCategory, bannerSearchQuery]);

  // Filtered banners
  const filteredBanners = banners.filter((b) => {
    if (b.enabled === false && !isAdmin) return false;
    const normalizedCat = normalizeBannerCategory(b.category);
    if (selectedBannerCategory !== 'All' && normalizedCat !== selectedBannerCategory) {
      return false;
    }
    if (bannerSearchQuery.trim()) {
      const q = bannerSearchQuery.toLowerCase();
      return b.title.toLowerCase().includes(q) || normalizedCat.toLowerCase().includes(q);
    }
    return true;
  });

  // Progressive scroll sentinel (intersection observer)
  useEffect(() => {
    if (!bannerSentinelRef.current) return;
    const el = bannerSentinelRef.current;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          setVisibleBannerCount((prev) => Math.min(prev + 12, filteredBanners.length));
        }
      },
      { rootMargin: '250px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [filteredBanners.length]);

  const displayedBanners = filteredBanners.slice(0, visibleBannerCount);
  const hasMoreBanners = visibleBannerCount < filteredBanners.length;

  // Category horizontal scroll buttons
  const scrollCategories = (direction: 'left' | 'right') => {
    if (!categoryScrollRef.current) return;
    const scrollAmount = 320;
    categoryScrollRef.current.scrollBy({
      left: direction === 'left' ? -scrollAmount : scrollAmount,
      behavior: 'smooth',
    });
  };

  const clearPendingAvatarFile = () => {
    setPendingAvatarFile(null);
    if (avatarPreviewUrlRef.current) {
      URL.revokeObjectURL(avatarPreviewUrlRef.current);
      avatarPreviewUrlRef.current = null;
    }
  };

  const clearPendingBannerFile = () => {
    setPendingBannerFile(null);
    if (bannerPreviewUrlRef.current) {
      URL.revokeObjectURL(bannerPreviewUrlRef.current);
      bannerPreviewUrlRef.current = null;
    }
  };

  // Handle banner selection
  const handleSelectBanner = (banner: ProfileBanner) => {
    const unlocked = isBannerUnlocked(banner, customizationSettings, isAdmin);
    if (!unlocked) {
      setLockNotice(`"${banner.title}" is currently locked. Admins can unlock it in the Admin Dashboard.`);
      window.setTimeout(() => setLockNotice(null), 4000);
      return;
    }
    setLockNotice(null);
    clearPendingBannerFile();
    setSelectedBannerUrl(banner.imageUrl);
  };

  // Handle avatar selection
  const handleSelectAvatar = (ch: AnimeCharacterAvatar) => {
    const unlocked = isAvatarUnlocked(ch.id, customizationSettings, isAdmin);
    if (!unlocked) {
      setLockNotice(`"${ch.name}" avatar is currently locked by the admin.`);
      window.setTimeout(() => setLockNotice(null), 4000);
      return;
    }
    setLockNotice(null);
    clearPendingAvatarFile();
    setSelectedPhotoUrl(ch.imageUrl);
  };

  // File selection for Banner (preview first, uploaded on Save)
  const handleBannerFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      validateUserImageFile(file);
    } catch (err) {
      setFileUploadError(err instanceof Error ? err.message : 'Please select a valid image file.');
      return;
    }

    setFileUploadError(null);
    setSaveError(null);
    const previewUrl = URL.createObjectURL(file);
    if (bannerPreviewUrlRef.current) URL.revokeObjectURL(bannerPreviewUrlRef.current);
    bannerPreviewUrlRef.current = previewUrl;
    setPendingBannerFile(file);
    setSelectedBannerUrl(previewUrl);
  };

  // File selection for Avatar (preview first, uploaded on Save)
  const handleAvatarFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      validateUserImageFile(file);
    } catch (err) {
      setFileUploadError(err instanceof Error ? err.message : 'Please select a valid image file.');
      return;
    }

    setFileUploadError(null);
    setSaveError(null);
    const previewUrl = URL.createObjectURL(file);
    if (avatarPreviewUrlRef.current) URL.revokeObjectURL(avatarPreviewUrlRef.current);
    avatarPreviewUrlRef.current = previewUrl;
    setPendingAvatarFile(file);
    setSelectedPhotoUrl(previewUrl);
  };

  // Upload any pending device images & save changes to Firestore + Firebase Auth
  const handleSaveAll = async () => {
    if (!user) {
      openAuthModal();
      return;
    }

    const trimmedName = displayNameInput.trim();
    if (!trimmedName) {
      setSaveError('Display name cannot be empty.');
      return;
    }
    if (trimmedName.length < 2 || trimmedName.length > 60) {
      setSaveError('Display name must be between 2 and 60 characters.');
      return;
    }

    setSaving(true);
    setSaveError(null);
    setFileUploadError(null);
    setUploadProgress(null);
    setUploadStageLabel(null);

    try {
      let finalPhotoUrl = selectedPhotoUrl;
      if (pendingAvatarFile) {
        setUploadStageLabel('Uploading profile picture...');
        const uploadedAvatar = await uploadUserProfileMedia(pendingAvatarFile, 'avatar', (pct) => {
          setUploadProgress(pct);
        });
        finalPhotoUrl = uploadedAvatar.imageUrl;
        clearPendingAvatarFile();
        setSelectedPhotoUrl(finalPhotoUrl);
      }

      let finalBannerUrl = selectedBannerUrl;
      if (pendingBannerFile) {
        setUploadStageLabel('Uploading profile banner...');
        const uploadedBanner = await uploadUserProfileMedia(pendingBannerFile, 'banner', (pct) => {
          setUploadProgress(pct);
        });
        finalBannerUrl = uploadedBanner.imageUrl;
        clearPendingBannerFile();
        setSelectedBannerUrl(finalBannerUrl);
      }

      setUploadStageLabel('Saving profile...');
      await updatePreferences({
        photoURL: finalPhotoUrl,
        bannerURL: finalBannerUrl,
        displayName: trimmedName,
      });

      setUploadProgress(null);
      setUploadStageLabel(null);
      setSaveSuccess(true);
      window.setTimeout(() => {
        setSaveSuccess(false);
        navigate('/profile');
      }, 1200);
    } catch (err) {
      setUploadProgress(null);
      setUploadStageLabel(null);
      setSaveError(err instanceof Error ? err.message : 'Failed to save profile changes.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--theme-bg,#ffffff)] text-slate-900 dark:text-slate-100 pb-24">
      {/* 1. Large Customizable Banner with Live Preview */}
      <div className="relative h-56 sm:h-72 lg:h-80 w-full overflow-hidden bg-slate-900 dark:bg-[#080910]">
        <OptimizedBannerImage
          src={selectedBannerUrl}
          alt="Profile Banner Live Preview"
          priority
          className="h-full w-full object-cover filter brightness-95 transition-all duration-300"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[var(--theme-bg,#020205)] via-black/35 to-black/15 pointer-events-none" />

        {/* Top Header Controls */}
        <div
          className="absolute inset-x-0 top-0 z-20 flex items-center justify-between px-4 py-4 sm:px-8"
          style={{ paddingTop: 'max(1rem, env(safe-area-inset-top))' }}
        >
          <button
            type="button"
            onClick={() => navigate('/profile')}
            aria-label="Back to profile"
            className="kuro-btn-glass flex h-11 w-11 items-center justify-center rounded-full transition-transform hover:scale-105 active:scale-95"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('banners')}
              className={`inline-flex min-h-[42px] items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-all ${
                activeTab === 'banners' ? 'kuro-btn-active' : 'kuro-btn-glass'
              }`}
            >
              <ImageIcon className="h-4 w-4 text-violet-600 dark:text-violet-300" />
              <span>Change Banner</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('avatars')}
              className={`inline-flex min-h-[42px] items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-all ${
                activeTab === 'avatars' ? 'kuro-btn-active' : 'kuro-btn-glass'
              }`}
            >
              <Camera className="h-4 w-4 text-fuchsia-600 dark:text-fuchsia-300" />
              <span>Change Avatar</span>
            </button>
          </div>
        </div>
      </div>

      {/* Profile Info Header overlapping Banner */}
      <div className="mx-auto max-w-5xl px-4 sm:px-6">
        <div className="relative -mt-20 sm:-mt-24 flex flex-col items-center text-center">
          {/* Avatar with glowing purple/pink neon border */}
          <div className="relative group">
            <div className="relative h-32 w-32 sm:h-40 sm:w-40 overflow-hidden rounded-full border-4 border-purple-500 bg-slate-200 dark:bg-[#080910] shadow-[0_0_38px_rgba(168,85,247,0.45),0_0_24px_rgba(236,72,153,0.22)] dark:shadow-[0_0_38px_rgba(168,85,247,0.68),0_0_24px_rgba(236,72,153,0.3)] ring-4 ring-purple-500/20 transition-transform duration-200 group-hover:scale-105">
              <AnimeImage
                src={selectedPhotoUrl}
                alt={displayNameInput}
                variant="avatar"
                className="h-full w-full object-cover object-top"
              />
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('avatars')}
              aria-label="Change Avatar"
              className="absolute bottom-1 right-1 flex h-10 w-10 items-center justify-center rounded-full border-2 border-white dark:border-[#020205] bg-gradient-to-br from-purple-600 to-pink-600 text-white shadow-lg transition-transform hover:scale-110 active:scale-95"
            >
              <Camera className="h-5 w-5" />
            </button>
          </div>

          {/* Profile Name & Edit Name */}
          <div className="mt-4 flex flex-col items-center gap-2 w-full max-w-md">
            {isEditingName ? (
              <div className="flex w-full items-center gap-2">
                <input
                  type="text"
                  maxLength={60}
                  value={displayNameInput}
                  onChange={(e) => {
                    setDisplayNameInput(e.target.value);
                    if (saveError) setSaveError(null);
                  }}
                  placeholder="Enter display name (2-60 chars)"
                  className="kuro-liquid-input h-11 flex-1 rounded-full px-4 text-center text-base font-bold"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={() => {
                    const trimmed = displayNameInput.trim();
                    if (trimmed.length < 2) {
                      setSaveError('Display name must be at least 2 characters.');
                      return;
                    }
                    setDisplayNameInput(trimmed);
                    setIsEditingName(false);
                  }}
                  className="kuro-btn-primary h-11 rounded-full px-5 text-xs font-semibold"
                >
                  Done
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2.5">
                <h1 className="font-display text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
                  {displayNameInput || 'Unnamed User'}
                </h1>
                <button
                  type="button"
                  onClick={() => setIsEditingName(true)}
                  className="kuro-btn-glass inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold text-violet-700 dark:text-violet-300"
                >
                  <Edit3 className="h-3 w-3" />
                  <span>Edit Name</span>
                </button>
              </div>
            )}
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {user?.email || 'Guest Profile'}
              {isAdmin && (
                <span className="ml-1.5 font-semibold text-violet-600 dark:text-violet-400">· Administrator (All Customizations Unlocked)</span>
              )}
            </p>
          </div>
        </div>

        {/* Action Save Bar */}
        <div className="kuro-liquid-sheet mt-6 flex flex-col sm:flex-row items-center justify-between gap-4 rounded-3xl p-4 sm:p-5">
          <div className="text-xs text-slate-700 dark:text-slate-300 w-full sm:w-auto">
            {saveSuccess ? (
              <span className="font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                <Check className="h-4 w-4" /> Profile updated successfully! Redirecting...
              </span>
            ) : saveError ? (
              <span className="font-semibold text-rose-600 dark:text-rose-400">{saveError}</span>
            ) : saving && uploadStageLabel ? (
              <div className="space-y-1.5">
                <span className="font-semibold text-violet-700 dark:text-violet-300 flex items-center gap-1.5 tabular-nums">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  {uploadStageLabel} {uploadProgress !== null ? `(${uploadProgress}%)` : ''}
                </span>
                {uploadProgress !== null && (
                  <div className="h-1.5 w-48 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500 transition-all duration-150"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                )}
              </div>
            ) : lockNotice ? (
              <span className="font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5" /> {lockNotice}
              </span>
            ) : pendingAvatarFile || pendingBannerFile ? (
              <span className="flex items-center gap-1.5 text-fuchsia-700 dark:text-fuchsia-300 font-medium">
                <Sparkles className="h-3.5 w-3.5" />
                Preview ready. Tap &ldquo;Save Changes&rdquo; to upload and apply permanently.
              </span>
            ) : (
              <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
                <Sparkles className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />
                Live preview active. Tap any avatar or banner to preview, then save changes.
              </span>
            )}
          </div>
          <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
            <button
              type="button"
              onClick={() => navigate('/profile')}
              disabled={saving}
              className="kuro-btn-glass min-h-[42px] rounded-full px-5 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveAll}
              disabled={saving}
              className="kuro-btn-primary inline-flex min-h-[42px] items-center gap-2 rounded-full px-6 py-2 text-xs sm:text-sm font-bold disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              <span>
                {saving
                  ? uploadProgress !== null
                    ? `Uploading ${uploadProgress}%`
                    : 'Saving...'
                  : 'Save Changes'}
              </span>
            </button>
          </div>
        </div>

        {/* Tabs: Banners / Avatars */}
        <div className="mt-8 space-y-6">
          <div className="flex justify-center">
            <div className="kuro-segment-track inline-flex rounded-full p-1 gap-1">
              <button
                type="button"
                onClick={() => setActiveTab('banners')}
                className={`flex items-center gap-2 rounded-full px-7 py-3 text-xs sm:text-sm font-bold transition-all ${
                  activeTab === 'banners'
                    ? 'kuro-segment-active text-white'
                    : 'kuro-segment-idle'
                }`}
              >
                <ImageIcon className={`h-4 w-4 ${activeTab === 'banners' ? 'text-violet-200' : 'text-violet-600 dark:text-violet-300'}`} />
                <span className="tabular-nums">Anime Banners ({banners.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('avatars')}
                className={`flex items-center gap-2 rounded-full px-7 py-3 text-xs sm:text-sm font-bold transition-all ${
                  activeTab === 'avatars'
                    ? 'kuro-segment-active text-white'
                    : 'kuro-segment-idle'
                }`}
              >
                <User className={`h-4 w-4 ${activeTab === 'avatars' ? 'text-fuchsia-200' : 'text-fuchsia-600 dark:text-fuchsia-300'}`} />
                <span>Anime Avatars</span>
              </button>
            </div>
          </div>

          {/* TAB 1: BANNERS GALLERY */}
          {activeTab === 'banners' && (
            <div className="space-y-6">
              {/* Category Filters Bar & Search */}
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-violet-600 dark:text-violet-400" />
                      <span>Anime Banner Gallery</span>
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      High-resolution WebP landscape banners across 15 popular anime collections.
                    </p>
                  </div>

                  <div className="relative w-full sm:w-64">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="search"
                      value={bannerSearchQuery}
                      onChange={(e) => setBannerSearchQuery(e.target.value)}
                      placeholder="Search anime banners..."
                      className="kuro-liquid-input h-10 w-full rounded-full pl-9 pr-3.5 text-xs"
                    />
                  </div>
                </div>

                {/* 15 Category Filter Pills with Smooth Left/Right Navigation */}
                <div className="relative flex items-center">
                  <button
                    type="button"
                    onClick={() => scrollCategories('left')}
                    aria-label="Scroll categories left"
                    className="kuro-btn-glass hidden sm:flex z-10 mr-1.5 h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-600 dark:text-slate-300"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>

                  <div
                    ref={categoryScrollRef}
                    className="flex items-center gap-2 overflow-x-auto pb-2 no-scrollbar scroll-smooth flex-1"
                  >
                    {BANNER_CATEGORIES.map((cat) => {
                      const isSelected = selectedBannerCategory === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setSelectedBannerCategory(cat)}
                          className={`min-h-[38px] whitespace-nowrap shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold transition-all ${
                            isSelected
                              ? 'kuro-btn-active'
                              : 'kuro-btn-glass text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {cat}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => scrollCategories('right')}
                    aria-label="Scroll categories right"
                    className="kuro-btn-glass hidden sm:flex z-10 ml-1.5 h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-600 dark:text-slate-300"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Upload & Custom URL Section */}
              <div className="kuro-liquid-glass rounded-3xl p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-xs font-bold text-slate-800 dark:text-slate-200">
                    Custom Banner Upload &amp; Image Link
                  </h3>
                  {fileUploadError && (
                    <span className="text-xs font-medium text-rose-600 dark:text-rose-400">{fileUploadError}</span>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-3">
                  <input
                    ref={bannerFileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleBannerFile}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => bannerFileInputRef.current?.click()}
                    disabled={saving}
                    className="kuro-btn-glass w-full sm:w-auto min-h-[42px] inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-purple-700 hover:text-purple-900 dark:text-purple-300 dark:hover:text-white disabled:opacity-60 whitespace-nowrap"
                  >
                    <Upload className="h-4 w-4" />
                    <span>{pendingBannerFile ? 'Change Selected File' : 'Upload From Device'}</span>
                  </button>

                  <div className="flex-1 flex w-full gap-2">
                    <input
                      type="url"
                      value={customBannerInput}
                      onChange={(e) => setCustomBannerInput(e.target.value)}
                      placeholder="Or paste external banner image URL..."
                      className="kuro-liquid-input h-10 flex-1 rounded-full px-4 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const trimmed = customBannerInput.trim();
                        if (trimmed) {
                          if (!/^https?:\/\//i.test(trimmed)) {
                            setFileUploadError('Banner link must start with https:// or http://');
                            return;
                          }
                          setFileUploadError(null);
                          clearPendingBannerFile();
                          setSelectedBannerUrl(trimmed);
                          setCustomBannerInput('');
                        }
                      }}
                      className="kuro-btn-primary rounded-full px-5 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
                    >
                      Apply
                    </button>
                  </div>
                </div>
              </div>

              {/* Banner Cards Grid: Progressive Loading, Optimized WebP Image, Glowing Purple Border on Selection */}
              {filteredBanners.length === 0 ? (
                <div className="kuro-liquid-glass rounded-3xl p-10 text-center">
                  <ImageIcon className="mx-auto h-8 w-8 text-slate-500" />
                  <p className="mt-2 text-sm font-semibold text-slate-800 dark:text-slate-300">No banners found</p>
                  <p className="text-xs text-slate-500">
                    Try selecting another category or clear your search query.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {displayedBanners.map((banner) => {
                      const isSelected = selectedBannerUrl === banner.imageUrl;
                      const unlocked = isBannerUnlocked(banner, customizationSettings, isAdmin);

                      return (
                        <div
                          key={banner.id}
                          onClick={() => handleSelectBanner(banner)}
                          className={`kuro-card-glass-rim group relative aspect-[16/9] cursor-pointer overflow-hidden rounded-2xl transition-all duration-200 ${
                            isSelected
                              ? 'border-purple-400 ring-2 ring-purple-500 shadow-[0_0_25px_rgba(168,85,247,0.7)] scale-[1.02]'
                              : ''
                          }`}
                        >
                          {/* Optimized Thumbnail-First WebP Banner Loader */}
                          <OptimizedBannerImage
                            src={banner.imageUrl}
                            thumbnailUrl={banner.thumbnailUrl}
                            alt={banner.title}
                            className="h-full w-full"
                          />

                          {/* Dark gradient overlay for text readability */}
                          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent pointer-events-none" />

                          {/* Top Badges: Category & Lock Status */}
                          <div className="absolute left-2.5 top-2.5 right-2.5 flex items-center justify-between pointer-events-none">
                            <span className="kuro-liquid-pill rounded-full px-2.5 py-0.5 text-[10px] font-semibold text-violet-700 dark:text-violet-200">
                              {normalizeBannerCategory(banner.category)}
                            </span>

                            {!unlocked && (
                              <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-950/75 px-2.5 py-0.5 text-[10px] font-bold text-amber-300 backdrop-blur-md">
                                <Lock className="h-3 w-3" />
                                <span>Locked</span>
                              </span>
                            )}
                          </div>

                          {/* Title & Selected indicator at bottom */}
                          <div className="absolute inset-x-0 bottom-0 p-3 flex items-end justify-between gap-2 pointer-events-none">
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs sm:text-sm font-bold text-white drop-shadow-md">
                                {banner.title}
                              </p>
                            </div>

                            {isSelected && (
                              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-violet-600 text-white shadow-[0_0_12px_rgba(168,85,247,0.8)] border border-violet-300">
                                <Check className="h-4 w-4" />
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Progressive Scroll Sentinel & Load More */}
                  {hasMoreBanners && (
                    <div ref={bannerSentinelRef} className="pt-4 text-center">
                      <button
                        type="button"
                        onClick={() => setVisibleBannerCount((prev) => prev + 12)}
                        className="kuro-btn-glass rounded-full px-6 py-2.5 text-xs font-semibold"
                      >
                        Show More Banners ({filteredBanners.length - visibleBannerCount} remaining)
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: ANIME AVATARS */}
          {activeTab === 'avatars' && (
            <div className="space-y-6">
              {/* Search & Series Filters */}
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative flex-1 max-w-md">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Search characters (Gojo, Naruto, Luffy, Tanjiro)..."
                    className="kuro-liquid-input h-10 w-full rounded-full pl-10 pr-4 text-xs sm:text-sm"
                  />
                </div>

                <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                  {ANIME_SERIES_FILTERS.slice(0, 7).map((series) => (
                    <button
                      key={series.id}
                      type="button"
                      onClick={() => setSeriesId(series.id)}
                      className={`min-h-[36px] whitespace-nowrap shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${
                        seriesId === series.id
                          ? 'kuro-btn-active'
                          : 'kuro-btn-glass text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {series.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Custom Avatar Upload & URL */}
              <div className="kuro-liquid-glass rounded-3xl p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-xs font-bold text-slate-800 dark:text-slate-200">
                    Custom Avatar Upload &amp; Image Link
                  </h3>
                  {fileUploadError && (
                    <span className="text-xs font-medium text-rose-600 dark:text-rose-400">{fileUploadError}</span>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-3">
                  <input
                    ref={avatarFileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarFile}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => avatarFileInputRef.current?.click()}
                    disabled={saving}
                    className="kuro-btn-glass w-full sm:w-auto min-h-[42px] inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-pink-700 hover:text-pink-900 dark:text-pink-300 dark:hover:text-white disabled:opacity-60 whitespace-nowrap"
                  >
                    <Upload className="h-4 w-4" />
                    <span>{pendingAvatarFile ? 'Change Selected Photo' : 'Upload Avatar'}</span>
                  </button>

                  <div className="flex-1 flex w-full gap-2">
                    <input
                      type="url"
                      value={customAvatarInput}
                      onChange={(e) => setCustomAvatarInput(e.target.value)}
                      placeholder="Or paste external avatar image URL..."
                      className="kuro-liquid-input h-10 flex-1 rounded-full px-4 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const trimmed = customAvatarInput.trim();
                        if (trimmed) {
                          if (!/^https?:\/\//i.test(trimmed)) {
                            setFileUploadError('Avatar link must start with https:// or http://');
                            return;
                          }
                          setFileUploadError(null);
                          clearPendingAvatarFile();
                          setSelectedPhotoUrl(trimmed);
                          setCustomAvatarInput('');
                        }
                      }}
                      className="kuro-btn-primary rounded-full px-5 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
                    >
                      Apply
                    </button>
                  </div>
                </div>
              </div>

              {/* Characters Grid */}
              {loadingCharacters ? (
                <div className="grid grid-cols-4 gap-3 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-8">
                  {Array.from({ length: 16 }).map((_, i) => (
                    <div key={i} className="kuro-skeleton aspect-square rounded-2xl" />
                  ))}
                </div>
              ) : characterError ? (
                <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 dark:bg-rose-950/20 p-6 text-center text-xs text-rose-700 dark:text-rose-300">
                  {characterError}
                </div>
              ) : (
                <div className="space-y-6">
                  <div className="grid grid-cols-4 gap-3 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-8">
                    {characters.map((ch) => {
                      const isSelected = selectedPhotoUrl === ch.imageUrl;
                      const unlocked = isAvatarUnlocked(ch.id, customizationSettings, isAdmin);

                      return (
                        <div
                          key={ch.id}
                          onClick={() => handleSelectAvatar(ch)}
                          className={`kuro-card-glass-rim group relative aspect-square cursor-pointer overflow-hidden rounded-2xl transition-all duration-200 ${
                            isSelected
                              ? 'border-purple-400 ring-2 ring-purple-500 shadow-[0_0_20px_rgba(168,85,247,0.7)] scale-105'
                              : 'hover:scale-[1.03]'
                          }`}
                        >
                          <img
                            src={resolveMediaDisplayUrl(ch.imageUrl)}
                            alt={ch.name}
                            loading="lazy"
                            className="h-full w-full object-cover object-top transition-transform duration-200 group-hover:scale-105"
                            referrerPolicy="no-referrer"
                          />

                          {/* Gradient shadow for name */}
                          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />

                          <p className="absolute bottom-1 inset-x-1 truncate text-[10px] font-semibold text-white text-center opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                            {ch.name}
                          </p>

                          {!unlocked && (
                            <span className="absolute left-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-amber-950/90 text-amber-300 border border-amber-400/40 shadow pointer-events-none">
                              <Lock className="h-2.5 w-2.5" />
                            </span>
                          )}

                          {isSelected && (
                            <span className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-violet-600 text-white shadow border border-violet-300 pointer-events-none">
                              <Check className="h-3 w-3" />
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {hasNextPage && (
                    <div className="text-center pt-2">
                      <button
                        type="button"
                        onClick={() => loadCharacters(page + 1, true)}
                        disabled={loadingMoreCharacters}
                        className="kuro-btn-glass min-h-[44px] rounded-full px-6 py-2.5 text-xs font-semibold"
                      >
                        {loadingMoreCharacters ? (
                          <span className="flex items-center gap-2">
                            <Loader2 className="h-4 w-4 animate-spin" /> Loading more...
                          </span>
                        ) : (
                          'Load More Characters'
                        )}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
export default ProfileEditPage;
