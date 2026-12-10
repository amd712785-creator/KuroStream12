import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Heart,
  Search,
  SlidersHorizontal,
  Sparkles,
  Users,
  ChevronRight,
  RotateCcw,
  Loader2,
} from 'lucide-react';
import { AnimeImage } from '@/src/components/AnimeImage';
import { CharacterGridSkeleton } from '@/src/components/LoadingSkeletons';
import { DynamicLoadingScreen } from '@/src/components/DynamicLoadingScreen';
import { useAuth } from '@/src/context/AuthContext';
import {
  searchCharacterDatabase,
  getRecentlyViewedCharacters,
} from '@/src/services/characterDatabaseService';
import { registerLoadingArtwork } from '@/src/services/dynamicLoadingService';
import type { CharacterProfile, CharacterRoleFilter } from '@/src/types/anime';

const POPULAR_ANIME_FILTER_OPTIONS = [
  'All Anime',
  'Naruto',
  'One Piece',
  'Dragon Ball',
  'Demon Slayer',
  'Jujutsu Kaisen',
  'Attack on Titan',
  'Blue Lock',
  'Solo Leveling',
  'Bleach',
  'Chainsaw Man',
  'My Hero Academia',
  'Hunter x Hunter',
  'Death Note',
  'Spy x Family',
];

export const CharacterDatabasePage: React.FC = () => {
  const { user, favoriteCharacters, isFavoriteCharacter, toggleFavoriteCharacter } = useAuth();
  const navigate = useNavigate();

  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [animeFilter, setAnimeFilter] = useState('All Anime');
  const [roleFilter, setRoleFilter] = useState<CharacterRoleFilter>('ALL');
  const [sortOption, setSortOption] = useState<'POPULARITY' | 'ALPHABETICAL'>('POPULARITY');

  const [characters, setCharacters] = useState<CharacterProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const [recentlyViewed, setRecentlyViewed] = useState<CharacterProfile[]>([]);

  useEffect(() => {
    setRecentlyViewed(getRecentlyViewedCharacters(user?.uid));
  }, [user?.uid]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchQuery);
      setPage(1);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const fetchCharacters = useCallback(async (reset = false) => {
    const targetPage = reset ? 1 : page;
    if (reset) {
      setLoading(true);
    } else {
      setLoadingMore(true);
    }
    setError(null);

    try {
      const res = await searchCharacterDatabase({
        search: debouncedQuery,
        animeTitle: animeFilter === 'All Anime' ? undefined : animeFilter,
        roleFilter,
        sort: sortOption,
        page: targetPage,
        perPage: 24,
      });

      setCharacters((prev) => (reset ? res.characters : [...prev, ...res.characters]));
      setHasNextPage(res.hasNextPage);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load character database.');
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [debouncedQuery, animeFilter, roleFilter, sortOption, page]);

  useEffect(() => {
    fetchCharacters(true);
  }, [debouncedQuery, animeFilter, roleFilter, sortOption]);

  const handleLoadMore = () => {
    if (loadingMore || !hasNextPage) return;
    setPage((p) => p + 1);
  };

  useEffect(() => {
    if (page > 1) {
      fetchCharacters(false);
    }
  }, [page]);

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-6 sm:px-6 sm:py-8">
      {/* Header Banner */}
      <div className="kuro-liquid-sheet relative overflow-hidden rounded-[28px] p-6 sm:p-10">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-purple-600/20 blur-3xl"
        />
        <div className="relative z-10 space-y-2.5">
          <div className="flex items-center gap-2">
            <span className="kuro-liquid-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-semibold text-purple-700 dark:text-purple-200">
              <Users className="h-3.5 w-3.5 text-pink-600 dark:text-pink-300" />
              <span>Official Character Database</span>
            </span>
          </div>
          <h1 className="font-display text-balance text-2xl sm:text-4xl font-black tracking-tight text-slate-900 dark:text-white">
            Anime Character Encyclopedia
          </h1>
          <p className="max-w-2xl text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            Explore verified character biographies, abilities, voice actors, and anime appearances.
          </p>
        </div>
      </div>

      {/* Recently Viewed Strip */}
      {recentlyViewed.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white px-1">
            Recently Viewed Characters
          </h2>
          <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
            {recentlyViewed.map((ch) => (
              <Link
                key={`recent-${ch.key}`}
                to={`/characters/${encodeURIComponent(ch.key)}`}
                onClick={() => registerLoadingArtwork(`/characters/${ch.key}`, ch.imageUrl, ch.name)}
                className="kuro-card-glass-rim group flex shrink-0 items-center gap-3 rounded-full p-1.5 pr-4"
              >
                <AnimeImage
                  src={ch.imageUrl}
                  alt={ch.name}
                  className="h-11 w-11 rounded-full object-cover object-top border border-slate-200 dark:border-white/[0.14]"
                />
                <div className="min-w-0 max-w-[160px]">
                  <p className="truncate text-xs font-bold text-slate-900 dark:text-white group-hover:text-purple-600 dark:group-hover:text-purple-300 transition-colors">
                    {ch.name}
                  </p>
                  <p className="truncate text-[10px] text-slate-600 dark:text-slate-400">
                    {ch.animeTitle || 'Anime'}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Search & Filters Bar */}
      <div className="kuro-liquid-glass rounded-[28px] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {/* Search Input */}
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search characters by name, ability, or biography..."
              aria-label="Search characters"
              className="kuro-liquid-input h-11 w-full rounded-full pl-11 pr-4 text-sm"
            />
          </div>

          {/* Sort Selector */}
          <div className="flex items-center gap-2 shrink-0">
            <SlidersHorizontal className="h-4 w-4 text-purple-600 dark:text-purple-300" />
            <select
              value={sortOption}
              onChange={(e) => setSortOption(e.target.value as 'POPULARITY' | 'ALPHABETICAL')}
              aria-label="Sort characters"
              className="kuro-liquid-input h-11 rounded-full px-4 text-xs font-semibold"
            >
              <option value="POPULARITY" className="bg-white text-slate-900 dark:bg-[#080910] dark:text-slate-100">Most Popular</option>
              <option value="ALPHABETICAL" className="bg-white text-slate-900 dark:bg-[#080910] dark:text-slate-100">Alphabetical (A-Z)</option>
            </select>
          </div>
        </div>

        {/* Role Filter Tabs */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200 dark:border-white/[0.08]">
          <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 mr-1">Role:</span>
          <div className="kuro-segment-track flex flex-wrap items-center gap-1 rounded-full p-1">
            {(['ALL', 'MAIN', 'SUPPORTING', 'VILLAIN'] as CharacterRoleFilter[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRoleFilter(r)}
                className={`min-h-[40px] rounded-full px-4 py-1 text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
                  roleFilter === r ? 'kuro-segment-active' : 'kuro-segment-idle'
                }`}
              >
                {r === 'ALL' ? 'All Roles' : r.charAt(0) + r.slice(1).toLowerCase()}
              </button>
            ))}
          </div>
        </div>

        {/* Anime Title Filter Selector */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pt-1">
          <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 shrink-0 mr-1">Anime:</span>
          {POPULAR_ANIME_FILTER_OPTIONS.map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => setAnimeFilter(opt)}
              className={`min-h-[40px] rounded-full px-4 py-1 text-xs font-semibold whitespace-nowrap transition-all shrink-0 ${
                animeFilter === opt ? 'kuro-btn-active' : 'kuro-btn-glass text-slate-700 dark:text-slate-300'
              }`}
            >
              {opt}
            </button>
          ))}
        </div>
      </div>

      {/* Character Grid Results */}
      {error ? (
        <div className="kuro-liquid-glass rounded-[28px] border-rose-500/35 bg-rose-500/10 p-8 text-center">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Failed to load characters</h2>
          <p className="mt-2 text-sm text-rose-700 dark:text-rose-200">{error}</p>
          <button
            type="button"
            onClick={() => fetchCharacters(true)}
            className="kuro-btn-primary mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-full px-6 py-2.5 text-sm font-semibold"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Retry</span>
          </button>
        </div>
      ) : loading ? (
        <CharacterGridSkeleton count={18} />
      ) : characters.length === 0 ? (
        <div className="kuro-liquid-glass rounded-[28px] p-12 text-center text-slate-600 dark:text-slate-400">
          <Users className="mx-auto h-12 w-12 text-slate-400 dark:text-slate-600 mb-3" />
          <h3 className="text-base font-bold text-slate-900 dark:text-white">No characters found</h3>
          <p className="mt-1 text-sm">Try adjusting your search query or filter options.</p>
        </div>
      ) : (
        <div className="space-y-8">
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {characters.map((ch) => {
              const favorited = isFavoriteCharacter(ch.key);
              return (
                <div
                  key={ch.key}
                  className="kuro-card-glass-rim group relative flex flex-col overflow-hidden rounded-3xl p-2.5"
                >
                  <Link
                    to={`/characters/${encodeURIComponent(ch.key)}`}
                    onClick={() => registerLoadingArtwork(`/characters/${ch.key}`, ch.imageUrl, ch.name)}
                    className="relative aspect-[3/4] w-full overflow-hidden rounded-2xl bg-slate-100 dark:bg-[#0d0e18]"
                  >
                    <AnimeImage
                      src={ch.imageUrl}
                      alt={ch.name}
                      className="h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent opacity-90" />
                    <span className="kuro-liquid-pill absolute top-2 left-2 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold text-slate-900 dark:text-white">
                      <span>{ch.role}</span>
                    </span>
                  </Link>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      toggleFavoriteCharacter(ch);
                    }}
                    aria-label={favorited ? 'Remove from favorite characters' : 'Add to favorite characters'}
                    className={`absolute top-3.5 right-3.5 z-10 flex h-10 w-10 items-center justify-center rounded-full backdrop-blur-md transition-transform active:scale-95 ${
                      favorited
                        ? 'bg-rose-500 text-white shadow-lg shadow-rose-950/50 border border-rose-300/40'
                        : 'kuro-liquid-pill text-slate-800 dark:text-white hover:bg-black/10 dark:hover:bg-white/15'
                    }`}
                  >
                    <Heart className={`h-4 w-4 ${favorited ? 'fill-current' : ''}`} />
                  </button>

                  <div className="mt-2.5 min-w-0 flex-1 flex flex-col justify-between px-0.5">
                    <Link
                      to={`/characters/${encodeURIComponent(ch.key)}`}
                      onClick={() => registerLoadingArtwork(`/characters/${ch.key}`, ch.imageUrl, ch.name)}
                    >
                      <p className="truncate text-xs sm:text-sm font-bold text-slate-900 dark:text-white group-hover:text-purple-600 dark:group-hover:text-purple-300 transition-colors">
                        {ch.name}
                      </p>
                      <p className="truncate text-[11px] text-slate-600 dark:text-slate-400">
                        {ch.animeTitle || 'Anime'}
                      </p>
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>

          {hasNextPage && (
            <div className="text-center pt-4">
              <button
                type="button"
                onClick={handleLoadMore}
                disabled={loadingMore}
                className="kuro-btn-glass inline-flex min-h-[44px] items-center gap-2 rounded-full px-6 py-2.5 text-sm font-semibold text-slate-800 dark:text-white disabled:opacity-60"
              >
                {loadingMore && <Loader2 className="h-4 w-4 animate-spin text-purple-600 dark:text-purple-300" />}
                <span>Load More Characters</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
