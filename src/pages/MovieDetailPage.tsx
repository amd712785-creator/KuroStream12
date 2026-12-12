import React, { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Bookmark,
  Check,
  KeyRound,
  LogIn,
  Play,
  RefreshCw,
} from 'lucide-react';
import { AnimeImage } from '@/src/components/AnimeImage';
import { MovieSection } from '@/src/components/MovieSection';
import { useAuth } from '@/src/context/AuthContext';
import {
  MOVIE_LANGUAGE_FILTERS,
  TmdbClientError,
  fetchTmdbMovieDetails,
  fetchTmdbMovieExternalIds,
  getMovieWatchlistKey,
  getTmdbImageUrl,
  isValidImdbId,
  movieToWatchlistSummary,
} from '@/src/services/movieStreamingApi';
import type { TmdbApiErrorCode, TmdbMovieDetails } from '@/src/types/anime';

const PRIMARY_LANG_IDS = new Set<string>(
  MOVIE_LANGUAGE_FILTERS.filter((f) => f.id !== 'other').map((f) => f.id)
);

function formatRuntime(minutes: number | null): string | null {
  if (!minutes || !Number.isFinite(minutes) || minutes <= 0) return null;
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

function formatReleaseDate(raw: string): string {
  if (!raw) return 'TBA';
  const parsed = new Date(`${raw}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return raw;
  return parsed.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export const MovieDetailPage: React.FC = () => {
  const { movieId } = useParams<{ movieId: string }>();
  const decodedId = movieId ? decodeURIComponent(movieId).trim() : '';
  const isNumericTmdb = /^\d{1,10}$/.test(decodedId);
  const parsedTmdbId = isNumericTmdb ? Number(decodedId) : null;
  const isDirectImdb = isValidImdbId(decodedId);

  const { user, openAuthModal, isInWatchlist, toggleWatchlist } = useAuth();

  const [movie, setMovie] = useState<TmdbMovieDetails | null>(null);
  const [resolvedImdbId, setResolvedImdbId] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(parsedTmdbId));
  const [error, setError] = useState<{ code: TmdbApiErrorCode; message: string } | null>(
    null
  );
  const [reloadNonce, setReloadNonce] = useState(0);
  const reqSeqRef = useRef(0);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [decodedId]);

  useEffect(() => {
    if (!parsedTmdbId || !Number.isSafeInteger(parsedTmdbId) || parsedTmdbId <= 0) {
      setLoading(false);
      return;
    }

    const seq = ++reqSeqRef.current;
    setLoading(true);
    setError(null);
    setMovie(null);
    setResolvedImdbId(null);

    const run = async () => {
      try {
        const detail = await fetchTmdbMovieDetails(parsedTmdbId, 'en-US');
        let imdbId = isValidImdbId(detail.imdb_id)
          ? detail.imdb_id.trim().toLowerCase()
          : null;

        if (!imdbId) {
          try {
            const ext = await fetchTmdbMovieExternalIds(parsedTmdbId);
            if (isValidImdbId(ext.imdb_id)) {
              imdbId = ext.imdb_id.trim().toLowerCase();
            }
          } catch {
            // Keep null so playback is honestly blocked if IMDb ID cannot be verified.
          }
        }

        if (reqSeqRef.current !== seq) return;
        setMovie({ ...detail, imdb_id: imdbId });
        setResolvedImdbId(imdbId);
        setLoading(false);
      } catch (err) {
        if (reqSeqRef.current !== seq) return;
        if (err instanceof TmdbClientError) {
          setError({ code: err.code, message: err.message });
        } else {
          setError({
            code: 'TMDB_UPSTREAM_ERROR',
            message:
              err instanceof Error ? err.message : 'Unable to load movie details.',
          });
        }
        setLoading(false);
      }
    };

    void run();
  }, [parsedTmdbId, reloadNonce, user?.uid]);

  if (isDirectImdb) {
    return (
      <Navigate
        to={`/movie/watch/${encodeURIComponent(decodedId.toLowerCase())}`}
        replace
      />
    );
  }

  if (!parsedTmdbId || parsedTmdbId <= 0) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <div className="kuro-liquid-glass rounded-[28px] p-8 sm:p-10 space-y-4">
          <AlertCircle className="mx-auto h-8 w-8 text-rose-400" />
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Movie not found
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            The requested movie identifier is invalid. Choose a title from the Movie catalog.
          </p>
          <div className="pt-2">
            <Link
              to="/movie"
              className="kuro-btn-primary inline-flex min-h-[44px] items-center gap-2 rounded-full px-6 text-sm font-semibold"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Browse Movies</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 pb-28 sm:px-6 sm:py-8 md:pb-12">
        <div className="kuro-skeleton h-10 w-36 rounded-full" />
        <div className="kuro-skeleton h-[260px] sm:h-[380px] w-full rounded-[28px]" />
        <div className="grid grid-cols-1 gap-6 md:grid-cols-[240px_1fr]">
          <div className="kuro-skeleton aspect-[2/3] w-44 md:w-full rounded-3xl" />
          <div className="space-y-4">
            <div className="kuro-skeleton h-9 w-2/3 rounded-full" />
            <div className="kuro-skeleton h-4 w-1/2 rounded-full" />
            <div className="kuro-skeleton h-24 w-full rounded-2xl" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !movie) {
    const isAuth = error?.code === 'AUTH_REQUIRED';
    const isMissingCreds = error?.code === 'TMDB_CREDENTIALS_MISSING';

    return (
      <div className="mx-auto max-w-2xl px-4 py-14 space-y-5">
        <Link
          to="/movie"
          className="kuro-btn-glass inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 text-xs font-semibold"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Movies</span>
        </Link>

        <div className="kuro-liquid-glass rounded-[28px] p-8 sm:p-10 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-violet-400/30 bg-violet-500/10 text-violet-500 dark:text-violet-300">
            {isAuth ? (
              <LogIn className="h-5 w-5" />
            ) : isMissingCreds ? (
              <KeyRound className="h-5 w-5 text-amber-400" />
            ) : (
              <AlertCircle className="h-5 w-5 text-rose-400" />
            )}
          </div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            {isAuth
              ? 'Sign in to view this movie'
              : isMissingCreds
                ? 'Movie catalog configuration required'
                : error?.code === 'TMDB_NOT_FOUND'
                  ? 'Movie not found'
                  : 'Unable to load movie details'}
          </h1>
          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {isMissingCreds
              ? 'Add TMDB_API_KEY or TMDB_TOKEN to the server environment to load live TMDB details and verified IMDb playback IDs.'
              : error?.message || 'Movie details could not be loaded right now.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            {isAuth ? (
              <button
                type="button"
                onClick={openAuthModal}
                className="kuro-btn-primary inline-flex min-h-[44px] items-center gap-2 rounded-full px-6 text-sm font-semibold"
              >
                <LogIn className="h-4 w-4" />
                <span>Sign In</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setReloadNonce((n) => n + 1)}
                className="kuro-btn-primary inline-flex min-h-[44px] items-center gap-2 rounded-full px-6 text-sm font-semibold"
              >
                <RefreshCw className="h-4 w-4" />
                <span>Retry</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const inWatchlist = isInWatchlist(getMovieWatchlistKey(movie.id));
  const backdropSrc =
    movie.backdrop_url ||
    getTmdbImageUrl(movie.backdrop_path, 'w1280') ||
    movie.poster_url ||
    undefined;
  const posterSrc =
    getTmdbImageUrl(movie.poster_path, 'w780') || movie.poster_url || undefined;
  const runtimeLabel = formatRuntime(movie.runtime);
  const scoreLabel =
    movie.vote_average > 0
      ? `★ ${movie.vote_average.toFixed(1)}${
          movie.vote_count > 0 ? ` (${movie.vote_count.toLocaleString()})` : ''
        }`
      : null;

  const metaParts = [
    movie.release_year ? String(movie.release_year) : null,
    runtimeLabel,
    movie.language_label || null,
    scoreLabel,
    movie.status && movie.status !== 'Released' ? movie.status : null,
  ].filter(Boolean);

  const genreTargetLang = PRIMARY_LANG_IDS.has(movie.original_language)
    ? movie.original_language
    : 'other';

  const spokenLanguagesText =
    movie.spoken_languages.length > 0
      ? movie.spoken_languages
          .map((l) => l.english_name || l.name || l.iso_639_1.toUpperCase())
          .join(', ')
      : movie.language_label || 'Unknown';

  const countriesText =
    movie.production_countries.length > 0
      ? movie.production_countries.map((c) => c.name).join(', ')
      : movie.origin_country.length > 0
        ? movie.origin_country.join(', ')
        : '—';

  const canPlay = isValidImdbId(resolvedImdbId);

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-5 pb-28 sm:px-6 sm:py-8 md:pb-12">
      <div>
        <Link
          to="/movie"
          className="kuro-btn-glass inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 text-xs font-semibold"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Movies</span>
        </Link>
      </div>

      {/* Hero Backdrop + Primary Identity */}
      <section className="kuro-liquid-glass overflow-hidden rounded-[28px] sm:rounded-[32px]">
        <div className="relative h-[220px] sm:h-[340px] md:h-[400px] w-full overflow-hidden bg-[#06070d]">
          <AnimeImage
            src={backdropSrc}
            alt={movie.title}
            variant="banner"
            priority
            className="h-full w-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#080912] via-[#080912]/40 to-transparent" />
        </div>

        <div className="relative -mt-20 sm:-mt-28 px-5 pb-7 sm:px-9 sm:pb-9">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-[220px_1fr] md:items-end lg:grid-cols-[240px_1fr]">
            <div className="kuro-card-glass-rim aspect-[2/3] w-36 sm:w-48 md:w-full overflow-hidden rounded-3xl shadow-2xl">
              <AnimeImage
                src={posterSrc}
                alt={movie.title}
                variant="poster"
                priority
                className="h-full w-full object-cover"
              />
            </div>

            <div className="space-y-3.5 md:pb-1">
              {movie.hindi_audio_verified === true ? (
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-amber-400">
                  Hindi Dubbed · Verified Audio
                </p>
              ) : movie.original_language === 'hi' ? (
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-violet-600 dark:text-violet-300">
                  Hindi Original
                </p>
              ) : null}

              <div className="space-y-1">
                <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 dark:text-white leading-[1.08] text-balance">
                  {movie.title}
                </h1>
                {movie.original_title &&
                  movie.original_title.toLowerCase() !== movie.title.toLowerCase() && (
                    <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300">
                      {movie.original_title}
                    </p>
                  )}
              </div>

              {movie.tagline && (
                <p className="text-sm italic text-slate-600 dark:text-slate-300/90">
                  &ldquo;{movie.tagline}&rdquo;
                </p>
              )}

              {metaParts.length > 0 && (
                <p className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 tabular-nums">
                  {metaParts.join(' · ')}
                </p>
              )}

              {movie.genres.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs font-semibold text-violet-700 dark:text-violet-300">
                  {movie.genres.map((genre) => (
                    <Link
                      key={genre.id}
                      to={`/movie?lang=${encodeURIComponent(genreTargetLang)}&genre=${genre.id}`}
                      className="underline-offset-4 hover:underline"
                    >
                      {genre.name}
                    </Link>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-2">
                {canPlay ? (
                  <Link
                    to={`/movie/watch/${movie.id}`}
                    className="kuro-btn-primary inline-flex min-h-[46px] items-center gap-2 rounded-full px-7 text-sm font-semibold whitespace-nowrap"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>Play Movie</span>
                  </Link>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="inline-flex min-h-[46px] cursor-not-allowed items-center gap-2 rounded-full border border-slate-300/60 bg-slate-200/60 px-7 text-sm font-semibold text-slate-500 dark:border-white/10 dark:bg-white/5 dark:text-slate-400"
                  >
                    <Play className="h-4 w-4" />
                    <span>Playback Unavailable</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void toggleWatchlist(movieToWatchlistSummary(movie))}
                  className="kuro-btn-glass inline-flex min-h-[46px] items-center gap-2 rounded-full px-5 text-sm font-semibold whitespace-nowrap"
                >
                  {inWatchlist ? (
                    <>
                      <Check className="h-4 w-4 text-emerald-500 dark:text-emerald-400" />
                      <span>In Watchlist</span>
                    </>
                  ) : (
                    <>
                      <Bookmark className="h-4 w-4" />
                      <span>Add to Watchlist</span>
                    </>
                  )}
                </button>
              </div>

              {!canPlay && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs sm:text-sm text-rose-700 dark:text-rose-200"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    TMDB does not list an IMDb ID for this title, so IMDbPlay streaming cannot be loaded.
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Overview & Structured Release Details */}
          <div className="mt-8 grid grid-cols-1 gap-8 border-t border-slate-200/70 pt-7 dark:border-white/10 lg:grid-cols-[1.5fr_1fr]">
            <div className="space-y-2.5">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Synopsis
              </h2>
              <p className="text-sm sm:text-base leading-relaxed text-slate-700 dark:text-slate-300">
                {movie.overview || 'No description is available for this movie on TMDB.'}
              </p>
            </div>

            <dl className="grid grid-cols-2 gap-x-5 gap-y-4 text-xs sm:text-sm">
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Release Date</dt>
                <dd className="mt-0.5 font-semibold text-slate-900 dark:text-white">
                  {formatReleaseDate(movie.release_date)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Original Language</dt>
                <dd className="mt-0.5 font-semibold text-slate-900 dark:text-white">
                  {movie.language_label}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-slate-500 dark:text-slate-400">Audio Languages</dt>
                <dd className="mt-0.5 font-semibold text-slate-900 dark:text-white">
                  {spokenLanguagesText}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-slate-500 dark:text-slate-400">Production Countries</dt>
                <dd className="mt-0.5 font-semibold text-slate-900 dark:text-white">
                  {countriesText}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">IMDb ID</dt>
                <dd className="mt-0.5 font-mono text-xs font-semibold text-slate-900 dark:text-white">
                  {resolvedImdbId || 'Not available'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Server</dt>
                <dd className="mt-0.5 font-semibold text-slate-900 dark:text-white">
                  IMDbPlay
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </section>

      {/* Similar Movies */}
      {movie.similar.length > 0 && (
        <MovieSection
          title="Similar Movies"
          subtitle="Recommended titles sorted with Hindi priority first"
          items={movie.similar}
        />
      )}
    </div>
  );
};
