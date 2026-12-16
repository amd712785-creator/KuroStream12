import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  Bookmark,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Heart,
  Keyboard,
  Languages,
  LayoutGrid,
  List,
  Loader2,
  Play,
  Search,
  X,
} from 'lucide-react';
import { KidsModeRestrictedNotice } from '@/src/components/KidsModeRestrictedNotice';
import {
  MovieSourceSelector,
  type MovieSourceChoice,
} from '@/src/components/MovieSourceSelector';
import { ProfileSwitcherModal } from '@/src/components/ProfileSwitcherModal';
import { VideoPlayer } from '@/src/components/VideoPlayer';
import { useWatchSessionHeartbeat } from '@/src/hooks/useWatchSessionHeartbeat';
import { useAppFullscreen } from '@/src/services/fullscreenBridge';
import { isKidsRestrictedAnime } from '@/src/utils/kidsFilter';

const DownloadManagerModal = lazy(() =>
  import('@/src/components/DownloadManagerModal').then((m) => ({
    default: m.DownloadManagerModal,
  }))
);
const OfflinePlayerModal = lazy(() =>
  import('@/src/components/OfflinePlayerModal').then((m) => ({
    default: m.OfflinePlayerModal,
  }))
);
import { isNativeCapacitorRuntime, resolveApiUrl } from '@/src/config/env';
import { useAuth } from '@/src/context/AuthContext';
import {
  getDownloadById,
  selectDownloadableSource,
  startDownloadEpisode,
  type DownloadItem,
} from '@/src/services/downloadService';
import { getAnimeDetails, getDisplayTitle } from '@/src/services/anilistApi';
import { resolveAnimeWorldStreamForAnime } from '@/src/services/animeWorldApi';
import { fetchAniSkipTimestamps } from '@/src/services/extensionsApi';
import {
  fetchMovieSourcesHealth,
  fetchMovieStreams,
} from '@/src/services/movieStreamingApi';
import { fetchAnimeEpisodes, fetchAudioAvailability } from '@/src/services/streamingApi';
import type {
  AnimeDetail,
  AniSkipResponse,
  AudioAvailabilityResponse,
  EpisodeItem,
  MovieSourceHealthItem,
  MovieSourceOverview,
  ParsedStreamResult,
  StreamFetchError,
} from '@/src/types/anime';

export const WatchPage: React.FC = () => {
  const { id, episodeId } = useParams<{ id: string; episodeId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const animeId = Number(id);
  const decodedEpisodeId = episodeId ? decodeURIComponent(episodeId) : '';
  const epParam = Number(searchParams.get('ep') || 0);

  const {
    preferences,
    isKidsProfile,
    updatePreferences,
    isInWatchlist,
    isFavorite,
    toggleWatchlist,
    toggleFavorite,
    getHistoryForAnime,
    saveWatchProgress,
    recordWatchPlayback,
  } = useAuth();
  const [profileSwitcherOpen, setProfileSwitcherOpen] = useState(false);

  const [anime, setAnime] = useState<AnimeDetail | null>(null);
  const [animeLoadError, setAnimeLoadError] = useState<string | null>(null);
  const [episodes, setEpisodes] = useState<EpisodeItem[]>([]);
  const [loadingEpisodes, setLoadingEpisodes] = useState(true);
  const [epFilter, setEpFilter] = useState('');
  const [aniZipMalId, setAniZipMalId] = useState<number | null>(null);
  const [aniSkipData, setAniSkipData] = useState<AniSkipResponse | null>(null);
  const [audioMode, setAudioMode] = useState<'sub' | 'dub' | 'hindi'>(preferences.preferredAudio);
  const [autoNext, setAutoNext] = useState<boolean>(preferences.autoNext);
  const [watchTab, setWatchTab] = useState<'episodes' | 'details'>('episodes');
  const [epViewMode, setEpViewMode] = useState<'grid' | 'list'>('grid');

  const lastLoadRecordRef = useRef<{ targetKey: string; waitingForMeta: boolean } | null>(null);
  const lastScrolledEpRef = useRef<string>('');

  const [streamData, setStreamData] = useState<ParsedStreamResult | null>(null);
  const [streamError, setStreamError] = useState<StreamFetchError | null>(null);
  const [loadingStream, setLoadingStream] = useState(true);
  const [playerPlaybackIssue, setPlayerPlaybackIssue] = useState(false);
  const [audioAvailability, setAudioAvailability] = useState<AudioAvailabilityResponse | null>(null);
  const [checkingAudio, setCheckingAudio] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showDownloadManager, setShowDownloadManager] = useState(false);
  const [offlinePlayerItem, setOfflinePlayerItem] = useState<DownloadItem | null>(null);
  const [currentDownload, setCurrentDownload] = useState<DownloadItem | null>(null);
  const [downloadNotice, setDownloadNotice] = useState<{
    message: string;
    canFallbackToSub?: boolean;
  } | null>(null);

  const [movieSourceChoice, setMovieSourceChoice] = useState<MovieSourceChoice>('animeworld');
  const [activeMovieServerLabel, setActiveMovieServerLabel] = useState<string>('AnimeWorld India');
  const [movieSourcesOverview, setMovieSourcesOverview] = useState<MovieSourceOverview[]>([]);
  const [movieSourcesHealth, setMovieSourcesHealth] = useState<MovieSourceHealthItem[]>([]);
  const [movieResolvedIds, setMovieResolvedIds] = useState<{
    imdbId?: string | null;
  } | null>(null);
  const [animeWorldMovieStatus, setAnimeWorldMovieStatus] = useState<
    'available' | 'unavailable' | 'checking' | 'idle'
  >('idle');

  // Load Anime Details + Episodes list (enriched via AniZip)
  useEffect(() => {
    if (!Number.isFinite(animeId) || animeId <= 0) return;
    let active = true;
    const loadMeta = async () => {
      setLoadingEpisodes(true);
      setAnimeLoadError(null);
      try {
        const detail = await getAnimeDetails(animeId);
        if (!active) return;
        setAnime(detail);
        const epRes = await fetchAnimeEpisodes(animeId, detail, audioMode);
        if (!active) return;
        setEpisodes(epRes.episodes);
        if (epRes.aniZipMalId) setAniZipMalId(epRes.aniZipMalId);
      } catch (err) {
        if (!active) return;
        setAnimeLoadError(
          err instanceof Error ? err.message : 'Unable to load anime metadata.'
        );
      } finally {
        if (active) setLoadingEpisodes(false);
      }
    };
    loadMeta();
    return () => {
      active = false;
    };
  }, [animeId, audioMode]);

  const currentEpisodeIndex = useMemo(() => {
    if (episodes.length === 0) return -1;
    const byId = episodes.findIndex(
      (ep) => ep.id === decodedEpisodeId || ep.dubId === decodedEpisodeId
    );
    if (byId >= 0) return byId;
    if (epParam > 0) {
      const byNum = episodes.findIndex((ep) => ep.number === epParam);
      if (byNum >= 0) return byNum;
    }
    return 0;
  }, [episodes, decodedEpisodeId, epParam]);

  const currentEpisode: EpisodeItem | undefined =
    currentEpisodeIndex >= 0 ? episodes[currentEpisodeIndex] : undefined;

  const resolvedEpNumber = useMemo(() => {
    if (currentEpisode?.number) return currentEpisode.number;
    if (epParam > 0) return epParam;
    const match = decodedEpisodeId.match(/(?:episode|ep)[-_]?(\d+)/i);
    return match ? Number(match[1]) : 1;
  }, [currentEpisode?.number, epParam, decodedEpisodeId]);

  const effectiveEpisodeId = useMemo(() => {
    if (audioMode === 'dub' && currentEpisode?.dubId) {
      return currentEpisode.dubId;
    }
    return currentEpisode?.id || decodedEpisodeId || '';
  }, [audioMode, currentEpisode, decodedEpisodeId]);

  const effectiveMalId = anime?.idMal || aniZipMalId || undefined;

  useEffect(() => {
    if (!effectiveMalId || resolvedEpNumber <= 0) {
      setAniSkipData(null);
      return;
    }
    let active = true;
    fetchAniSkipTimestamps(effectiveMalId, resolvedEpNumber).then((res) => {
      if (active) setAniSkipData(res);
    });
    return () => {
      active = false;
    };
  }, [effectiveMalId, resolvedEpNumber]);

  // Real audio availability probe across Japanese (SUB), English (DUB), Hindi (DUB)
  useEffect(() => {
    if (!anime || resolvedEpNumber <= 0) return;
    let active = true;
    setCheckingAudio(true);
    fetchAudioAvailability({
      anilistId: animeId,
      malId: effectiveMalId,
      episodeNumber: resolvedEpNumber,
      title: anime.title.english || anime.title.romaji,
      romajiTitle: anime.title.romaji,
      format: anime.format,
    })
      .then((res) => {
        if (active) setAudioAvailability(res);
      })
      .finally(() => {
        if (active) setCheckingAudio(false);
      });
    return () => {
      active = false;
    };
  }, [animeId, effectiveMalId, resolvedEpNumber, anime]);

  const isMovieEntry = anime?.format === 'MOVIE';

  useEffect(() => {
    if (!isMovieEntry) return;
    let active = true;
    fetchMovieSourcesHealth(false).then((items) => {
      if (active) setMovieSourcesHealth(items);
    });
    return () => {
      active = false;
    };
  }, [isMovieEntry]);

  const episodeSessionKey = `${animeId}:${decodedEpisodeId}:${audioMode}`;
  const logicalEpisodeKey = episodeSessionKey;
  const episodeKey = `${animeId}:${decodedEpisodeId}:${isMovieEntry ? movieSourceChoice : 'animeworld-india'}:${audioMode}`;
  const streamRequestIdRef = useRef(0);

  const animeTitle = anime ? anime.title.english || anime.title.romaji : '';
  const animeRomajiTitle = anime?.title.romaji || '';
  const animeFormat = anime?.format;
  const animeSeasonYear = anime?.seasonYear;
  const hasAnimeMeta = Boolean(anime);
  const dubEpisodeId = audioMode === 'dub' ? currentEpisode?.dubId || '' : '';

  const historyForAnime = getHistoryForAnime(animeId);
  const initialTime =
    historyForAnime && historyForAnime.episodeNumber === resolvedEpNumber
      ? historyForAnime.progressSeconds
      : 0;

  // Store asynchronously updated metadata & history values in refs so they never interrupt active playback
  const animeRef = useRef(anime);
  animeRef.current = anime;
  const animeLoadErrorRef = useRef(animeLoadError);
  animeLoadErrorRef.current = animeLoadError;
  const loadingEpisodesRef = useRef(loadingEpisodes);
  loadingEpisodesRef.current = loadingEpisodes;
  const currentEpisodeRef = useRef(currentEpisode);
  currentEpisodeRef.current = currentEpisode;
  const resolvedEpNumberRef = useRef(resolvedEpNumber);
  resolvedEpNumberRef.current = resolvedEpNumber;
  const effectiveEpisodeIdRef = useRef(effectiveEpisodeId);
  effectiveEpisodeIdRef.current = effectiveEpisodeId;
  const initialTimeRef = useRef(initialTime);
  initialTimeRef.current = initialTime;
  const animeTitleRef = useRef(animeTitle);
  animeTitleRef.current = animeTitle;
  const animeRomajiTitleRef = useRef(animeRomajiTitle);
  animeRomajiTitleRef.current = animeRomajiTitle;
  const animeFormatRef = useRef(animeFormat);
  animeFormatRef.current = animeFormat;
  const animeSeasonYearRef = useRef(animeSeasonYear);
  animeSeasonYearRef.current = animeSeasonYear;

  const resolveIMDbPlayMovie = useCallback(
    async (requestId: number): Promise<boolean> => {
      const outcome = await fetchMovieStreams({
        imdbId: movieResolvedIds?.imdbId,
        anilistId: animeId,
        title: animeTitleRef.current,
        romajiTitle: animeRomajiTitleRef.current,
        year: animeSeasonYearRef.current ?? null,
        source: 'imdbplay',
      });
      if (streamRequestIdRef.current !== requestId) return false;

      if (outcome.response) {
        setMovieSourcesOverview(outcome.response.sources || []);
        setMovieResolvedIds({
          imdbId: outcome.response.metadata?.imdbId,
        });
      }

      if (outcome.streamData) {
        setStreamData(outcome.streamData);
        setStreamError(null);
        setActiveMovieServerLabel('IMDbPlay');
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
      return false;
    },
    [animeId, movieResolvedIds?.imdbId]
  );

  const loadStream = useCallback(
    async (force = false) => {
      const isMovieMode = animeRef.current?.format === 'MOVIE';
      const activeMovieMode = isMovieMode ? movieSourceChoice : 'animeworld';
      const targetKey = `${episodeId || ''}:${audioMode}:${activeMovieMode}`;
      const epIdToUse = effectiveEpisodeIdRef.current || decodedEpisodeId;
      if (!epIdToUse || epIdToUse === 'EPISODE_ID') return;

      const currentMeta = animeRef.current;
      const hasMeta = Boolean(currentMeta);
      const isEpisodesLoading = loadingEpisodesRef.current;
      const metaLoadErr = animeLoadErrorRef.current;
      const epNumToUse = resolvedEpNumberRef.current;

      const lastRecord = lastLoadRecordRef.current;
      if (!force && lastRecord && lastRecord.targetKey === targetKey) {
        if (!lastRecord.waitingForMeta || (!hasMeta && !metaLoadErr)) {
          return;
        }
      }

      if (!hasMeta) {
        lastLoadRecordRef.current = { targetKey, waitingForMeta: !metaLoadErr };
        if (metaLoadErr) {
          setStreamData(null);
          setStreamError({
            endpointUrl: resolveApiUrl('/api/anime-world-india/v1/search.php'),
            message: `Cannot query AnimeWorld India because anime metadata failed to load: ${metaLoadErr}`,
          });
          setLoadingStream(false);
        } else {
          setLoadingStream(true);
        }
        return;
      }

      if (isEpisodesLoading && !force) {
        lastLoadRecordRef.current = { targetKey, waitingForMeta: true };
        setLoadingStream(true);
        return;
      }

      lastLoadRecordRef.current = { targetKey, waitingForMeta: false };
      setPlayerPlaybackIssue(false);

      const requestId = ++streamRequestIdRef.current;
      setLoadingStream(true);
      setStreamError(null);

      if (isMovieMode && activeMovieMode === 'imdbplay') {
        setActiveMovieServerLabel('IMDbPlay');
        await resolveIMDbPlayMovie(requestId);
        if (streamRequestIdRef.current === requestId) {
          setLoadingStream(false);
        }
        return;
      }

      if (isMovieMode) {
        setAnimeWorldMovieStatus('checking');
      }

      const awRes = await resolveAnimeWorldStreamForAnime({
        title: animeTitleRef.current,
        romajiTitle: animeRomajiTitleRef.current,
        format: animeFormatRef.current,
        seasonYear: animeSeasonYearRef.current,
        episodeNumber: epNumToUse,
        preferHindi: audioMode === 'hindi',
        preferLang: audioMode,
        strictVerification: false,
      });

      if (streamRequestIdRef.current !== requestId) return;

      if (awRes.data) {
        if (isMovieMode) {
          setAnimeWorldMovieStatus('available');
          setActiveMovieServerLabel('AnimeWorld India');
        }
        setStreamData(awRes.data);
        setStreamError(null);
      } else {
        if (isMovieMode) {
          setAnimeWorldMovieStatus('unavailable');
        }

        const awErrMsg =
          awRes.error?.message ||
          `Episode ${epNumToUse} is currently unavailable on AnimeWorld India.`;
        setStreamData(null);
        setStreamError(
          awRes.error || {
            statusCode: 404,
            endpointUrl: resolveApiUrl('/api/anime-world-india/v1/stream.php'),
            message: awErrMsg,
          }
        );
      }
      setLoadingStream(false);
    },
    [audioMode, decodedEpisodeId, episodeId, movieSourceChoice, resolveIMDbPlayMovie]
  );

  const refreshStream = useCallback(async (): Promise<boolean> => {
    if (!animeRef.current) return false;
    const isMovieMode = animeRef.current.format === 'MOVIE';
    if (isMovieMode && movieSourceChoice === 'imdbplay') {
      const outcome = await fetchMovieStreams({
        imdbId: movieResolvedIds?.imdbId,
        anilistId: animeId,
        title: animeTitleRef.current,
        romajiTitle: animeRomajiTitleRef.current,
        year: animeSeasonYearRef.current ?? null,
        source: 'imdbplay',
        refresh: true,
      });
      if (outcome.streamData) {
        setStreamData(outcome.streamData);
        setStreamError(null);
        setActiveMovieServerLabel('IMDbPlay');
        return true;
      }
      return false;
    }

    const awRes = await resolveAnimeWorldStreamForAnime({
      title: animeTitleRef.current,
      romajiTitle: animeRomajiTitleRef.current,
      format: animeFormatRef.current,
      seasonYear: animeSeasonYearRef.current,
      episodeNumber: resolvedEpNumberRef.current,
      preferHindi: audioMode === 'hindi',
      preferLang: audioMode,
      strictVerification: false,
    });
    if (awRes.data) {
      setStreamData(awRes.data);
      setStreamError(null);
      if (isMovieMode) setActiveMovieServerLabel('AnimeWorld India');
      return true;
    }
    return false;
  }, [animeId, audioMode, movieResolvedIds?.imdbId, movieSourceChoice]);

  useEffect(() => {
    void loadStream(false);
    if (lastScrolledEpRef.current !== episodeSessionKey) {
      lastScrolledEpRef.current = episodeSessionKey;
      window.scrollTo({ top: 0 });
    }
  }, [loadStream, episodeSessionKey, hasAnimeMeta, loadingEpisodes, animeLoadError, dubEpisodeId, movieSourceChoice]);

  // Save initial watch entry when episode opens
  useEffect(() => {
    if (!anime || !effectiveEpisodeId) return;
    const existing = getHistoryForAnime(anime.id);
    const sameEpisode = existing && existing.episodeNumber === resolvedEpNumber;

    saveWatchProgress({
      animeId: anime.id,
      title: getDisplayTitle(anime.title),
      coverImage: anime.coverImage?.large || anime.coverImage?.extraLarge || '',
      episodeId: effectiveEpisodeId,
      episodeNumber: resolvedEpNumber,
      episodeTitle: currentEpisode?.title,
      progressSeconds: sameEpisode ? existing.progressSeconds : 0,
      durationSeconds: sameEpisode ? existing.durationSeconds : 0,
      audioMode,
      serverName: 'AnimeWorld India',
    });
  }, [anime?.id, effectiveEpisodeId, resolvedEpNumber, audioMode]);

  const prevEpisode = currentEpisodeIndex > 0 ? episodes[currentEpisodeIndex - 1] : undefined;
  const nextEpisode =
    currentEpisodeIndex >= 0 && currentEpisodeIndex < episodes.length - 1
      ? episodes[currentEpisodeIndex + 1]
      : undefined;

  const goToEpisode = useCallback(
    (ep: EpisodeItem) => {
      const targetId = audioMode === 'dub' && ep.dubId ? ep.dubId : ep.id;
      navigate(`/watch/${animeId}/${encodeURIComponent(targetId)}?ep=${ep.number}`);
    },
    [animeId, audioMode, navigate]
  );

  const filteredEpisodes = useMemo(() => {
    const q = epFilter.trim().toLowerCase();
    if (!q) return episodes;
    return episodes.filter(
      (ep) => String(ep.number).includes(q) || ep.title.toLowerCase().includes(q)
    );
  }, [episodes, epFilter]);

  const displayTitle = anime ? getDisplayTitle(anime.title) : 'Loading...';
  const epNumber = resolvedEpNumber;
  const epTitle = currentEpisode?.title || `Episode ${epNumber}`;

  const sessionLogId = useMemo(() => {
    const safeEp = String(effectiveEpisodeId || epNumber)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 32);
    return `wl_${animeId}_${epNumber}_${safeEp}_${Date.now()}`.slice(0, 120);
  }, [animeId, effectiveEpisodeId, epNumber]);

  const { handleHeartbeat } = useWatchSessionHeartbeat({
    animeId: anime?.id || animeId,
    animeTitle: displayTitle,
    episodeNumber: epNumber,
    episodeTitle: epTitle,
    serverName: 'AnimeWorld India',
  });

  const currentDownloadId = `${animeId}-${effectiveEpisodeId}`;

  useEffect(() => {
    const syncDownload = () => {
      setCurrentDownload(getDownloadById(currentDownloadId) || null);
    };
    syncDownload();
    window.addEventListener('kurostream:downloads-updated', syncDownload);
    return () => window.removeEventListener('kurostream:downloads-updated', syncDownload);
  }, [currentDownloadId]);

  useEffect(() => {
    setDownloadNotice(null);
  }, [episodeKey]);

  const handleDownloadCurrentEpisode = useCallback(() => {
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

    const selection = selectDownloadableSource(streamData);
    if (!selection.ok) {
      setDownloadNotice({
        message: selection.message,
        canFallbackToSub: selection.reason === 'embed-only' && audioMode === 'hindi',
      });
      return;
    }

    setDownloadNotice(null);
    void startDownloadEpisode({
      id: currentDownloadId,
      animeId,
      animeTitle: displayTitle,
      coverImage: anime?.coverImage?.large || anime?.coverImage?.extraLarge || '',
      episodeId: effectiveEpisodeId,
      episodeNumber: epNumber,
      episodeTitle: epTitle,
      audioMode,
      streamUrl: selection.candidate.url,
      format: selection.candidate.format,
      quality: selection.candidate.quality,
      referer: selection.candidate.referer,
      serverName: 'AnimeWorld India',
      refreshContext: {
        kind: 'animeworld',
        episodeId: effectiveEpisodeId,
        episodeNumber: epNumber,
        audioMode,
        title: animeTitle || undefined,
        romajiTitle: animeRomajiTitle || undefined,
        format: animeFormat,
        seasonYear: animeSeasonYear,
      },
      fileSize: 0,
    });
    setShowDownloadManager(true);
  }, [
    currentDownloadId,
    streamData,
    audioMode,
    animeId,
    displayTitle,
    anime,
    effectiveEpisodeId,
    epNumber,
    epTitle,
    animeTitle,
    animeRomajiTitle,
    animeFormat,
    animeSeasonYear,
  ]);

  const downloadSelection = useMemo(() => selectDownloadableSource(streamData), [streamData]);

  const downloadButtonLabel = useMemo(() => {
    if (currentDownload) {
      if (currentDownload.status === 'completed') return 'Play Offline';
      if (currentDownload.status === 'downloading') return `Downloading ${currentDownload.progress}%`;
      if (currentDownload.status === 'queued') return 'Queued';
      if (currentDownload.status === 'paused') return `Paused ${currentDownload.progress}%`;
      if (currentDownload.status === 'unsupported' && !downloadSelection.ok) {
        return 'Download Not Supported';
      }
      if (currentDownload.status === 'error') return 'Retry Download';
    }
    if (streamData && !downloadSelection.ok && downloadSelection.reason === 'embed-only') {
      return 'Download Not Supported';
    }
    return 'Download';
  }, [currentDownload, streamData, downloadSelection]);

  const hasJapaneseAvailable = useMemo(() => {
    if (streamData && streamData.sources.length > 0 && audioMode === 'sub') return true;
    if (audioAvailability?.sub?.available) return true;
    if (streamError?.statusCode === 404 && audioMode === 'sub') return false;
    return true;
  }, [streamData, audioAvailability, audioMode, streamError]);

  const hasEnglishAvailable = useMemo(() => {
    if (streamData && streamData.sources.length > 0 && audioMode === 'dub') return true;
    if (audioAvailability?.dub?.available) return true;
    if (currentEpisode?.hasDub) return true;
    if (streamError?.statusCode === 404 && audioMode === 'dub') return false;
    return true;
  }, [streamData, audioAvailability, audioMode, streamError, currentEpisode]);

  const hasHindiAvailable = useMemo(() => {
    if (streamData && streamData.sources.length > 0 && audioMode === 'hindi') return true;
    if (streamData?.hasHindiAudio) return true;
    if (audioAvailability?.hindi?.available) return true;
    if (streamError?.statusCode === 404 && audioMode === 'hindi') return false;
    return true;
  }, [streamData, audioAvailability, audioMode, streamError]);

  const handleSelectAudioMode = useCallback(
    (mode: 'sub' | 'dub' | 'hindi') => {
      setAudioMode(mode);
      updatePreferences({ preferredAudio: mode });
    },
    [updatePreferences]
  );

  const activeServerLabel = isMovieEntry ? activeMovieServerLabel : 'AnimeWorld India';

  const selectedTrackStatus = audioAvailability ? audioAvailability[audioMode] : undefined;
  const appFullscreen = useAppFullscreen();

  if (isKidsProfile && anime && isKidsRestrictedAnime(anime)) {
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
            to={`/anime/${animeId}`}
            className="kuro-btn-glass inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-4 py-1 text-sm font-semibold"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="truncate max-w-md">{displayTitle}</span>
          </Link>

          {anime && (
            <button
              type="button"
              onClick={() => toggleWatchlist(anime)}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-4 py-1 text-xs font-semibold ${
                isInWatchlist(anime.id) ? 'kuro-btn-active' : 'kuro-btn-glass'
              }`}
            >
              {isInWatchlist(anime.id) ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <Bookmark className="h-3.5 w-3.5" />
              )}
              <span>{isInWatchlist(anime.id) ? 'Saved' : 'Watchlist'}</span>
            </button>
          )}
        </div>
      )}

      <div
        className={
          appFullscreen
            ? 'w-full'
            : 'grid grid-cols-1 gap-3.5 sm:gap-5 lg:grid-cols-[1fr_340px]'
        }
      >
        {/* Primary Player Column */}
        <div className={appFullscreen ? 'w-full' : 'space-y-3 sm:space-y-4 min-w-0'}>
          <div className={appFullscreen ? 'w-full' : '-mx-2.5 sm:mx-0'}>
          <VideoPlayer
            streamData={streamData}
            streamError={streamError}
            loading={loadingStream}
            loadingArtwork={anime?.bannerImage || anime?.coverImage?.extraLarge || anime?.coverImage?.large || currentEpisode?.image || null}
            loadingMessage={
              isMovieEntry && movieSourceChoice === 'imdbplay'
                ? 'Loading IMDbPlay movie stream...'
                : undefined
            }
            episodeKey={episodeKey}
            logicalEpisodeKey={logicalEpisodeKey}
            animeTitle={displayTitle}
            episodeSubtitle={
              isMovieEntry
                ? 'Movie'
                : `Episode ${epNumber}${epTitle && epTitle !== `Episode ${epNumber}` ? ` · ${epTitle}` : ''}`
            }
            episodeTitle={isMovieEntry ? displayTitle : `${displayTitle} — Episode ${epNumber}`}
            initialTime={initialTime}
            autoNext={autoNext}
            hasNextEpisode={Boolean(nextEpisode)}
            audioMode={audioMode}
            onSelectAudioMode={handleSelectAudioMode}
            audioAvailability={{
              sub: hasJapaneseAvailable,
              dub: hasEnglishAvailable,
              hindi: hasHindiAvailable,
            }}
            activeServerLabel={activeServerLabel}
            onPlaybackIssueChange={setPlayerPlaybackIssue}
            onPlaybackFailure={() => {
              setPlayerPlaybackIssue(true);
            }}
            skipIntro={aniSkipData?.intro || streamData?.intro}
            skipOutro={aniSkipData?.outro || streamData?.outro}
            skipRecap={aniSkipData?.recap || streamData?.recap}
            onNextEpisode={nextEpisode ? () => goToEpisode(nextEpisode) : undefined}
            onPreviousEpisode={prevEpisode ? () => goToEpisode(prevEpisode) : undefined}
            onProgress={(progressSeconds, durationSeconds) => {
              if (!anime) return;
              saveWatchProgress({
                animeId: anime.id,
                title: displayTitle,
                coverImage: anime.coverImage?.large || anime.coverImage?.extraLarge || '',
                episodeId: effectiveEpisodeId,
                episodeNumber: epNumber,
                episodeTitle: epTitle,
                progressSeconds,
                durationSeconds,
                audioMode,
                serverName: 'AnimeWorld India',
              });
            }}
            onPlaybackTime={(watchedSecondsDelta, cur, dur, completedEpisode) => {
              if (!anime) return;
              void recordWatchPlayback({
                animeKey: `anilist:${anime.id}`,
                animeId: anime.id,
                episodeNumber: epNumber,
                episodeKey: effectiveEpisodeId,
                sessionLogId,
                animeTitle: displayTitle,
                coverImage: anime.coverImage?.large || anime.coverImage?.extraLarge || '',
                episodeTitle: epTitle,
                serverName: 'AnimeWorld India',
                audioMode,
                progressSeconds: cur,
                durationSeconds: dur,
                secondsWatched: watchedSecondsDelta,
                completed: completedEpisode,
              });
            }}
            onPlaybackHeartbeat={handleHeartbeat}
            onRefreshStream={refreshStream}
            onRetry={() => {
              void loadStream(true);
            }}
            onDownload={handleDownloadCurrentEpisode}
            downloadStatusLabel={downloadButtonLabel}
            isDownloading={currentDownload?.status === 'downloading'}
            preferredQuality={preferences.defaultQuality}
          />
          </div>

          {/* Compact Reference Title + Favorite Heart + Download + Watchlist Bar */}
          {!appFullscreen && (
            <div className="space-y-3 pt-1">
              <div className="flex items-start justify-between gap-3 px-0.5">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <Link
                      to={`/anime/${animeId}`}
                      aria-label="Back to Anime Details"
                      className="inline-flex sm:hidden h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 text-slate-800 dark:text-white"
                    >
                      <ArrowLeft className="h-4 w-4" />
                    </Link>
                    <h1 className="font-display truncate text-base sm:text-xl font-extrabold text-slate-900 dark:text-white">
                      {displayTitle} {isMovieEntry ? '' : `E${epNumber}`}
                    </h1>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-slate-600 dark:text-slate-400">
                    {epTitle}
                    {currentEpisode?.runtime ? ` · ${currentEpisode.runtime}m` : ''}
                    {streamData?.hasHindiAudio ? ' · Hindi Audio' : ''}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {anime && (
                    <button
                      type="button"
                      onClick={() => toggleFavorite(anime)}
                      aria-label={isFavorite(anime.id) ? 'Remove Favorite' : 'Favorite'}
                      className={`flex h-9 w-9 items-center justify-center rounded-full border transition ${
                        isFavorite(anime.id)
                          ? 'border-red-500/60 bg-red-600/20 text-red-500'
                          : 'border-slate-300/60 dark:border-white/15 bg-white/5 text-slate-700 dark:text-slate-200 hover:border-red-500/40'
                      }`}
                    >
                      <Heart className={`h-4 w-4 ${isFavorite(anime.id) ? 'fill-current' : ''}`} />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleDownloadCurrentEpisode}
                    aria-label={downloadButtonLabel}
                    title={downloadButtonLabel}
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

                  {anime && (
                    <button
                      type="button"
                      onClick={() => toggleWatchlist(anime)}
                      aria-label={isInWatchlist(anime.id) ? 'In My List' : 'Add to My List'}
                      className={`flex h-9 w-9 items-center justify-center rounded-full border transition ${
                        isInWatchlist(anime.id)
                          ? 'border-red-500/60 bg-red-600/20 text-red-500'
                          : 'border-slate-300/60 dark:border-white/15 bg-white/5 text-slate-700 dark:text-slate-200 hover:border-red-500/40'
                      }`}
                    >
                      {isInWatchlist(anime.id) ? (
                        <Check className="h-4 w-4" />
                      ) : (
                        <Bookmark className="h-4 w-4" />
                      )}
                    </button>
                  )}
                </div>
              </div>

              {/* Crimson-Underlined Section Tabs: Episodes | Details */}
              <div className="flex items-center justify-between border-b border-slate-200/70 dark:border-white/10">
                <div className="flex items-center gap-6">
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
                  <button
                    type="button"
                    onClick={() => setWatchTab('details')}
                    className={`pb-2.5 text-xs sm:text-sm font-bold border-b-2 transition-colors ${
                      watchTab === 'details'
                        ? 'border-red-500 text-slate-900 dark:text-white'
                        : 'border-transparent text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    Details
                  </button>
                </div>

                <div className="flex items-center gap-1.5 pb-1.5">
                  <button
                    type="button"
                    disabled={!prevEpisode}
                    onClick={() => prevEpisode && goToEpisode(prevEpisode)}
                    aria-label="Previous episode"
                    className="kuro-glass-chip-dark inline-flex h-8 items-center gap-0.5 rounded-full px-2.5 text-[11px] font-semibold disabled:opacity-35"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    <span>Prev</span>
                  </button>
                  <button
                    type="button"
                    disabled={!nextEpisode}
                    onClick={() => nextEpisode && goToEpisode(nextEpisode)}
                    aria-label="Next episode"
                    className="kuro-crimson-pill inline-flex h-8 items-center gap-0.5 rounded-full px-2.5 text-[11px] font-bold disabled:opacity-35"
                  >
                    <span>Next</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Mobile / Inline Crimson Episode Tile Grid (shown under Episodes tab on < lg) */}
              {watchTab === 'episodes' && (
                <div className="lg:hidden space-y-2.5">
                  {episodes.length > 0 && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                        {episodes.length} episodes
                      </span>
                      <div className="inline-flex rounded-full border border-white/10 bg-white/5 p-0.5">
                        <button
                          type="button"
                          onClick={() => setEpViewMode('grid')}
                          aria-label="Tile grid"
                          className={`flex h-7 w-7 items-center justify-center rounded-full text-xs ${
                            epViewMode === 'grid' ? 'kuro-crimson-cta' : 'text-slate-400'
                          }`}
                        >
                          <LayoutGrid className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEpViewMode('list')}
                          aria-label="List view"
                          className={`flex h-7 w-7 items-center justify-center rounded-full text-xs ${
                            epViewMode === 'list' ? 'kuro-crimson-cta' : 'text-slate-400'
                          }`}
                        >
                          <List className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )}

                  {loadingEpisodes && episodes.length === 0 ? (
                    <p className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                      Loading episodes...
                    </p>
                  ) : epViewMode === 'grid' ? (
                    <div className="grid grid-cols-5 gap-2 sm:grid-cols-6 max-h-[240px] overflow-y-auto pr-0.5">
                      {filteredEpisodes.map((ep) => {
                        const active = ep.number === epNumber;
                        return (
                          <button
                            key={ep.id}
                            type="button"
                            onClick={() => goToEpisode(ep)}
                            className={`min-h-[42px] rounded-xl font-mono text-xs font-bold tabular-nums transition ${
                              active ? 'kuro-crimson-cta' : 'kuro-glass-chip-dark'
                            }`}
                          >
                            E{ep.number}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="space-y-1.5 max-h-[260px] overflow-y-auto pr-0.5">
                      {filteredEpisodes.map((ep) => {
                        const active = ep.number === epNumber;
                        return (
                          <button
                            key={ep.id}
                            type="button"
                            onClick={() => goToEpisode(ep)}
                            className={`flex w-full min-h-[44px] items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs ${
                              active ? 'kuro-crimson-pill' : 'kuro-glass-chip-dark'
                            }`}
                          >
                            <span className="font-mono font-bold">E{ep.number}</span>
                            <span className="flex-1 truncate font-medium">{ep.title}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Episode Details Panel when Details tab is active */}
              {watchTab === 'details' && (
                <div className="kuro-liquid-glass rounded-3xl p-4 sm:p-5 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-red-500 dark:text-red-400 tabular-nums">
                    <span className="font-semibold">Episode {epNumber}</span>
                    {currentEpisode?.airDate && (
                      <span className="text-slate-500 dark:text-slate-400">· Aired {currentEpisode.airDate}</span>
                    )}
                    {currentEpisode?.runtime && (
                      <span className="text-slate-500 dark:text-slate-400">· {currentEpisode.runtime}m</span>
                    )}
                    {aniSkipData?.found && (
                      <span className="text-emerald-600 dark:text-emerald-400">· AniSkip Active</span>
                    )}
                  </div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">{epTitle}</p>
                  {currentEpisode?.description && (
                    <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {currentEpisode.description}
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
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-amber-300/45 to-transparent"
              />
              <div className="relative z-10 flex items-center gap-3 sm:gap-3.5">
                <div
                  aria-hidden="true"
                  className="kuro-vpn-icon-pulse flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-amber-500/40 dark:border-amber-400/35 bg-amber-400/20 dark:bg-amber-400/15 text-amber-600 dark:text-amber-300 shadow-[0_0_18px_-4px_rgba(251,191,36,0.4)] dark:shadow-[0_0_18px_-4px_rgba(251,191,36,0.55)]"
                >
                  <AlertTriangle className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
                </div>
                <p className="min-w-0 flex-1 text-[13px] sm:text-sm font-medium leading-relaxed text-amber-950 dark:text-amber-50/95">
                  <span className="text-amber-600 dark:text-amber-300 font-semibold">⚠ </span>
                  যদি ভিডিও লোড না হয়,{' '}
                  <strong className="font-bold text-sky-700 dark:text-sky-300 tracking-wide dark:drop-shadow-[0_0_10px_rgba(56,189,248,0.45)]">
                    1.1.1.1 VPN
                  </strong>{' '}
                  ব্যবহার করবেন
                </p>
              </div>
            </div>
          )}

          {/* Quick Download, Queue & Auto Next Controls Strip */}
          <div className="kuro-liquid-glass flex flex-wrap items-center justify-between gap-2.5 rounded-3xl px-4 py-3 sm:px-5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadCurrentEpisode}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                  currentDownload?.status === 'completed'
                    ? 'kuro-btn-active text-emerald-700 dark:text-emerald-200'
                    : downloadButtonLabel === 'Download Not Supported'
                      ? 'kuro-btn-glass border-amber-500/40 dark:border-amber-400/35 text-amber-700 dark:text-amber-200'
                      : 'kuro-glass-chip-dark'
                }`}
              >
                {currentDownload?.status === 'completed' ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                ) : currentDownload?.status === 'downloading' ? (
                  <Loader2 className="h-4 w-4 animate-spin text-purple-400" />
                ) : downloadButtonLabel === 'Download Not Supported' ? (
                  <AlertTriangle className="h-4 w-4 text-amber-500" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                <span>{downloadButtonLabel}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowDownloadManager(true)}
                className="kuro-glass-chip-dark inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold"
              >
                <Play className="h-3.5 w-3.5" />
                <span>Queue</span>
              </button>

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
            </div>
          </div>

          {/* Facebook Community Section Banner */}
          <div className="kuro-fb-banner relative overflow-hidden rounded-[26px] px-4 py-3.5 sm:px-5 sm:py-4">
            <div
              aria-hidden="true"
              className="kuro-fb-banner-glow pointer-events-none absolute -inset-x-6 -inset-y-4"
              style={{
                background:
                  'radial-gradient(circle at 15% 50%, rgba(59, 130, 246, 0.28) 0%, rgba(37, 99, 235, 0.09) 45%, transparent 75%)',
              }}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-blue-400/50 to-transparent"
            />
            <div className="relative z-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-blue-500/35 dark:border-blue-400/40 bg-blue-500/15 dark:bg-blue-600/20 text-blue-600 dark:text-blue-400 shadow-[0_0_20px_-3px_rgba(59,130,246,0.35)] dark:shadow-[0_0_20px_-3px_rgba(59,130,246,0.55)]">
                  <svg className="h-6 w-6 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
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
              <p className="leading-relaxed">{downloadNotice.message}</p>
              <div className="flex items-center gap-2 shrink-0">
                {downloadNotice.canFallbackToSub && (
                  <button
                    type="button"
                    onClick={() => handleSelectAudioMode('sub')}
                    className="kuro-btn-primary min-h-[36px] rounded-full px-4 py-1.5 text-xs font-semibold"
                  >
                    Switch to Japanese (SUB)
                  </button>
                )}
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

          {/* Audio Language Card */}
          <div className="kuro-liquid-glass rounded-3xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <Languages className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />
                  <span>Audio Language:</span>
                </span>
                <div className="kuro-segment-track inline-flex flex-wrap rounded-2xl sm:rounded-full p-1 gap-1">
                  <button
                    type="button"
                    onClick={() => handleSelectAudioMode('sub')}
                    title={audioAvailability?.sub.reason || 'Japanese (SUB)'}
                    className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-semibold ${
                      audioMode === 'sub' ? 'kuro-segment-active' : 'kuro-segment-idle'
                    } ${hasJapaneseAvailable === false ? 'opacity-65' : ''}`}
                  >
                    <span>Japanese (SUB)</span>
                    {hasJapaneseAvailable === true && (
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" title="Available" />
                    )}
                    {hasJapaneseAvailable === false && (
                      <span className={`text-[10px] font-normal ${audioMode === 'sub' ? 'text-rose-200' : 'text-rose-600 dark:text-rose-300'}`}>(Unavailable)</span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSelectAudioMode('dub')}
                    title={audioAvailability?.dub.reason || 'English (DUB)'}
                    className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-semibold ${
                      audioMode === 'dub' ? 'kuro-segment-active' : 'kuro-segment-idle'
                    } ${hasEnglishAvailable === false ? 'opacity-65' : ''}`}
                  >
                    <span>English (DUB)</span>
                    {hasEnglishAvailable === true && (
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" title="Available" />
                    )}
                    {hasEnglishAvailable === false && (
                      <span className={`text-[10px] font-normal ${audioMode === 'dub' ? 'text-rose-200' : 'text-rose-600 dark:text-rose-300'}`}>(Unavailable)</span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSelectAudioMode('hindi')}
                    title={audioAvailability?.hindi.reason || 'Hindi (DUB)'}
                    className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-semibold ${
                      audioMode === 'hindi' ? 'kuro-segment-amber' : 'kuro-segment-idle'
                    } ${hasHindiAvailable === false ? 'opacity-65' : ''}`}
                  >
                    <span>Hindi (DUB)</span>
                    {hasHindiAvailable === true && (
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" title="Available" />
                    )}
                    {hasHindiAvailable === false && (
                      <span className={`text-[10px] font-normal ${audioMode === 'hindi' ? 'text-rose-100' : 'text-rose-600 dark:text-rose-300'}`}>(Unavailable)</span>
                    )}
                  </button>
                </div>
                {checkingAudio && !audioAvailability && (
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">Checking tracks...</span>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowShortcuts((v) => !v)}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                  showShortcuts ? 'kuro-btn-active' : 'kuro-btn-glass text-slate-700 dark:text-slate-300'
                }`}
              >
                <Keyboard className="h-3.5 w-3.5" />
                <span>Shortcuts</span>
              </button>
            </div>

            {selectedTrackStatus && !selectedTrackStatus.available && selectedTrackStatus.reason && (
              <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200">
                {selectedTrackStatus.reason}
              </div>
            )}

            {showShortcuts && (
              <div className="grid grid-cols-2 gap-2 border-t border-slate-200 dark:border-white/[0.08] pt-3 text-xs text-slate-600 dark:text-slate-400 sm:grid-cols-3">
                <p>
                  <kbd className="rounded-lg border border-slate-300 bg-slate-100 px-1.5 py-0.5 font-mono text-slate-800 dark:border-white/15 dark:bg-white/10 dark:text-slate-200">
                    Space / K
                  </kbd>{' '}
                  Play / Pause
                </p>
                <p>
                  <kbd className="rounded-lg border border-slate-300 bg-slate-100 px-1.5 py-0.5 font-mono text-slate-800 dark:border-white/15 dark:bg-white/10 dark:text-slate-200">
                    F
                  </kbd>{' '}
                  Fullscreen
                </p>
                <p>
                  <kbd className="rounded-lg border border-slate-300 bg-slate-100 px-1.5 py-0.5 font-mono text-slate-800 dark:border-white/15 dark:bg-white/10 dark:text-slate-200">
                    M
                  </kbd>{' '}
                  Mute / Unmute
                </p>
                <p>
                  <kbd className="rounded-lg border border-slate-300 bg-slate-100 px-1.5 py-0.5 font-mono text-slate-800 dark:border-white/15 dark:bg-white/10 dark:text-slate-200">
                    ← / →
                  </kbd>{' '}
                  Seek ±10s
                </p>
                <p>
                  <kbd className="rounded-lg border border-slate-300 bg-slate-100 px-1.5 py-0.5 font-mono text-slate-800 dark:border-white/15 dark:bg-white/10 dark:text-slate-200">
                    N / P
                  </kbd>{' '}
                  Next / Prev Ep
                </p>
              </div>
            )}
          </div>

          {isMovieEntry && (
            <MovieSourceSelector
              selectedChoice={movieSourceChoice}
              activeResolvedLabel={activeMovieServerLabel}
              loading={loadingStream}
              showAnimeWorldOption
              animeWorldStatus={animeWorldMovieStatus}
              sourceOverviews={movieSourcesOverview}
              sourceHealth={movieSourcesHealth}
              resolvedImdbId={movieResolvedIds?.imdbId}
              onSelectSource={(choice) => setMovieSourceChoice(choice)}
              onRefreshProbe={() => {
                fetchMovieSourcesHealth(true).then((items) => setMovieSourcesHealth(items));
                void loadStream(true);
              }}
            />
          )}
        </div>

        {/* Episode Selector Sidebar (Desktop lg+) */}
        <aside className="hidden lg:flex kuro-liquid-sheet rounded-[28px] p-4 sm:p-5 flex-col max-h-[680px]">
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
                  aria-label="Episode grid view"
                  className={`flex h-6 w-6 items-center justify-center rounded-full ${
                    epViewMode === 'grid' ? 'kuro-crimson-cta' : 'text-slate-400'
                  }`}
                >
                  <LayoutGrid className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setEpViewMode('list')}
                  aria-label="Episode list view"
                  className={`flex h-6 w-6 items-center justify-center rounded-full ${
                    epViewMode === 'list' ? 'kuro-crimson-cta' : 'text-slate-400'
                  }`}
                >
                  <List className="h-3 w-3" />
                </button>
              </div>
            </div>
          </div>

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
            {loadingEpisodes && episodes.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                Loading episode directory...
              </p>
            ) : episodes.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No episodes available for this title.
              </p>
            ) : filteredEpisodes.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No matching episodes.
              </p>
            ) : epViewMode === 'grid' ? (
              <div className="grid grid-cols-4 gap-2">
                {filteredEpisodes.map((ep) => {
                  const active = ep.number === epNumber;
                  return (
                    <button
                      key={ep.id}
                      type="button"
                      onClick={() => goToEpisode(ep)}
                      className={`min-h-[40px] rounded-xl font-mono text-xs font-bold tabular-nums transition ${
                        active ? 'kuro-crimson-cta' : 'kuro-glass-chip-dark'
                      }`}
                    >
                      E{ep.number}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-1.5">
                {filteredEpisodes.map((ep) => {
                  const active = ep.number === epNumber;
                  return (
                    <button
                      key={ep.id}
                      type="button"
                      onClick={() => goToEpisode(ep)}
                      className={`flex w-full min-h-[50px] items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-left ${
                        active ? 'kuro-crimson-pill' : 'kuro-glass-chip-dark'
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="font-mono text-xs font-semibold tabular-nums">
                          EP {ep.number}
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
      </div>

      {showDownloadManager && (
        <Suspense fallback={null}>
          <DownloadManagerModal
            isOpen={showDownloadManager}
            onClose={() => setShowDownloadManager(false)}
            onPlayOffline={(item) => setOfflinePlayerItem(item)}
          />
        </Suspense>
      )}

      {offlinePlayerItem && (
        <Suspense fallback={null}>
          <OfflinePlayerModal
            item={offlinePlayerItem}
            onClose={() => setOfflinePlayerItem(null)}
          />
        </Suspense>
      )}
    </div>
  );
};
