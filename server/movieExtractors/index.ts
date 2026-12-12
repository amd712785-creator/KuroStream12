import {
  MOVIE_BROWSER_UA,
  detectParkedDomainSignal,
  fetchFollowingSafeRedirects,
} from './http';
import { extractIMDbPlayMovie } from './imdbplay';
import { resolveMovieMetadata } from './metadata';
import {
  MOVIE_SOURCE_META,
  MOVIE_SOURCE_ORDER,
  type MovieAggregateResult,
  type MovieExtractorResult,
  type MovieSourceId,
  type MovieSourceStatusSummary,
  type ResolvedMovieMetadata,
} from './types';

export * from './types';
export { resolveMovieMetadata } from './metadata';

interface CacheItem<T> {
  expiresAt: number;
  data: T;
}

const sourceProbeCache = new Map<string, CacheItem<MovieSourceStatusSummary[]>>();
const movieStreamCache = new Map<string, CacheItem<MovieAggregateResult>>();

export function isValidMovieSourceId(raw: unknown): raw is MovieSourceId {
  return (
    typeof raw === 'string' &&
    (MOVIE_SOURCE_ORDER as string[]).includes(raw.trim().toLowerCase())
  );
}

async function probeSingleSourceHealth(
  sourceId: MovieSourceId
): Promise<MovieSourceStatusSummary> {
  const meta = MOVIE_SOURCE_META[sourceId];
  const checkedAt = new Date().toISOString();
  const started = Date.now();

  try {
    const probe = await fetchFollowingSafeRedirects(
      'https://proxy.garageband.rocks/embed/movie/tt1375666',
      {
        method: 'GET',
        headers: {
          Referer: 'https://proxy.garageband.rocks/',
          'User-Agent': MOVIE_BROWSER_UA,
        },
      },
      5500,
      3
    );
    const html = await probe.response.text();
    const parked = detectParkedDomainSignal(probe.finalUrl, html);
    return {
      ...meta,
      status: !parked && probe.response.ok ? 'embed_only' : 'unavailable',
      note:
        !parked && probe.response.ok
          ? 'Live (IMDb ID embed player)'
          : parked || `HTTP ${probe.response.status}`,
      latencyMs: Date.now() - started,
      checkedAt,
    };
  } catch (err) {
    return {
      ...meta,
      status: 'unavailable',
      note: err instanceof Error ? err.message : 'IMDbPlay probe failed',
      latencyMs: Date.now() - started,
      checkedAt,
    };
  }
}

export async function getMovieSourcesSummary(
  forceRefresh = false
): Promise<MovieSourceStatusSummary[]> {
  if (!forceRefresh) {
    const cached = sourceProbeCache.get('all');
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }
  }

  const results = await Promise.all(
    MOVIE_SOURCE_ORDER.map((id) => probeSingleSourceHealth(id))
  );
  sourceProbeCache.set('all', {
    expiresAt: Date.now() + 5 * 60 * 1000,
    data: results,
  });
  return results;
}

export async function resolveMovieStreams(input: {
  tmdbId?: number | string | null;
  imdbId?: string | null;
  anilistId?: number | null;
  title?: string | null;
  romajiTitle?: string | null;
  year?: number | null;
  source?: string | null;
  bypassCache?: boolean;
}): Promise<MovieAggregateResult> {
  const checkedAt = new Date().toISOString();
  const requestedSource: MovieSourceId = 'imdbplay';

  let metadata: ResolvedMovieMetadata;
  try {
    metadata = await resolveMovieMetadata({
      tmdbId: input.tmdbId,
      imdbId: input.imdbId,
      anilistId: input.anilistId,
      title: input.title,
      romajiTitle: input.romajiTitle,
      year: input.year,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unable to resolve IMDb ID for this movie.';
    return {
      success: false,
      requestedSource,
      selectedSource: null,
      selectedSourceName: null,
      metadata: {
        title: (input.title || input.romajiTitle || 'Movie').trim(),
        tmdbId:
          typeof input.tmdbId === 'number'
            ? input.tmdbId
            : typeof input.tmdbId === 'string' && /^\d{1,10}$/.test(input.tmdbId.trim())
              ? Number(input.tmdbId.trim())
              : null,
        imdbId: input.imdbId || null,
      },
      streams: [],
      subtitles: [],
      sources: [
        {
          id: 'imdbplay',
          name: 'IMDbPlay',
          status: 'unavailable',
          streamCount: 0,
          subtitleCount: 0,
          latencyMs: 0,
          note: message,
        },
      ],
      error: message,
      checkedAt,
    };
  }

  const cacheKey = [
    requestedSource,
    metadata.tmdbId || '',
    metadata.imdbId || '',
    metadata.anilistId || '',
    metadata.title.toLowerCase(),
    metadata.year || '',
  ].join('|');

  if (!input.bypassCache) {
    const cached = movieStreamCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }
  }

  let result: MovieExtractorResult;
  try {
    result = await extractIMDbPlayMovie(metadata);
  } catch (err) {
    result = {
      sourceId: 'imdbplay',
      sourceName: 'IMDbPlay',
      status: 'unavailable',
      streams: [],
      subtitles: [],
      latencyMs: 0,
      note: err instanceof Error ? err.message : 'IMDbPlay stream lookup failed.',
      checkedAt,
    };
  }

  const hasStreams = result.streams.length > 0;
  const aggregate: MovieAggregateResult = {
    success: hasStreams,
    requestedSource,
    selectedSource: hasStreams ? 'imdbplay' : null,
    selectedSourceName: hasStreams ? 'IMDbPlay' : null,
    metadata,
    streams: hasStreams ? result.streams : [],
    subtitles: result.subtitles || [],
    headers: result.headers,
    sources: [
      {
        id: result.sourceId,
        name: result.sourceName,
        status: result.status,
        streamCount: result.streams.length,
        subtitleCount: result.subtitles.length,
        latencyMs: result.latencyMs,
        note: result.note,
      },
    ],
    error: hasStreams ? undefined : result.note || 'IMDbPlay stream unavailable for this movie.',
    checkedAt,
  };

  if (aggregate.success) {
    movieStreamCache.set(cacheKey, {
      expiresAt: Date.now() + 8 * 60 * 1000,
      data: aggregate,
    });
  }

  return aggregate;
}
