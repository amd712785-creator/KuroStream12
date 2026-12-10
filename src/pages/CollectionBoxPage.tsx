import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ChevronRight,
  Clock,
  Film,
  Flame,
  History,
  Layers,
  Library,
  Loader2,
  Play,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Tv,
  X,
} from 'lucide-react';
import { AnimeCard } from '@/src/components/AnimeCard';
import { AnimeImage } from '@/src/components/AnimeImage';
import { AnimeGridSkeleton } from '@/src/components/LoadingSkeletons';
import { useAuth } from '@/src/context/AuthContext';
import {
  ANIME_GENRES,
  getCollectionSnapshot,
  getDisplayTitle,
  peekCollectionSnapshotCache,
  searchAnime,
  type CollectionSnapshotData,
} from '@/src/services/anilistApi';
import {
  buildContinueWatchingList,
  buildOrderedFranchiseSeasons,
  dedupeAnimeById,
  fetchCollectionDetailCached,
  fetchCollectionEpisodesCached,
  filterAndSortCollection,
  formatDurationLabel,
  formatProgressTime,
  isMovieFormat,
  isSeriesFormat,
  resolveEpisodeDuration,
  type CollectionSortMode,
  type CollectionTabId,
  type ContinueWatchingCardItem,
  type OrderedSeasonEntry,
} from '@/src/services/collectionService';
import { registerLoadingArtwork } from '@/src/services/dynamicLoadingService';
import type { AnimeDetail, AnimeSummary, EpisodeItem } from '@/src/types/anime';

const COLLECTION_TABS: ReadonlyArray<{
  id: CollectionTabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'all', label: 'All Anime', icon: Library },
  { id: 'series', label: 'Anime Series', icon: Tv },
  { id: 'movies', label: 'Anime Movies', icon: Film },
  { id: 'seasons', label: 'Seasons & Episodes', icon: Layers },
  { id: 'recently-added', label: 'Recently Added', icon: Sparkles },
  { id: 'continue-watching', label: 'Continue Watching', icon: History },
  { id: 'popular', label: 'Popular Anime', icon: Flame },
];

const SORT_OPTIONS: ReadonlyArray<{ value: CollectionSortMode; label: string; anilistSort: string }> = [
  { value: 'popular', label: 'Most Popular', anilistSort: 'POPULARITY_DESC' },
  { value: 'trending', label: 'Trending Now', anilistSort: 'TRENDING_DESC' },
  { value: 'score', label: 'Highest Score', anilistSort: 'SCORE_DESC' },
  { value: 'recent', label: 'Recently Added', anilistSort: 'START_DATE_DESC' },
  { value: 'title', label: 'Title A–Z', anilistSort: 'TITLE_ROMAJI' },
];

function isValidTab(val: string | null): val is CollectionTabId {
  return COLLECTION_TABS.some((t) => t.id === val);
}

interface ContinueCardProps {
  item: ContinueWatchingCardItem;
  onSelectTitle?: (animeId: number) => void;
}

const ContinueWatchingCard: React.FC<ContinueCardProps> = ({ item }) => {
  const hasProgress = item.durationSeconds > 0 && item.progressSeconds > 0;
  return (
    <div className="kuro-card-glass-rim group flex flex-col overflow-hidden rounded-3xl">
      <div className="flex gap-3 p-3">
        <Link
          to={`/anime/${item.animeId}`}
          className="relative h-24 w-[68px] shrink-0 overflow-hidden rounded-2xl bg-slate-100 dark:bg-[#080910]"
        >
          <AnimeImage
            src={item.coverImage}
            alt={item.title}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        </Link>

        <div className="flex min-w-0 flex-1 flex-col justify-between">
          <div>
            <Link
              to={`/anime/${item.animeId}`}
              className="line-clamp-2 text-sm font-semibold text-slate-900 dark:text-white transition-colors hover:text-violet-600 dark:hover:text-violet-300"
            >
              {item.title}
            </Link>
            <p className="mt-1 truncate font-mono text-xs text-violet-700 dark:text-violet-300 tabular-nums">
              EP {item.episodeNumber}
              {item.episodeTitle ? ` · ${item.episodeTitle}` : ''}
            </p>
          </div>

          <div className="mt-2 space-y-1.5">
            {hasProgress && (
              <div className="space-y-1">
                <div className="flex items-center justify-between font-mono text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
                  <span>{formatProgressTime(item.progressSeconds)}</span>
                  <span>
                    {item.isCompleted ? 'Completed' : `${item.progressPercent}%`} ·{' '}
                    {formatProgressTime(item.durationSeconds)}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-400"
                    style={{ width: `${Math.max(4, item.progressPercent)}%` }}
                  />
                </div>
              </div>
            )}

            <div className="flex items-center gap-2 pt-0.5">
              <Link
                to={item.watchUrl}
                className="kuro-btn-primary inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-full px-3 text-xs font-semibold whitespace-nowrap"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>{item.isCompleted ? 'Rewatch' : 'Resume'}</span>
              </Link>
              <Link
                to={`/anime/${item.animeId}`}
                className="kuro-btn-glass inline-flex min-h-[36px] items-center justify-center rounded-full px-3 text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap"
              >
                Details
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

interface MovieCollectionCardProps {
  movie: AnimeSummary;
  onQuickPlay: (movie: AnimeSummary) => void;
  resolvingMovieId: number | null;
}

const MovieCollectionCard: React.FC<MovieCollectionCardProps> = ({
  movie,
  onQuickPlay,
  resolvingMovieId,
}) => {
  const title = getDisplayTitle(movie.title);
  const coverUrl = movie.coverImage?.extraLarge || movie.coverImage?.large || movie.coverImage?.medium;
  const score = movie.averageScore ? (movie.averageScore / 10).toFixed(1) : null;
  const runtime = formatDurationLabel(movie.duration);
  const isResolving = resolvingMovieId === movie.id;

  const metaParts: string[] = [];
  if (movie.seasonYear) metaParts.push(String(movie.seasonYear));
  if (runtime) metaParts.push(runtime);
  if (score) metaParts.push(`★ ${score}`);

  const primeArt = () => {
    const artUrl = movie.bannerImage || coverUrl;
    if (artUrl) {
      registerLoadingArtwork(`/anime/${movie.id}`, artUrl);
    }
  };

  return (
    <div className="kuro-card-glass-rim group flex flex-col overflow-hidden rounded-3xl hover:-translate-y-0.5">
      <Link
        to={`/anime/${movie.id}`}
        onClick={primeArt}
        className="relative aspect-[2/3] w-full overflow-hidden bg-slate-100 dark:bg-[#080910]"
      >
        <AnimeImage
          src={coverUrl}
          alt={title}
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#04050a] via-[#04050a]/55 to-transparent" />
      </Link>

      <div className="flex flex-1 flex-col justify-between gap-2.5 p-3">
        <div>
          <Link
            to={`/anime/${movie.id}`}
            onClick={primeArt}
            className="line-clamp-2 text-sm font-semibold leading-snug text-slate-900 dark:text-slate-100 transition-colors hover:text-violet-600 dark:hover:text-violet-300"
          >
            {title}
          </Link>
          <p className="mt-1 truncate font-mono text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
            {metaParts.length > 0 ? metaParts.join(' · ') : 'Anime Movie'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onQuickPlay(movie)}
            disabled={isResolving}
            className="kuro-btn-primary inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-full px-2.5 text-xs font-semibold whitespace-nowrap disabled:opacity-60"
          >
            {isResolving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5 fill-current" />
            )}
            <span>{isResolving ? 'Loading...' : 'Play'}</span>
          </button>
          <Link
            to={`/anime/${movie.id}`}
            onClick={primeArt}
            className="kuro-btn-glass inline-flex min-h-[38px] items-center justify-center rounded-full px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap"
          >
            Details
          </Link>
        </div>
      </div>
    </div>
  );
};

export const CollectionBoxPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { history, preferences, user, openAuthModal } = useAuth();

  const initialTabParam = searchParams.get('tab');
  const initialSeriesParam = Number(searchParams.get('series') || 0) || null;

  const [activeTab, setActiveTab] = useState<CollectionTabId>(() =>
    isValidTab(initialTabParam) ? initialTabParam : 'all'
  );
  const [selectedGenre, setSelectedGenre] = useState<string>('ALL');
  const [sortMode, setSortMode] = useState<CollectionSortMode>('popular');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');

  // Snapshot catalog state
  const [snapshot, setSnapshot] = useState<CollectionSnapshotData | null>(() =>
    peekCollectionSnapshotCache()
  );
  const [snapshotLoading, setSnapshotLoading] = useState(() => !peekCollectionSnapshotCache());
  const [snapshotError, setSnapshotError] = useState<string | null>(null);

  // Remote catalog search / pagination state
  const [remoteItems, setRemoteItems] = useState<AnimeSummary[]>([]);
  const [remoteLoading, setRemoteLoading] = useState(false);
  const [remoteLoadingMore, setRemoteLoadingMore] = useState(false);
  const [remoteHasNext, setRemoteHasNext] = useState(false);
  const [remotePage, setRemotePage] = useState(1);

  // Movie quick play spinner
  const [resolvingMovieId, setResolvingMovieId] = useState<number | null>(null);

  // Seasons & Episodes Explorer state
  const [selectedSeriesId, setSelectedSeriesId] = useState<number | null>(initialSeriesParam);
  const [seriesDetail, setSeriesDetail] = useState<AnimeDetail | null>(null);
  const [seriesDetailLoading, setSeriesDetailLoading] = useState(false);
  const [seriesDetailError, setSeriesDetailError] = useState<string | null>(null);

  const [orderedSeasons, setOrderedSeasons] = useState<OrderedSeasonEntry[]>([]);
  const [activeSeasonId, setActiveSeasonId] = useState<number | null>(null);
  const [activeSeasonDetail, setActiveSeasonDetail] = useState<AnimeDetail | null>(null);
  const [seasonEpisodes, setSeasonEpisodes] = useState<EpisodeItem[]>([]);
  const [seasonEpisodesLoading, setSeasonEpisodesLoading] = useState(false);
  const [seasonEpisodesError, setSeasonEpisodesError] = useState<string | null>(null);
  const [seasonPickerQuery, setSeasonPickerQuery] = useState('');

  const seasonRequestIdRef = useRef(0);
  const episodesRequestIdRef = useRef(0);

  // Sync tab & series into URL search params without noisy history clutter
  useEffect(() => {
    const nextParams = new URLSearchParams();
    if (activeTab !== 'all') nextParams.set('tab', activeTab);
    if (activeTab === 'seasons' && selectedSeriesId) {
      nextParams.set('series', String(selectedSeriesId));
    }
    setSearchParams(nextParams, { replace: true });
  }, [activeTab, selectedSeriesId, setSearchParams]);

  // Debounce search text
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 260);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const loadSnapshot = useCallback(async () => {
    setSnapshotLoading(true);
    setSnapshotError(null);
    try {
      const data = await getCollectionSnapshot();
      setSnapshot(data);
    } catch (err) {
      setSnapshotError(
        err instanceof Error ? err.message : 'Unable to load Anime Collection Box catalog.'
      );
    } finally {
      setSnapshotLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!snapshot) {
      void loadSnapshot();
    }
  }, [snapshot, loadSnapshot]);

  // Derived smart library collections (zero duplicates)
  const { continueWatching, recentlyWatched } = useMemo(
    () => buildContinueWatchingList(history),
    [history]
  );

  const trendingOrderMap = useMemo(() => {
    const map = new Map<number, number>();
    (snapshot?.trending || []).forEach((item, idx) => map.set(item.id, idx));
    return map;
  }, [snapshot]);

  const combinedAllAnime = useMemo(() => {
    if (!snapshot) return dedupeAnimeById(remoteItems);
    return dedupeAnimeById([
      ...snapshot.popular,
      ...snapshot.trending,
      ...snapshot.recentlyAdded,
      ...snapshot.series,
      ...snapshot.movies,
      ...remoteItems,
    ]);
  }, [snapshot, remoteItems]);

  const allSeriesCatalog = useMemo(() => {
    const merged = dedupeAnimeById([
      ...(snapshot?.series || []),
      ...combinedAllAnime.filter((a) => isSeriesFormat(a.format)),
    ]);
    return merged;
  }, [snapshot, combinedAllAnime]);

  const allMoviesCatalog = useMemo(() => {
    const merged = dedupeAnimeById([
      ...(snapshot?.movies || []),
      ...combinedAllAnime.filter((a) => isMovieFormat(a.format)),
    ]);
    return merged;
  }, [snapshot, combinedAllAnime]);

  const popularCatalog = useMemo(
    () => dedupeAnimeById([...(snapshot?.popular || []), ...combinedAllAnime]),
    [snapshot, combinedAllAnime]
  );

  const recentlyAddedCatalog = useMemo(
    () => dedupeAnimeById([...(snapshot?.recentlyAdded || [])]),
    [snapshot]
  );

  // Remote AniList search sync when user searches or changes genre/sort on catalog tabs
  const needsRemoteQuery = Boolean(
    debouncedQuery.length >= 2 || selectedGenre !== 'ALL' || sortMode !== 'popular'
  );

  useEffect(() => {
    if (
      activeTab === 'seasons' ||
      activeTab === 'continue-watching' ||
      (!needsRemoteQuery && activeTab === 'all')
    ) {
      if (!needsRemoteQuery) {
        setRemoteItems([]);
        setRemoteHasNext(false);
        setRemotePage(1);
      }
      return;
    }

    const controller = new AbortController();
    const run = async () => {
      setRemoteLoading(true);
      try {
        const sortSpec = SORT_OPTIONS.find((s) => s.value === sortMode)?.anilistSort || 'POPULARITY_DESC';
        const res = await searchAnime({
          query: debouncedQuery || undefined,
          genre: selectedGenre !== 'ALL' ? selectedGenre : undefined,
          format: activeTab === 'movies' ? 'MOVIE' : undefined,
          formatIn:
            activeTab === 'series' ? ['TV', 'TV_SHORT', 'ONA', 'OVA', 'SPECIAL'] : undefined,
          status: activeTab === 'recently-added' ? 'RELEASING' : undefined,
          sort: debouncedQuery ? 'SEARCH_MATCH' : sortSpec,
          page: 1,
          perPage: 24,
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        setRemoteItems(res.items);
        setRemoteHasNext(res.hasNextPage);
        setRemotePage(1);
      } catch (err) {
        if ((err as { name?: string })?.name !== 'AbortError') {
          // Keep local snapshot filtering functional if remote pagination hits a transient limit
        }
      } finally {
        if (!controller.signal.aborted) {
          setRemoteLoading(false);
        }
      }
    };

    void run();
    return () => controller.abort();
  }, [activeTab, debouncedQuery, selectedGenre, sortMode, needsRemoteQuery]);

  const handleLoadMore = useCallback(async () => {
    if (remoteLoadingMore) return;
    setRemoteLoadingMore(true);
    try {
      const nextPage = remotePage + 1;
      const sortSpec = SORT_OPTIONS.find((s) => s.value === sortMode)?.anilistSort || 'POPULARITY_DESC';
      const res = await searchAnime({
        query: debouncedQuery || undefined,
        genre: selectedGenre !== 'ALL' ? selectedGenre : undefined,
        format: activeTab === 'movies' ? 'MOVIE' : undefined,
        formatIn:
          activeTab === 'series' ? ['TV', 'TV_SHORT', 'ONA', 'OVA', 'SPECIAL'] : undefined,
        status: activeTab === 'recently-added' ? 'RELEASING' : undefined,
        sort: debouncedQuery ? 'SEARCH_MATCH' : sortSpec,
        page: nextPage,
        perPage: 24,
      });
      setRemoteItems((prev) => dedupeAnimeById([...prev, ...res.items]));
      setRemoteHasNext(res.hasNextPage);
      setRemotePage(nextPage);
    } finally {
      setRemoteLoadingMore(false);
    }
  }, [remoteLoadingMore, remotePage, sortMode, debouncedQuery, selectedGenre, activeTab]);

  // Filtered active grid items for non-overview catalog views
  const activeGridItems = useMemo(() => {
    let sourcePool: AnimeSummary[] = [];
    let formatFilter: 'all' | 'series' | 'movies' = 'all';

    if (activeTab === 'series') {
      sourcePool = [...allSeriesCatalog, ...remoteItems];
      formatFilter = 'series';
    } else if (activeTab === 'movies') {
      sourcePool = [...allMoviesCatalog, ...remoteItems];
      formatFilter = 'movies';
    } else if (activeTab === 'recently-added') {
      sourcePool = dedupeAnimeById([...recentlyAddedCatalog, ...remoteItems]);
    } else if (activeTab === 'popular') {
      sourcePool = dedupeAnimeById([...popularCatalog, ...remoteItems]);
    } else {
      sourcePool = combinedAllAnime;
    }

    return filterAndSortCollection(sourcePool, {
      query: debouncedQuery,
      genre: selectedGenre,
      formatFilter,
      sort: sortMode,
      trendingOrderMap,
    });
  }, [
    activeTab,
    allSeriesCatalog,
    allMoviesCatalog,
    recentlyAddedCatalog,
    popularCatalog,
    combinedAllAnime,
    remoteItems,
    debouncedQuery,
    selectedGenre,
    sortMode,
    trendingOrderMap,
  ]);

  // Default selected series when entering Seasons & Episodes tab
  useEffect(() => {
    if (activeTab !== 'seasons') return;
    if (selectedSeriesId) return;
    const historyFirst = continueWatching[0]?.animeId || recentlyWatched[0]?.animeId;
    const firstSeries = allSeriesCatalog[0]?.id;
    const fallbackId = historyFirst || firstSeries || null;
    if (fallbackId) {
      setSelectedSeriesId(fallbackId);
    }
  }, [activeTab, selectedSeriesId, continueWatching, recentlyWatched, allSeriesCatalog]);

  // Load ordered seasons whenever selectedSeriesId changes
  useEffect(() => {
    if (activeTab !== 'seasons' || !selectedSeriesId) return;
    const reqId = ++seasonRequestIdRef.current;
    setSeriesDetailLoading(true);
    setSeriesDetailError(null);

    fetchCollectionDetailCached(selectedSeriesId)
      .then((detail) => {
        if (seasonRequestIdRef.current !== reqId) return;
        setSeriesDetail(detail);
        const seasons = buildOrderedFranchiseSeasons(detail);
        setOrderedSeasons(seasons);
        const currentEntry = seasons.find((s) => s.isCurrent) || seasons[0] || null;
        setActiveSeasonId(currentEntry ? currentEntry.id : detail.id);
      })
      .catch((err) => {
        if (seasonRequestIdRef.current !== reqId) return;
        setSeriesDetailError(
          err instanceof Error ? err.message : 'Unable to load seasons for this anime.'
        );
        setOrderedSeasons([]);
        setSeasonEpisodes([]);
      })
      .finally(() => {
        if (seasonRequestIdRef.current === reqId) {
          setSeriesDetailLoading(false);
        }
      });
  }, [activeTab, selectedSeriesId]);

  // Load episodes whenever activeSeasonId changes
  useEffect(() => {
    if (activeTab !== 'seasons' || !activeSeasonId) return;
    const reqId = ++episodesRequestIdRef.current;
    const audioMode = preferences.preferredAudio || 'sub';
    setSeasonEpisodesLoading(true);
    setSeasonEpisodesError(null);

    const loadSeasonAndEpisodes = async () => {
      try {
        const detail =
          seriesDetail && seriesDetail.id === activeSeasonId
            ? seriesDetail
            : await fetchCollectionDetailCached(activeSeasonId);

        if (episodesRequestIdRef.current !== reqId) return;
        setActiveSeasonDetail(detail);

        const epResult = await fetchCollectionEpisodesCached(activeSeasonId, detail, audioMode);
        if (episodesRequestIdRef.current !== reqId) return;
        setSeasonEpisodes(epResult.episodes);
      } catch (err) {
        if (episodesRequestIdRef.current !== reqId) return;
        setSeasonEpisodesError(
          err instanceof Error ? err.message : 'Unable to load episodes for this season.'
        );
        setSeasonEpisodes([]);
      } finally {
        if (episodesRequestIdRef.current === reqId) {
          setSeasonEpisodesLoading(false);
        }
      }
    };

    void loadSeasonAndEpisodes();
  }, [activeTab, activeSeasonId, seriesDetail, preferences.preferredAudio]);

  const handleQuickPlayMovie = useCallback(
    async (movie: AnimeSummary) => {
      if (resolvingMovieId === movie.id) return;
      setResolvingMovieId(movie.id);
      const cover = movie.coverImage?.extraLarge || movie.coverImage?.large || movie.coverImage?.medium;
      const artUrl = movie.bannerImage || cover;
      if (artUrl) {
        registerLoadingArtwork(`/anime/${movie.id}`, artUrl);
      }

      try {
        const audioMode = preferences.preferredAudio || 'sub';
        const detail = await fetchCollectionDetailCached(movie.id);
        const epRes = await fetchCollectionEpisodesCached(movie.id, detail, audioMode);
        const firstEp = epRes.episodes[0];
        if (firstEp) {
          const effectiveEpId =
            audioMode === 'dub' && firstEp.dubId ? firstEp.dubId : firstEp.id;
          navigate(`/watch/${movie.id}/${encodeURIComponent(effectiveEpId)}?ep=${firstEp.number}`);
          return;
        }
      } catch {
        // Fallback to movie details & playback screen cleanly
      } finally {
        setResolvingMovieId(null);
      }
      navigate(`/anime/${movie.id}`);
    },
    [navigate, preferences.preferredAudio, resolvingMovieId]
  );

  const openSeriesInExplorer = useCallback((animeId: number) => {
    setSelectedSeriesId(animeId);
    setActiveTab('seasons');
  }, []);

  const clearFilters = useCallback(() => {
    setSearchInput('');
    setDebouncedQuery('');
    setSelectedGenre('ALL');
    setSortMode('popular');
  }, []);

  const hasActiveFilters = Boolean(
    debouncedQuery || selectedGenre !== 'ALL' || sortMode !== 'popular'
  );

  // Series picker items inside Seasons & Episodes explorer
  const pickerSeriesList = useMemo(() => {
    const q = seasonPickerQuery.trim().toLowerCase();
    const list = allSeriesCatalog;
    if (!q) return list.slice(0, 30);
    return list
      .filter((s) => {
        const eng = s.title?.english?.toLowerCase() || '';
        const rom = s.title?.romaji?.toLowerCase() || '';
        return eng.includes(q) || rom.includes(q);
      })
      .slice(0, 30);
  }, [allSeriesCatalog, seasonPickerQuery]);

  const showCatalogFilterBar =
    activeTab !== 'seasons' && activeTab !== 'continue-watching';

  const summaryStats = useMemo(() => {
    const parts: string[] = [];
    if (allSeriesCatalog.length > 0) {
      parts.push(`${allSeriesCatalog.length} Series`);
    }
    if (allMoviesCatalog.length > 0) {
      parts.push(`${allMoviesCatalog.length} Movies`);
    }
    if (continueWatching.length > 0) {
      parts.push(`${continueWatching.length} In Progress`);
    }
    return parts.join(' · ');
  }, [allSeriesCatalog.length, allMoviesCatalog.length, continueWatching.length]);

  const activeWatchHistoryMap = useMemo(() => {
    const map = new Map<number, ContinueWatchingCardItem>();
    for (const item of recentlyWatched) {
      map.set(item.animeId, item);
    }
    return map;
  }, [recentlyWatched]);

  return (
    <div className="mx-auto max-w-7xl px-3.5 py-6 sm:px-6 sm:py-8">
      {/* Header Zone */}
      <header className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="kuro-liquid-pill flex h-10 w-10 items-center justify-center rounded-2xl text-violet-700 dark:text-violet-300">
              <Library className="h-5 w-5" />
            </div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl text-balance">
              Anime Collection Box
            </h1>
          </div>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            Browse Series, Movies, Chronological Seasons, Episodes, and Watch Progress in one organized library.
            {summaryStats ? (
              <span className="ml-2 font-mono text-xs text-violet-700 dark:text-violet-300/90 tabular-nums">
                {summaryStats}
              </span>
            ) : null}
          </p>
        </div>

        <button
          type="button"
          onClick={() => openSeriesInExplorer(selectedSeriesId || allSeriesCatalog[0]?.id || 20)}
          className="kuro-btn-glass inline-flex min-h-[42px] items-center gap-2 self-start rounded-full px-4 py-2 text-xs font-semibold text-violet-700 dark:text-violet-200 whitespace-nowrap sm:self-auto"
        >
          <Layers className="h-4 w-4 text-violet-600 dark:text-violet-400" />
          <span>Season &amp; Episode Explorer</span>
        </button>
      </header>

      {/* Section Navigation Tabs (Single-line scrollable pills for interactive views) */}
      <nav
        aria-label="Collection Box sections"
        className="mb-5 flex gap-2 overflow-x-auto no-scrollbar pb-1"
      >
        {COLLECTION_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              aria-current={active ? 'page' : undefined}
              className={`inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-full px-4 py-2 text-xs sm:text-sm font-semibold whitespace-nowrap transition-all ${
                active ? 'kuro-btn-active' : 'kuro-btn-glass text-slate-700 dark:text-slate-300'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{tab.label}</span>
              {tab.id === 'continue-watching' && continueWatching.length > 0 && (
                <span className="font-mono text-[11px] opacity-80 tabular-nums">
                  ({continueWatching.length})
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Smart Library Filter Bar */}
      {showCatalogFilterBar && (
        <section className="kuro-liquid-glass mb-7 rounded-3xl p-3 sm:p-4" aria-label="Smart Library filters">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={
                  activeTab === 'movies'
                    ? 'Filter or search anime movies...'
                    : activeTab === 'series'
                      ? 'Filter or search anime series...'
                      : 'Search all anime, movies, or genres...'
                }
                aria-label="Search anime collection"
                className="kuro-liquid-input h-11 w-full rounded-full pl-10 pr-9 text-sm"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => setSearchInput('')}
                  aria-label="Clear search query"
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="kuro-liquid-input flex items-center gap-2 rounded-full px-3.5">
                <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-purple-600 dark:text-purple-400" />
                <select
                  value={selectedGenre}
                  onChange={(e) => setSelectedGenre(e.target.value)}
                  aria-label="Filter by genre"
                  className="h-11 bg-transparent text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-200 focus:outline-none"
                >
                  <option value="ALL" className="bg-white text-slate-900 dark:bg-[#080910] dark:text-slate-100">
                    All Genres
                  </option>
                  {ANIME_GENRES.map((genre) => (
                    <option key={genre} value={genre} className="bg-white text-slate-900 dark:bg-[#080910] dark:text-slate-100">
                      {genre}
                    </option>
                  ))}
                </select>
              </div>

              <select
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as CollectionSortMode)}
                aria-label="Sort anime collection"
                className="kuro-liquid-input h-11 rounded-full px-4 text-xs sm:text-sm font-medium"
              >
                {SORT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value} className="bg-white text-slate-900 dark:bg-[#080910] dark:text-slate-100">
                    {opt.label}
                  </option>
                ))}
              </select>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="kuro-btn-glass inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-4 text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Global Error State */}
      {snapshotError && !snapshot && !snapshotLoading && (
        <div className="kuro-liquid-sheet mb-8 rounded-[28px] p-8 text-center">
          <p className="text-sm font-medium text-rose-600 dark:text-rose-300">{snapshotError}</p>
          <button
            type="button"
            onClick={() => void loadSnapshot()}
            className="kuro-btn-primary mt-4 inline-flex min-h-[42px] items-center gap-2 rounded-full px-5 py-2 text-sm font-semibold"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Retry Loading Library</span>
          </button>
        </div>
      )}

      {/* VIEW 1: Continue Watching & Recently Watched */}
      {activeTab === 'continue-watching' && (
        <div className="space-y-8">
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">Continue Watching</h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                  Pick up right where you paused playback.
                </p>
              </div>
              {continueWatching.length > 0 && (
                <span className="font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                  {continueWatching.length} active
                </span>
              )}
            </div>

            {continueWatching.length === 0 ? (
              <div className="kuro-liquid-glass rounded-3xl p-8 text-center">
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  {user
                    ? 'You have no unfinished episodes right now. Start watching any anime series or movie to track progress here.'
                    : 'Sign in or start watching an episode to track your Continue Watching progress.'}
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => setActiveTab('series')}
                    className="kuro-btn-primary inline-flex min-h-[42px] items-center gap-2 rounded-full px-5 py-2 text-xs font-semibold"
                  >
                    <Tv className="h-4 w-4" />
                    <span>Browse Anime Series</span>
                  </button>
                  {!user && (
                    <button
                      type="button"
                      onClick={openAuthModal}
                      className="kuro-btn-glass inline-flex min-h-[42px] items-center gap-2 rounded-full px-5 py-2 text-xs font-semibold text-violet-700 dark:text-violet-200"
                    >
                      <span>Sign In to Sync</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
                {continueWatching.map((item) => (
                  <ContinueWatchingCard key={`cw-${item.animeId}`} item={item} />
                ))}
              </div>
            )}
          </section>

          {recentlyWatched.length > 0 && (
            <section className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">Recently Watched</h2>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                    Your latest watched series and movies.
                  </p>
                </div>
                <span className="font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                  {recentlyWatched.length} titles
                </span>
              </div>
              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
                {recentlyWatched.map((item) => (
                  <ContinueWatchingCard key={`rw-${item.animeId}`} item={item} />
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* VIEW 2: Seasons & Episodes Explorer */}
      {activeTab === 'seasons' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Panel: Series Selector */}
          <aside className="lg:col-span-4 space-y-3">
            <div className="kuro-liquid-glass rounded-3xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">Select Anime Series</h2>
                <span className="font-mono text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
                  {allSeriesCatalog.length} indexed
                </span>
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={seasonPickerQuery}
                  onChange={(e) => setSeasonPickerQuery(e.target.value)}
                  placeholder="Find series..."
                  aria-label="Filter series list"
                  className="kuro-liquid-input h-10 w-full rounded-full pl-9 pr-3.5 text-xs sm:text-sm"
                />
              </div>

              <div className="flex max-h-[380px] flex-col gap-1.5 overflow-y-auto pr-1">
                {snapshotLoading && pickerSeriesList.length === 0 ? (
                  Array.from({ length: 6 }).map((_, idx) => (
                    <div
                      key={idx}
                      className="kuro-skeleton h-14 rounded-xl"
                    />
                  ))
                ) : pickerSeriesList.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    No matching anime series found.
                  </p>
                ) : (
                  pickerSeriesList.map((series) => {
                    const isSelected = selectedSeriesId === series.id;
                    const sTitle = getDisplayTitle(series.title);
                    const sCover =
                      series.coverImage?.medium || series.coverImage?.large;
                    return (
                      <button
                        key={series.id}
                        type="button"
                        onClick={() => setSelectedSeriesId(series.id)}
                        className={`flex min-h-[56px] w-full items-center gap-3 rounded-xl border p-2 text-left transition-all ${
                          isSelected
                            ? 'border-violet-500/60 bg-violet-500/15 text-slate-950 dark:border-violet-400/60 dark:bg-violet-600/20 dark:text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-slate-300 hover:bg-slate-100 dark:border-white/[0.06] dark:bg-white/[0.02] dark:text-slate-200 dark:hover:border-white/[0.14] dark:hover:bg-white/[0.05]'
                        }`}
                      >
                        <AnimeImage
                          src={sCover}
                          alt={sTitle}
                          className="h-11 w-8 shrink-0 rounded-lg object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs sm:text-sm font-semibold">
                            {sTitle}
                          </p>
                          <p className="truncate font-mono text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
                            {[
                              series.format?.replace('_', ' '),
                              series.seasonYear,
                              series.episodes ? `${series.episodes} eps` : null,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        </div>
                        <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </aside>

          {/* Right Panel: Ordered Seasons + Episodes List */}
          <section className="lg:col-span-8 space-y-5">
            {seriesDetailLoading && !seriesDetail ? (
              <div className="kuro-liquid-glass rounded-3xl p-8 flex items-center justify-center gap-3 text-sm text-slate-700 dark:text-slate-300">
                <Loader2 className="h-5 w-5 animate-spin text-violet-600 dark:text-violet-400" />
                <span>Organizing seasons and episodes...</span>
              </div>
            ) : seriesDetailError ? (
              <div className="kuro-liquid-glass rounded-3xl p-8 text-center">
                <p className="text-sm text-rose-600 dark:text-rose-300">{seriesDetailError}</p>
              </div>
            ) : seriesDetail ? (
              <>
                {/* Series Header Card */}
                <div className="kuro-liquid-sheet relative overflow-hidden rounded-3xl p-4 sm:p-5">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <AnimeImage
                        src={seriesDetail.coverImage?.large || seriesDetail.coverImage?.medium}
                        alt={getDisplayTitle(seriesDetail.title)}
                        className="h-20 w-14 shrink-0 rounded-2xl object-cover border border-slate-200 dark:border-white/15"
                      />
                      <div className="min-w-0">
                        <p className="font-mono text-[11px] font-semibold text-violet-700 dark:text-violet-300">
                          Seasons &amp; Episodes Organizer
                        </p>
                        <h2 className="font-display mt-0.5 truncate text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                          {getDisplayTitle(seriesDetail.title)}
                        </h2>
                        <p className="mt-1 font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                          {[
                            seriesDetail.format?.replace('_', ' '),
                            seriesDetail.seasonYear,
                            seriesDetail.averageScore
                              ? `★ ${(seriesDetail.averageScore / 10).toFixed(1)}`
                              : null,
                            `${orderedSeasons.length} franchise ${
                              orderedSeasons.length === 1 ? 'entry' : 'entries'
                            }`,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </div>
                    </div>

                    <Link
                      to={`/anime/${activeSeasonId || seriesDetail.id}`}
                      className="kuro-btn-glass inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-slate-800 dark:text-white whitespace-nowrap"
                    >
                      <span>Open Details Page</span>
                      <ChevronRight className="h-4 w-4" />
                    </Link>
                  </div>

                  {/* Ordered Seasons Bar */}
                  {orderedSeasons.length > 0 && (
                    <div className="mt-4 pt-4 border-t border-slate-200 dark:border-white/[0.08]">
                      <p className="mb-2.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Seasons in Order
                      </p>
                      <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
                        {orderedSeasons.map((season) => {
                          const isCurrentSeason = activeSeasonId === season.id;
                          return (
                            <button
                              key={season.id}
                              type="button"
                              onClick={() => setActiveSeasonId(season.id)}
                              className={`flex min-h-[60px] min-w-[205px] max-w-[235px] shrink-0 items-center gap-2.5 rounded-2xl border p-2 text-left transition-all ${
                                isCurrentSeason
                                  ? 'border-violet-500/75 bg-violet-500/15 shadow-sm dark:border-violet-400/75 dark:bg-violet-600/25 dark:shadow-lg dark:shadow-violet-950/30'
                                  : 'border-slate-200 bg-slate-50 hover:border-violet-400/50 dark:border-white/[0.08] dark:bg-white/[0.03] dark:hover:border-violet-400/40'
                              }`}
                            >
                              <AnimeImage
                                src={season.coverImage}
                                alt={season.title}
                                className="h-12 w-9 shrink-0 rounded-lg object-cover"
                              />
                              <div className="min-w-0 flex-1">
                                <span className="block font-mono text-[11px] font-semibold text-violet-700 dark:text-violet-300">
                                  {season.label}
                                  {season.seasonYear ? ` · ${season.seasonYear}` : ''}
                                </span>
                                <span className="block truncate text-xs font-semibold text-slate-900 dark:text-white">
                                  {season.title}
                                </span>
                                <span className="block font-mono text-[10px] text-slate-600 dark:text-slate-400 tabular-nums">
                                  {season.episodes ? `${season.episodes} eps` : season.format || 'Anime'}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Active Season Episodes */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                        {activeSeasonDetail
                          ? `${getDisplayTitle(activeSeasonDetail.title)} — Episodes`
                          : 'Episodes'}
                      </h3>
                      <p className="font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                        {seasonEpisodesLoading
                          ? 'Loading season episodes...'
                          : `${seasonEpisodes.length} available episodes`}
                      </p>
                    </div>
                  </div>

                  {seasonEpisodesLoading ? (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {Array.from({ length: 6 }).map((_, idx) => (
                        <div
                          key={idx}
                          className="kuro-skeleton h-24 rounded-2xl"
                        />
                      ))}
                    </div>
                  ) : seasonEpisodesError ? (
                    <div className="kuro-liquid-glass rounded-2xl p-6 text-center text-sm text-rose-600 dark:text-rose-300">
                      {seasonEpisodesError}
                    </div>
                  ) : seasonEpisodes.length === 0 ? (
                    <div className="kuro-liquid-glass rounded-2xl p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                      No episodes are indexed for this season yet.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {seasonEpisodes.map((ep) => {
                        const seasonAnimeId = activeSeasonDetail?.id || activeSeasonId || seriesDetail.id;
                        const audioMode = preferences.preferredAudio || 'sub';
                        const effectiveEpId = audioMode === 'dub' && ep.dubId ? ep.dubId : ep.id;
                        const durationText = resolveEpisodeDuration(
                          ep,
                          activeSeasonDetail?.duration
                        );
                        const thumbUrl =
                          ep.image ||
                          activeSeasonDetail?.bannerImage ||
                          activeSeasonDetail?.coverImage?.large ||
                          activeSeasonDetail?.coverImage?.medium;
                        const watchHistoryItem = activeWatchHistoryMap.get(seasonAnimeId);
                        const isWatchedEp = watchHistoryItem?.episodeNumber === ep.number;

                        return (
                          <div
                            key={`${seasonAnimeId}-${ep.id}`}
                            className={`kuro-card-glass-rim flex items-center gap-3 rounded-2xl p-2.5 ${
                              isWatchedEp
                                ? 'border-purple-500/60 bg-purple-500/10 dark:border-purple-400/60 dark:bg-purple-600/15'
                                : ''
                            }`}
                          >
                            <Link
                              to={`/watch/${seasonAnimeId}/${encodeURIComponent(effectiveEpId)}?ep=${ep.number}`}
                              className="relative h-20 w-32 shrink-0 overflow-hidden rounded-2xl bg-slate-100 dark:bg-[#080910]"
                            >
                              <AnimeImage
                                src={thumbUrl}
                                alt={`Episode ${ep.number}: ${ep.title}`}
                                className="h-full w-full object-cover transition-transform duration-300 hover:scale-105"
                              />
                              <span className="kuro-liquid-pill absolute bottom-1.5 left-1.5 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold text-slate-900 dark:text-white tabular-nums">
                                EP {ep.number}
                              </span>
                            </Link>

                            <div className="min-w-0 flex-1 space-y-1.5">
                              <Link
                                to={`/watch/${seasonAnimeId}/${encodeURIComponent(effectiveEpId)}?ep=${ep.number}`}
                                className="block truncate text-sm font-semibold text-slate-900 dark:text-white hover:text-violet-600 dark:hover:text-violet-300"
                              >
                                {ep.title}
                              </Link>
                              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
                                {durationText && (
                                  <span className="inline-flex items-center gap-1">
                                    <Clock className="h-3 w-3 text-slate-500" />
                                    {durationText}
                                  </span>
                                )}
                                {isWatchedEp && (
                                  <span className="text-violet-700 dark:text-violet-300 font-semibold">
                                    Last Watched
                                  </span>
                                )}
                              </div>
                            </div>

                            <Link
                              to={`/watch/${seasonAnimeId}/${encodeURIComponent(effectiveEpId)}?ep=${ep.number}`}
                              aria-label={`Play Episode ${ep.number}`}
                              className="kuro-btn-primary inline-flex h-10 min-w-[76px] shrink-0 items-center justify-center gap-1.5 rounded-full px-3 text-xs font-semibold whitespace-nowrap"
                            >
                              <Play className="h-3.5 w-3.5 fill-current" />
                              <span>Play</span>
                            </Link>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="kuro-liquid-glass rounded-3xl p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                Choose any anime series on the left to browse its seasons and episodes.
              </div>
            )}
          </section>
        </div>
      )}

      {/* VIEW 3: All Anime Overview Shelves (when 'all' selected and no filter active) */}
      {activeTab === 'all' && !hasActiveFilters && (
        <div className="space-y-10">
          {/* Continue Watching Shelf */}
          {continueWatching.length > 0 && (
            <section className="space-y-4">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">
                    Continue Watching
                  </h2>
                  <p className="mt-0.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                    Resume your active episodes with saved progress.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('continue-watching')}
                  className="kuro-btn-glass inline-flex min-h-[38px] items-center gap-1 rounded-full px-4 py-1.5 text-xs font-semibold text-violet-700 dark:text-violet-200 whitespace-nowrap"
                >
                  <span>View all</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
                {continueWatching.slice(0, 6).map((item) => (
                  <ContinueWatchingCard key={`all-cw-${item.animeId}`} item={item} />
                ))}
              </div>
            </section>
          )}

          {/* Popular Anime Shelf */}
          <section className="space-y-4">
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">Popular Anime</h2>
                <p className="mt-0.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                  Fan-favorite series and films across KuroStream.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('popular')}
                className="kuro-btn-glass inline-flex min-h-[38px] items-center gap-1 rounded-full px-4 py-1.5 text-xs font-semibold text-violet-700 dark:text-violet-200 whitespace-nowrap"
              >
                <span>View all</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
            {snapshotLoading && popularCatalog.length === 0 ? (
              <AnimeGridSkeleton count={6} />
            ) : (
              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-6">
                {popularCatalog.slice(0, 12).map((anime) => (
                  <AnimeCard key={`pop-${anime.id}`} anime={anime} />
                ))}
              </div>
            )}
          </section>

          {/* Recently Added Shelf */}
          <section className="space-y-4">
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">Recently Added</h2>
                <p className="mt-0.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                  Latest airing and newly released anime titles.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('recently-added')}
                className="kuro-btn-glass inline-flex min-h-[38px] items-center gap-1 rounded-full px-4 py-1.5 text-xs font-semibold text-violet-700 dark:text-violet-200 whitespace-nowrap"
              >
                <span>View all</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
            {snapshotLoading && recentlyAddedCatalog.length === 0 ? (
              <AnimeGridSkeleton count={6} />
            ) : (
              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-6">
                {recentlyAddedCatalog.slice(0, 12).map((anime) => (
                  <AnimeCard key={`rec-${anime.id}`} anime={anime} />
                ))}
              </div>
            )}
          </section>

          {/* Anime Series Shelf */}
          <section className="space-y-4">
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">Anime Series</h2>
                <p className="mt-0.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                  Multi-season shows with full episode guides and playback.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('seasons')}
                  className="kuro-btn-glass hidden sm:inline-flex min-h-[38px] items-center gap-1 rounded-full px-4 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap"
                >
                  <Layers className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />
                  <span>Explore Seasons</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('series')}
                  className="kuro-btn-glass inline-flex min-h-[38px] items-center gap-1 rounded-full px-4 py-1.5 text-xs font-semibold text-violet-700 dark:text-violet-200 whitespace-nowrap"
                >
                  <span>View all</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            {snapshotLoading && allSeriesCatalog.length === 0 ? (
              <AnimeGridSkeleton count={6} />
            ) : (
              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-6">
                {allSeriesCatalog.slice(0, 12).map((anime) => (
                  <AnimeCard key={`ser-${anime.id}`} anime={anime} />
                ))}
              </div>
            )}
          </section>

          {/* Anime Movies Shelf */}
          <section className="space-y-4">
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">Anime Movies</h2>
                <p className="mt-0.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                  Feature-length animated films with instant playback and release info.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('movies')}
                className="kuro-btn-glass inline-flex min-h-[38px] items-center gap-1 rounded-full px-4 py-1.5 text-xs font-semibold text-violet-700 dark:text-violet-200 whitespace-nowrap"
              >
                <span>View all</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
            {snapshotLoading && allMoviesCatalog.length === 0 ? (
              <AnimeGridSkeleton count={6} />
            ) : (
              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-6">
                {allMoviesCatalog.slice(0, 12).map((movie) => (
                  <MovieCollectionCard
                    key={`mov-${movie.id}`}
                    movie={movie}
                    onQuickPlay={handleQuickPlayMovie}
                    resolvingMovieId={resolvingMovieId}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* VIEW 4: Filtered Grid (Series / Movies / Popular / Recently Added / Active Search) */}
      {showCatalogFilterBar && (activeTab !== 'all' || hasActiveFilters) && (
        <section className="space-y-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
              {COLLECTION_TABS.find((t) => t.id === activeTab)?.label || 'Filtered Library'}
            </h2>
            <span className="font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
              {remoteLoading ? 'Updating...' : `${activeGridItems.length} titles`}
            </span>
          </div>

          {(snapshotLoading || remoteLoading) && activeGridItems.length === 0 ? (
            <AnimeGridSkeleton count={12} />
          ) : activeGridItems.length === 0 ? (
            <div className="kuro-liquid-glass rounded-3xl p-10 text-center">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                No anime match your current filters.
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="kuro-btn-primary mt-4 inline-flex min-h-[42px] items-center gap-2 rounded-full px-5 py-2 text-xs font-semibold"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset Filters</span>
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-6">
                {activeGridItems.map((item) =>
                  activeTab === 'movies' || isMovieFormat(item.format) ? (
                    <MovieCollectionCard
                      key={`grid-mov-${item.id}`}
                      movie={item}
                      onQuickPlay={handleQuickPlayMovie}
                      resolvingMovieId={resolvingMovieId}
                    />
                  ) : (
                    <AnimeCard key={`grid-an-${item.id}`} anime={item} />
                  )
                )}
              </div>

              {remoteHasNext && (
                <div className="flex justify-center pt-4">
                  <button
                    type="button"
                    onClick={() => void handleLoadMore()}
                    disabled={remoteLoadingMore}
                    className="kuro-btn-glass inline-flex min-h-[44px] items-center gap-2 rounded-full px-6 py-2.5 text-sm font-semibold text-violet-700 dark:text-violet-200 disabled:opacity-60"
                  >
                    {remoteLoadingMore && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>{remoteLoadingMore ? 'Loading more...' : 'Load More Anime'}</span>
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      )}
    </div>
  );
};

export default CollectionBoxPage;
