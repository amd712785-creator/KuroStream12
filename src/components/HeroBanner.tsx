import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bookmark, Check, ChevronLeft, ChevronRight, Info, Play, Sparkles } from 'lucide-react';
import { AnimeImage } from '@/src/components/AnimeImage';
import { useAuth } from '@/src/context/AuthContext';
import { getDisplayTitle, slugifyTitle, stripHtml } from '@/src/services/anilistApi';
import { isHindiDubbedAnime } from '@/src/services/hindiAnime';
import type { AnimeSummary } from '@/src/types/anime';

interface HeroBannerProps {
  items: AnimeSummary[];
  loading?: boolean;
}

export const HeroBanner: React.FC<HeroBannerProps> = ({ items, loading = false }) => {
  const featured = items.slice(0, 6);
  const [index, setIndex] = useState(0);
  const { isInWatchlist, toggleWatchlist } = useAuth();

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
      <section className="kuro-skeleton relative h-[430px] w-full rounded-[30px] border border-slate-200/80 dark:border-white/[0.08] sm:h-[520px] lg:h-[570px]" />
    );
  }

  const current = featured[index % featured.length];
  const title = getDisplayTitle(current.title);
  const synopsis = stripHtml(current.description);
  const score = current.averageScore ? (current.averageScore / 10).toFixed(1) : null;
  const inWatchlist = isInWatchlist(current.id);
  const isHindiVerified = isHindiDubbedAnime(current);
  const watchSlug = `${slugifyTitle(current.title.romaji || title) || `anime-${current.id}`}-episode-1`;

  const metaLine = [
    current.format?.replace('_', ' '),
    current.seasonYear,
    current.episodes ? `${current.episodes} Episodes` : null,
    score ? `★ ${score}` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <section
      aria-label="Featured Anime"
      className="relative overflow-hidden rounded-[30px] border border-slate-200/80 dark:border-white/[0.12] bg-slate-950 dark:bg-[#030308] shadow-[0_24px_64px_-20px_rgba(15,23,42,0.28)] dark:shadow-[0_30px_84px_-20px_rgba(0,0,0,0.96),0_0_54px_-24px_rgba(168,85,247,0.42)]"
    >
      <div className="relative h-[450px] sm:h-[530px] lg:h-[580px] w-full">
        <AnimeImage
          src={current.bannerImage || current.coverImage?.extraLarge || current.coverImage?.large}
          alt={title}
          variant="banner"
          priority
          className="h-full w-full object-cover object-center transition-opacity duration-500"
        />

        {/* Measured cinema scrims + subtle ambient glow */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#020205] via-[#020205]/45 to-[#020205]/15" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#020205]/92 via-[#020205]/45 to-transparent" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-purple-600/25 blur-3xl" />
        <div className="pointer-events-none absolute -top-24 right-8 h-56 w-56 rounded-full bg-pink-500/15 blur-3xl" />

        <div className="absolute inset-0 flex items-end p-4 sm:p-7 lg:p-10">
          <div className="kuro-hero-glass-stage w-full max-w-2xl rounded-[26px] p-5 sm:p-7">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 tabular-nums">
              <span className="inline-flex items-center gap-1.5 font-semibold text-violet-700 dark:text-violet-200">
                <Sparkles className="h-3.5 w-3.5 text-pink-600 dark:text-pink-300" />
                <span>#{index + 1} Spotlight</span>
              </span>
              {isHindiVerified && (
                <>
                  <span aria-hidden="true" className="text-slate-400 dark:text-white/30">·</span>
                  <span className="font-semibold text-amber-700 dark:text-amber-300">Hindi Dubbed</span>
                </>
              )}
              {metaLine && (
                <>
                  <span aria-hidden="true" className="text-slate-400 dark:text-white/30">·</span>
                  <span>{metaLine}</span>
                </>
              )}
            </div>

            <h1 className="mt-2.5 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-4xl lg:text-[42px] leading-[1.1] text-balance line-clamp-2">
              {title}
            </h1>

            {current.genres && current.genres.length > 0 && (
              <p className="mt-2 text-xs font-semibold text-pink-700 dark:text-pink-200/90">
                {current.genres.slice(0, 4).join(' · ')}
              </p>
            )}

            <p className="mt-2 text-xs sm:text-sm leading-relaxed text-slate-700 dark:text-slate-300/95 line-clamp-2 sm:line-clamp-3 max-w-xl">
              {synopsis}
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-2.5 sm:gap-3">
              <Link
                to={`/watch/${current.id}/${encodeURIComponent(watchSlug)}?ep=1`}
                className="kuro-btn-primary inline-flex min-h-[44px] items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold whitespace-nowrap shrink-0"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Play Now</span>
              </Link>
              <Link
                to={`/anime/${current.id}`}
                className="kuro-btn-glass inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 py-2.5 text-sm font-medium whitespace-nowrap shrink-0"
              >
                <Info className="h-4 w-4 text-violet-600 dark:text-violet-300" />
                <span>Details</span>
              </Link>
              <button
                type="button"
                onClick={() => toggleWatchlist(current)}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 py-2.5 text-sm font-medium whitespace-nowrap shrink-0 ${
                  inWatchlist ? 'kuro-btn-active' : 'kuro-btn-glass'
                }`}
              >
                {inWatchlist ? <Check className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
                <span>{inWatchlist ? 'In Watchlist' : 'Add to List'}</span>
              </button>
            </div>
          </div>
        </div>

        {featured.length > 1 && (
          <div className="absolute top-4 right-4 sm:top-auto sm:bottom-7 sm:right-7 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIndex((prev) => (prev - 1 + featured.length) % featured.length)}
              aria-label="Previous featured anime"
              className="kuro-btn-glass hidden sm:flex h-9 w-9 items-center justify-center rounded-full"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="kuro-liquid-pill flex items-center gap-1.5 rounded-full px-3 py-1.5">
              {featured.map((item, i) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setIndex(i)}
                  aria-label={`Show featured anime ${i + 1}`}
                  className={`h-1.5 rounded-full transition-all duration-200 ${
                    i === index
                      ? 'w-6 bg-gradient-to-r from-violet-400 to-pink-400'
                      : 'w-1.5 bg-white/30 hover:bg-white/55'
                  }`}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={() => setIndex((prev) => (prev + 1) % featured.length)}
              aria-label="Next featured anime"
              className="kuro-btn-glass hidden sm:flex h-9 w-9 items-center justify-center rounded-full"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </section>
  );
};
