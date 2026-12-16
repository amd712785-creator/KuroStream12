import type { AnimeSummary, TmdbMovie } from '@/src/types/anime';

const RESTRICTED_GENRES = new Set([
  'hentai',
  'ecchi',
  'erotica',
  'erotic',
  'adult',
  '18+',
  'nc-17',
  'horror',
  'slasher',
  'gore',
  'thriller',
  'crime',
  'war',
]);

// TMDB mature / horror / crime / thriller genre IDs
const RESTRICTED_TMDB_GENRE_IDS = new Set([27, 80, 53, 10752]);

const MATURE_TITLE_PATTERNS: RegExp[] = [
  /\bhentai\b/i,
  /\becchi\b/i,
  /\buncensored\b/i,
  /\b18\+\b/i,
  /\bredo of healer\b/i,
  /\bhigh school dxd\b/i,
  /\bhighschool of the dead\b/i,
  /\bberserk\b/i,
  /\bgoblin slayer\b/i,
  /\bhigurashi\b/i,
  /\belfen lied\b/i,
  /\bchainsaw man\b/i,
  /\btokyo ghoul\b/i,
  /\battack on titan\b/i,
  /\bshingeki no kyojin\b/i,
  /\bdeadpool\b/i,
  /\bjohn wick\b/i,
  /\bterrifier\b/i,
  /\bconjuring\b/i,
  /\bannabelle\b/i,
  /\bsquid game\b/i,
  /\bhellsing\b/i,
  /\bcorpse party\b/i,
  /\bblood-c\b/i,
  /\bdevilman\b/i,
  /\bparasyte\b/i,
  /\bakame ga kill\b/i,
  /\bmirai nikki\b/i,
  /\bkakegurui\b/i,
  /\bcyberpunk:\s*edgerunners\b/i,
];

function extractTitleStrings(
  title?:
    | string
    | null
    | { english?: string | null; romaji?: string | null; native?: string | null }
): string[] {
  if (!title) return [];
  if (typeof title === 'string') return [title];
  return [title.english, title.romaji, title.native].filter(
    (t): t is string => typeof t === 'string' && t.trim().length > 0
  );
}

export function isKidsRestrictedTitle(
  title?:
    | string
    | null
    | { english?: string | null; romaji?: string | null; native?: string | null },
  genres?: string[]
): boolean {
  if (Array.isArray(genres)) {
    for (const g of genres) {
      if (typeof g === 'string' && RESTRICTED_GENRES.has(g.trim().toLowerCase())) {
        return true;
      }
    }
  }
  const candidates = extractTitleStrings(title);
  return candidates.some((t) => MATURE_TITLE_PATTERNS.some((re) => re.test(t)));
}

type KidsAnimeLike = Pick<AnimeSummary, 'genres' | 'title'> & {
  isAdult?: boolean;
};

export function isKidsRestrictedAnime(
  anime?: KidsAnimeLike | null
): boolean {
  if (!anime) return false;
  if (anime.isAdult) return true;
  return isKidsRestrictedTitle(anime.title, anime.genres);
}

export function isKidsRestrictedMovie(
  movie?: Partial<Pick<TmdbMovie, 'genre_names' | 'genre_ids' | 'title' | 'original_title'>> | null
): boolean {
  if (!movie) return false;
  if (Array.isArray(movie.genre_ids)) {
    if (movie.genre_ids.some((id) => RESTRICTED_TMDB_GENRE_IDS.has(id))) {
      return true;
    }
  }
  if (isKidsRestrictedTitle(movie.title, movie.genre_names)) return true;
  if (isKidsRestrictedTitle(movie.original_title, movie.genre_names)) return true;
  return false;
}

export function filterKidsSafeAnime<T extends KidsAnimeLike>(
  items: T[],
  isKids: boolean
): T[] {
  if (!isKids) return items;
  return items.filter((item) => !isKidsRestrictedAnime(item));
}

export function filterKidsSafeMovies<
  T extends Partial<Pick<TmdbMovie, 'genre_names' | 'genre_ids' | 'title' | 'original_title'>>,
>(items: T[], isKids: boolean): T[] {
  if (!isKids) return items;
  return items.filter((item) => !isKidsRestrictedMovie(item));
}

export function filterKidsSafeCatalogItems<T extends { title?: string; genres?: string[] }>(
  items: T[],
  isKids: boolean
): T[] {
  if (!isKids) return items;
  return items.filter((item) => !isKidsRestrictedTitle(item.title, item.genres));
}
