export type MovieSourceId = 'imdbplay';

export const MOVIE_SOURCE_ORDER: MovieSourceId[] = ['imdbplay'];

export interface MovieSourceMeta {
  id: MovieSourceId;
  name: string;
  domain: string;
  description: string;
  supportsSubtitles: boolean;
  requiresImdbId: boolean;
}

export const MOVIE_SOURCE_META: Record<MovieSourceId, MovieSourceMeta> = {
  imdbplay: {
    id: 'imdbplay',
    name: 'IMDbPlay',
    domain: 'proxy.garageband.rocks',
    description: 'IMDb ID movie embed stream via proxy.garageband.rocks/embed.',
    supportsSubtitles: false,
    requiresImdbId: true,
  },
};

export interface MovieStreamTrack {
  url: string;
  quality: string;
  type: 'hls' | 'mp4' | 'embed';
  isM3U8: boolean;
  language?: string;
  provider?: string;
  headers?: {
    Referer?: string;
    Origin?: string;
    'User-Agent'?: string;
  };
}

export interface MovieSubtitleTrack {
  url: string;
  lang: string;
  label: string;
}

export type MovieExtractorStatusKind =
  | 'available'
  | 'embed_only'
  | 'unavailable'
  | 'requires_credential'
  | 'error';

export interface MovieExtractorResult {
  sourceId: MovieSourceId;
  sourceName: string;
  status: MovieExtractorStatusKind;
  streams: MovieStreamTrack[];
  subtitles: MovieSubtitleTrack[];
  headers?: {
    Referer?: string;
    Origin?: string;
    'User-Agent'?: string;
  };
  latencyMs: number;
  note?: string;
  checkedAt: string;
}

export interface ResolvedMovieMetadata {
  title: string;
  romajiTitle?: string;
  year?: number | null;
  tmdbId?: number | null;
  imdbId?: string | null;
  anilistId?: number | null;
  malId?: number | null;
}

export interface MovieSourceStatusSummary {
  id: MovieSourceId;
  name: string;
  domain: string;
  status: MovieExtractorStatusKind;
  supportsSubtitles: boolean;
  requiresImdbId: boolean;
  note: string;
  latencyMs?: number;
  checkedAt: string;
}

export interface MovieAggregateResult {
  success: boolean;
  requestedSource: MovieSourceId;
  selectedSource: MovieSourceId | null;
  selectedSourceName: string | null;
  metadata: ResolvedMovieMetadata;
  streams: MovieStreamTrack[];
  subtitles: MovieSubtitleTrack[];
  headers?: {
    Referer?: string;
    Origin?: string;
    'User-Agent'?: string;
  };
  sources: Array<{
    id: MovieSourceId;
    name: string;
    status: MovieExtractorStatusKind;
    streamCount: number;
    subtitleCount: number;
    latencyMs: number;
    note?: string;
  }>;
  error?: string;
  checkedAt: string;
}
