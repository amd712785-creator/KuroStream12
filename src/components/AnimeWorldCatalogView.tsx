import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Clock,
  Film,
  Flame,
  LayoutGrid,
  List,
  Loader2,
  Play,
  RotateCcw,
  Search,
  Tv,
  X,
} from 'lucide-react';
import { AnimeImage } from '@/src/components/AnimeImage';
import { useAuth } from '@/src/context/AuthContext';
import {
  buildAnimeWorldProxyImageUrl,
  fetchAnimeWorldA2Z,
  fetchAnimeWorldHome,
  fetchAnimeWorldLatestEpisodes,
  fetchAnimeWorldMovies,
  fetchAnimeWorldSeries,
  peekAnimeWorldHomeSnapshot,
  searchAnimeWorld,
  type AnimeWorldFeaturedEpisode,
} from '@/src/services/animeWorldApi';
import { getAdvancedSettings, SEARCH_HISTORY_EVENT } from '@/src/services/advancedSettingsService';
import { filterKidsSafeCatalogItems } from '@/src/utils/kidsFilter';
import type { AnimeWorldItem } from '@/src/types/anime';

export type AnimeWorldCatalogTab = 'home' | 'series' | 'movies' | 'a2z' | 'search';
type SortMode = 'default' | 'rating' | 'year' | 'title';
type FormatFilter = 'all' | 'series' | 'movie';
type ViewMode = 'grid' | 'list';

const RECENT_SEARCHES_KEY = 'kurostream_recent_searches_v1';

const ALPHABET_LETTERS = [
  '0-9',
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M',
  'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z',
];

const GENRE_SHORTCUTS = [
  'Action',
  'Adventure',
  'Fantasy',
  'Romance',
  'Comedy',
  'Sci-Fi',
  'Drama',
  'Mystery',
];

function readRecentSearches(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, 8);
  } catch {
    return [];
  }
}

function writeRecentSearches(items: string[]): void {
  try {
    localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(items.slice(0, 8)));
  } catch {
    // ignore storage limits
  }
}

export function buildAnimeWorldItemRoute(item: AnimeWorldItem): string {
  if (item.seriesId) {
    return `/animeworld-india/series/${encodeURIComponent(item.seriesId)}`;
  }
  if (item.movieId) {
    return `/animeworld-india/watch/movie/${encodeURIComponent(item.movieId)}`;
  }
  return '/anime';
}

export const AnimeWorldMediaCard: React.FC<{
  item: AnimeWorldItem;
  badgeText?: string;
}> = React.memo(({ item, badgeText }) => {
  const to = buildAnimeWorldItemRoute(item);
  const metaParts = [
    item.year,
    item.rating ? `★ ${item.rating}` : null,
    item.seriesId ? 'Series' : 'Movie',
  ].filter(Boolean);

  return (
    <Link
      to={to}
      className="group flex h-full flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70 rounded-2xl"
    >
      <div className="relative aspect-[2/3] w-full shrink-0 overflow-hidden rounded-2xl bg-slate-100 dark:bg-[#0b0c14] ring-1 ring-slate-200/80 dark:ring-white/[0.08] shadow-[0_10px_24px_-12px_rgba(15,23,42,0.18)] dark:shadow-[0_14px_32px_-14px_rgba(0,0,0,0.9)] transition-[transform,box-shadow,ring-color] duration-300 ease-out group-hover:-translate-y-1 group-hover:ring-violet-400/55 group-hover:shadow-[0_18px_36px_-14px_rgba(124,58,237,0.28)] dark:group-hover:shadow-[0_22px_44px_-14px_rgba(0,0,0,0.95),0_0_24px_-8px_rgba(168,85,247,0.4)] group-active:scale-[0.98]">
        <AnimeImage
          src={item.image}
          fallbackSrc={buildAnimeWorldProxyImageUrl(item.image, item.proxyImage)}
          alt={item.title}
          className="h-full w-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-[1.06]"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#040409]/92 via-[#040409]/18 to-transparent opacity-80 transition-opacity duration-300 group-hover:opacity-95" />
        <div className="pointer-events-none absolute inset-0 rounded-2xl shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]" />
        {badgeText && (
          <span className="pointer-events-none absolute left-2.5 top-2.5 rounded-lg border border-white/15 bg-[#040409]/85 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-slate-100 tabular-nums">
            {badgeText}
          </span>
        )}
        <div className="pointer-events-none absolute bottom-3 right-3 flex h-9 w-9 items-center justify-center rounded-full border border-white/25 bg-[#07080f]/85 text-white shadow-[0_8px_20px_rgba(0,0,0,0.65)] opacity-85 sm:opacity-0 sm:translate-y-1 transition-all duration-200 group-hover:opacity-100 group-hover:translate-y-0 group-hover:scale-105 group-hover:border-rose-400/60 group-hover:bg-gradient-to-br group-hover:from-purple-600 group-hover:to-rose-600">
          <Play className="h-4 w-4 translate-x-0.5 fill-current" />
        </div>
      </div>

      <div className="flex flex-1 flex-col justify-between gap-1 pt-2.5 px-0.5">
        <h3
          className="line-clamp-2 text-[13px] sm:text-sm font-semibold leading-snug text-slate-900 dark:text-slate-100 group-hover:text-violet-600 dark:group-hover:text-violet-300 transition-colors"
          title={item.title}
        >
          {item.title}
        </h3>
        {metaParts.length > 0 && (
          <p className="truncate text-[11px] sm:text-xs text-slate-600 dark:text-slate-400 tabular-nums">
            {metaParts.join(' · ')}
          </p>
        )}
      </div>
    </Link>
  );
});

const AnimeWorldMediaListRow: React.FC<{ item: AnimeWorldItem }> = React.memo(({ item }) => {
  const to = buildAnimeWorldItemRoute(item);
  const metaParts = [
    item.seriesId ? 'Anime Series' : 'Anime Movie',
    item.year,
    item.rating ? `★ ${item.rating}` : null,
  ].filter(Boolean);

  return (
    <Link
      to={to}
      className="kuro-liquid-glass group flex items-center justify-between gap-4 rounded-3xl p-3.5 transition-all duration-200 hover:border-violet-400/50 hover:shadow-[0_14px_34px_-14px_rgba(168,85,247,0.42)]"
    >
      <div className="flex min-w-0 flex-1 items-center gap-3.5">
        <div className="relative h-20 w-14 shrink-0 overflow-hidden rounded-2xl bg-slate-100 dark:bg-[#0e1019] border border-slate-200 dark:border-white/[0.1]">
          <AnimeImage
            src={item.image}
            fallbackSrc={buildAnimeWorldProxyImageUrl(item.image, item.proxyImage)}
            alt={item.title}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <h3 className="truncate text-sm sm:text-base font-bold text-slate-900 dark:text-white group-hover:text-violet-600 dark:group-hover:text-violet-300 transition-colors">
            {item.title}
          </h3>
          {metaParts.length > 0 && (
            <p className="truncate text-xs text-slate-600 dark:text-slate-400 tabular-nums">
              {metaParts.join(' · ')}
            </p>
          )}
        </div>
      </div>
      <span className="kuro-btn-primary inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold whitespace-nowrap">
        <Play className="h-3.5 w-3.5 fill-current" />
        <span>Open</span>
      </span>
    </Link>
  );
});

export const AnimeWorldEpisodeCard: React.FC<{ entry: AnimeWorldFeaturedEpisode }> = React.memo(({
  entry,
}) => {
  const watchUrl = `/animeworld-india/watch/episode/${encodeURIComponent(
    entry.episode.episodeId
  )}?seriesId=${encodeURIComponent(entry.seriesId)}&seasonId=${encodeURIComponent(
    entry.seasonId
  )}&ep=${encodeURIComponent(String(entry.epNum))}`;

  return (
    <Link
      to={watchUrl}
      className="group flex h-full flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/70 rounded-2xl"
    >
      <div className="relative aspect-video w-full shrink-0 overflow-hidden rounded-2xl bg-slate-100 dark:bg-[#07080e] ring-1 ring-slate-200/80 dark:ring-white/[0.08] shadow-[0_10px_24px_-12px_rgba(15,23,42,0.18)] dark:shadow-[0_14px_30px_-14px_rgba(0,0,0,0.9)] transition-[transform,box-shadow,ring-color] duration-300 ease-out group-hover:-translate-y-1 group-hover:ring-rose-400/55 group-hover:shadow-[0_18px_36px_-14px_rgba(225,29,72,0.28)] dark:group-hover:shadow-[0_20px_40px_-14px_rgba(0,0,0,0.95),0_0_24px_-10px_rgba(225,29,72,0.42)] group-active:scale-[0.98]">
        <AnimeImage
          src={entry.episode.image || entry.seriesPoster}
          fallbackSrc={buildAnimeWorldProxyImageUrl(
            entry.episode.image || entry.seriesPoster,
            entry.episode.proxyImage
          )}
          alt={`${entry.seriesTitle} ${entry.episode.episodeNumber || `Episode ${entry.epNum}`}`}
          className="h-full w-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-[1.06]"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#040409]/92 via-[#040409]/22 to-transparent" />
        <div className="pointer-events-none absolute inset-0 rounded-2xl shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]" />
        <span className="pointer-events-none absolute left-2.5 top-2.5 rounded-lg border border-white/15 bg-[#040409]/85 px-2 py-0.5 font-mono text-[10px] sm:text-[11px] font-bold text-rose-200 tabular-nums">
          {entry.episode.episodeNumber || `EP ${entry.epNum}`}
        </span>
        <div className="pointer-events-none absolute bottom-3 right-3 flex h-9 w-9 items-center justify-center rounded-full border border-white/25 bg-[#07080f]/85 text-white shadow-[0_8px_20px_rgba(0,0,0,0.65)] opacity-90 transition-all duration-200 group-hover:scale-110 group-hover:border-rose-400/60 group-hover:bg-gradient-to-br group-hover:from-purple-600 group-hover:to-rose-600">
          <Play className="h-4 w-4 translate-x-0.5 fill-current" />
        </div>
      </div>

      <div className="flex flex-1 flex-col justify-between gap-1 pt-2.5 px-0.5">
        <p className="truncate text-[11px] sm:text-xs font-semibold text-violet-700 dark:text-violet-300/90">
          {entry.seriesTitle}
        </p>
        <h3 className="line-clamp-2 text-[13px] sm:text-sm font-semibold leading-snug text-slate-900 dark:text-slate-100 group-hover:text-rose-600 dark:group-hover:text-rose-300 transition-colors">
          {entry.episode.title || `Episode ${entry.epNum}`}
        </h3>
      </div>
    </Link>
  );
});

const CardGridSkeleton: React.FC<{ count?: number }> = ({ count = 12 }) => (
  <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
    {Array.from({ length: count }).map((_, idx) => (
      <div
        key={idx}
        className="kuro-card-glass-rim overflow-hidden rounded-3xl"
      >
        <div className="kuro-skeleton aspect-[2/3] w-full" />
        <div className="space-y-2 p-3">
          <div className="kuro-skeleton h-3.5 w-4/5 rounded-full" />
          <div className="kuro-skeleton h-3 w-1/2 rounded-full" />
        </div>
      </div>
    ))}
  </div>
);

interface PaginationState {
  currentPage: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
  pages: number[];
}

const PaginationControls: React.FC<{
  pagination: PaginationState;
  onPageChange: (page: number) => void;
}> = ({ pagination, onPageChange }) => {
  const { currentPage, totalPages, hasNext, hasPrev, pages } = pagination;
  if (totalPages <= 1 && !hasNext && !hasPrev) return null;

  const pageList =
    pages.length > 0
      ? pages.slice(0, 7)
      : Array.from({ length: Math.min(5, totalPages) }, (_, i) => i + 1);

  return (
    <nav
      aria-label="Catalog pagination"
      className="flex flex-wrap items-center justify-center gap-2 pt-4"
    >
      <button
        type="button"
        disabled={!hasPrev || currentPage <= 1}
        onClick={() => onPageChange(Math.max(1, currentPage - 1))}
        className="kuro-btn-glass inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-4.5 py-2 text-xs font-semibold disabled:opacity-40 disabled:pointer-events-none"
      >
        <ChevronLeft className="h-4 w-4" />
        <span>Prev</span>
      </button>

      {pageList.map((num) => (
        <button
          key={num}
          type="button"
          onClick={() => onPageChange(num)}
          className={`min-h-[44px] min-w-[44px] rounded-full px-3 py-2 text-xs font-semibold tabular-nums ${
            num === currentPage ? 'kuro-btn-primary' : 'kuro-btn-glass text-slate-700 dark:text-slate-300'
          }`}
        >
          {num}
        </button>
      ))}

      <button
        type="button"
        disabled={!hasNext}
        onClick={() => onPageChange(currentPage + 1)}
        className="kuro-btn-glass inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-4.5 py-2 text-xs font-semibold disabled:opacity-40 disabled:pointer-events-none"
      >
        <span>Next</span>
        <ChevronRight className="h-4 w-4" />
      </button>

      <span className="ml-2 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
        Page {currentPage} of {Math.max(currentPage, totalPages)}
      </span>
    </nav>
  );
};

function sortAndFilterItems(
  items: AnimeWorldItem[],
  sortMode: SortMode,
  formatFilter: FormatFilter
): AnimeWorldItem[] {
  const filtered = items.filter((item) => {
    if (formatFilter === 'series') return Boolean(item.seriesId);
    if (formatFilter === 'movie') return Boolean(item.movieId) && !item.seriesId;
    return true;
  });

  if (sortMode === 'default') return filtered;

  return [...filtered].sort((a, b) => {
    if (sortMode === 'rating') {
      const ra = a.rating ? Number.parseFloat(a.rating) : 0;
      const rb = b.rating ? Number.parseFloat(b.rating) : 0;
      return (Number.isFinite(rb) ? rb : 0) - (Number.isFinite(ra) ? ra : 0);
    }
    if (sortMode === 'year') {
      const ya = a.year ? Number.parseInt(a.year, 10) : 0;
      const yb = b.year ? Number.parseInt(b.year, 10) : 0;
      return (Number.isFinite(yb) ? yb : 0) - (Number.isFinite(ya) ? ya : 0);
    }
    return a.title.localeCompare(b.title);
  });
}

interface AnimeWorldCatalogViewProps {
  defaultTab?: AnimeWorldCatalogTab;
  showBackHomeLink?: boolean;
}

export const AnimeWorldCatalogView: React.FC<AnimeWorldCatalogViewProps> = ({
  defaultTab = 'home',
  showBackHomeLink = false,
}) => {
  const { preferences, isKidsProfile } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const rawTab = (searchParams.get('tab') || defaultTab).toLowerCase();
  const activeTab: AnimeWorldCatalogTab =
    rawTab === 'series' ||
    rawTab === 'movies' ||
    rawTab === 'a2z' ||
    rawTab === 'search' ||
    rawTab === 'home'
      ? rawTab
      : defaultTab;
  const currentPage = Math.max(1, Number(searchParams.get('p') || 1) || 1);
  const activeLetter = (searchParams.get('letter') || 'A').toUpperCase();
  const activeQuery = searchParams.get('q') || '';

  const [searchInput, setSearchInput] = useState(activeQuery);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => readRecentSearches());
  const [liveSuggestions, setLiveSuggestions] = useState<AnimeWorldItem[]>([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  const [sortMode, setSortMode] = useState<SortMode>('default');
  const [formatFilter, setFormatFilter] = useState<FormatFilter>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');

  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const [initialHomeSnap] = useState(() => peekAnimeWorldHomeSnapshot());
  const [latestSeries, setLatestSeries] = useState<AnimeWorldItem[]>(
    () => initialHomeSnap.home?.latest_series || []
  );
  const [latestMovies, setLatestMovies] = useState<AnimeWorldItem[]>(
    () => initialHomeSnap.home?.latest_movies || []
  );
  const [featuredEpisodes, setFeaturedEpisodes] = useState<AnimeWorldFeaturedEpisode[]>([]);
  const [loadingEpisodes, setLoadingEpisodes] = useState(false);

  const [listItems, setListItems] = useState<AnimeWorldItem[]>([]);
  const [pagination, setPagination] = useState<PaginationState>({
    currentPage: 1,
    totalPages: 1,
    hasNext: false,
    hasPrev: false,
    pages: [],
  });

  useEffect(() => {
    setSearchInput(activeQuery);
  }, [activeQuery]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  // Debounced instant suggestions as user types
  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed.length < 2) {
      setLiveSuggestions([]);
      setSuggestionsLoading(false);
      return;
    }

    let active = true;
    const controller = new AbortController();
    setSuggestionsLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await searchAnimeWorld(trimmed, 1, { signal: controller.signal });
        if (!active || controller.signal.aborted) return;
        const rawSuggestions = res.results || [];
        setLiveSuggestions(
          filterKidsSafeCatalogItems(rawSuggestions, isKidsProfile).slice(0, 6)
        );
      } catch {
        if (active && !controller.signal.aborted) setLiveSuggestions([]);
      } finally {
        if (active && !controller.signal.aborted) setSuggestionsLoading(false);
      }
    }, 280);

    return () => {
      active = false;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [searchInput, isKidsProfile]);

  useEffect(() => {
    const syncHistory = () => setRecentSearches(readRecentSearches());
    window.addEventListener(SEARCH_HISTORY_EVENT, syncHistory);
    return () => window.removeEventListener(SEARCH_HISTORY_EVENT, syncHistory);
  }, []);

  const recordRecentSearch = useCallback((term: string) => {
    if (!getAdvancedSettings().privacy.saveSearchHistory) return;
    const clean = term.trim();
    if (!clean) return;
    setRecentSearches((prev) => {
      const next = [clean, ...prev.filter((x) => x.toLowerCase() !== clean.toLowerCase())].slice(0, 8);
      writeRecentSearches(next);
      return next;
    });
  }, []);

  const clearRecentSearches = () => {
    setRecentSearches([]);
    writeRecentSearches([]);
  };

  const removeRecentSearch = (termToRemove: string) => {
    setRecentSearches((prev) => {
      const next = prev.filter((item) => item !== termToRemove);
      writeRecentSearches(next);
      return next;
    });
  };

  const updateRouteParams = useCallback(
    (updates: { tab?: AnimeWorldCatalogTab; p?: number; letter?: string; q?: string }) => {
      const nextTab = updates.tab ?? activeTab;
      const params = new URLSearchParams();
      params.set('tab', nextTab);
      if (nextTab === 'a2z') {
        params.set('letter', updates.letter ?? activeLetter);
      }
      if (nextTab === 'search') {
        const qVal = updates.q !== undefined ? updates.q : activeQuery;
        if (qVal.trim()) params.set('q', qVal.trim());
      }
      if (nextTab !== 'home') {
        const nextPage = updates.p ?? 1;
        if (nextPage > 1) params.set('p', String(nextPage));
      }
      setSearchParams(params);
    },
    [activeTab, activeLetter, activeQuery, setSearchParams]
  );

  const runSearchForTerm = useCallback(
    (term: string) => {
      const clean = term.trim();
      if (!clean) return;
      recordRecentSearch(clean);
      setShowSuggestions(false);
      setSearchInput(clean);
      updateRouteParams({ tab: 'search', q: clean, p: 1 });
    },
    [recordRecentSearch, updateRouteParams]
  );

  const loadTabContent = useCallback(async () => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setLoading(true);
    setError(null);

    try {
      if (activeTab === 'home') {
        const res = await fetchAnimeWorldHome();
        if (controller.signal.aborted) return;
        const seriesList = res.latest_series || [];
        setLatestSeries(seriesList);
        setLatestMovies(res.latest_movies || []);
        setListItems([]);
        setLoading(false);

        if (seriesList.length > 0) {
          setLoadingEpisodes(true);
          fetchAnimeWorldLatestEpisodes(seriesList, 3, 8)
            .then((eps) => {
              if (!controller.signal.aborted) setFeaturedEpisodes(eps);
            })
            .catch(() => {
              if (!controller.signal.aborted) setFeaturedEpisodes([]);
            })
            .finally(() => {
              if (!controller.signal.aborted) setLoadingEpisodes(false);
            });
        } else {
          setFeaturedEpisodes([]);
        }
        return;
      }

      if (activeTab === 'series') {
        const res = await fetchAnimeWorldSeries(currentPage);
        if (controller.signal.aborted) return;
        setListItems(res.series || []);
        setPagination({
          currentPage: res.current_page || currentPage,
          totalPages: res.total_pages || currentPage,
          hasNext: Boolean(res.has_next),
          hasPrev: Boolean(res.has_prev),
          pages: res.pages || [],
        });
      } else if (activeTab === 'movies') {
        const res = await fetchAnimeWorldMovies(currentPage);
        if (controller.signal.aborted) return;
        setListItems(res.movies || []);
        setPagination({
          currentPage: res.current_page || currentPage,
          totalPages: res.total_pages || currentPage,
          hasNext: Boolean(res.has_next),
          hasPrev: Boolean(res.has_prev),
          pages: res.pages || [],
        });
      } else if (activeTab === 'a2z') {
        const safeLetter = ALPHABET_LETTERS.includes(activeLetter) ? activeLetter : 'A';
        const res = await fetchAnimeWorldA2Z(safeLetter, currentPage);
        if (controller.signal.aborted) return;
        setListItems(res.results || []);
        setPagination({
          currentPage: res.current_page || currentPage,
          totalPages: res.total_pages || currentPage,
          hasNext: Boolean(res.has_next),
          hasPrev: Boolean(res.has_prev),
          pages: res.pages || [],
        });
      } else if (activeTab === 'search') {
        const trimmed = activeQuery.trim();
        if (!trimmed) {
          // Ensure popular catalog titles are available for discovery suggestions
          if (latestSeries.length === 0) {
            fetchAnimeWorldHome()
              .then((res) => {
                if (!controller.signal.aborted) {
                  setLatestSeries(res.latest_series || []);
                  setLatestMovies(res.latest_movies || []);
                }
              })
              .catch(() => {});
          }
          setListItems([]);
          setPagination({
            currentPage: 1,
            totalPages: 1,
            hasNext: false,
            hasPrev: false,
            pages: [],
          });
          setLoading(false);
          return;
        }
        recordRecentSearch(trimmed);
        const res = await searchAnimeWorld(trimmed, currentPage, { signal: controller.signal });
        if (controller.signal.aborted) return;
        setListItems(res.results || []);
        setPagination({
          currentPage: res.current_page || res.currentPage || currentPage,
          totalPages: res.total_pages || currentPage,
          hasNext: Boolean(res.has_next),
          hasPrev: Boolean(res.has_prev),
          pages: res.pages || [],
        });
      }
    } catch (err) {
      if (controller.signal.aborted || (err instanceof Error && err.name === 'AbortError')) {
        return;
      }
      setError(
        err instanceof Error ? err.message : 'Unable to reach AnimeWorld India server.'
      );
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [activeTab, currentPage, activeLetter, activeQuery, recordRecentSearch, latestSeries.length]);

  const handleLoadMoreAw = useCallback(async () => {
    if (loadingMore || !pagination.hasNext) return;
    const nextPage = pagination.currentPage + 1;
    setLoadingMore(true);
    try {
      let nextItems: AnimeWorldItem[] = [];
      let nextHas = false;
      let nextTotal = pagination.totalPages;
      let nextPages = pagination.pages;
      if (activeTab === 'series') {
        const res = await fetchAnimeWorldSeries(nextPage);
        nextItems = res.series || [];
        nextHas = Boolean(res.has_next);
        nextTotal = res.total_pages || nextPage;
        nextPages = res.pages || pagination.pages;
      } else if (activeTab === 'movies') {
        const res = await fetchAnimeWorldMovies(nextPage);
        nextItems = res.movies || [];
        nextHas = Boolean(res.has_next);
        nextTotal = res.total_pages || nextPage;
        nextPages = res.pages || pagination.pages;
      } else if (activeTab === 'a2z') {
        const safeLetter = ALPHABET_LETTERS.includes(activeLetter) ? activeLetter : 'A';
        const res = await fetchAnimeWorldA2Z(safeLetter, nextPage);
        nextItems = res.results || [];
        nextHas = Boolean(res.has_next);
        nextTotal = res.total_pages || nextPage;
        nextPages = res.pages || pagination.pages;
      } else if (activeTab === 'search' && activeQuery.trim()) {
        const res = await searchAnimeWorld(activeQuery.trim(), nextPage);
        nextItems = res.results || [];
        nextHas = Boolean(res.has_next);
        nextTotal = res.total_pages || nextPage;
        nextPages = res.pages || pagination.pages;
      }

      setListItems((prev) => {
        const seen = new Set(prev.map((x) => x.seriesId || x.movieId || x.title));
        const merged = [...prev];
        for (const item of nextItems) {
          const k = item.seriesId || item.movieId || item.title;
          if (!seen.has(k)) {
            seen.add(k);
            merged.push(item);
          }
        }
        return merged;
      });
      setPagination({
        currentPage: nextPage,
        totalPages: nextTotal,
        hasNext: nextHas,
        hasPrev: pagination.hasPrev,
        pages: nextPages,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load more items from AnimeWorld India.'
      );
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, pagination, activeTab, activeLetter, activeQuery]);

  useEffect(() => {
    loadTabContent();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return () => {
      abortControllerRef.current?.abort();
    };
  }, [loadTabContent]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchInput.trim();
    if (!trimmed) return;
    runSearchForTerm(trimmed);
  };

  const popularTitles = useMemo(() => {
    const names = [...latestSeries, ...latestMovies]
      .map((i) => i.title?.trim())
      .filter((t): t is string => Boolean(t));
    return Array.from(new Set(names)).slice(0, 8);
  }, [latestSeries, latestMovies]);

  const prioritizedGenres = useMemo(() => {
    const userGenres = preferences.favoriteGenres || [];
    return Array.from(new Set([...userGenres, ...GENRE_SHORTCUTS])).slice(0, 10);
  }, [preferences.favoriteGenres]);

  const processedListItems = useMemo(() => {
    const sorted = sortAndFilterItems(
      listItems,
      sortMode,
      activeTab === 'series' || activeTab === 'movies' ? 'all' : formatFilter
    );
    return filterKidsSafeCatalogItems(sorted, isKidsProfile);
  }, [listItems, sortMode, formatFilter, activeTab, isKidsProfile]);

  const processedHomeSeries = useMemo(() => {
    const sorted = sortAndFilterItems(latestSeries, sortMode, 'all');
    return filterKidsSafeCatalogItems(sorted, isKidsProfile);
  }, [latestSeries, sortMode, isKidsProfile]);

  const processedHomeMovies = useMemo(() => {
    const sorted = sortAndFilterItems(latestMovies, sortMode, 'all');
    return filterKidsSafeCatalogItems(sorted, isKidsProfile);
  }, [latestMovies, sortMode, isKidsProfile]);

  const featuredHomeAnime = useMemo(
    () => processedHomeSeries[0] || processedHomeMovies[0] || null,
    [processedHomeSeries, processedHomeMovies]
  );

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-4 sm:px-6 sm:py-7">
      {/* Compact Reference-Matched Header & Search Bar */}
      {activeTab === 'search' ? (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <Link
              to="/"
              className="flex h-10 w-10 items-center justify-center rounded-full text-slate-700 dark:text-white hover:bg-slate-200/70 dark:hover:bg-white/[0.08] transition-colors"
              aria-label="Back to Home"
            >
              <ArrowLeft className="h-5 w-5" />
            </Link>
            <h1 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Search
            </h1>
            <Link
              to={activeQuery.trim() ? `/movie?q=${encodeURIComponent(activeQuery.trim())}` : '/movie'}
              className="kuro-glass-chip-dark inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3 text-xs font-semibold hover:border-red-400/50 transition-colors"
            >
              <Film className="h-3.5 w-3.5 text-red-500" />
              <span>Movies</span>
            </Link>
          </div>

          <div ref={searchBoxRef} className="relative mx-auto w-full max-w-2xl">
            <form onSubmit={handleSearchSubmit} className="relative flex items-center">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  setShowSuggestions(true);
                }}
                onFocus={() => setShowSuggestions(true)}
                placeholder="Search anime, movie..."
                aria-label="Search anime, movie"
                className="kuro-liquid-input h-12 w-full rounded-full pl-11 pr-20 text-sm"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('');
                    setLiveSuggestions([]);
                  }}
                  aria-label="Clear search input"
                  className="absolute right-12 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
              <button
                type="submit"
                aria-label="Submit search"
                className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/[0.08] text-slate-700 dark:text-white hover:bg-red-500 hover:text-white transition-colors"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </form>

            {showSuggestions && searchInput.trim().length >= 2 && (
              <div className="kuro-liquid-sheet absolute left-0 right-0 top-14 z-50 overflow-hidden rounded-3xl">
                {suggestionsLoading ? (
                  <div className="space-y-2 p-3">
                    {Array.from({ length: 3 }).map((_, idx) => (
                      <div key={idx} className="kuro-skeleton h-12 rounded-2xl" />
                    ))}
                  </div>
                ) : liveSuggestions.length === 0 ? (
                  <div className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                    Press Enter to search full catalog for &ldquo;{searchInput.trim()}&rdquo;
                  </div>
                ) : (
                  <ul className="divide-y divide-slate-200 dark:divide-white/[0.06]">
                    {liveSuggestions.map((item) => (
                      <li key={`sug-${item.seriesId || item.movieId || item.title}`}>
                        <Link
                          to={buildAnimeWorldItemRoute(item)}
                          onClick={() => {
                            recordRecentSearch(searchInput.trim());
                            setShowSuggestions(false);
                          }}
                          className="flex items-center gap-3 px-3.5 py-2.5 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
                        >
                          <AnimeImage
                            src={item.image}
                            fallbackSrc={buildAnimeWorldProxyImageUrl(item.image, item.proxyImage)}
                            alt={item.title}
                            className="h-12 w-9 shrink-0 rounded-xl object-cover"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{item.title}</p>
                            <p className="truncate text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                              {[item.seriesId ? 'Series' : 'Movie', item.year, item.rating ? `★ ${item.rating}` : null]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </section>
      ) : (
        <section className="space-y-4">
          <div className="flex flex-col gap-3.5 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                {showBackHomeLink ? (
                  <Link
                    to="/"
                    className="flex h-9 w-9 items-center justify-center rounded-full text-slate-700 dark:text-white hover:bg-slate-200/70 dark:hover:bg-white/[0.08] transition-colors"
                    aria-label="Back to Home"
                  >
                    <ArrowLeft className="h-5 w-5" />
                  </Link>
                ) : (
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-purple-500/15 text-purple-400 ring-1 ring-purple-500/30">
                    <Tv className="h-5 w-5" />
                  </span>
                )}
                <div>
                  <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                    Anime
                  </h1>
                  <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-400">
                    Hindi, English &amp; Subbed · Instant Streaming
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => updateRouteParams({ tab: 'search', p: 1 })}
                aria-label="Open search"
                className="flex h-10 w-10 items-center justify-center rounded-full text-slate-700 dark:text-white hover:bg-slate-200/70 dark:hover:bg-white/[0.08] md:hidden"
              >
                <Search className="h-5 w-5" />
              </button>
            </div>

            <div ref={searchBoxRef} className="relative hidden md:block w-full md:w-[380px] shrink-0">
              <form onSubmit={handleSearchSubmit} className="flex gap-2">
                <div className="relative flex-1 min-w-0">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={searchInput}
                    onChange={(e) => {
                      setSearchInput(e.target.value);
                      setShowSuggestions(true);
                    }}
                    onFocus={() => setShowSuggestions(true)}
                    placeholder="Search anime series or movies..."
                    aria-label="Search anime series or movies"
                    className="kuro-liquid-input h-10.5 w-full rounded-full pl-10 pr-8 text-sm"
                  />
                  {searchInput && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchInput('');
                        setLiveSuggestions([]);
                      }}
                      aria-label="Clear search input"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <button
                  type="submit"
                  className="kuro-crimson-cta min-h-[42px] shrink-0 rounded-full px-5 text-xs font-bold whitespace-nowrap"
                >
                  Search
                </button>
              </form>

              {showSuggestions && searchInput.trim().length >= 2 && (
                <div className="kuro-liquid-sheet absolute left-0 right-0 top-12 z-50 overflow-hidden rounded-3xl">
                  {suggestionsLoading ? (
                    <div className="space-y-2 p-3">
                      {Array.from({ length: 3 }).map((_, idx) => (
                        <div key={idx} className="kuro-skeleton h-12 rounded-2xl" />
                      ))}
                    </div>
                  ) : liveSuggestions.length === 0 ? (
                    <div className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                      Press Enter to search full catalog for &ldquo;{searchInput.trim()}&rdquo;
                    </div>
                  ) : (
                    <ul className="divide-y divide-slate-200 dark:divide-white/[0.06]">
                      {liveSuggestions.map((item) => (
                        <li key={`sug-${item.seriesId || item.movieId || item.title}`}>
                          <Link
                            to={buildAnimeWorldItemRoute(item)}
                            onClick={() => {
                              recordRecentSearch(searchInput.trim());
                              setShowSuggestions(false);
                            }}
                            className="flex items-center gap-3 px-3.5 py-2.5 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
                          >
                            <AnimeImage
                              src={item.image}
                              fallbackSrc={buildAnimeWorldProxyImageUrl(item.image, item.proxyImage)}
                              alt={item.title}
                              className="h-12 w-9 shrink-0 rounded-xl object-cover"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{item.title}</p>
                              <p className="truncate text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                                {[item.seriesId ? 'Series' : 'Movie', item.year, item.rating ? `★ ${item.rating}` : null]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </p>
                            </div>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Reference-Matched Genre & Category Pills (Solid Crimson active "All") */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            <button
              type="button"
              onClick={() => updateRouteParams({ tab: 'home', p: 1 })}
              className={`min-h-[36px] shrink-0 rounded-full px-4 text-xs sm:text-sm font-semibold whitespace-nowrap transition ${
                activeTab === 'home' ? 'kuro-crimson-pill' : 'kuro-glass-chip-dark hover:border-white/25'
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => updateRouteParams({ tab: 'series', p: 1 })}
              className={`min-h-[36px] shrink-0 rounded-full px-4 text-xs sm:text-sm font-semibold whitespace-nowrap transition ${
                activeTab === 'series' ? 'kuro-crimson-pill' : 'kuro-glass-chip-dark hover:border-white/25'
              }`}
            >
              Series
            </button>
            <button
              type="button"
              onClick={() => updateRouteParams({ tab: 'movies', p: 1 })}
              className={`min-h-[36px] shrink-0 rounded-full px-4 text-xs sm:text-sm font-semibold whitespace-nowrap transition ${
                activeTab === 'movies' ? 'kuro-crimson-pill' : 'kuro-glass-chip-dark hover:border-white/25'
              }`}
            >
              Movies
            </button>
            <button
              type="button"
              onClick={() => updateRouteParams({ tab: 'a2z', p: 1 })}
              className={`min-h-[36px] shrink-0 rounded-full px-4 text-xs sm:text-sm font-semibold whitespace-nowrap transition ${
                activeTab === 'a2z' ? 'kuro-crimson-pill' : 'kuro-glass-chip-dark hover:border-white/25'
              }`}
            >
              A–Z
            </button>
            {prioritizedGenres.map((genre) => (
              <button
                key={genre}
                type="button"
                onClick={() => runSearchForTerm(genre)}
                className="kuro-glass-chip-dark min-h-[36px] shrink-0 rounded-full px-3.5 text-xs sm:text-sm font-semibold whitespace-nowrap hover:border-white/25 transition"
              >
                {genre}
              </button>
            ))}
          </div>

          {/* Sort & View Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {activeTab === 'a2z' && (
                <select
                  value={formatFilter}
                  onChange={(e) => setFormatFilter(e.target.value as FormatFilter)}
                  aria-label="Filter by format"
                  className="kuro-liquid-input min-h-[38px] rounded-full px-3.5 py-1 text-xs font-semibold cursor-pointer"
                >
                  <option value="all" className="bg-white text-slate-900 dark:bg-[#090a12] dark:text-slate-100">All Formats</option>
                  <option value="series" className="bg-white text-slate-900 dark:bg-[#090a12] dark:text-slate-100">Series Only</option>
                  <option value="movie" className="bg-white text-slate-900 dark:bg-[#090a12] dark:text-slate-100">Movies Only</option>
                </select>
              )}
              <select
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as SortMode)}
                aria-label="Sort results"
                className="kuro-liquid-input min-h-[38px] rounded-full px-3.5 py-1 text-xs font-semibold cursor-pointer"
              >
                <option value="default" className="bg-white text-slate-900 dark:bg-[#090a12] dark:text-slate-100">Sort: Default</option>
                <option value="rating" className="bg-white text-slate-900 dark:bg-[#090a12] dark:text-slate-100">Sort: Top Rated</option>
                <option value="year" className="bg-white text-slate-900 dark:bg-[#090a12] dark:text-slate-100">Sort: Newest Year</option>
                <option value="title" className="bg-white text-slate-900 dark:bg-[#090a12] dark:text-slate-100">Sort: Title A–Z</option>
              </select>
            </div>

            <div className="kuro-segment-track inline-flex rounded-full p-1">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                aria-label="Grid view"
                aria-pressed={viewMode === 'grid'}
                className={`flex h-8 w-8 items-center justify-center rounded-full ${
                  viewMode === 'grid' ? 'kuro-crimson-pill' : 'kuro-segment-idle'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                aria-label="List view"
                aria-pressed={viewMode === 'list'}
                className={`flex h-8 w-8 items-center justify-center rounded-full ${
                  viewMode === 'list' ? 'kuro-crimson-pill' : 'kuro-segment-idle'
                }`}
              >
                <List className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </section>
      )}

      {/* A-Z Letter Bar */}
      {activeTab === 'a2z' && (
        <div className="kuro-liquid-glass rounded-3xl p-4 sm:p-5">
          <p className="mb-3 text-xs font-semibold text-slate-700 dark:text-slate-300">
            Browse Alphabetically
          </p>
          <div className="flex flex-wrap gap-1.5">
            {ALPHABET_LETTERS.map((letter) => (
              <button
                key={letter}
                type="button"
                onClick={() => updateRouteParams({ tab: 'a2z', letter, p: 1 })}
                className={`min-h-[40px] min-w-[40px] rounded-full px-2.5 text-xs font-bold ${
                  activeLetter === letter ? 'kuro-crimson-pill' : 'kuro-btn-glass text-slate-700 dark:text-slate-300'
                }`}
              >
                {letter}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Main Content */}
      {error ? (
        <div className="kuro-liquid-glass rounded-3xl border-rose-500/30 bg-rose-500/10 p-8 text-center">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Catalog Loading Error</h2>
          <p className="mx-auto mt-2 max-w-xl text-sm text-rose-700 dark:text-rose-200">{error}</p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={loadTabContent}
              className="kuro-crimson-cta inline-flex min-h-[44px] items-center gap-2 rounded-full px-6 py-2.5 text-sm font-semibold"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Retry</span>
            </button>
          </div>
        </div>
      ) : loading ? (
        <CardGridSkeleton count={12} />
      ) : activeTab === 'home' ? (
        <div className="space-y-9">
          {/* Reference Featured Anime Hero Banner */}
          {featuredHomeAnime && (
            <section className="relative h-[220px] sm:h-[340px] w-full overflow-hidden rounded-3xl border border-white/[0.1] bg-[#040409] shadow-[0_20px_50px_-16px_rgba(0,0,0,0.9)]">
              <AnimeImage
                src={featuredHomeAnime.image}
                fallbackSrc={buildAnimeWorldProxyImageUrl(featuredHomeAnime.image, featuredHomeAnime.proxyImage)}
                alt={featuredHomeAnime.title}
                variant="banner"
                priority
                className="h-full w-full object-cover object-center"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black via-black/60 to-black/15" />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/92 via-black/50 to-transparent" />
              <div className="relative z-10 flex h-full flex-col justify-end p-5 sm:p-8 max-w-xl">
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-red-400">
                  Featured Anime
                </p>
                <h2 className="font-display mt-1 text-2xl sm:text-4xl font-extrabold tracking-tight text-white line-clamp-2">
                  {featuredHomeAnime.title}
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-slate-300 tabular-nums">
                  {[
                    featuredHomeAnime.seriesId ? 'Anime Series' : 'Anime Movie',
                    featuredHomeAnime.year,
                    featuredHomeAnime.rating ? `★ ${featuredHomeAnime.rating}` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                <div className="mt-3.5">
                  <Link
                    to={buildAnimeWorldItemRoute(featuredHomeAnime)}
                    className="kuro-crimson-cta inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-5 text-xs sm:text-sm font-bold whitespace-nowrap"
                  >
                    <span>Watch Now</span>
                    <ChevronRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            </section>
          )}

          {/* Popular Anime / Latest Series */}
          <section className="space-y-4">
            <div className="flex items-end justify-between gap-4">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white text-balance">
                  Popular Anime
                </h2>
                <Flame className="h-5 w-5 text-amber-500" />
              </div>
              <button
                type="button"
                onClick={() => updateRouteParams({ tab: 'series', p: 1 })}
                className="inline-flex min-h-[38px] shrink-0 items-center gap-0.5 rounded-full px-2 py-1 text-xs sm:text-sm font-semibold text-red-600 dark:text-red-500 hover:text-red-400 whitespace-nowrap"
              >
                <span>See All</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {processedHomeSeries.length === 0 ? (
              <div className="kuro-liquid-glass rounded-3xl p-8 text-center text-sm text-slate-600 dark:text-slate-400">
                No latest series returned right now.
              </div>
            ) : viewMode === 'list' ? (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {processedHomeSeries.map((item) => (
                  <AnimeWorldMediaListRow key={`series-${item.seriesId || item.title}`} item={item} />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                {processedHomeSeries.map((item) => (
                  <AnimeWorldMediaCard key={`series-${item.seriesId || item.title}`} item={item} />
                ))}
              </div>
            )}
          </section>

          {/* Latest Episodes */}
          {(loadingEpisodes || featuredEpisodes.length > 0) && (
            <section className="space-y-4">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white text-balance">
                    Latest Episodes
                  </h2>
                  <p className="mt-0.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                    Stream newly released episodes directly
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => updateRouteParams({ tab: 'series', p: 1 })}
                  className="inline-flex min-h-[38px] shrink-0 items-center gap-0.5 rounded-full px-2 py-1 text-xs sm:text-sm font-semibold text-red-600 dark:text-red-500 hover:text-red-400 whitespace-nowrap"
                >
                  <span>See All</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              {loadingEpisodes ? (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-2 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
                  {Array.from({ length: 4 }).map((_, idx) => (
                    <div
                      key={idx}
                      className="kuro-card-glass-rim overflow-hidden rounded-3xl"
                    >
                      <div className="kuro-skeleton aspect-video w-full" />
                      <div className="space-y-2 p-2.5 sm:p-3">
                        <div className="kuro-skeleton h-3 w-1/2 rounded-full" />
                        <div className="kuro-skeleton h-4 w-4/5 rounded-full" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-2 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
                  {featuredEpisodes.map((entry) => (
                    <AnimeWorldEpisodeCard
                      key={`${entry.seriesId}-${entry.seasonId}-${entry.episode.episodeId}`}
                      entry={entry}
                    />
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Latest Movies */}
          <section className="space-y-4">
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white text-balance">
                  Latest Anime Movies
                </h2>
                <p className="mt-0.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                  Feature-length animated films ready to play
                </p>
              </div>
              <button
                type="button"
                onClick={() => updateRouteParams({ tab: 'movies', p: 1 })}
                className="inline-flex min-h-[38px] shrink-0 items-center gap-0.5 rounded-full px-2 py-1 text-xs sm:text-sm font-semibold text-red-600 dark:text-red-500 hover:text-red-400 whitespace-nowrap"
              >
                <span>See All</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {processedHomeMovies.length === 0 ? (
              <div className="kuro-liquid-glass rounded-3xl p-8 text-center text-sm text-slate-600 dark:text-slate-400">
                No latest movies returned right now.
              </div>
            ) : viewMode === 'list' ? (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {processedHomeMovies.map((item) => (
                  <AnimeWorldMediaListRow key={`movie-${item.movieId || item.title}`} item={item} />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                {processedHomeMovies.map((item) => (
                  <AnimeWorldMediaCard key={`movie-${item.movieId || item.title}`} item={item} />
                ))}
              </div>
            )}
          </section>
        </div>
      ) : activeTab === 'search' && !activeQuery.trim() ? (
        <div className="mx-auto max-w-2xl space-y-6">
          {/* Trending Searches Pill Cloud matching reference Search screen */}
          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                Trending Searches
              </h2>
              <Flame className="h-4 w-4 text-amber-500" />
            </div>
            <div className="flex flex-wrap gap-2">
              {(popularTitles.length > 0 ? popularTitles : prioritizedGenres).map((title) => (
                <button
                  key={title}
                  type="button"
                  onClick={() => runSearchForTerm(title)}
                  className="kuro-glass-chip-dark inline-flex min-h-[38px] max-w-full items-center gap-1.5 rounded-full px-4 py-1.5 text-xs sm:text-sm font-semibold hover:border-purple-400/50 transition-colors"
                >
                  <span className="truncate">{title}</span>
                </button>
              ))}
            </div>
          </section>

          {/* Recent Searches List with Clock Icon + Individual X Remove + Clear All */}
          <section className="kuro-liquid-glass rounded-3xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                Recent Searches
              </h2>
              {recentSearches.length > 0 && (
                <button
                  type="button"
                  onClick={clearRecentSearches}
                  className="text-xs sm:text-sm font-semibold text-red-600 dark:text-red-500 hover:text-red-400 transition-colors"
                >
                  Clear All
                </button>
              )}
            </div>

            {recentSearches.length === 0 ? (
              <p className="py-3 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                Your recent searches will appear here for quick one-tap replay.
              </p>
            ) : (
              <ul className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                {recentSearches.map((term) => (
                  <li key={term} className="flex items-center justify-between gap-2 py-2.5">
                    <button
                      type="button"
                      onClick={() => runSearchForTerm(term)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left text-sm font-medium text-slate-800 hover:text-slate-950 dark:text-slate-200 dark:hover:text-white transition-colors"
                    >
                      <Clock className="h-4 w-4 shrink-0 text-slate-400" />
                      <span className="truncate">{term}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => removeRecentSearch(term)}
                      aria-label={`Remove ${term} from recent searches`}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-white/[0.08] hover:text-slate-900 dark:hover:text-white transition-colors"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      ) : processedListItems.length === 0 ? (
        <div className="kuro-liquid-glass rounded-3xl p-10 text-center space-y-3">
          <p className="text-base font-semibold text-slate-900 dark:text-white">No matching titles found</p>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {activeTab === 'search'
              ? `No results matched "${activeQuery}" with your active filters.`
              : 'No entries match your active filters.'}
          </p>
          {(formatFilter !== 'all' || sortMode !== 'default') && (
            <button
              type="button"
              onClick={() => {
                setFormatFilter('all');
                setSortMode('default');
              }}
              className="kuro-btn-primary inline-flex min-h-[42px] items-center gap-2 rounded-full px-5 py-2 text-xs font-semibold"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Filters</span>
            </button>
          )}
        </div>
      ) : (
        <section className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white text-balance">
              {activeTab === 'series'
                ? 'All Series'
                : activeTab === 'movies'
                  ? 'All Movies'
                  : activeTab === 'a2z'
                    ? `Alphabetical: ${activeLetter}`
                    : `Search Results for "${activeQuery}"`}
            </h2>
            <span className="font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
              {processedListItems.length} items · Page {pagination.currentPage}
            </span>
          </div>

          {viewMode === 'list' ? (
            <div className="kuro-content-auto grid grid-cols-1 gap-3 md:grid-cols-2">
              {processedListItems.map((item) => (
                <AnimeWorldMediaListRow
                  key={`${item.seriesId || item.movieId || item.title}`}
                  item={item}
                />
              ))}
            </div>
          ) : (
            <div className="kuro-content-auto grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
              {processedListItems.map((item) => (
                <AnimeWorldMediaCard
                  key={`${item.seriesId || item.movieId || item.title}`}
                  item={item}
                />
              ))}
            </div>
          )}

          {pagination.hasNext && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                disabled={loadingMore}
                onClick={handleLoadMoreAw}
                className="kuro-btn-primary inline-flex min-h-[44px] items-center gap-2 rounded-full px-6 py-2.5 text-sm font-semibold disabled:opacity-60"
              >
                {loadingMore ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Loading more...</span>
                  </>
                ) : (
                  <span>Load More Titles</span>
                )}
              </button>
            </div>
          )}

          <PaginationControls
            pagination={pagination}
            onPageChange={(nextPage) => updateRouteParams({ p: nextPage })}
          />
        </section>
      )}
    </div>
  );
};
