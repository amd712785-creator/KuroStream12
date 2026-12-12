import { getMovieExternalIds, parseStrictTmdbMovieId } from '../tmdbMovieService';
import { MOVIE_BROWSER_UA, fetchWithTimeout } from './http';
import type { ResolvedMovieMetadata } from './types';

const ANILIST_API_URL = process.env.VITE_ANILIST_API_URL || 'https://graphql.anilist.co';
const ANIZIP_API_URL = 'https://api.ani.zip/mappings';

interface CacheEntry<T> {
  expiresAt: number;
  data: T;
}

const metadataCache = new Map<string, CacheEntry<ResolvedMovieMetadata>>();

function cleanSearchTitle(raw: string): string {
  return raw
    .replace(/\b(hindi|english|japanese|sub|dub|dual audio|multi audio|hd|cam|1080p|720p)\b/gi, ' ')
    .replace(/[([].*?[)\]]/g, ' ')
    .replace(/\(\s*\d{4}\s*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchAniZipIds(
  anilistId: number
): Promise<{ imdbId: string | null; malId: number | null }> {
  if (!Number.isFinite(anilistId) || anilistId <= 0) {
    return { imdbId: null, malId: null };
  }
  try {
    const res = await fetchWithTimeout(
      `${ANIZIP_API_URL}?anilist_id=${encodeURIComponent(String(anilistId))}`,
      { headers: { Accept: 'application/json', 'User-Agent': MOVIE_BROWSER_UA } },
      6000
    );
    if (!res.ok) return { imdbId: null, malId: null };
    const json = (await res.json()) as {
      mappings?: {
        imdb_id?: string | null;
        mal_id?: number | null;
      };
    };
    const m = json.mappings || {};
    return {
      imdbId: typeof m.imdb_id === 'string' && /^tt\d+$/i.test(m.imdb_id.trim()) ? m.imdb_id.trim() : null,
      malId: typeof m.mal_id === 'number' && m.mal_id > 0 ? m.mal_id : null,
    };
  } catch {
    return { imdbId: null, malId: null };
  }
}

async function findAniListMovieByTitle(
  title: string,
  year?: number | null
): Promise<{ anilistId: number; malId: number | null; title: string; year: number | null } | null> {
  const cleaned = cleanSearchTitle(title);
  if (!cleaned) return null;
  try {
    const res = await fetchWithTimeout(
      ANILIST_API_URL,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'User-Agent': MOVIE_BROWSER_UA,
        },
        body: JSON.stringify({
          query: `query ($search: String) {
            Page(page: 1, perPage: 6) {
              media(search: $search, type: ANIME, format_in: [MOVIE, SPECIAL, OVA]) {
                id
                idMal
                format
                seasonYear
                title { english romaji native }
              }
            }
          }`,
          variables: { search: cleaned },
        }),
      },
      5500
    );
    if (!res.ok) return null;
    const json = (await res.json()) as {
      data?: {
        Page?: {
          media?: Array<{
            id?: number;
            idMal?: number | null;
            format?: string | null;
            seasonYear?: number | null;
            title?: { english?: string | null; romaji?: string | null };
          }>;
        };
      };
    };
    const items = json.data?.Page?.media || [];
    if (items.length === 0) return null;

    const targetLower = cleaned.toLowerCase();
    const scored = items
      .map((item) => {
        const candidates = [item.title?.english || '', item.title?.romaji || '']
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean);
        let score = 0;
        if (item.format === 'MOVIE') score += 30;
        if (candidates.some((c) => c === targetLower)) score += 60;
        else if (candidates.some((c) => c.includes(targetLower) || targetLower.includes(c))) score += 25;
        if (year && item.seasonYear === year) score += 20;
        return { item, score };
      })
      .sort((a, b) => b.score - a.score);

    const top = scored[0];
    if (!top || top.score < 35 || !top.item.id) return null;
    return {
      anilistId: top.item.id,
      malId: top.item.idMal ?? null,
      title: top.item.title?.english || top.item.title?.romaji || cleaned,
      year: top.item.seasonYear ?? year ?? null,
    };
  } catch {
    return null;
  }
}

async function resolveImdbFromSuggest(
  title: string,
  year?: number | null
): Promise<{ imdbId: string; title?: string; year?: number | null } | null> {
  const cleaned = cleanSearchTitle(title);
  if (!cleaned) return null;
  const firstChar = cleaned.toLowerCase().replace(/[^a-z0-9]/g, '').charAt(0) || 'a';
  const url = `https://v3.sg.media-imdb.com/suggestion/${firstChar}/${encodeURIComponent(
    cleaned
  )}.json`;
  try {
    const res = await fetchWithTimeout(
      url,
      { headers: { Accept: 'application/json', 'User-Agent': MOVIE_BROWSER_UA } },
      5500
    );
    if (!res.ok) return null;
    const json = (await res.json()) as {
      d?: Array<{ id?: string; l?: string; qid?: string; y?: number }>;
    };
    const rows = (json.d || []).filter(
      (r) => typeof r.id === 'string' && /^tt\d+$/i.test(r.id)
    );
    if (rows.length === 0) return null;

    const targetLower = cleaned.toLowerCase();
    const scored = rows
      .map((r) => {
        const label = (r.l || '').trim().toLowerCase();
        let score = 0;
        if (r.qid === 'movie') score += 35;
        else if (r.qid === 'tvMovie') score += 25;
        if (label === targetLower) score += 50;
        else if (label.includes(targetLower) || targetLower.includes(label)) score += 20;
        if (year && r.y === year) score += 25;
        return { r, score };
      })
      .sort((a, b) => b.score - a.score);

    const best = scored[0]?.r;
    if (!best?.id) return null;
    return {
      imdbId: best.id,
      title: best.l,
      year: typeof best.y === 'number' ? best.y : year ?? null,
    };
  } catch {
    return null;
  }
}

export async function resolveMovieMetadata(input: {
  tmdbId?: number | string | null;
  imdbId?: string | null;
  anilistId?: number | null;
  title?: string | null;
  romajiTitle?: string | null;
  year?: number | null;
}): Promise<ResolvedMovieMetadata> {
  const rawTitle = (input.title || input.romajiTitle || '').trim();
  const cleanTitle = cleanSearchTitle(rawTitle) || rawTitle;
  const parsedYear =
    typeof input.year === 'number' && Number.isFinite(input.year) && input.year > 1900
      ? input.year
      : null;
  const tmdbId =
    input.tmdbId !== undefined && input.tmdbId !== null && String(input.tmdbId).trim() !== ''
      ? parseStrictTmdbMovieId(input.tmdbId)
      : null;

  const cacheKey = [
    tmdbId || '',
    input.imdbId || '',
    input.anilistId || '',
    cleanTitle.toLowerCase(),
    parsedYear || '',
  ].join('|');

  const cached = metadataCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  let imdbId =
    input.imdbId && /^tt\d{5,10}$/i.test(input.imdbId.trim()) ? input.imdbId.trim().toLowerCase() : null;
  let anilistId =
    typeof input.anilistId === 'number' && Number.isFinite(input.anilistId) && input.anilistId > 0
      ? input.anilistId
      : null;
  let malId: number | null = null;
  let resolvedTitle = cleanTitle || rawTitle;
  let resolvedYear = parsedYear;

  if (tmdbId && !imdbId) {
    const externalIds = await getMovieExternalIds(tmdbId);
    if (externalIds.imdb_id) {
      imdbId = externalIds.imdb_id;
    }
  }

  if (!tmdbId && anilistId && !imdbId) {
    const zip = await fetchAniZipIds(anilistId);
    if (zip.imdbId) imdbId = zip.imdbId;
    if (!malId && zip.malId) malId = zip.malId;
  }

  if (!tmdbId && !imdbId && cleanTitle) {
    const anilistMatch = await findAniListMovieByTitle(cleanTitle, resolvedYear);
    if (anilistMatch) {
      anilistId = anilistId || anilistMatch.anilistId;
      malId = malId || anilistMatch.malId;
      if (!resolvedYear && anilistMatch.year) resolvedYear = anilistMatch.year;
      const zip = await fetchAniZipIds(anilistMatch.anilistId);
      if (zip.imdbId) imdbId = zip.imdbId;
    }
  }

  if (!tmdbId && !imdbId && cleanTitle) {
    const imdbHit = await resolveImdbFromSuggest(cleanTitle, resolvedYear);
    if (imdbHit) {
      imdbId = imdbHit.imdbId;
      if (!resolvedTitle && imdbHit.title) resolvedTitle = imdbHit.title;
      if (!resolvedYear && imdbHit.year) resolvedYear = imdbHit.year;
    }
  }

  const result: ResolvedMovieMetadata = {
    title: resolvedTitle || rawTitle || imdbId || 'Movie',
    romajiTitle: input.romajiTitle || undefined,
    year: resolvedYear,
    tmdbId,
    imdbId,
    anilistId,
    malId,
  };

  if (imdbId) {
    metadataCache.set(cacheKey, {
      expiresAt: Date.now() + 30 * 60 * 1000,
      data: result,
    });
  }

  return result;
}
