import { useEffect, useState } from 'react';
import type {
  MediaFormat,
  ParsedStreamResult,
  StreamFetchError,
} from '@/src/types/anime';

export const PRIMARY_GLOBAL_SERVER = 'vidstreaming';
export const FALLBACK_ANIMEWORLD_SERVER = 'animeworld-india';
export const AUTO_SERVER_SWITCH_STORAGE_KEY = 'kurostream_auto_server_switch_v1';
export const AUTO_SERVER_SWITCH_EVENT = 'kurostream:auto-server-switch-changed';
export const FAILOVER_SWITCHING_NOTICE = 'Switching to AnimeWorld India...';
export const FAILOVER_PLAYING_NOTICE = 'Now playing from AnimeWorld India.';

export function logFailoverDiagnostic(
  event: string,
  details?: Record<string, unknown>
): void {
  const isDev = Boolean(
    (import.meta as { env?: { DEV?: boolean } } | undefined)?.env?.DEV
  );
  if (!isDev) return;
  if (details) {
    console.info(`[KuroStream Failover] ${event}`, details);
  } else {
    console.info(`[KuroStream Failover] ${event}`);
  }
}

export function isAnimeWorldServer(serverName?: string | null): boolean {
  return (serverName || '').toLowerCase().includes('animeworld');
}

export function isKuroStreamGlobalServer(serverName?: string | null): boolean {
  const normalized = (serverName || '').trim().toLowerCase();
  if (!normalized) return true;
  return !isAnimeWorldServer(normalized);
}

export function formatActiveServerLabel(
  serverName?: string | null,
  options?: { isAutoFallback?: boolean }
): string {
  if (isAnimeWorldServer(serverName)) {
    return options?.isAutoFallback
      ? 'AnimeWorld India (Fallback)'
      : 'AnimeWorld India';
  }
  const clean = (serverName || PRIMARY_GLOBAL_SERVER).trim();
  const formattedNode = clean.charAt(0).toUpperCase() + clean.slice(1);
  return `KuroStream Global (${formattedNode})`;
}

export function getAutoServerSwitchEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(AUTO_SERVER_SWITCH_STORAGE_KEY);
    if (raw === '0' || raw === 'false') return false;
    return true;
  } catch {
    return true;
  }
}

export function setAutoServerSwitchEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(AUTO_SERVER_SWITCH_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // ignore storage quota errors
  }
  window.dispatchEvent(
    new CustomEvent(AUTO_SERVER_SWITCH_EVENT, { detail: { enabled } })
  );
}

export function useAutoServerSwitch(): [boolean, (enabled: boolean) => void] {
  const [enabled, setEnabled] = useState<boolean>(() => getAutoServerSwitchEnabled());

  useEffect(() => {
    const sync = () => {
      setEnabled(getAutoServerSwitchEnabled());
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === AUTO_SERVER_SWITCH_STORAGE_KEY) sync();
    };
    window.addEventListener(AUTO_SERVER_SWITCH_EVENT, sync);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(AUTO_SERVER_SWITCH_EVENT, sync);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const update = (next: boolean) => {
    setAutoServerSwitchEnabled(next);
    setEnabled(next);
  };

  return [enabled, update];
}

export type FailoverStatus = 'idle' | 'switching' | 'switched' | 'failed';

export interface FailoverContextSnapshot {
  animeId: number;
  episodeId: string;
  episodeNumber: number;
  playbackPosition: number;
  audioMode: 'sub' | 'dub' | 'hindi';
  failedServer: string;
  failureReason: string;
}

export interface FailoverSessionState {
  episodeSessionKey: string;
  status: FailoverStatus;
  attempted: boolean;
  manualServerLocked: boolean;
  bannerMessage: string | null;
  errorDetail: string | null;
  savedSnapshot: FailoverContextSnapshot | null;
}

export function createInitialFailoverState(episodeSessionKey = ''): FailoverSessionState {
  return {
    episodeSessionKey,
    status: 'idle',
    attempted: false,
    manualServerLocked: false,
    bannerMessage: null,
    errorDetail: null,
    savedSnapshot: null,
  };
}

export function shouldTriggerAutoFailover(params: {
  state: FailoverSessionState;
  autoSwitchEnabled: boolean;
  audioMode: 'sub' | 'dub' | 'hindi';
  selectedServer: string;
}): { allowed: boolean; reason?: string } {
  const { state, autoSwitchEnabled, audioMode, selectedServer } = params;

  if (!autoSwitchEnabled) {
    return { allowed: false, reason: 'auto-switch-disabled' };
  }
  if (audioMode === 'hindi') {
    return { allowed: false, reason: 'already-hindi-mode' };
  }
  if (isAnimeWorldServer(selectedServer)) {
    return { allowed: false, reason: 'already-on-fallback-server' };
  }
  if (state.manualServerLocked) {
    return { allowed: false, reason: 'manual-server-selected' };
  }
  if (state.attempted || state.status === 'switching' || state.status === 'switched') {
    return { allowed: false, reason: 'already-attempted-this-episode' };
  }
  return { allowed: true };
}

export type AnimeWorldResolverFn = (options: {
  title?: string | null;
  romajiTitle?: string | null;
  format?: MediaFormat | null;
  seasonYear?: number | null;
  episodeNumber: number;
  preferHindi?: boolean;
  preferLang?: 'hindi' | 'sub' | 'dub';
  strictVerification?: boolean;
}) => Promise<{ data?: ParsedStreamResult; error?: StreamFetchError }>;

export interface ExecuteFailoverOutcome {
  switched: boolean;
  nextState: FailoverSessionState;
  fallbackStream?: ParsedStreamResult;
  fallbackError?: StreamFetchError;
  resumePosition: number;
}

export async function executeFailoverToAnimeWorld(params: {
  currentState: FailoverSessionState;
  snapshot: FailoverContextSnapshot;
  animeTitle?: string | null;
  romajiTitle?: string | null;
  format?: MediaFormat | null;
  seasonYear?: number | null;
  resolver: AnimeWorldResolverFn;
}): Promise<ExecuteFailoverOutcome> {
  const {
    currentState,
    snapshot,
    animeTitle,
    romajiTitle,
    format,
    seasonYear,
    resolver,
  } = params;

  const baseState: FailoverSessionState = {
    ...currentState,
    attempted: true,
    savedSnapshot: snapshot,
  };

  if (!animeTitle && !romajiTitle) {
    const errMsg = `Episode ${snapshot.episodeNumber} could not be matched on AnimeWorld India because anime metadata is unavailable.`;
    return {
      switched: false,
      resumePosition: snapshot.playbackPosition,
      fallbackError: {
        statusCode: 404,
        endpointUrl: '/api/anime-world-india/v1/search.php',
        message: errMsg,
      },
      nextState: {
        ...baseState,
        status: 'failed',
        bannerMessage: null,
        errorDetail: errMsg,
      },
    };
  }

  try {
    logFailoverDiagnostic('AnimeWorld India resolver called', {
      animeId: snapshot.animeId,
      episodeId: snapshot.episodeId,
      episodeNumber: snapshot.episodeNumber,
      audioMode: snapshot.audioMode,
      animeTitle: animeTitle || romajiTitle,
      playbackPosition: snapshot.playbackPosition,
    });

    const res = await resolver({
      title: animeTitle,
      romajiTitle,
      format,
      seasonYear,
      episodeNumber: snapshot.episodeNumber,
      preferHindi: false,
      preferLang: snapshot.audioMode,
      strictVerification: true,
    });

    if (res.data && res.data.sources.length > 0) {
      logFailoverDiagnostic('Fallback source successfully resolved', {
        animeId: snapshot.animeId,
        episodeNumber: snapshot.episodeNumber,
        matchedAnimeTitle: res.data.matchedAnimeTitle,
        matchedEpisodeNumber: res.data.matchedEpisodeNumber,
        matchedSeasonName: res.data.matchedSeasonName,
        sourceCount: res.data.sources.length,
        primaryType: res.data.sources[0]?.type,
      });
      return {
        switched: true,
        fallbackStream: res.data,
        resumePosition: snapshot.playbackPosition,
        nextState: {
          ...baseState,
          status: 'switched',
          bannerMessage: FAILOVER_SWITCHING_NOTICE,
          errorDetail: null,
        },
      };
    }

    const unavailableReason =
      res.error?.message ||
      `Episode ${snapshot.episodeNumber} is unavailable on AnimeWorld India.`;

    return {
      switched: false,
      resumePosition: snapshot.playbackPosition,
      fallbackError: res.error || {
        statusCode: 404,
        endpointUrl: '/api/anime-world-india/v1/stream.php',
        message: unavailableReason,
      },
      nextState: {
        ...baseState,
        status: 'failed',
        bannerMessage: null,
        errorDetail: unavailableReason,
      },
    };
  } catch (err) {
    const errMsg =
      err instanceof Error
        ? err.message
        : `Episode ${snapshot.episodeNumber} could not be loaded from AnimeWorld India.`;
    return {
      switched: false,
      resumePosition: snapshot.playbackPosition,
      fallbackError: {
        statusCode: 502,
        endpointUrl: '/api/anime-world-india/v1/stream.php',
        message: errMsg,
      },
      nextState: {
        ...baseState,
        status: 'failed',
        bannerMessage: null,
        errorDetail: errMsg,
      },
    };
  }
}

export interface PlaybackProgressStallState {
  lastObservedTime: number;
  accumulatedStallMs: number;
  nudged: boolean;
  triggered: boolean;
}

export interface PlaybackProgressSample {
  currentTime: number;
  deltaMs: number;
  hasMediaReady: boolean;
  isVideoPaused: boolean;
  isUserPaused: boolean;
  isEnded: boolean;
  isSeeking: boolean;
  isTabVisible: boolean;
}

export function createPlaybackProgressStallState(initialTime = 0): PlaybackProgressStallState {
  return {
    lastObservedTime: Number.isFinite(initialTime) && initialTime >= 0 ? initialTime : 0,
    accumulatedStallMs: 0,
    nudged: false,
    triggered: false,
  };
}

export function evaluatePlaybackProgressSample(
  state: PlaybackProgressStallState,
  sample: PlaybackProgressSample,
  thresholds: { nudgeMs?: number; failMs?: number } = {}
): { nextState: PlaybackProgressStallState; action: 'none' | 'nudge' | 'fail' } {
  if (state.triggered) {
    return { nextState: state, action: 'none' };
  }

  const nudgeMs = thresholds.nudgeMs ?? 4000;
  const failMs = thresholds.failMs ?? 8000;
  const safeTime = Number.isFinite(sample.currentTime) && sample.currentTime >= 0 ? sample.currentTime : 0;

  // Exclude paused, seeking, unready media, ended, and backgrounded tabs cleanly
  if (
    !sample.hasMediaReady ||
    sample.isUserPaused ||
    sample.isVideoPaused ||
    sample.isEnded ||
    sample.isSeeking ||
    !sample.isTabVisible
  ) {
    return {
      nextState: {
        lastObservedTime: safeTime,
        accumulatedStallMs: 0,
        nudged: false,
        triggered: false,
      },
      action: 'none',
    };
  }

  if (Math.abs(safeTime - state.lastObservedTime) >= 0.15) {
    return {
      nextState: {
        lastObservedTime: safeTime,
        accumulatedStallMs: 0,
        nudged: false,
        triggered: false,
      },
      action: 'none',
    };
  }

  const boundedDeltaMs = Math.min(2000, Math.max(0, Number.isFinite(sample.deltaMs) ? sample.deltaMs : 0));
  const nextStallMs = state.accumulatedStallMs + boundedDeltaMs;

  if (nextStallMs >= failMs) {
    return {
      nextState: {
        ...state,
        accumulatedStallMs: nextStallMs,
        triggered: true,
      },
      action: 'fail',
    };
  }

  if (nextStallMs >= nudgeMs && !state.nudged) {
    return {
      nextState: {
        ...state,
        accumulatedStallMs: nextStallMs,
        nudged: true,
      },
      action: 'nudge',
    };
  }

  return {
    nextState: {
      ...state,
      accumulatedStallMs: nextStallMs,
    },
    action: 'none',
  };
}

export interface WatchStreamLoadRecord {
  targetKey: string;
  waitingForMeta: boolean;
}

export function shouldExecuteWatchStreamLoad(params: {
  targetKey: string;
  force: boolean;
  lastRecord: WatchStreamLoadRecord | null;
  hasAnimeMeta: boolean;
  loadingEpisodes: boolean;
  animeLoadError: string | null;
  requiresMetadataBeforeStream: boolean;
}): { shouldRun: boolean; waitForMeta: boolean } {
  const {
    targetKey,
    force,
    lastRecord,
    hasAnimeMeta,
    loadingEpisodes,
    animeLoadError,
    requiresMetadataBeforeStream,
  } = params;

  if (force) {
    return { shouldRun: true, waitForMeta: false };
  }

  if (lastRecord && lastRecord.targetKey === targetKey) {
    // Only re-run automatically for the SAME (episodeSessionKey, server) if it previously deferred for metadata
    if (!lastRecord.waitingForMeta) {
      return { shouldRun: false, waitForMeta: false };
    }
    if (requiresMetadataBeforeStream && !hasAnimeMeta && loadingEpisodes && !animeLoadError) {
      return { shouldRun: false, waitForMeta: true };
    }
    if (requiresMetadataBeforeStream && !hasAnimeMeta && !animeLoadError) {
      return { shouldRun: false, waitForMeta: true };
    }
    return { shouldRun: true, waitForMeta: false };
  }

  if (requiresMetadataBeforeStream && !hasAnimeMeta && (loadingEpisodes || !animeLoadError)) {
    return { shouldRun: true, waitForMeta: true };
  }

  return { shouldRun: true, waitForMeta: false };
}
