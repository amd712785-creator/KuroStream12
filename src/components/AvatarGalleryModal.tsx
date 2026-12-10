import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import {
  Check,
  Loader2,
  RotateCcw,
  Search,
  Upload,
  User,
  X,
} from 'lucide-react';
import { ASSETS } from '@/src/config/env';
import {
  ANIME_SERIES_FILTERS,
  fetchCharacterGalleryPage,
  type CharacterCategoryFilter,
} from '@/src/services/charactersApi';
import { resolveMediaDisplayUrl } from '@/src/services/imageCacheService';
import { uploadUserProfileMedia, validateUserImageFile } from '@/src/services/userMediaService';
import type { AnimeCharacterAvatar } from '@/src/types/anime';

interface AvatarGalleryModalProps {
  isOpen: boolean;
  currentAvatarUrl?: string;
  displayName: string;
  onClose: () => void;
  onSave: (photoURL: string) => Promise<void>;
}

const CATEGORY_TABS: Array<{ id: CharacterCategoryFilter; label: string }> = [
  { id: 'ALL', label: 'All Characters' },
  { id: 'MAIN', label: 'Main Cast' },
  { id: 'SUPPORTING', label: 'Supporting' },
];

export const AvatarGalleryModal: React.FC<AvatarGalleryModalProps> = ({
  isOpen,
  currentAvatarUrl,
  displayName,
  onClose,
  onSave,
}) => {
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [seriesId, setSeriesId] = useState<string>('all');
  const [category, setCategory] = useState<CharacterCategoryFilter>('ALL');

  const [characters, setCharacters] = useState<AnimeCharacterAvatar[]>([]);
  const [page, setPage] = useState(1);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedAvatar, setSelectedAvatar] = useState<{
    url: string;
    name: string;
    series: string;
    role?: string | null;
  }>({
    url: currentAvatarUrl || ASSETS.defaultAvatar,
    name: 'Current Avatar',
    series: displayName,
  });
  const [saving, setSaving] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [pendingUploadFile, setPendingUploadFile] = useState<File | null>(null);
  const [pendingPreviewUrl, setPendingPreviewUrl] = useState<string | null>(null);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const loadMoreSentinelRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const clearPendingUpload = useCallback(() => {
    setPendingUploadFile(null);
    setPendingPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  }, []);

  useEffect(() => {
    return () => {
      if (pendingPreviewUrl) {
        URL.revokeObjectURL(pendingPreviewUrl);
      }
    };
  }, [pendingPreviewUrl]);

  // Sync preview selection whenever modal opens
  useEffect(() => {
    if (isOpen) {
      const startUrl = currentAvatarUrl || ASSETS.defaultAvatar;
      clearPendingUpload();
      setSelectedAvatar({
        url: startUrl,
        name: startUrl === ASSETS.defaultAvatar ? 'Default Avatar' : 'Current Profile Picture',
        series: displayName,
      });
      setUploadProgress(null);
      setSaveError(null);
    }
  }, [isOpen, currentAvatarUrl, displayName, clearPendingUpload]);

  // Debounce search input
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, saving, onClose]);

  const loadCharacters = useCallback(
    async (targetPage: number, append: boolean) => {
      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
        setError(null);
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
        setError(err instanceof Error ? err.message : 'Unable to load anime characters right now.');
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [debouncedSearch, seriesId, category]
  );

  // Fetch initial page when modal opens or filters change
  useEffect(() => {
    if (!isOpen) return;
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
    loadCharacters(1, false);
  }, [isOpen, loadCharacters]);

  // Infinite scroll observer
  useEffect(() => {
    if (!isOpen || !hasNextPage || loading || loadingMore) return;
    const sentinel = loadMoreSentinelRef.current;
    const root = scrollContainerRef.current;
    if (!sentinel || !root) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadCharacters(page + 1, true);
        }
      },
      { root, rootMargin: '220px' }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [isOpen, hasNextPage, loading, loadingMore, page, loadCharacters]);

  const handleUseDefault = () => {
    clearPendingUpload();
    setSelectedAvatar({
      url: ASSETS.defaultAvatar,
      name: 'Default KuroStream Avatar',
      series: 'Standard Profile Picture',
    });
    setSaveError(null);
  };

  const handleLocalFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      validateUserImageFile(file);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Invalid image file selected.');
      return;
    }

    const previewObjectUrl = URL.createObjectURL(file);
    setPendingPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return previewObjectUrl;
    });
    setPendingUploadFile(file);
    setSelectedAvatar({
      url: previewObjectUrl,
      name: file.name || 'Custom Gallery Photo',
      series: 'Device Photo (Tap Save to upload)',
    });
    setSaveError(null);
  };

  const handleSave = async () => {
    if (!selectedAvatar.url || saving) return;
    setSaving(true);
    setSaveError(null);
    setUploadProgress(pendingUploadFile ? 5 : null);
    try {
      let finalUrl = selectedAvatar.url;
      if (pendingUploadFile) {
        const uploaded = await uploadUserProfileMedia(pendingUploadFile, 'avatar', (pct) => {
          setUploadProgress(pct);
        });
        finalUrl = uploaded.imageUrl;
      }
      await onSave(finalUrl);
      clearPendingUpload();
      setUploadProgress(null);
      onClose();
    } catch (err) {
      setUploadProgress(null);
      setSaveError(
        err instanceof Error ? err.message : 'Failed to save profile picture. Please try again.'
      );
    } finally {
      setSaving(false);
    }
  };

  const activeSeriesLabel =
    ANIME_SERIES_FILTERS.find((s) => s.id === seriesId)?.label || 'All Anime';

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {isOpen && (
          <motion.div
            key="avatar-gallery-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => {
              if (e.target === e.currentTarget && !saving) onClose();
            }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-2 sm:p-4 backdrop-blur-xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="avatar-gallery-title"
          >
            <motion.div
              key="avatar-gallery-sheet"
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="kuro-liquid-sheet relative flex h-[92vh] max-h-[860px] w-full max-w-6xl flex-col overflow-hidden rounded-[28px]"
            >
              {/* Subtle iOS 26 top specular glass sheen */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-violet-500/[0.12] via-white/[0.03] to-transparent"
              />

              {/* Header */}
              <div className="relative flex items-center justify-between gap-4 border-b border-slate-200 dark:border-white/[0.08] px-5 py-4 sm:px-6">
                <div className="min-w-0">
                  <h2
                    id="avatar-gallery-title"
                    className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white sm:text-xl text-balance"
                  >
                    Anime Character Avatar Gallery
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                    Choose an anime character portrait for your profile or switch back to the default avatar
                  </p>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  disabled={saving}
                  aria-label="Close avatar gallery"
                  className="kuro-btn-glass flex h-11 w-11 shrink-0 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
                >
                  <X className="h-4.5 w-4.5" />
                </button>
              </div>

              {/* Search & Filter Controls */}
              <div className="relative space-y-3 border-b border-slate-200 dark:border-white/[0.07] bg-slate-50/70 dark:bg-white/[0.02] px-5 py-3.5 sm:px-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="relative flex-1 max-w-md">
                    <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="search"
                      value={searchInput}
                      onChange={(e) => setSearchInput(e.target.value)}
                      placeholder="Search character (e.g. Gojo, Naruto, Luffy, Jinwoo)..."
                      aria-label="Search anime characters by name"
                      className="kuro-liquid-input h-11 w-full rounded-full pl-10 pr-10 text-sm"
                    />
                    {searchInput && (
                      <button
                        type="button"
                        onClick={() => setSearchInput('')}
                        aria-label="Clear search"
                        className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Role / Category Segmented Control */}
                  <div
                    role="tablist"
                    aria-label="Character category"
                    className="kuro-segment-track inline-flex shrink-0 items-center gap-1 rounded-full p-1"
                  >
                    {CATEGORY_TABS.map((tabItem) => {
                      const active = category === tabItem.id;
                      return (
                        <button
                          key={tabItem.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setCategory(tabItem.id)}
                          className={`min-h-[40px] whitespace-nowrap shrink-0 rounded-full px-4 py-2 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
                            active ? 'kuro-segment-active' : 'kuro-segment-idle'
                          }`}
                        >
                          {tabItem.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Anime Series Filter Row */}
                <div
                  className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1"
                  aria-label="Filter characters by anime series"
                >
                  {ANIME_SERIES_FILTERS.map((series) => {
                    const active = seriesId === series.id;
                    return (
                      <button
                        key={series.id}
                        type="button"
                        onClick={() => setSeriesId(series.id)}
                        className={`min-h-[38px] whitespace-nowrap shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
                          active ? 'kuro-btn-active' : 'kuro-btn-glass text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {series.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Body: Responsive Grid + Live Preview Sidebar */}
              <div className="relative flex min-h-0 flex-1 flex-col lg:flex-row">
                {/* Preview & Save Panel */}
                <aside className="flex flex-col justify-between gap-4 border-b border-slate-200 dark:border-white/[0.08] bg-slate-50/70 dark:bg-white/[0.025] p-4 sm:p-5 lg:w-72 lg:shrink-0 lg:border-b-0 lg:border-r">
                  <div className="flex items-center gap-4 lg:flex-col lg:items-center lg:text-center">
                    <div className="kuro-card-glass-rim relative h-20 w-20 shrink-0 overflow-hidden rounded-3xl lg:h-36 lg:w-36">
                      <CharacterPortraitImg
                        src={selectedAvatar.url}
                        alt={selectedAvatar.name}
                        className="h-full w-full object-cover"
                      />
                    </div>

                    <div className="min-w-0 flex-1 lg:w-full">
                      <p className="text-xs font-medium text-violet-700 dark:text-violet-300">Live Preview</p>
                      <h3 className="font-display mt-0.5 truncate text-base font-bold text-slate-900 dark:text-white">
                        {selectedAvatar.name}
                      </h3>
                      <p className="mt-0.5 truncate text-xs text-slate-600 dark:text-slate-400">
                        {[selectedAvatar.series, selectedAvatar.role].filter(Boolean).join(' · ')}
                      </p>

                      {/* Mini header chip preview */}
                      <div className="kuro-liquid-pill mt-3 hidden items-center justify-center gap-2 rounded-full px-3 py-1.5 lg:inline-flex">
                        <CharacterPortraitImg
                          src={selectedAvatar.url}
                          alt={displayName}
                          className="h-6 w-6 rounded-full object-cover"
                        />
                        <span className="max-w-[140px] truncate text-xs font-medium text-slate-800 dark:text-slate-200">
                          {displayName}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 lg:flex-col lg:items-stretch">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif,image/*"
                      onChange={handleLocalFileChange}
                      className="hidden"
                    />

                    {saveError && (
                      <p className="w-full rounded-2xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-200">
                        {saveError}
                      </p>
                    )}

                    {uploadProgress !== null && (
                      <div className="w-full space-y-1">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-violet-700 dark:text-violet-300">
                          <span>Uploading photo...</span>
                          <span className="tabular-nums">{uploadProgress}%</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500 transition-all duration-150"
                            style={{ width: `${uploadProgress}%` }}
                          />
                        </div>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={handleSave}
                      disabled={saving}
                      className="kuro-btn-primary inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold disabled:opacity-60 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
                    >
                      {saving ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>
                            {uploadProgress !== null ? `Uploading (${uploadProgress}%)` : 'Saving...'}
                          </span>
                        </>
                      ) : (
                        <>
                          <Check className="h-4 w-4" />
                          <span>Save Profile Picture</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={saving}
                      className="kuro-btn-glass inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border-violet-500/35 dark:border-violet-400/30 px-3.5 py-2 text-xs font-semibold text-violet-700 dark:text-violet-200 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>Upload from Phone</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleUseDefault}
                      disabled={saving}
                      className="kuro-btn-glass inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Default Picture</span>
                    </button>
                  </div>
                </aside>

                {/* Scrollable Character Grid */}
                <div
                  ref={scrollContainerRef}
                  className="flex-1 overflow-y-auto p-4 sm:p-6"
                >
                  <div className="mb-3 flex items-center justify-between text-xs text-slate-400">
                    <span>
                      {activeSeriesLabel}
                      {debouncedSearch ? ` · "${debouncedSearch}"` : ''}
                    </span>
                    <span className="tabular-nums">
                      {loading ? 'Loading...' : `${characters.length} characters`}
                    </span>
                  </div>

                  {loading ? (
                    <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
                      {Array.from({ length: 15 }).map((_, i) => (
                        <div
                          key={i}
                          className="kuro-card-glass-rim overflow-hidden rounded-3xl p-2"
                        >
                          <div className="kuro-skeleton aspect-square w-full rounded-2xl" />
                          <div className="kuro-skeleton mt-2.5 h-3.5 w-3/4 rounded-full" />
                          <div className="kuro-skeleton mt-1.5 h-3 w-1/2 rounded-full" />
                        </div>
                      ))}
                    </div>
                  ) : error ? (
                    <div className="kuro-card-glass-rim flex flex-col items-center justify-center rounded-3xl p-10 text-center">
                      <p className="text-sm font-medium text-rose-600 dark:text-rose-300">{error}</p>
                      <button
                        type="button"
                        onClick={() => loadCharacters(1, false)}
                        className="kuro-btn-primary mt-4 min-h-[44px] rounded-full px-5 py-2 text-xs font-semibold"
                      >
                        Retry
                      </button>
                    </div>
                  ) : characters.length === 0 ? (
                    <div className="kuro-card-glass-rim flex flex-col items-center justify-center rounded-3xl p-10 text-center">
                      <User className="h-8 w-8 text-slate-400 dark:text-slate-500" />
                      <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
                        No matching characters found
                      </p>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                        Try a different character name or switch back to All Anime.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchInput('');
                          setSeriesId('all');
                          setCategory('ALL');
                        }}
                        className="kuro-btn-glass mt-4 min-h-[44px] rounded-full px-5 py-2 text-xs font-semibold"
                      >
                        Reset Filters
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
                        {characters.map((ch) => {
                          const isSelected = selectedAvatar.url === ch.imageUrl;
                          return (
                            <button
                              key={ch.id}
                              type="button"
                              onClick={() => {
                                clearPendingUpload();
                                setSelectedAvatar({
                                  url: ch.imageUrl,
                                  name: ch.name,
                                  series: ch.seriesTitle,
                                  role: ch.role,
                                });
                                setSaveError(null);
                              }}
                              className={`kuro-card-glass-rim group relative flex flex-col overflow-hidden rounded-3xl p-2 text-left transition-all duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
                                isSelected
                                  ? '!border-violet-400 bg-violet-600/20 ring-2 ring-violet-500/70'
                                  : ''
                              }`}
                            >
                              <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-slate-200 dark:bg-[#10121e]">
                                <CharacterPortraitImg
                                  src={ch.imageUrl}
                                  alt={ch.name}
                                  className="h-full w-full object-cover object-top transition-transform duration-200 group-hover:scale-105"
                                />
                                {isSelected && (
                                  <span
                                    aria-label="Selected avatar"
                                    className="kuro-btn-primary absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full text-white shadow-md"
                                  >
                                    <Check className="h-3.5 w-3.5" />
                                  </span>
                                )}
                              </div>
                              <div className="mt-2 min-w-0 px-1">
                                <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                                  {ch.name}
                                </p>
                                <p className="mt-0.5 truncate text-[11px] text-slate-600 dark:text-slate-400">
                                  {[ch.seriesTitle, ch.role].filter(Boolean).join(' · ')}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      {/* Infinite Scroll Sentinel + Manual Load More */}
                      <div ref={loadMoreSentinelRef} className="mt-6 flex justify-center pb-2">
                        {hasNextPage ? (
                          <button
                            type="button"
                            onClick={() => loadCharacters(page + 1, true)}
                            disabled={loadingMore}
                            className="kuro-btn-glass inline-flex min-h-[44px] items-center gap-2 rounded-full px-5 py-2 text-xs font-semibold disabled:opacity-60"
                          >
                            {loadingMore ? (
                              <>
                                <Loader2 className="h-3.5 w-3.5 animate-spin text-violet-600 dark:text-violet-400" />
                                <span>Loading more characters...</span>
                              </>
                            ) : (
                              <span>Load More Characters</span>
                            )}
                          </button>
                        ) : (
                          <p className="text-xs text-slate-500">End of character list</p>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
};

const CharacterPortraitImg: React.FC<{
  src: string;
  alt: string;
  className?: string;
}> = ({ src, alt, className = '' }) => {
  const resolvedSrc = resolveMediaDisplayUrl(src);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [resolvedSrc]);

  if (failed || !resolvedSrc) {
    return (
      <div
        className={`flex h-full w-full items-center justify-center bg-gradient-to-br from-[#19162b] to-[#11131d] p-2 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <span className="line-clamp-2 text-[11px] font-medium text-slate-400">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
