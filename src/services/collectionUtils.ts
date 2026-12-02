import type {
  AnimeDetail,
  AnimeSummary,
  EpisodeItem,
  WatchHistoryItem,
} from '@/src/types/anime';

export type CollectionTabId =
  | 'all'
  | 'series'
  | 'movies'
  | 'seasons'
  | 'recently-added'
  | 'continue-watching'
  | 'popular';

export type CollectionSortMode = 'popular' | 'trending' | 'score' | 'recent' | 'title';

export const ANIME_SERIES_FORMATS = new Set(['TV', 'TV_SHORT', 'ONA', 'OVA', 'SPECIAL']);
export const ANIME_EPISODIC_FORMATS = new Set(['TV', 'TV_SHORT', 'ONA']);
export const ANIME_MOVIE_FORMATS = new Set(['MOVIE']);
export const VALID_ANIME_FORMATS = new Set([
  'TV',
  'TV_SHORT',
  'ONA',
  'OVA',
  'SPECIAL',
  'MOVIE',
]);

const RELEVANT_SEASON_RELATIONS = new Set([
  'PREQUEL',
  'PARENT',
  'SEQUEL',
  'SIDE_STORY',
  'SPIN_OFF',
  'ALTERNATIVE',
  'SUMMARY',
]);

export interface OrderedSeasonEntry {
  id: number;
  seasonNumber: number | null;
  label: string;
  relationLabel: string;
  format?: string | null;
  status?: string | null;
  episodes?: number | null;
  duration?: number | null;
  seasonYear?: number | null;
  averageScore?: number | null;
  coverImage?: string | null;
  bannerImage?: string | null;
  title: string;
  isCurrent: boolean;
}

export interface ContinueWatchingCardItem {
  animeId: number;
  title: string;
  coverImage: string;
  episodeId: string;
  episodeNumber: number;
  episodeTitle?: string;
  progressSeconds: number;
  durationSeconds: number;
  progressPercent: number;
  isCompleted: boolean;
  updatedAt: number;
  watchUrl: string;
}

function getSafeTitle(title?: AnimeSummary['title'] | null): string {
  if (!title) return 'Untitled Anime';
  return title.english || title.romaji || title.native || 'Untitled Anime';
}

export function isSeriesFormat(format?: string | null): boolean {
  if (!format) return false;
  return ANIME_SERIES_FORMATS.has(format.toUpperCase());
}

export function isMovieFormat(format?: string | null): boolean {
  if (!format) return false;
  return ANIME_MOVIE_FORMATS.has(format.toUpperCase());
}

export function dedupeAnimeById<T extends Pick<AnimeSummary, 'id'>>(items: T[]): T[] {
  const seen = new Set<number>();
  const result: T[] = [];
  for (const item of items) {
    if (!item || !Number.isFinite(item.id) || item.id <= 0) continue;
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    result.push(item);
  }
  return result;
}

export function filterAndSortCollection(
  items: AnimeSummary[],
  options: {
    query?: string;
    genre?: string;
    formatFilter?: 'all' | 'series' | 'movies';
    sort?: CollectionSortMode;
    trendingOrderMap?: Map<number, number>;
  } = {}
): AnimeSummary[] {
  const deduped = dedupeAnimeById(items);
  const query = (options.query || '').trim().toLowerCase();
  const genre = options.genre && options.genre !== 'ALL' ? options.genre : null;
  const formatFilter = options.formatFilter || 'all';
  const sort = options.sort || 'popular';

  const filtered = deduped.filter((item) => {
    if (formatFilter === 'series' && !isSeriesFormat(item.format)) return false;
    if (formatFilter === 'movies' && !isMovieFormat(item.format)) return false;

    if (genre && !(item.genres || []).some((g) => g.toLowerCase() === genre.toLowerCase())) {
      return false;
    }

    if (query) {
      const titles = [item.title?.english, item.title?.romaji, item.title?.native]
        .filter((t): t is string => Boolean(t))
        .map((t) => t.toLowerCase());
      const matchesTitle = titles.some((t) => t.includes(query));
      const matchesGenre = (item.genres || []).some((g) => g.toLowerCase().includes(query));
      if (!matchesTitle && !matchesGenre) return false;
    }

    return true;
  });

  return [...filtered].sort((a, b) => {
    switch (sort) {
      case 'title': {
        const titleA = getSafeTitle(a.title).toLowerCase();
        const titleB = getSafeTitle(b.title).toLowerCase();
        return titleA.localeCompare(titleB);
      }
      case 'score': {
        const scoreDiff = (b.averageScore ?? 0) - (a.averageScore ?? 0);
        if (scoreDiff !== 0) return scoreDiff;
        return (b.popularity ?? 0) - (a.popularity ?? 0);
      }
      case 'recent': {
        const yearDiff = (b.seasonYear ?? 0) - (a.seasonYear ?? 0);
        if (yearDiff !== 0) return yearDiff;
        return b.id - a.id;
      }
      case 'trending': {
        if (options.trendingOrderMap) {
          const rankA = options.trendingOrderMap.get(a.id) ?? Number.MAX_SAFE_INTEGER;
          const rankB = options.trendingOrderMap.get(b.id) ?? Number.MAX_SAFE_INTEGER;
          if (rankA !== rankB) return rankA - rankB;
        }
        return (b.popularity ?? 0) - (a.popularity ?? 0);
      }
      case 'popular':
      default: {
        const popDiff = (b.popularity ?? 0) - (a.popularity ?? 0);
        if (popDiff !== 0) return popDiff;
        return (b.averageScore ?? 0) - (a.averageScore ?? 0);
      }
    }
  });
}

function getRelationPriority(relationType: string, format?: string | null): number {
  const upperFormat = (format || '').toUpperCase();
  const isEpisodic = ANIME_EPISODIC_FORMATS.has(upperFormat);

  if (relationType === 'CURRENT') return isEpisodic ? 2 : 5;
  if (relationType === 'PREQUEL' || relationType === 'PARENT') {
    return isEpisodic ? 1 : 4;
  }
  if (relationType === 'SEQUEL') {
    return isEpisodic ? 3 : 6;
  }
  if (upperFormat === 'MOVIE') return 7;
  if (upperFormat === 'OVA' || upperFormat === 'SPECIAL') return 8;
  return 9;
}

function formatRelationLabel(relationType: string, format?: string | null): string {
  if (relationType === 'CURRENT') return 'Current';
  if (relationType === 'PREQUEL') return 'Previous Season';
  if (relationType === 'SEQUEL') return 'Next Season';
  if (relationType === 'PARENT') return 'Main Story';
  if (format === 'MOVIE') return 'Movie';
  return relationType.replace(/_/g, ' ');
}

export function buildOrderedFranchiseSeasons(anime: AnimeDetail): OrderedSeasonEntry[] {
  type RawEntry = {
    node: AnimeSummary;
    relationType: string;
    isCurrent: boolean;
  };

  const candidates = new Map<number, RawEntry>();
  candidates.set(anime.id, {
    node: anime,
    relationType: 'CURRENT',
    isCurrent: true,
  });

  const edges = anime.relations?.edges || [];
  for (const edge of edges) {
    if (!edge?.node?.id) continue;
    const upperFormat = (edge.node.format || '').toUpperCase();
    if (upperFormat && !VALID_ANIME_FORMATS.has(upperFormat)) continue;
    if (!RELEVANT_SEASON_RELATIONS.has(edge.relationType)) continue;
    if (edge.node.id === anime.id) continue;

    const existing = candidates.get(edge.node.id);
    if (!existing) {
      candidates.set(edge.node.id, {
        node: edge.node,
        relationType: edge.relationType,
        isCurrent: false,
      });
    }
  }

  const sorted = Array.from(candidates.values()).sort((a, b) => {
    const priA = getRelationPriority(a.relationType, a.node.format);
    const priB = getRelationPriority(b.relationType, b.node.format);
    if (priA !== priB) return priA - priB;

    const yearA = a.node.seasonYear ?? 9999;
    const yearB = b.node.seasonYear ?? 9999;
    if (yearA !== yearB) return yearA - yearB;

    return a.node.id - b.node.id;
  });

  let seasonCounter = 0;

  return sorted.map((entry) => {
    const upperFormat = (entry.node.format || '').toUpperCase();
    const isMainSeasonTrack =
      ANIME_EPISODIC_FORMATS.has(upperFormat) &&
      (entry.relationType === 'CURRENT' ||
        entry.relationType === 'PREQUEL' ||
        entry.relationType === 'PARENT' ||
        entry.relationType === 'SEQUEL');

    let seasonNumber: number | null = null;
    let label = '';

    if (isMainSeasonTrack) {
      seasonCounter += 1;
      seasonNumber = seasonCounter;
      label = `Season ${seasonCounter}`;
    } else if (upperFormat === 'MOVIE') {
      label = 'Movie';
    } else if (upperFormat === 'OVA') {
      label = 'OVA';
    } else if (upperFormat === 'SPECIAL') {
      label = 'Special';
    } else {
      label = entry.relationType.replace(/_/g, ' ');
    }

    return {
      id: entry.node.id,
      seasonNumber,
      label,
      relationLabel: formatRelationLabel(entry.relationType, entry.node.format),
      format: entry.node.format,
      status: entry.node.status,
      episodes: entry.node.episodes,
      duration: entry.node.duration,
      seasonYear: entry.node.seasonYear,
      averageScore: entry.node.averageScore,
      coverImage: entry.node.coverImage?.large || entry.node.coverImage?.medium || null,
      bannerImage: entry.node.bannerImage || null,
      title: getSafeTitle(entry.node.title),
      isCurrent: entry.isCurrent,
    };
  });
}

export function buildContinueWatchingList(history: WatchHistoryItem[]): {
  continueWatching: ContinueWatchingCardItem[];
  recentlyWatched: ContinueWatchingCardItem[];
} {
  if (!Array.isArray(history) || history.length === 0) {
    return { continueWatching: [], recentlyWatched: [] };
  }

  const seenAnime = new Set<number>();
  const sorted = [...history].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));

  const recentlyWatched: ContinueWatchingCardItem[] = [];
  const continueWatching: ContinueWatchingCardItem[] = [];

  for (const item of sorted) {
    if (!item || !Number.isFinite(item.animeId) || item.animeId <= 0) continue;
    if (seenAnime.has(item.animeId)) continue;
    seenAnime.add(item.animeId);

    const safeDuration =
      typeof item.durationSeconds === 'number' && Number.isFinite(item.durationSeconds)
        ? Math.max(0, item.durationSeconds)
        : 0;
    const safeProgress =
      typeof item.progressSeconds === 'number' && Number.isFinite(item.progressSeconds)
        ? Math.max(0, item.progressSeconds)
        : 0;

    const rawPercent =
      safeDuration > 0 ? Math.min(100, Math.round((safeProgress / safeDuration) * 100)) : 0;
    const isCompleted =
      safeDuration > 0 && (rawPercent >= 94 || safeDuration - safeProgress <= 25);

    const epNumber = Math.max(1, item.episodeNumber || 1);
    const epId = item.episodeId || `ep-${epNumber}`;
    const card: ContinueWatchingCardItem = {
      animeId: item.animeId,
      title: item.title || 'Untitled Anime',
      coverImage: item.coverImage || '',
      episodeId: epId,
      episodeNumber: epNumber,
      episodeTitle: item.episodeTitle,
      progressSeconds: safeProgress,
      durationSeconds: safeDuration,
      progressPercent: rawPercent,
      isCompleted,
      updatedAt: item.updatedAt || 0,
      watchUrl: `/watch/${item.animeId}/${encodeURIComponent(epId)}?ep=${epNumber}`,
    };

    recentlyWatched.push(card);
    if (!isCompleted) {
      continueWatching.push(card);
    }
  }

  return { continueWatching, recentlyWatched };
}

export function formatDurationLabel(minutes?: number | null): string | null {
  if (typeof minutes !== 'number' || !Number.isFinite(minutes) || minutes <= 0) {
    return null;
  }
  const rounded = Math.round(minutes);
  if (rounded >= 60) {
    const hrs = Math.floor(rounded / 60);
    const mins = rounded % 60;
    return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
  }
  return `${rounded}m`;
}

export function formatProgressTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function resolveEpisodeDuration(
  episode: Pick<EpisodeItem, 'runtime'>,
  animeDuration?: number | null
): string | null {
  if (typeof episode.runtime === 'number' && Number.isFinite(episode.runtime) && episode.runtime > 0) {
    return formatDurationLabel(episode.runtime);
  }
  return formatDurationLabel(animeDuration);
}
