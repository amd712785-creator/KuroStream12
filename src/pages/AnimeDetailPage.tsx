import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Bookmark,
  Check,
  CheckCircle2,
  Clock,
  Download,
  Film,
  Heart,
  Layers,
  Loader2,
  Play,
  Search,
  Server,
  X,
} from 'lucide-react';
import { AnimeCard } from '@/src/components/AnimeCard';
import { AnimeImage } from '@/src/components/AnimeImage';
import { DownloadManagerModal } from '@/src/components/DownloadManagerModal';
import { KidsModeRestrictedNotice } from '@/src/components/KidsModeRestrictedNotice';
import { OfflinePlayerModal } from '@/src/components/OfflinePlayerModal';
import { ProfileSwitcherModal } from '@/src/components/ProfileSwitcherModal';
import { useAuth } from '@/src/context/AuthContext';
import { getAnimeDetails, getDisplayTitle, stripHtml } from '@/src/services/anilistApi';
import {
  getStoredDownloads,
  resolveBestDownloadableStreamForEpisode,
  startDownloadEpisode,
  type DownloadItem,
} from '@/src/services/downloadService';
import { isHindiDubbedAnime } from '@/src/services/hindiAnime';
import {
  buildOrderedFranchiseSeasons,
  resolveEpisodeDuration,
} from '@/src/services/collectionService';
import { fetchAnimeEpisodes } from '@/src/services/streamingApi';
import { isKidsRestrictedAnime } from '@/src/utils/kidsFilter';
import type { AnimeDetail, EpisodeItem } from '@/src/types/anime';

const CHUNK_SIZE = 50;

export const AnimeDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const animeId = Number(id);

  const {
    preferences,
    isKidsProfile,
    isInWatchlist,
    isFavorite,
    toggleWatchlist,
    toggleFavorite,
    getHistoryForAnime,
  } = useAuth();
  const [profileSwitcherOpen, setProfileSwitcherOpen] = useState(false);

  const [anime, setAnime] = useState<AnimeDetail | null>(null);
  const [episodes, setEpisodes] = useState<EpisodeItem[]>([]);
  const [aniZipMalId, setAniZipMalId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [epFilter, setEpFilter] = useState('');
  const [chunkIndex, setChunkIndex] = useState(0);
  const [showTrailer, setShowTrailer] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [downloadsMap, setDownloadsMap] = useState<Record<string, DownloadItem>>({});
  const [resolvingEpId, setResolvingEpId] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [showDownloadManager, setShowDownloadManager] = useState(false);
  const [offlinePlayerItem, setOfflinePlayerItem] = useState<DownloadItem | null>(null);
  const [sectionTab, setSectionTab] = useState<'episodes' | 'trailer' | 'similar' | 'details'>(
    'episodes'
  );

  useEffect(() => {
    const sync = () => {
      const next: Record<string, DownloadItem> = {};
      for (const item of getStoredDownloads()) {
        next[item.id] = item;
      }
      setDownloadsMap(next);
    };
    sync();
    window.addEventListener('kurostream:downloads-updated', sync);
    return () => window.removeEventListener('kurostream:downloads-updated', sync);
  }, []);

  useEffect(() => {
    if (!Number.isFinite(animeId) || animeId <= 0) {
      setError('Invalid anime ID.');
      setLoading(false);
      return;
    }

    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      setChunkIndex(0);
      setEpFilter('');
      try {
        const detail = await getAnimeDetails(animeId);
        if (!active) return;
        setAnime(detail);
        const epRes = await fetchAnimeEpisodes(animeId, detail);
        if (!active) return;
        setEpisodes(epRes.episodes);
        setAniZipMalId(epRes.aniZipMalId ?? null);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load anime details.');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    window.scrollTo({ top: 0 });
    return () => {
      active = false;
    };
  }, [animeId, reloadNonce]);

  const chunks = useMemo(() => {
    if (episodes.length <= CHUNK_SIZE) return [];
    const list: Array<{ label: string; start: number; end: number }> = [];
    for (let i = 0; i < episodes.length; i += CHUNK_SIZE) {
      const startEp = episodes[i]?.number ?? i + 1;
      const endEp = episodes[Math.min(episodes.length - 1, i + CHUNK_SIZE - 1)]?.number ?? i + CHUNK_SIZE;
      list.push({
        label: `${startEp}–${endEp}`,
        start: i,
        end: i + CHUNK_SIZE,
      });
    }
    return list;
  }, [episodes]);

  const filteredEpisodes = useMemo(() => {
    const q = epFilter.trim().toLowerCase();
    if (q) {
      return episodes.filter(
        (ep) => String(ep.number).includes(q) || ep.title.toLowerCase().includes(q)
      );
    }
    if (chunks.length > 0 && chunks[chunkIndex]) {
      const { start, end } = chunks[chunkIndex];
      return episodes.slice(start, end);
    }
    return episodes;
  }, [episodes, epFilter, chunks, chunkIndex]);

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6">
        <div className="kuro-skeleton h-64 sm:h-80 w-full rounded-3xl border border-slate-200/80 dark:border-white/[0.08]" />
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
          <div className="kuro-skeleton aspect-[2/3] rounded-3xl border border-slate-200/80 dark:border-white/[0.08]" />
          <div className="space-y-4 md:col-span-3">
            <div className="kuro-skeleton h-8 w-2/3 rounded-full" />
            <div className="kuro-skeleton h-4 w-1/2 rounded-full" />
            <div className="kuro-skeleton h-32 w-full rounded-3xl" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !anime) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <div className="kuro-liquid-glass rounded-3xl p-8">
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Anime Not Found</h1>
          <p className="mt-2 break-words text-sm text-rose-600 dark:text-rose-300">{error || 'Unable to load details.'}</p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => setReloadNonce((n) => n + 1)}
              className="kuro-btn-primary inline-flex min-h-[44px] items-center rounded-full px-6 py-2.5 text-sm font-semibold"
            >
              Retry
            </button>
            <Link
              to="/"
              className="kuro-btn-glass inline-flex min-h-[44px] items-center rounded-full px-6 py-2.5 text-sm font-semibold"
            >
              Back to Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const displayTitle = getDisplayTitle(anime.title);
  if (isKidsProfile && isKidsRestrictedAnime(anime)) {
    return (
      <>
        <KidsModeRestrictedNotice
          title={displayTitle}
          backTo="/anime"
          backLabel="Back to Anime"
          onSwitchProfile={() => setProfileSwitcherOpen(true)}
        />
        <ProfileSwitcherModal
          isOpen={profileSwitcherOpen}
          onClose={() => setProfileSwitcherOpen(false)}
        />
      </>
    );
  }
  const inWatchlist = isInWatchlist(anime.id);
  const favored = isFavorite(anime.id);
  const historyEntry = getHistoryForAnime(anime.id);
  const isHindiVerified = isHindiDubbedAnime(anime);
  const studio =
    anime.studios?.nodes?.find((s) => s.isAnimationStudio)?.name ||
    anime.studios?.nodes?.[0]?.name ||
    'Unknown Studio';
  const score = anime.averageScore ? `${(anime.averageScore / 10).toFixed(1)} / 10` : 'Unrated';
  const firstEpisode = episodes[0];
  const primaryEpisodeForDownload =
    (historyEntry
      ? episodes.find((e) => e.number === historyEntry.episodeNumber)
      : undefined) || firstEpisode;

  const handleEpisodeDownload = async (ep: EpisodeItem) => {
    const audioMode = preferences.preferredAudio || 'sub';
    const effectiveEpId = audioMode === 'dub' && ep.dubId ? ep.dubId : ep.id;
    const downloadId = `${anime.id}-${effectiveEpId}`;
    const existing = downloadsMap[downloadId] || downloadsMap[`${anime.id}-${ep.id}`];

    if (existing?.status === 'completed') {
      setOfflinePlayerItem(existing);
      return;
    }
    if (
      existing &&
      (existing.status === 'downloading' ||
        existing.status === 'queued' ||
        existing.status === 'paused')
    ) {
      setShowDownloadManager(true);
      return;
    }

    setDownloadError(null);
    setResolvingEpId(ep.id);
    try {
      const resolved = await resolveBestDownloadableStreamForEpisode({
        episodeId: ep.id,
        dubId: ep.dubId,
        episodeNumber: ep.number,
        anilistId: anime.id,
        malId: anime.idMal || aniZipMalId,
        audioMode,
        animeTitle: anime.title.english || anime.title.romaji || displayTitle,
        romajiTitle: anime.title.romaji || undefined,
        format: anime.format,
        seasonYear: anime.seasonYear,
      });

      if (!resolved.ok) {
        setDownloadError(resolved.message);
        return;
      }

      await startDownloadEpisode({
        id: downloadId,
        animeId: anime.id,
        animeTitle: displayTitle,
        coverImage: anime.coverImage?.large || anime.coverImage?.extraLarge || '',
        episodeId: effectiveEpId,
        episodeNumber: ep.number,
        episodeTitle: ep.title,
        audioMode,
        streamUrl: resolved.candidate.url,
        format: resolved.candidate.format,
        quality: resolved.candidate.quality,
        referer: resolved.candidate.referer,
        serverName: resolved.serverName,
        refreshContext: resolved.refreshContext,
        fileSize: 0,
      });
      setShowDownloadManager(true);
    } catch (err) {
      setDownloadError(
        err instanceof Error ? err.message : 'Unable to prepare episode download.'
      );
    } finally {
      setResolvingEpId((curr) => (curr === ep.id ? null : curr));
    }
  };

  const watchTarget = historyEntry
    ? `/watch/${anime.id}/${encodeURIComponent(historyEntry.episodeId)}?ep=${historyEntry.episodeNumber}`
    : firstEpisode
      ? `/watch/${anime.id}/${encodeURIComponent(firstEpisode.id)}?ep=${firstEpisode.number}`
      : `/watch/${anime.id}/${encodeURIComponent(`anime-${anime.id}-episode-1`)}?ep=1`;

  const orderedSeasons = useMemo(
    () => (anime ? buildOrderedFranchiseSeasons(anime) : []),
    [anime]
  );

  const hasMultipleSeasons = orderedSeasons.length > 1;

  const related = (anime.relations?.edges || [])
    .filter((edge) => edge.node && edge.node.format !== 'MUSIC')
    .slice(0, 6);

  return (
    <div className="pb-28 md:pb-14">
      {/* Cinematic Full-bleed Atmospheric Backdrop with Floating Top Controls */}
      <div className="relative h-[290px] w-full overflow-hidden bg-[#000000] sm:h-[380px] lg:h-[420px]">
        <AnimeImage
          src={anime.bannerImage || anime.coverImage?.extraLarge}
          alt={displayTitle}
          variant="banner"
          priority
          className="h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[var(--theme-bg,#000000)] via-[var(--theme-bg,#000000)]/65 to-black/30" />
        <div className="pointer-events-none absolute -bottom-24 right-1/4 h-72 w-72 rounded-full bg-purple-600/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-1/4 h-64 w-64 rounded-full bg-red-600/15 blur-3xl" />

        <div className="absolute inset-x-0 top-0 z-20 mx-auto flex max-w-7xl items-center justify-between px-4 pt-4 sm:px-6 sm:pt-6">
          <Link
            to="/anime"
            aria-label="Back to Anime"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-black/55 text-white backdrop-blur-md transition hover:border-white/40 hover:bg-black/75"
          >
            <ArrowLeft className="h-4.5 w-4.5" />
          </Link>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => toggleFavorite(anime)}
              aria-label={favored ? 'Remove from Favorites' : 'Favorite'}
              className={`flex h-10 w-10 items-center justify-center rounded-full border backdrop-blur-md transition ${
                favored
                  ? 'border-red-500/70 bg-red-600/80 text-white'
                  : 'border-white/20 bg-black/55 text-white hover:border-white/40 hover:bg-black/75'
              }`}
            >
              <Heart className={`h-4.5 w-4.5 ${favored ? 'fill-current' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() => toggleWatchlist(anime)}
              aria-label={inWatchlist ? 'Remove from My List' : 'Add to My List'}
              className={`flex h-10 w-10 items-center justify-center rounded-full border backdrop-blur-md transition ${
                inWatchlist
                  ? 'border-red-500/70 bg-red-600/80 text-white'
                  : 'border-white/20 bg-black/55 text-white hover:border-white/40 hover:bg-black/75'
              }`}
            >
              {inWatchlist ? <Check className="h-4.5 w-4.5" /> : <Bookmark className="h-4.5 w-4.5" />}
            </button>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="-mt-20 sm:-mt-28 relative z-10 grid grid-cols-1 gap-6 md:grid-cols-[220px_1fr] md:items-end">
          {/* Poster Frame (md+) */}
          <div className="hidden md:block">
            <div className="kuro-card-glass-rim relative aspect-[2/3] overflow-hidden rounded-3xl shadow-2xl">
              <AnimeImage
                src={anime.coverImage?.extraLarge || anime.coverImage?.large}
                alt={displayTitle}
                variant="poster"
                priority
                className="h-full w-full object-cover"
              />
              {isHindiVerified && (
                <span className="kuro-liquid-pill absolute top-3 left-3 rounded-full border-amber-300/40 bg-amber-500/90 px-2.5 py-1 text-[11px] font-bold text-[#05050a] shadow-md">
                  Hindi Dubbed
                </span>
              )}
            </div>
          </div>

          {/* Info */}
          <div className="space-y-3.5 md:pb-1">
            <div>
              <p className="mb-1.5 inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-amber-500 dark:text-amber-300">
                <Server className="h-3.5 w-3.5" />
                <span>AnimeWorld India</span>
              </p>
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-4xl text-balance">
                {displayTitle}
              </h1>
              {anime.title.romaji && anime.title.romaji !== displayTitle && (
                <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                  {anime.title.romaji}
                </p>
              )}
            </div>

            {/* Compact Rating & Metadata Strip */}
            <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
              {anime.averageScore && (
                <span className="inline-flex items-center gap-1 text-amber-500 dark:text-amber-400">
                  ★ {score}
                </span>
              )}
              {anime.seasonYear && <span>{anime.seasonYear}</span>}
              <span className="rounded border border-slate-300/80 dark:border-white/25 px-1.5 py-0.5 text-[10px] font-bold uppercase">
                HD
              </span>
              <span>{anime.episodes || episodes.length || 'Ongoing'} Eps</span>
              {anime.status && (
                <span className="text-slate-500 dark:text-slate-400">
                  {anime.status.replace(/_/g, ' ')}
                </span>
              )}
            </div>

            {/* Genre Chips */}
            {anime.genres && anime.genres.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {anime.genres.map((g) => (
                  <Link
                    key={g}
                    to={`/anime?genre=${encodeURIComponent(g)}`}
                    className="kuro-glass-chip-dark rounded-lg px-2.5 py-1 text-[11px] font-semibold transition hover:border-red-500/40"
                  >
                    {g}
                  </Link>
                ))}
              </div>
            )}

            {/* Short Synopsis Preview */}
            <p className="max-w-3xl text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-300 line-clamp-3">
              {stripHtml(anime.description)}
            </p>

            {/* Primary Dual CTAs: Watch Now + My List + Quick Offline Download */}
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 pt-1">
              <Link
                to={watchTarget}
                className="kuro-crimson-cta flex-1 sm:flex-initial inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full px-7 py-3 text-sm font-bold whitespace-nowrap shrink-0"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>
                  {historyEntry ? `Resume EP ${historyEntry.episodeNumber}` : 'Watch Now'}
                </span>
              </Link>

              <button
                type="button"
                onClick={() => toggleWatchlist(anime)}
                className={`flex-1 sm:flex-initial inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-semibold whitespace-nowrap shrink-0 ${
                  inWatchlist ? 'kuro-btn-active' : 'kuro-glass-chip-dark'
                }`}
              >
                {inWatchlist ? <Check className="h-4 w-4 text-emerald-400" /> : <span className="text-base leading-none">+</span>}
                <span>{inWatchlist ? 'In My List' : 'My List'}</span>
              </button>

              {primaryEpisodeForDownload && (() => {
                const audioMode = preferences.preferredAudio || 'sub';
                const effId =
                  audioMode === 'dub' && primaryEpisodeForDownload.dubId
                    ? primaryEpisodeForDownload.dubId
                    : primaryEpisodeForDownload.id;
                const primaryDl =
                  downloadsMap[`${anime.id}-${effId}`] ||
                  downloadsMap[`${anime.id}-${primaryEpisodeForDownload.id}`];
                const isPrimaryCompleted = primaryDl?.status === 'completed';
                const isPrimaryDownloading = primaryDl?.status === 'downloading';
                const isPrimaryUnsupported = primaryDl?.status === 'unsupported';
                return (
                  <button
                    type="button"
                    onClick={() => void handleEpisodeDownload(primaryEpisodeForDownload)}
                    disabled={resolvingEpId === primaryEpisodeForDownload.id}
                    className={`inline-flex min-h-[46px] items-center gap-2 rounded-full px-4.5 py-3 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 disabled:opacity-60 ${
                      isPrimaryCompleted
                        ? 'kuro-btn-active text-emerald-700 dark:text-emerald-200'
                        : isPrimaryUnsupported
                          ? 'kuro-btn-glass border-amber-500/40 text-amber-700 dark:border-amber-400/35 dark:text-amber-200'
                          : 'kuro-btn-glass text-violet-700 dark:text-violet-200'
                    }`}
                  >
                    {resolvingEpId === primaryEpisodeForDownload.id || isPrimaryDownloading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : isPrimaryCompleted ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    ) : isPrimaryUnsupported ? (
                      <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-300" />
                    ) : (
                      <Download className="h-4 w-4" />
                    )}
                    <span>
                      {isPrimaryCompleted
                        ? `Offline EP ${primaryEpisodeForDownload.number}`
                        : isPrimaryDownloading && primaryDl
                          ? `${primaryDl.progress}%`
                          : isPrimaryUnsupported
                            ? 'Unsupported'
                            : `Download EP ${primaryEpisodeForDownload.number}`}
                    </span>
                  </button>
                );
              })()}
            </div>

            {downloadError && (
              <div className="kuro-liquid-glass flex items-center justify-between gap-3 rounded-2xl border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:border-amber-400/35 dark:text-amber-100">
                <span>{downloadError}</span>
                <button
                  type="button"
                  onClick={() => setDownloadError(null)}
                  aria-label="Dismiss error"
                  className="kuro-btn-glass flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Crimson-Underlined Tab Switcher: Episodes | Trailer | Similar | Details */}
        <div className="mt-8 border-b border-slate-200/70 dark:border-white/10">
          <div className="flex items-center gap-6 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setSectionTab('episodes')}
              className={`shrink-0 pb-3 text-xs sm:text-sm font-bold transition-colors border-b-2 ${
                sectionTab === 'episodes'
                  ? 'border-red-500 text-slate-900 dark:text-white'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              Episodes ({episodes.length})
            </button>

            {anime.trailer?.site === 'youtube' && anime.trailer.id && (
              <button
                type="button"
                onClick={() => setSectionTab('trailer')}
                className={`shrink-0 pb-3 text-xs sm:text-sm font-bold transition-colors border-b-2 ${
                  sectionTab === 'trailer'
                    ? 'border-red-500 text-slate-900 dark:text-white'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                Trailer
              </button>
            )}

            {related.length > 0 && (
              <button
                type="button"
                onClick={() => setSectionTab('similar')}
                className={`shrink-0 pb-3 text-xs sm:text-sm font-bold transition-colors border-b-2 ${
                  sectionTab === 'similar'
                    ? 'border-red-500 text-slate-900 dark:text-white'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                Similar ({related.length})
              </button>
            )}

            <button
              type="button"
              onClick={() => setSectionTab('details')}
              className={`shrink-0 pb-3 text-xs sm:text-sm font-bold transition-colors border-b-2 ${
                sectionTab === 'details'
                  ? 'border-red-500 text-slate-900 dark:text-white'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              Details
            </button>
          </div>
        </div>

        {/* Ordered Seasons & Franchise Selector */}
        {sectionTab === 'episodes' && hasMultipleSeasons && (
          <section className="mt-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <Layers className="h-4 w-4 text-red-500 dark:text-red-400" />
                <h2>Seasons in Order</h2>
              </div>
              <Link
                to={`/collection?tab=seasons&series=${anime.id}`}
                className="text-xs font-semibold text-red-500 hover:text-red-400"
              >
                Collection Box &rsaquo;
              </Link>
            </div>
            <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
              {orderedSeasons.map((season) => (
                <Link
                  key={`season-${season.id}`}
                  to={`/anime/${season.id}`}
                  className={`flex w-[228px] shrink-0 items-center gap-3 rounded-3xl border p-2.5 transition-all ${
                    season.isCurrent
                      ? 'kuro-liquid-glass border-red-500/60 bg-red-500/10 dark:border-red-500/65 dark:bg-gradient-to-br dark:from-red-600/20 dark:to-purple-600/14 shadow-[0_8px_24px_-10px_rgba(239,68,68,0.3)]'
                      : 'kuro-card-glass-rim hover:-translate-y-0.5'
                  }`}
                >
                  <AnimeImage
                    src={season.coverImage}
                    alt={season.title}
                    className="h-14 w-10 shrink-0 rounded-2xl object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <span className="block font-mono text-[11px] font-semibold text-red-500 dark:text-red-400 tabular-nums">
                      {season.label}
                      {season.seasonYear ? ` · ${season.seasonYear}` : ''}
                    </span>
                    <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">{season.title}</p>
                    <span className="block font-mono text-[10px] text-slate-600 dark:text-slate-400 tabular-nums">
                      {season.episodes ? `${season.episodes} eps` : season.format || 'Anime'}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Trailer Tab Content */}
        {sectionTab === 'trailer' && anime.trailer?.site === 'youtube' && anime.trailer.id && (
          <section className="mt-6 space-y-3">
            <div className="kuro-liquid-glass overflow-hidden rounded-3xl">
              <div className="flex items-center justify-between border-b border-slate-200/70 px-5 py-3 dark:border-white/[0.08]">
                <span className="inline-flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <Film className="h-4 w-4 text-red-500" />
                  Official Trailer
                </span>
                <button
                  type="button"
                  onClick={() => setShowTrailer(true)}
                  className="text-xs font-semibold text-red-500 hover:text-red-400"
                >
                  Expand Modal
                </button>
              </div>
              <div className="aspect-video w-full bg-black">
                <iframe
                  src={`https://www.youtube.com/embed/${anime.trailer.id}`}
                  title={`${displayTitle} Trailer`}
                  allowFullScreen
                  allow="autoplay; encrypted-media"
                  className="h-full w-full border-0"
                />
              </div>
            </div>
          </section>
        )}

        {/* Details Tab Content */}
        {sectionTab === 'details' && (
          <section className="mt-6 space-y-5">
            <div className="kuro-liquid-glass rounded-3xl p-5 sm:p-6 space-y-2">
              <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                Synopsis
              </h2>
              <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                {stripHtml(anime.description)}
              </p>
            </div>

            <dl className="kuro-liquid-glass grid grid-cols-2 gap-4 rounded-3xl p-5 sm:grid-cols-5">
              <div>
                <dt className="text-xs text-slate-600 dark:text-slate-400">Release Year</dt>
                <dd className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
                  {anime.seasonYear || 'TBA'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-600 dark:text-slate-400">Status</dt>
                <dd className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">
                  {anime.status ? anime.status.replace(/_/g, ' ') : 'Unknown'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-600 dark:text-slate-400">Episodes</dt>
                <dd className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
                  {anime.episodes || episodes.length || 'Ongoing'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-600 dark:text-slate-400">Rating</dt>
                <dd className="mt-0.5 text-sm font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                  ★ {score}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-600 dark:text-slate-400">Studio</dt>
                <dd className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white truncate">{studio}</dd>
              </div>
            </dl>
          </section>
        )}

        {/* Episodes Section (visible when sectionTab === 'episodes') */}
        {sectionTab === 'episodes' && (
        <section className="mt-6 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">Episodes</h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 tabular-nums">
                {episodes.length > 0
                  ? `${episodes.length} episodes indexed`
                  : 'No released episodes listed yet'}
              </p>
            </div>

            {episodes.length > 8 && (
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={epFilter}
                  onChange={(e) => setEpFilter(e.target.value)}
                  placeholder="Jump to episode..."
                  aria-label="Filter episodes"
                  className="kuro-liquid-input h-11 w-full rounded-full pl-9 pr-4 text-sm"
                />
              </div>
            )}
          </div>

          {chunks.length > 0 && !epFilter.trim() && (
            <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
              {chunks.map((chunk, idx) => (
                <button
                  key={chunk.label}
                  type="button"
                  onClick={() => setChunkIndex(idx)}
                  className={`min-h-[38px] shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold tabular-nums ${
                    chunkIndex === idx ? 'kuro-btn-active' : 'kuro-btn-glass text-slate-700 dark:text-slate-300'
                  }`}
                >
                  Eps {chunk.label}
                </button>
              ))}
            </div>
          )}

          {filteredEpisodes.length === 0 ? (
            <div className="kuro-liquid-glass rounded-3xl p-8 text-center text-sm text-slate-600 dark:text-slate-400">
              {episodes.length === 0
                ? 'Episodes will appear once the series begins airing.'
                : 'No episodes match that filter.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
              {filteredEpisodes.map((ep) => {
                const isLastWatched = historyEntry?.episodeNumber === ep.number;
                const audioMode = preferences.preferredAudio || 'sub';
                const effectiveEpId = audioMode === 'dub' && ep.dubId ? ep.dubId : ep.id;
                const dlItem =
                  downloadsMap[`${anime.id}-${effectiveEpId}`] ||
                  downloadsMap[`${anime.id}-${ep.id}`];
                const isResolving = resolvingEpId === ep.id;
                const isCompleted = dlItem?.status === 'completed';
                const isDownloading = dlItem?.status === 'downloading';
                const isUnsupported = dlItem?.status === 'unsupported';
                const durationLabel = resolveEpisodeDuration(ep, anime.duration);
                const thumbSrc =
                  ep.image ||
                  anime.bannerImage ||
                  anime.coverImage?.large ||
                  anime.coverImage?.medium;

                return (
                  <div
                    key={ep.id}
                    className={`flex items-center justify-between gap-2.5 rounded-3xl border p-2.5 transition-all ${
                      isLastWatched
                        ? 'kuro-liquid-glass border-purple-400/65 bg-gradient-to-br from-purple-600/22 to-rose-500/14 shadow-[0_8px_28px_-12px_rgba(168,85,247,0.45)]'
                        : 'kuro-card-glass-rim'
                    }`}
                  >
                    <Link
                      to={`/watch/${anime.id}/${encodeURIComponent(effectiveEpId)}?ep=${ep.number}`}
                      className="group relative h-16 w-24 sm:w-28 shrink-0 overflow-hidden rounded-2xl bg-slate-100 dark:bg-[#05050a]"
                    >
                      <AnimeImage
                        src={thumbSrc}
                        alt={`Episode ${ep.number}: ${ep.title}`}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                      <span className="kuro-liquid-pill absolute bottom-1 left-1 rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-900 dark:text-white tabular-nums">
                        EP {ep.number}
                      </span>
                    </Link>

                    <div className="min-w-0 flex-1">
                      <Link
                        to={`/watch/${anime.id}/${encodeURIComponent(effectiveEpId)}?ep=${ep.number}`}
                        className="block truncate text-sm font-semibold text-slate-900 dark:text-slate-100 hover:text-violet-600 dark:hover:text-violet-300"
                      >
                        {ep.title}
                      </Link>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
                        {durationLabel && (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3 text-slate-500" />
                            {durationLabel}
                          </span>
                        )}
                        {isLastWatched && (
                          <span className="font-semibold text-violet-700 dark:text-violet-300">· Last Watched</span>
                        )}
                        {isCompleted && (
                          <span className="font-semibold text-emerald-600 dark:text-emerald-400">· Offline</span>
                        )}
                        {isDownloading && dlItem && (
                          <span className="text-amber-600 dark:text-amber-300">· {dlItem.progress}%</span>
                        )}
                        {isUnsupported && (
                          <span className="text-amber-600 dark:text-amber-300">· Unsupported</span>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <Link
                        to={`/watch/${anime.id}/${encodeURIComponent(effectiveEpId)}?ep=${ep.number}`}
                        aria-label={`Play Episode ${ep.number}`}
                        className="kuro-btn-primary inline-flex h-10 items-center justify-center gap-1 rounded-full px-3.5 text-xs font-semibold whitespace-nowrap"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" />
                        <span>Play</span>
                      </Link>

                      <button
                        type="button"
                        onClick={() => void handleEpisodeDownload(ep)}
                        disabled={isResolving}
                        aria-label={
                          isCompleted
                            ? `Play Episode ${ep.number} offline`
                            : isDownloading
                              ? `Episode ${ep.number} downloading`
                              : isUnsupported
                                ? `Episode ${ep.number} Download Not Supported`
                                : `Download Episode ${ep.number}`
                        }
                        title={
                          isCompleted
                            ? 'Saved offline — Tap to play offline'
                            : isDownloading
                              ? `Downloading (${dlItem?.progress || 0}%)`
                              : isUnsupported
                                ? 'Download Not Supported'
                                : 'Download episode for offline viewing'
                        }
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition-colors ${
                          isCompleted
                            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/25 dark:border-emerald-400/35 dark:text-emerald-300'
                            : isDownloading
                              ? 'border-violet-500/40 bg-violet-500/15 text-violet-700 dark:border-violet-400/35 dark:text-violet-300'
                              : isUnsupported
                                ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:border-amber-400/35 dark:text-amber-300'
                                : 'kuro-btn-glass text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
                        }`}
                      >
                        {isResolving || isDownloading ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : isCompleted ? (
                          <CheckCircle2 className="h-4 w-4" />
                        ) : isUnsupported ? (
                          <AlertTriangle className="h-4 w-4" />
                        ) : (
                          <Download className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
        )}

        {/* Related Anime */}
        {sectionTab === 'similar' && related.length > 0 && (
          <section className="mt-6 space-y-4">
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">Related Anime</h2>
            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-6">
              {related.map((edge) => (
                <AnimeCard
                  key={`${edge.relationType}-${edge.node.id}`}
                  anime={edge.node}
                  badgeText={edge.relationType.replace(/_/g, ' ')}
                />
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Official Trailer Modal */}
      {showTrailer && anime.trailer?.id && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label="Official Trailer"
        >
          <div className="kuro-liquid-sheet relative w-full max-w-4xl overflow-hidden rounded-[28px]">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/[0.08] px-5 py-3.5">
              <span className="text-sm font-semibold text-slate-900 dark:text-white">{displayTitle} — Official Trailer</span>
              <button
                type="button"
                onClick={() => setShowTrailer(false)}
                aria-label="Close trailer"
                className="kuro-btn-glass flex h-9 w-9 items-center justify-center rounded-full"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="aspect-video w-full">
              <iframe
                src={`https://www.youtube.com/embed/${anime.trailer.id}?autoplay=1`}
                title={`${displayTitle} Trailer`}
                allowFullScreen
                allow="autoplay; encrypted-media"
                className="h-full w-full border-0"
              />
            </div>
          </div>
        </div>
      )}
      <DownloadManagerModal
        isOpen={showDownloadManager}
        onClose={() => setShowDownloadManager(false)}
        onPlayOffline={(item) => setOfflinePlayerItem(item)}
      />

      <OfflinePlayerModal
        item={offlinePlayerItem}
        onClose={() => setOfflinePlayerItem(null)}
      />
    </div>
  );
};
