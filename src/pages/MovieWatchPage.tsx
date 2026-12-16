import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Bookmark,
  Check,
  Film,
  Info,
  KeyRound,
  LogIn,
  RotateCcw,
} from 'lucide-react';
import { AnimeImage } from '@/src/components/AnimeImage';
import { KidsModeRestrictedNotice } from '@/src/components/KidsModeRestrictedNotice';
import { MovieSection } from '@/src/components/MovieSection';
import { MovieSourceSelector } from '@/src/components/MovieSourceSelector';
import { ProfileSwitcherModal } from '@/src/components/ProfileSwitcherModal';
import { VideoPlayer } from '@/src/components/VideoPlayer';
import { useAuth } from '@/src/context/AuthContext';
import {
  TmdbClientError,
  fetchMovieSourcesHealth,
  fetchMovieStreams,
  fetchTmdbMovieDetails,
  fetchTmdbMovieExternalIds,
  getMovieWatchlistKey,
  getTmdbImageUrl,
  isValidImdbId,
  movieToWatchlistSummary,
} from '@/src/services/movieStreamingApi';
import { useAppFullscreen } from '@/src/services/fullscreenBridge';
import { isKidsRestrictedMovie, isKidsRestrictedTitle } from '@/src/utils/kidsFilter';
import type {
  MovieSourceHealthItem,
  MovieSourceOverview,
  ParsedStreamResult,
  StreamFetchError,
  TmdbApiErrorCode,
  TmdbMovieDetails,
} from '@/src/types/anime';

function stableMovieNumericId(id: string): number {
  let hash = 2166136261;
  for (let i = 0; i < id.length; i++) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash) || 950001;
}

function formatRuntime(minutes: number | null): string | null {
  if (!minutes || !Number.isFinite(minutes) || minutes <= 0) return null;
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

export const MovieWatchPage: React.FC = () => {
  const { movieId } = useParams<{ movieId: string }>();
  const [searchParams] = useSearchParams();
  const decodedId = movieId ? decodeURIComponent(movieId).trim() : '';
  const queryTitle = searchParams.get('title')?.trim() || '';

  const parsedTmdbId = /^\d{1,10}$/.test(decodedId) ? Number(decodedId) : null;
  const parsedImdbId = isValidImdbId(decodedId) ? decodedId.toLowerCase() : null;
  const anilistMatch = decodedId.match(/^al-(\d{1,9})$/i);
  const parsedAnilistId = anilistMatch ? Number(anilistMatch[1]) : null;
  const isValidIdentifier = Boolean(
    (parsedTmdbId && parsedTmdbId > 0) || parsedImdbId || parsedAnilistId
  );

  const { preferences, user, openAuthModal, isInWatchlist, toggleWatchlist, isKidsProfile } = useAuth();
  const [profileSwitcherOpen, setProfileSwitcherOpen] = useState(false);
  const appFullscreen = useAppFullscreen();

  const [movie, setMovie] = useState<TmdbMovieDetails | null>(null);
  const [metadataError, setMetadataError] = useState<{
    code: TmdbApiErrorCode;
    message: string;
  } | null>(null);
  const [streamData, setStreamData] = useState<ParsedStreamResult | null>(null);
  const [streamError, setStreamError] = useState<StreamFetchError | null>(null);
  const [loadingStream, setLoadingStream] = useState(isValidIdentifier);
  const [sourceOverviews, setSourceOverviews] = useState<MovieSourceOverview[]>([]);
  const [sourceHealth, setSourceHealth] = useState<MovieSourceHealthItem[]>([]);
  const [resolvedImdbId, setResolvedImdbId] = useState<string | null>(parsedImdbId);
  const [resolvedTitle, setResolvedTitle] = useState<string>(
    queryTitle || (parsedImdbId ? `IMDb · ${parsedImdbId}` : 'Movie')
  );

  const reqSeqRef = useRef(0);

  useEffect(() => {
    let active = true;
    fetchMovieSourcesHealth(false).then((list) => {
      if (active) setSourceHealth(list);
    });
    return () => {
      active = false;
    };
  }, [user?.uid]);

  const loadPlayback = useCallback(
    async (refresh = false): Promise<boolean> => {
      if (!isValidIdentifier) return false;
      const reqId = ++reqSeqRef.current;

      setLoadingStream(true);
      setStreamError(null);
      setMetadataError(null);

      let targetImdbId: string | null = parsedImdbId;
      let targetTitle: string | undefined = queryTitle || undefined;
      let targetYear: number | undefined;

      if (parsedTmdbId && parsedTmdbId > 0) {
        try {
          const detail = await fetchTmdbMovieDetails(parsedTmdbId, 'en-US');
          if (reqSeqRef.current !== reqId) return false;

          targetTitle = detail.title;
          targetYear = detail.release_year || undefined;
          setResolvedTitle(detail.title);

          let verifiedImdb = isValidImdbId(detail.imdb_id)
            ? detail.imdb_id.trim().toLowerCase()
            : null;

          if (!verifiedImdb) {
            const ext = await fetchTmdbMovieExternalIds(parsedTmdbId);
            if (reqSeqRef.current !== reqId) return false;
            verifiedImdb = isValidImdbId(ext.imdb_id)
              ? ext.imdb_id.trim().toLowerCase()
              : null;
          }

          setMovie({ ...detail, imdb_id: verifiedImdb });
          setResolvedImdbId(verifiedImdb);

          if (!verifiedImdb) {
            setStreamData(null);
            setSourceOverviews([
              {
                id: 'imdbplay',
                name: 'IMDbPlay',
                status: 'unavailable',
                streamCount: 0,
                subtitleCount: 0,
                latencyMs: 0,
                note: 'No IMDb ID is listed for this title on TMDB.',
              },
            ]);
            setStreamError({
              statusCode: 404,
              endpointUrl: `/api/tmdb/movie/${parsedTmdbId}/external_ids`,
              message:
                'This movie does not have an IMDb ID listed on TMDB, so IMDbPlay playback is unavailable.',
            });
            setLoadingStream(false);
            return false;
          }

          targetImdbId = verifiedImdb;
        } catch (err) {
          if (reqSeqRef.current !== reqId) return false;
          const clientErr =
            err instanceof TmdbClientError
              ? { code: err.code, message: err.message }
              : {
                  code: 'TMDB_UPSTREAM_ERROR' as TmdbApiErrorCode,
                  message:
                    err instanceof Error
                      ? err.message
                      : 'Unable to load movie metadata before playback.',
                };
          setMetadataError(clientErr);
          setStreamData(null);
          setStreamError({
            statusCode: err instanceof TmdbClientError ? err.statusCode : 502,
            endpointUrl: `/api/tmdb/movie/${parsedTmdbId}`,
            message: clientErr.message,
          });
          setLoadingStream(false);
          return false;
        }
      }

      const outcome = await fetchMovieStreams({
        tmdbId: parsedTmdbId,
        imdbId: targetImdbId,
        anilistId: parsedAnilistId,
        title: targetTitle,
        year: targetYear,
        source: 'imdbplay',
        refresh,
      });

      if (reqSeqRef.current !== reqId) return false;

      if (outcome.response) {
        setSourceOverviews(outcome.response.sources || []);
        if (isValidImdbId(outcome.response.metadata?.imdbId)) {
          setResolvedImdbId(outcome.response.metadata.imdbId.toLowerCase());
        }
        if (outcome.response.metadata?.title && !targetTitle) {
          setResolvedTitle(outcome.response.metadata.title);
        }
      }

      if (outcome.streamData) {
        setStreamData(outcome.streamData);
        setStreamError(null);
        setLoadingStream(false);
        return true;
      }

      setStreamData(null);
      setStreamError(
        outcome.error || {
          statusCode: 404,
          endpointUrl: outcome.endpointUrl,
          message: 'IMDbPlay stream is currently unavailable for this movie.',
        }
      );
      setLoadingStream(false);
      return false;
    },
    [isValidIdentifier, parsedAnilistId, parsedImdbId, parsedTmdbId, queryTitle]
  );

  useEffect(() => {
    setMovie(null);
    setMetadataError(null);
    setStreamData(null);
    setStreamError(null);
    setSourceOverviews([]);
    setResolvedImdbId(parsedImdbId);
    setResolvedTitle(
      queryTitle || (parsedImdbId ? `IMDb · ${parsedImdbId}` : 'Movie')
    );
    window.scrollTo({ top: 0 });
  }, [decodedId, parsedImdbId, queryTitle]);

  useEffect(() => {
    if (!isValidIdentifier) {
      setLoadingStream(false);
      return;
    }
    void loadPlayback(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [decodedId, isValidIdentifier, user?.uid]);

  const handleRefreshProbe = async () => {
    const freshHealth = await fetchMovieSourcesHealth(true);
    setSourceHealth(freshHealth);
    await loadPlayback(true);
  };

  const deterministicNumericId = useMemo(
    () => stableMovieNumericId(decodedId),
    [decodedId]
  );

  if (!isValidIdentifier) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        <div className="kuro-liquid-glass rounded-[28px] p-8 sm:p-10 space-y-4">
          <AlertCircle className="mx-auto h-8 w-8 text-rose-400" />
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Invalid movie identifier
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Select a movie from the catalog to start playback on IMDbPlay.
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

  if (
    metadataError &&
    (metadataError.code === 'AUTH_REQUIRED' ||
      metadataError.code === 'TMDB_CREDENTIALS_MISSING')
  ) {
    const isAuth = metadataError.code === 'AUTH_REQUIRED';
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
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-violet-400/30 bg-violet-500/10 text-violet-400">
            {isAuth ? (
              <LogIn className="h-5 w-5" />
            ) : (
              <KeyRound className="h-5 w-5 text-amber-400" />
            )}
          </div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            {isAuth ? 'Sign in to watch movies' : 'Movie catalog configuration required'}
          </h1>
          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {isAuth
              ? 'Sign in with your CINEFLIX account to resolve verified IMDb metadata and stream on IMDbPlay.'
              : metadataError.message}
          </p>
          <div className="pt-1">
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
                onClick={() => void loadPlayback(true)}
                className="kuro-btn-primary inline-flex min-h-[44px] items-center gap-2 rounded-full px-6 text-sm font-semibold"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Retry</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (
    isKidsProfile &&
    ((movie && isKidsRestrictedMovie(movie)) || isKidsRestrictedTitle(resolvedTitle))
  ) {
    return (
      <>
        <KidsModeRestrictedNotice
          title={movie?.title || resolvedTitle}
          backTo="/movie"
          backLabel="Back to Movies"
          onSwitchProfile={() => setProfileSwitcherOpen(true)}
        />
        <ProfileSwitcherModal
          isOpen={profileSwitcherOpen}
          onClose={() => setProfileSwitcherOpen(false)}
        />
      </>
    );
  }

  const backHref = parsedTmdbId ? `/movie/${parsedTmdbId}` : '/movie';
  const backLabel = parsedTmdbId ? 'Movie Details' : 'Back to Movies';
  const inWatchlist = movie ? isInWatchlist(getMovieWatchlistKey(movie.id)) : false;
  const posterSrc = movie
    ? getTmdbImageUrl(movie.poster_path, 'w342') || movie.poster_url || undefined
    : undefined;
  const metaParts = movie
    ? [
        movie.release_year ? String(movie.release_year) : null,
        formatRuntime(movie.runtime),
        movie.language_label || null,
        movie.vote_average > 0 ? `★ ${movie.vote_average.toFixed(1)}` : null,
      ].filter(Boolean)
    : [];

  return (
    <div
      className={
        appFullscreen
          ? 'min-h-screen w-full bg-black'
          : 'mx-auto max-w-6xl space-y-6 px-4 py-5 pb-28 sm:px-6 sm:py-7 md:pb-12'
      }
    >
      {!appFullscreen && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to={backHref}
            className="kuro-glass-chip-dark inline-flex min-h-[42px] items-center gap-1.5 rounded-full px-4 text-xs font-semibold whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{backLabel}</span>
          </Link>

          <button
            type="button"
            onClick={() => void loadPlayback(true)}
            className="kuro-crimson-pill inline-flex min-h-[42px] items-center gap-1.5 rounded-full px-4 text-xs font-bold whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reload Stream</span>
          </button>
        </div>
      )}

      {/* Existing Responsive KuroStream Video Player */}
      <VideoPlayer
        streamData={streamData}
        streamError={streamError}
        loading={loadingStream}
        episodeKey={`movie-${decodedId}-${deterministicNumericId}`}
        logicalEpisodeKey={`movie-${decodedId}`}
        episodeTitle={resolvedTitle}
        animeTitle={resolvedTitle}
        episodeSubtitle={resolvedImdbId ? `IMDb · ${resolvedImdbId}` : 'IMDbPlay'}
        autoNext={false}
        hasNextEpisode={false}
        activeServerLabel="IMDbPlay"
        loadingMessage={
          resolvedImdbId
            ? `Loading IMDbPlay (${resolvedImdbId})...`
            : `Resolving IMDb ID for ${resolvedTitle}...`
        }
        preferredQuality={preferences.defaultQuality}
        onRefreshStream={() => loadPlayback(true)}
        onRetry={() => void loadPlayback(true)}
      />

      {!appFullscreen && (
        <>
          <MovieSourceSelector
            selectedChoice="imdbplay"
            activeResolvedLabel="IMDbPlay"
            loading={loadingStream}
            showAnimeWorldOption={false}
            sourceOverviews={sourceOverviews}
            sourceHealth={sourceHealth}
            resolvedImdbId={resolvedImdbId}
            onSelectSource={() => void loadPlayback(true)}
            onRefreshProbe={() => void handleRefreshProbe()}
          />

          {movie ? (
            <section className="kuro-liquid-glass flex flex-col gap-5 rounded-3xl p-5 sm:flex-row sm:items-start sm:p-6">
              <Link
                to={`/movie/${movie.id}`}
                className="kuro-card-glass-rim aspect-[2/3] w-28 sm:w-32 shrink-0 overflow-hidden rounded-2xl"
              >
                <AnimeImage
                  src={posterSrc}
                  alt={movie.title}
                  variant="poster"
                  className="h-full w-full object-cover"
                />
              </Link>

              <div className="min-w-0 flex-1 space-y-2.5">
                {movie.hindi_audio_verified === true && (
                  <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-amber-400">
                    Hindi Dubbed · Verified Audio
                  </p>
                )}

                <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  {movie.title}
                </h1>

                {metaParts.length > 0 && (
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 tabular-nums">
                    {metaParts.join(' · ')}
                  </p>
                )}

                {movie.overview && (
                  <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400 line-clamp-3">
                    {movie.overview}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => void toggleWatchlist(movieToWatchlistSummary(movie))}
                    className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 text-xs font-semibold ${
                      inWatchlist ? 'kuro-crimson-pill' : 'kuro-glass-chip-dark'
                    }`}
                  >
                    {inWatchlist ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        <span>In My List</span>
                      </>
                    ) : (
                      <>
                        <Bookmark className="h-3.5 w-3.5" />
                        <span>+ My List</span>
                      </>
                    )}
                  </button>

                  <Link
                    to={`/movie/${movie.id}`}
                    className="kuro-glass-chip-dark inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 text-xs font-semibold"
                  >
                    <Info className="h-3.5 w-3.5" />
                    <span>Full Details</span>
                  </Link>
                </div>
              </div>
            </section>
          ) : (
            <section className="kuro-liquid-glass flex flex-wrap items-center justify-between gap-3 rounded-3xl p-4 sm:p-5">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-violet-500/30 bg-violet-500/10 text-violet-600 dark:text-violet-300">
                  <Film className="h-4.5 w-4.5" />
                </div>
                <div className="min-w-0">
                  <h1 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                    {resolvedTitle}
                  </h1>
                  {resolvedImdbId && (
                    <p className="font-mono text-xs text-slate-600 dark:text-slate-400">
                      IMDb · {resolvedImdbId}
                    </p>
                  )}
                </div>
              </div>
              <Link
                to="/movie"
                className="kuro-btn-glass inline-flex min-h-[40px] items-center rounded-full px-4 text-xs font-semibold"
              >
                Browse Movies
              </Link>
            </section>
          )}

          {movie && movie.similar.length > 0 && (
            <MovieSection
              title="Similar Movies"
              subtitle="Up next — Hindi titles prioritized first"
              items={movie.similar}
            />
          )}
        </>
      )}
    </div>
  );
};
