import type { StreamSource } from '@/src/types/anime';

export type VideoQualityTier = '360p' | '480p' | '720p' | '1080p' | '1440p' | '2160p';
export type VideoQualityPreference = 'auto' | VideoQualityTier;

export const VIDEO_QUALITY_STORAGE_KEY = 'kurostream_default_quality_v1';
export const VIDEO_QUALITY_CHANGED_EVENT = 'kurostream:quality-changed';

export const SELECTABLE_QUALITY_PREFERENCES: readonly VideoQualityPreference[] = [
  'auto',
  '480p',
  '720p',
  '1080p',
  '1440p',
  '2160p',
];

export const ALL_VALID_QUALITY_PREFERENCES: readonly VideoQualityPreference[] = [
  'auto',
  '360p',
  '480p',
  '720p',
  '1080p',
  '1440p',
  '2160p',
];

const VALID_QUALITY_SET = new Set<string>(ALL_VALID_QUALITY_PREFERENCES);

export const QUALITY_TIER_RANK: Record<VideoQualityTier, number> = {
  '360p': 360,
  '480p': 480,
  '720p': 720,
  '1080p': 1080,
  '1440p': 1440,
  '2160p': 2160,
};

export interface QualityDisplayMeta {
  value: VideoQualityPreference;
  label: string;
  shortLabel: string;
  badge: string;
  description: string;
}

const QUALITY_DISPLAY_MAP: Record<VideoQualityPreference, QualityDisplayMeta> = {
  auto: {
    value: 'auto',
    label: 'Auto',
    shortLabel: 'Auto',
    badge: 'AUTO',
    description: 'Best available quality for your connection',
  },
  '360p': {
    value: '360p',
    label: '360p',
    shortLabel: '360p',
    badge: 'SD',
    description: 'Data saver standard definition',
  },
  '480p': {
    value: '480p',
    label: '480p',
    shortLabel: '480p',
    badge: 'SD',
    description: 'Standard definition',
  },
  '720p': {
    value: '720p HD',
    shortLabel: '720p HD',
    badge: 'HD',
    description: 'High definition',
  } as never,
  '1080p': {
    value: '1080p',
    label: '1080p Full HD',
    shortLabel: '1080p FHD',
    badge: 'FHD',
    description: 'Crisp full high definition',
  },
  '1440p': {
    value: '1440p',
    label: '2K QHD',
    shortLabel: '2K QHD',
    badge: '2K',
    description: 'Quad high definition (2560×1440)',
  },
  '2160p': {
    value: '2160p',
    label: '4K UHD',
    shortLabel: '4K UHD',
    badge: '4K',
    description: 'Ultra high definition (3840×2160)',
  },
};

// Fix '720p' value cleanly without cast:
QUALITY_DISPLAY_MAP['720p'] = {
  value: '720p',
  label: '720p HD',
  shortLabel: '720p HD',
  badge: 'HD',
  description: 'High definition',
};

export function getQualityDisplay(value: VideoQualityPreference): QualityDisplayMeta {
  return QUALITY_DISPLAY_MAP[value] || QUALITY_DISPLAY_MAP.auto;
}

export function normalizeVideoQualityPreference(value: unknown): VideoQualityPreference {
  if (typeof value !== 'string') return 'auto';
  const trimmed = value.trim().toLowerCase();
  if (VALID_QUALITY_SET.has(trimmed)) {
    return trimmed as VideoQualityPreference;
  }
  const parsed = parseQualityTierFromLabel(trimmed);
  return parsed || 'auto';
}

export function isValidVideoQualityPreference(value: unknown): value is VideoQualityPreference {
  return typeof value === 'string' && VALID_QUALITY_SET.has(value);
}

export function getStoredVideoQuality(): VideoQualityPreference {
  if (typeof window === 'undefined') return 'auto';
  try {
    const raw = window.localStorage.getItem(VIDEO_QUALITY_STORAGE_KEY);
    return normalizeVideoQualityPreference(raw);
  } catch {
    return 'auto';
  }
}

export function saveStoredVideoQuality(quality: VideoQualityPreference): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(VIDEO_QUALITY_STORAGE_KEY, quality);
    window.dispatchEvent(
      new CustomEvent(VIDEO_QUALITY_CHANGED_EVENT, { detail: { quality } })
    );
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function parseQualityTierFromLabel(rawLabel?: string | null): VideoQualityTier | null {
  if (!rawLabel || typeof rawLabel !== 'string') return null;
  const text = rawLabel.toLowerCase().trim();
  if (!text) return null;

  if (/\b2160p?\b|\b4k\b|uhd\s*4k|4k\s*uhd/.test(text)) return '2160p';
  if (/\b1440p?\b|\b2k\b|qhd|wqhd/.test(text)) return '1440p';
  if (/\b1080p?\b|full\s*hd|\bfhd\b/.test(text)) return '1080p';
  if (/\b720p?\b/.test(text)) return '720p';
  if (/\b480p?\b/.test(text)) return '480p';
  if (/\b360p?\b/.test(text)) return '360p';
  if (/\bhd\b/.test(text) && !/uhd|qhd|full\s*hd/.test(text)) return '720p';

  return null;
}

/**
 * Classifies genuine stream dimensions into an honest quality tier.
 * Supports 16:9 as well as widescreen/scope anime master ratios (e.g. 1920x800, 3840x1608).
 * Never upscales or mislabels 1080p as 2K/4K.
 */
export function classifyStreamDimensions(width?: number, height?: number): VideoQualityTier | null {
  const w = typeof width === 'number' && Number.isFinite(width) && width > 0 ? Math.round(width) : 0;
  const h = typeof height === 'number' && Number.isFinite(height) && height > 0 ? Math.round(height) : 0;
  if (w === 0 && h === 0) return null;

  if (h >= 2000 || w >= 3700) return '2160p';
  if (h >= 1400 || w >= 2500) return '1440p';
  if (h >= 1000 || w >= 1880) return '1080p';
  if (h >= 700 || w >= 1200) return '720p';
  if (h >= 450 || w >= 800) return '480p';
  if (h >= 320 || w >= 560) return '360p';
  return null;
}

export function classifyStreamResolution(
  width?: number,
  height?: number,
  rawLabel?: string | null
): VideoQualityTier | null {
  const hasNumericDimensions =
    (typeof width === 'number' && Number.isFinite(width) && width > 0) ||
    (typeof height === 'number' && Number.isFinite(height) && height > 0);

  if (hasNumericDimensions) {
    // Always trust genuine decoded/manifest dimensions over arbitrary stream name strings.
    return classifyStreamDimensions(width, height);
  }

  return parseQualityTierFromLabel(rawLabel);
}

export interface HlsLevelLike {
  width?: number;
  height?: number;
  bitrate?: number;
  name?: string;
}

export interface HlsQualityOption {
  index: number;
  width: number;
  height: number;
  bitrate: number;
  tier: VideoQualityTier | null;
  rank: number;
  label: string;
  shortLabel: string;
  badge: string;
  resolutionText: string;
}

export function formatBitrateMbps(bitrate?: number): string | null {
  if (typeof bitrate !== 'number' || !Number.isFinite(bitrate) || bitrate <= 0) return null;
  if (bitrate >= 1_000_000) {
    return `${(bitrate / 1_000_000).toFixed(1)} Mbps`;
  }
  return `${Math.round(bitrate / 1000)} kbps`;
}

export function parseHlsQualityLevels(rawLevels: readonly HlsLevelLike[]): HlsQualityOption[] {
  const dedupedByBucket = new Map<string, HlsQualityOption>();

  rawLevels.forEach((lvl, idx) => {
    const w = typeof lvl.width === 'number' && Number.isFinite(lvl.width) && lvl.width > 0 ? Math.round(lvl.width) : 0;
    const h = typeof lvl.height === 'number' && Number.isFinite(lvl.height) && lvl.height > 0 ? Math.round(lvl.height) : 0;
    const bitrate =
      typeof lvl.bitrate === 'number' && Number.isFinite(lvl.bitrate) && lvl.bitrate > 0
        ? Math.round(lvl.bitrate)
        : 0;

    const tier = classifyStreamResolution(w, h, lvl.name);
    if (!tier && h <= 0 && w <= 0) return;

    const rank = tier ? QUALITY_TIER_RANK[tier] : h > 0 ? h : Math.round((w * 9) / 16);
    const display = tier ? getQualityDisplay(tier) : null;
    const fallbackHeightLabel = `${h > 0 ? h : rank}p`;
    const bucketKey = tier || `h:${h > 0 ? h : rank}`;

    const candidate: HlsQualityOption = {
      index: idx,
      width: w,
      height: h,
      bitrate,
      tier,
      rank,
      label: display ? display.label : fallbackHeightLabel,
      shortLabel: display ? display.shortLabel : fallbackHeightLabel,
      badge: display ? display.badge : 'SD',
      resolutionText: w > 0 && h > 0 ? `${w}×${h}` : fallbackHeightLabel,
    };

    const existing = dedupedByBucket.get(bucketKey);
    if (!existing || candidate.bitrate > existing.bitrate) {
      dedupedByBucket.set(bucketKey, candidate);
    }
  });

  return Array.from(dedupedByBucket.values()).sort((a, b) => {
    if (b.rank !== a.rank) return b.rank - a.rank;
    return b.bitrate - a.bitrate;
  });
}

export function resolvePreferredHlsLevelIndex(
  levels: readonly HlsQualityOption[],
  preferredQuality: VideoQualityPreference
): number {
  if (levels.length === 0) return -1;
  if (preferredQuality === 'auto' || levels.length <= 1) {
    return -1;
  }

  const targetRank = QUALITY_TIER_RANK[preferredQuality];
  const exact = levels.find((l) => l.tier === preferredQuality);
  if (exact) return exact.index;

  const sortedDesc = [...levels].sort((a, b) => b.rank - a.rank);
  const highestUnderOrEqual = sortedDesc.find((l) => l.rank <= targetRank);
  if (highestUnderOrEqual) return highestUnderOrEqual.index;

  return sortedDesc[sortedDesc.length - 1].index;
}

export interface SourceQualityOption {
  index: number;
  source: StreamSource;
  tier: VideoQualityTier | null;
  rank: number;
  label: string;
  shortLabel: string;
  badge: string;
}

export interface SourceQualityAnalysis {
  hasGenuineQualitySources: boolean;
  options: SourceQualityOption[];
}

export function analyzeSourceQualityOptions(
  sources: readonly StreamSource[]
): SourceQualityAnalysis {
  const options: SourceQualityOption[] = sources.map((source, index) => {
    const tier = parseQualityTierFromLabel(source.quality);
    const display = tier ? getQualityDisplay(tier) : null;
    return {
      index,
      source,
      tier,
      rank: tier ? QUALITY_TIER_RANK[tier] : 0,
      label: display ? display.label : source.quality || `Source ${index + 1}`,
      shortLabel: display ? display.shortLabel : source.quality || `Source ${index + 1}`,
      badge: display ? display.badge : source.type === 'hls' ? 'HLS' : 'SRC',
    };
  });

  const distinctTiers = new Set(
    options.map((opt) => opt.tier).filter((t): t is VideoQualityTier => Boolean(t))
  );

  return {
    hasGenuineQualitySources: options.length > 1 && distinctTiers.size > 1,
    options,
  };
}

export function resolvePreferredSourceIndex(
  sources: readonly StreamSource[],
  preferredQuality: VideoQualityPreference
): number {
  if (sources.length <= 1) return 0;

  const { hasGenuineQualitySources, options } = analyzeSourceQualityOptions(sources);
  if (!hasGenuineQualitySources) return 0;

  const tieredOptions = options
    .filter((opt) => opt.tier !== null)
    .sort((a, b) => b.rank - a.rank);

  if (tieredOptions.length === 0) return 0;

  if (preferredQuality === 'auto') {
    return tieredOptions[0].index;
  }

  const exact = tieredOptions.find((opt) => opt.tier === preferredQuality);
  if (exact) return exact.index;

  const targetRank = QUALITY_TIER_RANK[preferredQuality];
  const highestUnderOrEqual = tieredOptions.find((opt) => opt.rank <= targetRank);
  if (highestUnderOrEqual) return highestUnderOrEqual.index;

  return tieredOptions[tieredOptions.length - 1].index;
}
