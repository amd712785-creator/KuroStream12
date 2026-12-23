import type { ProfileFrameId } from '@/src/types/frames';
import type { VideoQualityPreference } from '@/src/utils/videoQuality';

export type MediaFormat = 'TV' | 'TV_SHORT' | 'MOVIE' | 'SPECIAL' | 'OVA' | 'ONA' | 'MUSIC' | string;
export type MediaStatus = 'FINISHED' | 'RELEASING' | 'NOT_YET_RELEASED' | 'CANCELLED' | 'HIATUS' | string;

export interface AnimeTitle {
  romaji?: string | null;
  english?: string | null;
  native?: string | null;
}

export interface AnimeCoverImage {
  extraLarge?: string | null;
  large?: string | null;
  medium?: string | null;
  color?: string | null;
}

export interface AnimeStudio {
  id: number;
  name: string;
  isAnimationStudio?: boolean;
}

export interface AnimeNextAiring {
  episode: number;
  airingAt: number;
  timeUntilAiring?: number;
}

export interface AnimeTrailer {
  id?: string | null;
  site?: string | null;
  thumbnail?: string | null;
}

export interface AnimeStreamingEpisode {
  title?: string | null;
  thumbnail?: string | null;
  url?: string | null;
  site?: string | null;
}

export interface AnimeRelationEdge {
  relationType: string;
  node: AnimeSummary;
}

export interface AnimeSummary {
  id: number;
  idMal?: number | null;
  title: AnimeTitle;
  coverImage: AnimeCoverImage;
  bannerImage?: string | null;
  format?: MediaFormat | null;
  status?: MediaStatus | null;
  episodes?: number | null;
  duration?: number | null;
  season?: string | null;
  seasonYear?: number | null;
  averageScore?: number | null;
  popularity?: number | null;
  genres?: string[];
  description?: string | null;
  nextAiringEpisode?: AnimeNextAiring | null;
}

export interface AnimeDetail extends AnimeSummary {
  studios?: {
    nodes?: AnimeStudio[];
  };
  trailer?: AnimeTrailer | null;
  streamingEpisodes?: AnimeStreamingEpisode[];
  relations?: {
    edges?: AnimeRelationEdge[];
  };
}

export interface AiringScheduleItem {
  id: number;
  airingAt: number;
  episode: number;
  media: AnimeSummary;
}

export interface EpisodeItem {
  id: string;
  dubId?: string;
  number: number;
  title: string;
  description?: string;
  image?: string | null;
  airDate?: string | null;
  runtime?: number | null;
  isFiller?: boolean;
  hasDub?: boolean;
  externalUrl?: string | null;
}

export interface StreamSource {
  url: string;
  quality: string;
  type: 'hls' | 'mp4' | 'embed';
  isM3U8: boolean;
  language?: string;
  provider?: string;
  headers?: Record<string, string>;
}

export interface StreamSubtitle {
  url: string;
  lang: string;
  label: string;
}

export interface StreamServer {
  name: string;
  url?: string;
}

export interface SkipInterval {
  start: number;
  end: number;
  type?: 'op' | 'ed' | 'mixed-op' | 'mixed-ed' | 'recap';
  source?: 'aniskip' | 'provider';
}

export interface ParsedStreamResult {
  sources: StreamSource[];
  subtitles: StreamSubtitle[];
  servers: StreamServer[];
  headers?: Record<string, string>;
  downloadUrl?: string;
  intro?: SkipInterval;
  outro?: SkipInterval;
  recap?: SkipInterval;
  hasHindiAudio?: boolean;
  audioLanguages?: string[];
  requestedLanguage?: 'sub' | 'dub' | 'hindi';
  providerSource?: string;
  matchedAnimeTitle?: string;
  matchedEpisodeNumber?: number;
  matchedSeasonName?: string;
  rawResponse?: unknown;
}

export interface AudioTrackStatus {
  available: boolean;
  verified: boolean;
  blockedByCloudflare?: boolean;
  languages?: string[];
  reason?: string;
}

export interface AudioAvailabilityResponse {
  anilistId?: number;
  malId?: number | null;
  episodeNumber: number;
  sub: AudioTrackStatus;
  dub: AudioTrackStatus;
  hindi: AudioTrackStatus;
  checkedAt: string;
}

export interface StreamFetchError {
  message: string;
  statusCode?: number;
  endpointUrl: string;
  detail?: string;
}

export interface AnimeWorldItem {
  title: string;
  image: string | null;
  proxyImage?: string | null;
  year: string | null;
  rating: string | null;
  type: 'series' | 'movie';
  seriesId?: string;
  movieId?: string;
}

export interface AnimeWorldSeason {
  seasonNumber: string;
  seasonName: string;
  episodes: string;
  seasonId: string;
  postId?: string;
  isSubOnly?: boolean;
}

export interface AnimeWorldEpisode {
  episodeId: string;
  title: string;
  episodeNumber: string;
  airDate: string | null;
  image: string | null;
  proxyImage?: string | null;
  overview: string | null;
}

export interface AnimeWorldStreamItem {
  language: string;
  url: string;
  type: 'hls' | 'mp4' | 'embed';
  label: string;
}

export interface AnimeWorldStreamResponse {
  success: boolean;
  type: 'episode' | 'movie';
  source: string;
  title: string;
  poster?: string | null;
  banner?: string | null;
  year?: string | null;
  rating?: string | null;
  description?: string | null;
  hasHindiAudio: boolean;
  audioLanguages: string[];
  stream: {
    streamLink: string | null;
    file: string | null;
    type: 'hls' | 'mp4' | 'embed';
  };
  streams: AnimeWorldStreamItem[];
  error?: string;
}

export interface AniZipMappings {
  anilistId?: number | null;
  malId?: number | null;
  anidbId?: number | null;
  thetvdbId?: number | null;
  kitsuId?: number | null;
  imdbId?: string | null;
  themoviedbId?: string | null;
}

export interface AniZipEpisodeMeta {
  episodeNumber: number;
  absoluteEpisodeNumber?: number;
  seasonNumber?: number;
  title: string;
  nativeTitle?: string;
  romajiTitle?: string;
  overview?: string;
  image?: string | null;
  airDate?: string | null;
  runtime?: number | null;
  rating?: string | null;
}

export interface AniZipResponse {
  found: boolean;
  anilistId: number;
  mappings: AniZipMappings;
  episodeCount: number;
  episodes: Record<string, AniZipEpisodeMeta>;
  error?: string;
}

export interface AniSkipResponse {
  found: boolean;
  malId: number;
  episodeNumber: number;
  intro?: SkipInterval;
  outro?: SkipInterval;
  recap?: SkipInterval;
  skipTimes: SkipInterval[];
}

export interface LibraryAnimeItem {
  animeId: number;
  title: string;
  coverImage: string;
  format?: string;
  episodes?: number;
  averageScore?: number;
  addedAt: number;
}

export interface WatchHistoryItem {
  animeId: number;
  title: string;
  coverImage: string;
  episodeId: string;
  episodeNumber: number;
  episodeTitle?: string;
  serverName?: string;
  progressSeconds: number;
  durationSeconds: number;
  audioMode: 'sub' | 'dub' | 'hindi';
  updatedAt: number;
}

export interface WatchLogEntry {
  id: string;
  ownerId: string;
  animeId: number;
  animeTitle: string;
  coverImage: string;
  episodeId: string;
  episodeNumber: number;
  episodeTitle?: string;
  serverName: string;
  audioMode: 'sub' | 'dub' | 'hindi';
  watchedSeconds: number;
  progressSeconds: number;
  durationSeconds: number;
  completed: boolean;
  watchedDate: string;
  startedAt: number;
  updatedAt: number;
}

export type ThemeMode = 'dark' | 'light';

export type ThemeId =
  | 'midnight-purple'
  | 'deep-black'
  | 'ocean-blue'
  | 'crimson-red'
  | 'emerald-green'
  | 'rose-pink'
  | 'amoled-black';

export interface ThemeConfig {
  id: ThemeId;
  name: string;
  tagline: string;
  previewColor: string;
  accentFrom: string;
  accentTo: string;
  glowColor: string;
  bgDark: string;
  surfaceDark: string;
  description: string;
  contrastRatio: string;
}

export type AchievementId =
  | 'first_watch'
  | 'streak_3'
  | 'streak_7'
  | 'streak_30'
  | 'streak_100'
  | 'anime_explorer'
  | 'anime_master'
  | 'anime_legend'
  | 'binge_watcher'
  | 'marathon_legend';

export type BadgeTier = 'bronze' | 'silver' | 'gold' | 'diamond' | 'purple';

export type AchievementMetricType =
  | 'first_watch'
  | 'streak'
  | 'unique_anime'
  | 'episodes'
  | 'daily_binge'
  | 'watch_hours';

export interface AchievementBadge {
  id: AchievementId;
  emoji: string;
  title: string;
  description: string;
  targetCount: number;
  unitLabel: string;
  metricType: AchievementMetricType;
  tier: BadgeTier;
  accentHex: string;
  secondaryHex: string;
  badgeLabel: string;
}

export interface StreakMilestone {
  days: number;
  title: string;
  rewardBadge: string;
  unlocked: boolean;
}

export interface UserWatchStats {
  theme?: ThemeId;
  themeMode?: ThemeMode;
  streakCurrent: number;
  streakLongest: number;
  streakLastWatchedDate?: string;
  streakWatchedDays: string[];
  totalEpisodesCompleted: number;
  todayEpisodesCompleted: number;
  todayCompletedDate?: string;
  totalWatchSeconds: number;
  todayWatchSeconds: number;
  todayWatchDate?: string;
  watchedAnimeIds: string[];
  dailyWatchSeconds: Record<string, number>;
  unlockedAchievements: string[];
  achievementUnlockDates: Record<string, string>;
  equippedBadges?: AchievementId[];
  equippedFrame?: ProfileFrameId;
  lastCheckinDate?: string;
  checkinStreak?: number;
  totalCheckins?: number;
  coins?: number;
}

export interface EquipBadgeResult {
  ok: boolean;
  equipped: boolean;
  message?: string;
  reason?: 'auth_required' | 'locked' | 'max_limit' | 'error';
}

export interface UserPreferences {
  displayName: string;
  photoURL?: string;
  bannerURL?: string;
  preferredAudio: 'sub' | 'dub' | 'hindi';
  autoNext: boolean;
  theme?: ThemeId;
  themeMode?: ThemeMode;
  equippedFrame?: ProfileFrameId;
  loadingTheme?: DynamicLoadingStyleId | 'default';
  loadingAnimationsEnabled?: boolean;
  loadingLightweightMode?: boolean;
  kurostreamId?: string;
  status?: string;
  defaultQuality?: VideoQualityPreference;
  themeColor?: 'purple' | 'red' | 'blue' | 'pink' | 'gold' | 'cyan' | 'emerald';
  preferredLanguage?: 'sub' | 'dub' | 'hindi' | 'bengali';
  favoriteGenres?: string[];
  favoriteAnimeIds?: number[];
  notificationPreferences?: Partial<UserNotificationPreferences>;
  notificationSchedule?: Partial<NotificationSchedulePreferences>;
}

export interface UserProfileSlot {
  id: string;
  ownerId: string;
  name: string;
  avatarUrl: string;
  isKids: boolean;
  isPrimary?: boolean;
  createdAt: number;
  updatedAt: number;
}

export type CharacterRole = 'Main' | 'Supporting' | 'Villain' | 'Background';
export type CharacterRoleFilter = 'ALL' | 'MAIN' | 'SUPPORTING' | 'VILLAIN';

export interface CharacterVoiceActor {
  id: number;
  name: string;
  nativeName?: string | null;
  language?: string | null;
  imageUrl?: string | null;
}

export interface CharacterAnimeAppearance {
  animeId: number;
  title: string;
  coverImage?: string | null;
  bannerImage?: string | null;
  role: CharacterRole;
  format?: string | null;
}

export interface CharacterProfile {
  key: string;
  anilistId?: number | null;
  customId?: string | null;
  name: string;
  nativeName?: string | null;
  animeTitle?: string | null;
  animeMediaId?: number | null;
  description?: string | null;
  gender?: string | null;
  birthday?: string | null;
  age?: string | null;
  height?: string | null;
  personality?: string | null;
  role: CharacterRole;
  abilities?: string[];
  imageUrl: string;
  bannerUrl?: string | null;
  voiceActors?: CharacterVoiceActor[];
  relatedCharacters?: CharacterAnimeAppearance[];
  favourites?: number | null;
  visible: boolean;
  featured: boolean;
  createdBy?: string;
  createdAt: number;
  updatedAt: number;
}

export interface FavoriteCharacterItem {
  characterKey: string;
  name: string;
  imageUrl: string;
  animeTitle?: string | null;
  role?: CharacterRole;
  addedAt: number;
}

export type DynamicLoadingStyleId =
  | 'purple-galaxy'
  | 'anime-aura'
  | 'neon-particles'
  | 'sakura-petals'
  | 'cinematic-glow'
  | 'minimal-dark';

export interface DynamicLoadingStyleMeta {
  id: DynamicLoadingStyleId;
  name: string;
  tagline: string;
  description: string;
  accentColor: string;
}

export interface DynamicLoadingConfig {
  globalEnabled: boolean;
  defaultStyle: DynamicLoadingStyleId;
  durationMs: number;
  enabledStyles: DynamicLoadingStyleId[];
  updatedBy?: string;
  updatedAt: number;
}

export interface AnimeCharacterAvatar {
  id: number;
  name: string;
  nativeName?: string | null;
  imageUrl: string;
  mediumImageUrl?: string | null;
  seriesTitle: string;
  role?: string | null;
  favourites?: number | null;
}

export type BannerFrequency =
  | 'once_per_session'
  | 'once_per_day'
  | 'once_per_user'
  | 'always_on_launch';

export interface PopupBanner {
  id: string;
  title: string;
  description: string;
  imageUrl: string;
  buttonText?: string;
  destinationUrl?: string;
  openInNewTab: boolean;
  enabled: boolean;
  startAt?: string;
  expiresAt?: string;
  frequency: BannerFrequency;
  createdBy: string;
  createdAt: number;
  updatedAt: number;
}

export interface PopupBannerInput {
  title: string;
  description: string;
  imageUrl: string;
  buttonText?: string;
  destinationUrl?: string;
  openInNewTab: boolean;
  enabled: boolean;
  startAt?: string;
  expiresAt?: string;
  frequency: BannerFrequency;
}

export interface DailyTrafficPoint {
  date: string;
  visits: number;
  activeUsers: number;
  registeredActive: number;
}

export interface AdminServerStats {
  currentlyOnlineUsers: number;
  onlineRegisteredUsers: number;
  onlineGuestUsers: number;
  usersActiveToday: number;
  registeredActiveToday: number;
  guestActiveToday: number;
  wau?: number;
  mau?: number;
  totalWebsiteVisits: number;
  visitsToday: number;
  totalUniqueVisitors: number;
  dailySeries: DailyTrafficPoint[];
  dailySeries90?: DailyTrafficPoint[];
  updatedAt: string;
}

export interface RegisteredUsersStats {
  totalRegisteredUsers: number;
  totalActiveRegisteredUsers: number;
  registeredActiveToday: number;
  registeredLast7Days: number;
}

// ==========================================
// NOTIFICATION CENTER TYPES
// ==========================================
export type NotificationCategory =
  | 'new_episode'
  | 'new_release'
  | 'new_movie'
  | 'new_content'
  | 'app_update'
  | 'admin_announcement'
  | 'maintenance'
  | 'service_alert'
  | 'account_alert';

export type UserNotificationPreferences = Record<NotificationCategory, boolean>;

export type NotificationTargetType = 'all' | 'selected';

export type NotificationContentType = 'anime' | 'movie' | 'episode' | 'series' | 'announcement';

export type NotificationDigestFrequency = 'off' | 'daily' | 'weekly';

export type NotificationSoundOption =
  | 'cineflix_pulse'
  | 'cinematic_chime'
  | 'subtle_ping'
  | 'default'
  | 'silent';

export interface NotificationSchedulePreferences {
  enabled: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  sound: NotificationSoundOption;
  posterNotificationsEnabled: boolean;
  digestFrequency: NotificationDigestFrequency;
  dailyDigestTime: string;
  weeklyDigestDay: number;
  remindBeforeEpisode: boolean;
  reminderLeadMinutes: number;
  snoozeMinutes: number;
}

export interface GlobalNotificationRecord {
  id: string;
  category: NotificationCategory;
  title: string;
  message: string;
  targetType: NotificationTargetType;
  targetUserIds: string[];
  actionUrl?: string;
  animeId?: number;
  movieId?: string;
  episodeNumber?: number;
  posterUrl?: string;
  contentType?: NotificationContentType;
  contentId?: string;
  groupKey?: string;
  enabled: boolean;
  startAt?: string;
  expiresAt?: string;
  createdBy: string;
  createdAt: number;
  updatedAt: number;
}

export interface NotificationCategorySettings {
  id: 'global';
  enabledCategories: Record<NotificationCategory, boolean>;
  updatedBy: string;
  updatedAt: number;
}

export interface UserPersonalNotification {
  id: string;
  ownerId: string;
  category: NotificationCategory;
  title: string;
  message: string;
  read: boolean;
  actionUrl?: string;
  animeId?: number;
  movieId?: string;
  episodeNumber?: number;
  posterUrl?: string;
  contentType?: NotificationContentType;
  contentId?: string;
  groupKey?: string;
  createdAt: number;
  updatedAt: number;
}

export interface UserNotificationStateRecord {
  id: string;
  ownerId: string;
  notificationId: string;
  read: boolean;
  deleted: boolean;
  updatedAt: number;
}

export interface UnifiedNotificationItem {
  id: string;
  source: 'global' | 'personal';
  category: NotificationCategory;
  title: string;
  message: string;
  read: boolean;
  actionUrl?: string;
  animeId?: number;
  movieId?: string;
  episodeNumber?: number;
  posterUrl?: string;
  contentType?: NotificationContentType;
  contentId?: string;
  groupKey?: string;
  createdAt: number;
  updatedAt: number;
}

export interface NotificationReminderRecord {
  id: string;
  ownerId: string;
  notificationId: string;
  title: string;
  message: string;
  posterUrl?: string;
  contentType?: NotificationContentType;
  animeId?: number;
  movieId?: string;
  episodeNumber?: number;
  actionUrl?: string;
  remindAt: number;
  status: 'pending' | 'triggered' | 'dismissed';
  createdAt: number;
  updatedAt: number;
}

// ==========================================
// ANIME RELEASE CALENDAR TYPES
// ==========================================
export type CalendarEpisodeStatus = 'upcoming' | 'released' | 'delayed';

export interface CalendarScheduleOverride {
  id: string;
  animeId?: number;
  airingScheduleId?: number;
  title: string;
  posterUrl?: string;
  episodeNumber: number;
  releaseAt: number;
  status: CalendarEpisodeStatus;
  removed: boolean;
  note?: string;
  updatedBy: string;
  createdAt: number;
  updatedAt: number;
}

export interface MergedCalendarEvent {
  key: string;
  airingScheduleId?: number;
  overrideId?: string;
  animeId?: number;
  title: string;
  posterUrl?: string;
  episodeNumber: number;
  releaseAtMs: number;
  status: CalendarEpisodeStatus;
  note?: string;
  isManual: boolean;
  isOverridden: boolean;
}

// ==========================================
// USER LEVEL & XP TYPES
// ==========================================
export type XpActionType =
  | 'first_episode'
  | 'episode_complete'
  | 'daily_goal'
  | 'daily_login'
  | 'streak_milestone';

export interface XpHistoryItem {
  id: string;
  ownerId: string;
  eventKey: string;
  actionType: XpActionType;
  xpDelta: number;
  reason: string;
  animeTitle?: string;
  episodeNumber?: number;
  levelAfter: number;
  createdAt: number;
}

export interface XpLevelInfo {
  level: number;
  title: string;
  totalXp: number;
  currentLevelFloorXp: number;
  nextLevelXp: number;
  xpIntoLevel: number;
  xpNeededForNext: number;
  progressPercent: number;
  isMaxRank: boolean;
  isUnlimitedAdmin?: boolean;
}

export interface LevelUpEventPayload {
  fromLevel: number;
  toLevel: number;
  title: string;
  xpGained: number;
  reason: string;
}

// ==========================================
// MOVIE STREAMING TYPES (IMDBPLAY)
// ==========================================
export type MovieSourceId = 'imdbplay';

export type MovieExtractorStatusKind =
  | 'available'
  | 'embed_only'
  | 'unavailable'
  | 'requires_credential'
  | 'error';

export interface MovieSourceOverview {
  id: MovieSourceId;
  name: string;
  status: MovieExtractorStatusKind;
  streamCount: number;
  subtitleCount: number;
  latencyMs: number;
  note?: string;
}

export interface MovieSourceHealthItem {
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

export interface MovieStreamsApiResponse {
  success: boolean;
  requestedSource: MovieSourceId;
  selectedSource: MovieSourceId | null;
  selectedSourceName: string | null;
  metadata: {
    title: string;
    romajiTitle?: string;
    year?: number | null;
    tmdbId?: number | null;
    imdbId?: string | null;
    anilistId?: number | null;
    malId?: number | null;
  };
  streams: Array<{
    url: string;
    quality: string;
    type: 'hls' | 'mp4' | 'embed';
    isM3U8: boolean;
    language?: string;
    provider?: string;
    headers?: Record<string, string>;
  }>;
  subtitles: Array<{
    url: string;
    lang: string;
    label: string;
  }>;
  headers?: Record<string, string>;
  sources: MovieSourceOverview[];
  error?: string;
  checkedAt: string;
}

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

export type TmdbApiErrorCode =
  | 'AUTH_REQUIRED'
  | 'TMDB_CREDENTIALS_MISSING'
  | 'TMDB_INVALID_PARAM'
  | 'TMDB_AUTH_FAILED'
  | 'TMDB_NOT_FOUND'
  | 'TMDB_UPSTREAM_ERROR';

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
