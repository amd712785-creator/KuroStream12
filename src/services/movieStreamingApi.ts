import {
  getBackendApiOrigin,
  isNativeCapacitorRuntime,
  logApiDiagnostic,
  resolveApiUrl,
} from '@/src/config/env';
import { authorizedApiFetch } from '@/src/services/authorizedFetch';
import { parseSafeJsonResponse } from '@/src/utils/responseHelpers';
import { classifyStreamType } from '@/src/utils/streamClassification';
import type {
  AnimeSummary,
  MovieDiscoverSort,
  MovieLanguageFilter,
  MovieSectionId,
  MovieSourceHealthItem,
  MovieSourceId,
  MovieStreamsApiResponse,
  ParsedStreamResult,
  StreamFetchError,
  StreamSource,
  StreamSubtitle,
  TmdbApiErrorCode,
  TmdbExternalIds,
  TmdbGenre,
  TmdbHomeCatalogResponse,
  TmdbMovie,
  TmdbMovieDetails,
  TmdbMoviePageResponse,
} from '@/src/types/anime';

export const TMDB_IMAGE_BASE_URL = 'https://image.tmdb.org/t/p';
export const MOVIE_WATCHLIST_ID_OFFSET = 9_000_000_000;

export const MOVIE_LANGUAGE_FILTERS: Array<{ id: MovieLanguageFilter; label: string }> = [
  { id: 'hi', label: 'Hindi' },
  { id: 'bn', label: 'Bengali' },
  { id: 'en', label: 'English' },
  { id: 'ja', label: 'Japanese' },
  { id: 'ko', label: 'Korean' },
  { id: 'ta', label: 'Tamil' },
  { id: 'te', label: 'Telugu' },
  { id: 'ml', label: 'Malayalam' },
  { id: 'other', label: 'Other Languages' },
];

export const MOVIE_SECTION_TITLES: Record<MovieSectionId, string> = {
  hindi: 'Hindi Movies',
  'trending-hindi': 'Trending Hindi Movies',
  'popular-hindi': 'Popular Hindi Movies',
  'latest-hindi': 'Latest Hindi Movies',
  'hindi-dubbed': 'Hindi Dubbed Movies',
  bollywood: 'Bollywood Movies',
  'south-hindi-dubbed': 'South Indian Hindi Dubbed Movies',
  'hollywood-hindi-dubbed': 'Hollywood Hindi Dubbed Movies',
  action: 'Action Movies',
  romantic: 'Romantic Movies',
  comedy: 'Comedy Movies',
  all: 'All Movies',
  international: 'International Movies',
};

export const MOVIE_STREAM_SOURCES: Array<{
  id: MovieSourceId;
  name: string;
  domain: string;
}> = [{ id: 'imdbplay', name: 'IMDbPlay', domain: 'proxy.garageband.rocks' }];

export function isMovieSourceId(val: string): val is MovieSourceId {
  return MOVIE_STREAM_SOURCES.some((s) => s.id === val);
}

export function isValidImdbId(val: string | null | undefined): val is string {
  return typeof val === 'string' && /^tt\d{5,10}$/i.test(val.trim());
}

export function getTmdbImageUrl(
  path: string | null | undefined,
  size: 'w185' | 'w342' | 'w500' | 'w780' | 'w1280' | 'original' = 'w500'
): string | null {
  if (!path || typeof path !== 'string') return null;
  const trimmed = path.trim();
  if (!/^\/[a-zA-Z0-9._-]+$/.test(trimmed)) return null;
  return `${TMDB_IMAGE_BASE_URL}/${size}${trimmed}`;
}

export function getMovieWatchlistKey(tmdbId: number): number {
  return MOVIE_WATCHLIST_ID_OFFSET + Math.floor(tmdbId);
}

export function movieToWatchlistSummary(movie: TmdbMovie): AnimeSummary {
  const posterLarge =
    movie.poster_url || getTmdbImageUrl(movie.poster_path, 'w500') || '';
  const posterExtraLarge =
    getTmdbImageUrl(movie.poster_path, 'w780') || posterLarge;
  const posterMedium =
    getTmdbImageUrl(movie.poster_path, 'w342') || posterLarge;

  return {
    id: getMovieWatchlistKey(movie.id),
    title: {
      english: movie.title,
      romaji: movie.original_title || movie.title,
      native: movie.original_title || movie.title,
    },
    coverImage: {
      extraLarge: posterExtraLarge || null,
      large: posterLarge || null,
      medium: posterMedium || null,
    },
    bannerImage:
      movie.backdrop_url || getTmdbImageUrl(movie.backdrop_path, 'w1280') || null,
    format: 'TMDB_MOVIE',
    episodes: 1,
    seasonYear: movie.release_year,
    averageScore:
      movie.vote_average > 0
        ? Math.min(100, Math.round(movie.vote_average * 10))
        : null,
    genres: movie.genre_names,
  };
}

export class TmdbClientError extends Error {
  readonly code: TmdbApiErrorCode;
  readonly statusCode: number;

  constructor(code: TmdbApiErrorCode, statusCode: number, message: string) {
    super(message);
    this.name = 'TmdbClientError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

interface TmdbErrorPayload {
  success?: boolean;
  code?: string;
  error?: string;
}

const KNOWN_TMDB_CODES = new Set<TmdbApiErrorCode>([
  'AUTH_REQUIRED',
  'TMDB_CREDENTIALS_MISSING',
  'TMDB_INVALID_PARAM',
  'TMDB_AUTH_FAILED',
  'TMDB_NOT_FOUND',
  'TMDB_UPSTREAM_ERROR',
]);

async function tmdbAuthorizedRequest<T>(
  endpointPath: string,
  timeoutMs = 20000
): Promise<T> {
  const resolved = resolveApiUrl(endpointPath);
  let res: Response;
  try {
    res = await authorizedApiFetch(resolved, { timeoutMs, retries: 1 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unable to reach the movie catalog server.';
    logApiDiagnostic('TmdbCatalog', resolved, { message });
    throw new TmdbClientError('TMDB_UPSTREAM_ERROR', 502, message);
  }

  const parsed = await parseSafeJsonResponse<T & TmdbErrorPayload>(res);
  const payload = parsed.data;
  const payloadCode =
    payload?.code && KNOWN_TMDB_CODES.has(payload.code as TmdbApiErrorCode)
      ? (payload.code as TmdbApiErrorCode)
      : null;

  if (!res.ok || !parsed.ok || !payload || payload.success === false) {
    if (res.status === 401 && payloadCode !== 'TMDB_AUTH_FAILED') {
      throw new TmdbClientError(
        'AUTH_REQUIRED',
        401,
        'Sign in to your CINEFLIX account to browse and play movies.'
      );
    }
    if (payloadCode === 'TMDB_CREDENTIALS_MISSING') {
      const targetHint = isNativeCapacitorRuntime()
        ? ` on ${getBackendApiOrigin()}`
        : '';
      throw new TmdbClientError(
        'TMDB_CREDENTIALS_MISSING',
        503,
        `TMDB server credentials are not configured${targetHint}. Add TMDB_API_KEY or TMDB_TOKEN to that backend's environment variables and redeploy.`
      );
    }
    if (res.status === 503) {
      throw new TmdbClientError(
        'TMDB_UPSTREAM_ERROR',
        503,
        payload?.error ||
          'The movie catalog backend is temporarily unavailable (HTTP 503). Please retry shortly.'
      );
    }
    if (res.status === 404 || payloadCode === 'TMDB_NOT_FOUND') {
      throw new TmdbClientError(
        'TMDB_NOT_FOUND',
        404,
        payload?.error || 'This movie could not be found.'
      );
    }
    if (res.status === 400 || payloadCode === 'TMDB_INVALID_PARAM') {
      throw new TmdbClientError(
        'TMDB_INVALID_PARAM',
        400,
        payload?.error || 'Invalid movie request parameters.'
      );
    }
    throw new TmdbClientError(
      payloadCode || 'TMDB_UPSTREAM_ERROR',
      res.status || 502,
      payload?.error || 'Unable to load movie catalog data right now.'
    );
  }

  return payload;
}

export async function fetchTmdbHomeCatalog(): Promise<TmdbHomeCatalogResponse> {
  return tmdbAuthorizedRequest<TmdbHomeCatalogResponse>('/api/tmdb/home', 32000);
}

export async function fetchTmdbGenres(language = 'en-US'): Promise<TmdbGenre[]> {
  const params = new URLSearchParams({ language });
  const data = await tmdbAuthorizedRequest<{ success: true; genres: TmdbGenre[] }>(
    `/api/tmdb/genres?${params.toString()}`
  );
  return data.genres || [];
}

export async function fetchTmdbSectionPage(
  sectionId: MovieSectionId,
  page = 1
): Promise<TmdbMoviePageResponse> {
  const params = new URLSearchParams({ page: String(Math.max(1, Math.floor(page))) });
  return tmdbAuthorizedRequest<TmdbMoviePageResponse>(
    `/api/tmdb/section/${encodeURIComponent(sectionId)}?${params.toString()}`,
    28000
  );
}

export async function discoverTmdbMovies(options: {
  lang: MovieLanguageFilter;
  sort?: MovieDiscoverSort;
  genreId?: number | null;
  page?: number;
}): Promise<TmdbMoviePageResponse> {
  const params = new URLSearchParams({
    lang: options.lang,
    sort: options.sort || 'popular',
    page: String(Math.max(1, Math.floor(options.page || 1))),
  });
  if (options.genreId && options.genreId > 0) {
    params.set('genre', String(options.genreId));
  }
  return tmdbAuthorizedRequest<TmdbMoviePageResponse>(
    `/api/tmdb/discover?${params.toString()}`
  );
}

export async function fetchTmdbPopularMovies(
  page = 1,
  language = 'en-US',
  hindiFirst = true
): Promise<TmdbMoviePageResponse> {
  const params = new URLSearchParams({
    page: String(Math.max(1, Math.floor(page))),
    language,
    hindiFirst: hindiFirst ? '1' : '0',
  });
  return tmdbAuthorizedRequest<TmdbMoviePageResponse>(
    `/api/tmdb/movie/popular?${params.toString()}`
  );
}

export async function fetchTmdbTrendingMovies(
  page = 1,
  language = 'en-US',
  hindiFirst = true
): Promise<TmdbMoviePageResponse> {
  const params = new URLSearchParams({
    page: String(Math.max(1, Math.floor(page))),
    language,
    hindiFirst: hindiFirst ? '1' : '0',
  });
  return tmdbAuthorizedRequest<TmdbMoviePageResponse>(
    `/api/tmdb/trending/movie/day?${params.toString()}`
  );
}

export async function fetchTmdbTopRatedMovies(
  page = 1,
  language = 'en-US',
  hindiFirst = true
): Promise<TmdbMoviePageResponse> {
  const params = new URLSearchParams({
    page: String(Math.max(1, Math.floor(page))),
    language,
    hindiFirst: hindiFirst ? '1' : '0',
  });
  return tmdbAuthorizedRequest<TmdbMoviePageResponse>(
    `/api/tmdb/movie/top_rated?${params.toString()}`
  );
}

export async function searchTmdbMovies(options: {
  query: string;
  lang?: MovieLanguageFilter | null;
  page?: number;
}): Promise<TmdbMoviePageResponse> {
  const params = new URLSearchParams({
    query: options.query.trim(),
    page: String(Math.max(1, Math.floor(options.page || 1))),
  });
  if (options.lang) {
    params.set('lang', options.lang);
  }
  return tmdbAuthorizedRequest<TmdbMoviePageResponse>(
    `/api/tmdb/search/movie?${params.toString()}`
  );
}

export async function fetchTmdbMovieDetails(
  movieId: number,
  language = 'en-US'
): Promise<TmdbMovieDetails> {
  const params = new URLSearchParams({ language });
  const data = await tmdbAuthorizedRequest<{
    success: true;
    movie: TmdbMovieDetails;
  }>(`/api/tmdb/movie/${encodeURIComponent(String(movieId))}?${params.toString()}`);
  return data.movie;
}

export async function fetchTmdbMovieExternalIds(
  movieId: number
): Promise<TmdbExternalIds> {
  return tmdbAuthorizedRequest<TmdbExternalIds & { success: true }>(
    `/api/tmdb/movie/${encodeURIComponent(String(movieId))}/external_ids`
  );
}

export async function fetchTmdbSimilarMovies(
  movieId: number,
  page = 1,
  language = 'en-US'
): Promise<TmdbMoviePageResponse> {
  const params = new URLSearchParams({
    page: String(Math.max(1, Math.floor(page))),
    language,
  });
  return tmdbAuthorizedRequest<TmdbMoviePageResponse>(
    `/api/tmdb/movie/${encodeURIComponent(String(movieId))}/similar?${params.toString()}`
  );
}

export async function fetchMovieSourcesHealth(
  refresh = false
): Promise<MovieSourceHealthItem[]> {
  const endpoint = `/api/movies/sources${refresh ? '?refresh=1' : ''}`;
  const resolved = resolveApiUrl(endpoint);
  try {
    const res = await authorizedApiFetch(resolved, { timeoutMs: 12000 });
    const parsed = await parseSafeJsonResponse<{
      success?: boolean;
      sources?: MovieSourceHealthItem[];
    }>(res);
    if (parsed.ok && parsed.data?.sources) {
      return parsed.data.sources;
    }
    return [];
  } catch (err) {
    logApiDiagnostic('MovieSources', resolved, {
      message: err instanceof Error ? err.message : 'Unable to probe IMDbPlay source',
    });
    return [];
  }
}

export interface MovieStreamsFetchOutcome {
  streamData: ParsedStreamResult | null;
  response: MovieStreamsApiResponse | null;
  error: StreamFetchError | null;
  endpointUrl: string;
}

export async function fetchMovieStreams(options: {
  tmdbId?: number | null;
  imdbId?: string | null;
  anilistId?: number | null;
  title?: string | null;
  romajiTitle?: string | null;
  year?: number | null;
  source?: MovieSourceId;
  refresh?: boolean;
}): Promise<MovieStreamsFetchOutcome> {
  const params = new URLSearchParams();
  if (options.tmdbId && Number.isSafeInteger(options.tmdbId) && options.tmdbId > 0) {
    params.set('tmdbId', String(options.tmdbId));
  }
  if (options.imdbId) params.set('imdbId', options.imdbId.trim().toLowerCase());
  if (options.anilistId && options.anilistId > 0) {
    params.set('anilistId', String(options.anilistId));
  }
  if (options.title) params.set('title', options.title);
  if (options.romajiTitle) params.set('romajiTitle', options.romajiTitle);
  if (options.year && options.year > 1870) params.set('year', String(options.year));
  params.set('source', options.source || 'imdbplay');
  if (options.refresh) params.set('refresh', '1');

  const endpointUrl = resolveApiUrl(`/api/movies/streams?${params.toString()}`);

  try {
    const res = await authorizedApiFetch(endpointUrl, { timeoutMs: 28000, retries: 1 });
    const parsed = await parseSafeJsonResponse<MovieStreamsApiResponse>(res);

    if (!parsed.ok || !parsed.data) {
      return {
        streamData: null,
        response: null,
        endpointUrl,
        error: {
          statusCode: res.status || 502,
          endpointUrl,
          message:
            res.status === 401
              ? 'Sign in to your CINEFLIX account to play movies on IMDbPlay.'
              : 'Failed to connect to the IMDbPlay movie stream service.',
        },
      };
    }

    const payload = parsed.data;
    if (!payload.success || !Array.isArray(payload.streams) || payload.streams.length === 0) {
      return {
        streamData: null,
        response: payload,
        endpointUrl,
        error: {
          statusCode: res.status === 200 ? 404 : res.status || 404,
          endpointUrl,
          message:
            payload.error ||
            'IMDbPlay stream is currently unavailable for this movie.',
        },
      };
    }

    const sources: StreamSource[] = payload.streams.map((s) => {
      const classified = classifyStreamType(s.url, s.isM3U8, s.type);
      return {
        url: s.url,
        quality: s.quality || 'IMDbPlay Embed Player',
        type: classified,
        isM3U8: classified === 'hls',
        language: s.language,
        provider: s.provider,
        headers: s.headers,
      };
    });

    const subtitles: StreamSubtitle[] = (payload.subtitles || []).map((sub) => {
      const needsProxy =
        sub.url.startsWith('http') && !sub.url.includes('/api/anime/proxy');
      const finalUrl = needsProxy
        ? resolveApiUrl(
            `/api/anime/proxy?url=${encodeURIComponent(sub.url)}&referer=none`
          )
        : resolveApiUrl(sub.url);
      return {
        url: finalUrl,
        lang: sub.lang || 'en',
        label: sub.label || 'Subtitles',
      };
    });

    const streamData: ParsedStreamResult = {
      sources,
      subtitles,
      servers: payload.sources.map((src) => ({ name: src.name })),
      headers: payload.headers,
      providerSource: payload.selectedSourceName || 'IMDbPlay',
      matchedAnimeTitle: payload.metadata?.title,
      rawResponse: payload,
    };

    return {
      streamData,
      response: payload,
      error: null,
      endpointUrl,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'IMDbPlay network error.';
    logApiDiagnostic('MovieStreams', endpointUrl, { message });
    return {
      streamData: null,
      response: null,
      endpointUrl,
      error: {
        statusCode: 502,
        endpointUrl,
        message,
      },
    };
  }
}
