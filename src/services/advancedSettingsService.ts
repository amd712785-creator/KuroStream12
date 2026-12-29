import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, logFirestoreError, OperationType } from '@/src/lib/firebase';

export type TextScaleOption = 'small' | 'default' | 'large' | 'xlarge';
export type StartupPageOption = '/' | '/anime' | '/movie' | '/tv-series' | '/schedule' | '/profile';
export type SubtitleFontSizeOption = 'xs' | 'sm' | 'md' | 'lg' | 'xl';
export type SubtitleFontFamilyOption = 'sans' | 'serif' | 'mono' | 'display';
export type SubtitlePositionOption = 'bottom' | 'lower' | 'middle' | 'top';
export type PreferredSubtitleLangOption = 'en' | 'hi' | 'bn' | 'ja' | 'es' | 'off';
export type PreferredCountryOption = 'all' | 'JP' | 'IN' | 'US' | 'KR' | 'CN' | 'GB';
export type RecommendationModeOption = 'balanced' | 'trending' | 'genre-match' | 'hindi-first' | 'recent';
export type AppLanguageOption = 'en' | 'hi' | 'bn' | 'es' | 'ja';
export type DateFormatOption = 'auto' | 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD' | 'DD MMM YYYY';
export type TimeFormatOption = 'auto' | '12h' | '24h';
export type RegionalContentFilterOption = 'global' | 'prioritize' | 'strict';

export interface DataPrivacySettings {
  saveSearchHistory: boolean;
  trackPlaybackActivity: boolean;
  profilePrivate: boolean;
  personalizedRecommendations: boolean;
}

export interface AccessibilitySettings {
  reduceMotion: boolean;
  highContrast: boolean;
  textScale: TextScaleOption;
  screenReaderEnhanced: boolean;
  hapticFeedback: boolean;
  largerTouchTargets: boolean;
  enhancedFocus: boolean;
}

export interface SmartBehaviorSettings {
  defaultStartupPage: StartupPageOption;
  rememberLastTab: boolean;
  autoRefreshHome: boolean;
  hideWatchedContent: boolean;
  hideUnavailableContent: boolean;
  autoResumeLastSession: boolean;
  backgroundPlayback: boolean;
  confirmBeforeExitPlayer: boolean;
}

export interface SubtitleCustomSettings {
  fontSize: SubtitleFontSizeOption;
  fontFamily: SubtitleFontFamilyOption;
  textColor: string;
  backgroundColor: string;
  backgroundOpacity: number; // 0-100
  position: SubtitlePositionOption;
  delaySeconds: number; // -5 to +5
}

export interface ContentPreferenceSettings {
  preferredSubtitleLanguage: PreferredSubtitleLangOption;
  preferredContentCountry: PreferredCountryOption;
  preferredAnimeCategories: string[];
  preferredMovieIndustries: string[];
  recommendationMode: RecommendationModeOption;
}

export interface NetworkIntelligenceSettings {
  autoOptimizeNetwork: boolean;
  dataSaverMode: boolean;
}

export interface LocaleSettings {
  appLanguage: AppLanguageOption;
  dateFormat: DateFormatOption;
  timeFormat: TimeFormatOption;
  regionalContentFilter: RegionalContentFilterOption;
}

export interface LabsSettings {
  playerStatsHud: boolean;
  playerExtendedSkip: boolean;
  playerLowLatency: boolean;
  uiCompactCards: boolean;
  uiAmbientGlow: boolean;
  betaEnrolled: boolean;
  betaEnrolledAt: number | null;
}

export interface AdvancedSettingsState {
  privacy: DataPrivacySettings;
  accessibility: AccessibilitySettings;
  behavior: SmartBehaviorSettings;
  subtitles: SubtitleCustomSettings;
  content: ContentPreferenceSettings;
  network: NetworkIntelligenceSettings;
  locale: LocaleSettings;
  labs: LabsSettings;
  updatedAt: number;
}

export const ADVANCED_SETTINGS_STORAGE_KEY = 'cineflix_advanced_settings_v1';
export const LAST_ROUTE_STORAGE_KEY = 'cineflix_last_route_v1';
export const RECENT_SEARCHES_KEY = 'kurostream_recent_searches_v1';
export const ADVANCED_SETTINGS_EVENT = 'cineflix:advanced-settings-updated';
export const SEARCH_HISTORY_EVENT = 'cineflix:search-history-updated';
export const PLAYER_DIAGNOSTICS_EVENT = 'cineflix:player-diagnostics-updated';

export const ANIME_CATEGORY_OPTIONS = [
  'Action',
  'Shonen',
  'Romance',
  'Fantasy',
  'Sci-Fi',
  'Slice of Life',
  'Horror',
  'Sports',
  'Comedy',
  'Mystery',
] as const;

export const MOVIE_INDUSTRY_OPTIONS: Array<{ id: string; label: string; lang: string }> = [
  { id: 'hollywood', label: 'Hollywood', lang: 'en' },
  { id: 'bollywood', label: 'Bollywood', lang: 'hi' },
  { id: 'south-indian', label: 'South Indian', lang: 'ta' },
  { id: 'korean', label: 'Korean', lang: 'ko' },
  { id: 'anime-films', label: 'Anime Films', lang: 'ja' },
  { id: 'japanese', label: 'Japanese Cinema', lang: 'ja' },
];

export const DEFAULT_ADVANCED_SETTINGS: AdvancedSettingsState = {
  privacy: {
    saveSearchHistory: true,
    trackPlaybackActivity: true,
    profilePrivate: false,
    personalizedRecommendations: true,
  },
  accessibility: {
    reduceMotion: false,
    highContrast: false,
    textScale: 'default',
    screenReaderEnhanced: false,
    hapticFeedback: true,
    largerTouchTargets: false,
    enhancedFocus: false,
  },
  behavior: {
    defaultStartupPage: '/',
    rememberLastTab: false,
    autoRefreshHome: false,
    hideWatchedContent: false,
    hideUnavailableContent: false,
    autoResumeLastSession: false,
    backgroundPlayback: false,
    confirmBeforeExitPlayer: false,
  },
  subtitles: {
    fontSize: 'md',
    fontFamily: 'sans',
    textColor: '#ffffff',
    backgroundColor: '#000000',
    backgroundOpacity: 70,
    position: 'bottom',
    delaySeconds: 0,
  },
  content: {
    preferredSubtitleLanguage: 'en',
    preferredContentCountry: 'all',
    preferredAnimeCategories: [],
    preferredMovieIndustries: [],
    recommendationMode: 'balanced',
  },
  network: {
    autoOptimizeNetwork: true,
    dataSaverMode: false,
  },
  locale: {
    appLanguage: 'en',
    dateFormat: 'auto',
    timeFormat: 'auto',
    regionalContentFilter: 'prioritize',
  },
  labs: {
    playerStatsHud: false,
    playerExtendedSkip: false,
    playerLowLatency: false,
    uiCompactCards: false,
    uiAmbientGlow: false,
    betaEnrolled: false,
    betaEnrolledAt: null,
  },
  updatedAt: 0,
};

const VALID_TEXT_SCALES = new Set<TextScaleOption>(['small', 'default', 'large', 'xlarge']);
const VALID_STARTUP_PAGES = new Set<StartupPageOption>([
  '/',
  '/anime',
  '/movie',
  '/tv-series',
  '/schedule',
  '/profile',
]);
const VALID_SUB_SIZES = new Set<SubtitleFontSizeOption>(['xs', 'sm', 'md', 'lg', 'xl']);
const VALID_SUB_FONTS = new Set<SubtitleFontFamilyOption>(['sans', 'serif', 'mono', 'display']);
const VALID_SUB_POSITIONS = new Set<SubtitlePositionOption>(['bottom', 'lower', 'middle', 'top']);
const VALID_SUB_LANGS = new Set<PreferredSubtitleLangOption>(['en', 'hi', 'bn', 'ja', 'es', 'off']);
const VALID_COUNTRIES = new Set<PreferredCountryOption>(['all', 'JP', 'IN', 'US', 'KR', 'CN', 'GB']);
const VALID_REC_MODES = new Set<RecommendationModeOption>([
  'balanced',
  'trending',
  'genre-match',
  'hindi-first',
  'recent',
]);
const VALID_SUB_COLORS = new Set(['#ffffff', '#fde047', '#67e8f9', '#86efac', '#fca5a5']);
const VALID_SUB_BG_COLORS = new Set(['#000000', '#0f172a', '#3b0764', '#7f1d1d']);
const VALID_ANIME_CATS = new Set<string>(ANIME_CATEGORY_OPTIONS);
const VALID_MOVIE_INDUSTRIES = new Set<string>(MOVIE_INDUSTRY_OPTIONS.map((i) => i.id));
const VALID_APP_LANGS = new Set<AppLanguageOption>(['en', 'hi', 'bn', 'es', 'ja']);
const VALID_DATE_FORMATS = new Set<DateFormatOption>([
  'auto',
  'DD/MM/YYYY',
  'MM/DD/YYYY',
  'YYYY-MM-DD',
  'DD MMM YYYY',
]);
const VALID_TIME_FORMATS = new Set<TimeFormatOption>(['auto', '12h', '24h']);
const VALID_REGIONAL_FILTERS = new Set<RegionalContentFilterOption>([
  'global',
  'prioritize',
  'strict',
]);

function clampNumber(val: unknown, min: number, max: number, fallback: number): number {
  const num = typeof val === 'number' && Number.isFinite(val) ? val : fallback;
  return Math.max(min, Math.min(max, num));
}

export function sanitizeAdvancedSettings(raw: unknown): AdvancedSettingsState {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, Record<string, unknown>>) : {};
  const priv = src.privacy || {};
  const acc = src.accessibility || {};
  const beh = src.behavior || {};
  const sub = src.subtitles || {};
  const cnt = src.content || {};
  const net = src.network || {};
  const loc = src.locale || {};
  const labs = src.labs || {};

  const safeCategories = Array.isArray(cnt.preferredAnimeCategories)
    ? cnt.preferredAnimeCategories
        .filter((x): x is string => typeof x === 'string' && VALID_ANIME_CATS.has(x))
        .slice(0, 10)
    : DEFAULT_ADVANCED_SETTINGS.content.preferredAnimeCategories;

  const safeIndustries = Array.isArray(cnt.preferredMovieIndustries)
    ? cnt.preferredMovieIndustries
        .filter((x): x is string => typeof x === 'string' && VALID_MOVIE_INDUSTRIES.has(x))
        .slice(0, 6)
    : DEFAULT_ADVANCED_SETTINGS.content.preferredMovieIndustries;

  return {
    privacy: {
      saveSearchHistory:
        typeof priv.saveSearchHistory === 'boolean'
          ? priv.saveSearchHistory
          : DEFAULT_ADVANCED_SETTINGS.privacy.saveSearchHistory,
      trackPlaybackActivity:
        typeof priv.trackPlaybackActivity === 'boolean'
          ? priv.trackPlaybackActivity
          : DEFAULT_ADVANCED_SETTINGS.privacy.trackPlaybackActivity,
      profilePrivate:
        typeof priv.profilePrivate === 'boolean'
          ? priv.profilePrivate
          : DEFAULT_ADVANCED_SETTINGS.privacy.profilePrivate,
      personalizedRecommendations:
        typeof priv.personalizedRecommendations === 'boolean'
          ? priv.personalizedRecommendations
          : DEFAULT_ADVANCED_SETTINGS.privacy.personalizedRecommendations,
    },
    accessibility: {
      reduceMotion: Boolean(acc.reduceMotion),
      highContrast: Boolean(acc.highContrast),
      textScale: VALID_TEXT_SCALES.has(acc.textScale as TextScaleOption)
        ? (acc.textScale as TextScaleOption)
        : 'default',
      screenReaderEnhanced: Boolean(acc.screenReaderEnhanced),
      hapticFeedback:
        typeof acc.hapticFeedback === 'boolean' ? acc.hapticFeedback : true,
      largerTouchTargets: Boolean(acc.largerTouchTargets),
      enhancedFocus: Boolean(acc.enhancedFocus),
    },
    behavior: {
      defaultStartupPage: VALID_STARTUP_PAGES.has(beh.defaultStartupPage as StartupPageOption)
        ? (beh.defaultStartupPage as StartupPageOption)
        : '/',
      rememberLastTab: Boolean(beh.rememberLastTab),
      autoRefreshHome: Boolean(beh.autoRefreshHome),
      hideWatchedContent: Boolean(beh.hideWatchedContent),
      hideUnavailableContent: Boolean(beh.hideUnavailableContent),
      autoResumeLastSession: Boolean(beh.autoResumeLastSession),
      backgroundPlayback: Boolean(beh.backgroundPlayback),
      confirmBeforeExitPlayer: Boolean(beh.confirmBeforeExitPlayer),
    },
    subtitles: {
      fontSize: VALID_SUB_SIZES.has(sub.fontSize as SubtitleFontSizeOption)
        ? (sub.fontSize as SubtitleFontSizeOption)
        : 'md',
      fontFamily: VALID_SUB_FONTS.has(sub.fontFamily as SubtitleFontFamilyOption)
        ? (sub.fontFamily as SubtitleFontFamilyOption)
        : 'sans',
      textColor:
        typeof sub.textColor === 'string' && VALID_SUB_COLORS.has(sub.textColor)
          ? sub.textColor
          : '#ffffff',
      backgroundColor:
        typeof sub.backgroundColor === 'string' && VALID_SUB_BG_COLORS.has(sub.backgroundColor)
          ? sub.backgroundColor
          : '#000000',
      backgroundOpacity: Math.round(clampNumber(sub.backgroundOpacity, 0, 100, 70)),
      position: VALID_SUB_POSITIONS.has(sub.position as SubtitlePositionOption)
        ? (sub.position as SubtitlePositionOption)
        : 'bottom',
      delaySeconds: Math.round(clampNumber(sub.delaySeconds, -5, 5, 0) * 4) / 4,
    },
    content: {
      preferredSubtitleLanguage: VALID_SUB_LANGS.has(
        cnt.preferredSubtitleLanguage as PreferredSubtitleLangOption
      )
        ? (cnt.preferredSubtitleLanguage as PreferredSubtitleLangOption)
        : 'en',
      preferredContentCountry: VALID_COUNTRIES.has(
        cnt.preferredContentCountry as PreferredCountryOption
      )
        ? (cnt.preferredContentCountry as PreferredCountryOption)
        : 'all',
      preferredAnimeCategories: Array.from(new Set(safeCategories)),
      preferredMovieIndustries: Array.from(new Set(safeIndustries)),
      recommendationMode: VALID_REC_MODES.has(cnt.recommendationMode as RecommendationModeOption)
        ? (cnt.recommendationMode as RecommendationModeOption)
        : 'balanced',
    },
    network: {
      autoOptimizeNetwork:
        typeof net.autoOptimizeNetwork === 'boolean' ? net.autoOptimizeNetwork : true,
      dataSaverMode: Boolean(net.dataSaverMode),
    },
    locale: {
      appLanguage: VALID_APP_LANGS.has(loc.appLanguage as AppLanguageOption)
        ? (loc.appLanguage as AppLanguageOption)
        : 'en',
      dateFormat: VALID_DATE_FORMATS.has(loc.dateFormat as DateFormatOption)
        ? (loc.dateFormat as DateFormatOption)
        : 'auto',
      timeFormat: VALID_TIME_FORMATS.has(loc.timeFormat as TimeFormatOption)
        ? (loc.timeFormat as TimeFormatOption)
        : 'auto',
      regionalContentFilter: VALID_REGIONAL_FILTERS.has(
        loc.regionalContentFilter as RegionalContentFilterOption
      )
        ? (loc.regionalContentFilter as RegionalContentFilterOption)
        : 'prioritize',
    },
    labs: {
      playerStatsHud: Boolean(labs.playerStatsHud),
      playerExtendedSkip: Boolean(labs.playerExtendedSkip),
      playerLowLatency: Boolean(labs.playerLowLatency),
      uiCompactCards: Boolean(labs.uiCompactCards),
      uiAmbientGlow: Boolean(labs.uiAmbientGlow),
      betaEnrolled: Boolean(labs.betaEnrolled),
      betaEnrolledAt:
        typeof labs.betaEnrolledAt === 'number' && Number.isFinite(labs.betaEnrolledAt) && labs.betaEnrolledAt > 0
          ? labs.betaEnrolledAt
          : null,
    },
    updatedAt: typeof (raw as { updatedAt?: unknown })?.updatedAt === 'number'
      ? (raw as { updatedAt: number }).updatedAt
      : Date.now(),
  };
}

export function getAdvancedSettings(): AdvancedSettingsState {
  if (typeof window === 'undefined') return DEFAULT_ADVANCED_SETTINGS;
  try {
    const raw = localStorage.getItem(ADVANCED_SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_ADVANCED_SETTINGS;
    return sanitizeAdvancedSettings(JSON.parse(raw));
  } catch {
    return DEFAULT_ADVANCED_SETTINGS;
  }
}

export function applyAccessibilitySettingsToDom(settings: AccessibilitySettings): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-reduce-motion', settings.reduceMotion ? 'true' : 'false');
  root.setAttribute('data-high-contrast', settings.highContrast ? 'true' : 'false');
  root.setAttribute('data-text-scale', settings.textScale);
  root.setAttribute('data-sr-enhanced', settings.screenReaderEnhanced ? 'true' : 'false');
  root.setAttribute('data-large-targets', settings.largerTouchTargets ? 'true' : 'false');
  root.setAttribute('data-focus-ring', settings.enhancedFocus ? 'true' : 'false');
}

export function applyLocaleAndLabsToDom(state: AdvancedSettingsState): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('lang', state.locale.appLanguage || 'en');
  root.setAttribute('data-labs-compact', state.labs.uiCompactCards ? 'true' : 'false');
  root.setAttribute('data-labs-ambient', state.labs.uiAmbientGlow ? 'true' : 'false');
}

export function announceForScreenReader(message: string): void {
  if (typeof document === 'undefined' || !message.trim()) return;
  const settings = getAdvancedSettings();
  if (!settings.accessibility.screenReaderEnhanced) return;
  let region = document.getElementById('cineflix-sr-announcer');
  if (!region) {
    region = document.createElement('div');
    region.id = 'cineflix-sr-announcer';
    region.setAttribute('role', 'status');
    region.setAttribute('aria-live', 'polite');
    region.setAttribute('aria-atomic', 'true');
    region.className = 'sr-only';
    document.body.appendChild(region);
  }
  region.textContent = '';
  window.setTimeout(() => {
    if (region) region.textContent = message;
  }, 40);
}

export function isHapticsSupported(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

export function triggerHaptic(pattern: number | number[] = 12): void {
  if (!isHapticsSupported()) return;
  const settings = getAdvancedSettings();
  if (!settings.accessibility.hapticFeedback) return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // ignore unsupported vibration errors
  }
}

export function saveAdvancedSettingsLocal(next: AdvancedSettingsState): AdvancedSettingsState {
  const sanitized = sanitizeAdvancedSettings({ ...next, updatedAt: Date.now() });
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(ADVANCED_SETTINGS_STORAGE_KEY, JSON.stringify(sanitized));
    } catch {
      // ignore localStorage quota errors
    }
    applyAccessibilitySettingsToDom(sanitized.accessibility);
    applyLocaleAndLabsToDom(sanitized);
    window.dispatchEvent(new CustomEvent(ADVANCED_SETTINGS_EVENT, { detail: sanitized }));
  }
  return sanitized;
}

export async function syncAdvancedSettingsToCloud(
  uid: string | null | undefined,
  next: AdvancedSettingsState
): Promise<boolean> {
  if (!uid || !db) return false;
  const path = `users/${uid}/settings/advanced`;
  try {
    const clean = sanitizeAdvancedSettings(next);
    await setDoc(doc(db, path), {
      id: 'advanced',
      ownerId: uid,
      privacy: clean.privacy,
      accessibility: clean.accessibility,
      behavior: clean.behavior,
      subtitles: clean.subtitles,
      content: clean.content,
      network: clean.network,
      locale: clean.locale,
      labs: clean.labs,
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    const code = (err as { code?: string } | null)?.code || '';
    if (code !== 'unavailable') {
      logFirestoreError(err, OperationType.WRITE, path);
    }
    return false;
  }
}

export async function loadAdvancedSettingsFromCloud(
  uid: string | null | undefined
): Promise<AdvancedSettingsState | null> {
  if (!uid || !db) return null;
  const path = `users/${uid}/settings/advanced`;
  try {
    const snap = await getDoc(doc(db, path));
    if (!snap.exists()) return null;
    const data = snap.data();
    const merged = sanitizeAdvancedSettings(data);
    saveAdvancedSettingsLocal(merged);
    return merged;
  } catch (err) {
    const code = (err as { code?: string } | null)?.code || '';
    if (code !== 'unavailable' && code !== 'permission-denied') {
      logFirestoreError(err, OperationType.GET, path);
    }
    return null;
  }
}

export async function updateAdvancedSettings(
  patch: {
    privacy?: Partial<DataPrivacySettings>;
    accessibility?: Partial<AccessibilitySettings>;
    behavior?: Partial<SmartBehaviorSettings>;
    subtitles?: Partial<SubtitleCustomSettings>;
    content?: Partial<ContentPreferenceSettings>;
    network?: Partial<NetworkIntelligenceSettings>;
    locale?: Partial<LocaleSettings>;
    labs?: Partial<LabsSettings>;
  },
  uid?: string | null
): Promise<{ settings: AdvancedSettingsState; cloudSynced: boolean }> {
  const current = getAdvancedSettings();
  const next: AdvancedSettingsState = {
    privacy: { ...current.privacy, ...(patch.privacy || {}) },
    accessibility: { ...current.accessibility, ...(patch.accessibility || {}) },
    behavior: { ...current.behavior, ...(patch.behavior || {}) },
    subtitles: { ...current.subtitles, ...(patch.subtitles || {}) },
    content: { ...current.content, ...(patch.content || {}) },
    network: { ...current.network, ...(patch.network || {}) },
    locale: { ...current.locale, ...(patch.locale || {}) },
    labs: { ...current.labs, ...(patch.labs || {}) },
    updatedAt: Date.now(),
  };
  const saved = saveAdvancedSettingsLocal(next);
  triggerHaptic(10);
  const cloudSynced = uid ? await syncAdvancedSettingsToCloud(uid, saved) : false;
  return { settings: saved, cloudSynced };
}

export function getSearchHistoryEntries(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      : [];
  } catch {
    return [];
  }
}

export function clearStoredSearchHistory(): number {
  const count = getSearchHistoryEntries().length;
  if (typeof window !== 'undefined') {
    try {
      localStorage.removeItem(RECENT_SEARCHES_KEY);
    } catch {
      // ignore
    }
    window.dispatchEvent(new CustomEvent(SEARCH_HISTORY_EVENT, { detail: [] }));
  }
  return count;
}

export function recordLastVisitedRoute(pathname: string): void {
  if (typeof window === 'undefined') return;
  const settings = getAdvancedSettings();
  if (!settings.behavior.rememberLastTab) return;
  const allow = new Set<StartupPageOption>([
    '/',
    '/anime',
    '/movie',
    '/tv-series',
    '/schedule',
    '/profile',
  ]);
  if (allow.has(pathname as StartupPageOption)) {
    try {
      localStorage.setItem(LAST_ROUTE_STORAGE_KEY, pathname);
    } catch {
      // ignore
    }
  }
}

export function getLastVisitedRoute(): StartupPageOption | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(LAST_ROUTE_STORAGE_KEY);
    if (raw && VALID_STARTUP_PAGES.has(raw as StartupPageOption)) {
      return raw as StartupPageOption;
    }
  } catch {
    // ignore
  }
  return null;
}

export interface LivePlayerDiagnostics {
  streamType: 'hls' | 'mp4' | 'embed' | 'none';
  qualityLabel: string;
  resolution: string;
  bufferedAheadSec: number;
  estimatedBandwidthMbps: number | null;
  lastFragLatencyMs: number | null;
  droppedFrames: number | null;
  totalFrames: number | null;
  stallCount: number;
  subtitleTracksCount: number;
  updatedAt: number;
}

let latestPlayerDiagnostics: LivePlayerDiagnostics | null = null;

export function reportPlayerDiagnostics(diag: LivePlayerDiagnostics): void {
  latestPlayerDiagnostics = diag;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(PLAYER_DIAGNOSTICS_EVENT, { detail: diag }));
  }
}

export function getLatestPlayerDiagnostics(): LivePlayerDiagnostics | null {
  return latestPlayerDiagnostics;
}

export function getSubtitleCssFontSize(size: SubtitleFontSizeOption): string {
  switch (size) {
    case 'xs':
      return '0.8rem';
    case 'sm':
      return '0.95rem';
    case 'lg':
      return '1.35rem';
    case 'xl':
      return '1.65rem';
    case 'md':
    default:
      return '1.12rem';
  }
}

export function getSubtitleCssFontFamily(family: SubtitleFontFamilyOption): string {
  switch (family) {
    case 'serif':
      return 'Georgia, Cambria, "Times New Roman", serif';
    case 'mono':
      return '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace';
    case 'display':
      return '"Outfit", system-ui, sans-serif';
    case 'sans':
    default:
      return '"Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  }
}

export function hexToRgba(hex: string, opacityPercent: number): string {
  const clean = hex.replace('#', '');
  const safeHex = clean.length === 6 ? clean : '000000';
  const r = parseInt(safeHex.slice(0, 2), 16) || 0;
  const g = parseInt(safeHex.slice(2, 4), 16) || 0;
  const b = parseInt(safeHex.slice(4, 6), 16) || 0;
  const a = Math.max(0, Math.min(1, opacityPercent / 100));
  return `rgba(${r}, ${g}, ${b}, ${a.toFixed(2)})`;
}

// Hydrate accessibility, locale, and labs attributes immediately on module load
if (typeof window !== 'undefined') {
  const initial = getAdvancedSettings();
  applyAccessibilitySettingsToDom(initial.accessibility);
  applyLocaleAndLabsToDom(initial);
}
