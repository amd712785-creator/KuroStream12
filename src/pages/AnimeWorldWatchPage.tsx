import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Languages,
  LayoutGrid,
  List,
  Loader2,
  Play,
  Search,
  Server,
  X,
} from 'lucide-react';
import { DownloadManagerModal } from '@/src/components/DownloadManagerModal';
import { KidsModeRestrictedNotice } from '@/src/components/KidsModeRestrictedNotice';
import {
  MovieSourceSelector,
  type MovieSourceChoice,
} from '@/src/components/MovieSourceSelector';
import { OfflinePlayerModal } from '@/src/components/OfflinePlayerModal';
import { ProfileSwitcherModal } from '@/src/components/ProfileSwitcherModal';
import { VideoPlayer } from '@/src/components/VideoPlayer';
import { useWatchSessionHeartbeat } from '@/src/hooks/useWatchSessionHeartbeat';
import { useAppFullscreen } from '@/src/services/fullscreenBridge';
import { isNativeCapacitorRuntime, resolveApiUrl } from '@/src/config/env';
import { useAuth } from '@/src/context/AuthContext';
import { isKidsRestrictedTitle } from '@/src/utils/kidsFilter';
import {
  fetchAnimeWorldEpisodes,
  fetchAnimeWorldSeasons,
  fetchAnimeWorldStream,
  parseAnimeWorldStreamToResult,
} from '@/src/services/animeWorldApi';
import {
  fetchMovieSourcesHealth,
  fetchMovieStreams,
} from '@/src/services/movieStreamingApi';
import {
  getDownloadById,
  selectDownloadableSource,
  startDownloadEpisode,
  type DownloadItem,
} from '@/src/services/downloadService';
import type {
  AnimeWorldEpisode,
  AnimeWorldSeason,
  AnimeWorldStreamResponse,
  MovieSourceHealthItem,
  MovieSourceOverview,
  ParsedStreamResult,
  StreamFetchError,
} from '@/src/types/anime';

function parseEpisodeNum(ep: AnimeWorldEpisode, idx: number): number {
  const m =
    ep.episodeNumber?.match(/(\d+)/) ||
    ep.episodeId?.match(/\d+x(\d+)/i) ||
    ep.episodeId?.match(/episode[-_]?(\d+)/i);
  return m ? Number(m[1]) : idx + 1;
}

function stableNumericId(str: string): number {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash) || 900001;
}

export const AnimeWorldWatchPage: React.FC = () => {
  const { kind, contentId } = useParams<{ kind: string; contentId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const isMovie = kind === 'movie';
  const decodedContentId = contentId ? decodeURIComponent(contentId) : '';
  const seriesIdParam = searchParams.get('seriesId') || '';
  const seasonIdParam = searchParams.get('seasonId') || '';
  const epParam = Number(searchParams.get('ep') || 0);
  const langParam = (searchParams.get('lang') || 'hindi').toLowerCase();
  const requestedLang: 'hindi' | 'sub' | 'dub' =
    langParam === 'sub' ? 'sub' : langParam === 'dub' ? 'dub' : 'hindi';

  const {
    preferences,
    isKidsProfile,
    updatePreferences,
    recordWatchPlayback,
    saveWatchProgress,
    getHistoryForAnime,
  } = useAuth();
  const [profileSwitcherOpen, setProfileSwitcherOpen] = useState(false);
  const [autoNext, setAutoNext] = useState<boolean>(preferences.autoNext);

  const [rawStreamMeta, setRawStreamMeta] = useState<AnimeWorldStreamResponse | null>(null);
  const [streamData, setStreamData] = useState<ParsedStreamResult | null>(null);
  const [streamError, setStreamError] = useState<StreamFetchError | null>(null);
  const [loadingStream, setLoadingStream] = useState(true);
  const [playerPlaybackIssue, setPlayerPlaybackIssue] = useState(false);

  const [movieSourceChoice, setMovieSourceChoice] = useState<MovieSourceChoice>('animeworld');
  const [activeServerLabel, setActiveServerLabel] = useState<string>('AnimeWorld India');
  const [movieSourcesOverview, setMovieSourcesOverview] = useState<MovieSourceOverview[]>([]);
  const [movieSourcesHealth, setMovieSourcesHealth] = useState<MovieSourceHealthItem[]>([]);
  const [movieResolvedIds, setMovieResolvedIds] = useState<{
    imdbId?: string | null;
    title?: string | null;
    year?: number | null;
  } | null>(null);
  const [animeWorldMovieStatus, setAnimeWorldMovieStatus] = useState<
    'available' | 'unavailable' | 'checking' | 'idle'
  >('idle');

  const [episodes, setEpisodes] = useState<AnimeWorldEpisode[]>([]);
  const [seasons, setSeasons] = useState<AnimeWorldSeason[]>([]);
  const [seriesPoster, setSeriesPoster] = useState<string | null>(null);
  const [seriesTitle, setSeriesTitle] = useState<string>('');
  const [loadingEpisodes, setLoadingEpisodes] = useState(false);
  const [epFilter, setEpFilter] = useState('');
  const [showDownloadManager, setShowDownloadManager] = useState(false);
  const [offlinePlayerItem, setOfflinePlayerItem] = useState<DownloadItem | null>(null);
  const [currentDownload, setCurrentDownload] = useState<DownloadItem | null>(null);
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);
  const [watchTab, setWatchTab] = useState<'episodes' | 'details'>('episodes');
  const [epViewMode, setEpViewMode] = useState<'grid' | 'list'>('grid');

  const requestCounterRef = useRef(0);
  const movieTitleHintRef = useRef<string>('');
  const movieYearHintRef = useRef<number | null>(null);
  if (rawStreamMeta?.title) movieTitleHintRef.current = rawStreamMeta.title;
  if (rawStreamMeta?.year) {
    const parsedY = Number(rawStreamMeta.year);
    if (Number.isFinite(parsedY) && parsedY > 1900) movieYearHintRef.current = parsedY;
  }

  useEffect(() => {
    if (!isMovie) return;
    let active = true;
    fetchMovieSourcesHealth(false).then((items) => {
      if (active) setMovieSourcesHealth(items);
    });
    return () => {
      active = false;
    };
  }, [isMovie]);

  const deriveMovieQueryHint = useCallback(() => {
    const raw =
      movieTitleHintRef.current ||
      rawStreamMeta?.title ||
      seriesTitle ||
      decodedContentId
        .replace(/[-_]+/g, ' ')
        .replace(/\b\d{4,}$/, '')
        .trim();
    const yearNum =
      movieYearHintRef.current ||
      (rawStreamMeta?.year ? Number(rawStreamMeta.year) : null);
    return {
      title: raw,
      year: yearNum && Number.isFinite(yearNum) && yearNum > 1900 ? yearNum : null,
    };
  }, [decodedContentId, rawStreamMeta?.title, rawStreamMeta?.year, seriesTitle]);

  const loadIMDbPlayStream = useCallback(
    async (
      reqId: number,
      titleOverride?: string | null,
      yearOverride?: number | null
    ) => {
      const { title, year } = deriveMovieQueryHint();
      const outcome = await fetchMovieStreams({
        imdbId: movieResolvedIds?.imdbId,
        title: titleOverride || title,
        year: yearOverride ?? year,
        source: 'imdbplay',
      });
      if (requestCounterRef.current !== reqId) return false;

      if (outcome.response) {
        setMovieSourcesOverview(outcome.response.sources || []);
        setMovieResolvedIds({
          imdbId: outcome.response.metadata?.imdbId,
          title: outcome.response.metadata?.title,
          year: outcome.response.metadata?.year,
        });
      }

      if (outcome.streamData) {
        setStreamData(outcome.streamData);
        setStreamError(null);
        setActiveServerLabel('IMDbPlay');
        setLoadingStream(false);
        return true;
      }

      setStreamData(null);
      setStreamError(
        outcome.error || {
          statusCode: 404,
          endpointUrl: outcome.endpointUrl,
          message: 'IMDbPlay stream is currently unavailable for this movie.',
        }
      );
      setLoadingStream(false);
      return false;
    },
    [deriveMovieQueryHint, movieResolvedIds?.imdbId]
  );

  const loadStream = useCallback(async () => {
    if (!decodedContentId) return;
    const reqId = ++requestCounterRef.current;
    setLoadingStream(true);
    setStreamError(null);
    setPlayerPlaybackIssue(false);

    if (isMovie && movieSourceChoice === 'imdbplay') {
      setActiveServerLabel('IMDbPlay');
      await loadIMDbPlayStream(reqId);
      return;
    }

    if (isMovie) {
      setAnimeWorldMovieStatus('checking');
    }

    const res = await fetchAnimeWorldStream({
      ...(isMovie ? { movieId: decodedContentId } : { episodeId: decodedContentId }),
      lang: requestedLang,
    });

    if (requestCounterRef.current !== reqId) return;

    if (res.data?.title) {
      movieTitleHintRef.current = res.data.title;
    }
    if (res.data?.year) {
      const y = Number(res.data.year);
      if (Number.isFinite(y) && y > 1900) movieYearHintRef.current = y;
    }

    const parsed =
      res.status < 400 && res.data?.success
        ? parseAnimeWorldStreamToResult(res.data, res.endpointUrl, requestedLang)
        : null;

    if (!parsed?.data) {
      if (isMovie) {
        setAnimeWorldMovieStatus('unavailable');
      }

      setRawStreamMeta(res.data || null);
      setStreamData(null);
      setStreamError(
        parsed?.error || {
          statusCode: res.status || 404,
          endpointUrl: res.endpointUrl || resolveApiUrl('/api/anime-world-india/v1/stream.php'),
          message:
            res.data?.error ||
            `AnimeWorld India stream returned HTTP ${res.status || 502}.`,
        }
      );
      setLoadingStream(false);
      return;
    }

    if (isMovie) {
      setAnimeWorldMovieStatus('available');
    }
    setRawStreamMeta(res.data);
    setStreamData(parsed.data);
    setActiveServerLabel('AnimeWorld India');
    setStreamError(null);
    setLoadingStream(false);
  }, [decodedContentId, isMovie, loadIMDbPlayStream, movieSourceChoice, requestedLang]);

  const refreshStream = useCallback(async (): Promise<boolean> => {
    if (!decodedContentId) return false;
    if (isMovie && movieSourceChoice === 'imdbplay') {
      const { title, year } = deriveMovieQueryHint();
      const outcome = await fetchMovieStreams({
        imdbId: movieResolvedIds?.imdbId,
        title,
        year,
        source: 'imdbplay',
        refresh: true,
      });
      if (outcome.streamData) {
        setStreamData(outcome.streamData);
        setStreamError(null);
        setActiveServerLabel('IMDbPlay');
        return true;
      }
      return false;
    }

    const res = await fetchAnimeWorldStream({
      ...(isMovie ? { movieId: decodedContentId } : { episodeId: decodedContentId }),
      lang: requestedLang,
    });
    if (res.status >= 400 || !res.data?.success) return false;
    const parsed = parseAnimeWorldStreamToResult(res.data, res.endpointUrl, requestedLang);
    if (!parsed.data) return false;
    setRawStreamMeta(res.data);
    setStreamData(parsed.data);
    setActiveServerLabel('AnimeWorld India');
    setStreamError(null);
    return true;
  }, [
    decodedContentId,
    deriveMovieQueryHint,
    isMovie,
    movieResolvedIds?.imdbId,
    movieSourceChoice,
    requestedLang,
  ]);

  useEffect(() => {
    loadStream();
    window.scrollTo({ top: 0 });
  }, [loadStream]);

  // Load season & episode sidebar context for series episodes
  useEffect(() => {
    if (isMovie || (!seriesIdParam && !seasonIdParam)) {
      setEpisodes([]);
      return;
    }
    let active = true;
    const loadDirectory = async () => {
      setLoadingEpisodes(true);
      try {
        if (seriesIdParam) {
          const seasonsRes = await fetchAnimeWorldSeasons(seriesIdParam);
          if (active && seasonsRes.data?.success) {
            setSeasons(seasonsRes.data.seasons || []);
            setSeriesPoster(seasonsRes.data.series.poster || null);
            setSeriesTitle(seasonsRes.data.series.title || '');
          }
        }
        if (seasonIdParam) {
          const epsRes = await fetchAnimeWorldEpisodes(seasonIdParam);
          if (active && epsRes.data?.success) {
            setEpisodes(epsRes.data.episodes || []);
          }
        }
      } catch {
        // non-fatal sidebar error
      } finally {
        if (active) setLoadingEpisodes(false);
      }
    };
    loadDirectory();
    return () => {
      active = false;
    };
  }, [isMovie, seriesIdParam, seasonIdParam]);

  const currentEpIndex = useMemo(
    () => episodes.findIndex((ep) => ep.episodeId === decodedContentId),
    [episodes, decodedContentId]
  );

  const prevEpisode = currentEpIndex > 0 ? episodes[currentEpIndex - 1] : undefined;
  const nextEpisode =
    currentEpIndex >= 0 && currentEpIndex < episodes.length - 1
      ? episodes[currentEpIndex + 1]
      : undefined;

  const goToEpisode = useCallback(
    (ep: AnimeWorldEpisode, idx?: number) => {
      const num = parseEpisodeNum(ep, idx ?? 0);
      const nextParams = new URLSearchParams();
      if (seriesIdParam) nextParams.set('seriesId', seriesIdParam);
      if (seasonIdParam) nextParams.set('seasonId', seasonIdParam);
      nextParams.set('ep', String(num));
      nextParams.set('lang', requestedLang);
      navigate(
        `/animeworld-india/watch/episode/${encodeURIComponent(ep.episodeId)}?${nextParams.toString()}`
      );
    },
    [navigate, seriesIdParam, seasonIdParam, requestedLang]
  );

  const handleSelectLanguage = (nextLang: 'hindi' | 'sub' | 'dub') => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('lang', nextLang);
    setSearchParams(nextParams);
  };

  const handleSeasonSwitch = async (season: AnimeWorldSeason) => {
    setLoadingEpisodes(true);
    try {
      const epsRes = await fetchAnimeWorldEpisodes(season.seasonId);
      if (epsRes.data?.success && epsRes.data.episodes.length > 0) {
        const firstEp = epsRes.data.episodes[0];
        const nextParams = new URLSearchParams();
        if (seriesIdParam) nextParams.set('seriesId', seriesIdParam);
        nextParams.set('seasonId', season.seasonId);
        nextParams.set('ep', String(parseEpisodeNum(firstEp, 0)));
        nextParams.set('lang', requestedLang);
        navigate(
          `/animeworld-india/watch/episode/${encodeURIComponent(firstEp.episodeId)}?${nextParams.toString()}`
        );
      }
    } finally {
      setLoadingEpisodes(false);
    }
  };

  const filteredEpisodes = useMemo(() => {
    const q = epFilter.trim().toLowerCase();
    if (!q) return episodes;
    return episodes.filter(
      (ep) =>
        ep.title.toLowerCase().includes(q) ||
        ep.episodeNumber.toLowerCase().includes(q)
    );
  }, [episodes, epFilter]);

  const titleText = rawStreamMeta?.title || seriesTitle || decodedContentId;
  const displayEpLabel = !isMovie && epParam > 0 ? `Episode ${epParam}` : isMovie ? 'Movie' : 'Episode';
  const currentDownloadId = `aw-${decodedContentId}`;
  const downloadSelection = useMemo(() => selectDownloadableSource(streamData), [streamData]);

  const stableAnimeId = useMemo(
    () => stableNumericId(seriesIdParam || decodedContentId),
    [seriesIdParam, decodedContentId]
  );
  const awEpisodeNum = epParam > 0 ? epParam : 1;

  const sessionLogId = useMemo(() => {
    const safeId = decodedContentId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 36);
    return `aw_${stableAnimeId}_${awEpisodeNum}_${safeId}_${Date.now()}`.slice(0, 120);
  }, [stableAnimeId, awEpisodeNum, decodedContentId]);

  const historyForAnime = getHistoryForAnime(stableAnimeId);
  const initialTime =
    historyForAnime && historyForAnime.episodeId === decodedContentId
      ? historyForAnime.progressSeconds
      : 0;

  useEffect(() => {
    if (!decodedContentId) return;
    const existing = getHistoryForAnime(stableAnimeId);
    const sameEpisode = existing && existing.episodeId === decodedContentId;
    void saveWatchProgress({
      animeId: stableAnimeId,
      title: titleText || 'AnimeWorld Series',
      coverImage: rawStreamMeta?.poster || seriesPoster || '',
      episodeId: decodedContentId,
      episodeNumber: awEpisodeNum,
      episodeTitle: displayEpLabel,
      progressSeconds: sameEpisode ? existing.progressSeconds : 0,
      durationSeconds: sameEpisode ? existing.durationSeconds : 0,
      audioMode: requestedLang,
      serverName: 'AnimeWorld India',
    });
  }, [
    decodedContentId,
    stableAnimeId,
    titleText,
    rawStreamMeta?.poster,
    seriesPoster,
    awEpisodeNum,
    displayEpLabel,
    requestedLang,
  ]);

  const { handleHeartbeat } = useWatchSessionHeartbeat({
    animeId: stableAnimeId,
    animeTitle: titleText || 'AnimeWorld Series',
    episodeNumber: awEpisodeNum,
    episodeTitle: displayEpLabel,
    serverName: 'AnimeWorld India',
  });

  useEffect(() => {
    const sync = () => {
      setCurrentDownload(getDownloadById(currentDownloadId) || null);
    };
    sync();
    window.addEventListener('kurostream:downloads-updated', sync);
    return () => window.removeEventListener('kurostream:downloads-updated', sync);
  }, [currentDownloadId]);

  useEffect(() => {
    setDownloadNotice(null);
  }, [decodedContentId, requestedLang]);

  const handleDownload = () => {
    const existing = getDownloadById(currentDownloadId);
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
    if (!downloadSelection.ok) {
      setDownloadNotice(downloadSelection.message);
      return;
    }

    setDownloadNotice(null);
    void startDownloadEpisode({
      id: currentDownloadId,
      animeId: stableNumericId(seriesIdParam || decodedContentId),
      animeTitle: seriesTitle || titleText,
      coverImage: rawStreamMeta?.poster || seriesPoster || '',
      episodeId: decodedContentId,
      episodeNumber: epParam > 0 ? epParam : 1,
      episodeTitle: titleText,
      audioMode: requestedLang,
      streamUrl: downloadSelection.candidate.url,
      format: downloadSelection.candidate.format,
      quality: downloadSelection.candidate.quality,
      referer: downloadSelection.candidate.referer,
      serverName: 'animeworld-india',
      refreshContext: {
        kind: 'animeworld',
        episodeId: isMovie ? '' : decodedContentId,
        movieId: isMovie ? decodedContentId : undefined,
        episodeNumber: epParam > 0 ? epParam : 1,
        audioMode: requestedLang,
        title: seriesTitle || titleText,
      },
      fileSize: 0,
    });
    setShowDownloadManager(true);
  };

  const downloadLabel =
    currentDownload?.status === 'completed'
      ? 'Play Offline'
      : currentDownload?.status === 'downloading'
        ? `Downloading ${currentDownload.progress}%`
        : currentDownload?.status === 'queued'
          ? 'Queued'
          : currentDownload?.status === 'paused'
            ? `Paused ${currentDownload.progress}%`
            : currentDownload?.status === 'unsupported' && !downloadSelection.ok
              ? 'Download Not Supported'
              : currentDownload?.status === 'error'
                ? 'Retry Download'
                : downloadSelection.ok
                  ? 'Download'
                  : streamData
                    ? 'Download Not Supported'
                    : 'Download';

  const backTarget = seriesIdParam
    ? `/animeworld-india/series/${encodeURIComponent(seriesIdParam)}`
    : '/animeworld-india';
  const appFullscreen = useAppFullscreen();

  if (isKidsProfile && isKidsRestrictedTitle(titleText, seriesTitle ? [seriesTitle] : undefined)) {
    return (
      <>
        <KidsModeRestrictedNotice
          title={titleText}
          backTo="/animeworld-india"
          backLabel="Back to AnimeWorld India"
          onSwitchProfile={() => setProfileSwitcherOpen(true)}
        />
        <ProfileSwitcherModal
          isOpen={profileSwitcherOpen}
          onClose={() => setProfileSwitcherOpen(false)}
        />
      </>
    );
  }

  return (
    <div
      className={
        appFullscreen
          ? 'w-full p-0'
          : 'mx-auto max-w-7xl px-2.5 pt-0 pb-4 sm:px-6 sm:pt-2 sm:pb-6'
      }
    >
      {!appFullscreen && (
        <div className="mb-2.5 hidden sm:flex flex-wrap items-center justify-between gap-2">
          <Link
            to={backTarget}
            className="kuro-btn-glass inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-4 py-1 text-sm font-semibold"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="truncate max-w-md">
              {seriesTitle || 'AnimeWorld India'}
            </span>
          </Link>

          <div className="flex items-center gap-2">
            <span className="kuro-liquid-pill inline-flex items-center gap-1.5 rounded-full border-amber-500/35 dark:border-amber-400/30 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-800 dark:text-amber-200">
              <Server className="h-3.5 w-3.5" />
              <span>{isMovie ? activeServerLabel : 'AnimeWorld India'}</span>
            </span>
          </div>
        </div>
      )}

      <div
        className={
          appFullscreen
            ? 'w-full'
            : `grid grid-cols-1 gap-3.5 sm:gap-5 ${
                !isMovie && (episodes.length > 0 || seasons.length > 0)
                  ? 'lg:grid-cols-[1fr_340px]'
                  : ''
              }`
        }
      >
        {/* Main Player Column */}
        <div className={appFullscreen ? 'w-full' : 'space-y-3 sm:space-y-4 min-w-0'}>
          <div className={appFullscreen ? 'w-full' : '-mx-2.5 sm:mx-0'}>
          <VideoPlayer
            streamData={streamData}
            streamError={streamError}
            loading={loadingStream}
            loadingArtwork={rawStreamMeta?.poster || seriesPoster || null}
            loadingMessage={
              isMovie && movieSourceChoice === 'imdbplay'
                ? 'Loading IMDbPlay movie stream...'
                : undefined
            }
            episodeKey={`aw:${decodedContentId}:${isMovie ? movieSourceChoice : 'aw'}:${requestedLang}`}
            animeTitle={titleText}
            episodeSubtitle={displayEpLabel}
            episodeTitle={`${titleText} — ${displayEpLabel}`}
            initialTime={initialTime}
            autoNext={autoNext}
            hasNextEpisode={Boolean(nextEpisode)}
            audioMode={requestedLang}
            onSelectAudioMode={handleSelectLanguage}
            activeServerLabel={isMovie ? activeServerLabel : 'AnimeWorld India'}
            onPlaybackIssueChange={setPlayerPlaybackIssue}
            onPlaybackFailure={() => {
              setPlayerPlaybackIssue(true);
            }}
            onNextEpisode={nextEpisode ? () => goToEpisode(nextEpisode, currentEpIndex + 1) : undefined}
            onPreviousEpisode={prevEpisode ? () => goToEpisode(prevEpisode, currentEpIndex - 1) : undefined}
            onProgress={(progressSeconds, durationSeconds) => {
              void saveWatchProgress({
                animeId: stableAnimeId,
                title: titleText || 'AnimeWorld Series',
                coverImage: rawStreamMeta?.poster || seriesPoster || '',
                episodeId: decodedContentId,
                episodeNumber: awEpisodeNum,
                episodeTitle: displayEpLabel,
                progressSeconds,
                durationSeconds,
                audioMode: requestedLang,
                serverName: 'AnimeWorld India',
              });
            }}
            onPlaybackTime={(watchedSecondsDelta, cur, dur, completedEpisode) => {
              void recordWatchPlayback({
                animeKey: `aw:${seriesIdParam || decodedContentId}`,
                animeId: stableAnimeId,
                episodeNumber: awEpisodeNum,
                episodeKey: decodedContentId,
                sessionLogId,
                animeTitle: titleText || 'AnimeWorld Series',
                coverImage: rawStreamMeta?.poster || seriesPoster || '',
                episodeTitle: displayEpLabel,
                serverName: 'AnimeWorld India',
                audioMode: requestedLang,
                progressSeconds: cur,
                durationSeconds: dur,
                secondsWatched: watchedSecondsDelta,
                completed: completedEpisode,
              });
            }}
            onPlaybackHeartbeat={handleHeartbeat}
            onRefreshStream={refreshStream}
            onRetry={loadStream}
            onDownload={handleDownload}
            downloadStatusLabel={downloadLabel}
            isDownloading={currentDownload?.status === 'downloading'}
            preferredQuality={preferences.defaultQuality}
          />
          </div>

          {/* Compact Reference Title + Download + Server Bar */}
          {!appFullscreen && (
            <div className="space-y-3 pt-1">
              <div className="flex items-start justify-between gap-3 px-0.5">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <Link
                      to={backTarget}
                      aria-label="Back to series"
                      className="inline-flex sm:hidden h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 text-slate-800 dark:text-white"
                    >
                      <ArrowLeft className="h-4 w-4" />
                    </Link>
                    <h1 className="font-display truncate text-base sm:text-xl font-extrabold text-slate-900 dark:text-white">
                      {titleText}
                    </h1>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-slate-600 dark:text-slate-400">
                    {displayEpLabel}
                    {rawStreamMeta?.year ? ` · ${rawStreamMeta.year}` : ''}
                    {rawStreamMeta?.hasHindiAudio ? ' · Hindi Audio' : ''}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleDownload}
                    aria-label={downloadLabel}
                    title={downloadLabel}
                    className={`flex h-9 w-9 items-center justify-center rounded-full border transition ${
                      currentDownload?.status === 'completed'
                        ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-500'
                        : 'border-slate-300/60 dark:border-white/15 bg-white/5 text-slate-700 dark:text-slate-200 hover:border-red-500/40'
                    }`}
                  >
                    {currentDownload?.status === 'completed' ? (
                      <CheckCircle2 className="h-4 w-4" />
                    ) : currentDownload?.status === 'downloading' ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Download className="h-4 w-4" />
                    )}
                  </button>

                  <span className="kuro-liquid-pill hidden sm:inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold text-amber-300">
                    <Server className="h-3 w-3" />
                    <span>{isMovie ? activeServerLabel : 'AnimeWorld'}</span>
                  </span>
                </div>
              </div>

              {/* Crimson-Underlined Tab Bar */}
              <div className="flex items-center justify-between border-b border-slate-200/70 dark:border-white/10">
                <div className="flex items-center gap-6">
                  {!isMovie && (
                    <button
                      type="button"
                      onClick={() => setWatchTab('episodes')}
                      className={`pb-2.5 text-xs sm:text-sm font-bold border-b-2 transition-colors ${
                        watchTab === 'episodes'
                          ? 'border-red-500 text-slate-900 dark:text-white'
                          : 'border-transparent text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      Episodes
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setWatchTab('details')}
                    className={`pb-2.5 text-xs sm:text-sm font-bold border-b-2 transition-colors ${
                      watchTab === 'details' || isMovie
                        ? 'border-red-500 text-slate-900 dark:text-white'
                        : 'border-transparent text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    Details
                  </button>
                </div>

                {!isMovie && episodes.length > 0 && (
                  <div className="flex items-center gap-1.5 pb-1.5">
                    <button
                      type="button"
                      disabled={!prevEpisode}
                      onClick={() => prevEpisode && goToEpisode(prevEpisode, currentEpIndex - 1)}
                      className="kuro-glass-chip-dark inline-flex h-8 items-center gap-0.5 rounded-full px-2.5 text-[11px] font-semibold disabled:opacity-35"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      <span>Prev</span>
                    </button>
                    <button
                      type="button"
                      disabled={!nextEpisode}
                      onClick={() => nextEpisode && goToEpisode(nextEpisode, currentEpIndex + 1)}
                      className="kuro-crimson-pill inline-flex h-8 items-center gap-0.5 rounded-full px-2.5 text-[11px] font-bold disabled:opacity-35"
                    >
                      <span>Next</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {!isMovie && watchTab === 'episodes' && episodes.length > 0 && (
                <div className="lg:hidden space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                      {episodes.length} episodes
                    </span>
                    <div className="inline-flex rounded-full border border-white/10 bg-white/5 p-0.5">
                      <button
                        type="button"
                        onClick={() => setEpViewMode('grid')}
                        aria-label="Episode grid"
                        className={`flex h-7 w-7 items-center justify-center rounded-full ${
                          epViewMode === 'grid' ? 'kuro-crimson-cta' : 'text-slate-400'
                        }`}
                      >
                        <LayoutGrid className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEpViewMode('list')}
                        aria-label="Episode list"
                        className={`flex h-7 w-7 items-center justify-center rounded-full ${
                          epViewMode === 'list' ? 'kuro-crimson-cta' : 'text-slate-400'
                        }`}
                      >
                        <List className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {epViewMode === 'grid' ? (
                    <div className="grid grid-cols-5 gap-2 sm:grid-cols-6 max-h-[240px] overflow-y-auto pr-0.5">
                      {filteredEpisodes.map((ep, idx) => {
                        const active = ep.episodeId === decodedContentId;
                        const num = parseEpisodeNum(ep, idx);
                        return (
                          <button
                            key={ep.episodeId}
                            type="button"
                            onClick={() => goToEpisode(ep, idx)}
                            className={`min-h-[42px] rounded-xl font-mono text-xs font-bold tabular-nums transition ${
                              active ? 'kuro-crimson-cta' : 'kuro-glass-chip-dark'
                            }`}
                          >
                            E{num}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="space-y-1.5 max-h-[250px] overflow-y-auto pr-0.5">
                      {filteredEpisodes.map((ep, idx) => {
                        const active = ep.episodeId === decodedContentId;
                        const num = parseEpisodeNum(ep, idx);
                        return (
                          <button
                            key={ep.episodeId}
                            type="button"
                            onClick={() => goToEpisode(ep, idx)}
                            className={`flex w-full min-h-[44px] items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs ${
                              active ? 'kuro-crimson-pill' : 'kuro-glass-chip-dark'
                            }`}
                          >
                            <span className="font-mono font-bold">E{num}</span>
                            <span className="flex-1 truncate font-medium">{ep.title}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {(watchTab === 'details' || isMovie) && (
                <div className="kuro-liquid-glass rounded-3xl p-4 sm:p-5 space-y-2">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-red-500 dark:text-red-400 tabular-nums">
                    <span className="font-semibold">{displayEpLabel}</span>
                    {rawStreamMeta?.year && (
                      <span className="text-slate-500 dark:text-slate-400">· {rawStreamMeta.year}</span>
                    )}
                    {rawStreamMeta?.rating && (
                      <span className="text-amber-500 dark:text-amber-300">· ★ {rawStreamMeta.rating}</span>
                    )}
                  </div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">{titleText}</p>
                  {rawStreamMeta?.description && (
                    <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {rawStreamMeta.description}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Playback Troubleshooting Notice Banner (shown only on playback error/stall/timeout) */}
          {!loadingStream && (Boolean(streamError) || playerPlaybackIssue) && (
            <div
              role="note"
              aria-label="⚠ যদি ভিডিও লোড না হয়, 1.1.1.1 VPN ব্যবহার করবেন"
              className="kuro-vpn-notice relative overflow-hidden rounded-[26px] px-4 py-3 sm:px-5 sm:py-3.5"
            >
              <div
                aria-hidden="true"
                className="kuro-vpn-notice-glow pointer-events-none absolute -inset-x-6 -inset-y-4"
                style={{
                  background:
                    'radial-gradient(circle at 12% 50%, rgba(251, 191, 36, 0.24) 0%, rgba(245, 158, 11, 0.08) 44%, transparent 74%)',
                }}
              />
              <div className="relative z-10 flex items-center gap-3 sm:gap-3.5">
                <div
                  aria-hidden="true"
                  className="kuro-vpn-icon-pulse flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-amber-500/40 dark:border-amber-400/35 bg-amber-400/20 dark:bg-amber-400/15 text-amber-600 dark:text-amber-300"
                >
                  <AlertTriangle className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
                </div>
                <p className="min-w-0 flex-1 text-[13px] sm:text-sm font-medium leading-relaxed text-amber-950 dark:text-amber-50/95">
                  <span className="text-amber-600 dark:text-amber-300 font-semibold">⚠ </span>
                  যদি ভিডিও লোড না হয়,{' '}
                  <strong className="font-bold text-sky-700 dark:text-sky-300 tracking-wide">1.1.1.1 VPN</strong> ব্যবহার করবেন
                </p>
              </div>
            </div>
          )}

          {/* Download, Queue & Auto Next Bar */}
          <div className="kuro-liquid-glass flex flex-wrap items-center gap-2 rounded-3xl px-4 py-3 sm:px-5">
            <button
              type="button"
              onClick={handleDownload}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                currentDownload?.status === 'completed'
                  ? 'kuro-btn-active text-emerald-700 dark:text-emerald-200'
                  : downloadLabel === 'Download Not Supported'
                    ? 'kuro-btn-glass border-amber-500/40 dark:border-amber-400/35 text-amber-700 dark:text-amber-200'
                    : 'kuro-glass-chip-dark'
              }`}
            >
              {currentDownload?.status === 'completed' ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              ) : currentDownload?.status === 'downloading' ? (
                <Loader2 className="h-4 w-4 animate-spin text-purple-400" />
              ) : downloadLabel === 'Download Not Supported' ? (
                <AlertTriangle className="h-4 w-4 text-amber-500" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              <span>{downloadLabel}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowDownloadManager(true)}
              className="kuro-glass-chip-dark inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold"
            >
              <Play className="h-3.5 w-3.5" />
              <span>Queue</span>
            </button>

            {!isMovie && episodes.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  const next = !autoNext;
                  setAutoNext(next);
                  updatePreferences({ autoNext: next });
                }}
                className={`min-h-[40px] rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                  autoNext ? 'kuro-crimson-pill' : 'kuro-glass-chip-dark'
                }`}
              >
                Auto Next: {autoNext ? 'On' : 'Off'}
              </button>
            )}
          </div>

          {/* Facebook Community Banner */}
          <div className="kuro-fb-banner relative overflow-hidden rounded-[26px] px-4 py-3.5 sm:px-5 sm:py-4">
            <div
              aria-hidden="true"
              className="kuro-fb-banner-glow pointer-events-none absolute -inset-x-6 -inset-y-4"
              style={{
                background:
                  'radial-gradient(circle at 15% 50%, rgba(59, 130, 246, 0.28) 0%, rgba(37, 99, 235, 0.09) 45%, transparent 75%)',
              }}
            />
            <div className="relative z-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-blue-500/35 dark:border-blue-400/40 bg-blue-500/15 dark:bg-blue-600/20 text-blue-600 dark:text-blue-400">
                  <svg className="h-6 w-6 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
                  </svg>
                </div>
                <div className="min-w-0 space-y-0.5">
                  <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white tracking-tight">
                    Join Our Facebook Group
                  </h3>
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed line-clamp-2">
                    Join the CINEFLIX community for updates, announcements and support.
                  </p>
                </div>
              </div>
              <a
                href="https://facebook.com/groups/4577806405820098/"
                target={isNativeCapacitorRuntime() ? undefined : '_blank'}
                rel="noopener noreferrer"
                className="kuro-crimson-cta inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-full px-5 py-2 text-xs font-bold text-white"
              >
                <span>Join Group</span>
                <ArrowUpRight className="h-4 w-4" />
              </a>
            </div>
          </div>

          {downloadNotice && (
            <div className="kuro-liquid-glass flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl border-amber-500/35 dark:border-amber-400/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-900 dark:text-amber-100">
              <p className="leading-relaxed">{downloadNotice}</p>
              <div className="flex items-center gap-2 shrink-0">
                <Link
                  to="/anime"
                  className="kuro-btn-primary min-h-[36px] inline-flex items-center rounded-full px-4 py-1.5 text-xs font-semibold"
                >
                  Browse Anime
                </Link>
                <button
                  type="button"
                  onClick={() => setDownloadNotice(null)}
                  aria-label="Dismiss download notice"
                  className="kuro-btn-glass flex h-9 w-9 items-center justify-center rounded-full"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* Language Preference */}
          <div className="kuro-liquid-glass rounded-3xl p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <Languages className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />
                  <span>Preferred Audio:</span>
                </span>
                <div className="kuro-segment-track inline-flex flex-wrap rounded-2xl sm:rounded-full p-1 gap-1">
                  <button
                    type="button"
                    onClick={() => handleSelectLanguage('hindi')}
                    className={`min-h-[34px] rounded-full px-3.5 py-1 text-xs font-semibold ${
                      requestedLang === 'hindi' ? 'kuro-segment-amber' : 'kuro-segment-idle'
                    }`}
                  >
                    Hindi
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectLanguage('sub')}
                    className={`min-h-[34px] rounded-full px-3.5 py-1 text-xs font-semibold ${
                      requestedLang === 'sub' ? 'kuro-segment-active' : 'kuro-segment-idle'
                    }`}
                  >
                    Japanese (SUB)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectLanguage('dub')}
                    className={`min-h-[34px] rounded-full px-3.5 py-1 text-xs font-semibold ${
                      requestedLang === 'dub' ? 'kuro-segment-active' : 'kuro-segment-idle'
                    }`}
                  >
                    English (DUB)
                  </button>
                </div>
              </div>

              <Link
                to="/anime"
                className="kuro-btn-glass inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                <span>Browse Catalog</span>
              </Link>
            </div>
          </div>

          {isMovie && (
            <MovieSourceSelector
              selectedChoice={movieSourceChoice}
              activeResolvedLabel={activeServerLabel}
              loading={loadingStream}
              showAnimeWorldOption
              animeWorldStatus={animeWorldMovieStatus}
              sourceOverviews={movieSourcesOverview}
              sourceHealth={movieSourcesHealth}
              resolvedImdbId={movieResolvedIds?.imdbId}
              onSelectSource={(choice) => setMovieSourceChoice(choice)}
              onRefreshProbe={() => {
                fetchMovieSourcesHealth(true).then((items) => setMovieSourcesHealth(items));
                void loadStream();
              }}
            />
          )}
        </div>

        {/* Episode & Season Sidebar (Desktop lg+) */}
        {!isMovie && (episodes.length > 0 || seasons.length > 0) && (
          <aside className="hidden lg:flex kuro-liquid-sheet rounded-[28px] p-4 sm:p-5 flex-col max-h-[700px]">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">Episodes</h2>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {episodes.length} total
                </span>
                <div className="inline-flex rounded-full border border-white/10 bg-white/5 p-0.5">
                  <button
                    type="button"
                    onClick={() => setEpViewMode('grid')}
                    aria-label="Grid view"
                    className={`flex h-6 w-6 items-center justify-center rounded-full ${
                      epViewMode === 'grid' ? 'kuro-crimson-cta' : 'text-slate-400'
                    }`}
                  >
                    <LayoutGrid className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEpViewMode('list')}
                    aria-label="List view"
                    className={`flex h-6 w-6 items-center justify-center rounded-full ${
                      epViewMode === 'list' ? 'kuro-crimson-cta' : 'text-slate-400'
                    }`}
                  >
                    <List className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>

            {seasons.length > 1 && (
              <div className="mb-3 flex flex-wrap gap-1.5">
                {seasons.map((s) => (
                  <button
                    key={s.seasonId}
                    type="button"
                    onClick={() => handleSeasonSwitch(s)}
                    className={`min-h-[34px] rounded-full px-3 py-1 text-[11px] font-semibold ${
                      s.seasonId === seasonIdParam ? 'kuro-crimson-pill' : 'kuro-glass-chip-dark'
                    }`}
                  >
                    {s.seasonName}
                  </button>
                ))}
              </div>
            )}

            {episodes.length > 10 && (
              <div className="relative mb-3">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={epFilter}
                  onChange={(e) => setEpFilter(e.target.value)}
                  placeholder="Filter episode..."
                  aria-label="Filter episodes"
                  className="kuro-liquid-input h-10 w-full rounded-full pl-9 pr-4 text-xs"
                />
              </div>
            )}

            <div className="flex-1 overflow-y-auto pr-1">
              {loadingEpisodes ? (
                <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">Loading episodes...</p>
              ) : filteredEpisodes.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">No episodes found.</p>
              ) : epViewMode === 'grid' ? (
                <div className="grid grid-cols-4 gap-2">
                  {filteredEpisodes.map((ep, idx) => {
                    const active = ep.episodeId === decodedContentId;
                    const num = parseEpisodeNum(ep, idx);
                    return (
                      <button
                        key={ep.episodeId}
                        type="button"
                        onClick={() => goToEpisode(ep, idx)}
                        className={`min-h-[40px] rounded-xl font-mono text-xs font-bold tabular-nums transition ${
                          active ? 'kuro-crimson-cta' : 'kuro-glass-chip-dark'
                        }`}
                      >
                        E{num}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-1.5">
                  {filteredEpisodes.map((ep, idx) => {
                    const active = ep.episodeId === decodedContentId;
                    const num = parseEpisodeNum(ep, idx);
                    return (
                      <button
                        key={ep.episodeId}
                        type="button"
                        onClick={() => goToEpisode(ep, idx)}
                        className={`flex w-full min-h-[50px] items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-left ${
                          active ? 'kuro-crimson-pill' : 'kuro-glass-chip-dark'
                        }`}
                      >
                        <div className="min-w-0">
                          <span className="font-mono text-xs font-semibold tabular-nums">
                            {ep.episodeNumber || `EP ${num}`}
                          </span>
                          <p className="truncate text-xs font-medium mt-0.5">{ep.title}</p>
                        </div>
                        {active && (
                          <span className="text-[11px] font-semibold shrink-0">
                            Playing
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </aside>
        )}
      </div>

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
