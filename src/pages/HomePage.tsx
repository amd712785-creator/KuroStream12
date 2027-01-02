import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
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
import { MovieSection } from '@/src/components/MovieSection';
import { ProfileSwitcherModal } from '@/src/components/ProfileSwitcherModal';
import { useAuth } from '@/src/context/AuthContext';
import { useCarouselMomentum } from '@/src/hooks/useCarouselMomentum';
import {
  buildAnimeWorldProxyImageUrl,
  fetchAnimeWorldHome,
  fetchAnimeWorldLatestEpisodes,
  fetchAnimeWorldSeries,
  peekAnimeWorldHomeSnapshot,
  type AnimeWorldFeaturedEpisode,
} from '@/src/services/animeWorldApi';
import { fetchTmdbHomeCatalog } from '@/src/services/movieStreamingApi';
import {
  ADVANCED_SETTINGS_EVENT,
  getAdvancedSettings,
  type AdvancedSettingsState,
} from '@/src/services/advancedSettingsService';
import {
  filterKidsSafeCatalogItems,
  filterKidsSafeMovies,
} from '@/src/utils/kidsFilter';
import type { AnimeWorldItem, TmdbHomeCatalogResponse } from '@/src/types/anime';

const AnimeWorldHeroSpotlight: React.FC<{
  items: AnimeWorldItem[];
  loading: boolean;
}> = ({ items, loading }) => {
  const featured = items.slice(0, 6);
  const [index, setIndex] = useState(0);
  const [pullOffset, setPullOffset] = useState(0);
  const pullStateRef = React.useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    basePull: number;
    currentPull: number;
    axisLocked: 'none' | 'vertical' | 'horizontal';
  }>({
    active: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    basePull: 0,
    currentPull: 0,
    axisLocked: 'none',
  });
  const springRafRef = React.useRef<number>(0);

  const stopPullSpring = useCallback(() => {
    if (springRafRef.current) {
      window.cancelAnimationFrame(springRafRef.current);
      springRafRef.current = 0;
    }
  }, []);

  useEffect(() => () => stopPullSpring(), [stopPullSpring]);

  const springPullBack = useCallback(
    (fromPull: number) => {
      stopPullSpring();
      const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
      if (reduceMotion || fromPull <= 0.5) {
        pullStateRef.current.currentPull = 0;
        setPullOffset(0);
        return;
      }
      // ~400 ms critically damped spring back to rest
      let x = fromPull;
      let v = 0;
      const stiffness = 240;
      const damping = 30;
      let last = performance.now();
      const step = (now: number) => {
        const dt = Math.min(0.032, (now - last) / 1000);
        last = now;
        const acc = -stiffness * x - damping * v;
        v += acc * dt;
        x += v * dt;
        if (Math.abs(x) < 0.35 && Math.abs(v) < 6) {
          pullStateRef.current.currentPull = 0;
          setPullOffset(0);
          springRafRef.current = 0;
          return;
        }
        const clamped = Math.max(0, x);
        pullStateRef.current.currentPull = clamped;
        setPullOffset(clamped);
        springRafRef.current = window.requestAnimationFrame(step);
      };
      springRafRef.current = window.requestAnimationFrame(step);
    },
    [stopPullSpring]
  );

  const handleHeroPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('a, button')) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (window.scrollY > 2) return;
    // Catch mid-spring cleanly so the photo resumes right under the finger
    const wasSpringing = springRafRef.current !== 0;
    stopPullSpring();
    pullStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      basePull: wasSpringing ? pullStateRef.current.currentPull : 0,
      currentPull: pullStateRef.current.currentPull,
      axisLocked: wasSpringing ? 'vertical' : 'none',
    };
  };

  const handleHeroPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const p = pullStateRef.current;
    if (!p.active || p.pointerId !== e.pointerId) return;
    const dx = e.clientX - p.startX;
    const dy = e.clientY - p.startY;
    if (p.axisLocked === 'none') {
      if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
        p.axisLocked = 'horizontal';
        return;
      }
      if (dy > 6 && window.scrollY <= 2) {
        p.axisLocked = 'vertical';
      } else if (dy < -6) {
        p.active = false;
        return;
      } else {
        return;
      }
    }
    if (p.axisLocked !== 'vertical') return;
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (reduceMotion) return;
    const raw = Math.max(0, p.basePull * 2 + dy);
    // Damped resistance: ~0.5x finger distance at first, gently stiffening as you pull further
    const damped = (raw * 0.5) / (1 + raw / 260);
    p.currentPull = damped;
    setPullOffset(damped);
  };

  const handleHeroPointerEnd = (e: React.PointerEvent<HTMLElement>) => {
    const p = pullStateRef.current;
    if (!p.active || p.pointerId !== e.pointerId) return;
    p.active = false;
    if (p.currentPull > 0.5) {
      springPullBack(p.currentPull);
    }
  };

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

  const imageScaleY = 1.02 + Math.min(0.28, pullOffset / 240);
  const imageScaleX = 1.02 + Math.min(0.08, pullOffset / 900);

  return (
    <section
      aria-label="Featured Anime Spotlight"
      onPointerDown={handleHeroPointerDown}
      onPointerMove={handleHeroPointerMove}
      onPointerUp={handleHeroPointerEnd}
      onPointerCancel={handleHeroPointerEnd}
      className="relative w-full px-3 pt-3 sm:px-0 sm:pt-0 touch-pan-y"
    >
      <div
        className="relative h-[235px] max-[359px]:h-[215px] w-full overflow-hidden rounded-3xl border border-white/[0.12] bg-[#020205] shadow-[0_18px_46px_-16px_rgba(0,0,0,0.92)] sm:h-[460px] sm:rounded-none sm:border-0 lg:h-[580px] xl:h-[620px]"
        style={
          pullOffset > 0.2
            ? { transform: `translate3d(0, ${Math.round(pullOffset * 0.45 * 10) / 10}px, 0)` }
            : undefined
        }
      >
        <div
          className="h-full w-full will-change-transform"
          style={{
            transform:
              pullOffset > 0.2
                ? `scale3d(${imageScaleX.toFixed(4)}, ${imageScaleY.toFixed(4)}, 1)`
                : 'scale3d(1.02, 1.02, 1)',
            transformOrigin: 'top center',
          }}
        >
          <AnimeImage
            key={`${current.seriesId || current.movieId || current.title}-${index}`}
            src={current.image}
            fallbackSrc={buildAnimeWorldProxyImageUrl(current.image, current.proxyImage)}
            alt={current.title}
            variant="banner"
            priority
            className="h-full w-full object-cover object-center transition-opacity duration-700"
          />
        </div>

        {/* Cinema-grade multi-directional dark vignettes */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black via-[#020205]/55 to-[#020205]/15" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/95 via-[#020205]/55 to-transparent" />
        <div className="pointer-events-none absolute -bottom-20 left-4 h-64 w-64 rounded-full bg-purple-600/20 blur-3xl" />
        <div className="pointer-events-none absolute top-6 right-10 h-56 w-56 rounded-full bg-rose-600/18 blur-3xl" />

        {/* Aligned content stage */}
        <div className="absolute inset-0 flex items-end p-4 sm:pb-14 sm:pt-16 lg:pb-16">
          <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 sm:px-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <div className="flex flex-wrap items-center gap-2 text-[11px] sm:text-xs font-medium text-slate-200/90 tabular-nums">
                <span className="inline-flex items-center gap-1 font-semibold text-purple-300">
                  <Sparkles className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-rose-400" />
                  <span>#{index + 1} Featured</span>
                </span>
                {metaLine && (
                  <>
                    <span aria-hidden="true" className="text-white/35">·</span>
                    <span className="text-slate-300">{metaLine}</span>
                  </>
                )}
              </div>

              <h1 className="font-display mt-1 sm:mt-2.5 text-xl font-extrabold tracking-tight text-white sm:text-4xl lg:text-[50px] leading-[1.08] text-balance drop-shadow-[0_6px_24px_rgba(0,0,0,0.9)] line-clamp-2">
                {current.title}
              </h1>

              <p className="mt-1 sm:mt-2.5 hidden sm:block max-w-xl text-xs sm:text-sm md:text-[15px] leading-relaxed text-slate-200/90 drop-shadow-[0_2px_10px_rgba(0,0,0,0.75)]">
                Stream episodes and movies with Hindi dubbed, English dubbed, and Japanese subbed audio support.
              </p>
              <p className="mt-0.5 sm:hidden text-[11px] text-slate-300/90 line-clamp-1">
                Hindi Dubbed · English Dub · Subbed HD Streaming
              </p>

              <div className="mt-3 sm:mt-5 flex flex-wrap items-center gap-2.5 sm:gap-3">
                <Link
                  to={watchTarget}
                  className="kuro-crimson-cta inline-flex min-h-[38px] sm:min-h-[44px] items-center gap-1.5 sm:gap-2 rounded-full px-4 sm:px-6 py-2 text-xs sm:text-sm font-bold whitespace-nowrap shrink-0"
                >
                  <Play className="h-3.5 w-3.5 sm:h-4 sm:w-4 fill-current" />
                  <span>Watch Now</span>
                </Link>
                <Link
                  to={current.seriesId ? watchTarget : '/anime'}
                  className="kuro-btn-glass inline-flex min-h-[38px] sm:min-h-[44px] items-center gap-1.5 rounded-full px-4 sm:px-5 py-2 text-xs sm:text-sm font-medium whitespace-nowrap shrink-0"
                >
                  <Info className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-violet-300" />
                  <span>{current.seriesId ? 'Details' : 'Explore'}</span>
                </Link>
              </div>
            </div>

            {featured.length > 1 && (
              <div className="hidden sm:flex items-center justify-end gap-2 lg:pb-1">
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
                          ? 'w-6 bg-red-500 shadow-[0_0_10px_rgba(239,68,68,0.85)]'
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
            )}
          </div>
        </div>
      </div>

      {/* Reference-style centered mobile dot pagination under hero card */}
      {featured.length > 1 && (
        <div className="mt-2.5 flex items-center justify-center gap-1.5 sm:hidden">
          {featured.map((item, i) => (
            <button
              key={`mob-dot-${item.seriesId || item.movieId || item.title}-${i}`}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={`Slide ${i + 1}`}
              className={`h-1.5 rounded-full transition-all duration-200 ${
                i === index
                  ? 'w-5 bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.75)]'
                  : 'w-1.5 bg-slate-400/40 dark:bg-white/25'
              }`}
            />
          ))}
        </div>
      )}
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
  const { ref: scrollerRef, momentumHandlers } = useCarouselMomentum<HTMLDivElement>();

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
            className="inline-flex min-h-[38px] items-center gap-0.5 rounded-full px-2.5 py-1 text-xs sm:text-sm font-semibold text-red-600 dark:text-red-500 hover:text-red-500 dark:hover:text-red-400 whitespace-nowrap shrink-0 transition-colors"
          >
            <span>{viewAllLabel === 'View all' ? 'See All' : viewAllLabel}</span>
            <ChevronRight className="h-4 w-4" />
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
          {...momentumHandlers}
          className="flex gap-3.5 sm:gap-4 overflow-x-auto snap-x snap-mandatory overscroll-x-contain no-scrollbar pb-2"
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
  const { history, favorites, watchlist, preferences, isKidsProfile, activeProfile } = useAuth();
  const [profileSwitcherOpen, setProfileSwitcherOpen] = useState(false);
  const { ref: episodesScrollerRef, momentumHandlers: episodesMomentumHandlers } =
    useCarouselMomentum<HTMLDivElement>();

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
  const [tmdbHome, setTmdbHome] = useState<TmdbHomeCatalogResponse | null>(null);
  const [advSettings, setAdvSettings] = useState<AdvancedSettingsState>(() =>
    getAdvancedSettings()
  );
  const lastRefreshAtRef = React.useRef<number>(Date.now());

  useEffect(() => {
    const sync = () => setAdvSettings(getAdvancedSettings());
    window.addEventListener(ADVANCED_SETTINGS_EVENT, sync);
    return () => window.removeEventListener(ADVANCED_SETTINGS_EVENT, sync);
  }, []);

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
    lastRefreshAtRef.current = Date.now();

    loadAnimeWorldContent(checkActive);

    fetchTmdbHomeCatalog()
      .then((catalog) => {
        if (active) setTmdbHome(catalog);
      })
      .catch(() => {
        // Non-blocking on Home: Movie page renders explicit configuration/error UI if needed
      });

    return () => {
      active = false;
    };
  }, [loadAnimeWorldContent]);

  useEffect(() => {
    if (!advSettings.behavior.autoRefreshHome) return;
    let active = true;
    const maybeRefresh = (force = false) => {
      const staleMs = Date.now() - lastRefreshAtRef.current;
      if (!force && staleMs < 5 * 60_000) return;
      lastRefreshAtRef.current = Date.now();
      void loadAnimeWorldContent(() => active);
      void fetchTmdbHomeCatalog()
        .then((catalog) => {
          if (active) setTmdbHome(catalog);
        })
        .catch(() => {});
    };
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        maybeRefresh(true);
      }
    }, 15 * 60_000);
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        maybeRefresh(false);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      active = false;
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [advSettings.behavior.autoRefreshHome, loadAnimeWorldContent]);

  const watchedTitleSet = useMemo(
    () => new Set(history.map((h) => h.title.toLowerCase().trim()).filter(Boolean)),
    [history]
  );

  const applyBehaviorFilters = useCallback(
    (items: AnimeWorldItem[]) => {
      let next = filterKidsSafeCatalogItems(items, isKidsProfile);
      if (advSettings.behavior.hideUnavailableContent) {
        next = next.filter(
          (item) => Boolean(item.image) && Boolean(item.seriesId || item.movieId)
        );
      }
      if (advSettings.behavior.hideWatchedContent && watchedTitleSet.size > 0) {
        next = next.filter((item) => !watchedTitleSet.has(item.title.toLowerCase().trim()));
      }
      return next;
    },
    [
      isKidsProfile,
      advSettings.behavior.hideUnavailableContent,
      advSettings.behavior.hideWatchedContent,
      watchedTitleSet,
    ]
  );

  const safeLatestSeries = useMemo(
    () => applyBehaviorFilters(awLatestSeries),
    [awLatestSeries, applyBehaviorFilters]
  );

  const safeLatestMovies = useMemo(
    () => applyBehaviorFilters(awLatestMovies),
    [awLatestMovies, applyBehaviorFilters]
  );

  const safeSeriesCatalog = useMemo(
    () => applyBehaviorFilters(awSeriesCatalog),
    [awSeriesCatalog, applyBehaviorFilters]
  );

  const safeAwEpisodes = useMemo(
    () =>
      isKidsProfile
        ? awEpisodes.filter(
            (ep) => !filterKidsSafeCatalogItems([{ title: ep.seriesTitle }], true).length === false
          )
        : awEpisodes,
    [awEpisodes, isKidsProfile]
  );

  const awRankedPopular = useMemo(
    () => rankPopularAnimeWorldItems(safeLatestSeries, safeLatestMovies, safeSeriesCatalog),
    [safeLatestSeries, safeLatestMovies, safeSeriesCatalog]
  );

  const awTrendingItems = useMemo(() => {
    const merged: AnimeWorldItem[] = [];
    const seen = new Set<string>();
    for (const item of [...safeLatestSeries, ...safeLatestMovies]) {
      const k = getAnimeWorldItemKey(item);
      if (seen.has(k)) continue;
      seen.add(k);
      merged.push(item);
      if (merged.length >= 6) break;
    }
    return merged;
  }, [safeLatestSeries, safeLatestMovies]);

  const awPopularItems = useMemo(() => awRankedPopular.slice(0, 12), [awRankedPopular]);

  const awPopularKeys = useMemo(
    () => new Set(awPopularItems.map(getAnimeWorldItemKey)),
    [awPopularItems]
  );

  // Genuine personalized "Recommended For You" ranking built from live catalog + user profile/history
  const recommendedItems = useMemo(() => {
    if (awRankedPopular.length === 0) return [];
    const usePersonalized = advSettings.privacy.personalizedRecommendations;
    const recMode = advSettings.content.recommendationMode;
    const userTokens = new Set<string>();
    if (usePersonalized) {
      (preferences.favoriteGenres || []).forEach((g) => {
        userTokens.add(g.toLowerCase().trim());
      });
      (advSettings.content.preferredAnimeCategories || []).forEach((c) => {
        userTokens.add(c.toLowerCase().trim());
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
    }

    const scored = awRankedPopular
      .filter((item) => !watchedTitleSet.has(item.title.toLowerCase().trim()))
      .map((item, idx) => {
        const titleLower = item.title.toLowerCase();
        let affinity = 0;
        userTokens.forEach((token) => {
          if (titleLower.includes(token)) {
            affinity += recMode === 'genre-match' ? 40 : 24;
          }
        });
        if (recMode === 'hindi-first' && (titleLower.includes('hindi') || item.seriesId?.toLowerCase().includes('hindi'))) {
          affinity += 32;
        }
        const ratingNum = item.rating ? Number.parseFloat(item.rating) : 0;
        const yearNum = item.year ? Number.parseInt(String(item.year), 10) : 0;
        const recencyBoost =
          recMode === 'recent' && Number.isFinite(yearNum) && yearNum >= 2020
            ? (yearNum - 2018) * 10
            : 0;
        const trendingBoost = recMode === 'trending' ? Math.max(0, 40 - idx * 3) : Math.max(0, 20 - idx);
        const score = affinity + (Number.isFinite(ratingNum) ? ratingNum * 6 : 0) + trendingBoost + recencyBoost;
        return { item, score };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 6)
      .map((entry) => entry.item);

    return scored;
  }, [
    awRankedPopular,
    advSettings.privacy.personalizedRecommendations,
    advSettings.content.recommendationMode,
    advSettings.content.preferredAnimeCategories,
    preferences.favoriteGenres,
    favorites,
    watchlist,
    watchedTitleSet,
  ]);

  const awRemainingSeries = useMemo(() => {
    const merged: AnimeWorldItem[] = [];
    const seen = new Set<string>();
    for (const item of [...safeLatestSeries, ...safeSeriesCatalog]) {
      const key = getAnimeWorldItemKey(item);
      if (seen.has(key) || awPopularKeys.has(key)) continue;
      seen.add(key);
      merged.push(item);
    }
    return merged.length > 0 ? merged : safeSeriesCatalog;
  }, [safeLatestSeries, safeSeriesCatalog, awPopularKeys]);

  const awRemainingMovies = useMemo(() => {
    const filtered = safeLatestMovies.filter(
      (item) => !awPopularKeys.has(getAnimeWorldItemKey(item))
    );
    return filtered.length > 0 ? filtered : safeLatestMovies;
  }, [safeLatestMovies, awPopularKeys]);

  const awSpotlightItems =
    awPopularItems.length > 0
      ? awPopularItems.slice(0, 6)
      : safeLatestSeries.length > 0
        ? [...safeLatestSeries.slice(0, 4), ...safeLatestMovies.slice(0, 2)]
        : safeLatestMovies;

  const prefSubtitle =
    preferences.favoriteGenres && preferences.favoriteGenres.length > 0
      ? `Tuned to your favorite genres (${preferences.favoriteGenres.slice(0, 3).join(', ')})`
      : 'Top-rated picks tailored to your CINEFLIX activity';

  const tmdbTrendingMovies = useMemo(() => {
    if (!tmdbHome?.sections?.length) return [];
    const raw =
      tmdbHome.sections.find((s) => s.id === 'trending-hindi')?.items ||
      tmdbHome.sections.find((s) => s.id === 'all')?.items ||
      [];
    return filterKidsSafeMovies(raw, isKidsProfile);
  }, [tmdbHome, isKidsProfile]);

  const tmdbPopularHindiMovies = useMemo(() => {
    if (!tmdbHome?.sections?.length) return [];
    const raw =
      tmdbHome.sections.find((s) => s.id === 'popular-hindi')?.items ||
      tmdbHome.sections.find((s) => s.id === 'hindi')?.items ||
      [];
    return filterKidsSafeMovies(raw, isKidsProfile);
  }, [tmdbHome, isKidsProfile]);

  const tmdbHindiDubbedMovies = useMemo(() => {
    if (!tmdbHome?.sections?.length) return [];
    const raw = tmdbHome.sections.find((s) => s.id === 'hindi-dubbed')?.items || [];
    return filterKidsSafeMovies(raw, isKidsProfile);
  }, [tmdbHome, isKidsProfile]);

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
        className={`relative z-10 mx-auto max-w-7xl space-y-9 sm:space-y-12 px-4 sm:px-6 ${
          awError ? 'pt-8' : 'pt-4 sm:-mt-6'
        }`}
      >
        {isKidsProfile && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-500/35 bg-black/85 px-4 py-3 text-xs text-slate-200 shadow-[0_12px_32px_-12px_rgba(239,68,68,0.45)]">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-white shrink-0">
                Kids Mode
              </span>
              <span className="truncate">
                Viewing safe content for <strong>{activeProfile.name}</strong>. Mature &amp; 18+ titles are filtered.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setProfileSwitcherOpen(true)}
              className="kuro-crimson-pill shrink-0 rounded-full px-3.5 py-1.5 text-[11px] font-bold"
            >
              Switch Profile
            </button>
          </div>
        )}

        {history.length > 0 && <ContinueWatchingSection history={history} />}

        {!awError && awTrendingItems.length > 0 && (
          <AnimeWorldSectionGrid
            title="Trending Now"
            subtitle="Fresh releases climbing AnimeWorld India today"
            icon={Flame}
            items={awTrendingItems}
            loading={awLoading}
            viewAllTo="/anime?tab=home"
            badgeResolver={(_, idx) => `#${idx + 1} Trending`}
          />
        )}

        {/* 4-Tile Category Shortcut Grid matching reference screen */}
        <section aria-label="Browse Categories" className="grid grid-cols-4 gap-2.5 sm:gap-4">
          <Link
            to="/anime"
            className="group relative flex flex-col items-center justify-center gap-2 overflow-hidden rounded-2xl border border-purple-500/35 bg-gradient-to-b from-purple-700/45 via-purple-900/35 to-[#090812] p-3 sm:p-4 text-center shadow-[0_12px_28px_-12px_rgba(147,51,234,0.55)] transition-transform duration-150 active:scale-95 hover:-translate-y-0.5"
          >
            <span className="flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-xl bg-purple-500/25 text-purple-200 ring-1 ring-purple-400/35">
              <Film className="h-5 w-5 sm:h-6 sm:w-6" />
            </span>
            <span className="text-xs sm:text-sm font-bold text-white">Anime</span>
          </Link>

          <Link
            to="/movie"
            className="group relative flex flex-col items-center justify-center gap-2 overflow-hidden rounded-2xl border border-red-500/35 bg-gradient-to-b from-red-700/45 via-rose-900/35 to-[#120709] p-3 sm:p-4 text-center shadow-[0_12px_28px_-12px_rgba(239,68,68,0.55)] transition-transform duration-150 active:scale-95 hover:-translate-y-0.5"
          >
            <span className="flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-xl bg-red-500/25 text-rose-200 ring-1 ring-red-400/35">
              <Clapperboard className="h-5 w-5 sm:h-6 sm:w-6" />
            </span>
            <span className="text-xs sm:text-sm font-bold text-white">Movies</span>
          </Link>

          <Link
            to="/tv-series"
            className="group relative flex flex-col items-center justify-center gap-2 overflow-hidden rounded-2xl border border-blue-500/35 bg-gradient-to-b from-blue-700/45 via-indigo-900/35 to-[#070b14] p-3 sm:p-4 text-center shadow-[0_12px_28px_-12px_rgba(59,130,246,0.5)] transition-transform duration-150 active:scale-95 hover:-translate-y-0.5"
          >
            <span className="flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-xl bg-blue-500/25 text-blue-200 ring-1 ring-blue-400/35">
              <Tv className="h-5 w-5 sm:h-6 sm:w-6" />
            </span>
            <span className="text-xs sm:text-sm font-bold text-white">Series</span>
          </Link>

          <Link
            to="/schedule"
            className="group relative flex flex-col items-center justify-center gap-2 overflow-hidden rounded-2xl border border-amber-500/35 bg-gradient-to-b from-amber-600/40 via-amber-900/30 to-[#120d06] p-3 sm:p-4 text-center shadow-[0_12px_28px_-12px_rgba(245,158,11,0.48)] transition-transform duration-150 active:scale-95 hover:-translate-y-0.5"
          >
            <span className="flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-xl bg-amber-500/25 text-amber-200 ring-1 ring-amber-400/35">
              <Calendar className="h-5 w-5 sm:h-6 sm:w-6" />
            </span>
            <span className="text-xs sm:text-sm font-bold text-white">Schedule</span>
          </Link>
        </section>

        {tmdbTrendingMovies.length > 0 && (
          <MovieSection
            title="Trending Movies"
            subtitle="Top trending Hindi & multi-audio movies streaming on CINEFLIX"
            items={tmdbTrendingMovies}
            viewAllTo="/movie?section=trending-hindi"
            priorityFirstItems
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

        {tmdbPopularHindiMovies.length > 0 && (
          <MovieSection
            title="Popular Hindi Movies"
            subtitle="Blockbuster Bollywood & popular Hindi releases"
            items={tmdbPopularHindiMovies}
            viewAllTo="/movie?section=popular-hindi"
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

        {tmdbHindiDubbedMovies.length > 0 && (
          <MovieSection
            title="Hindi Dubbed Movies"
            subtitle="Verified Hindi dubbed blockbusters & international hits"
            items={tmdbHindiDubbedMovies}
            viewAllTo="/movie?section=hindi-dubbed"
            verifiedDubOnly
          />
        )}

        <FeaturedCharactersSection />

        {!awError && (
          <>
            {(awEpisodesLoading || safeAwEpisodes.length > 0) && (
              <section className="kuro-content-auto space-y-5">
                <div className="flex items-end justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2.5">
                      <Play className="h-5 w-5 shrink-0 fill-rose-500 text-rose-500 dark:fill-rose-400 dark:text-rose-400" />
                      <h2 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-2xl text-balance">
                        Latest Episodes
                      </h2>
                    </div>
                    <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                      Recently aired episodes ready to stream immediately
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {!awEpisodesLoading && safeAwEpisodes.length > 0 && (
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
                    {...episodesMomentumHandlers}
                    className="flex gap-3.5 sm:gap-4 overflow-x-auto snap-x snap-mandatory overscroll-x-contain no-scrollbar pb-2"
                  >
                    {safeAwEpisodes.map((entry) => (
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
                title="Recently Added"
                subtitle="Recently added Hindi dubbed & multi-audio anime series"
                icon={Tv}
                items={awRemainingSeries}
                loading={awLoading}
                viewAllTo="/anime?tab=series"
                viewAllLabel="Browse Series"
              />
            )}

            <AnimeWorldSectionGrid
              title="Popular Anime Movies"
              subtitle="Feature-length anime cinema streaming directly"
              icon={Film}
              items={awRemainingMovies}
              loading={awLoading}
              viewAllTo="/anime?tab=movies"
              viewAllLabel="All Anime Movies"
            />
          </>
        )}
      </div>

      <ProfileSwitcherModal
        isOpen={profileSwitcherOpen}
        onClose={() => setProfileSwitcherOpen(false)}
      />
    </div>
  );
};

const ContinueWatchingSection: React.FC<{
  history: ReturnType<typeof useAuth>['history'];
}> = ({ history }) => {
  const { ref: continueScrollerRef, momentumHandlers: continueMomentumHandlers } =
    useCarouselMomentum<HTMLDivElement>();
  return (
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

    <div
      ref={continueScrollerRef}
      {...continueMomentumHandlers}
      className="flex gap-3.5 sm:gap-4 overflow-x-auto snap-x snap-mandatory overscroll-x-contain no-scrollbar pb-2"
    >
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
                  className="h-full rounded-full bg-gradient-to-r from-purple-500 to-rose-500 shadow-[0_0_8px_rgba(225,29,72,0.55)]"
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
};
