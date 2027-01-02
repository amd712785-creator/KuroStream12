import React from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { MovieCard } from '@/src/components/MovieCard';
import { useCarouselMomentum } from '@/src/hooks/useCarouselMomentum';
import type { TmdbMovie } from '@/src/types/anime';

interface MovieSectionProps {
  title: string;
  subtitle?: string;
  items: TmdbMovie[];
  viewAllTo?: string;
  loading?: boolean;
  verifiedDubOnly?: boolean;
  priorityFirstItems?: boolean;
}

export const MovieSection: React.FC<MovieSectionProps> = React.memo(
  ({
    title,
    subtitle,
    items,
    viewAllTo,
    loading = false,
    verifiedDubOnly = false,
    priorityFirstItems = false,
  }) => {
    const { ref: scrollerRef, momentumHandlers } = useCarouselMomentum<HTMLDivElement>();

    const scrollCarousel = (direction: 'left' | 'right') => {
      const el = scrollerRef.current;
      if (!el) return;
      const distance = Math.max(320, el.clientWidth * 0.8);
      el.scrollBy({
        left: direction === 'left' ? -distance : distance,
        behavior: 'smooth',
      });
    };

    return (
      <section className="space-y-4">
        <div className="flex items-end justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-2xl text-balance">
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                {subtitle}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!loading && items.length > 0 && (
              <div className="hidden md:flex items-center gap-1.5 mr-1">
                <button
                  type="button"
                  onClick={() => scrollCarousel('left')}
                  aria-label={`Scroll ${title} left`}
                  className="kuro-btn-glass flex h-9 w-9 items-center justify-center rounded-full"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollCarousel('right')}
                  aria-label={`Scroll ${title} right`}
                  className="kuro-btn-glass flex h-9 w-9 items-center justify-center rounded-full"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}

            {viewAllTo && (
              <Link
                to={viewAllTo}
                className="inline-flex min-h-[38px] items-center gap-0.5 rounded-full px-2.5 py-1 text-xs sm:text-sm font-semibold text-red-600 dark:text-red-500 hover:text-red-500 dark:hover:text-red-400 whitespace-nowrap shrink-0 transition-colors"
              >
                <span>See All</span>
                <ChevronRight className="h-4 w-4" />
              </Link>
            )}
          </div>
        </div>

        {loading ? (
          <div className="flex gap-3.5 sm:gap-4 overflow-x-auto no-scrollbar pb-2">
            {Array.from({ length: 7 }).map((_, i) => (
              <div
                key={i}
                className="w-[144px] sm:w-[168px] md:w-[184px] lg:w-[196px] shrink-0 space-y-2.5"
              >
                <div className="kuro-skeleton aspect-[2/3] w-full rounded-3xl border border-slate-200/80 dark:border-white/[0.08]" />
                <div className="kuro-skeleton h-4 w-4/5 rounded-full" />
                <div className="kuro-skeleton h-3 w-1/2 rounded-full" />
              </div>
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="kuro-liquid-glass rounded-3xl p-8 text-center text-sm text-slate-600 dark:text-slate-400">
            {verifiedDubOnly
              ? 'No titles with verified Hindi audio metadata on TMDB in this batch.'
              : 'No movies available in this section right now.'}
          </div>
        ) : (
          <div
            ref={scrollerRef}
            {...momentumHandlers}
            className="flex gap-3.5 sm:gap-4 overflow-x-auto snap-x snap-mandatory overscroll-x-contain no-scrollbar pb-2"
          >
            {items.map((movie, index) => (
              <div
                key={movie.id}
                className="w-[144px] sm:w-[168px] md:w-[184px] lg:w-[196px] shrink-0 snap-start"
              >
                <MovieCard
                  movie={movie}
                  priorityImage={priorityFirstItems && index < 4}
                />
              </div>
            ))}
          </div>
        )}
      </section>
    );
  }
);
