import { getAnimeDetails } from '@/src/services/anilistApi';
import { fetchAnimeEpisodes, type EpisodesFetchResult } from '@/src/services/streamingApi';
import type { AnimeDetail } from '@/src/types/anime';

export * from '@/src/services/collectionUtils';

const SEASON_DETAIL_CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_COLLECTION_CACHE = 40;

const detailCache = new Map<number, { expiresAt: number; data: AnimeDetail }>();
const detailInFlight = new Map<number, Promise<AnimeDetail>>();

const episodesCache = new Map<string, { expiresAt: number; data: EpisodesFetchResult }>();
const episodesInFlight = new Map<string, Promise<EpisodesFetchResult>>();

function setBoundedEntry<K, V>(map: Map<K, V>, key: K, value: V): void {
  if (map.has(key)) map.delete(key);
  map.set(key, value);
  while (map.size > MAX_COLLECTION_CACHE) {
    const oldest = map.keys().next().value;
    if (oldest === undefined) break;
    map.delete(oldest);
  }
}

export async function fetchCollectionDetailCached(animeId: number): Promise<AnimeDetail> {
  const existing = detailCache.get(animeId);
  if (existing && existing.expiresAt > Date.now()) {
    detailCache.delete(animeId);
    detailCache.set(animeId, existing);
    return existing.data;
  }

  const inflight = detailInFlight.get(animeId);
  if (inflight) return inflight;

  const promise = getAnimeDetails(animeId)
    .then((detail) => {
      setBoundedEntry(detailCache, animeId, {
        expiresAt: Date.now() + SEASON_DETAIL_CACHE_TTL_MS,
        data: detail,
      });
      return detail;
    })
    .finally(() => {
      detailInFlight.delete(animeId);
    });

  detailInFlight.set(animeId, promise);
  return promise;
}

export async function fetchCollectionEpisodesCached(
  animeId: number,
  animeDetail?: AnimeDetail,
  category: 'sub' | 'dub' | 'hindi' = 'sub'
): Promise<EpisodesFetchResult> {
  const key = `${animeId}:${category}`;
  const existing = episodesCache.get(key);
  if (existing && existing.expiresAt > Date.now()) {
    episodesCache.delete(key);
    episodesCache.set(key, existing);
    return existing.data;
  }

  const inflight = episodesInFlight.get(key);
  if (inflight) return inflight;

  const promise = fetchAnimeEpisodes(animeId, animeDetail, category)
    .then((result) => {
      setBoundedEntry(episodesCache, key, {
        expiresAt: Date.now() + SEASON_DETAIL_CACHE_TTL_MS,
        data: result,
      });
      return result;
    })
    .finally(() => {
      episodesInFlight.delete(key);
    });

  episodesInFlight.set(key, promise);
  return promise;
}
