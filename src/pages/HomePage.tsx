import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Film,
  Flame,
  Heart,
  Info,
  Play,
  RotateCcw,
  Sparkles,
  TrendingUp,
  Tv,
} from 'lucide-react';
import { AnimeImage } from '@/src/components/AnimeImage';
import {
  AnimeWorldEpisodeCard,
  AnimeWorldMediaCard,
} from '@/src/components/AnimeWorldCatalogView';
import { FeaturedCharactersSection } from '@/src/components/FeaturedCharactersSection';
import { useAuth } from '@/src/context/AuthContext';
import {
  buildAnimeWorldProxyImageUrl,
  fetchAnimeWorldHome,
  fetchAnimeWorldLatestEpisodes,
  fetchAnimeWorldSeries,
  peekAnimeWorldHomeSnapshot,
  type AnimeWorldFeaturedEpisode,
} from '@/src/services/animeWorldApi';
import type { AnimeWorldItem } from '@/src/types/anime';

const AnimeWorldHeroSpotlight: React.FC<{
  items: AnimeWorldItem[];
  loading: boolean;
}> = ({ items, loading }) => {
  const featured = items.slice(0, 6);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    setIndex(0);
  }, [items.length]);

  useEffect(() => {
    if (featured.length <= 1) return;
    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % featured.length);
    }, 8000);
    return () => window.clearInterval(timer);
  }, [featured.length]);

  if (featured.length === 0) {
    if (!loading) return null;
    return (
      <section className="relative h-[460px] w-full bg-slate-100 dark:bg-[#05050a] sm:h-[540px] lg:h-[620px] xl:h-[660px]">
        <div className="kuro-skeleton h-full w-full" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-[var(--theme-bg,#020205)] to-transparent" />
      </section>
    );
  }

  const current = featured[index % featured.length];
  const watchTarget = current.seriesId
    ? `/animeworld-india/series/${encodeURIComponent(current.seriesId)}`
    : current.movieId
      ? `/animeworld-india/watch/movie/${encodeURIComponent(current.movieId)}`
      : '/anime';

  const metaLine = [
    current.seriesId ? 'Anime Series' : 'Anime Movie',
    current.year,
    current.rating ? `★ ${current.rating}` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <section
      aria-label="Featured Anime Spotlight"
      className="relative w-full overflow-hidden bg-[#020205]"
    >
      <div className="relative h-[460px] w-full sm:h-[540px] lg:h-[620px] xl:h-[660px]">
        <AnimeImage
          key={`${current.seriesId || current.movieId || current.title}-${index}`}
          src={current.image}
          fallbackSrc={buildAnimeWorldProxyImageUrl(current.image, current.proxyImage)}
          alt={current.title}
          variant="banner"
          priority
          className="h-full w-full scale-[1.02] object-cover object-center transition-opacity duration-700"
        />

        {/* Cinema-grade multi-directional dark vignettes */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[var(--theme-bg,#020205)] via-[#020205]/58 to-[#020205]/20" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#020205]/95 via-[#020205]/55 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#020205]/65 to-transparent" />
        <div className="pointer-events-none absolute -bottom-24 left-6 h-72 w-72 rounded-full bg-violet-600/20 blur-3xl" />
        <div className="pointer-events-none absolute top-10 right-16 h-64 w-64 rounded-full bg-pink-500/12 blur-3xl" />

        {/* Aligned content stage */}
        <div className="absolute inset-0 flex items-end pb-12 pt-16 sm:pb-16 lg:pb-20">
          <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 sm:px-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-200/90 tabular-nums">
                <span className="inline-flex items-center gap-1.5 font-semibold text-violet-300">
                  <Sparkles className="h-3.5 w-3.5 text-pink-400" />
                  <span>#{index + 1} Featured Spotlight</span>
                </span>
                {metaLine && (
                  <>
                    <span aria-hidden="true" className="text-white/35">·</span>
                    <span className="text-slate-300">{metaLine}</span>
                  </>
                )}
              </div>

              <h1 className="font-display mt-3 text-3xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-[52px] leading-[1.06] text-balance drop-shadow-[0_6px_28px_rgba(0,0,0,0.85)] line-clamp-2">
                {current.title}
              </h1>

              <p className="mt-3 max-w-xl text-xs sm:text-sm md:text-[15px] leading-relaxed text-slate-200/90 drop-shadow-[0_2px_10px_rgba(0,0,0,0.75)]">
                Stream episodes and movies with Hindi dubbed, English dubbed, and Japanese subbed audio support.
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Link
                  to={watchTarget}
                  className="kuro-btn-primary inline-flex min-h-[44px] items-center gap-2 rounded-full px-6 py-2.5 text-sm font-semibold whitespace-nowrap shrink-0"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>{current.seriesId ? 'Play Now' : 'Watch Movie'}</span>
                </Link>
                <Link
                  to={current.seriesId ? watchTarget : '/anime'}
                  className="kuro-btn-glass inline-flex min-h-[44px] items-center gap-2 rounded-full px-5 py-2.5 text-sm font-medium whitespace-nowrap shrink-0"
                >
                  <Info className="h-4 w-4 text-violet-600 dark:text-violet-300" />
                  <span>{current.seriesId ? 'Details' : 'Explore Catalog'}</span>
                </Link>
              </div>
            </div>

            {featured.length > 1 && (
              <div className="flex items-center justify-between gap-3 sm:justify-end lg:pb-1">
                <span className="font-mono text-[11px] font-semibold tracking-wider text-slate-300/80 tabular-nums lg:hidden">
                  {String(index + 1).padStart(2, '0')} / {String(featured.length).padStart(2, '0')}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIndex((prev) => (prev - 1 + featured.length) % featured.length)}
                    aria-label="Previous featured title"
                    className="kuro-btn-glass flex h-9 w-9 items-center justify-center rounded-full"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <div className="kuro-liquid-pill flex items-center gap-1.5 rounded-full px-3 py-2">
                    {featured.map((item, i) => (
                      <button
                        key={`${item.seriesId || item.movieId || item.title}-${i}`}
                        type="button"
                        onClick={() => setIndex(i)}
                        aria-label={`Show featured title ${i + 1}`}
                        className={`h-1.5 rounded-full transition-all duration-200 ${
                          i === index
                            ? 'w-6 bg-gradient-to-r from-violet-400 to-pink-400 shadow-[0_0_10px_rgba(168,85,247,0.75)]'
                            : 'w-1.5 bg-white/30 hover:bg-white/55'
                        }`}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setIndex((prev) => (prev + 1) % featured.length)}
                    aria-label="Next featured title"
                    className="kuro-btn-glass flex h-9 w-9 items-center justify-center rounded-full"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};

interface AnimeWorldSectionGridProps {
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  items: AnimeWorldItem[];
  loading: boolean;
  viewAllTo: string;
  viewAllLabel?: string;
  layout?: 'carousel' | 'grid';
  badgeResolver?: (item: AnimeWorldItem, index: number) => string | undefined;
}

const AnimeWorldSectionGrid: React.FC<AnimeWorldSectionGridProps> = ({
  title,
  subtitle,
  icon: Icon,
  items,
  loading,
  viewAllTo,
  viewAllLabel = 'View all',
  layout = 'carousel',
  badgeResolver,
}) => {
  const scrollerRef = React.useRef<HTMLDivElement>(null);

  const scrollRail = (direction: 'left' | 'right') => {
    const el = scrollerRef.current;
    if (!el) return;
    const distance = Math.max(320, el.clientWidth * 0.8);
    el.scrollBy({
      left: direction === 'left' ? -distance : distance,
      behavior: 'smooth',
    });
  };

  return (
    <section className="kuro-content-auto space-y-5">
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <Icon className="h-5 w-5 shrink-0 text-violet-600 dark:text-violet-400" />
            <h2 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-2xl text-balance">{title}</h2>
          </div>
          <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400">{subtitle}</p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {layout === 'carousel' && !loading && items.length > 0 && (
            <div className="hidden md:flex items-center gap-1.5 mr-1">
              <button
                type="button"
                onClick={() => scrollRail('left')}
                aria-label={`Scroll ${title} left`}
                className="kuro-btn-glass flex h-9 w-9 items-center justify-center rounded-full"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollRail('right')}
                aria-label={`Scroll ${title} right`}
                className="kuro-btn-glass flex h-9 w-9 items-center justify-center rounded-full"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}

          <Link
            to={viewAllTo}
            className="kuro-btn-glass inline-flex min-h-[38px] items-center gap-1 rounded-full px-4 py-1.5 text-xs font-semibold text-violet-700 dark:text-violet-200 whitespace-nowrap shrink-0"
          >
            <span>{viewAllLabel}</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {loading ? (
        layout === 'carousel' ? (
          <div className="flex gap-3.5 sm:gap-4 overflow-x-auto no-scrollbar pb-2">
            {Array.from({ length: 7 }).map((_, i) => (
              <div
                key={i}
                className="w-[148px] sm:w-[172px] md:w-[186px] lg:w-[198px] shrink-0 space-y-2.5"
              >
                <div className="kuro-skeleton aspect-[2/3] w-full rounded-2xl" />
                <div className="kuro-skeleton h-3.5 w-4/5 rounded-full" />
                <div className="kuro-skeleton h-3 w-1/2 rounded-full" />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {Array.from({ length: 12 }).map((_, i) => (
              <div key={i} className="space-y-2.5">
                <div className="kuro-skeleton aspect-[2/3] w-full rounded-2xl" />
                <div className="kuro-skeleton h-3.5 w-4/5 rounded-full" />
                <div className="kuro-skeleton h-3 w-1/2 rounded-full" />
              </div>
            ))}
          </div>
        )
      ) : items.length === 0 ? (
        <div className="kuro-liquid-glass rounded-3xl p-8 text-center text-sm text-slate-600 dark:text-slate-400">
          No content returned in this section right now.
        </div>
      ) : layout === 'carousel' ? (
        <div
          ref={scrollerRef}
          className="flex gap-3.5 sm:gap-4 overflow-x-auto snap-x snap-mandatory scroll-smooth no-scrollbar pb-2"
        >
          {items.map((item, idx) => (
            <div
              key={`${item.seriesId || item.movieId || item.title}-${idx}`}
              className="w-[148px] sm:w-[172px] md:w-[186px] lg:w-[198px] shrink-0 snap-start"
            >
              <AnimeWorldMediaCard
                item={item}
                badgeText={badgeResolver ? badgeResolver(item, idx) : undefined}
              />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {items.map((item, idx) => (
            <AnimeWorldMediaCard
              key={`${item.seriesId || item.movieId || item.title}-${idx}`}
              item={item}
              badgeText={badgeResolver ? badgeResolver(item, idx) : undefined}
            />
          ))}
        </div>
      )}
    </section>
  );
};

function getAnimeWorldItemKey(item: AnimeWorldItem): string {
  if (item.seriesId) return `series:${item.seriesId}`;
  if (item.movieId) return `movie:${item.movieId}`;
  return `title:${item.title.toLowerCase().trim()}`;
}

function rankPopularAnimeWorldItems(
  latestSeries: AnimeWorldItem[],
  latestMovies: AnimeWorldItem[],
  seriesCatalog: AnimeWorldItem[]
): AnimeWorldItem[] {
  const homeIndexMap = new Map<string, number>();
  [...latestSeries, ...latestMovies].forEach((item, idx) => {
    const key = getAnimeWorldItemKey(item);
    if (!homeIndexMap.has(key)) homeIndexMap.set(key, idx);
  });

  const uniqueMap = new Map<string, AnimeWorldItem>();
  for (const item of [...latestSeries, ...seriesCatalog, ...latestMovies]) {
    const key = getAnimeWorldItemKey(item);
    if (!uniqueMap.has(key)) {
      uniqueMap.set(key, item);
    }
  }

  const scoreItem = (item: AnimeWorldItem): number => {
    const key = getAnimeWorldItemKey(item);
    const parsedRating = item.rating ? Number.parseFloat(item.rating) : 0;
    const ratingScore = Number.isFinite(parsedRating) ? parsedRating * 10 : 0;

    const homePos = homeIndexMap.get(key);
    const trendingBoost = homePos !== undefined ? Math.max(8, 36 - homePos * 2) : 0;

    const parsedYear = item.year ? Number.parseInt(item.year, 10) : 0;
    const recencyBoost =
      Number.isFinite(parsedYear) && parsedYear >= 2020
        ? Math.min(12, (parsedYear - 2019) * 2)
        : 0;

    const seriesBoost = item.seriesId ? 4 : 0;
    return ratingScore + trendingBoost + recencyBoost + seriesBoost;
  };

  return Array.from(uniqueMap.values()).sort((a, b) => scoreItem(b) - scoreItem(a));
}

export const HomePage: React.FC = () => {
  const { history, favorites, watchlist, preferences } = useAuth();
  const episodesScrollerRef = React.useRef<HTMLDivElement>(null);

  const [initialAwSnapshot] = useState(() => peekAnimeWorldHomeSnapshot());

  const [awLoading, setAwLoading] = useState(() => !initialAwSnapshot.home);
  const [awError, setAwError] = useState<string | null>(null);
  const [awLatestSeries, setAwLatestSeries] = useState<AnimeWorldItem[]>(
    () => initialAwSnapshot.home?.latest_series || []
  );
  const [awSeriesCatalog, setAwSeriesCatalog] = useState<AnimeWorldItem[]>(
    () => initialAwSnapshot.seriesPage1?.series || []
  );
  const [awLatestMovies, setAwLatestMovies] = useState<AnimeWorldItem[]>(
    () => initialAwSnapshot.home?.latest_movies || []
  );
  const [awEpisodes, setAwEpisodes] = useState<AnimeWorldFeaturedEpisode[]>([]);
  const [awEpisodesLoading, setAwEpisodesLoading] = useState(false);

  const scrollEpisodesRail = (direction: 'left' | 'right') => {
    const el = episodesScrollerRef.current;
    if (!el) return;
    const distance = Math.max(320, el.clientWidth * 0.8);
    el.scrollBy({
      left: direction === 'left' ? -distance : distance,
      behavior: 'smooth',
    });
  };

  const loadAnimeWorldContent = useCallback(async (isStillActive?: () => boolean) => {
    const snap = peekAnimeWorldHomeSnapshot();
    if (!snap.home) {
      setAwLoading(true);
    }
    setAwError(null);
    try {
      const seriesPage2Promise = fetchAnimeWorldSeries(2).catch(() => null);
      const [homeSettled, seriesPage1Settled] = await Promise.allSettled([
        fetchAnimeWorldHome(),
        fetchAnimeWorldSeries(1),
      ]);
      if (isStillActive && !isStillActive()) return;

      const homeRes = homeSettled.status === 'fulfilled' ? homeSettled.value : null;
      const seriesPage1Res = seriesPage1Settled.status === 'fulfilled' ? seriesPage1Settled.value : null;
      if (!homeRes && !seriesPage1Res) {
        throw homeSettled.status === 'rejected'
          ? homeSettled.reason
          : new Error('Unable to load AnimeWorld India catalog.');
      }

      const latestSeries = homeRes?.latest_series || [];
      const latestMovies = homeRes?.latest_movies || [];

      const page1Catalog: AnimeWorldItem[] = [];
      const seenSeries = new Set<string>();
      for (const s of seriesPage1Res?.series || []) {
        const key = getAnimeWorldItemKey(s);
        if (!seenSeries.has(key)) {
          seenSeries.add(key);
          page1Catalog.push(s);
        }
      }

      setAwLatestSeries(latestSeries);
      setAwLatestMovies(latestMovies);
      setAwSeriesCatalog(page1Catalog);
      setAwLoading(false);

      seriesPage2Promise.then((seriesPage2Res) => {
        if (isStillActive && !isStillActive()) return;
        const page2List = seriesPage2Res?.series || [];
        if (page2List.length === 0) return;
        setAwSeriesCatalog((prev) => {
          const seen = new Set(prev.map(getAnimeWorldItemKey));
          const merged = [...prev];
          for (const item of page2List) {
            const key = getAnimeWorldItemKey(item);
            if (!seen.has(key)) {
              seen.add(key);
              merged.push(item);
            }
          }
          return merged;
        });
      });

      const ranked = rankPopularAnimeWorldItems(latestSeries, latestMovies, page1Catalog);
      const episodeSourceSeries = ranked.filter((x) => Boolean(x.seriesId)).slice(0, 3);
      const fallbackSourceSeries =
        episodeSourceSeries.length > 0
          ? episodeSourceSeries
          : latestSeries.length > 0
            ? latestSeries
            : page1Catalog;

      if (fallbackSourceSeries.length > 0) {
        setAwEpisodesLoading(true);
        fetchAnimeWorldLatestEpisodes(fallbackSourceSeries, 3, 8)
          .then((eps) => {
            if (!isStillActive || isStillActive()) {
              setAwEpisodes(eps);
            }
          })
          .catch(() => {
            if (!isStillActive || isStillActive()) {
              setAwEpisodes([]);
            }
          })
          .finally(() => {
            if (!isStillActive || isStillActive()) {
              setAwEpisodesLoading(false);
            }
          });
      } else {
        setAwEpisodes([]);
      }
    } catch (err) {
      if (isStillActive && !isStillActive()) return;
      setAwError(
        err instanceof Error ? err.message : 'Unable to load AnimeWorld India catalog.'
      );
      setAwLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const checkActive = () => active;

    loadAnimeWorldContent(checkActive);

    return () => {
      active = false;
    };
  }, [loadAnimeWorldContent]);

  const awRankedPopular = useMemo(
    () => rankPopularAnimeWorldItems(awLatestSeries, awLatestMovies, awSeriesCatalog),
    [awLatestSeries, awLatestMovies, awSeriesCatalog]
  );

  const awTrendingItems = useMemo(() => {
    const merged: AnimeWorldItem[] = [];
    const seen = new Set<string>();
    for (const item of [...awLatestSeries, ...awLatestMovies]) {
      const k = getAnimeWorldItemKey(item);
      if (seen.has(k)) continue;
      seen.add(k);
      merged.push(item);
      if (merged.length >= 6) break;
    }
    return merged;
  }, [awLatestSeries, awLatestMovies]);

  const awPopularItems = useMemo(() => awRankedPopular.slice(0, 12), [awRankedPopular]);

  const awPopularKeys = useMemo(
    () => new Set(awPopularItems.map(getAnimeWorldItemKey)),
    [awPopularItems]
  );

  // Genuine personalized "Recommended For You" ranking built from live catalog + user profile/history
  const recommendedItems = useMemo(() => {
    if (awRankedPopular.length === 0) return [];
    const userTokens = new Set<string>();
    (preferences.favoriteGenres || []).forEach((g) => {
      userTokens.add(g.toLowerCase().trim());
    });
    favorites.slice(0, 8).forEach((f) => {
      f.title
        .toLowerCase()
        .split(/\s+/)
        .filter((w) => w.length > 3)
        .forEach((w) => userTokens.add(w));
    });
    watchlist.slice(0, 8).forEach((w) => {
      w.title
        .toLowerCase()
        .split(/\s+/)
        .filter((word) => word.length > 3)
        .forEach((word) => userTokens.add(word));
    });
    const watchedTitles = new Set(history.map((h) => h.title.toLowerCase().trim()));

    const scored = awRankedPopular
      .filter((item) => !watchedTitles.has(item.title.toLowerCase().trim()))
      .map((item, idx) => {
        const titleLower = item.title.toLowerCase();
        let affinity = 0;
        userTokens.forEach((token) => {
          if (titleLower.includes(token)) affinity += 24;
        });
        const ratingNum = item.rating ? Number.parseFloat(item.rating) : 0;
        const score = affinity + (Number.isFinite(ratingNum) ? ratingNum * 6 : 0) + Math.max(0, 20 - idx);
        return { item, score };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 6)
      .map((entry) => entry.item);

    return scored;
  }, [awRankedPopular, preferences.favoriteGenres, favorites, watchlist, history]);

  const awRemainingSeries = useMemo(() => {
    const merged: AnimeWorldItem[] = [];
    const seen = new Set<string>();
    for (const item of [...awLatestSeries, ...awSeriesCatalog]) {
      const key = getAnimeWorldItemKey(item);
      if (seen.has(key) || awPopularKeys.has(key)) continue;
      seen.add(key);
      merged.push(item);
    }
    return merged.length > 0 ? merged : awSeriesCatalog;
  }, [awLatestSeries, awSeriesCatalog, awPopularKeys]);

  const awRemainingMovies = useMemo(() => {
    const filtered = awLatestMovies.filter(
      (item) => !awPopularKeys.has(getAnimeWorldItemKey(item))
    );
    return filtered.length > 0 ? filtered : awLatestMovies;
  }, [awLatestMovies, awPopularKeys]);

  const awSpotlightItems =
    awPopularItems.length > 0
      ? awPopularItems.slice(0, 6)
      : awLatestSeries.length > 0
        ? [...awLatestSeries.slice(0, 4), ...awLatestMovies.slice(0, 2)]
        : awLatestMovies;

  const prefSubtitle =
    preferences.favoriteGenres && preferences.favoriteGenres.length > 0
      ? `Tuned to your favorite genres (${preferences.favoriteGenres.slice(0, 3).join(', ')})`
      : 'Top-rated picks tailored to your KuroStream activity';

  return (
    <div className="pb-10">
      {awError ? (
        <div className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 sm:pt-8">
          <div className="kuro-liquid-glass rounded-3xl border-rose-500/30 bg-rose-500/10 p-8 text-center">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white text-balance">Failed to load AnimeWorld India</h2>
            <p className="mt-2 text-sm text-rose-700 dark:text-rose-200">{awError}</p>
            <button
              type="button"
              onClick={() => loadAnimeWorldContent()}
              className="kuro-btn-primary mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-full px-6 py-2.5 text-sm font-semibold"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Retry</span>
            </button>
          </div>
        </div>
      ) : (
        <AnimeWorldHeroSpotlight items={awSpotlightItems} loading={awLoading} />
      )}

      <div
        className={`relative z-10 mx-auto max-w-7xl space-y-11 sm:space-y-14 px-4 sm:px-6 ${
          awError ? 'pt-8' : '-mt-5 sm:-mt-8'
        }`}
      >
        {history.length > 0 && <ContinueWatchingSection history={history} />}

        {!awError && awTrendingItems.length > 0 && (
          <AnimeWorldSectionGrid
            title="Trending Anime"
            subtitle="Fresh releases climbing AnimeWorld India today"
            icon={Flame}
            items={awTrendingItems}
            loading={awLoading}
            viewAllTo="/anime?tab=home"
            badgeResolver={(_, idx) => `#${idx + 1} Trending`}
          />
        )}

        {!awError && (
          <AnimeWorldSectionGrid
            title="Popular Anime"
            subtitle="Highest-rated fan-favorite series and movies"
            icon={TrendingUp}
            items={awPopularItems}
            loading={awLoading}
            layout="carousel"
            viewAllTo="/anime?tab=series"
            badgeResolver={(_, idx) => (idx < 3 ? `Top ${idx + 1}` : 'Popular')}
          />
        )}

        {!awError && recommendedItems.length > 0 && (
          <AnimeWorldSectionGrid
            title="Recommended For You"
            subtitle={prefSubtitle}
            icon={Heart}
            items={recommendedItems}
            loading={awLoading}
            viewAllTo="/profile/edit"
            viewAllLabel={preferences.favoriteGenres?.length ? 'Edit Tastes' : 'Customize Tastes'}
          />
        )}

        <FeaturedCharactersSection />

        {!awError && (
          <>
            {(awEpisodesLoading || awEpisodes.length > 0) && (
              <section className="kuro-content-auto space-y-5">
                <div className="flex items-end justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2.5">
                      <Play className="h-5 w-5 shrink-0 fill-pink-500 text-pink-500 dark:fill-pink-400 dark:text-pink-400" />
                      <h2 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-2xl text-balance">
                        Latest Episodes
                      </h2>
                    </div>
                    <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                      Recently aired episodes ready to stream immediately
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {!awEpisodesLoading && awEpisodes.length > 0 && (
                      <div className="hidden md:flex items-center gap-1.5 mr-1">
                        <button
                          type="button"
                          onClick={() => scrollEpisodesRail('left')}
                          aria-label="Scroll Latest Episodes left"
                          className="kuro-btn-glass flex h-9 w-9 items-center justify-center rounded-full"
                        >
                          <ChevronLeft className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => scrollEpisodesRail('right')}
                          aria-label="Scroll Latest Episodes right"
                          className="kuro-btn-glass flex h-9 w-9 items-center justify-center rounded-full"
                        >
                          <ChevronRight className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                    <Link
                      to="/anime?tab=series"
                      className="kuro-btn-glass inline-flex min-h-[38px] items-center gap-1 rounded-full px-4 py-1.5 text-xs font-semibold text-violet-700 dark:text-violet-200 whitespace-nowrap shrink-0"
                    >
                      <span>All Series</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>

                {awEpisodesLoading ? (
                  <div className="flex gap-3.5 sm:gap-4 overflow-x-auto no-scrollbar pb-2">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <div key={i} className="w-[240px] sm:w-[270px] md:w-[290px] shrink-0 space-y-2.5">
                        <div className="kuro-skeleton aspect-video w-full rounded-2xl" />
                        <div className="kuro-skeleton h-3 w-1/2 rounded-full" />
                        <div className="kuro-skeleton h-4 w-4/5 rounded-full" />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div
                    ref={episodesScrollerRef}
                    className="flex gap-3.5 sm:gap-4 overflow-x-auto snap-x snap-mandatory scroll-smooth no-scrollbar pb-2"
                  >
                    {awEpisodes.map((entry) => (
                      <div
                        key={`${entry.seriesId}-${entry.seasonId}-${entry.episode.episodeId}`}
                        className="w-[240px] sm:w-[270px] md:w-[290px] shrink-0 snap-start"
                      >
                        <AnimeWorldEpisodeCard entry={entry} />
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {awRemainingSeries.length > 0 && (
              <AnimeWorldSectionGrid
                title="Recently Updated & Series"
                subtitle="More Hindi dubbed & multi-audio anime series"
                icon={Tv}
                items={awRemainingSeries}
                loading={awLoading}
                viewAllTo="/anime?tab=series"
                viewAllLabel="Browse Series"
              />
            )}

            <AnimeWorldSectionGrid
              title="Popular Movies"
              subtitle="Feature-length anime cinema streaming directly"
              icon={Film}
              items={awRemainingMovies}
              loading={awLoading}
              viewAllTo="/anime?tab=movies"
              viewAllLabel="All Movies"
            />
          </>
        )}
      </div>
    </div>
  );
};

const ContinueWatchingSection: React.FC<{
  history: ReturnType<typeof useAuth>['history'];
}> = ({ history }) => (
  <section className="space-y-5">
    <div className="flex items-end justify-between gap-4">
      <div>
        <div className="flex items-center gap-2.5">
          <Clock className="h-5 w-5 shrink-0 text-violet-600 dark:text-violet-400" />
          <h2 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-2xl text-balance">
            Continue Watching
          </h2>
        </div>
        <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
          Pick up right where you paused
        </p>
      </div>
      <Link
        to="/profile?tab=history"
        className="kuro-btn-glass inline-flex min-h-[38px] items-center gap-1 rounded-full px-4 py-1.5 text-xs font-semibold text-violet-700 dark:text-violet-200 whitespace-nowrap shrink-0"
      >
        <span>View history</span>
        <ChevronRight className="h-3.5 w-3.5" />
      </Link>
    </div>

    <div className="flex gap-3.5 sm:gap-4 overflow-x-auto snap-x snap-mandatory scroll-smooth no-scrollbar pb-2">
      {history.slice(0, 6).map((item) => {
        const pct =
          item.durationSeconds > 0
            ? Math.min(100, Math.round((item.progressSeconds / item.durationSeconds) * 100))
            : 0;
        return (
          <Link
            key={`${item.animeId}-${item.episodeId}`}
            to={`/watch/${item.animeId}/${encodeURIComponent(item.episodeId)}?ep=${item.episodeNumber}`}
            className="kuro-card-glass-rim group flex w-[275px] sm:w-[300px] shrink-0 snap-start items-center gap-3.5 rounded-2xl p-3 hover:-translate-y-0.5 active:scale-[0.98]"
          >
            <div className="relative h-20 w-14 shrink-0 overflow-hidden rounded-xl bg-slate-100 dark:bg-[#0e1019] ring-1 ring-slate-200 dark:ring-white/10">
              <AnimeImage
                src={item.coverImage}
                alt={item.title}
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
              <div className="absolute inset-0 flex items-center justify-center bg-black/45 opacity-80 sm:opacity-0 group-hover:opacity-100 transition-opacity">
                <span className="kuro-btn-primary flex h-7 w-7 items-center justify-center rounded-full">
                  <Play className="h-3.5 w-3.5 translate-x-[1px] fill-white text-white" />
                </span>
              </div>
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-slate-900 dark:text-white group-hover:text-violet-600 dark:group-hover:text-violet-300 transition-colors">
                {item.title}
              </p>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                Ep {item.episodeNumber} · {item.audioMode.toUpperCase()}
              </p>
              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/[0.1]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-violet-500 to-pink-500 shadow-[0_0_8px_rgba(168,85,247,0.6)]"
                  style={{ width: `${Math.max(8, pct)}%` }}
                />
              </div>
            </div>
          </Link>
        );
      })}
    </div>
  </section>
);
