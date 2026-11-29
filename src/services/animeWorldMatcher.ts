import type {
  AnimeWorldEpisode,
  AnimeWorldItem,
  AnimeWorldSeason,
} from '@/src/types/anime';

export function normalizeText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/shippuuden/g, 'shippuden')
    .replace(/shin[\s-]*chan/g, 'shinchan')
    .replace(/kimetsu no yaiba/g, 'demon slayer')
    .replace(/shingeki no kyojin/g, 'attack on titan')
    .replace(/boku no hero academia/g, 'my hero academia')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function stripSeasonSuffix(raw: string): string {
  return raw
    .replace(/:\s*(the\s+)?final\s+season.*$/i, '')
    .replace(/\s*[-–:]\s*season\s*\d+.*$/i, '')
    .replace(/\s+season\s*\d+.*$/i, '')
    .replace(/\s+\d+(?:st|nd|rd|th)\s+season.*$/i, '')
    .replace(/\s+part\s*\d+.*$/i, '')
    .replace(
      /:\s*(entertainment district|swordsmith village|hashira training|mugen train|shibuya incident|hidden inventory).*$/i,
      ''
    )
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractTargetSeasonNumber(titles: Array<string | null | undefined>): number {
  const combined = titles.filter(Boolean).join(' ');
  const sMatch =
    combined.match(/season\s*(\d+)/i) ||
    combined.match(/(\d+)(?:st|nd|rd|th)\s*season/i);
  if (sMatch) return Number(sMatch[1]);

  if (/entertainment district/i.test(combined)) return 2;
  if (/swordsmith village/i.test(combined)) return 3;
  if (/hashira training/i.test(combined)) return 4;
  if (/final season/i.test(combined)) return 4;

  return 1;
}

export function buildSearchQueries(
  englishTitle?: string | null,
  romajiTitle?: string | null
): string[] {
  const candidates: string[] = [];
  const add = (q?: string | null) => {
    if (!q) return;
    const clean = q
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/shippuuden/gi, 'Shippuden')
      .trim();
    if (clean.length >= 2 && !candidates.includes(clean)) {
      candidates.push(clean);
    }
  };

  if (englishTitle) {
    add(stripSeasonSuffix(englishTitle));
    add(englishTitle);
    const colonHead = englishTitle.split(':')[0]?.trim();
    if (colonHead && colonHead.length >= 3) add(colonHead);
  }

  if (romajiTitle) {
    add(stripSeasonSuffix(romajiTitle));
    add(romajiTitle);
    const colonHead = romajiTitle.split(':')[0]?.trim();
    if (colonHead && colonHead.length >= 3) add(colonHead);
  }

  for (const existing of [...candidates]) {
    if (existing.toLowerCase().includes('shin-chan')) add('Shinchan');
  }

  return candidates.slice(0, 4);
}

export function computeTitleMatchScore(itemTitle: string, targetTitles: string[]): number {
  const itemNorm = normalizeText(itemTitle);
  if (!itemNorm) return 0;

  let bestTitleScore = 0;
  for (const rawTarget of targetTitles) {
    const targetNorm = normalizeText(rawTarget);
    const strippedTargetNorm = normalizeText(stripSeasonSuffix(rawTarget));
    if (!targetNorm) continue;

    if (itemNorm === targetNorm || (strippedTargetNorm && itemNorm === strippedTargetNorm)) {
      bestTitleScore = Math.max(bestTitleScore, 100);
      continue;
    }

    if (
      itemNorm.includes(targetNorm) ||
      targetNorm.includes(itemNorm) ||
      (strippedTargetNorm &&
        (itemNorm.includes(strippedTargetNorm) || strippedTargetNorm.includes(itemNorm)))
    ) {
      bestTitleScore = Math.max(bestTitleScore, 65);
    }

    const base = strippedTargetNorm || targetNorm;
    const tTokens = base.split(' ').filter((t) => t.length > 1);
    const iTokens = new Set(itemNorm.split(' ').filter((t) => t.length > 1));
    if (tTokens.length > 0) {
      const matches = tTokens.filter((t) => iTokens.has(t)).length;
      const ratio = matches / Math.max(tTokens.length, iTokens.size);
      bestTitleScore = Math.max(bestTitleScore, Math.round(ratio * 70));
    }
  }

  return bestTitleScore;
}

export function scoreSearchItem(
  item: AnimeWorldItem,
  targetTitles: string[],
  isMovie: boolean,
  seasonYear?: number | null
): { totalScore: number; titleScore: number } {
  const bestTitleScore = computeTitleMatchScore(item.title, targetTitles);
  if (bestTitleScore < 20) return { totalScore: bestTitleScore, titleScore: bestTitleScore };

  let total = bestTitleScore;
  if (isMovie) {
    total += item.movieId ? 30 : -15;
  } else {
    total += item.seriesId ? 30 : -20;
  }

  if (seasonYear && item.year && item.year === String(seasonYear)) {
    total += 8;
  }

  return { totalScore: total, titleScore: bestTitleScore };
}

export function parseEpisodeRange(text: string): { start: number; end: number } | null {
  const rangeMatch = text.match(/(\d+)\s*[-–]\s*(\d+)/);
  if (!rangeMatch) return null;
  const start = Number(rangeMatch[1]);
  const end = Number(rangeMatch[2]);
  if (Number.isFinite(start) && Number.isFinite(end) && end >= start) {
    return { start, end };
  }
  return null;
}

export function parseEpisodeNumberFromItem(ep: AnimeWorldEpisode): number | null {
  const fromLabel = ep.episodeNumber?.match(/(\d+)/);
  if (fromLabel) return Number(fromLabel[1]);
  const fromId = ep.episodeId?.match(/\d+x(\d+)/i) || ep.episodeId?.match(/episode[-_]?(\d+)/i);
  if (fromId) return Number(fromId[1]);
  return null;
}

export function selectBestSeason(
  seasons: AnimeWorldSeason[],
  targetSeasonNum: number,
  episodeNumber: number,
  preferHindi: boolean,
  strictVerification = false
): AnimeWorldSeason | undefined {
  if (seasons.length === 0) return undefined;

  const rangeMatches = seasons.filter((s) => {
    const range = parseEpisodeRange(s.episodes || '');
    if (!range) return false;
    const inRange = episodeNumber >= range.start && episodeNumber <= range.end;
    if (!inRange) return false;
    if (strictVerification && targetSeasonNum > 1) {
      const sNum = Number(s.seasonNumber);
      if (Number.isFinite(sNum) && sNum > 0 && sNum < targetSeasonNum && range.start <= 1) {
        return false;
      }
    }
    return true;
  });

  if (rangeMatches.length > 0) {
    if (preferHindi) {
      const hindiMatch = rangeMatches.find((s) => !s.isSubOnly);
      if (hindiMatch) return hindiMatch;
    }
    return rangeMatches[0];
  }

  const bySeasonNum = seasons.filter((s) => Number(s.seasonNumber) === targetSeasonNum);
  if (bySeasonNum.length > 0) {
    if (preferHindi) {
      const hindiMatch = bySeasonNum.find((s) => !s.isSubOnly);
      if (hindiMatch) return hindiMatch;
    }
    return bySeasonNum[0];
  }

  if (strictVerification) {
    if (
      seasons.length === 1 &&
      targetSeasonNum === 1 &&
      (!seasons[0].seasonNumber || Number(seasons[0].seasonNumber) === 1)
    ) {
      return seasons[0];
    }
    return undefined;
  }

  if (preferHindi) {
    const firstHindi = seasons.find((s) => !s.isSubOnly);
    if (firstHindi) return firstHindi;
  }
  return seasons[0];
}

export function selectBestEpisode(
  episodes: AnimeWorldEpisode[],
  episodeNumber: number,
  strictVerification = false,
  targetSeasonNum = 1
): AnimeWorldEpisode | undefined {
  if (episodes.length === 0) return undefined;

  const exactMatch = episodes.find((ep) => parseEpisodeNumberFromItem(ep) === episodeNumber);
  if (exactMatch) return exactMatch;

  if (episodeNumber >= 1 && episodeNumber <= episodes.length) {
    const sorted = [...episodes].sort((a, b) => {
      const na = parseEpisodeNumberFromItem(a) ?? 0;
      const nb = parseEpisodeNumberFromItem(b) ?? 0;
      return na - nb;
    });
    if (!strictVerification) {
      return sorted[episodeNumber - 1];
    }
    const firstEpNum = parseEpisodeNumberFromItem(sorted[0]) ?? 0;
    if (targetSeasonNum > 1 && firstEpNum > 12) {
      return sorted[episodeNumber - 1];
    }
  }

  return undefined;
}
