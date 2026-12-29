import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Film,
  Info,
  KeyRound,
  LogIn,
  Play,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { AnimeImage } from '@/src/components/AnimeImage';
import { MovieCard } from '@/src/components/MovieCard';
import { MovieSection } from '@/src/components/MovieSection';
import { useAuth } from '@/src/context/AuthContext';
import {
  MOVIE_LANGUAGE_FILTERS,
  MOVIE_SECTION_TITLES,
  TmdbClientError,
  discoverTmdbMovies,
  fetchTmdbGenres,
  fetchTmdbHomeCatalog,
  fetchTmdbSectionPage,
  getMovieWatchlistKey,
  getTmdbImageUrl,
  movieToWatchlistSummary,
  searchTmdbMovies,
} from '@/src/services/movieStreamingApi';
import {
  ADVANCED_SETTINGS_EVENT,
  getAdvancedSettings,
  type AdvancedSettingsState,
} from '@/src/services/advancedSettingsService';
import { filterKidsSafeMovies, isKidsRestrictedMovie } from '@/src/utils/kidsFilter';
import type {
  MovieDiscoverSort,
  MovieLanguageFilter,
  MovieSectionId,
  TmdbApiErrorCode,
  TmdbGenre,
  TmdbHomeCatalogResponse,
  TmdbMovie,
  TmdbMoviePageResponse,
} from '@/src/types/anime';

const VALID_LANG_SET = new Set<string>(MOVIE_LANGUAGE_FILTERS.map((f) => f.id));
const VALID_SECTION_SET = new Set<string>(Object.keys(MOVIE_SECTION_TITLES));

const SORT_OPTIONS: Array<{ id: MovieDiscoverSort; label: string }> = [
  { id: 'popular', label: 'Popular' },
  { id: 'top_rated', label: 'Top Rated' },
  { id: 'latest', label: 'Latest' },
];

interface CatalogErrorState {
  code: TmdbApiErrorCode;
  message: string;
}

function buildPageWindow(current: number, total: number): number[] {
  const safeTotal = Math.max(1, Math.min(500, total));
  const safeCurrent = Math.max(1, Math.min(safeTotal, current));
  const radius = 2;
  let start = Math.max(1, safeCurrent - radius);
  let end = Math.min(safeTotal, safeCurrent + radius);
  if (end - start < radius * 2) {
    start = Math.max(1, end - radius * 2);
    end = Math.min(safeTotal, start + radius * 2);
  }
  const pages: number[] = [];
  for (let p = start; p <= end; p++) pages.push(p);
  return pages;
}

const FeaturedMovieHero: React.FC<{ movie: TmdbMovie }> = ({ movie }) => {
  const { isInWatchlist, toggleWatchlist } = useAuth();
  const inWatchlist = isInWatchlist(getMovieWatchlistKey(movie.id));
  const backdropSrc =
    movie.backdrop_url ||
    getTmdbImageUrl(movie.backdrop_path, 'w1280') ||
    movie.poster_url ||
    undefined;

  const metaParts = [
    movie.release_year ? String(movie.release_year) : null,
    movie.language_label || null,
    movie.vote_average > 0 ? `★ ${movie.vote_average.toFixed(1)}` : null,
    movie.genre_names.length > 0 ? movie.genre_names.slice(0, 3).join(', ') : null,
  ].filter(Boolean);

  return (
    <section className="kuro-card-glass-rim relative overflow-hidden rounded-3xl sm:rounded-[30px] min-h-[260px] sm:min-h-[390px] flex items-end border border-white/[0.1]">
      <div className="absolute inset-0">
        <AnimeImage
          src={backdropSrc}
          alt={movie.title}
          variant="banner"
          priority
          className="h-full w-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black via-[#040409]/65 to-[#040409]/15" />
        <div className="absolute inset-0 bg-gradient-to-r from-black/92 via-[#040409]/50 to-transparent" />
        <div className="pointer-events-none absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-purple-600/20 blur-3xl" />
        <div className="pointer-events-none absolute -top-20 right-12 h-56 w-56 rounded-full bg-rose-600/18 blur-3xl" />
      </div>

      <div className="relative z-10 w-full max-w-2xl p-5 sm:p-9 space-y-2.5 sm:space-y-3.5">
        <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.18em] text-red-400">
          {movie.hindi_audio_verified
            ? 'Featured · Hindi Dubbed'
            : movie.original_language === 'hi'
              ? 'Featured · Hindi Cinema'
              : 'Featured Movie'}
        </p>

        <h2 className="font-display text-2xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-white leading-[1.08] text-balance line-clamp-2">
          {movie.title}
        </h2>

        {metaParts.length > 0 && (
          <p className="text-xs sm:text-sm font-medium text-slate-200/90 tabular-nums">
            {metaParts.join(' · ')}
          </p>
        )}

        {movie.overview && (
          <p className="hidden sm:block text-sm leading-relaxed text-slate-200/85 line-clamp-2 max-w-xl">
            {movie.overview}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <Link
            to={`/movie/watch/${movie.id}`}
            className="kuro-crimson-cta inline-flex min-h-[40px] sm:min-h-[44px] items-center gap-2 rounded-full px-5 sm:px-6 text-xs sm:text-sm font-bold whitespace-nowrap"
          >
            <span>Watch Now</span>
            <ChevronRight className="h-4 w-4" />
          </Link>

          <Link
            to={`/movie/${movie.id}`}
            className="inline-flex min-h-[40px] sm:min-h-[44px] items-center gap-1.5 rounded-full border border-white/25 bg-black/50 px-4 sm:px-5 text-xs sm:text-sm font-semibold text-white backdrop-blur-md transition hover:bg-white/15 whitespace-nowrap"
          >
            <Info className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            <span>Details</span>
          </Link>

          <button
            type="button"
            onClick={() => void toggleWatchlist(movieToWatchlistSummary(movie))}
            className="inline-flex min-h-[40px] sm:min-h-[44px] items-center gap-1.5 rounded-full border border-white/20 bg-black/45 px-3.5 sm:px-4 text-xs sm:text-sm font-semibold text-white backdrop-blur-md transition hover:bg-white/15 whitespace-nowrap"
          >
            {inWatchlist ? (
              <>
                <Check className="h-4 w-4 text-emerald-400" />
                <span className="hidden sm:inline">In Watchlist</span>
              </>
            ) : (
              <>
                <Bookmark className="h-4 w-4" />
                <span className="hidden sm:inline">My List</span>
              </>
            )}
          </button>
        </div>
      </div>
    </section>
  );
};

const CatalogPagination: React.FC<{
  page: number;
  totalPages: number;
  onPageChange: (nextPage: number) => void;
}> = ({ page, totalPages, onPageChange }) => {
  const safeTotal = Math.max(1, Math.min(500, totalPages));
  if (safeTotal <= 1) return null;
  const pages = buildPageWindow(page, safeTotal);

  return (
    <nav
      aria-label="Movie catalog pages"
      className="flex flex-wrap items-center justify-center gap-2 pt-4"
    >
      <button
        type="button"
        disabled={page <= 1}
        onClick={() => onPageChange(page - 1)}
        className="kuro-btn-glass inline-flex min-h-[40px] items-center gap-1 rounded-full px-3.5 text-xs font-semibold disabled:opacity-40"
      >
        <ChevronLeft className="h-4 w-4" />
        <span>Prev</span>
      </button>

      {pages[0] > 1 && (
        <>
          <button
            type="button"
            onClick={() => onPageChange(1)}
            className="kuro-btn-glass h-10 min-w-[40px] rounded-full px-3 text-xs font-semibold tabular-nums"
          >
            1
          </button>
          {pages[0] > 2 && (
            <span className="px-1 text-xs text-slate-500">…</span>
          )}
        </>
      )}

      {pages.map((p) => (
        <button
          key={p}
          type="button"
          onClick={() => onPageChange(p)}
          aria-current={p === page ? 'page' : undefined}
          className={`h-10 min-w-[40px] rounded-full px-3 text-xs font-semibold tabular-nums transition ${
            p === page ? 'kuro-btn-primary' : 'kuro-btn-glass'
          }`}
        >
          {p}
        </button>
      ))}

      {pages[pages.length - 1] < safeTotal && (
        <>
          {pages[pages.length - 1] < safeTotal - 1 && (
            <span className="px-1 text-xs text-slate-500">…</span>
          )}
          <button
            type="button"
            onClick={() => onPageChange(safeTotal)}
            className="kuro-btn-glass h-10 min-w-[40px] rounded-full px-3 text-xs font-semibold tabular-nums"
          >
            {safeTotal}
          </button>
        </>
      )}

      <button
        type="button"
        disabled={page >= safeTotal}
        onClick={() => onPageChange(page + 1)}
        className="kuro-btn-glass inline-flex min-h-[40px] items-center gap-1 rounded-full px-3.5 text-xs font-semibold disabled:opacity-40"
      >
        <span>Next</span>
        <ChevronRight className="h-4 w-4" />
      </button>
    </nav>
  );
};

export const MoviesPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, openAuthModal, isKidsProfile, history } = useAuth();
  const [advSettings, setAdvSettings] = useState<AdvancedSettingsState>(() =>
    getAdvancedSettings()
  );

  useEffect(() => {
    const sync = () => setAdvSettings(getAdvancedSettings());
    window.addEventListener(ADVANCED_SETTINGS_EVENT, sync);
    return () => window.removeEventListener(ADVANCED_SETTINGS_EVENT, sync);
  }, []);

  const rawQuery = (searchParams.get('q') || '').trim();
  const rawSection = (searchParams.get('section') || '').trim().toLowerCase();
  const activeSection: MovieSectionId | null = VALID_SECTION_SET.has(rawSection)
    ? (rawSection as MovieSectionId)
    : null;

  const rawLang = (searchParams.get('lang') || '').trim().toLowerCase();
  const explicitLang: MovieLanguageFilter | null = VALID_LANG_SET.has(rawLang)
    ? (rawLang as MovieLanguageFilter)
    : null;
  const activeLang: MovieLanguageFilter = explicitLang || 'hi';

  const rawSort = searchParams.get('sort');
  const activeSort: MovieDiscoverSort =
    rawSort === 'top_rated' || rawSort === 'latest' ? rawSort : 'popular';

  const rawGenre = Number(searchParams.get('genre') || 0);
  const activeGenreId = Number.isInteger(rawGenre) && rawGenre > 0 ? rawGenre : null;

  const rawPage = Number(searchParams.get('page') || 1);
  const activePage =
    Number.isFinite(rawPage) && rawPage >= 1 ? Math.min(500, Math.floor(rawPage)) : 1;

  const viewMode: 'search' | 'section' | 'discover' | 'home' = rawQuery
    ? 'search'
    : activeSection
      ? 'section'
      : activeLang !== 'hi' || activeGenreId !== null || activeSort !== 'popular'
        ? 'discover'
        : 'home';

  const [searchInput, setSearchInput] = useState(rawQuery);
  const [homeCatalog, setHomeCatalog] = useState<TmdbHomeCatalogResponse | null>(null);
  const [pageData, setPageData] = useState<TmdbMoviePageResponse | null>(null);
  const [genres, setGenres] = useState<TmdbGenre[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<CatalogErrorState | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const reqSeqRef = useRef(0);

  useEffect(() => {
    setSearchInput(rawQuery);
  }, [rawQuery]);

  const toErrorState = (err: unknown): CatalogErrorState => {
    if (err instanceof TmdbClientError) {
      return { code: err.code, message: err.message };
    }
    return {
      code: 'TMDB_UPSTREAM_ERROR',
      message:
        err instanceof Error ? err.message : 'Unable to load the movie catalog right now.',
    };
  };

  useEffect(() => {
    if (homeCatalog?.genres && homeCatalog.genres.length > 0) {
      setGenres(homeCatalog.genres);
      return;
    }
    if (genres.length > 0 || !user) return;
    let active = true;
    fetchTmdbGenres('en-US')
      .then((list) => {
        if (active && list.length > 0) setGenres(list);
      })
      .catch(() => {
        // Main catalog fetch renders any server/credential error state cleanly.
      });
    return () => {
      active = false;
    };
  }, [genres.length, homeCatalog?.genres, user]);

  useEffect(() => {
    const seq = ++reqSeqRef.current;
    setLoading(true);
    setError(null);

    const run = async () => {
      try {
        if (viewMode === 'home') {
          const catalog = await fetchTmdbHomeCatalog();
          if (reqSeqRef.current !== seq) return;
          setHomeCatalog(catalog);
          setPageData(null);
          if (catalog.genres.length > 0) setGenres(catalog.genres);
        } else if (viewMode === 'search') {
          const res = await searchTmdbMovies({
            query: rawQuery,
            lang: explicitLang,
            page: activePage,
          });
          if (reqSeqRef.current !== seq) return;
          setPageData(res);
        } else if (viewMode === 'section' && activeSection) {
          const res = await fetchTmdbSectionPage(activeSection, activePage);
          if (reqSeqRef.current !== seq) return;
          setPageData(res);
        } else {
          const res = await discoverTmdbMovies({
            lang: activeLang,
            sort: activeSort,
            genreId: activeGenreId,
            page: activePage,
          });
          if (reqSeqRef.current !== seq) return;
          setPageData(res);
        }
        setLoading(false);
      } catch (err) {
        if (reqSeqRef.current !== seq) return;
        setError(toErrorState(err));
        setLoading(false);
      }
    };

    void run();
  }, [
    activeGenreId,
    activeLang,
    activePage,
    activeSection,
    activeSort,
    explicitLang,
    rawQuery,
    reloadNonce,
    user?.uid,
    viewMode,
  ]);

  const watchedTitleSet = useMemo(
    () => new Set(history.map((h) => h.title.toLowerCase().trim()).filter(Boolean)),
    [history]
  );

  const preferredLangPriority = useMemo(() => {
    const langs = new Set<string>();
    const countryMap: Record<string, string[]> = {
      IN: ['hi', 'ta', 'te', 'ml', 'kn'],
      US: ['en'],
      GB: ['en'],
      JP: ['ja'],
      KR: ['ko'],
      CN: ['zh'],
    };
    const country = advSettings.content.preferredContentCountry;
    if (country && country !== 'all' && countryMap[country]) {
      countryMap[country].forEach((l) => langs.add(l));
    }
    const industryMap: Record<string, string[]> = {
      hollywood: ['en'],
      bollywood: ['hi'],
      'south-indian': ['ta', 'te', 'ml', 'kn'],
      korean: ['ko'],
      'anime-films': ['ja'],
      japanese: ['ja'],
    };
    (advSettings.content.preferredMovieIndustries || []).forEach((ind) => {
      (industryMap[ind] || []).forEach((l) => langs.add(l));
    });
    return langs;
  }, [advSettings.content.preferredContentCountry, advSettings.content.preferredMovieIndustries]);

  const filterAndRankMovies = useCallback(
    (items: TmdbMovie[]): TmdbMovie[] => {
      let next = filterKidsSafeMovies(items, isKidsProfile);
      if (advSettings.behavior.hideUnavailableContent) {
        next = next.filter((m) => Boolean(m.poster_url || m.poster_path));
      }
      if (advSettings.behavior.hideWatchedContent && watchedTitleSet.size > 0) {
        next = next.filter((m) => !watchedTitleSet.has(m.title.toLowerCase().trim()));
      }
      const regionalMode = advSettings.locale.regionalContentFilter;
      const hasExplicitIndustries = (advSettings.content.preferredMovieIndustries || []).length > 0;
      const matchesPreferred = (m: TmdbMovie) =>
        preferredLangPriority.has((m.original_language || '').toLowerCase()) ||
        (preferredLangPriority.has('hi') && Boolean(m.hindi_audio_verified));

      if (preferredLangPriority.size > 0 && (regionalMode !== 'global' || hasExplicitIndustries)) {
        if (regionalMode === 'strict') {
          const strictMatches = next.filter(matchesPreferred);
          if (strictMatches.length > 0) {
            next = strictMatches;
          }
        } else {
          next = [...next].sort((a, b) => (matchesPreferred(b) ? 1 : 0) - (matchesPreferred(a) ? 1 : 0));
        }
      }
      return next;
    },
    [
      isKidsProfile,
      advSettings.behavior.hideUnavailableContent,
      advSettings.behavior.hideWatchedContent,
      advSettings.locale.regionalContentFilter,
      advSettings.content.preferredMovieIndustries,
      watchedTitleSet,
      preferredLangPriority,
    ]
  );

  const safeFeatured = useMemo(() => {
    if (!homeCatalog?.featured) return null;
    if (isKidsProfile && isKidsRestrictedMovie(homeCatalog.featured)) {
      const safeSections = homeCatalog.sections.flatMap((s) => filterAndRankMovies(s.items));
      return safeSections[0] || null;
    }
    return homeCatalog.featured;
  }, [homeCatalog, isKidsProfile, filterAndRankMovies]);

  const safeSections = useMemo(() => {
    if (!homeCatalog?.sections) return [];
    const mapped = homeCatalog.sections
      .map((section) => ({
        ...section,
        items: filterAndRankMovies(section.items),
      }))
      .filter((section) => section.items.length > 0);
    if (preferredLangPriority.size === 0) return mapped;
    return [...mapped].sort((a, b) => {
      const score = (sec: typeof a) => {
        const id = sec.id.toLowerCase();
        let s = 0;
        if (preferredLangPriority.has('hi') && id.includes('hindi')) s += 2;
        if (preferredLangPriority.has('en') && id.includes('hollywood')) s += 2;
        if (preferredLangPriority.has('ja') && id.includes('anime')) s += 2;
        if (preferredLangPriority.has('ko') && id.includes('korean')) s += 2;
        if (
          (preferredLangPriority.has('ta') || preferredLangPriority.has('te')) &&
          id.includes('south')
        ) {
          s += 2;
        }
        return s;
      };
      return score(b) - score(a);
    });
  }, [homeCatalog, filterAndRankMovies, preferredLangPriority]);

  const safePageResults = useMemo(
    () => filterAndRankMovies(pageData?.results || []),
    [pageData?.results, filterAndRankMovies]
  );

  const activeLanguageLabel = useMemo(
    () => MOVIE_LANGUAGE_FILTERS.find((l) => l.id === activeLang)?.label || 'Hindi',
    [activeLang]
  );

  const handleSelectLanguage = useCallback(
    (lang: MovieLanguageFilter) => {
      const next = new URLSearchParams();
      if (rawQuery) {
        next.set('q', rawQuery);
        next.set('lang', lang);
      } else if (lang !== 'hi') {
        next.set('lang', lang);
      }
      setSearchParams(next);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [rawQuery, setSearchParams]
  );

  const handleClearSearchLanguage = useCallback(() => {
    const next = new URLSearchParams();
    if (rawQuery) next.set('q', rawQuery);
    setSearchParams(next);
  }, [rawQuery, setSearchParams]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchInput.trim();
    const next = new URLSearchParams();
    if (trimmed) {
      next.set('q', trimmed);
    } else if (activeLang !== 'hi') {
      next.set('lang', activeLang);
    }
    setSearchParams(next);
  };

  const handleClearSearch = () => {
    setSearchInput('');
    const next = new URLSearchParams();
    if (activeLang !== 'hi') next.set('lang', activeLang);
    setSearchParams(next);
  };

  const handleSortChange = (sort: MovieDiscoverSort) => {
    const next = new URLSearchParams(searchParams);
    next.set('lang', activeLang);
    next.set('sort', sort);
    next.delete('section');
    next.delete('q');
    next.delete('page');
    setSearchParams(next);
  };

  const handleGenreChange = (genreValue: string) => {
    const next = new URLSearchParams(searchParams);
    next.set('lang', activeLang);
    if (genreValue) next.set('genre', genreValue);
    else next.delete('genre');
    next.delete('section');
    next.delete('q');
    next.delete('page');
    setSearchParams(next);
  };

  const handlePageChange = (nextPage: number) => {
    const next = new URLSearchParams(searchParams);
    if (nextPage <= 1) next.delete('page');
    else next.set('page', String(nextPage));
    setSearchParams(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleResetToHindiHome = () => {
    setSearchInput('');
    setSearchParams(new URLSearchParams());
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const renderGridSkeleton = () => (
    <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 sm:gap-4">
      {Array.from({ length: 15 }).map((_, i) => (
        <div key={i} className="space-y-2.5">
          <div className="kuro-skeleton aspect-[2/3] w-full rounded-3xl border border-slate-200/80 dark:border-white/[0.08]" />
          <div className="kuro-skeleton h-4 w-4/5 rounded-full" />
          <div className="kuro-skeleton h-3 w-1/2 rounded-full" />
        </div>
      ))}
    </div>
  );

  const renderErrorState = (errState: CatalogErrorState) => {
    if (errState.code === 'AUTH_REQUIRED') {
      return (
        <section className="kuro-liquid-glass mx-auto max-w-xl rounded-[28px] p-8 sm:p-10 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-violet-500/35 bg-violet-500/15 text-violet-600 dark:text-violet-300">
            <LogIn className="h-5 w-5" />
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
            Sign in to browse movies
          </h2>
          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            Sign in with your CINEFLIX account to explore the Hindi-first movie catalog, save titles to your watchlist, and watch on IMDbPlay.
          </p>
          <div className="pt-1">
            <button
              type="button"
              onClick={openAuthModal}
              className="kuro-btn-primary inline-flex min-h-[44px] items-center gap-2 rounded-full px-6 text-sm font-semibold"
            >
              <LogIn className="h-4 w-4" />
              <span>Sign In</span>
            </button>
          </div>
        </section>
      );
    }

    if (errState.code === 'TMDB_CREDENTIALS_MISSING') {
      return (
        <section className="kuro-liquid-glass mx-auto max-w-2xl rounded-[28px] p-8 sm:p-10 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-400/35 bg-amber-400/15 text-amber-500 dark:text-amber-300">
            <KeyRound className="h-5 w-5" />
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
            Movie catalog configuration required
          </h2>
          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {errState.message}
          </p>
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setReloadNonce((n) => n + 1)}
              className="kuro-btn-glass inline-flex min-h-[42px] items-center gap-2 rounded-full px-5 text-sm font-semibold"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Retry</span>
            </button>
          </div>
        </section>
      );
    }

    return (
      <section className="kuro-liquid-glass mx-auto max-w-xl rounded-[28px] p-8 sm:p-10 text-center space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-rose-400/35 bg-rose-500/15 text-rose-500 dark:text-rose-300">
          <AlertCircle className="h-5 w-5" />
        </div>
        <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
          Unable to load movies
        </h2>
        <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          {errState.message}
        </p>
        <div className="pt-1">
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            className="kuro-btn-primary inline-flex min-h-[42px] items-center gap-2 rounded-full px-6 text-sm font-semibold"
          >
            <RefreshCw className="h-4 w-4" />
            <span>Try Again</span>
          </button>
        </div>
      </section>
    );
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-4 pb-28 sm:px-6 sm:py-8 md:pb-12">
      {/* Header & Bilingual Movie Search */}
      <header className="space-y-4">
        <div className="flex flex-col gap-3.5 md:flex-row md:items-end md:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-500/15 text-red-500 ring-1 ring-red-500/30">
                <Film className="h-5 w-5 shrink-0" />
              </span>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                Movies
              </h1>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              Hindi cinema first — Bollywood, verified Hindi-dubbed, South Indian &amp; Hollywood hits.
            </p>
          </div>

          <form
            onSubmit={handleSearchSubmit}
            role="search"
            className="flex w-full items-center gap-2 md:max-w-md"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search movies (English, हिंदी, Hinglish)..."
                aria-label="Search movies"
                className="kuro-liquid-input h-11 w-full rounded-full pl-10 pr-9 text-sm text-slate-900 placeholder:text-slate-500 dark:text-white dark:placeholder:text-slate-400 focus:outline-none"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={handleClearSearch}
                  aria-label="Clear movie search"
                  className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-slate-500 hover:bg-black/10 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <button
              type="submit"
              className="kuro-crimson-cta inline-flex h-11 shrink-0 items-center justify-center rounded-full px-5 text-xs sm:text-sm font-bold whitespace-nowrap"
            >
              Search
            </button>
          </form>
        </div>

        {/* 9-Language Filter Pills (Crimson active pill matching reference) */}
        <div
          role="tablist"
          aria-label="Filter movies by language"
          className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1"
        >
          {viewMode === 'search' && (
            <button
              type="button"
              role="tab"
              aria-selected={explicitLang === null}
              onClick={handleClearSearchLanguage}
              className={`min-h-[38px] shrink-0 rounded-full px-4 text-xs sm:text-sm font-semibold transition whitespace-nowrap ${
                explicitLang === null ? 'kuro-crimson-pill' : 'kuro-glass-chip-dark hover:border-white/25'
              }`}
            >
              All
            </button>
          )}
          {MOVIE_LANGUAGE_FILTERS.map((lang) => {
            const isSelected =
              viewMode === 'search'
                ? explicitLang === lang.id
                : viewMode !== 'section' && activeLang === lang.id;
            return (
              <button
                key={lang.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => handleSelectLanguage(lang.id)}
                className={`min-h-[38px] shrink-0 rounded-full px-4 text-xs sm:text-sm font-semibold transition whitespace-nowrap ${
                  isSelected ? 'kuro-crimson-pill' : 'kuro-glass-chip-dark hover:border-white/25'
                }`}
              >
                {lang.label}
              </button>
            );
          })}
        </div>

        {/* Quick Genre Pills matching reference category strip */}
        {genres.length > 0 && viewMode !== 'search' && (
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
            <button
              type="button"
              onClick={() => handleGenreChange('')}
              className={`min-h-[34px] shrink-0 rounded-full px-3.5 text-xs font-semibold transition whitespace-nowrap ${
                activeGenreId === null ? 'kuro-crimson-pill' : 'kuro-glass-chip-dark hover:border-white/25'
              }`}
            >
              All Genres
            </button>
            {genres.slice(0, 10).map((g) => {
              const selected = activeGenreId === g.id;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => handleGenreChange(selected ? '' : String(g.id))}
                  className={`min-h-[34px] shrink-0 rounded-full px-3.5 text-xs font-semibold transition whitespace-nowrap ${
                    selected ? 'kuro-crimson-pill' : 'kuro-glass-chip-dark hover:border-white/25'
                  }`}
                >
                  {g.name}
                </button>
              );
            })}
          </div>
        )}
      </header>

      {/* Main Content */}
      {error ? (
        renderErrorState(error)
      ) : viewMode === 'home' ? (
        loading && !homeCatalog ? (
          <div className="space-y-9">
            <div className="kuro-skeleton min-h-[340px] sm:min-h-[430px] w-full rounded-[28px] sm:rounded-[32px] border border-slate-200/80 dark:border-white/[0.08]" />
            {(Object.keys(MOVIE_SECTION_TITLES) as MovieSectionId[])
              .slice(0, 4)
              .map((sectionId) => (
                <MovieSection
                  key={sectionId}
                  title={MOVIE_SECTION_TITLES[sectionId]}
                  items={[]}
                  loading
                />
              ))}
          </div>
        ) : homeCatalog ? (
          <div className="space-y-10">
            {safeFeatured && (
              <FeaturedMovieHero movie={safeFeatured} />
            )}

            {safeSections.map((section, idx) => (
              <MovieSection
                key={section.id}
                title={section.title}
                subtitle={section.subtitle}
                items={section.items}
                viewAllTo={`/movie?section=${encodeURIComponent(section.id)}`}
                verifiedDubOnly={section.verified_dub_only}
                priorityFirstItems={idx < 2}
              />
            ))}
          </div>
        ) : null
      ) : viewMode === 'section' && activeSection ? (
        <section className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-2">
              <button
                type="button"
                onClick={handleResetToHindiHome}
                className="kuro-btn-glass inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>All Movie Sections</span>
              </button>
              <div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                  {pageData?.section_title || MOVIE_SECTION_TITLES[activeSection]}
                </h2>
                {pageData?.section_subtitle && (
                  <p className="mt-0.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                    {pageData.section_subtitle}
                  </p>
                )}
              </div>
            </div>
            {pageData && (
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                Page {pageData.page} of {pageData.total_pages}
              </p>
            )}
          </div>

          {loading ? (
            renderGridSkeleton()
          ) : !pageData || safePageResults.length === 0 ? (
            <div className="kuro-liquid-glass rounded-3xl p-10 text-center space-y-2">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                {pageData?.verified_dub_only
                  ? 'No titles with verified Hindi audio metadata on TMDB were found on this page.'
                  : 'No movies available on this page.'}
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 sm:gap-4">
                {safePageResults.map((movie, idx) => (
                  <MovieCard key={movie.id} movie={movie} priorityImage={idx < 5} />
                ))}
              </div>
              <CatalogPagination
                page={pageData.page}
                totalPages={pageData.total_pages}
                onPageChange={handlePageChange}
              />
            </>
          )}
        </section>
      ) : viewMode === 'search' ? (
        <section className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-2">
              <button
                type="button"
                onClick={handleResetToHindiHome}
                className="kuro-btn-glass inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back to Movies</span>
              </button>
              <div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                  Results for &ldquo;{rawQuery}&rdquo;
                </h2>
                <p className="mt-0.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                  {explicitLang
                    ? `Filtered to ${activeLanguageLabel}`
                    : 'Hindi titles prioritized first across English, Hindi, and regional releases'}
                </p>
              </div>
            </div>
            {pageData && !loading && (
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                {pageData.total_results.toLocaleString()} matches
              </p>
            )}
          </div>

          {loading ? (
            renderGridSkeleton()
          ) : !pageData || safePageResults.length === 0 ? (
            <div className="kuro-liquid-glass rounded-3xl p-10 text-center space-y-3">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No movies matched &ldquo;{rawQuery}&rdquo;
                {explicitLang ? ` in ${activeLanguageLabel}` : ''}.
              </p>
              {explicitLang && (
                <button
                  type="button"
                  onClick={handleClearSearchLanguage}
                  className="kuro-btn-glass inline-flex min-h-[40px] items-center rounded-full px-4 text-xs font-semibold"
                >
                  Search across all languages
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 sm:gap-5">
                {safePageResults.map((movie, idx) => (
                  <MovieCard
                    key={movie.id}
                    movie={movie}
                    priorityImage={idx < 5}
                    showOverview
                  />
                ))}
              </div>
              <CatalogPagination
                page={pageData.page}
                totalPages={pageData.total_pages}
                onPageChange={handlePageChange}
              />
            </>
          )}
        </section>
      ) : (
        /* Language Discover Grid */
        <section className="space-y-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                {activeLang === 'other'
                  ? 'Other Languages'
                  : `${activeLanguageLabel} Movies`}
              </h2>
              <p className="mt-0.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                Browse by popularity, rating, latest release, or genre.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="kuro-segment-track flex items-center gap-1 rounded-full p-1">
                {SORT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSortChange(opt.id)}
                    className={`min-h-[34px] rounded-full px-3.5 text-xs font-semibold transition whitespace-nowrap ${
                      activeSort === opt.id
                        ? 'kuro-segment-active'
                        : 'kuro-segment-idle'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {genres.length > 0 && (
                <select
                  value={activeGenreId ? String(activeGenreId) : ''}
                  onChange={(e) => handleGenreChange(e.target.value)}
                  aria-label="Filter by genre"
                  className="kuro-liquid-input h-[42px] rounded-full px-4 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none"
                >
                  <option value="">All Genres</option>
                  {genres.map((g) => (
                    <option key={g.id} value={String(g.id)}>
                      {g.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {loading ? (
            renderGridSkeleton()
          ) : !pageData || safePageResults.length === 0 ? (
            <div className="kuro-liquid-glass rounded-3xl p-10 text-center space-y-3">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No movies found for this filter combination.
              </p>
              {activeGenreId && (
                <button
                  type="button"
                  onClick={() => handleGenreChange('')}
                  className="kuro-btn-glass inline-flex min-h-[40px] items-center rounded-full px-4 text-xs font-semibold"
                >
                  Clear genre filter
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 sm:gap-4">
                {safePageResults.map((movie, idx) => (
                  <MovieCard key={movie.id} movie={movie} priorityImage={idx < 5} />
                ))}
              </div>
              <CatalogPagination
                page={pageData.page}
                totalPages={pageData.total_pages}
                onPageChange={handlePageChange}
              />
            </>
          )}
        </section>
      )}
    </div>
  );
};
