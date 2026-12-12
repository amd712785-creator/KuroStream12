import { verifyEmbedPageUrl } from './http';
import type {
  MovieExtractorResult,
  ResolvedMovieMetadata,
} from './types';

const IMDBPLAY_BASE_URL = 'https://proxy.garageband.rocks/embed';

export async function extractIMDbPlayMovie(
  metadata: ResolvedMovieMetadata
): Promise<MovieExtractorResult> {
  const started = Date.now();
  const checkedAt = new Date().toISOString();

  const rawImdb = typeof metadata.imdbId === 'string' ? metadata.imdbId.trim().toLowerCase() : '';
  if (!/^tt\d{5,10}$/.test(rawImdb)) {
    return {
      sourceId: 'imdbplay',
      sourceName: 'IMDbPlay',
      status: 'unavailable',
      streams: [],
      subtitles: [],
      latencyMs: Date.now() - started,
      note: 'A valid IMDb movie ID (tt...) is required to play on IMDbPlay.',
      checkedAt,
    };
  }

  const embedUrl = `${IMDBPLAY_BASE_URL}/movie/${encodeURIComponent(rawImdb)}`;

  try {
    const check = await verifyEmbedPageUrl(embedUrl, {
      Referer: 'https://proxy.garageband.rocks/',
    });

    if (!check.ok) {
      return {
        sourceId: 'imdbplay',
        sourceName: 'IMDbPlay',
        status: 'unavailable',
        streams: [],
        subtitles: [],
        latencyMs: Date.now() - started,
        note: check.reason || 'IMDbPlay embed stream could not be loaded or timed out.',
        checkedAt,
      };
    }

    return {
      sourceId: 'imdbplay',
      sourceName: 'IMDbPlay',
      status: 'embed_only',
      streams: [
        {
          url: embedUrl,
          quality: 'IMDbPlay Embed Player',
          type: 'embed',
          isM3U8: false,
          provider: 'imdbplay',
        },
      ],
      subtitles: [],
      headers: { Referer: 'https://proxy.garageband.rocks/' },
      latencyMs: Date.now() - started,
      note: `IMDbPlay stream ready for ${rawImdb}`,
      checkedAt,
    };
  } catch (err) {
    return {
      sourceId: 'imdbplay',
      sourceName: 'IMDbPlay',
      status: 'unavailable',
      streams: [],
      subtitles: [],
      latencyMs: Date.now() - started,
      note:
        err instanceof Error
          ? err.message
          : 'IMDbPlay stream failed or timed out while connecting.',
      checkedAt,
    };
  }
}
