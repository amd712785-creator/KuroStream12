import React from 'react';
import { Link } from 'react-router-dom';
import { Bookmark, Check, Play } from 'lucide-react';
import { AnimeImage } from '@/src/components/AnimeImage';
import { useAuth } from '@/src/context/AuthContext';
import {
  getMovieWatchlistKey,
  getTmdbImageUrl,
  movieToWatchlistSummary,
} from '@/src/services/movieStreamingApi';
import type { TmdbMovie } from '@/src/types/anime';

interface MovieCardProps {
  movie: TmdbMovie;
  priorityImage?: boolean;
  showOverview?: boolean;
}

export const MovieCard: React.FC<MovieCardProps> = React.memo(
  ({ movie, priorityImage = false, showOverview = false }) => {
    const { isInWatchlist, toggleWatchlist } = useAuth();
    const watchlistId = getMovieWatchlistKey(movie.id);
    const inWatchlist = isInWatchlist(watchlistId);

    const posterSrc =
      movie.poster_url || getTmdbImageUrl(movie.poster_path, 'w500') || undefined;
    const score =
      movie.vote_average > 0 ? movie.vote_average.toFixed(1) : null;

    const metaParts = [
      movie.release_year ? String(movie.release_year) : null,
      movie.language_label || null,
      score ? `★ ${score}` : null,
    ].filter(Boolean);

    const genreLine =
      movie.genre_names.length > 0 ? movie.genre_names.slice(0, 2).join(', ') : null;

    return (
      <article className="group relative flex flex-col">
        <Link
          to={`/movie/${movie.id}`}
          className="kuro-card-glass-rim relative aspect-[2/3] w-full overflow-hidden rounded-3xl transition-[transform,border-color,box-shadow] duration-200 ease-out active:scale-[0.97] group-hover:-translate-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
        >
          <AnimeImage
            src={posterSrc}
            alt={movie.title}
            variant="poster"
            priority={priorityImage}
            className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.05]"
          />

          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#020205]/92 via-[#020205]/15 to-transparent opacity-80 transition-opacity duration-200 group-hover:opacity-95" />

          {movie.hindi_audio_verified === true && (
            <div className="pointer-events-none absolute top-2.5 left-2.5 z-10">
              <span className="inline-flex items-center rounded-full border border-amber-300/45 bg-amber-400/90 px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-[#07080d] shadow-md backdrop-blur-md">
                Hindi Dubbed
              </span>
            </div>
          )}

          <div className="pointer-events-none absolute inset-0 hidden sm:flex items-center justify-center opacity-0 transition-opacity duration-200 group-hover:opacity-100">
            <span className="kuro-btn-primary flex h-12 w-12 items-center justify-center rounded-full">
              <Play className="h-5 w-5 translate-x-0.5 fill-current" />
            </span>
          </div>
        </Link>

        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            void toggleWatchlist(movieToWatchlistSummary(movie));
          }}
          aria-label={
            inWatchlist
              ? `Remove ${movie.title} from watchlist`
              : `Add ${movie.title} to watchlist`
          }
          title={inWatchlist ? 'In Watchlist' : 'Add to Watchlist'}
          className={`absolute top-2.5 right-2.5 z-10 flex h-9 w-9 items-center justify-center rounded-full transition-[opacity,transform,filter,box-shadow] duration-150 ${
            inWatchlist
              ? 'kuro-btn-primary'
              : 'kuro-btn-glass opacity-95 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100'
          }`}
        >
          {inWatchlist ? (
            <Check className="h-4 w-4" />
          ) : (
            <Bookmark className="h-4 w-4" />
          )}
        </button>

        <div className="mt-2.5 flex flex-col gap-0.5 px-1">
          <Link
            to={`/movie/${movie.id}`}
            className="text-sm font-semibold leading-snug text-slate-900 dark:text-slate-100 line-clamp-1 group-hover:text-violet-600 dark:group-hover:text-violet-300 transition-colors"
            title={movie.title}
          >
            {movie.title}
          </Link>
          {metaParts.length > 0 && (
            <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-1 tabular-nums">
              {metaParts.join(' · ')}
            </p>
          )}
          {genreLine && (
            <p className="text-[11px] text-slate-500 dark:text-slate-500 line-clamp-1">
              {genreLine}
            </p>
          )}
          {showOverview && movie.overview && (
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400 line-clamp-2">
              {movie.overview}
            </p>
          )}
        </div>
      </article>
    );
  }
);
