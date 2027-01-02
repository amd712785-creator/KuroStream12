import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  AlertTriangle,
  Captions,
  CheckCircle2,
  ChevronRight,
  Download,
  ExternalLink,
  Gauge,
  Languages,
  Loader2,
  Maximize,
  Minimize,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Server,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ASSETS, isNativeCapacitorRuntime, resolveApiUrl } from '@/src/config/env';
import { getFreshFirebaseIdToken, isBackendApiUrl } from '@/src/services/authorizedFetch';
import {
  enterNativeAndroidImmersive,
  exitNativeAndroidImmersive,
  notifyAppFullscreen,
  subscribeNativeExitFullscreen,
} from '@/src/services/fullscreenBridge';
import { extractErrorMessage } from '@/src/utils/responseHelpers';
import { DynamicLoadingScreen } from '@/src/components/DynamicLoadingScreen';
import type { HeartbeatOptions } from '@/src/hooks/useWatchSessionHeartbeat';
import type {
  ParsedStreamResult,
  SkipInterval,
  StreamFetchError,
  StreamSource,
} from '@/src/types/anime';
import {
  ADVANCED_SETTINGS_EVENT,
  PLAYER_DIAGNOSTICS_EVENT,
  getAdvancedSettings,
  getLatestPlayerDiagnostics,
  getSubtitleCssFontFamily,
  getSubtitleCssFontSize,
  hexToRgba,
  reportPlayerDiagnostics,
  type AdvancedSettingsState,
  type LivePlayerDiagnostics,
} from '@/src/services/advancedSettingsService';
import {
  getRecommendedQualityForConnection,
  readNetworkConnectionSnapshot,
} from '@/src/services/networkIntelligenceService';
import {
  type VideoQualityPreference,
  saveStoredVideoQuality,
} from '@/src/utils/videoQuality';

const VERIFIED_IMDBPLAY_HOST = 'proxy.garageband.rocks';
const VERIFIED_IMDBPLAY_MOVIE_PATH_RE = /^\/embed\/movie\/(tt\d{5,10})$/i;

/**
 * Returns the canonical IMDbPlay movie embed URL only when the input strictly
 * matches https://proxy.garageband.rocks/embed/movie/{imdb_id}.
 */
function getVerifiedImdbPlayEmbedUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return null;
    if (parsed.hostname.toLowerCase() !== VERIFIED_IMDBPLAY_HOST) return null;
    if (parsed.port || parsed.username || parsed.password || parsed.search) return null;
    const match = parsed.pathname.match(VERIFIED_IMDBPLAY_MOVIE_PATH_RE);
    if (!match) return null;
    return `https://${VERIFIED_IMDBPLAY_HOST}/embed/movie/${match[1].toLowerCase()}`;
  } catch {
    return null;
  }
}

/**
 * Checks whether KuroStream itself is being rendered inside a sandboxed outer
 * host iframe (e.g., an embedded preview frame). Browsers automatically force
 * ancestor sandbox flags onto every descendant iframe, which triggers
 * proxy.garageband.rocks's /assets/sbx.js redirect to /sandbox.php.
 */
function isAncestorFrameSandboxed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (window.self === window.top) return false;
  } catch {
    // Cross-origin ancestor frame — continue check below.
  }
  try {
    if (window.frameElement?.hasAttribute('sandbox')) return true;
  } catch {
    // Cross-origin frameElement access throws SecurityError; continue check below.
  }
  try {
    const currentDomain = document.domain;
    document.domain = currentDomain;
    return false;
  } catch (err) {
    return String(err).toLowerCase().includes('sandbox');
  }
}

function getSafeTopLevelPageHref(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const parsed = new URL(window.location.href);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

interface LocalPlaybackStallState {
  lastTime: number;
  stalledMs: number;
  nudged: boolean;
}

function createLocalPlaybackStallState(initialTime = 0): LocalPlaybackStallState {
  return {
    lastTime: Number.isFinite(initialTime) ? initialTime : 0,
    stalledMs: 0,
    nudged: false,
  };
}

function evaluateLocalPlaybackStall(
  state: LocalPlaybackStallState,
  sample: {
    currentTime: number;
    deltaMs: number;
    hasMediaReady: boolean;
    isVideoPaused: boolean;
    isUserPaused: boolean;
    isEnded: boolean;
    isSeeking: boolean;
    isTabVisible: boolean;
  }
): { nextState: LocalPlaybackStallState; action: 'none' | 'nudge' | 'fail' } {
  if (
    !sample.hasMediaReady ||
    sample.isVideoPaused ||
    sample.isUserPaused ||
    sample.isEnded ||
    sample.isSeeking ||
    !sample.isTabVisible
  ) {
    return {
      nextState: { lastTime: sample.currentTime, stalledMs: 0, nudged: false },
      action: 'none',
    };
  }

  if (Math.abs(sample.currentTime - state.lastTime) >= 0.25) {
    return {
      nextState: { lastTime: sample.currentTime, stalledMs: 0, nudged: false },
      action: 'none',
    };
  }

  const nextStalledMs = state.stalledMs + Math.max(0, sample.deltaMs);
  if (nextStalledMs >= 8000) {
    return {
      nextState: { lastTime: sample.currentTime, stalledMs: nextStalledMs, nudged: true },
      action: 'fail',
    };
  }
  if (nextStalledMs >= 4000 && !state.nudged) {
    return {
      nextState: { lastTime: sample.currentTime, stalledMs: nextStalledMs, nudged: true },
      action: 'nudge',
    };
  }
  return {
    nextState: { lastTime: sample.currentTime, stalledMs: nextStalledMs, nudged: state.nudged },
    action: 'none',
  };
}

interface VideoPlayerProps {
  streamData?: ParsedStreamResult | null;
  streamError?: StreamFetchError | null;
  loading: boolean;
  episodeKey?: string;
  logicalEpisodeKey?: string;
  episodeTitle: string;
  initialTime?: number;
  autoNext: boolean;
  hasNextEpisode: boolean;
  audioMode?: 'sub' | 'dub' | 'hindi';
  onSelectAudioMode?: (mode: 'sub' | 'dub' | 'hindi') => void;
  skipIntro?: SkipInterval;
  skipOutro?: SkipInterval;
  skipRecap?: SkipInterval;
  onNextEpisode?: () => void;
  onPreviousEpisode?: () => void;
  onProgress?: (currentTime: number, duration: number) => void;
  onPlaybackTime?: (
    watchedSecondsDelta: number,
    currentTime: number,
    duration: number,
    completedEpisode: boolean
  ) => void;
  onPlaybackHeartbeat?: (
    currentTime: number,
    duration: number,
    isPlaying: boolean,
    options?: HeartbeatOptions
  ) => void;
  onRefreshStream?: () => Promise<boolean>;
  onRetry: () => void;
  onDownload?: () => void;
  downloadStatusLabel?: string;
  isDownloading?: boolean;
  loadingArtwork?: string | null;
  animeTitle?: string;
  episodeSubtitle?: string;
  audioAvailability?: { sub?: boolean; dub?: boolean; hindi?: boolean };
  activeServerLabel?: string;
  loadingMessage?: string;
  onPlaybackPlayable?: () => void;
  onPlaybackIssueChange?: (hasIssue: boolean) => void;
  onPlaybackFailure?: (info: {
    reason: string;
    currentTime: number;
    failedServer: string;
    errorType?: string;
  }) => void;
  preferredQuality?: VideoQualityPreference;
}

const PLAYBACK_RATES = [0.5, 0.75, 1, 1.25, 1.5, 2];

function formatClock(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

function isSignedUrlNearExpiry(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl, window.location.origin);
    const expParam = parsed.searchParams.get('exp') || parsed.searchParams.get('expires');
    if (!expParam || !/^\d+$/.test(expParam)) return false;
    const rawNum = Number(expParam);
    const expMs = rawNum > 1e12 ? rawNum : rawNum * 1000;
    if (expMs < 1577836800000) return false;
    return Date.now() >= expMs - 15000;
  } catch {
    return false;
  }
}

export const VideoPlayer: React.FC<VideoPlayerProps> = ({
  streamData,
  streamError,
  loading,
  episodeKey,
  logicalEpisodeKey,
  episodeTitle,
  initialTime = 0,
  autoNext,
  hasNextEpisode,
  audioMode,
  onSelectAudioMode,
  skipIntro,
  skipOutro,
  skipRecap,
  onNextEpisode,
  onPreviousEpisode,
  onProgress,
  onPlaybackTime,
  onPlaybackHeartbeat,
  onRefreshStream,
  onRetry,
  onDownload,
  downloadStatusLabel,
  isDownloading,
  loadingArtwork,
  animeTitle,
  episodeSubtitle,
  audioAvailability,
  activeServerLabel,
  loadingMessage,
  onPlaybackPlayable,
  onPlaybackIssueChange,
  onPlaybackFailure,
  preferredQuality = 'auto',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);

  const initialTimeRef = useRef(initialTime);
  initialTimeRef.current = initialTime;

  const playbackRateRef = useRef(1);
  const hasAppliedInitialSeekRef = useRef(false);
  const resumeStateRef = useRef<{ time: number; shouldPlay: boolean } | null>(null);
  const networkRetryCountRef = useRef(0);
  const mediaRetryCountRef = useRef(0);
  const consecutiveFragErrorRef = useRef(0);
  const refreshAttemptCountRef = useRef(0);
  const directAttemptedRef = useRef(false);
  const lastSavedVideoTimeRef = useRef(-10);
  const lastSavedWallMsRef = useRef(0);
  const lastUiTimeUpdateRef = useRef(-1);
  const accumulatedWatchSecRef = useRef(0);
  const fractionWatchSecRef = useRef(0);
  const isBufferingRef = useRef(false);
  const hasMediaReadyRef = useRef(false);
  const userPausedRef = useRef(false);
  const reportedFailureKeyRef = useRef<string | null>(null);
  const preferredSubtitleLangRef = useRef<string | 'off' | null>(null);
  const episodeCompletedRef = useRef(false);
  const episodeActiveSecsRef = useRef(0);
  const effectiveLogicalKey = logicalEpisodeKey || episodeKey || '';
  const prevLogicalKeyRef = useRef<string>(effectiveLogicalKey);
  const liveSnapshotRef = useRef<{ key: string; time: number; shouldPlay: boolean } | null>(null);
  const audioModeRef = useRef(audioMode);
  audioModeRef.current = audioMode;
  const episodeKeyRef = useRef(episodeKey || '');
  episodeKeyRef.current = episodeKey || '';
  const onProgressRef = useRef(onProgress);
  onProgressRef.current = onProgress;
  const onPlaybackTimeRef = useRef(onPlaybackTime);
  onPlaybackTimeRef.current = onPlaybackTime;
  const onPlaybackHeartbeatRef = useRef(onPlaybackHeartbeat);
  onPlaybackHeartbeatRef.current = onPlaybackHeartbeat;
  const onRefreshStreamRef = useRef(onRefreshStream);
  onRefreshStreamRef.current = onRefreshStream;
  const onPlaybackPlayableRef = useRef(onPlaybackPlayable);
  onPlaybackPlayableRef.current = onPlaybackPlayable;
  const onPlaybackFailureRef = useRef(onPlaybackFailure);
  onPlaybackFailureRef.current = onPlaybackFailure;

  const streamDataRef = useRef(streamData);
  streamDataRef.current = streamData;
  const pendingAutoPlayOnCanPlayRef = useRef(false);
  const latestBearerTokenRef = useRef<string | null>(null);
  const proxyAuthRetryCountRef = useRef(0);
  const stallStateRef = useRef<LocalPlaybackStallState>(createLocalPlaybackStallState(0));
  const iframeSlowTimerRef = useRef<number | null>(null);
  const iframeFailTimerRef = useRef<number | null>(null);
  const iframeLoadedRef = useRef(false);
  const lastAutoAppliedAudioKeyRef = useRef<string | null>(null);
  const preferredQualityRef = useRef(preferredQuality);
  preferredQualityRef.current = preferredQuality;

  const clearIframeTimers = useCallback(() => {
    if (iframeSlowTimerRef.current !== null) {
      window.clearTimeout(iframeSlowTimerRef.current);
      iframeSlowTimerRef.current = null;
    }
    if (iframeFailTimerRef.current !== null) {
      window.clearTimeout(iframeFailTimerRef.current);
      iframeFailTimerRef.current = null;
    }
  }, []);

  const [selectedSourceIndexState, setSelectedSourceIndexState] = useState<{
    forStream: ParsedStreamResult | null | undefined;
    index: number;
  }>({ forStream: streamData, index: 0 });
  const selectedSourceIndex =
    selectedSourceIndexState.forStream === streamData ? selectedSourceIndexState.index : 0;
  const setSelectedSourceIndex = useCallback((index: number) => {
    setSelectedSourceIndexState({ forStream: streamDataRef.current, index });
  }, []);

  const [selectedSubtitleIndex, setSelectedSubtitleIndex] = useState<number>(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [bufferedTime, setBufferedTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [cssFullscreen, setCssFullscreen] = useState(false);
  const [fullscreenControlsVisible, setFullscreenControlsVisible] = useState(false);
  const [normalControlsVisible, setNormalControlsVisible] = useState(true);
  const [seekFlash, setSeekFlash] = useState<{
    direction: 'back' | 'forward';
    amount: number;
    key: number;
  } | null>(null);
  const [playPulseKey, setPlayPulseKey] = useState(0);
  const hideControlsTimerRef = useRef<number | null>(null);
  const normalHideTimerRef = useRef<number | null>(null);
  const seekFlashTimerRef = useRef<number | null>(null);
  const lastPointerTypeRef = useRef<'mouse' | 'touch' | 'pen'>('touch');
  const reportedFullscreenRef = useRef(false);
  const [mediaErrorState, setMediaErrorState] = useState<{
    forStream: ParsedStreamResult | null | undefined;
    message: string;
  } | null>(null);
  const mediaError =
    mediaErrorState && mediaErrorState.forStream === streamData
      ? mediaErrorState.message
      : null;
  const setMediaError = useCallback((message: string | null) => {
    if (message) {
      setMediaErrorState({ forStream: streamDataRef.current, message });
    } else {
      setMediaErrorState(null);
    }
  }, []);
  const [autoNextCountdown, setAutoNextCountdown] = useState<number | null>(null);
  const [useDirectFallback, setUseDirectFallback] = useState(false);
  const [hindiAudioWarning, setHindiAudioWarning] = useState<string | null>(null);
  const [audioTracks, setAudioTracks] = useState<Array<{ id: number; name: string; lang: string }>>([]);
  const [selectedAudioTrackIndex, setSelectedAudioTrackIndex] = useState<number>(-1);
  const [hlsLevels, setHlsLevels] = useState<Array<{ index: number; height: number; label: string }>>([]);
  const [selectedHlsLevel, setSelectedHlsLevel] = useState<number>(-1);
  const [iframeLoading, setIframeLoading] = useState(false);
  const [iframeSlowWarning, setIframeSlowWarning] = useState(false);
  const [allowSandboxedImdbPlay, setAllowSandboxedImdbPlay] = useState(false);
  const [isQualityMenuOpen, setIsQualityMenuOpen] = useState(false);
  const [advSettings, setAdvSettings] = useState<AdvancedSettingsState>(() =>
    getAdvancedSettings()
  );
  const origCueTimesRef = useRef(new WeakMap<VTTCue, { start: number; end: number }>());
  const stallCountRef = useRef(0);
  const lastFragLatencyRef = useRef<number | null>(null);

  const [labsStats, setLabsStats] = useState<LivePlayerDiagnostics | null>(() =>
    getLatestPlayerDiagnostics()
  );

  useEffect(() => {
    const sync = () => setAdvSettings(getAdvancedSettings());
    window.addEventListener(ADVANCED_SETTINGS_EVENT, sync);
    return () => window.removeEventListener(ADVANCED_SETTINGS_EVENT, sync);
  }, []);

  useEffect(() => {
    if (!advSettings.labs.playerStatsHud) return;
    setLabsStats(getLatestPlayerDiagnostics());
    const onDiag = () => setLabsStats(getLatestPlayerDiagnostics());
    window.addEventListener(PLAYER_DIAGNOSTICS_EVENT, onDiag);
    return () => window.removeEventListener(PLAYER_DIAGNOSTICS_EVENT, onDiag);
  }, [advSettings.labs.playerStatsHud]);

  const skipStep = advSettings.labs.playerExtendedSkip ? 15 : 10;

  const effectiveFullscreen = isFullscreen || cssFullscreen;

  useEffect(() => {
    onPlaybackIssueChange?.(Boolean(mediaError || iframeSlowWarning));
  }, [mediaError, iframeSlowWarning, onPlaybackIssueChange]);

  const { resolvedAnimeTitle, resolvedEpisodeLabel } = useMemo(() => {
    if (animeTitle) {
      return {
        resolvedAnimeTitle: animeTitle,
        resolvedEpisodeLabel: episodeSubtitle || episodeTitle,
      };
    }
    const parts = episodeTitle.split(' — ');
    if (parts.length > 1) {
      return {
        resolvedAnimeTitle: parts[0],
        resolvedEpisodeLabel: episodeSubtitle || parts.slice(1).join(' — '),
      };
    }
    return {
      resolvedAnimeTitle: episodeTitle,
      resolvedEpisodeLabel: episodeSubtitle || '',
    };
  }, [animeTitle, episodeSubtitle, episodeTitle]);

  const sources: StreamSource[] = useMemo(() => streamData?.sources || [], [streamData]);
  const activeSource = sources[selectedSourceIndex] || sources[0];
  const activeSourceUrl = activeSource?.url || '';
  const activeSourceType = activeSource?.type || '';
  const refererHeader =
    activeSource?.headers?.Referer ||
    activeSource?.headers?.referer ||
    streamData?.headers?.Referer ||
    streamData?.headers?.referer ||
    '';
  const originHeader =
    activeSource?.headers?.Origin ||
    activeSource?.headers?.origin ||
    streamData?.headers?.Origin ||
    streamData?.headers?.origin ||
    '';
  const subtitles = useMemo(() => streamData?.subtitles || [], [streamData]);
  const activeIntro = skipIntro || streamData?.intro;
  const activeOutro = skipOutro || streamData?.outro;
  const activeRecap = skipRecap || streamData?.recap;
  const isPlayerViewportActive =
    !loading && !streamError && !mediaError && Boolean(activeSourceUrl);

  const flushPlaybackTime = useCallback(
    (markComplete = false, overrideTime?: number, overrideDuration?: number) => {
      const delta = accumulatedWatchSecRef.current;
      const shouldComplete = markComplete && !episodeCompletedRef.current;
      if (delta <= 0 && !shouldComplete) return;

      accumulatedWatchSecRef.current = 0;
      if (shouldComplete) {
        episodeCompletedRef.current = true;
      }

      const v = videoRef.current;
      const curTime = overrideTime ?? v?.currentTime ?? episodeActiveSecsRef.current;
      const durTime = overrideDuration ?? v?.duration ?? 0;
      onPlaybackTimeRef.current?.(delta, curTime, durTime, shouldComplete);
    },
    []
  );

  const emitPlaybackFailure = useCallback(
    (reason: string, sourceUrlOverride?: string, errorType = 'playback-error') => {
      const targetUrl = sourceUrlOverride ?? activeSourceUrl;
      const failureKey = `${episodeKeyRef.current}:${targetUrl}`;
      if (reportedFailureKeyRef.current === failureKey) return;
      reportedFailureKeyRef.current = failureKey;

      const v = videoRef.current;
      const liveTime =
        v && Number.isFinite(v.currentTime) && v.currentTime > 0
          ? v.currentTime
          : liveSnapshotRef.current?.key === effectiveLogicalKey
            ? liveSnapshotRef.current.time
            : initialTimeRef.current || 0;

      setIsBuffering(false);
      isBufferingRef.current = false;

      if (hlsRef.current) {
        try {
          hlsRef.current.destroy();
        } catch {
          // ignore cleanup errors
        }
        hlsRef.current = null;
      }

      if (v) {
        try {
          v.pause();
          v.removeAttribute('src');
          v.load();
        } catch {
          // ignore media cleanup errors
        }
      }

      onPlaybackFailureRef.current?.({
        reason,
        currentTime: liveTime,
        failedServer: activeServerLabel || 'animeworld-india',
        errorType,
      });
    },
    [activeSourceUrl, effectiveLogicalKey, activeServerLabel]
  );

  useEffect(() => {
    const prevLogicalKey = prevLogicalKeyRef.current;
    const isSameLogicalEpisode = Boolean(
      effectiveLogicalKey && prevLogicalKey && prevLogicalKey === effectiveLogicalKey
    );
    const liveSnap = liveSnapshotRef.current;
    const v = videoRef.current;
    const liveTime = v && v.currentTime > 1 ? v.currentTime : liveSnap?.key === effectiveLogicalKey ? liveSnap.time : 0;
    const liveShouldPlay = v ? !v.paused : Boolean(liveSnap?.shouldPlay);

    setSelectedSourceIndex(0);
    setMediaError(null);
    setIsBuffering(false);
    isBufferingRef.current = false;
    hasMediaReadyRef.current = false;
    userPausedRef.current = false;
    reportedFailureKeyRef.current = null;
    setAutoNextCountdown(null);
    setUseDirectFallback(false);
    setHindiAudioWarning(null);
    setAudioTracks([]);
    setSelectedAudioTrackIndex(-1);
    setHlsLevels([]);
    setSelectedHlsLevel(-1);
    networkRetryCountRef.current = 0;
    mediaRetryCountRef.current = 0;
    consecutiveFragErrorRef.current = 0;
    refreshAttemptCountRef.current = 0;
    proxyAuthRetryCountRef.current = 0;
    directAttemptedRef.current = false;
    lastUiTimeUpdateRef.current = -1;
    pendingAutoPlayOnCanPlayRef.current = false;
    stallStateRef.current = createLocalPlaybackStallState(0);

    if (isSameLogicalEpisode && liveTime > 1) {
      hasAppliedInitialSeekRef.current = true;
      resumeStateRef.current = { time: liveTime, shouldPlay: liveShouldPlay };
    } else {
      hasAppliedInitialSeekRef.current = false;
      resumeStateRef.current = null;
      lastSavedVideoTimeRef.current = -10;
      lastSavedWallMsRef.current = 0;
      accumulatedWatchSecRef.current = 0;
      fractionWatchSecRef.current = 0;
      episodeCompletedRef.current = false;
      episodeActiveSecsRef.current = 0;
      liveSnapshotRef.current = null;
      setCurrentTime(0);
      setBufferedTime(0);
      setDuration(0);
      if (!isSameLogicalEpisode) {
        preferredSubtitleLangRef.current = null;
        setSelectedSubtitleIndex(0);
      }
    }

    prevLogicalKeyRef.current = effectiveLogicalKey;

    return () => {
      flushPlaybackTime(false);
      onPlaybackHeartbeatRef.current?.(0, 0, false, {
        status: 'ended',
        sessionWatchedSeconds: episodeActiveSecsRef.current,
      });
    };
  }, [episodeKey, effectiveLogicalKey, flushPlaybackTime, setSelectedSourceIndex, setMediaError]);

  // Preserve subtitle choice across stream reloads, falling back to preferred subtitle language
  useEffect(() => {
    const pref =
      preferredSubtitleLangRef.current ??
      advSettings.content.preferredSubtitleLanguage;
    if (pref === 'off') {
      setSelectedSubtitleIndex(-1);
      return;
    }
    if (pref && subtitles.length > 0) {
      const idx = subtitles.findIndex(
        (s) =>
          s.lang.toLowerCase() === pref ||
          s.label.toLowerCase() === pref ||
          s.lang.toLowerCase().startsWith(pref.slice(0, 2))
      );
      setSelectedSubtitleIndex(idx >= 0 ? idx : 0);
      return;
    }
    setSelectedSubtitleIndex(0);
  }, [subtitles, advSettings.content.preferredSubtitleLanguage]);

  // Apply subtitle track visibility, lossless timing delay, and cue position
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !v.textTracks) return;
    const delay = advSettings.subtitles.delaySeconds;
    const posLineMap: Record<string, number | 'auto'> = {
      bottom: 'auto',
      lower: 82,
      middle: 50,
      top: 10,
    };
    const targetLine = posLineMap[advSettings.subtitles.position] ?? 'auto';

    const applyToTrack = (track: TextTrack) => {
      if (!track.cues) return;
      for (let i = 0; i < track.cues.length; i++) {
        const cue = track.cues[i] as VTTCue;
        if (!cue || typeof cue.startTime !== 'number') continue;
        let orig = origCueTimesRef.current.get(cue);
        if (!orig) {
          orig = { start: cue.startTime, end: cue.endTime };
          origCueTimesRef.current.set(cue, orig);
        }
        const shiftedStart = Math.max(0, orig.start + delay);
        const shiftedEnd = Math.max(shiftedStart + 0.2, orig.end + delay);
        if (Math.abs(cue.startTime - shiftedStart) > 0.01) cue.startTime = shiftedStart;
        if (Math.abs(cue.endTime - shiftedEnd) > 0.01) cue.endTime = shiftedEnd;
        try {
          if (cue.line !== targetLine) cue.line = targetLine;
        } catch {
          // Some engines treat cue.line as read-only for certain cue formats
        }
      }
    };

    const tracks = Array.from(v.textTracks);
    tracks.forEach((track, tIdx) => {
      track.mode = tIdx === selectedSubtitleIndex ? 'showing' : 'disabled';
      applyToTrack(track);
    });

    const handleCueLoad = () => {
      Array.from(v.textTracks).forEach((track, tIdx) => {
        if (tIdx === selectedSubtitleIndex) applyToTrack(track);
      });
    };
    const trackEls = Array.from(v.querySelectorAll('track'));
    trackEls.forEach((el) => el.addEventListener('load', handleCueLoad));
    const timer = window.setTimeout(handleCueLoad, 450);

    return () => {
      trackEls.forEach((el) => el.removeEventListener('load', handleCueLoad));
      window.clearTimeout(timer);
    };
  }, [
    selectedSubtitleIndex,
    subtitles,
    advSettings.subtitles.delaySeconds,
    advSettings.subtitles.position,
  ]);

  // Report real player buffering & video loading diagnostics for Network Intelligence
  useEffect(() => {
    const emitDiagnostics = () => {
      const v = videoRef.current;
      const hls = hlsRef.current;
      const bufferedAheadSec =
        v && v.buffered && v.buffered.length > 0
          ? (() => {
              const cur = v.currentTime || 0;
              for (let i = 0; i < v.buffered.length; i++) {
                if (v.buffered.start(i) <= cur + 0.5 && v.buffered.end(i) >= cur) {
                  return Math.max(0, v.buffered.end(i) - cur);
                }
              }
              return Math.max(0, v.buffered.end(v.buffered.length - 1) - cur);
            })()
          : 0;
      const quality =
        v && typeof v.getVideoPlaybackQuality === 'function'
          ? v.getVideoPlaybackQuality()
          : null;
      const resolution =
        v && v.videoWidth > 0 && v.videoHeight > 0
          ? `${v.videoWidth}×${v.videoHeight}`
          : '—';
      const activeLvl =
        hls && hls.currentLevel >= 0 && hls.levels?.[hls.currentLevel]
          ? hls.levels[hls.currentLevel]
          : null;
      const qualityLabel =
        activeSourceType === 'embed'
          ? 'Embedded Player'
          : activeLvl?.height
            ? `${activeLvl.height}p`
            : hls && hls.autoLevelEnabled
              ? 'Auto'
              : activeSourceType === 'mp4'
                ? 'Direct MP4'
                : '—';
      const bwEstimateMbps =
        hls && Number.isFinite(hls.bandwidthEstimate) && hls.bandwidthEstimate > 0
          ? Math.round((hls.bandwidthEstimate / 1_000_000) * 100) / 100
          : null;

      reportPlayerDiagnostics({
        streamType:
          activeSourceType === 'hls' || activeSourceType === 'mp4' || activeSourceType === 'embed'
            ? activeSourceType
            : 'none',
        qualityLabel,
        resolution,
        bufferedAheadSec: Math.round(bufferedAheadSec * 10) / 10,
        estimatedBandwidthMbps: bwEstimateMbps,
        lastFragLatencyMs: lastFragLatencyRef.current,
        droppedFrames: quality ? quality.droppedVideoFrames : null,
        totalFrames: quality ? quality.totalVideoFrames : null,
        stallCount: stallCountRef.current,
        subtitleTracksCount: subtitles.length,
        updatedAt: Date.now(),
      });
    };

    emitDiagnostics();
    const id = window.setInterval(emitDiagnostics, 2500);
    return () => window.clearInterval(id);
  }, [activeSourceType, subtitles.length]);

  // Configure Media Session API for background playback metadata where supported
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    if (!advSettings.behavior.backgroundPlayback) return;
    try {
      const ms = navigator.mediaSession;
      ms.metadata = new MediaMetadata({
        title: episodeTitle || animeTitle || 'CINEFLIX Playback',
        artist: animeTitle || 'CINEFLIX',
        album: episodeSubtitle || 'Movies • Anime • Series',
        artwork: loadingArtwork
          ? [{ src: loadingArtwork, sizes: '512x512', type: 'image/jpeg' }]
          : [{ src: ASSETS.officialLogo, sizes: '512x512', type: 'image/png' }],
      });
      ms.setActionHandler('play', () => {
        videoRef.current?.play().catch(() => {});
      });
      ms.setActionHandler('pause', () => {
        videoRef.current?.pause();
      });
      ms.setActionHandler('seekbackward', () => {
        if (videoRef.current) videoRef.current.currentTime = Math.max(0, videoRef.current.currentTime - skipStep);
      });
      ms.setActionHandler('seekforward', () => {
        if (videoRef.current) videoRef.current.currentTime += skipStep;
      });
    } catch {
      // Unsupported Media Session environment
    }
  }, [
    advSettings.behavior.backgroundPlayback,
    skipStep,
    animeTitle,
    episodeTitle,
    episodeSubtitle,
    loadingArtwork,
  ]);

  // Confirm before accidentally leaving an active player tab/window
  useEffect(() => {
    if (!advSettings.behavior.confirmBeforeExitPlayer || !isPlaying) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [advSettings.behavior.confirmBeforeExitPlayer, isPlaying]);

  useEffect(() => {
    setAutoNextCountdown(null);
    setUseDirectFallback(false);
    setAllowSandboxedImdbPlay(false);
    setMediaError(null);
    networkRetryCountRef.current = 0;
    mediaRetryCountRef.current = 0;
    consecutiveFragErrorRef.current = 0;
    refreshAttemptCountRef.current = 0;
    proxyAuthRetryCountRef.current = 0;
    directAttemptedRef.current = false;
    lastAutoAppliedAudioKeyRef.current = null;
    reportedFailureKeyRef.current = null;
  }, [streamData, setMediaError]);

  const verifiedImdbPlayUrl = useMemo(
    () => (activeSourceType === 'embed' ? getVerifiedImdbPlayEmbedUrl(activeSourceUrl) : null),
    [activeSourceType, activeSourceUrl]
  );

  const isHostFrameSandboxed = useMemo(
    () => (verifiedImdbPlayUrl ? isAncestorFrameSandboxed() : false),
    [verifiedImdbPlayUrl]
  );

  const showImdbPlayHostSandboxNotice = Boolean(
    verifiedImdbPlayUrl && isHostFrameSandboxed && !allowSandboxedImdbPlay
  );

  useEffect(() => {
    clearIframeTimers();
    if (
      activeSourceType !== 'embed' ||
      !activeSourceUrl ||
      loading ||
      streamError ||
      mediaError ||
      showImdbPlayHostSandboxNotice
    ) {
      iframeLoadedRef.current = false;
      setIframeLoading(false);
      setIframeSlowWarning(false);
      return;
    }
    iframeLoadedRef.current = false;
    setIframeLoading(true);
    setIframeSlowWarning(false);
    iframeSlowTimerRef.current = window.setTimeout(() => {
      if (iframeLoadedRef.current) return;
      setIframeSlowWarning(true);
    }, 12000);
    iframeFailTimerRef.current = window.setTimeout(() => {
      if (iframeLoadedRef.current) return;
      clearIframeTimers();
      setIframeLoading(false);
      if (sources.length > selectedSourceIndex + 1) {
        setSelectedSourceIndex(selectedSourceIndex + 1);
        return;
      }
      setMediaError('Embed stream timed out while loading.');
      emitPlaybackFailure(
        'Embed iframe timed out while loading (18s)',
        activeSourceUrl,
        'playback-init-timeout'
      );
    }, 18000);
    return () => {
      clearIframeTimers();
    };
  }, [
    activeSourceType,
    activeSourceUrl,
    episodeKey,
    loading,
    streamError,
    mediaError,
    showImdbPlayHostSandboxNotice,
    selectedSourceIndex,
    sources.length,
    clearIframeTimers,
    setMediaError,
    setSelectedSourceIndex,
    emitPlaybackFailure,
  ]);

  // Monitor genuine playback initialization timeout for HLS / MP4 without false positives on pause/seek/buffering
  useEffect(() => {
    if (loading || streamError || mediaError || !activeSourceUrl || activeSourceType === 'embed') {
      return;
    }
    hasMediaReadyRef.current = false;
    let accumulatedInitWaitMs = 0;
    let lastCheckMs = Date.now();

    const intervalId = window.setInterval(() => {
      const nowMs = Date.now();
      const deltaMs = Math.max(0, nowMs - lastCheckMs);
      lastCheckMs = nowMs;

      if (hasMediaReadyRef.current) {
        window.clearInterval(intervalId);
        return;
      }
      if (userPausedRef.current || (typeof document !== 'undefined' && document.visibilityState !== 'visible')) {
        return;
      }

      const v = videoRef.current;
      if (v && (v.readyState >= 2 || v.currentTime > 0.25)) {
        hasMediaReadyRef.current = true;
        window.clearInterval(intervalId);
        return;
      }

      accumulatedInitWaitMs += deltaMs;
      if (accumulatedInitWaitMs >= 15000) {
        window.clearInterval(intervalId);
        setIsBuffering(false);
        setMediaError('Video unable to start playback within 15 seconds.');
        emitPlaybackFailure(
          'Video failed to initialize playback within 15 seconds',
          activeSourceUrl,
          'playback-init-timeout'
        );
      }
    }, 1000);

    return () => window.clearInterval(intervalId);
  }, [
    loading,
    streamError,
    mediaError,
    episodeKey,
    activeSourceUrl,
    activeSourceType,
    setMediaError,
    emitPlaybackFailure,
  ]);

  // Monitor active playback progress stalls after media is ready (excludes paused, seeking, and hidden tabs)
  useEffect(() => {
    if (loading || streamError || mediaError || !activeSourceUrl || activeSourceType === 'embed') {
      stallStateRef.current = createLocalPlaybackStallState(0);
      return;
    }

    stallStateRef.current = createLocalPlaybackStallState(videoRef.current?.currentTime || 0);
    let lastCheckMs = Date.now();

    const intervalId = window.setInterval(() => {
      const nowMs = Date.now();
      const deltaMs = Math.max(0, nowMs - lastCheckMs);
      lastCheckMs = nowMs;

      const v = videoRef.current;
      if (!v) return;

      const { nextState, action } = evaluateLocalPlaybackStall(stallStateRef.current, {
        currentTime: v.currentTime || 0,
        deltaMs,
        hasMediaReady: hasMediaReadyRef.current,
        isVideoPaused: v.paused,
        isUserPaused: userPausedRef.current,
        isEnded: v.ended,
        isSeeking: v.seeking,
        isTabVisible: typeof document === 'undefined' || document.visibilityState === 'visible',
      });
      stallStateRef.current = nextState;

      if (action === 'nudge' && hlsRef.current) {
        try {
          hlsRef.current.startLoad();
        } catch {
          // ignore recovery nudge errors
        }
      } else if (action === 'fail') {
        window.clearInterval(intervalId);
        setIsBuffering(false);
        const stallMsg = 'Playback stalled with no progress for 8 seconds.';
        setMediaError(stallMsg);
        emitPlaybackFailure(stallMsg, activeSourceUrl, 'playback-progress-stall');
      }
    }, 1000);

    return () => window.clearInterval(intervalId);
  }, [
    loading,
    streamError,
    mediaError,
    episodeKey,
    activeSourceUrl,
    activeSourceType,
    setMediaError,
    emitPlaybackFailure,
  ]);

  useEffect(() => {
    playbackRateRef.current = playbackRate;
    if (videoRef.current) {
      videoRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  // Measure real active playback time (immune to refreshes, paused/buffering videos, or hidden background tabs)
  useEffect(() => {
    if (loading || streamError || mediaError || !activeSourceUrl) return;

    let lastTickMs = Date.now();
    let lastEmbedProgressFlushSec = 0;

    const tick = () => {
      const nowMs = Date.now();
      const rawElapsedSec = Math.min(2.5, Math.max(0, (nowMs - lastTickMs) / 1000));
      lastTickMs = nowMs;

      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
        return;
      }

      if (activeSourceType === 'embed') {
        if (iframeLoading) return;
        fractionWatchSecRef.current += rawElapsedSec;
        const wholeSecs = Math.floor(fractionWatchSecRef.current);
        if (wholeSecs >= 1) {
          fractionWatchSecRef.current -= wholeSecs;
          accumulatedWatchSecRef.current += wholeSecs;
          episodeActiveSecsRef.current += wholeSecs;
        }

        // For external embed players without video DOM access, count completion after 12 real watched mins
        const shouldCompleteEmbed =
          !episodeCompletedRef.current && episodeActiveSecsRef.current >= 12 * 60;
        if (shouldCompleteEmbed || accumulatedWatchSecRef.current >= 15) {
          flushPlaybackTime(shouldCompleteEmbed, episodeActiveSecsRef.current, 0);
        }
        if (episodeActiveSecsRef.current - lastEmbedProgressFlushSec >= 15) {
          lastEmbedProgressFlushSec = episodeActiveSecsRef.current;
          onProgressRef.current?.(episodeActiveSecsRef.current, 0);
        }
        onPlaybackHeartbeatRef.current?.(episodeActiveSecsRef.current, 0, true, {
          status: 'playing',
          sessionWatchedSeconds: episodeActiveSecsRef.current,
        });
        return;
      }

      const v = videoRef.current;
      if (!v || v.paused || v.ended || isBufferingRef.current || v.readyState < 2) {
        return;
      }

      fractionWatchSecRef.current += rawElapsedSec;
      const wholeSecs = Math.floor(fractionWatchSecRef.current);
      if (wholeSecs >= 1) {
        fractionWatchSecRef.current -= wholeSecs;
        accumulatedWatchSecRef.current += wholeSecs;
        episodeActiveSecsRef.current += wholeSecs;
      }

      const dur = v.duration || 0;
      const reachedEndThreshold =
        !episodeCompletedRef.current &&
        dur > 60 &&
        v.currentTime / dur >= 0.85 &&
        episodeActiveSecsRef.current >= 20;

      if (reachedEndThreshold || accumulatedWatchSecRef.current >= 15) {
        flushPlaybackTime(reachedEndThreshold, v.currentTime, dur);
      }

      onPlaybackHeartbeatRef.current?.(v.currentTime, dur, true, {
        status: 'playing',
        sessionWatchedSeconds: episodeActiveSecsRef.current,
      });
    };

    const intervalId = window.setInterval(tick, 1000);

    const handleSafeFlushOnHideOrExit = (isExiting: boolean) => {
      const v = videoRef.current;
      if (v && v.currentTime > 0) {
        onProgressRef.current?.(v.currentTime, v.duration || 0);
      }
      flushPlaybackTime(false);
      onPlaybackHeartbeatRef.current?.(
        v?.currentTime || episodeActiveSecsRef.current,
        v?.duration || 0,
        false,
        {
          status: isExiting ? 'ended' : 'paused',
          sessionWatchedSeconds: episodeActiveSecsRef.current,
        }
      );
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        handleSafeFlushOnHideOrExit(false);
      } else {
        lastTickMs = Date.now();
      }
    };

    const handlePageHide = () => {
      handleSafeFlushOnHideOrExit(true);
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('beforeunload', handlePageHide);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('beforeunload', handlePageHide);
      window.removeEventListener('pagehide', handlePageHide);
      flushPlaybackTime(false);
      onPlaybackHeartbeatRef.current?.(0, 0, false, {
        status: 'ended',
        sessionWatchedSeconds: episodeActiveSecsRef.current,
      });
    };
  }, [
    loading,
    streamError,
    mediaError,
    activeSourceUrl,
    activeSourceType,
    iframeLoading,
    flushPlaybackTime,
  ]);

  const triggerSignedRefresh = useCallback(async (): Promise<boolean> => {
    if (!onRefreshStreamRef.current || refreshAttemptCountRef.current >= 1) {
      return false;
    }
    refreshAttemptCountRef.current += 1;
    const video = videoRef.current;
    if (video) {
      resumeStateRef.current = {
        time: video.currentTime || 0,
        shouldPlay: !video.paused,
      };
    }
    return onRefreshStreamRef.current();
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!isPlayerViewportActive || !video || !activeSourceUrl || activeSourceType === 'embed') {
      return;
    }

    let cancelled = false;

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    const initializePlayback = async () => {
      if (isSignedUrlNearExpiry(activeSourceUrl)) {
        const refreshed = await triggerSignedRefresh();
        if (refreshed || cancelled) return;
      }

      const referer = refererHeader || 'none';
      const originQuery = originHeader ? `&origin=${encodeURIComponent(originHeader)}` : '';
      const resolvedDirectUrl = resolveApiUrl(activeSourceUrl);
      const isAlreadyProxied = resolvedDirectUrl.includes('/api/anime/proxy');
      const shouldUseProxy =
        !useDirectFallback &&
        !isAlreadyProxied &&
        resolvedDirectUrl.startsWith('http');
      const playbackUrl = shouldUseProxy
        ? resolveApiUrl(
            `/api/anime/proxy?url=${encodeURIComponent(resolvedDirectUrl)}&referer=${encodeURIComponent(referer)}${originQuery}`
          )
        : resolvedDirectUrl;

      const needsProxyAuth = shouldUseProxy || isAlreadyProxied || isBackendApiUrl(playbackUrl);
      const bearerToken = needsProxyAuth ? await getFreshFirebaseIdToken(false) : null;
      latestBearerTokenRef.current = bearerToken;
      let playbackProxyOrigin = '';
      try {
        playbackProxyOrigin = new URL(playbackUrl, window.location.origin).origin;
      } catch {
        playbackProxyOrigin = '';
      }
      if (cancelled) return;

      if (needsProxyAuth && bearerToken) {
        try {
          await fetch(resolveApiUrl('/api/anime/stream-session'), {
            method: 'POST',
            credentials: 'include',
            headers: {
              Authorization: `Bearer ${bearerToken}`,
              Accept: 'application/json',
            },
          });
        } catch {
          // Best-effort cookie fallback for Safari native HLS / MP4 playback
        }
        if (cancelled) return;
      }

      const handleLoadedMetadata = () => {
        if (cancelled) return;
        const resume = resumeStateRef.current;
        if (resume) {
          resumeStateRef.current = null;
          if (resume.time > 0 && (!video.duration || resume.time < video.duration - 2)) {
            video.currentTime = resume.time;
          }
          if (resume.shouldPlay) {
            pendingAutoPlayOnCanPlayRef.current = true;
            video.play().catch(() => {});
          }
        } else if (!hasAppliedInitialSeekRef.current) {
          hasAppliedInitialSeekRef.current = true;
          const startAt = initialTimeRef.current;
          if (startAt > 5 && video.duration && startAt < video.duration - 15) {
            video.currentTime = startAt;
          }
        }
        video.playbackRate = playbackRateRef.current;
        setDuration(video.duration || 0);
        setIsBuffering(false);
      };

      video.addEventListener('loadedmetadata', handleLoadedMetadata);

      const findMatchingAudioTrack = (
        tracks: Array<{ lang?: string; name?: string }>,
        mode?: 'sub' | 'dub' | 'hindi'
      ): number => {
        if (!mode || tracks.length === 0) return -1;
        return tracks.findIndex((t) => {
          const lang = (t.lang || '').toLowerCase();
          const name = (t.name || '').toLowerCase();
          if (mode === 'hindi') {
            return lang.startsWith('hi') || name.includes('hindi') || name.includes('hin');
          }
          if (mode === 'dub') {
            return lang.startsWith('en') || name.includes('english') || name.includes('eng');
          }
          return lang.startsWith('ja') || lang.startsWith('jp') || name.includes('japanese') || name.includes('jpn');
        });
      };

      if (activeSourceType === 'hls') {
        if (Hls.isSupported()) {
          const isNativeWebView = isNativeCapacitorRuntime();
          const isAuthorizedProxyRequest = (reqUrl: string): boolean => {
            if (isBackendApiUrl(reqUrl)) return true;
            if (playbackProxyOrigin && reqUrl.startsWith(`${playbackProxyOrigin}/api/anime/proxy`)) {
              return true;
            }
            return reqUrl.includes('/api/anime/proxy');
          };
          const netSnap = readNetworkConnectionSnapshot();
          const netSettings = getAdvancedSettings().network;
          const isDataSaver = Boolean(netSettings.dataSaverMode || netSnap.saveData);
          const isConstrained =
            isDataSaver ||
            netSnap.effectiveType === 'slow-2g' ||
            netSnap.effectiveType === '2g' ||
            netSnap.effectiveType === '3g';
          const labsSettings = getAdvancedSettings().labs;
          const hls = new Hls({
            enableWorker: !isNativeWebView,
            lowLatencyMode: Boolean(labsSettings.playerLowLatency),
            startFragPrefetch: !isDataSaver,
            capLevelToPlayerSize: netSettings.autoOptimizeNetwork || isDataSaver,
            startLevel: isDataSaver ? 0 : -1,
            backBufferLength: isDataSaver ? 10 : isNativeWebView ? 15 : 25,
            maxBufferLength: labsSettings.playerLowLatency ? 12 : isConstrained ? 15 : isNativeWebView ? 20 : 30,
            maxMaxBufferLength: isDataSaver ? 20 : labsSettings.playerLowLatency ? 24 : isNativeWebView ? 40 : 60,
            maxBufferHole: 0.5,
            nudgeMaxRetry: 5,
            manifestLoadingTimeOut: 10000,
            manifestLoadingMaxRetry: 2,
            levelLoadingTimeOut: 10000,
            levelLoadingMaxRetry: 2,
            fragLoadingTimeOut: 12000,
            fragLoadingMaxRetry: 2,
            xhrSetup: (xhr, reqUrl) => {
              const tokenToUse = latestBearerTokenRef.current || bearerToken;
              if (tokenToUse && isAuthorizedProxyRequest(reqUrl)) {
                xhr.withCredentials = true;
                xhr.setRequestHeader('Authorization', `Bearer ${tokenToUse}`);
              }
            },
          });
          hlsRef.current = hls;
          hls.loadSource(playbackUrl);
          hls.attachMedia(video);
          hls.on(Hls.Events.MANIFEST_PARSED, (_, data) => {
            if (cancelled) return;
            const rawLevels = data.levels || hls.levels || [];
            const seenHeights = new Set<number>();
            const parsedLevels: Array<{ index: number; height: number; label: string }> = [];
            rawLevels.forEach((lvl, idx) => {
              const h = typeof lvl.height === 'number' && lvl.height > 0 ? lvl.height : 0;
              if (h > 0 && !seenHeights.has(h)) {
                seenHeights.add(h);
                parsedLevels.push({ index: idx, height: h, label: `${h}p` });
              }
            });
            parsedLevels.sort((a, b) => b.height - a.height);
            setHlsLevels(parsedLevels);

            const prefQ = preferredQualityRef.current;
            if (parsedLevels.length > 1 && prefQ && prefQ !== 'auto') {
              const targetHeight = Number.parseInt(prefQ, 10);
              if (Number.isFinite(targetHeight)) {
                const exact = parsedLevels.find((l) => l.height === targetHeight);
                const closestUnder = parsedLevels.find((l) => l.height <= targetHeight);
                const chosen = exact || closestUnder || parsedLevels[parsedLevels.length - 1];
                if (chosen) {
                  hls.currentLevel = chosen.index;
                  setSelectedHlsLevel(chosen.index);
                  return;
                }
              }
            }
            if (parsedLevels.length > 1 && (netSettings.dataSaverMode || netSettings.autoOptimizeNetwork)) {
              const recLabel = getRecommendedQualityForConnection(
                netSnap.downlinkMbps,
                netSnap.effectiveType,
                isDataSaver
              );
              const recHeight =
                recLabel === 'auto' ? 0 : Number.parseInt(recLabel, 10);
              if (recHeight > 0 && isDataSaver) {
                const capLevel =
                  parsedLevels.find((l) => l.height <= recHeight) ||
                  parsedLevels[parsedLevels.length - 1];
                if (capLevel) {
                  hls.autoLevelCapping = capLevel.index;
                }
              }
            }
            hls.currentLevel = -1;
            setSelectedHlsLevel(-1);
          });
          hls.on(Hls.Events.FRAG_LOADED, (_, data) => {
            const stats = (data as { frag?: { stats?: { loading?: { start?: number; end?: number } } } })?.frag?.stats;
            const start = stats?.loading?.start;
            const end = stats?.loading?.end;
            if (typeof start === 'number' && typeof end === 'number' && end >= start) {
              lastFragLatencyRef.current = Math.round(end - start);
            }
          });
          hls.on(Hls.Events.FRAG_BUFFERED, () => {
            consecutiveFragErrorRef.current = 0;
          });
          hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, (_, data) => {
            const tracks = data.audioTracks || [];
            setAudioTracks(
              tracks.map((t, idx) => ({
                id: idx,
                name: t.name || `Audio ${idx + 1}`,
                lang: t.lang || 'unknown',
              }))
            );

            if (tracks.length > 0) {
              const matchedIdx = findMatchingAudioTrack(tracks, audioModeRef.current);
              if (matchedIdx >= 0) {
                hls.audioTrack = matchedIdx;
                setSelectedAudioTrackIndex(matchedIdx);
                setHindiAudioWarning(null);
              } else if (audioModeRef.current === 'hindi') {
                setHindiAudioWarning('Hindi audio track not found in stream. Playing default audio.');
                setSelectedAudioTrackIndex(hls.audioTrack >= 0 ? hls.audioTrack : 0);
              } else {
                setHindiAudioWarning(null);
                setSelectedAudioTrackIndex(hls.audioTrack >= 0 ? hls.audioTrack : 0);
              }
            }
          });
          hls.on(Hls.Events.ERROR, async (_, data) => {
            if (cancelled) return;

            if (!data.fatal) {
              const isLoadError =
                data.details === Hls.ErrorDetails.FRAG_LOAD_ERROR ||
                data.details === Hls.ErrorDetails.FRAG_LOAD_TIMEOUT ||
                data.details === Hls.ErrorDetails.MANIFEST_LOAD_ERROR ||
                data.details === Hls.ErrorDetails.MANIFEST_LOAD_TIMEOUT ||
                data.details === Hls.ErrorDetails.LEVEL_LOAD_ERROR ||
                data.details === Hls.ErrorDetails.LEVEL_LOAD_TIMEOUT;
              if (isLoadError) {
                consecutiveFragErrorRef.current += 1;
                if (consecutiveFragErrorRef.current >= 3) {
                  setIsBuffering(false);
                  const msg = `Repeated segment loading failures (${data.details}).`;
                  setMediaError(msg);
                  emitPlaybackFailure(msg, activeSourceUrl, 'hls-repeated-segment-failure');
                }
              }
              return;
            }

            const httpCode = data.response?.code;
            const isHardUnrecoverableManifest =
              httpCode === 404 ||
              httpCode === 400 ||
              data.details === Hls.ErrorDetails.MANIFEST_PARSING_ERROR ||
              data.details === Hls.ErrorDetails.MANIFEST_INCOMPATIBLE_CODECS_ERROR;

            const failedUrl = data.url || '';
            if (
              httpCode === 401 &&
              proxyAuthRetryCountRef.current < 1 &&
              isAuthorizedProxyRequest(failedUrl || playbackUrl)
            ) {
              proxyAuthRetryCountRef.current += 1;
              const freshToken = await getFreshFirebaseIdToken(true);
              if (freshToken && !cancelled && hlsRef.current === hls) {
                latestBearerTokenRef.current = freshToken;
                hls.startLoad();
                return;
              }
            }

            if (
              data.type === Hls.ErrorTypes.NETWORK_ERROR &&
              (httpCode === 401 || httpCode === 403 || httpCode === 410)
            ) {
              const refreshed = await triggerSignedRefresh();
              if (refreshed) return;
            }

            if (
              !isHardUnrecoverableManifest &&
              data.type === Hls.ErrorTypes.NETWORK_ERROR &&
              networkRetryCountRef.current < 1
            ) {
              networkRetryCountRef.current += 1;
              window.setTimeout(() => {
                if (!cancelled && hlsRef.current === hls) {
                  hls.startLoad();
                }
              }, 400);
              return;
            }

            if (data.type === Hls.ErrorTypes.MEDIA_ERROR && mediaRetryCountRef.current < 2) {
              mediaRetryCountRef.current += 1;
              if (mediaRetryCountRef.current === 2) {
                hls.swapAudioCodec();
              }
              hls.recoverMediaError();
              return;
            }

            if (
              !isHardUnrecoverableManifest &&
              !directAttemptedRef.current &&
              !useDirectFallback &&
              !isAlreadyProxied &&
              activeSourceUrl.startsWith('http') &&
              !refererHeader &&
              (httpCode === 403 || httpCode === 0 || !httpCode)
            ) {
              directAttemptedRef.current = true;
              resumeStateRef.current = {
                time: video.currentTime || 0,
                shouldPlay: !video.paused,
              };
              setUseDirectFallback(true);
              return;
            }

            if (sources.length > selectedSourceIndex + 1) {
              setSelectedSourceIndex(selectedSourceIndex + 1);
              return;
            }

            setIsBuffering(false);
            const fatalMsg = `HLS playback failed (${data.details}${httpCode ? `, HTTP ${httpCode}` : ''}). Tap Retry or try another audio language.`;
            const errorType =
              data.type === Hls.ErrorTypes.MEDIA_ERROR
                ? 'hls-fatal-media'
                : data.details?.toLowerCase().includes('manifest')
                  ? 'hls-manifest-failure'
                  : 'hls-fatal-network';
            setMediaError(fatalMsg);
            emitPlaybackFailure(
              `HLS fatal error: ${data.details}${httpCode ? ` (HTTP ${httpCode})` : ''}`,
              activeSourceUrl,
              errorType
            );
          });
        } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
          video.src = playbackUrl;
        } else {
          const unsupportedMsg = 'HLS streaming is not supported in this browser.';
          setMediaError(unsupportedMsg);
          emitPlaybackFailure(unsupportedMsg, activeSourceUrl, 'hls-unsupported');
        }
      } else {
        video.src = playbackUrl;
      }

      return () => {
        video.removeEventListener('loadedmetadata', handleLoadedMetadata);
      };
    };

    let removeListener: (() => void) | undefined;
    initializePlayback().then((cleanup) => {
      if (cancelled) {
        cleanup?.();
      } else {
        removeListener = cleanup;
      }
    });

    return () => {
      cancelled = true;
      removeListener?.();
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      setHlsLevels([]);
      setSelectedHlsLevel(-1);
      if (video) {
        try {
          video.pause();
          video.removeAttribute('src');
          video.load();
        } catch {
          // ignore media cleanup errors
        }
      }
    };
  }, [
    isPlayerViewportActive,
    episodeKey,
    activeSourceUrl,
    activeSourceType,
    refererHeader,
    useDirectFallback,
    triggerSignedRefresh,
    selectedSourceIndex,
    sources,
    setMediaError,
    setSelectedSourceIndex,
    emitPlaybackFailure,
  ]);

  // Switch embedded HLS audio tracks without tearing down and reloading the HLS instance
  useEffect(() => {
    const hls = hlsRef.current;
    if (!hls || audioTracks.length === 0) return;
    const autoAudioKey = `${episodeKey || ''}:${audioMode || ''}`;
    if (lastAutoAppliedAudioKeyRef.current === autoAudioKey) {
      return;
    }
    lastAutoAppliedAudioKeyRef.current = autoAudioKey;
    const matchedIdx = audioTracks.findIndex((t) => {
      const lang = (t.lang || '').toLowerCase();
      const name = (t.name || '').toLowerCase();
      if (audioMode === 'hindi') {
        return lang.startsWith('hi') || name.includes('hindi') || name.includes('hin');
      }
      if (audioMode === 'dub') {
        return lang.startsWith('en') || name.includes('english') || name.includes('eng');
      }
      if (audioMode === 'sub') {
        return lang.startsWith('ja') || lang.startsWith('jp') || name.includes('japanese') || name.includes('jpn');
      }
      return false;
    });
    if (matchedIdx >= 0) {
      hls.audioTrack = matchedIdx;
      setSelectedAudioTrackIndex(matchedIdx);
      setHindiAudioWarning(null);
    } else if (audioMode === 'hindi') {
      setHindiAudioWarning('Hindi audio track not found in stream. Playing default audio.');
    } else {
      setHindiAudioWarning(null);
    }
  }, [episodeKey, audioMode, audioTracks]);

  useEffect(() => {
    if (autoNextCountdown === null) return;
    if (autoNextCountdown <= 0) {
      setAutoNextCountdown(null);
      onNextEpisode?.();
      return;
    }
    const timer = window.setTimeout(() => {
      setAutoNextCountdown((c) => (c !== null ? c - 1 : null));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [autoNextCountdown, onNextEpisode]);

  const clearNormalHideTimer = useCallback(() => {
    if (normalHideTimerRef.current !== null) {
      window.clearTimeout(normalHideTimerRef.current);
      normalHideTimerRef.current = null;
    }
  }, []);

  const revealNormalControls = useCallback(
    (keepOpen = false) => {
      setNormalControlsVisible(true);
      clearNormalHideTimer();
      const video = videoRef.current;
      if (!keepOpen && video && !video.paused && !video.ended) {
        normalHideTimerRef.current = window.setTimeout(() => {
          setNormalControlsVisible(false);
          normalHideTimerRef.current = null;
        }, 3000);
      }
    },
    [clearNormalHideTimer]
  );

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    setPlayPulseKey((k) => k + 1);
    if (video.paused) {
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  }, []);

  const clearHideControlsTimer = useCallback(() => {
    if (hideControlsTimerRef.current !== null) {
      window.clearTimeout(hideControlsTimerRef.current);
      hideControlsTimerRef.current = null;
    }
  }, []);

  const revealFullscreenControls = useCallback(() => {
    setFullscreenControlsVisible(true);
    clearHideControlsTimer();
    hideControlsTimerRef.current = window.setTimeout(() => {
      setFullscreenControlsVisible(false);
      hideControlsTimerRef.current = null;
    }, 3000);
  }, [clearHideControlsTimer]);

  const seekBySeconds = useCallback(
    (delta: number) => {
      const video = videoRef.current;
      if (!video) return;
      const maxDur = video.duration || duration || 0;
      const nextTime =
        maxDur > 0
          ? Math.max(0, Math.min(maxDur, video.currentTime + delta))
          : Math.max(0, video.currentTime + delta);
      video.currentTime = nextTime;
      setCurrentTime(nextTime);
      setSeekFlash((prev) => ({
        direction: delta < 0 ? 'back' : 'forward',
        amount: Math.abs(delta),
        key: (prev?.key || 0) + 1,
      }));
      if (seekFlashTimerRef.current !== null) {
        window.clearTimeout(seekFlashTimerRef.current);
      }
      seekFlashTimerRef.current = window.setTimeout(() => {
        setSeekFlash(null);
        seekFlashTimerRef.current = null;
      }, 560);
      if (effectiveFullscreen) {
        revealFullscreenControls();
      } else {
        revealNormalControls();
      }
    },
    [duration, effectiveFullscreen, revealFullscreenControls, revealNormalControls]
  );

  useEffect(() => {
    if (effectiveFullscreen) {
      clearNormalHideTimer();
      return;
    }
    setNormalControlsVisible(true);
    clearNormalHideTimer();
    if (isPlaying) {
      normalHideTimerRef.current = window.setTimeout(() => {
        setNormalControlsVisible(false);
        normalHideTimerRef.current = null;
      }, 3000);
    }
    return () => clearNormalHideTimer();
  }, [isPlaying, effectiveFullscreen, clearNormalHideTimer]);

  const exitFullscreenMode = useCallback(async () => {
    clearHideControlsTimer();
    setFullscreenControlsVisible(false);
    setCssFullscreen(false);

    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      } else if (doc.webkitFullscreenElement && doc.webkitExitFullscreen) {
        await doc.webkitExitFullscreen();
      }
    } catch {
      // ignore exit errors
    }
    await exitNativeAndroidImmersive();
  }, [clearHideControlsTimer]);

  const toggleFullscreen = useCallback(async () => {
    const el = containerRef.current as
      | (HTMLDivElement & { webkitRequestFullscreen?: () => Promise<void> | void })
      | null;
    if (!el) return;
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
    };

    const currentlyFullscreen = Boolean(
      document.fullscreenElement || doc.webkitFullscreenElement || cssFullscreen
    );

    if (!currentlyFullscreen) {
      clearHideControlsTimer();
      setFullscreenControlsVisible(false);

      let nativeEntered = false;
      try {
        if (el.requestFullscreen) {
          await el.requestFullscreen();
          nativeEntered = Boolean(document.fullscreenElement || doc.webkitFullscreenElement);
        } else if (el.webkitRequestFullscreen) {
          await el.webkitRequestFullscreen();
          nativeEntered = Boolean(document.fullscreenElement || doc.webkitFullscreenElement);
        }
      } catch {
        nativeEntered = false;
      }

      if (!nativeEntered) {
        setCssFullscreen(true);
      }
      await enterNativeAndroidImmersive();
    } else {
      await exitFullscreenMode();
    }
  }, [cssFullscreen, clearHideControlsTimer, exitFullscreenMode]);

  useEffect(() => {
    if (effectiveFullscreen && !reportedFullscreenRef.current) {
      reportedFullscreenRef.current = true;
      notifyAppFullscreen(true);
    } else if (!effectiveFullscreen && reportedFullscreenRef.current) {
      reportedFullscreenRef.current = false;
      notifyAppFullscreen(false);
    }
  }, [effectiveFullscreen]);

  useEffect(() => {
    return () => {
      clearHideControlsTimer();
      clearNormalHideTimer();
      if (seekFlashTimerRef.current !== null) {
        window.clearTimeout(seekFlashTimerRef.current);
      }
      if (reportedFullscreenRef.current) {
        reportedFullscreenRef.current = false;
        notifyAppFullscreen(false);
        void exitNativeAndroidImmersive();
      }
    };
  }, [clearHideControlsTimer, clearNormalHideTimer]);

  useEffect(() => {
    return subscribeNativeExitFullscreen(() => {
      if (effectiveFullscreen) {
        void exitFullscreenMode();
      }
    });
  }, [effectiveFullscreen, exitFullscreenMode]);

  useEffect(() => {
    const doc = document as Document & { webkitFullscreenElement?: Element | null };
    const onFsChange = () => {
      const active = Boolean(document.fullscreenElement || doc.webkitFullscreenElement);
      setIsFullscreen(active);
      if (!active) {
        clearHideControlsTimer();
        setFullscreenControlsVisible(false);
        setCssFullscreen(false);
        void exitNativeAndroidImmersive();
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
    };
  }, [clearHideControlsTimer]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;

      const video = videoRef.current;
      switch (e.key.toLowerCase()) {
        case 'escape':
          if (effectiveFullscreen) {
            e.preventDefault();
            void exitFullscreenMode();
          }
          break;
        case ' ':
        case 'k':
          if (video) {
            e.preventDefault();
            togglePlay();
            if (effectiveFullscreen) revealFullscreenControls();
          }
          break;
        case 'f':
          e.preventDefault();
          void toggleFullscreen();
          break;
        case 'm':
          if (video) {
            e.preventDefault();
            video.muted = !video.muted;
            setIsMuted(video.muted);
          }
          break;
        case 'arrowright':
          if (video) {
            e.preventDefault();
            seekBySeconds(skipStep);
          }
          break;
        case 'arrowleft':
          if (video) {
            e.preventDefault();
            seekBySeconds(-skipStep);
          }
          break;
        case 'n':
          if (hasNextEpisode && onNextEpisode) {
            e.preventDefault();
            onNextEpisode();
          }
          break;
        case 'p':
          if (onPreviousEpisode) {
            e.preventDefault();
            onPreviousEpisode();
          }
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    togglePlay,
    toggleFullscreen,
    exitFullscreenMode,
    revealFullscreenControls,
    seekBySeconds,
    skipStep,
    effectiveFullscreen,
    hasNextEpisode,
    onNextEpisode,
    onPreviousEpisode,
  ]);

  const flushProgress = useCallback((time: number, dur: number) => {
    if (!onProgressRef.current) return;
    lastSavedVideoTimeRef.current = time;
    lastSavedWallMsRef.current = Date.now();
    onProgressRef.current(time, dur);
  }, []);

  const handleTimeUpdate = () => {
    const video = videoRef.current;
    if (!video) return;
    const nowTime = video.currentTime;
    const totalDur = video.duration || 0;
    const nowMs = Date.now();

    if (!video.paused && isBufferingRef.current) {
      isBufferingRef.current = false;
      setIsBuffering(false);
    }

    if (effectiveLogicalKey && nowTime > 1) {
      liveSnapshotRef.current = {
        key: effectiveLogicalKey,
        time: nowTime,
        shouldPlay: !video.paused,
      };
    }

    if (
      lastUiTimeUpdateRef.current < 0 ||
      Math.abs(nowTime - lastUiTimeUpdateRef.current) >= 0.45 ||
      (totalDur > 0 && nowTime >= totalDur - 0.5)
    ) {
      lastUiTimeUpdateRef.current = nowTime;
      setCurrentTime(nowTime);
      setDuration(totalDur);

      let maxBuf = 0;
      if (video.buffered && video.buffered.length > 0) {
        for (let i = 0; i < video.buffered.length; i += 1) {
          if (video.buffered.start(i) <= nowTime + 1 && video.buffered.end(i) > maxBuf) {
            maxBuf = video.buffered.end(i);
          }
        }
      }
      setBufferedTime(maxBuf);
    }

    if (
      nowTime > 0 &&
      Math.abs(nowTime - lastSavedVideoTimeRef.current) >= 5 &&
      nowMs - lastSavedWallMsRef.current >= 4500
    ) {
      flushProgress(nowTime, totalDur);
    }
  };

  const progressRatio = duration > 0 ? Math.max(0, Math.min(1, currentTime / duration)) : 0;
  const bufferedRatio = duration > 0 ? Math.max(progressRatio, Math.min(1, bufferedTime / duration)) : 0;

  const isIntroVisible =
    Boolean(activeIntro && currentTime >= activeIntro.start && currentTime < activeIntro.end);
  const isOutroVisible =
    Boolean(activeOutro && currentTime >= activeOutro.start && currentTime < activeOutro.end);
  const isRecapVisible =
    Boolean(activeRecap && currentTime >= activeRecap.start && currentTime < activeRecap.end);

  const showFloatingNextEpisode =
    Boolean(hasNextEpisode && onNextEpisode) &&
    autoNextCountdown === null &&
    ((duration > 45 && duration - currentTime <= 35 && currentTime > 10) || isOutroVisible);

  const showNormalHud =
    !effectiveFullscreen && (normalControlsVisible || !isPlaying || isBuffering);

  const renderNeonSeekbar = (options?: { inFullscreen?: boolean }) => {
    const inFullscreen = Boolean(options?.inFullscreen);
    return (
      <div className="group/seek relative flex h-7 w-full items-center">
        <div
          className={`relative w-full overflow-hidden rounded-full bg-white/15 ${
            inFullscreen ? 'h-1.5 group-hover/seek:h-2' : 'h-1.5 group-hover/seek:h-2'
          } transition-[height] duration-150`}
        >
          <div
            className="pointer-events-none absolute inset-y-0 left-0 w-full bg-white/25"
            style={{
              transform: `scaleX(${bufferedRatio})`,
              transformOrigin: 'left center',
            }}
          />
          <div
            className="kuro-player-seekbar-fill pointer-events-none absolute inset-y-0 left-0 w-full"
            style={{
              transform: `scaleX(${progressRatio})`,
              transformOrigin: 'left center',
            }}
          />
        </div>
        <div
          aria-hidden="true"
          className={`kuro-player-seekbar-thumb pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 rounded-full transition-transform duration-150 ${
            inFullscreen ? 'h-4 w-4' : 'h-3.5 w-3.5 group-hover/seek:scale-110'
          }`}
          style={{ left: `${progressRatio * 100}%` }}
        />
        <input
          type="range"
          min={0}
          max={duration || 100}
          step={0.1}
          value={currentTime}
          onPointerDown={() => {
            if (inFullscreen) {
              revealFullscreenControls();
            } else {
              revealNormalControls(true);
            }
          }}
          onTouchStart={() => {
            if (inFullscreen) {
              revealFullscreenControls();
            } else {
              revealNormalControls(true);
            }
          }}
          onChange={(e) => {
            const nextTime = Number(e.target.value);
            if (videoRef.current) videoRef.current.currentTime = nextTime;
            setCurrentTime(nextTime);
            if (inFullscreen) {
              revealFullscreenControls();
            } else {
              revealNormalControls();
            }
          }}
          aria-label="Seek video progress"
          className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
        />
      </div>
    );
  };

  return (
    <div
      ref={containerRef}
      className={`kuro-player-shell overflow-hidden ${
        cssFullscreen
          ? 'fixed inset-0 z-[9999] flex h-[100dvh] w-[100vw] flex-col justify-center rounded-none border-0 bg-black'
          : isFullscreen
            ? 'relative flex h-full w-full flex-col justify-center rounded-none border-0 bg-black'
            : 'relative rounded-none border-y border-white/[0.12] sm:rounded-[28px] sm:border'
      }`}
    >
      <div
        onMouseMove={() => {
          if (!effectiveFullscreen && activeSource?.type !== 'embed') {
            revealNormalControls();
          }
        }}
        onMouseLeave={() => {
          if (!effectiveFullscreen && isPlaying) {
            clearNormalHideTimer();
            setNormalControlsVisible(false);
          }
        }}
        className={`relative flex w-full items-center justify-center bg-black ${
          effectiveFullscreen
            ? 'h-full w-full flex-1 min-h-0'
            : 'aspect-video [@media(max-height:540px)]:max-h-[calc(100dvh-7.5rem)]'
        }`}
      >
        {loading ? (
          <DynamicLoadingScreen
            mode="embedded"
            backgroundImage={loadingArtwork}
            message={loadingMessage || 'Connecting to CINEFLIX stream...'}
            subMessage={episodeTitle}
          />
        ) : streamError || mediaError ? (
          <div className="flex h-full w-full flex-col items-center justify-center overflow-y-auto bg-[radial-gradient(circle_at_50%_20%,rgba(220,38,38,0.16),rgba(0,0,0,0.97)_68%,#000000_100%)] p-4 sm:p-6 text-center">
            <div className="flex w-full max-w-lg flex-col items-center rounded-[28px] border border-red-500/25 bg-black/85 p-5 sm:p-6 shadow-[0_24px_60px_-16px_rgba(0,0,0,0.95),0_0_32px_-16px_rgba(239,68,68,0.4)] backdrop-blur-xl">
              <div className="relative flex items-center gap-2.5">
                <div className="h-11 w-11 shrink-0 overflow-hidden rounded-2xl border border-red-500/45 bg-black shadow-[0_0_20px_rgba(239,68,68,0.35)]">
                  <img
                    src={ASSETS.officialLogo}
                    alt="CINEFLIX"
                    className="h-full w-full object-cover object-center"
                  />
                </div>
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-red-500/35 bg-red-500/15 text-red-400">
                  <AlertTriangle className="h-5 w-5" />
                </div>
              </div>
              <p className="mt-3 font-display text-[10px] font-black uppercase tracking-[0.22em] text-white/85">
                CINE<span className="text-red-500">FLIX</span> Player
              </p>
              <h3 className="font-display mt-1 text-base sm:text-lg font-bold text-white text-balance">
                Stream Currently Unavailable
              </h3>
              <p className="mt-1.5 max-w-md break-words text-xs sm:text-sm text-slate-300">
                {extractErrorMessage(
                  mediaError || streamError?.message || streamError,
                  'Unable to load stream right now.'
                )}
              </p>
              {(streamError?.statusCode || streamError?.detail) && (
                <p className="mt-2 max-w-full truncate rounded-full border border-red-500/30 bg-red-500/10 px-3 py-0.5 font-mono text-[11px] text-red-300 tabular-nums">
                  {streamError?.statusCode ? `HTTP ${streamError.statusCode}` : ''}
                  {streamError?.statusCode && streamError?.detail ? ' · ' : ''}
                  {streamError?.detail ? extractErrorMessage(streamError.detail, '') : ''}
                </p>
              )}
              {streamError?.endpointUrl && (
                <p className="mt-1.5 max-w-full truncate font-mono text-[11px] text-slate-500">
                  Endpoint: {streamError.endpointUrl}
                </p>
              )}

              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={onRetry}
                  className="kuro-crimson-cta inline-flex min-h-[44px] items-center gap-2 rounded-full px-5 py-2 text-xs sm:text-sm font-semibold whitespace-nowrap"
                >
                  <RefreshCw className="h-4 w-4" />
                  <span>Retry Stream</span>
                </button>
              </div>

              {onSelectAudioMode && (
                <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">
                  <span className="text-xs text-slate-600 dark:text-slate-400 mr-1">Switch Audio:</span>
                  {audioMode !== 'sub' && (
                    <button
                      type="button"
                      onClick={() => onSelectAudioMode('sub')}
                      className="kuro-btn-glass min-h-[38px] rounded-full px-3.5 py-1 text-xs font-semibold"
                    >
                      Japanese (SUB)
                    </button>
                  )}
                  {audioMode !== 'dub' && (
                    <button
                      type="button"
                      onClick={() => onSelectAudioMode('dub')}
                      className="kuro-btn-glass min-h-[38px] rounded-full px-3.5 py-1 text-xs font-semibold"
                    >
                      English (DUB)
                    </button>
                  )}
                  {audioMode !== 'hindi' && (
                    <button
                      type="button"
                      onClick={() => onSelectAudioMode('hindi')}
                      className="kuro-btn-glass min-h-[38px] rounded-full px-3.5 py-1 text-xs font-semibold"
                    >
                      Hindi (DUB)
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        ) : !activeSource ? (
          <div className="flex h-full w-full items-center justify-center text-sm text-slate-400">
            Select an episode to start streaming.
          </div>
        ) : activeSource.type === 'embed' ? (
          <div className="relative h-full w-full bg-black">
            {showImdbPlayHostSandboxNotice ? (
              <div className="flex h-full w-full flex-col items-center justify-center overflow-y-auto bg-[radial-gradient(circle_at_50%_20%,rgba(220,38,38,0.14),rgba(0,0,0,0.97)_70%,#000000_100%)] p-4 sm:p-6 text-center">
                <div className="flex w-full max-w-lg flex-col items-center rounded-[28px] border border-red-500/25 bg-black/85 p-5 sm:p-6 backdrop-blur-xl">
                  <div className="flex items-center gap-2.5">
                    <div className="h-11 w-11 shrink-0 overflow-hidden rounded-2xl border border-red-500/45 bg-black">
                      <img src={ASSETS.officialLogo} alt="CINEFLIX" className="h-full w-full object-cover object-center" />
                    </div>
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-amber-400/35 bg-amber-400/15 text-amber-300">
                      <AlertTriangle className="h-5 w-5" />
                    </div>
                  </div>
                  <h3 className="font-display mt-3 text-base sm:text-lg font-bold text-white text-balance">
                    Open in a Full Browser Tab to Play on IMDbPlay
                  </h3>
                  <p className="mt-1.5 max-w-md text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    CINEFLIX&apos;s IMDbPlay frame is not sandboxed, but this page is currently
                    running inside a sandboxed outer preview frame. Because browsers apply outer
                    sandbox rules to nested players, IMDbPlay refuses playback until opened directly
                    in its own tab or in the Android app.
                  </p>
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                    {(() => {
                      const topHref = getSafeTopLevelPageHref();
                      return topHref ? (
                        <a
                          href={topHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="kuro-btn-primary inline-flex min-h-[44px] items-center gap-2 rounded-full px-5 py-2 text-xs sm:text-sm font-semibold whitespace-nowrap"
                        >
                          <ExternalLink className="h-4 w-4" />
                          <span>Open in New Tab</span>
                        </a>
                      ) : null;
                    })()}
                    <button
                      type="button"
                      onClick={() => setAllowSandboxedImdbPlay(true)}
                      className="kuro-btn-glass inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 py-2 text-xs sm:text-sm font-semibold whitespace-nowrap"
                    >
                      <span>Load Embed Anyway</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : verifiedImdbPlayUrl ? (
              <iframe
                key={verifiedImdbPlayUrl}
                src={verifiedImdbPlayUrl}
                title={episodeTitle}
                allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
                onLoad={() => {
                  iframeLoadedRef.current = true;
                  clearIframeTimers();
                  setIframeLoading(false);
                  setIframeSlowWarning(false);
                  setMediaError(null);
                  onProgressRef.current?.(episodeActiveSecsRef.current, 0);
                  onPlaybackHeartbeatRef.current?.(episodeActiveSecsRef.current, 0, true, {
                    status: 'playing',
                    sessionWatchedSeconds: episodeActiveSecsRef.current,
                  });
                  onPlaybackPlayableRef.current?.();
                }}
                onError={() => {
                  iframeLoadedRef.current = false;
                  clearIframeTimers();
                  setIframeLoading(false);
                  const msg = 'IMDbPlay embed player could not load. Please retry.';
                  setMediaError(msg);
                  emitPlaybackFailure(msg, verifiedImdbPlayUrl, 'embed-load-error');
                }}
                className="h-full w-full border-0"
              />
            ) : (
              <iframe
                key={activeSource.url}
                src={resolveApiUrl(activeSource.url)}
                title={episodeTitle}
                allowFullScreen
                referrerPolicy="no-referrer"
                allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
                onLoad={() => {
                  iframeLoadedRef.current = true;
                  clearIframeTimers();
                  setIframeLoading(false);
                  setIframeSlowWarning(false);
                  setMediaError(null);
                  onProgressRef.current?.(episodeActiveSecsRef.current, 0);
                  onPlaybackHeartbeatRef.current?.(episodeActiveSecsRef.current, 0, true, {
                    status: 'playing',
                    sessionWatchedSeconds: episodeActiveSecsRef.current,
                  });
                  onPlaybackPlayableRef.current?.();
                }}
                onError={() => {
                  iframeLoadedRef.current = false;
                  clearIframeTimers();
                  setIframeLoading(false);
                  if (sources.length > selectedSourceIndex + 1) {
                    setSelectedSourceIndex(selectedSourceIndex + 1);
                    return;
                  }
                  const msg = 'Embed player could not load. Please switch mirror/language or retry.';
                  setMediaError(msg);
                  emitPlaybackFailure(msg, activeSource.url, 'embed-load-error');
                }}
                className="h-full w-full border-0"
              />
            )}
            {iframeLoading && !showImdbPlayHostSandboxNotice && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/82 px-4 text-center backdrop-blur-sm">
                <div className="relative flex h-16 w-16 items-center justify-center">
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 animate-spin rounded-2xl border-2 border-red-500/25 border-t-red-500 border-r-white/80"
                  />
                  <div className="relative h-11 w-11 overflow-hidden rounded-xl border border-red-500/50 bg-black shadow-[0_0_22px_rgba(239,68,68,0.45)]">
                    <img
                      src={ASSETS.officialLogo}
                      alt="CINEFLIX"
                      className="h-full w-full object-cover object-center"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <p className="font-display text-[10px] font-black tracking-[0.22em] uppercase text-white">
                    CINE<span className="text-red-500">FLIX</span>
                  </p>
                  <p className="text-xs sm:text-sm font-semibold text-white">
                    {verifiedImdbPlayUrl ? 'Loading IMDbPlay player...' : 'Loading player mirror...'}
                  </p>
                </div>
                <div className="relative h-1 w-36 overflow-hidden rounded-full bg-white/12">
                  <div className="cineflix-indeterminate-bar h-full w-1/2 rounded-full bg-gradient-to-r from-transparent via-red-500 to-white" />
                </div>
                {iframeSlowWarning && (
                  <p className="text-[11px] text-amber-300">
                    Taking longer than usual — you can wait or retry below.
                  </p>
                )}
              </div>
            )}
            {effectiveFullscreen && (
              <>
                <div
                  onClick={revealFullscreenControls}
                  className="absolute inset-x-0 top-0 z-20 h-14 bg-transparent"
                  aria-hidden="true"
                />
                {fullscreenControlsVisible && (
                  <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex justify-end px-[max(1rem,env(safe-area-inset-right))] pt-[max(0.75rem,env(safe-area-inset-top))]">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void exitFullscreenMode();
                      }}
                      aria-label="Exit fullscreen"
                      className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-black/70 text-white backdrop-blur-md transition hover:bg-black/90"
                    >
                      <Minimize className="h-5 w-5" />
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        ) : (
          <>
            <video
              ref={videoRef}
              crossOrigin={useDirectFallback ? undefined : 'anonymous'}
              playsInline
              preload="auto"
              onPointerDown={(e) => {
                lastPointerTypeRef.current =
                  e.pointerType === 'mouse'
                    ? 'mouse'
                    : e.pointerType === 'pen'
                      ? 'pen'
                      : 'touch';
              }}
              onClick={() => {
                if (effectiveFullscreen) {
                  if (fullscreenControlsVisible) {
                    clearHideControlsTimer();
                    setFullscreenControlsVisible(false);
                  } else {
                    revealFullscreenControls();
                  }
                } else if (lastPointerTypeRef.current !== 'mouse') {
                  if (normalControlsVisible && isPlaying) {
                    clearNormalHideTimer();
                    setNormalControlsVisible(false);
                  } else {
                    revealNormalControls();
                  }
                } else {
                  togglePlay();
                  revealNormalControls();
                }
              }}
              onPlay={() => {
                isBufferingRef.current = false;
                userPausedRef.current = false;
                setIsPlaying(true);
                setPlayPulseKey((k) => k + 1);
                if (videoRef.current) {
                  const cur = videoRef.current.currentTime;
                  const dur = videoRef.current.duration || 0;
                  if (lastSavedVideoTimeRef.current < 0 && cur >= 0) {
                    flushProgress(cur, dur);
                  }
                  onPlaybackHeartbeatRef.current?.(cur, dur, true, {
                    status: 'playing',
                    sessionWatchedSeconds: episodeActiveSecsRef.current,
                  });
                }
              }}
              onPlaying={() => {
                isBufferingRef.current = false;
                hasMediaReadyRef.current = true;
                userPausedRef.current = false;
                pendingAutoPlayOnCanPlayRef.current = false;
                consecutiveFragErrorRef.current = 0;
                setIsPlaying(true);
                setIsBuffering(false);
                if (videoRef.current) {
                  stallStateRef.current = createLocalPlaybackStallState(videoRef.current.currentTime || 0);
                }
                onPlaybackPlayableRef.current?.();
                if (videoRef.current) {
                  onPlaybackHeartbeatRef.current?.(
                    videoRef.current.currentTime,
                    videoRef.current.duration || 0,
                    true,
                    {
                      status: 'playing',
                      sessionWatchedSeconds: episodeActiveSecsRef.current,
                    }
                  );
                }
              }}
              onPause={() => {
                isBufferingRef.current = false;
                if (videoRef.current && !videoRef.current.ended) {
                  userPausedRef.current = true;
                }
                setIsPlaying(false);
                setPlayPulseKey((k) => k + 1);
                stallStateRef.current = createLocalPlaybackStallState(videoRef.current?.currentTime || 0);
                if (videoRef.current && videoRef.current.currentTime > 0) {
                  flushProgress(videoRef.current.currentTime, videoRef.current.duration || 0);
                }
                flushPlaybackTime(false);
                onPlaybackHeartbeatRef.current?.(
                  videoRef.current?.currentTime || 0,
                  videoRef.current?.duration || 0,
                  false,
                  {
                    status: 'paused',
                    sessionWatchedSeconds: episodeActiveSecsRef.current,
                  }
                );
              }}
              onWaiting={() => {
                isBufferingRef.current = true;
                setIsBuffering(true);
                onPlaybackHeartbeatRef.current?.(
                  videoRef.current?.currentTime || 0,
                  videoRef.current?.duration || 0,
                  false,
                  {
                    status: 'buffering',
                    sessionWatchedSeconds: episodeActiveSecsRef.current,
                  }
                );
              }}
              onStalled={() => {
                stallCountRef.current += 1;
                isBufferingRef.current = true;
                setIsBuffering(true);
              }}
              onSeeking={() => {
                isBufferingRef.current = true;
                setIsBuffering(true);
                stallStateRef.current = createLocalPlaybackStallState(videoRef.current?.currentTime || 0);
              }}
              onSeeked={() => {
                isBufferingRef.current = false;
                setIsBuffering(false);
                stallStateRef.current = createLocalPlaybackStallState(videoRef.current?.currentTime || 0);
                if (videoRef.current && videoRef.current.currentTime > 0) {
                  flushProgress(videoRef.current.currentTime, videoRef.current.duration || 0);
                }
              }}
              onLoadedData={() => {
                isBufferingRef.current = false;
                hasMediaReadyRef.current = true;
                setIsBuffering(false);
              }}
              onCanPlay={() => {
                isBufferingRef.current = false;
                hasMediaReadyRef.current = true;
                setIsBuffering(false);
                const v = videoRef.current;
                if (v && v.readyState >= 3) {
                  onPlaybackPlayableRef.current?.();
                }
                if (v && pendingAutoPlayOnCanPlayRef.current && !userPausedRef.current && v.paused) {
                  pendingAutoPlayOnCanPlayRef.current = false;
                  v.play().catch(() => {});
                }
              }}
              onTimeUpdate={handleTimeUpdate}
              onEnded={() => {
                isBufferingRef.current = false;
                setIsPlaying(false);
                setIsBuffering(false);
                if (videoRef.current) {
                  flushProgress(videoRef.current.duration || 0, videoRef.current.duration || 0);
                }
                flushPlaybackTime(episodeActiveSecsRef.current >= 15);
                onPlaybackHeartbeatRef.current?.(
                  videoRef.current?.duration || 0,
                  videoRef.current?.duration || 0,
                  false,
                  {
                    status: 'ended',
                    sessionWatchedSeconds: episodeActiveSecsRef.current,
                  }
                );
                if (autoNext && hasNextEpisode) {
                  setAutoNextCountdown(5);
                }
              }}
              onError={async () => {
                const video = videoRef.current;
                if (!video) return;
                if (activeSourceType === 'hls' && hlsRef.current) return;
                if (!video.getAttribute('src') && !video.currentSrc) return;
                const mediaErr = video.error;
                const resolvedDirectUrl = resolveApiUrl(activeSourceUrl);
                if (
                  !directAttemptedRef.current &&
                  !useDirectFallback &&
                  activeSourceUrl.startsWith('http') &&
                  !resolvedDirectUrl.includes('/api/anime/proxy') &&
                  !refererHeader
                ) {
                  directAttemptedRef.current = true;
                  resumeStateRef.current = {
                    time: video.currentTime || 0,
                    shouldPlay: !video.paused,
                  };
                  setUseDirectFallback(true);
                  return;
                }
                const refreshed = await triggerSignedRefresh();
                if (!refreshed) {
                  setIsBuffering(false);
                  const errMsg = 'Failed to decode video stream. Tap Retry or try another audio language.';
                  setMediaError(errMsg);
                  emitPlaybackFailure(
                    `HTML video element error${mediaErr?.code ? ` (code ${mediaErr.code})` : ''}: ${mediaErr?.message || errMsg}`,
                    activeSourceUrl,
                    'html-video-error'
                  );
                }
              }}
              className="cineflix-sub-styled h-full w-full cursor-pointer bg-black object-contain"
              style={
                {
                  '--cineflix-sub-size': getSubtitleCssFontSize(advSettings.subtitles.fontSize),
                  '--cineflix-sub-font': getSubtitleCssFontFamily(advSettings.subtitles.fontFamily),
                  '--cineflix-sub-color': advSettings.subtitles.textColor,
                  '--cineflix-sub-bg': hexToRgba(
                    advSettings.subtitles.backgroundColor,
                    advSettings.subtitles.backgroundOpacity
                  ),
                } as React.CSSProperties
              }
            >
              {subtitles.map((sub, idx) => {
                const rawSubUrl = sub.url;
                const resolvedSubUrl =
                  rawSubUrl.startsWith('http') && !rawSubUrl.includes('/api/anime/proxy')
                    ? resolveApiUrl(
                        `/api/anime/proxy?url=${encodeURIComponent(rawSubUrl)}&referer=${encodeURIComponent(
                          refererHeader || 'none'
                        )}`
                      )
                    : resolveApiUrl(rawSubUrl);
                return (
                  <track
                    key={`${sub.url}-${idx}`}
                    kind="subtitles"
                    src={resolvedSubUrl}
                    label={sub.label}
                    srcLang={sub.lang.slice(0, 2).toLowerCase()}
                    default={idx === selectedSubtitleIndex}
                  />
                );
              })}
            </video>

            {/* CINEFLIX Labs: Live Real-Time Player Stats HUD */}
            {advSettings.labs.playerStatsHud && labsStats && (
              <div
                aria-live="off"
                className="pointer-events-none absolute left-3 top-3 z-20 rounded-xl border border-white/15 bg-black/75 px-3 py-2 font-mono text-[10px] leading-relaxed text-slate-100 backdrop-blur-md shadow-lg tabular-nums"
              >
                <div className="mb-0.5 flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-wider text-red-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
                  <span>Labs Stats</span>
                </div>
                <p>
                  {labsStats.streamType.toUpperCase()} · {labsStats.qualityLabel || 'auto'} ·{' '}
                  {labsStats.resolution || '—'}
                </p>
                <p>
                  Buf: {labsStats.bufferedAheadSec.toFixed(1)}s · Stalls: {labsStats.stallCount}
                </p>
                <p>
                  BW:{' '}
                  {labsStats.estimatedBandwidthMbps !== null
                    ? `${labsStats.estimatedBandwidthMbps.toFixed(2)} Mbps`
                    : '—'}{' '}
                  · Frag:{' '}
                  {labsStats.lastFragLatencyMs !== null ? `${labsStats.lastFragLatencyMs}ms` : '—'}
                </p>
                <p>
                  Dropped: {labsStats.droppedFrames ?? '—'}/{labsStats.totalFrames ?? '—'}
                  {advSettings.labs.playerLowLatency ? ' · LL-HLS' : ''}
                </p>
              </div>
            )}

            {/* Lightweight GPU-composited CINEFLIX Buffering Ring */}
            {isBuffering && (
              <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-black/45">
                <div className="relative flex h-16 w-16 items-center justify-center">
                  <div
                    className="kuro-player-buffer-ring absolute inset-0 rounded-full"
                    style={{
                      background:
                        'conic-gradient(from 0deg, transparent 12%, #ef4444 60%, #ffffff 100%)',
                    }}
                  />
                  <div className="relative flex h-12 w-12 items-center justify-center overflow-hidden rounded-full border border-red-500/40 bg-black p-1.5 shadow-[0_0_18px_rgba(239,68,68,0.45)]">
                    <img
                      src={ASSETS.officialLogo}
                      alt="Buffering"
                      className="h-full w-full rounded-full object-cover object-center"
                    />
                  </div>
                </div>
                <span className="rounded-full border border-white/15 bg-black/75 px-2.5 py-0.5 text-[10px] font-semibold tracking-wider uppercase text-white">
                  Buffering
                </span>
              </div>
            )}

            {/* Transient ±10s Seek Visual Feedback */}
            {seekFlash && (
              <div
                key={seekFlash.key}
                className={`kuro-player-seek-flash kuro-liquid-sheet pointer-events-none absolute top-1/2 z-20 -translate-y-1/2 flex flex-col items-center gap-1 rounded-2xl px-4 py-2.5 text-slate-900 dark:text-white ${
                  seekFlash.direction === 'back' ? 'left-[14%] sm:left-[20%]' : 'right-[14%] sm:right-[20%]'
                }`}
              >
                {seekFlash.direction === 'back' ? (
                  <RotateCcw className="h-5 w-5 text-violet-600 dark:text-violet-300" />
                ) : (
                  <RotateCw className="h-5 w-5 text-rose-600 dark:text-rose-300" />
                )}
                <span className="font-mono text-xs font-bold tabular-nums">
                  {seekFlash.direction === 'back' ? `-${seekFlash.amount}s` : `+${seekFlash.amount}s`}
                </span>
              </div>
            )}

            {/* Non-Fullscreen Cinematic Top + Center HUD Overlay */}
            {!effectiveFullscreen && (
              <div
                className={`pointer-events-none absolute inset-0 z-20 flex flex-col justify-between transition-opacity duration-200 ${
                  showNormalHud ? 'opacity-100' : 'opacity-0'
                }`}
              >
                <div className="bg-gradient-to-b from-black/85 via-black/35 to-transparent px-3 pt-2.5 pb-6 sm:px-5 sm:pt-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-display truncate text-xs sm:text-sm font-bold text-white drop-shadow-sm">
                        {resolvedAnimeTitle}
                      </p>
                      {(resolvedEpisodeLabel || activeServerLabel) && (
                        <p className="mt-0.5 truncate text-[11px] sm:text-xs font-medium text-slate-300">
                          {resolvedEpisodeLabel}
                          {resolvedEpisodeLabel && activeServerLabel ? ' · ' : ''}
                          {activeServerLabel && (
                            <span className="text-purple-300">
                              {activeServerLabel}
                            </span>
                          )}
                        </p>
                      )}
                    </div>

                    {activeSource && (
                      <div
                        className={`flex shrink-0 items-center gap-1.5 ${
                          showNormalHud ? 'pointer-events-auto' : 'pointer-events-none'
                        }`}
                      >
                        {(hlsLevels.length > 1 || sources.length > 1) && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setIsQualityMenuOpen(true);
                            }}
                            aria-label="Select video quality"
                            className="inline-flex h-8 items-center rounded-lg border border-white/20 bg-black/55 px-2.5 font-mono text-[11px] font-bold text-white backdrop-blur-md hover:border-red-500/60"
                          >
                            {selectedHlsLevel === -1
                              ? 'AUTO'
                              : hlsLevels.find((l) => l.index === selectedHlsLevel)?.height
                                ? `${hlsLevels.find((l) => l.index === selectedHlsLevel)?.height}P`
                                : (sources[selectedSourceIndex]?.quality || 'HD').toUpperCase()}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleFullscreen();
                          }}
                          aria-label={effectiveFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/20 bg-black/55 text-white backdrop-blur-md hover:border-red-500/60"
                        >
                          <Maximize className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Center Transport Controls */}
                <div
                  className={`flex items-center justify-center gap-3 sm:gap-5 px-3 ${
                    showNormalHud ? 'pointer-events-auto' : 'pointer-events-none'
                  }`}
                >
                  <button
                    type="button"
                    disabled={!onPreviousEpisode}
                    onClick={(e) => {
                      e.stopPropagation();
                      onPreviousEpisode?.();
                    }}
                    aria-label="Previous episode"
                    title="Previous Episode (P)"
                    className="kuro-player-orb-btn flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-full text-white disabled:opacity-30 disabled:pointer-events-none"
                  >
                    <SkipBack className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      seekBySeconds(-skipStep);
                    }}
                    aria-label={`Rewind ${skipStep} seconds`}
                    title={`Rewind ${skipStep}s (←)`}
                    className="kuro-player-orb-btn relative flex h-11 w-11 sm:h-12 sm:w-12 flex-col items-center justify-center rounded-full text-white"
                  >
                    <RotateCcw className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
                    <span className="mt-0.5 font-mono text-[9px] font-bold leading-none tabular-nums">
                      {skipStep}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      togglePlay();
                      revealNormalControls();
                    }}
                    aria-label={isPlaying ? 'Pause' : 'Play'}
                    className="kuro-player-play-orb flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center rounded-full text-white"
                  >
                    <span key={playPulseKey} className="kuro-player-play-icon-pop flex items-center justify-center">
                      {isPlaying ? (
                        <Pause className="h-6 w-6 sm:h-7 sm:w-7 fill-white" />
                      ) : (
                        <Play className="ml-0.5 h-6 w-6 sm:h-7 sm:w-7 fill-white" />
                      )}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      seekBySeconds(skipStep);
                    }}
                    aria-label={`Forward ${skipStep} seconds`}
                    title={`Forward ${skipStep}s (→)`}
                    className="kuro-player-orb-btn relative flex h-11 w-11 sm:h-12 sm:w-12 flex-col items-center justify-center rounded-full text-white"
                  >
                    <RotateCw className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
                    <span className="mt-0.5 font-mono text-[9px] font-bold leading-none tabular-nums">
                      {skipStep}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={!hasNextEpisode || !onNextEpisode}
                    onClick={(e) => {
                      e.stopPropagation();
                      onNextEpisode?.();
                    }}
                    aria-label="Next episode"
                    title="Next Episode (N)"
                    className="kuro-player-orb-btn flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-full text-white disabled:opacity-30 disabled:pointer-events-none"
                  >
                    <SkipForward className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
                  </button>
                </div>

                <div className="h-6 bg-gradient-to-t from-black/55 to-transparent" />
              </div>
            )}

            {/* Skip Intro / Outro / Recap + Floating Near-End Next Episode CTA (Non-Fullscreen) */}
            {!effectiveFullscreen && isIntroVisible && activeIntro && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (videoRef.current) {
                    videoRef.current.currentTime = activeIntro.end;
                  }
                }}
                className="kuro-liquid-pill absolute bottom-3 right-3 sm:bottom-4 sm:right-4 z-30 inline-flex min-h-[42px] items-center gap-1.5 rounded-full px-4.5 py-2 text-xs font-semibold text-slate-900 dark:text-white hover:border-violet-400/60"
              >
                <SkipForward className="h-3.5 w-3.5 text-violet-600 dark:text-violet-300" />
                <span>Skip Intro</span>
              </button>
            )}

            {!effectiveFullscreen && isOutroVisible && activeOutro && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (videoRef.current) {
                    videoRef.current.currentTime = activeOutro.end;
                  }
                }}
                className="kuro-liquid-pill absolute bottom-3 right-3 sm:bottom-4 sm:right-4 z-30 inline-flex min-h-[42px] items-center gap-1.5 rounded-full px-4.5 py-2 text-xs font-semibold text-slate-900 dark:text-white hover:border-violet-400/60"
              >
                <SkipForward className="h-3.5 w-3.5 text-violet-600 dark:text-violet-300" />
                <span>Skip Outro</span>
              </button>
            )}

            {!effectiveFullscreen && isRecapVisible && activeRecap && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (videoRef.current) {
                    videoRef.current.currentTime = activeRecap.end;
                  }
                }}
                className="kuro-liquid-pill absolute bottom-16 right-3 sm:bottom-17 sm:right-4 z-30 inline-flex min-h-[42px] items-center gap-1.5 rounded-full px-4.5 py-2 text-xs font-semibold text-slate-900 dark:text-white hover:border-violet-400/60"
              >
                <SkipForward className="h-3.5 w-3.5 text-violet-600 dark:text-violet-300" />
                <span>Skip Recap</span>
              </button>
            )}

            {!effectiveFullscreen && showFloatingNextEpisode && onNextEpisode && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onNextEpisode();
                }}
                className={`kuro-btn-primary absolute right-3 sm:right-4 z-30 inline-flex min-h-[42px] items-center gap-1.5 rounded-full px-5 py-2 text-xs font-bold text-white shadow-lg ${
                  isIntroVisible || isOutroVisible ? 'bottom-16 sm:bottom-17' : 'bottom-3 sm:bottom-4'
                }`}
              >
                <span>Next Episode</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            )}

            {/* True Immersive Fullscreen HUD: Video-Only by Default, Essential Controls on Tap (Auto-hide 3s) */}
            {effectiveFullscreen && (
              <>
                <div
                  onClick={() => {
                    if (fullscreenControlsVisible) {
                      clearHideControlsTimer();
                      setFullscreenControlsVisible(false);
                    } else {
                      revealFullscreenControls();
                    }
                  }}
                  className="absolute inset-0 z-10 bg-transparent"
                  aria-hidden="true"
                />

                {fullscreenControlsVisible && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between bg-gradient-to-b from-black/75 via-black/15 to-black/85"
                  >
                    {/* Fullscreen Top Bar: Title + Exit */}
                    <div className="pointer-events-auto flex items-center justify-between gap-3 pt-[max(0.85rem,env(safe-area-inset-top))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]">
                      <div className="min-w-0">
                        <p className="font-display truncate text-sm sm:text-base font-bold text-white drop-shadow">
                          {resolvedAnimeTitle}
                        </p>
                        {resolvedEpisodeLabel && (
                          <p className="truncate text-xs font-medium text-slate-300">
                            {resolvedEpisodeLabel}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => void exitFullscreenMode()}
                        aria-label="Exit fullscreen"
                        className="kuro-player-orb-btn flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white"
                      >
                        <Minimize className="h-5 w-5" />
                      </button>
                    </div>

                    {/* Fullscreen Center Transport: Prev / -10s / Play-Pause / +10s / Next */}
                    <div className="pointer-events-auto flex items-center justify-center gap-4 sm:gap-7 px-4">
                      <button
                        type="button"
                        disabled={!onPreviousEpisode}
                        onClick={() => {
                          onPreviousEpisode?.();
                          revealFullscreenControls();
                        }}
                        aria-label="Previous episode"
                        className="kuro-player-orb-btn flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full text-white disabled:opacity-30 disabled:pointer-events-none"
                      >
                        <SkipBack className="h-5 w-5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => seekBySeconds(-skipStep)}
                        aria-label={`Rewind ${skipStep} seconds`}
                        className="kuro-player-orb-btn flex h-12 w-12 sm:h-13 sm:w-13 flex-col items-center justify-center rounded-full text-white"
                      >
                        <RotateCcw className="h-5 w-5" />
                        <span className="mt-0.5 font-mono text-[10px] font-bold leading-none tabular-nums">
                          {skipStep}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          togglePlay();
                          revealFullscreenControls();
                        }}
                        aria-label={isPlaying ? 'Pause' : 'Play'}
                        className="kuro-player-play-orb flex h-16 w-16 sm:h-18 sm:w-18 items-center justify-center rounded-full text-white"
                      >
                        <span key={playPulseKey} className="kuro-player-play-icon-pop flex items-center justify-center">
                          {isPlaying ? (
                            <Pause className="h-7 w-7 sm:h-8 sm:w-8 fill-white" />
                          ) : (
                            <Play className="ml-0.5 h-7 w-7 sm:h-8 sm:w-8 fill-white" />
                          )}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => seekBySeconds(skipStep)}
                        aria-label={`Forward ${skipStep} seconds`}
                        className="kuro-player-orb-btn flex h-12 w-12 sm:h-13 sm:w-13 flex-col items-center justify-center rounded-full text-white"
                      >
                        <RotateCw className="h-5 w-5" />
                        <span className="mt-0.5 font-mono text-[10px] font-bold leading-none tabular-nums">
                          {skipStep}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={!hasNextEpisode || !onNextEpisode}
                        onClick={() => {
                          onNextEpisode?.();
                          revealFullscreenControls();
                        }}
                        aria-label="Next episode"
                        className="kuro-player-orb-btn flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full text-white disabled:opacity-30 disabled:pointer-events-none"
                      >
                        <SkipForward className="h-5 w-5" />
                      </button>
                    </div>

                    {/* Fullscreen Bottom Seekbar & Duration */}
                    <div className="pointer-events-auto mx-auto w-full max-w-6xl pb-[max(0.85rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]">
                      <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                        <span className="font-mono font-semibold text-white tabular-nums">
                          {formatClock(currentTime)}{' '}
                          <span className="text-slate-400">/ {formatClock(duration)}</span>
                        </span>
                        <div className="flex items-center gap-2">
                          {isIntroVisible && activeIntro && (
                            <button
                              type="button"
                              onClick={() => {
                                if (videoRef.current) videoRef.current.currentTime = activeIntro.end;
                                revealFullscreenControls();
                              }}
                              className="kuro-liquid-pill inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 py-1 text-xs font-semibold text-slate-900 dark:text-white"
                            >
                              <SkipForward className="h-3.5 w-3.5 text-violet-600 dark:text-violet-300" />
                              <span>Skip Intro</span>
                            </button>
                          )}
                          {showFloatingNextEpisode && onNextEpisode && (
                            <button
                              type="button"
                              onClick={() => onNextEpisode()}
                              className="kuro-btn-primary inline-flex min-h-[40px] items-center gap-1 rounded-full px-4 py-1 text-xs font-bold text-white"
                            >
                              <span>Next Episode</span>
                              <ChevronRight className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                      {renderNeonSeekbar({ inFullscreen: true })}
                    </div>
                  </div>
                )}
              </>
            )}

            {autoNextCountdown !== null && (
              <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
                <div className="kuro-liquid-sheet flex w-full max-w-sm flex-col items-center rounded-[28px] p-6 text-center">
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                    Up Next in{' '}
                    <span className="font-mono text-base font-bold text-slate-900 dark:text-white tabular-nums">
                      {autoNextCountdown}s
                    </span>
                  </p>
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setAutoNextCountdown(null);
                        onNextEpisode?.();
                      }}
                      className="kuro-btn-primary inline-flex min-h-[44px] items-center gap-2 rounded-full px-5 py-2 text-sm font-semibold"
                    >
                      <SkipForward className="h-4 w-4" />
                      <span>Play Next Now</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setAutoNextCountdown(null)}
                      className="kuro-btn-glass min-h-[44px] rounded-full px-5 py-2 text-sm font-semibold"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* iOS 26 Liquid Glass Bottom Control Panel (HLS/MP4 player — hidden in fullscreen) */}
      {!effectiveFullscreen && activeSource && activeSource.type !== 'embed' && !streamError && !mediaError && (
        <div className="kuro-player-panel border-t border-white/[0.1] px-3 sm:px-4 pt-1.5 pb-2.5 sm:pb-3">
          {renderNeonSeekbar({ inFullscreen: false })}

          <div className="mt-1 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              <button
                type="button"
                onClick={() => {
                  togglePlay();
                  revealNormalControls();
                }}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="kuro-player-play-orb flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white"
              >
                {isPlaying ? (
                  <Pause className="h-4 w-4 fill-white" />
                ) : (
                  <Play className="ml-0.5 h-4 w-4 fill-white" />
                )}
              </button>

              <button
                type="button"
                onClick={() => seekBySeconds(-skipStep)}
                aria-label={`Rewind ${skipStep} seconds`}
                className="kuro-player-control-chip flex h-10 min-w-[40px] shrink-0 items-center justify-center gap-0.5 rounded-full px-2.5 text-xs font-semibold text-slate-200"
              >
                <RotateCcw className="h-3.5 w-3.5 text-violet-300" />
                <span className="font-mono text-[10px] tabular-nums">{skipStep}</span>
              </button>

              <button
                type="button"
                onClick={() => seekBySeconds(skipStep)}
                aria-label={`Forward ${skipStep} seconds`}
                className="kuro-player-control-chip flex h-10 min-w-[40px] shrink-0 items-center justify-center gap-0.5 rounded-full px-2.5 text-xs font-semibold text-slate-200"
              >
                <RotateCw className="h-3.5 w-3.5 text-rose-300" />
                <span className="font-mono text-[10px] tabular-nums">{skipStep}</span>
              </button>

              <button
                type="button"
                disabled={!onPreviousEpisode}
                onClick={() => onPreviousEpisode?.()}
                aria-label="Previous episode"
                title="Previous Episode"
                className="kuro-player-control-chip hidden sm:flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-200 disabled:opacity-35 disabled:pointer-events-none"
              >
                <SkipBack className="h-4 w-4" />
              </button>

              <button
                type="button"
                disabled={!hasNextEpisode || !onNextEpisode}
                onClick={() => onNextEpisode?.()}
                aria-label="Next episode"
                title="Next Episode"
                className="kuro-player-control-chip flex h-10 shrink-0 items-center justify-center gap-1 rounded-full px-3 text-xs font-semibold text-slate-100 disabled:opacity-35 disabled:pointer-events-none"
              >
                <SkipForward className="h-3.5 w-3.5 text-violet-300" />
                <span className="hidden sm:inline">Next Ep</span>
              </button>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    if (!videoRef.current) return;
                    videoRef.current.muted = !videoRef.current.muted;
                    setIsMuted(videoRef.current.muted);
                  }}
                  aria-label={isMuted ? 'Unmute' : 'Mute'}
                  className="kuro-player-control-chip flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-200"
                >
                  {isMuted || volume === 0 ? (
                    <VolumeX className="h-4 w-4 text-rose-300" />
                  ) : (
                    <Volume2 className="h-4 w-4 text-violet-300" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={isMuted ? 0 : volume}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setVolume(v);
                    if (videoRef.current) {
                      videoRef.current.volume = v;
                      videoRef.current.muted = v === 0;
                    }
                    setIsMuted(v === 0);
                  }}
                  aria-label="Volume"
                  className="hidden md:block w-16 accent-violet-500 cursor-pointer"
                />
              </div>

              <span className="ml-0.5 font-mono text-[11px] sm:text-xs font-semibold text-slate-300 tabular-nums truncate">
                {formatClock(currentTime)}{' '}
                <span className="text-slate-500">/ {formatClock(duration)}</span>
              </span>
            </div>

            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={effectiveFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              className="kuro-player-control-chip flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full px-3 sm:px-3.5 text-xs font-semibold text-white"
            >
              {effectiveFullscreen ? (
                <Minimize className="h-4 w-4 text-violet-300" />
              ) : (
                <Maximize className="h-4 w-4 text-violet-300" />
              )}
              <span className="hidden sm:inline">Fullscreen</span>
            </button>
          </div>

          {/* Compact Liquid Glass Settings Strip: Audio, Subtitles, Server, Quality, Speed, Download */}
          <div className="mt-2 flex flex-wrap items-center gap-1.5 sm:gap-2 border-t border-white/[0.06] pt-2">
            {onSelectAudioMode && (
              <label className="kuro-player-control-chip inline-flex h-10 sm:h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-slate-100">
                <Languages className="h-3.5 w-3.5 shrink-0 text-violet-300" />
                <select
                  value={audioMode || 'sub'}
                  onChange={(e) =>
                    onSelectAudioMode(e.target.value as 'sub' | 'dub' | 'hindi')
                  }
                  aria-label="Audio language"
                  className="bg-transparent text-xs font-medium text-slate-100 focus:outline-none cursor-pointer"
                >
                  <option value="sub" className="bg-[#080910] text-slate-100">
                    Japanese (SUB){audioAvailability?.sub === false ? ' · N/A' : ''}
                  </option>
                  <option value="dub" className="bg-[#080910] text-slate-100">
                    English (DUB){audioAvailability?.dub === false ? ' · N/A' : ''}
                  </option>
                  <option value="hindi" className="bg-[#080910] text-slate-100">
                    Hindi (DUB){audioAvailability?.hindi === false ? ' · N/A' : ''}
                  </option>
                </select>
              </label>
            )}

            {audioTracks.length > 1 && (
              <label className="kuro-player-control-chip inline-flex h-10 sm:h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-slate-100">
                <Languages className="h-3.5 w-3.5 shrink-0 text-rose-300" />
                <select
                  value={selectedAudioTrackIndex}
                  onChange={(e) => {
                    const idx = Number(e.target.value);
                    lastAutoAppliedAudioKeyRef.current = `${episodeKeyRef.current}:${audioModeRef.current || ''}`;
                    setSelectedAudioTrackIndex(idx);
                    if (hlsRef.current) {
                      hlsRef.current.audioTrack = idx;
                    }
                  }}
                  className="bg-transparent text-xs font-medium text-slate-100 focus:outline-none cursor-pointer"
                  aria-label="Embedded audio track"
                >
                  {audioTracks.map((tr) => (
                    <option key={tr.id} value={tr.id} className="bg-[#080910]">
                      {tr.name} ({tr.lang})
                    </option>
                  ))}
                </select>
              </label>
            )}

            {subtitles.length > 0 && (
              <label className="kuro-player-control-chip inline-flex h-10 sm:h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-slate-100">
                <Captions className="h-3.5 w-3.5 shrink-0 text-violet-300" />
                <select
                  value={selectedSubtitleIndex}
                  onChange={(e) => {
                    const idx = Number(e.target.value);
                    setSelectedSubtitleIndex(idx);
                    preferredSubtitleLangRef.current =
                      idx < 0
                        ? 'off'
                        : (subtitles[idx]?.lang || subtitles[idx]?.label || '').toLowerCase() || null;
                    if (videoRef.current) {
                      Array.from(videoRef.current.textTracks).forEach((track, tIdx) => {
                        track.mode = tIdx === idx ? 'showing' : 'disabled';
                      });
                    }
                  }}
                  className="max-w-[125px] bg-transparent text-xs font-medium text-slate-100 focus:outline-none cursor-pointer"
                  aria-label="Subtitle track"
                >
                  {subtitles.map((sub, i) => (
                    <option key={`${sub.url}-${i}`} value={i} className="bg-[#080910]">
                      {sub.label}
                    </option>
                  ))}
                  <option value={-1} className="bg-[#080910]">
                    Subtitles Off
                  </option>
                </select>
              </label>
            )}

            {(hlsLevels.length > 1 || sources.length > 1) && (
              <button
                type="button"
                onClick={() => setIsQualityMenuOpen(true)}
                aria-label="Video quality selector"
                className="kuro-player-control-chip inline-flex h-10 sm:h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold text-slate-100 hover:text-white"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-purple-300" />
                <span>
                  {selectedHlsLevel === -1
                    ? 'Auto'
                    : hlsLevels.find((l) => l.index === selectedHlsLevel)?.height
                      ? `${hlsLevels.find((l) => l.index === selectedHlsLevel)?.height}p`
                      : sources[selectedSourceIndex]?.quality || 'Quality'}
                </span>
              </button>
            )}

            <label className="kuro-player-control-chip inline-flex h-10 sm:h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-slate-100">
              <Gauge className="h-3.5 w-3.5 shrink-0 text-rose-300" />
              <select
                value={playbackRate}
                onChange={(e) => setPlaybackRate(Number(e.target.value))}
                aria-label="Playback speed"
                className="bg-transparent text-xs font-medium text-slate-100 focus:outline-none cursor-pointer"
              >
                {PLAYBACK_RATES.map((rate) => (
                  <option key={rate} value={rate} className="bg-[#080910]">
                    {rate}x
                  </option>
                ))}
              </select>
            </label>

            {onDownload && (
              <button
                type="button"
                onClick={onDownload}
                aria-label={downloadStatusLabel || 'Download episode'}
                title={downloadStatusLabel || 'Download episode'}
                className="kuro-player-control-chip inline-flex h-10 sm:h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold text-violet-200"
              >
                {isDownloading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-violet-300" />
                ) : (
                  <Download className="h-3.5 w-3.5 text-violet-300" />
                )}
                <span>{downloadStatusLabel || 'Download'}</span>
              </button>
            )}
          </div>

          {audioMode === 'hindi' && streamData?.hasHindiAudio === false && !hindiAudioWarning && (
            <p className="mt-2 text-xs text-amber-300">
              Hindi audio track not available on this stream (playing{' '}
              {streamData.audioLanguages?.join(', ') || 'English/Japanese'}).
            </p>
          )}
          {hindiAudioWarning && (
            <p className="mt-2 text-xs text-amber-300">{hindiAudioWarning}</p>
          )}
        </div>
      )}

      {/* iOS 26 Liquid Glass Embed Control Panel (AnimeWorld India & iframe mirrors — hidden in fullscreen) */}
      {!effectiveFullscreen && activeSource && activeSource.type === 'embed' && !streamError && !mediaError && (
        <div className="kuro-player-panel border-t border-white/[0.1] px-3 sm:px-4 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {streamData?.hasHindiAudio ? (
                <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Hindi Audio Verified</span>
                </span>
              ) : audioMode === 'hindi' ? (
                <span className="inline-flex items-center gap-1.5 font-semibold text-amber-300">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  <span>
                    Hindi Dub Not Available
                    {streamData?.audioLanguages?.length
                      ? ` (${streamData.audioLanguages.join(', ')} only)`
                      : ''}
                  </span>
                </span>
              ) : showImdbPlayHostSandboxNotice ? (
                <span className="inline-flex items-center gap-1.5 font-semibold text-amber-300">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  <span>Outer Preview Frame Sandboxed</span>
                </span>
              ) : !onSelectAudioMode ? (
                <span className="inline-flex items-center gap-1.5 font-semibold text-violet-200">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Embed Stream Active</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 font-semibold text-violet-200">
                  <CheckCircle2 className="h-3.5 w-3.5 text-violet-400" />
                  <span>
                    {audioMode === 'dub' ? 'English (DUB) Stream' : 'Japanese (SUB) Stream'}
                  </span>
                </span>
              )}

              {activeServerLabel && (
                <span className="inline-flex items-center gap-1 font-semibold text-violet-300">
                  <span className="text-slate-500">·</span>
                  <Server className="h-3 w-3 shrink-0" />
                  <span>{activeServerLabel}</span>
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              {onPreviousEpisode && (
                <button
                  type="button"
                  onClick={onPreviousEpisode}
                  aria-label="Previous episode"
                  className="kuro-player-control-chip inline-flex h-10 sm:h-9 items-center gap-1 rounded-full px-3 text-xs font-semibold text-slate-200"
                >
                  <SkipBack className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Prev</span>
                </button>
              )}

              {hasNextEpisode && onNextEpisode && (
                <button
                  type="button"
                  onClick={onNextEpisode}
                  aria-label="Next episode"
                  className="kuro-player-control-chip inline-flex h-10 sm:h-9 items-center gap-1 rounded-full px-3 text-xs font-semibold text-slate-100"
                >
                  <SkipForward className="h-3.5 w-3.5 text-violet-300" />
                  <span className="hidden sm:inline">Next Ep</span>
                </button>
              )}

              {onSelectAudioMode && (
                <label className="kuro-player-control-chip inline-flex h-10 sm:h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-slate-100">
                  <Languages className="h-3.5 w-3.5 shrink-0 text-violet-300" />
                  <select
                    value={audioMode || 'sub'}
                    onChange={(e) =>
                      onSelectAudioMode(e.target.value as 'sub' | 'dub' | 'hindi')
                    }
                    aria-label="Audio language"
                    className="bg-transparent text-xs font-medium text-slate-100 focus:outline-none cursor-pointer"
                  >
                    <option value="sub" className="bg-[#080910]">
                      Japanese (SUB)
                    </option>
                    <option value="dub" className="bg-[#080910]">
                      English (DUB)
                    </option>
                    <option value="hindi" className="bg-[#080910]">
                      Hindi (DUB)
                    </option>
                  </select>
                </label>
              )}

              {sources.length > 1 && (
                <label className="kuro-player-control-chip inline-flex h-10 sm:h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-slate-100">
                  <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-rose-300" />
                  <select
                    value={selectedSourceIndex}
                    onChange={(e) => setSelectedSourceIndex(Number(e.target.value))}
                    aria-label="Stream mirror"
                    className="max-w-[140px] bg-transparent text-xs font-medium text-slate-100 focus:outline-none cursor-pointer"
                  >
                    {sources.map((src, i) => (
                      <option key={`${src.url}-${i}`} value={i} className="bg-[#080910]">
                        {src.language ? `${src.language} — ${src.quality}` : src.quality}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {onDownload ? (
                <button
                  type="button"
                  onClick={onDownload}
                  className="kuro-player-control-chip inline-flex h-10 sm:h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold text-violet-200"
                >
                  {isDownloading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-violet-300" />
                  ) : (
                    <Download className="h-3.5 w-3.5 text-violet-300" />
                  )}
                  <span>{downloadStatusLabel || 'Download'}</span>
                </button>
              ) : streamData?.downloadUrl ? (
                <a
                  href={streamData.downloadUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="kuro-player-control-chip inline-flex h-10 sm:h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold text-violet-200"
                >
                  <Download className="h-3.5 w-3.5 text-violet-300" />
                  <span>Download</span>
                </a>
              ) : null}

              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label={effectiveFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                className="kuro-player-control-chip flex h-10 sm:h-9 w-10 sm:w-9 items-center justify-center rounded-full text-white"
              >
                {effectiveFullscreen ? (
                  <Minimize className="h-4 w-4 text-violet-300" />
                ) : (
                  <Maximize className="h-4 w-4 text-violet-300" />
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Liquid Glass Quality Selection Popup Modal */}
      {isQualityMenuOpen && (
        <div
          className="absolute inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-md"
          onClick={() => setIsQualityMenuOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="kuro-liquid-sheet w-full max-w-sm rounded-[28px] p-5 shadow-2xl border border-violet-500/30 bg-[#06070e]/95 text-slate-100 animate-in fade-in zoom-in-95 duration-150"
          >
            <div className="flex items-center justify-between pb-3 border-b border-white/[0.08]">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-violet-400" />
                <h3 className="font-display text-sm font-bold text-white">Video Quality</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsQualityMenuOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-slate-300 hover:bg-white/20 hover:text-white transition"
              >
                ✕
              </button>
            </div>

            <div className="mt-3.5 space-y-1.5 max-h-[60vh] overflow-y-auto pr-1">
              <button
                type="button"
                onClick={() => {
                  setSelectedHlsLevel(-1);
                  if (hlsRef.current) {
                    hlsRef.current.currentLevel = -1;
                  }
                  saveStoredVideoQuality('auto');
                  setIsQualityMenuOpen(false);
                }}
                className={`flex w-full min-h-[44px] items-center justify-between rounded-2xl px-4 py-2.5 text-xs font-semibold transition ${
                  selectedHlsLevel === -1
                    ? 'bg-violet-600/30 border border-violet-500/50 text-white shadow-md'
                    : 'bg-white/[0.04] hover:bg-white/[0.08] text-slate-200 border border-white/[0.06]'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span className={`flex h-4 w-4 items-center justify-center rounded-full border ${selectedHlsLevel === -1 ? 'border-violet-400 bg-violet-500 text-white' : 'border-slate-500'}`}>
                    {selectedHlsLevel === -1 && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                  </span>
                  <div className="text-left">
                    <span className="font-display font-bold">Auto</span>
                    <p className="text-[10px] text-slate-400 font-normal">Best available quality for your network</p>
                  </div>
                </div>
                <span className="rounded-full bg-violet-500/20 px-2 py-0.5 text-[10px] font-mono text-violet-300 font-bold">AUTO</span>
              </button>

              {hlsLevels.map((lvl) => {
                const isSelected = selectedHlsLevel === lvl.index;
                const labelInfo = lvl.height >= 2160 ? { title: '4K UHD', badge: '4K' } :
                                  lvl.height >= 1440 ? { title: '2K QHD', badge: '2K' } :
                                  lvl.height >= 1080 ? { title: '1080p Full HD', badge: 'FHD' } :
                                  lvl.height >= 720 ? { title: '720p HD', badge: 'HD' } :
                                  { title: `${lvl.height}p`, badge: 'SD' };
                return (
                  <button
                    key={lvl.index}
                    type="button"
                    onClick={() => {
                      setSelectedHlsLevel(lvl.index);
                      if (hlsRef.current) {
                        hlsRef.current.currentLevel = lvl.index;
                      }
                      const tier = lvl.height >= 2160 ? '2160p' : lvl.height >= 1440 ? '1440p' : lvl.height >= 1080 ? '1080p' : lvl.height >= 720 ? '720p' : '480p';
                      saveStoredVideoQuality(tier);
                      setIsQualityMenuOpen(false);
                    }}
                    className={`flex w-full min-h-[44px] items-center justify-between rounded-2xl px-4 py-2.5 text-xs font-semibold transition ${
                      isSelected
                        ? 'bg-violet-600/30 border border-violet-500/50 text-white shadow-md'
                        : 'bg-white/[0.04] hover:bg-white/[0.08] text-slate-200 border border-white/[0.06]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className={`flex h-4 w-4 items-center justify-center rounded-full border ${isSelected ? 'border-violet-400 bg-violet-500 text-white' : 'border-slate-500'}`}>
                        {isSelected && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                      </span>
                      <div className="text-left">
                        <span className="font-display font-bold">{labelInfo.title}</span>
                        <p className="text-[10px] text-slate-400 font-normal">{lvl.height}p resolution stream</p>
                      </div>
                    </div>
                    <span className="rounded-full bg-purple-500/20 px-2 py-0.5 text-[10px] font-mono text-purple-300 font-bold">{labelInfo.badge}</span>
                  </button>
                );
              })}

              {hlsLevels.length <= 1 && sources.length > 1 && sources.map((src, idx) => {
                const isSelected = selectedSourceIndex === idx;
                return (
                  <button
                    key={`${src.url}-${idx}`}
                    type="button"
                    onClick={() => {
                      const video = videoRef.current;
                      if (video) {
                        resumeStateRef.current = {
                          time: video.currentTime || 0,
                          shouldPlay: !video.paused,
                        };
                      }
                      directAttemptedRef.current = false;
                      networkRetryCountRef.current = 0;
                      mediaRetryCountRef.current = 0;
                      setUseDirectFallback(false);
                      setSelectedSourceIndex(idx);
                      setIsQualityMenuOpen(false);
                    }}
                    className={`flex w-full min-h-[44px] items-center justify-between rounded-2xl px-4 py-2.5 text-xs font-semibold transition ${
                      isSelected
                        ? 'bg-violet-600/30 border border-violet-500/50 text-white shadow-md'
                        : 'bg-white/[0.04] hover:bg-white/[0.08] text-slate-200 border border-white/[0.06]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className={`flex h-4 w-4 items-center justify-center rounded-full border ${isSelected ? 'border-violet-400 bg-violet-500 text-white' : 'border-slate-500'}`}>
                        {isSelected && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                      </span>
                      <div className="text-left">
                        <span className="font-display font-bold">{src.quality || `Source ${idx + 1}`}</span>
                        <p className="text-[10px] text-slate-400 font-normal">{src.language ? `${src.language} stream` : 'Streaming mirror'}</p>
                      </div>
                    </div>
                    <span className="rounded-full bg-rose-500/20 px-2 py-0.5 text-[10px] font-mono text-rose-300 font-bold">SRC</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
