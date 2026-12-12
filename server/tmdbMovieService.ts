import { MOVIE_BROWSER_UA, fetchWithTimeout } from './movieExtractors/http';

const TMDB_BASE_URL = 'https://api.themoviedb.org/3';
export const TMDB_IMAGE_BASE_URL = 'https://image.tmdb.org/t/p';

export type TmdbPosterSize = 'w185' | 'w342' | 'w500' | 'w780' | 'original';
export type TmdbBackdropSize = 'w300' | 'w780' | 'w1280' | 'original';

export type MovieLanguageFilter =
  | 'hi'
  | 'bn'
  | 'en'
  | 'ja'
  | 'ko'
  | 'ta'
  | 'te'
  | 'ml'
  | 'other';

export type MovieSectionId =
  | 'hindi'
  | 'trending-hindi'
  | 'popular-hindi'
  | 'latest-hindi'
  | 'hindi-dubbed'
  | 'bollywood'
  | 'south-hindi-dubbed'
  | 'hollywood-hindi-dubbed'
  | 'action'
  | 'romantic'
  | 'comedy'
  | 'all'
  | 'international';

export type MovieDiscoverSort = 'popular' | 'top_rated' | 'latest';

export type TmdbErrorCode =
  | 'TMDB_CREDENTIALS_MISSING'
  | 'TMDB_INVALID_PARAM'
  | 'TMDB_AUTH_FAILED'
  | 'TMDB_NOT_FOUND'
  | 'TMDB_UPSTREAM_ERROR';

export class TmdbServiceError extends Error {
  readonly code: TmdbErrorCode;
  readonly statusCode: number;

  constructor(code: TmdbErrorCode, statusCode: number, message: string) {
    super(message);
    this.name = 'TmdbServiceError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export interface TmdbProductionCountry {
  iso_3166_1: string;
  name: string;
}

export interface TmdbSpokenLanguage {
  iso_639_1: string;
  english_name: string;
  name: string;
}

export interface TmdbGenre {
  id: number;
  name: string;
}

export interface TmdbMovie {
  id: number;
  title: string;
  original_title: string;
  original_language: string;
  language_label: string;
  origin_country: string[];
  production_countries: TmdbProductionCountry[];
  spoken_languages: TmdbSpokenLanguage[];
  genre_ids: number[];
  genre_names: string[];
  poster_path: string | null;
  backdrop_path: string | null;
  poster_url: string | null;
  backdrop_url: string | null;
  release_date: string;
  release_year: number | null;
  overview: string;
  vote_average: number;
  vote_count: number;
  popularity: number;
  hindi_audio_verified: boolean;
}

export interface TmdbMovieDetails extends TmdbMovie {
  imdb_id: string | null;
  tagline: string;
  runtime: number | null;
  status: string;
  genres: TmdbGenre[];
  homepage: string | null;
  similar: TmdbMovie[];
}

export interface TmdbMoviePageResponse {
  success: true;
  page: number;
  total_pages: number;
  total_results: number;
  results: TmdbMovie[];
  image_base_url: string;
  section_id?: MovieSectionId;
  section_title?: string;
  section_subtitle?: string;
  verified_dub_only?: boolean;
}

export interface TmdbHomeSection {
  id: MovieSectionId;
  title: string;
  subtitle: string;
  verified_dub_only?: boolean;
  items: TmdbMovie[];
}

export interface TmdbHomeCatalogResponse {
  success: true;
  default_language: 'hi';
  featured: TmdbMovie | null;
  genres: TmdbGenre[];
  sections: TmdbHomeSection[];
  image_base_url: string;
  fetched_at: string;
}

export interface TmdbExternalIds {
  id: number;
  imdb_id: string | null;
  wikidata_id: string | null;
  facebook_id: string | null;
  instagram_id: string | null;
  twitter_id: string | null;
}

interface RawTmdbMovie {
  id?: unknown;
  title?: unknown;
  original_title?: unknown;
  original_language?: unknown;
  origin_country?: unknown;
  production_countries?: unknown;
  spoken_languages?: unknown;
  genre_ids?: unknown;
  genres?: unknown;
  poster_path?: unknown;
  backdrop_path?: unknown;
  release_date?: unknown;
  overview?: unknown;
  vote_average?: unknown;
  vote_count?: unknown;
  popularity?: unknown;
  adult?: unknown;
  imdb_id?: unknown;
  tagline?: unknown;
  runtime?: unknown;
  status?: unknown;
  homepage?: unknown;
  external_ids?: Record<string, unknown>;
  similar?: { results?: unknown[] };
}

interface RawTmdbListResponse {
  page?: unknown;
  total_pages?: unknown;
  total_results?: unknown;
  results?: unknown[];
}

const LANGUAGE_LABELS: Record<string, string> = {
  hi: 'Hindi',
  bn: 'Bengali',
  en: 'English',
  ja: 'Japanese',
  ko: 'Korean',
  ta: 'Tamil',
  te: 'Telugu',
  ml: 'Malayalam',
  kn: 'Kannada',
  mr: 'Marathi',
  pa: 'Punjabi',
  gu: 'Gujarati',
  ur: 'Urdu',
  es: 'Spanish',
  fr: 'French',
  de: 'German',
  it: 'Italian',
  pt: 'Portuguese',
  ru: 'Russian',
  zh: 'Chinese',
  cn: 'Cantonese',
  th: 'Thai',
  tr: 'Turkish',
  ar: 'Arabic',
  id: 'Indonesian',
  fa: 'Persian',
};

const PRIMARY_FILTER_CODES = ['hi', 'bn', 'en', 'ja', 'ko', 'ta', 'te', 'ml'] as const;
const INDIAN_REGIONAL_LANGS = new Set(['bn', 'ta', 'te', 'ml', 'kn', 'mr', 'pa', 'gu', 'ur']);

export const MOVIE_SECTION_DEFINITIONS: Record<
  MovieSectionId,
  { title: string; subtitle: string; verifiedDubOnly?: boolean }
> = {
  hindi: {
    title: 'Hindi Movies',
    subtitle: 'Original Hindi-language cinema prioritized first',
  },
  'trending-hindi': {
    title: 'Trending Hindi Movies',
    subtitle: 'Most-watched Hindi titles trending today',
  },
  'popular-hindi': {
    title: 'Popular Hindi Movies',
    subtitle: 'Audience favorites and box-office hits in Hindi',
  },
  'latest-hindi': {
    title: 'Latest Hindi Movies',
    subtitle: 'Newest released Hindi feature films',
  },
  'hindi-dubbed': {
    title: 'Hindi Dubbed Movies',
    subtitle: 'Non-Hindi films with verified Hindi audio metadata on TMDB',
    verifiedDubOnly: true,
  },
  bollywood: {
    title: 'Bollywood Movies',
    subtitle: 'Hindi theatrical films produced in India',
  },
  'south-hindi-dubbed': {
    title: 'South Indian Hindi Dubbed Movies',
    subtitle: 'Tamil, Telugu, Malayalam, and Kannada titles with verified Hindi audio',
    verifiedDubOnly: true,
  },
  'hollywood-hindi-dubbed': {
    title: 'Hollywood Hindi Dubbed Movies',
    subtitle: 'English-language films with verified Hindi audio metadata',
    verifiedDubOnly: true,
  },
  action: {
    title: 'Action Movies',
    subtitle: 'High-octane cinema starting with Hindi action hits',
  },
  romantic: {
    title: 'Romantic Movies',
    subtitle: 'Love stories and dramas starting with Hindi romance',
  },
  comedy: {
    title: 'Comedy Movies',
    subtitle: 'Comedies led by Hindi crowd-pleasers',
  },
  all: {
    title: 'All Movies',
    subtitle: 'Popular cinema across all languages, Hindi prioritized first',
  },
  international: {
    title: 'International Movies',
    subtitle: 'Acclaimed and trending cinema from outside India',
  },
};

const VALID_SECTION_IDS = new Set<string>(Object.keys(MOVIE_SECTION_DEFINITIONS));
const VALID_LANGUAGE_FILTERS = new Set<string>([...PRIMARY_FILTER_CODES, 'other']);

interface CacheEntry<T> {
  expiresAt: number;
  data: T;
}

const MAX_CACHE_ENTRIES = 320;
const tmdbCache = new Map<string, CacheEntry<unknown>>();

function readCache<T>(key: string): T | null {
  const hit = tmdbCache.get(key);
  if (!hit) return null;
  if (hit.expiresAt <= Date.now()) {
    tmdbCache.delete(key);
    return null;
  }
  return hit.data as T;
}

function writeCache<T>(key: string, data: T, ttlMs: number): void {
  if (tmdbCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = tmdbCache.keys().next().value;
    if (oldestKey !== undefined) {
      tmdbCache.delete(oldestKey);
    }
  }
  tmdbCache.set(key, { expiresAt: Date.now() + ttlMs, data });
}

export function clearTmdbCacheForTests(): void {
  tmdbCache.clear();
}

function normalizeEnvSecret(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  let cleaned = raw.trim();
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  return cleaned;
}

function looksLikeJwtToken(value: string): boolean {
  return value.startsWith('eyJ') && value.split('.').length === 3 && value.length >= 60;
}

function readServerTmdbCredentials(): { apiKey: string; bearerToken: string } {
  const rawToken =
    normalizeEnvSecret(process.env.TMDB_TOKEN) ||
    normalizeEnvSecret(process.env.TMDB_READ_ACCESS_TOKEN) ||
    normalizeEnvSecret(process.env.TMDB_ACCESS_TOKEN) ||
    normalizeEnvSecret(process.env.TMDB_V4_TOKEN);

  let bearerToken = rawToken.replace(/^Bearer\s+/i, '').trim();
  let apiKey =
    normalizeEnvSecret(process.env.TMDB_API_KEY) ||
    normalizeEnvSecret(process.env.TMDB_KEY) ||
    normalizeEnvSecret(process.env.THE_MOVIE_DB_API_KEY);

  // If a TMDB v4 Read Access Token (JWT) was pasted into TMDB_API_KEY, send it via Bearer header.
  if (!bearerToken && apiKey && looksLikeJwtToken(apiKey)) {
    bearerToken = apiKey;
    apiKey = '';
  }

  // If a TMDB v3 32-char hex API key was pasted into TMDB_TOKEN, send it via ?api_key=.
  if (
    bearerToken &&
    !apiKey &&
    !looksLikeJwtToken(bearerToken) &&
    /^[a-f0-9]{32}$/i.test(bearerToken)
  ) {
    apiKey = bearerToken;
    bearerToken = '';
  }

  return { apiKey, bearerToken };
}

export function isTmdbConfigured(): boolean {
  const { apiKey, bearerToken } = readServerTmdbCredentials();
  return Boolean(apiKey || bearerToken);
}

function assertTmdbConfigured(): { apiKey: string; bearerToken: string } {
  const creds = readServerTmdbCredentials();
  if (!creds.apiKey && !creds.bearerToken) {
    throw new TmdbServiceError(
      'TMDB_CREDENTIALS_MISSING',
      503,
      'TMDB movie catalog requires TMDB_API_KEY or TMDB_TOKEN to be configured on the server.'
    );
  }
  return creds;
}

function redactSecretFromText(raw: string): string {
  return raw
    .replace(/([?&]api_key=)[^&\s]+/gi, '$1[REDACTED]')
    .replace(/(Bearer\s+)[A-Za-z0-9._\-]+/gi, '$1[REDACTED]');
}

export function getLanguageLabel(code: string | null | undefined): string {
  if (!code) return 'Unknown';
  const normalized = code.trim().toLowerCase();
  return LANGUAGE_LABELS[normalized] || normalized.toUpperCase();
}

export function parseStrictTmdbMovieId(raw: unknown): number | null {
  if (typeof raw === 'number') {
    return Number.isSafeInteger(raw) && raw > 0 && raw <= 9_999_999_999 ? raw : null;
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!/^\d{1,10}$/.test(trimmed)) return null;
    const parsed = Number(trimmed);
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
  }
  return null;
}

export function sanitizeLanguageParam(raw: unknown, fallback = 'en-US'): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  return /^[a-z]{2}(?:-[A-Z]{2})?$/.test(trimmed) ? trimmed : fallback;
}

export function sanitizeLanguageFilter(raw: unknown): MovieLanguageFilter | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().toLowerCase();
  return VALID_LANGUAGE_FILTERS.has(trimmed) ? (trimmed as MovieLanguageFilter) : null;
}

export function sanitizeSectionId(raw: unknown): MovieSectionId | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().toLowerCase();
  return VALID_SECTION_IDS.has(trimmed) ? (trimmed as MovieSectionId) : null;
}

export function sanitizeDiscoverSort(raw: unknown): MovieDiscoverSort {
  if (raw === 'top_rated' || raw === 'latest') return raw;
  return 'popular';
}

export function sanitizeGenreId(raw: unknown): number | null {
  if (typeof raw === 'number') {
    return Number.isInteger(raw) && raw > 0 && raw < 100_000 ? raw : null;
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!/^\d{1,5}$/.test(trimmed)) return null;
    const parsed = Number(trimmed);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
  }
  return null;
}

export function sanitizePageParam(raw: unknown): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 1) return 1;
  return Math.min(500, Math.floor(num));
}

export function sanitizeImagePath(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return /^\/[a-zA-Z0-9._-]+$/.test(trimmed) ? trimmed : null;
}

export function sanitizeImdbId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().toLowerCase();
  return /^tt\d{5,10}$/.test(trimmed) ? trimmed : null;
}

export function sanitizeHomepageUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export function buildTmdbImageUrl(
  path: unknown,
  size: TmdbPosterSize | TmdbBackdropSize = 'w500'
): string | null {
  const safePath = sanitizeImagePath(path);
  if (!safePath) return null;
  return `${TMDB_IMAGE_BASE_URL}/${size}${safePath}`;
}

function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function normalizeProductionCountries(raw: unknown): TmdbProductionCountry[] {
  if (!Array.isArray(raw)) return [];
  const out: TmdbProductionCountry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as { iso_3166_1?: unknown; name?: unknown };
    const code = typeof rec.iso_3166_1 === 'string' ? rec.iso_3166_1.trim().toUpperCase() : '';
    const name = typeof rec.name === 'string' ? rec.name.trim() : '';
    if (code && name) out.push({ iso_3166_1: code, name });
  }
  return out;
}

function normalizeSpokenLanguages(raw: unknown): TmdbSpokenLanguage[] {
  if (!Array.isArray(raw)) return [];
  const out: TmdbSpokenLanguage[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as { iso_639_1?: unknown; english_name?: unknown; name?: unknown };
    const code = typeof rec.iso_639_1 === 'string' ? rec.iso_639_1.trim().toLowerCase() : '';
    const englishName =
      typeof rec.english_name === 'string' ? rec.english_name.trim() : getLanguageLabel(code);
    const name = typeof rec.name === 'string' ? rec.name.trim() : englishName;
    if (code) out.push({ iso_639_1: code, english_name: englishName || getLanguageLabel(code), name });
  }
  return out;
}

function normalizeGenres(raw: unknown): TmdbGenre[] {
  if (!Array.isArray(raw)) return [];
  const out: TmdbGenre[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as { id?: unknown; name?: unknown };
    const id = sanitizeGenreId(rec.id);
    const name = typeof rec.name === 'string' ? rec.name.trim() : '';
    if (id && name) out.push({ id, name });
  }
  return out;
}

function normalizeOriginCountry(raw: unknown, productionCountries: TmdbProductionCountry[]): string[] {
  const codes = new Set<string>();
  if (Array.isArray(raw)) {
    for (const entry of raw) {
      if (typeof entry === 'string' && /^[a-zA-Z]{2}$/.test(entry.trim())) {
        codes.add(entry.trim().toUpperCase());
      }
    }
  }
  for (const pc of productionCountries) {
    codes.add(pc.iso_3166_1);
  }
  return Array.from(codes);
}

/**
 * Only returns true when TMDB explicitly lists Hindi ('hi') in spoken_languages
 * on a non-Hindi original-language film. Never guesses or assumes dubbing.
 */
export function hasVerifiedHindiDub(
  originalLanguage: string,
  spokenLanguages: TmdbSpokenLanguage[]
): boolean {
  const orig = originalLanguage.trim().toLowerCase();
  if (!orig || orig === 'hi') return false;
  return spokenLanguages.some((lang) => lang.iso_639_1.trim().toLowerCase() === 'hi');
}

function normalizeMovie(
  raw: RawTmdbMovie,
  genreMap: Map<number, string> = new Map()
): TmdbMovie | null {
  if (raw.adult === true) return null;
  const id = parseStrictTmdbMovieId(raw.id);
  const title =
    (typeof raw.title === 'string' ? raw.title.trim() : '') ||
    (typeof raw.original_title === 'string' ? raw.original_title.trim() : '');
  if (!id || !title) return null;

  const originalTitle =
    typeof raw.original_title === 'string' && raw.original_title.trim()
      ? raw.original_title.trim()
      : title;
  const originalLanguage =
    typeof raw.original_language === 'string' ? raw.original_language.trim().toLowerCase() : '';
  const productionCountries = normalizeProductionCountries(raw.production_countries);
  const originCountry = normalizeOriginCountry(raw.origin_country, productionCountries);
  const spokenLanguages = normalizeSpokenLanguages(raw.spoken_languages);

  const rawGenres = normalizeGenres(raw.genres);
  const genreIds =
    rawGenres.length > 0
      ? rawGenres.map((g) => g.id)
      : Array.isArray(raw.genre_ids)
        ? raw.genre_ids
            .map((gid) => sanitizeGenreId(gid))
            .filter((gid): gid is number => gid !== null)
        : [];
  const genreNames =
    rawGenres.length > 0
      ? rawGenres.map((g) => g.name)
      : genreIds
          .map((gid) => genreMap.get(gid))
          .filter((name): name is string => Boolean(name));

  const posterPath = sanitizeImagePath(raw.poster_path);
  const backdropPath = sanitizeImagePath(raw.backdrop_path);
  const releaseDate = typeof raw.release_date === 'string' ? raw.release_date.trim() : '';
  const yearMatch = releaseDate.match(/^(\d{4})/);
  const releaseYear = yearMatch ? Number(yearMatch[1]) : null;
  const voteAverageRaw = Number(raw.vote_average);
  const voteAverage =
    Number.isFinite(voteAverageRaw) && voteAverageRaw >= 0
      ? Math.round(voteAverageRaw * 10) / 10
      : 0;
  const voteCountRaw = Number(raw.vote_count);
  const voteCount =
    Number.isFinite(voteCountRaw) && voteCountRaw >= 0 ? Math.floor(voteCountRaw) : 0;
  const popularityRaw = Number(raw.popularity);
  const popularity = Number.isFinite(popularityRaw) && popularityRaw >= 0 ? popularityRaw : 0;

  return {
    id,
    title,
    original_title: originalTitle,
    original_language: originalLanguage,
    language_label: getLanguageLabel(originalLanguage),
    origin_country: originCountry,
    production_countries: productionCountries,
    spoken_languages: spokenLanguages,
    genre_ids: genreIds,
    genre_names: genreNames,
    poster_path: posterPath,
    backdrop_path: backdropPath,
    poster_url: buildTmdbImageUrl(posterPath, 'w500'),
    backdrop_url: buildTmdbImageUrl(backdropPath, 'w1280'),
    release_date: releaseDate,
    release_year: releaseYear && Number.isFinite(releaseYear) ? releaseYear : null,
    overview: typeof raw.overview === 'string' ? raw.overview.trim() : '',
    vote_average: voteAverage,
    vote_count: voteCount,
    popularity,
    hindi_audio_verified: hasVerifiedHindiDub(originalLanguage, spokenLanguages),
  };
}

/**
 * Computes Hindi-first ordering rank (lower number = higher priority):
 * 0: Hindi original (Bollywood / Indian)
 * 1: Hindi original (other region)
 * 2: Indian film with verified Hindi audio
 * 3: English / Hollywood film with verified Hindi audio
 * 4: Other film with verified Hindi audio
 * 5: Other Indian regional languages (bn, ta, te, ml, kn, mr, pa, gu, ur)
 * 6: English
 * 7: Japanese / Korean
 * 8: All other languages
 */
export function computeHindiPriorityRank(movie: TmdbMovie): number {
  const lang = movie.original_language.toLowerCase();
  const isIndia =
    movie.origin_country.includes('IN') ||
    movie.production_countries.some((c) => c.iso_3166_1 === 'IN');

  if (lang === 'hi') {
    return movie.origin_country.length === 0 || isIndia ? 0 : 1;
  }
  if (movie.hindi_audio_verified) {
    if (isIndia || INDIAN_REGIONAL_LANGS.has(lang)) return 2;
    if (lang === 'en') return 3;
    return 4;
  }
  if (isIndia || INDIAN_REGIONAL_LANGS.has(lang)) return 5;
  if (lang === 'en') return 6;
  if (lang === 'ja' || lang === 'ko') return 7;
  return 8;
}

export function sortMoviesHindiFirst(movies: TmdbMovie[]): TmdbMovie[] {
  return movies
    .map((movie, index) => ({
      movie,
      rank: computeHindiPriorityRank(movie),
      index,
    }))
    .sort((a, b) => {
      if (a.rank !== b.rank) return a.rank - b.rank;
      return a.index - b.index;
    })
    .map((entry) => entry.movie);
}

function deduplicateMovies(lists: TmdbMovie[][]): TmdbMovie[] {
  const map = new Map<number, TmdbMovie>();
  for (const list of lists) {
    for (const movie of list) {
      const existing = map.get(movie.id);
      if (!existing) {
        map.set(movie.id, movie);
      } else {
        // Merge richer fields (e.g. spoken_languages, overview, poster)
        map.set(movie.id, {
          ...existing,
          poster_path: existing.poster_path || movie.poster_path,
          poster_url: existing.poster_url || movie.poster_url,
          backdrop_path: existing.backdrop_path || movie.backdrop_path,
          backdrop_url: existing.backdrop_url || movie.backdrop_url,
          overview: existing.overview || movie.overview,
          spoken_languages:
            existing.spoken_languages.length > 0
              ? existing.spoken_languages
              : movie.spoken_languages,
          production_countries:
            existing.production_countries.length > 0
              ? existing.production_countries
              : movie.production_countries,
          origin_country:
            existing.origin_country.length > 0 ? existing.origin_country : movie.origin_country,
          genre_names:
            existing.genre_names.length > 0 ? existing.genre_names : movie.genre_names,
          hindi_audio_verified: existing.hindi_audio_verified || movie.hindi_audio_verified,
        });
      }
    }
  }
  return Array.from(map.values());
}

async function tmdbGet<T>(
  endpointPath: string,
  queryParams: Record<string, string | number | boolean | undefined> = {},
  cacheTtlMs = 5 * 60 * 1000
): Promise<T> {
  const { apiKey, bearerToken } = assertTmdbConfigured();

  const normalizedPath = endpointPath.replace(/^\/+/, '');
  const publicParams = new URLSearchParams();
  for (const [key, value] of Object.entries(queryParams)) {
    if (value !== undefined && value !== '') {
      publicParams.set(key, String(value));
    }
  }

  const cacheKey = `${normalizedPath}?${publicParams.toString()}`;
  const cached = readCache<T>(cacheKey);
  if (cached !== null) {
    return cached;
  }

  const requestParams = new URLSearchParams(publicParams);
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'User-Agent': MOVIE_BROWSER_UA,
  };

  if (bearerToken) {
    headers.Authorization = `Bearer ${bearerToken}`;
  } else if (apiKey) {
    requestParams.set('api_key', apiKey);
  }

  const qs = requestParams.toString();
  const url = `${TMDB_BASE_URL}/${normalizedPath}${qs ? `?${qs}` : ''}`;

  try {
    const response = await fetchWithTimeout(url, { method: 'GET', headers }, 9000);

    if (response.status === 401) {
      throw new TmdbServiceError(
        'TMDB_AUTH_FAILED',
        502,
        'TMDB rejected the configured server credential. Verify TMDB_API_KEY or TMDB_TOKEN on the backend server.'
      );
    }
    if (response.status === 404) {
      throw new TmdbServiceError('TMDB_NOT_FOUND', 404, 'Movie was not found on TMDB.');
    }
    if (!response.ok) {
      throw new TmdbServiceError(
        'TMDB_UPSTREAM_ERROR',
        502,
        `TMDB request failed with HTTP ${response.status}.`
      );
    }

    const data = (await response.json()) as T;
    writeCache(cacheKey, data, cacheTtlMs);
    return data;
  } catch (err) {
    if (err instanceof TmdbServiceError) {
      throw err;
    }
    const rawMsg = err instanceof Error ? err.message : 'Unable to reach TMDB service.';
    throw new TmdbServiceError('TMDB_UPSTREAM_ERROR', 502, redactSecretFromText(rawMsg));
  }
}

export async function getMovieGenres(language = 'en-US'): Promise<TmdbGenre[]> {
  const safeLang = sanitizeLanguageParam(language);
  const raw = await tmdbGet<{ genres?: unknown[] }>(
    'genre/movie/list',
    { language: safeLang },
    60 * 60 * 1000
  );
  return normalizeGenres(raw.genres);
}

async function getMovieGenreMap(language = 'en-US'): Promise<Map<number, string>> {
  try {
    const genres = await getMovieGenres(language);
    return new Map(genres.map((g) => [g.id, g.name]));
  } catch (err) {
    if (err instanceof TmdbServiceError && (err.code === 'TMDB_CREDENTIALS_MISSING' || err.code === 'TMDB_AUTH_FAILED')) {
      throw err;
    }
    return new Map();
  }
}

function normalizePageResponse(
  raw: RawTmdbListResponse,
  genreMap: Map<number, string>,
  fallbackPage: number
): TmdbMoviePageResponse {
  const rows = Array.isArray(raw.results) ? (raw.results as RawTmdbMovie[]) : [];
  const results = rows
    .map((row) => normalizeMovie(row, genreMap))
    .filter((item): item is TmdbMovie => item !== null);

  const page = sanitizePageParam(raw.page ?? fallbackPage);
  const totalPagesRaw = Number(raw.total_pages);
  const totalPages =
    Number.isFinite(totalPagesRaw) && totalPagesRaw >= 1
      ? Math.min(500, Math.floor(totalPagesRaw))
      : results.length > 0
        ? page
        : 1;
  const totalResultsRaw = Number(raw.total_results);
  const totalResults =
    Number.isFinite(totalResultsRaw) && totalResultsRaw >= 0
      ? Math.floor(totalResultsRaw)
      : results.length;

  return {
    success: true,
    page,
    total_pages: totalPages,
    total_results: totalResults,
    results,
    image_base_url: TMDB_IMAGE_BASE_URL,
  };
}

/**
 * Inspects TMDB movie/{id} spoken_languages with bounded concurrency
 * and keeps ONLY non-Hindi movies where Hindi ('hi') audio is explicitly reported.
 */
async function filterVerifiedHindiDubbed(
  candidates: TmdbMovie[],
  genreMap: Map<number, string>,
  maxToInspect = 16,
  maxResults = 16
): Promise<TmdbMovie[]> {
  const nonHindi = candidates
    .filter((m) => m.original_language !== 'hi')
    .slice(0, maxToInspect);
  if (nonHindi.length === 0) return [];

  const verified: TmdbMovie[] = [];
  const concurrency = 6;

  for (let i = 0; i < nonHindi.length && verified.length < maxResults; i += concurrency) {
    const batch = nonHindi.slice(i, i + concurrency);
    const enriched = await Promise.all(
      batch.map(async (item) => {
        try {
          const raw = await tmdbGet<RawTmdbMovie>(
            `movie/${item.id}`,
            { language: 'en-US' },
            15 * 60 * 1000
          );
          const normalized = normalizeMovie(raw, genreMap);
          if (normalized && normalized.hindi_audio_verified) {
            return normalized;
          }
          return null;
        } catch (err) {
          if (
            err instanceof TmdbServiceError &&
            (err.code === 'TMDB_CREDENTIALS_MISSING' || err.code === 'TMDB_AUTH_FAILED')
          ) {
            throw err;
          }
          return null;
        }
      })
    );
    for (const movie of enriched) {
      if (movie && verified.length < maxResults) {
        verified.push(movie);
      }
    }
  }

  return verified;
}

export async function getPopularMovies(options?: {
  language?: string;
  page?: number;
  hindiFirst?: boolean;
}): Promise<TmdbMoviePageResponse> {
  const language = sanitizeLanguageParam(options?.language);
  const page = sanitizePageParam(options?.page);
  const [genreMap, raw] = await Promise.all([
    getMovieGenreMap(language),
    tmdbGet<RawTmdbListResponse>('movie/popular', { language, page }),
  ]);
  const normalized = normalizePageResponse(raw, genreMap, page);
  if (options?.hindiFirst) {
    normalized.results = sortMoviesHindiFirst(normalized.results);
  }
  return normalized;
}

export async function getTrendingMoviesDay(options?: {
  language?: string;
  page?: number;
  hindiFirst?: boolean;
}): Promise<TmdbMoviePageResponse> {
  const language = sanitizeLanguageParam(options?.language);
  const page = sanitizePageParam(options?.page);
  const [genreMap, raw] = await Promise.all([
    getMovieGenreMap(language),
    tmdbGet<RawTmdbListResponse>('trending/movie/day', { language, page }),
  ]);
  const normalized = normalizePageResponse(raw, genreMap, page);
  if (options?.hindiFirst) {
    normalized.results = sortMoviesHindiFirst(normalized.results);
  }
  return normalized;
}

export async function getTopRatedMovies(options?: {
  language?: string;
  page?: number;
  hindiFirst?: boolean;
}): Promise<TmdbMoviePageResponse> {
  const language = sanitizeLanguageParam(options?.language);
  const page = sanitizePageParam(options?.page);
  const [genreMap, raw] = await Promise.all([
    getMovieGenreMap(language),
    tmdbGet<RawTmdbListResponse>('movie/top_rated', { language, page }),
  ]);
  const normalized = normalizePageResponse(raw, genreMap, page);
  if (options?.hindiFirst) {
    normalized.results = sortMoviesHindiFirst(normalized.results);
  }
  return normalized;
}

/**
 * Searches TMDB across English and Hindi metadata so Hindi titles,
 * transliterated Bollywood names, and English titles all match cleanly.
 * Results are deduplicated and ordered with Hindi priority first.
 */
export async function searchMovies(options: {
  query: string;
  language?: string;
  langFilter?: MovieLanguageFilter | null;
  page?: number;
}): Promise<TmdbMoviePageResponse> {
  const query = options.query.trim().slice(0, 120);
  if (!query) {
    throw new TmdbServiceError('TMDB_INVALID_PARAM', 400, 'Search query is required.');
  }
  const page = sanitizePageParam(options.page);
  const genreMap = await getMovieGenreMap('en-US');

  const [enRaw, hiRaw] = await Promise.all([
    tmdbGet<RawTmdbListResponse>(
      'search/movie',
      { query, language: 'en-US', page, include_adult: false, region: 'IN' },
      3 * 60 * 1000
    ),
    tmdbGet<RawTmdbListResponse>(
      'search/movie',
      { query, language: 'hi-IN', page, include_adult: false, region: 'IN' },
      3 * 60 * 1000
    ).catch((err) => {
      if (
        err instanceof TmdbServiceError &&
        (err.code === 'TMDB_CREDENTIALS_MISSING' || err.code === 'TMDB_AUTH_FAILED')
      ) {
        throw err;
      }
      return { page, total_pages: 1, total_results: 0, results: [] } as RawTmdbListResponse;
    }),
  ]);

  const enPage = normalizePageResponse(enRaw, genreMap, page);
  const hiPage = normalizePageResponse(hiRaw, genreMap, page);

  let merged = sortMoviesHindiFirst(deduplicateMovies([enPage.results, hiPage.results]));

  if (options.langFilter) {
    if (options.langFilter === 'other') {
      const excluded = new Set<string>(PRIMARY_FILTER_CODES);
      merged = merged.filter((m) => !excluded.has(m.original_language));
    } else {
      merged = merged.filter((m) => m.original_language === options.langFilter);
    }
  }

  return {
    success: true,
    page,
    total_pages: Math.max(enPage.total_pages, hiPage.total_pages),
    total_results: options.langFilter
      ? merged.length
      : Math.max(enPage.total_results, hiPage.total_results, merged.length),
    results: merged,
    image_base_url: TMDB_IMAGE_BASE_URL,
  };
}

export async function discoverMoviesByLanguage(options: {
  lang: MovieLanguageFilter;
  sort?: MovieDiscoverSort;
  genreId?: number | null;
  page?: number;
}): Promise<TmdbMoviePageResponse> {
  const page = sanitizePageParam(options.page);
  const sort = sanitizeDiscoverSort(options.sort);
  const today = getTodayIsoDate();
  const sortBy =
    sort === 'top_rated'
      ? 'vote_average.desc'
      : sort === 'latest'
        ? 'primary_release_date.desc'
        : 'popularity.desc';

  const params: Record<string, string | number | boolean | undefined> = {
    language: 'en-US',
    page,
    include_adult: false,
    include_video: false,
    sort_by: sortBy,
  };

  if (options.genreId) {
    params.with_genres = options.genreId;
  }

  if (sort === 'top_rated') {
    params['vote_count.gte'] = options.lang === 'hi' || options.lang === 'en' ? 100 : 25;
  } else if (sort === 'latest') {
    params['primary_release_date.lte'] = today;
    params['vote_count.gte'] = 3;
  }

  if (options.lang === 'other') {
    params.without_original_language = PRIMARY_FILTER_CODES.join(',');
  } else {
    params.with_original_language = options.lang;
    if (options.lang === 'hi') {
      params.region = 'IN';
    }
  }

  const [genreMap, raw] = await Promise.all([
    getMovieGenreMap('en-US'),
    tmdbGet<RawTmdbListResponse>('discover/movie', params, 5 * 60 * 1000),
  ]);

  return normalizePageResponse(raw, genreMap, page);
}

export async function getMovieSectionPage(
  sectionId: MovieSectionId,
  pageInput = 1
): Promise<TmdbMoviePageResponse> {
  const page = sanitizePageParam(pageInput);
  const meta = MOVIE_SECTION_DEFINITIONS[sectionId];
  const today = getTodayIsoDate();
  const genreMap = await getMovieGenreMap('en-US');

  const attachMeta = (res: TmdbMoviePageResponse): TmdbMoviePageResponse => ({
    ...res,
    section_id: sectionId,
    section_title: meta.title,
    section_subtitle: meta.subtitle,
    verified_dub_only: Boolean(meta.verifiedDubOnly),
  });

  switch (sectionId) {
    case 'hindi': {
      const raw = await tmdbGet<RawTmdbListResponse>('discover/movie', {
        language: 'en-US',
        with_original_language: 'hi',
        sort_by: 'popularity.desc',
        include_adult: false,
        page,
      });
      return attachMeta(normalizePageResponse(raw, genreMap, page));
    }

    case 'trending-hindi': {
      const [trendRaw, hiDiscoverRaw] = await Promise.all([
        tmdbGet<RawTmdbListResponse>('trending/movie/day', { language: 'en-US', page }),
        tmdbGet<RawTmdbListResponse>('discover/movie', {
          language: 'en-US',
          with_original_language: 'hi',
          region: 'IN',
          sort_by: 'popularity.desc',
          'primary_release_date.lte': today,
          include_adult: false,
          page,
        }),
      ]);
      const trendHi = normalizePageResponse(trendRaw, genreMap, page).results.filter(
        (m) => m.original_language === 'hi'
      );
      const discoverHi = normalizePageResponse(hiDiscoverRaw, genreMap, page);
      return attachMeta({
        ...discoverHi,
        results: deduplicateMovies([trendHi, discoverHi.results]),
      });
    }

    case 'popular-hindi': {
      const raw = await tmdbGet<RawTmdbListResponse>('discover/movie', {
        language: 'en-US',
        with_original_language: 'hi',
        region: 'IN',
        sort_by: 'popularity.desc',
        'vote_count.gte': 25,
        include_adult: false,
        page,
      });
      return attachMeta(normalizePageResponse(raw, genreMap, page));
    }

    case 'latest-hindi': {
      const raw = await tmdbGet<RawTmdbListResponse>('discover/movie', {
        language: 'en-US',
        with_original_language: 'hi',
        region: 'IN',
        sort_by: 'primary_release_date.desc',
        'primary_release_date.lte': today,
        'vote_count.gte': 3,
        include_adult: false,
        page,
      });
      return attachMeta(normalizePageResponse(raw, genreMap, page));
    }

    case 'bollywood': {
      const raw = await tmdbGet<RawTmdbListResponse>('discover/movie', {
        language: 'en-US',
        with_original_language: 'hi',
        with_origin_country: 'IN',
        sort_by: 'popularity.desc',
        include_adult: false,
        page,
      });
      return attachMeta(normalizePageResponse(raw, genreMap, page));
    }

    case 'south-hindi-dubbed': {
      const raw = await tmdbGet<RawTmdbListResponse>('discover/movie', {
        language: 'en-US',
        with_original_language: 'ta|te|ml|kn',
        with_origin_country: 'IN',
        sort_by: 'popularity.desc',
        include_adult: false,
        page,
      });
      const base = normalizePageResponse(raw, genreMap, page);
      const verified = await filterVerifiedHindiDubbed(base.results, genreMap, 12, 12);
      return attachMeta({
        ...base,
        results: verified,
      });
    }

    case 'hollywood-hindi-dubbed': {
      const raw = await tmdbGet<RawTmdbListResponse>('discover/movie', {
        language: 'en-US',
        with_original_language: 'en',
        with_origin_country: 'US',
        sort_by: 'popularity.desc',
        include_adult: false,
        page,
      });
      const base = normalizePageResponse(raw, genreMap, page);
      const verified = await filterVerifiedHindiDubbed(base.results, genreMap, 12, 12);
      return attachMeta({
        ...base,
        results: verified,
      });
    }

    case 'hindi-dubbed': {
      const [southRes, hollywoodRes] = await Promise.all([
        getMovieSectionPage('south-hindi-dubbed', page),
        getMovieSectionPage('hollywood-hindi-dubbed', page),
      ]);
      const combined = sortMoviesHindiFirst(
        deduplicateMovies([southRes.results, hollywoodRes.results])
      );
      return attachMeta({
        success: true,
        page,
        total_pages: Math.max(southRes.total_pages, hollywoodRes.total_pages),
        total_results: combined.length,
        results: combined,
        image_base_url: TMDB_IMAGE_BASE_URL,
      });
    }

    case 'action':
    case 'romantic':
    case 'comedy': {
      const genreId = sectionId === 'action' ? 28 : sectionId === 'romantic' ? 10749 : 35;
      const [hiRaw, globalRaw] = await Promise.all([
        tmdbGet<RawTmdbListResponse>('discover/movie', {
          language: 'en-US',
          with_original_language: 'hi',
          with_genres: genreId,
          sort_by: 'popularity.desc',
          include_adult: false,
          page,
        }),
        tmdbGet<RawTmdbListResponse>('discover/movie', {
          language: 'en-US',
          with_genres: genreId,
          without_original_language: 'hi',
          sort_by: 'popularity.desc',
          include_adult: false,
          page,
        }),
      ]);
      const hiPage = normalizePageResponse(hiRaw, genreMap, page);
      const globalPage = normalizePageResponse(globalRaw, genreMap, page);
      return attachMeta({
        success: true,
        page,
        total_pages: Math.max(hiPage.total_pages, globalPage.total_pages),
        total_results: hiPage.total_results + globalPage.total_results,
        results: sortMoviesHindiFirst(deduplicateMovies([hiPage.results, globalPage.results])),
        image_base_url: TMDB_IMAGE_BASE_URL,
      });
    }

    case 'all': {
      const [hiRaw, popularRaw] = await Promise.all([
        tmdbGet<RawTmdbListResponse>('discover/movie', {
          language: 'en-US',
          with_original_language: 'hi',
          sort_by: 'popularity.desc',
          include_adult: false,
          page,
        }),
        tmdbGet<RawTmdbListResponse>('movie/popular', {
          language: 'en-US',
          page,
        }),
      ]);
      const hiPage = normalizePageResponse(hiRaw, genreMap, page);
      const popPage = normalizePageResponse(popularRaw, genreMap, page);
      return attachMeta({
        success: true,
        page,
        total_pages: Math.max(hiPage.total_pages, popPage.total_pages),
        total_results: Math.max(popPage.total_results, hiPage.total_results),
        results: sortMoviesHindiFirst(deduplicateMovies([hiPage.results, popPage.results])),
        image_base_url: TMDB_IMAGE_BASE_URL,
      });
    }

    case 'international': {
      const [topRaw, discRaw] = await Promise.all([
        tmdbGet<RawTmdbListResponse>('movie/top_rated', {
          language: 'en-US',
          page,
        }),
        tmdbGet<RawTmdbListResponse>('discover/movie', {
          language: 'en-US',
          without_origin_country: 'IN',
          sort_by: 'popularity.desc',
          include_adult: false,
          page,
        }),
      ]);
      const discPage = normalizePageResponse(discRaw, genreMap, page);
      const topIntl = normalizePageResponse(topRaw, genreMap, page).results.filter(
        (m) => m.original_language !== 'hi' && !m.origin_country.includes('IN')
      );
      return attachMeta({
        ...discPage,
        results: deduplicateMovies([discPage.results, topIntl]),
      });
    }
  }
}

export async function getHindiFirstHomeCatalog(): Promise<TmdbHomeCatalogResponse> {
  assertTmdbConfigured();

  const cached = readCache<TmdbHomeCatalogResponse>('__home_catalog_hi_v1');
  if (cached !== null) {
    return cached;
  }

  const genres = await getMovieGenres('en-US');

  const sectionIdsToFetch: MovieSectionId[] = [
    'hindi',
    'trending-hindi',
    'popular-hindi',
    'latest-hindi',
    'bollywood',
    'south-hindi-dubbed',
    'hollywood-hindi-dubbed',
    'action',
    'romantic',
    'comedy',
    'all',
    'international',
  ];

  const settled = await Promise.allSettled(
    sectionIdsToFetch.map((id) => getMovieSectionPage(id, 1))
  );

  let fulfilledCount = 0;
  let firstError: unknown = null;
  const sectionResults = new Map<MovieSectionId, TmdbMovie[]>();

  for (let i = 0; i < sectionIdsToFetch.length; i++) {
    const id = sectionIdsToFetch[i];
    const outcome = settled[i];
    if (outcome.status === 'fulfilled') {
      fulfilledCount++;
      sectionResults.set(id, outcome.value.results);
    } else {
      const reason = outcome.reason;
      if (
        reason instanceof TmdbServiceError &&
        (reason.code === 'TMDB_CREDENTIALS_MISSING' || reason.code === 'TMDB_AUTH_FAILED')
      ) {
        throw reason;
      }
      if (!firstError) firstError = reason;
      sectionResults.set(id, []);
    }
  }

  if (fulfilledCount === 0 && firstError) {
    throw firstError;
  }

  const hindi = { results: sectionResults.get('hindi') || [] };
  const trendingHindi = { results: sectionResults.get('trending-hindi') || [] };
  const popularHindi = { results: sectionResults.get('popular-hindi') || [] };
  const latestHindi = { results: sectionResults.get('latest-hindi') || [] };
  const bollywood = { results: sectionResults.get('bollywood') || [] };
  const southDubbed = { results: sectionResults.get('south-hindi-dubbed') || [] };
  const hollywoodDubbed = { results: sectionResults.get('hollywood-hindi-dubbed') || [] };
  const action = { results: sectionResults.get('action') || [] };
  const romantic = { results: sectionResults.get('romantic') || [] };
  const comedy = { results: sectionResults.get('comedy') || [] };
  const all = { results: sectionResults.get('all') || [] };
  const international = { results: sectionResults.get('international') || [] };

  const combinedHindiDubbed = sortMoviesHindiFirst(
    deduplicateMovies([southDubbed.results, hollywoodDubbed.results])
  );

  const orderedSections: TmdbHomeSection[] = [
    { id: 'hindi', ...MOVIE_SECTION_DEFINITIONS.hindi, items: hindi.results.slice(0, 18) },
    {
      id: 'trending-hindi',
      ...MOVIE_SECTION_DEFINITIONS['trending-hindi'],
      items: trendingHindi.results.slice(0, 18),
    },
    {
      id: 'popular-hindi',
      ...MOVIE_SECTION_DEFINITIONS['popular-hindi'],
      items: popularHindi.results.slice(0, 18),
    },
    {
      id: 'latest-hindi',
      ...MOVIE_SECTION_DEFINITIONS['latest-hindi'],
      items: latestHindi.results.slice(0, 18),
    },
    {
      id: 'hindi-dubbed',
      title: MOVIE_SECTION_DEFINITIONS['hindi-dubbed'].title,
      subtitle: MOVIE_SECTION_DEFINITIONS['hindi-dubbed'].subtitle,
      verified_dub_only: true,
      items: combinedHindiDubbed.slice(0, 18),
    },
    {
      id: 'bollywood',
      ...MOVIE_SECTION_DEFINITIONS.bollywood,
      items: bollywood.results.slice(0, 18),
    },
    {
      id: 'south-hindi-dubbed',
      title: MOVIE_SECTION_DEFINITIONS['south-hindi-dubbed'].title,
      subtitle: MOVIE_SECTION_DEFINITIONS['south-hindi-dubbed'].subtitle,
      verified_dub_only: true,
      items: southDubbed.results.slice(0, 18),
    },
    {
      id: 'hollywood-hindi-dubbed',
      title: MOVIE_SECTION_DEFINITIONS['hollywood-hindi-dubbed'].title,
      subtitle: MOVIE_SECTION_DEFINITIONS['hollywood-hindi-dubbed'].subtitle,
      verified_dub_only: true,
      items: hollywoodDubbed.results.slice(0, 18),
    },
    { id: 'action', ...MOVIE_SECTION_DEFINITIONS.action, items: action.results.slice(0, 18) },
    { id: 'romantic', ...MOVIE_SECTION_DEFINITIONS.romantic, items: romantic.results.slice(0, 18) },
    { id: 'comedy', ...MOVIE_SECTION_DEFINITIONS.comedy, items: comedy.results.slice(0, 18) },
    { id: 'all', ...MOVIE_SECTION_DEFINITIONS.all, items: all.results.slice(0, 18) },
    {
      id: 'international',
      ...MOVIE_SECTION_DEFINITIONS.international,
      items: international.results.slice(0, 18),
    },
  ];

  const featured =
    trendingHindi.results.find((m) => m.backdrop_url && m.poster_url) ||
    hindi.results.find((m) => m.backdrop_url && m.poster_url) ||
    hindi.results[0] ||
    all.results[0] ||
    null;

  const payload: TmdbHomeCatalogResponse = {
    success: true,
    default_language: 'hi',
    featured,
    genres,
    sections: orderedSections,
    image_base_url: TMDB_IMAGE_BASE_URL,
    fetched_at: new Date().toISOString(),
  };

  writeCache('__home_catalog_hi_v1', payload, 8 * 60 * 1000);
  return payload;
}

export async function getMovieExternalIds(rawMovieId: number | string): Promise<TmdbExternalIds> {
  const movieId = parseStrictTmdbMovieId(rawMovieId);
  if (!movieId) {
    throw new TmdbServiceError(
      'TMDB_INVALID_PARAM',
      400,
      'A valid numeric TMDB movie ID is required.'
    );
  }

  const raw = await tmdbGet<Record<string, unknown>>(
    `movie/${movieId}/external_ids`,
    {},
    15 * 60 * 1000
  );

  const strOrNull = (val: unknown): string | null =>
    typeof val === 'string' && val.trim() ? val.trim() : null;

  return {
    id: movieId,
    imdb_id: sanitizeImdbId(raw.imdb_id),
    wikidata_id: strOrNull(raw.wikidata_id),
    facebook_id: strOrNull(raw.facebook_id),
    instagram_id: strOrNull(raw.instagram_id),
    twitter_id: strOrNull(raw.twitter_id),
  };
}

export async function getSimilarMovies(
  rawMovieId: number | string,
  options?: { language?: string; page?: number }
): Promise<TmdbMoviePageResponse> {
  const movieId = parseStrictTmdbMovieId(rawMovieId);
  if (!movieId) {
    throw new TmdbServiceError(
      'TMDB_INVALID_PARAM',
      400,
      'A valid numeric TMDB movie ID is required.'
    );
  }
  const language = sanitizeLanguageParam(options?.language);
  const page = sanitizePageParam(options?.page);
  const [genreMap, raw] = await Promise.all([
    getMovieGenreMap(language),
    tmdbGet<RawTmdbListResponse>(`movie/${movieId}/similar`, { language, page }, 10 * 60 * 1000),
  ]);
  const normalized = normalizePageResponse(raw, genreMap, page);
  normalized.results = sortMoviesHindiFirst(normalized.results);
  return normalized;
}

export async function getMovieDetails(
  rawMovieId: number | string,
  options?: { language?: string }
): Promise<TmdbMovieDetails> {
  const movieId = parseStrictTmdbMovieId(rawMovieId);
  if (!movieId) {
    throw new TmdbServiceError(
      'TMDB_INVALID_PARAM',
      400,
      'A valid numeric TMDB movie ID is required.'
    );
  }

  const language = sanitizeLanguageParam(options?.language);
  const [genreMap, rawDetail, externalIds] = await Promise.all([
    getMovieGenreMap(language),
    tmdbGet<RawTmdbMovie>(
      `movie/${movieId}`,
      { language, append_to_response: 'similar' },
      15 * 60 * 1000
    ),
    getMovieExternalIds(movieId),
  ]);

  const base = normalizeMovie(rawDetail, genreMap);
  if (!base) {
    throw new TmdbServiceError('TMDB_NOT_FOUND', 404, 'Movie details are unavailable.');
  }

  const similarRows = Array.isArray(rawDetail.similar?.results)
    ? (rawDetail.similar.results as RawTmdbMovie[])
    : [];
  const similar = sortMoviesHindiFirst(
    similarRows
      .map((row) => normalizeMovie(row, genreMap))
      .filter((item): item is TmdbMovie => item !== null && item.id !== movieId)
  ).slice(0, 16);

  const runtimeRaw = Number(rawDetail.runtime);
  const runtime =
    Number.isFinite(runtimeRaw) && runtimeRaw > 0 ? Math.floor(runtimeRaw) : null;

  return {
    ...base,
    imdb_id: externalIds.imdb_id || sanitizeImdbId(rawDetail.imdb_id),
    tagline: typeof rawDetail.tagline === 'string' ? rawDetail.tagline.trim() : '',
    runtime,
    status: typeof rawDetail.status === 'string' ? rawDetail.status.trim() : '',
    genres: normalizeGenres(rawDetail.genres),
    homepage: sanitizeHomepageUrl(rawDetail.homepage),
    similar,
  };
}
