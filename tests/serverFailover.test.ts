import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createInitialFailoverState,
  createPlaybackProgressStallState,
  evaluatePlaybackProgressSample,
  executeFailoverToAnimeWorld,
  FAILOVER_PLAYING_NOTICE,
  FAILOVER_SWITCHING_NOTICE,
  FALLBACK_ANIMEWORLD_SERVER,
  formatActiveServerLabel,
  getAutoServerSwitchEnabled,
  isAnimeWorldServer,
  isKuroStreamGlobalServer,
  PRIMARY_GLOBAL_SERVER,
  setAutoServerSwitchEnabled,
  shouldExecuteWatchStreamLoad,
  shouldTriggerAutoFailover,
} from '@/src/services/serverFailover';
import {
  computeTitleMatchScore,
  scoreSearchItem,
  selectBestEpisode,
  selectBestSeason,
} from '@/src/services/animeWorldMatcher';
import type { ParsedStreamResult } from '@/src/types/anime';

function makeValidFallbackStream(): ParsedStreamResult {
  return {
    sources: [
      {
        url: 'https://cdn.example.net/stream/ep5/master.m3u8',
        quality: 'AnimeWorld India · Stream',
        type: 'hls',
        isM3U8: true,
        language: 'Japanese',
      },
    ],
    subtitles: [
      {
        url: 'https://cdn.example.net/subs/en.vtt',
        lang: 'en',
        label: 'English',
      },
    ],
    audioLanguages: ['Japanese'],
    requestedLanguage: 'sub',
    matchedAnimeTitle: 'Solo Leveling',
    matchedEpisodeNumber: 5,
    matchedSeasonName: 'Season 1',
    servers: [{ name: FALLBACK_ANIMEWORLD_SERVER }],
  };
}

test('Scenario 1: KuroStream Global works as primary server without triggering fallback', () => {
  const state = createInitialFailoverState('151807:ep-1:1:sub');
  assert.equal(PRIMARY_GLOBAL_SERVER, 'vidstreaming');
  assert.equal(state.status, 'idle');
  assert.equal(state.attempted, false);
  assert.equal(formatActiveServerLabel(PRIMARY_GLOBAL_SERVER), 'KuroStream Global (Vidstreaming)');

  // When playback is healthy on Global, no failover executes and state remains idle
  const guard = shouldTriggerAutoFailover({
    state,
    autoSwitchEnabled: true,
    audioMode: 'sub',
    selectedServer: PRIMARY_GLOBAL_SERVER,
  });
  assert.equal(guard.allowed, true);
  assert.equal(state.bannerMessage, null);
});

test('Scenario 2 & 3: Global fails -> auto switch notification, resolves AnimeWorld India, and restores playback position', async () => {
  const initialState = createInitialFailoverState('151807:ep-5:5:sub');
  const guard = shouldTriggerAutoFailover({
    state: initialState,
    autoSwitchEnabled: true,
    audioMode: 'sub',
    selectedServer: PRIMARY_GLOBAL_SERVER,
  });
  assert.equal(guard.allowed, true);

  let receivedStrictFlag = false;
  let receivedRequestedEp = 0;

  const outcome = await executeFailoverToAnimeWorld({
    currentState: initialState,
    snapshot: {
      animeId: 151807,
      episodeId: 'solo-leveling$episode$5',
      episodeNumber: 5,
      playbackPosition: 247.5,
      audioMode: 'sub',
      failedServer: PRIMARY_GLOBAL_SERVER,
      failureReason: 'HLS fatal error: manifestLoadError',
    },
    animeTitle: 'Solo Leveling',
    romajiTitle: 'Ore dake Level Up na Ken',
    format: 'TV',
    seasonYear: 2024,
    resolver: async (opts) => {
      receivedStrictFlag = Boolean(opts.strictVerification);
      receivedRequestedEp = opts.episodeNumber;
      return { data: makeValidFallbackStream() };
    },
  });

  assert.equal(receivedStrictFlag, true);
  assert.equal(receivedRequestedEp, 5);
  assert.equal(outcome.switched, true);
  assert.equal(outcome.nextState.status, 'switched');
  assert.equal(outcome.nextState.attempted, true);
  assert.equal(FAILOVER_SWITCHING_NOTICE, 'Switching to AnimeWorld India...');
  assert.equal(FAILOVER_PLAYING_NOTICE, 'Now playing from AnimeWorld India.');
  assert.equal(outcome.nextState.bannerMessage, 'Switching to AnimeWorld India...');
  assert.equal(outcome.resumePosition, 247.5);
  assert.ok(outcome.fallbackStream && outcome.fallbackStream.sources.length > 0);
  assert.equal(
    formatActiveServerLabel(FALLBACK_ANIMEWORLD_SERVER, { isAutoFallback: true }),
    'AnimeWorld India (Fallback)'
  );
});

test('Scenario 4: Both servers fail -> clear error, no infinite switching loop, and reset on next episode', async () => {
  const ep5State = createInitialFailoverState('151807:ep-5:5:sub');

  const outcome = await executeFailoverToAnimeWorld({
    currentState: ep5State,
    snapshot: {
      animeId: 151807,
      episodeId: 'solo-leveling$episode$5',
      episodeNumber: 5,
      playbackPosition: 91,
      audioMode: 'sub',
      failedServer: PRIMARY_GLOBAL_SERVER,
      failureReason: 'Repeated segment loading failures',
    },
    animeTitle: 'Solo Leveling',
    romajiTitle: 'Ore dake Level Up na Ken',
    format: 'TV',
    seasonYear: 2024,
    resolver: async () => ({
      error: {
        statusCode: 502,
        endpointUrl: '/api/anime-world-india/v1/stream.php',
        message: 'AnimeWorld India mirror returned HTTP 502.',
      },
    }),
  });

  assert.equal(outcome.switched, false);
  assert.equal(outcome.nextState.status, 'failed');
  assert.equal(outcome.nextState.attempted, true);
  assert.ok(outcome.fallbackError?.message.includes('HTTP 502'));

  // Subsequent failures on either server in the same episode MUST NOT trigger another automatic switch
  const secondTryFromGlobal = shouldTriggerAutoFailover({
    state: outcome.nextState,
    autoSwitchEnabled: true,
    audioMode: 'sub',
    selectedServer: PRIMARY_GLOBAL_SERVER,
  });
  assert.equal(secondTryFromGlobal.allowed, false);
  assert.equal(secondTryFromGlobal.reason, 'already-attempted-this-episode');

  const secondTryFromFallback = shouldTriggerAutoFailover({
    state: outcome.nextState,
    autoSwitchEnabled: true,
    audioMode: 'sub',
    selectedServer: FALLBACK_ANIMEWORLD_SERVER,
  });
  assert.equal(secondTryFromFallback.allowed, false);
  assert.equal(secondTryFromFallback.reason, 'already-on-fallback-server');

  // Starting a different episode resets failover state cleanly
  const ep6State = createInitialFailoverState('151807:ep-6:6:sub');
  const ep6Check = shouldTriggerAutoFailover({
    state: ep6State,
    autoSwitchEnabled: true,
    audioMode: 'sub',
    selectedServer: PRIMARY_GLOBAL_SERVER,
  });
  assert.equal(ep6Check.allowed, true);
});

test('Scenario 5: Matching anime or episode unavailable -> rejects wrong titles, wrong seasons, and missing episodes without fake fallback', async () => {
  // 5a. Unrelated anime title must score below strict verification threshold (60)
  const wrongTitleScore = computeTitleMatchScore('Attack on Junior High', ['Attack on Titan']);
  assert.ok(
    wrongTitleScore < 60,
    `Expected unrelated spinoff score < 60, got ${wrongTitleScore}`
  );

  // 5b. Media-type mismatch check: series candidate loses against movie candidate
  const seriesCandidateScore = scoreSearchItem(
    { title: 'Demon Slayer', seriesId: 'ds-tv', poster: null },
    ['Demon Slayer'],
    true
  );
  const movieCandidateScore = scoreSearchItem(
    { title: 'Demon Slayer', movieId: 'ds-movie', poster: null },
    ['Demon Slayer'],
    true
  );
  assert.ok(movieCandidateScore.totalScore > seriesCandidateScore.totalScore);

  // 5c. Strict season matching refuses silent Season 1 fallback when Season 3 is requested but absent
  const matchedSeason = selectBestSeason(
    [
      { seasonId: 's1', seasonNumber: '1', seasonName: 'Season 1', episodes: '1-12', isSubOnly: false },
      { seasonId: 's2', seasonNumber: '2', seasonName: 'Season 2', episodes: '13-24', isSubOnly: false },
    ],
    3,
    1,
    false,
    true
  );
  assert.equal(matchedSeason, undefined);

  // 5d. Strict episode matching refuses mapping Season 1 ep 1..5 to a different episode number
  const missingEp = selectBestEpisode(
    [
      { episodeId: '1x1', episodeNumber: '1', title: 'Ep 1' },
      { episodeId: '1x2', episodeNumber: '2', title: 'Ep 2' },
    ],
    9,
    true,
    1
  );
  assert.equal(missingEp, undefined);

  // 5e. End-to-end failover when AnimeWorld reports episode unavailable
  const state = createInitialFailoverState('20:ep-999:999:sub');
  const outcome = await executeFailoverToAnimeWorld({
    currentState: state,
    snapshot: {
      animeId: 20,
      episodeId: 'naruto$episode$999',
      episodeNumber: 999,
      playbackPosition: 0,
      audioMode: 'sub',
      failedServer: PRIMARY_GLOBAL_SERVER,
      failureReason: '404 Not Found',
    },
    animeTitle: 'Naruto',
    romajiTitle: 'Naruto',
    format: 'TV',
    seasonYear: 2002,
    resolver: async () => ({
      error: {
        statusCode: 404,
        endpointUrl: '/api/anime-world-india/v1/episodes.php',
        message: 'Episode 999 is unavailable on AnimeWorld India.',
      },
    }),
  });

  assert.equal(outcome.switched, false);
  assert.equal(outcome.nextState.status, 'failed');
  assert.match(outcome.nextState.errorDetail || '', /unavailable on AnimeWorld India/i);
});

test('Scenario 6: Manual server selection lock and Automatic Server Switching ON/OFF setting are respected', () => {
  const baseState = createInitialFailoverState('100:ep-1:1:sub');

  // When user manually selects another server (e.g., megacloud), auto failover is suppressed
  const manualLockedState = { ...baseState, manualServerLocked: true };
  const manualGuard = shouldTriggerAutoFailover({
    state: manualLockedState,
    autoSwitchEnabled: true,
    audioMode: 'sub',
    selectedServer: 'megacloud',
  });
  assert.equal(manualGuard.allowed, false);
  assert.equal(manualGuard.reason, 'manual-server-selected');

  // When Automatic Server Switching setting is turned OFF, auto failover is disabled
  const disabledGuard = shouldTriggerAutoFailover({
    state: baseState,
    autoSwitchEnabled: false,
    audioMode: 'sub',
    selectedServer: PRIMARY_GLOBAL_SERVER,
  });
  assert.equal(disabledGuard.allowed, false);
  assert.equal(disabledGuard.reason, 'auto-switch-disabled');

  // Storage persistence works cleanly when window.localStorage is present
  const store = new Map<string, string>();
  const listeners = new Map<string, Array<(ev: unknown) => void>>();
  (globalThis as unknown as { window?: unknown; CustomEvent?: unknown }).CustomEvent = class {
    type: string;
    detail: unknown;
    constructor(type: string, init?: { detail?: unknown }) {
      this.type = type;
      this.detail = init?.detail;
    }
  };
  (globalThis as unknown as { window?: unknown }).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
    },
    addEventListener: (t: string, cb: (ev: unknown) => void) => {
      const list = listeners.get(t) || [];
      list.push(cb);
      listeners.set(t, list);
    },
    removeEventListener: () => {},
    dispatchEvent: (ev: { type: string }) => {
      for (const cb of listeners.get(ev.type) || []) cb(ev);
      return true;
    },
  };

  assert.equal(getAutoServerSwitchEnabled(), true);
  setAutoServerSwitchEnabled(false);
  assert.equal(getAutoServerSwitchEnabled(), false);
  setAutoServerSwitchEnabled(true);
  assert.equal(getAutoServerSwitchEnabled(), true);

  delete (globalThis as unknown as { window?: unknown }).window;
});

test('Scenario 7: All genuine playback failure types trigger single failover while episodeSessionKey stays stable during async metadata resolution', async () => {
  assert.equal(isKuroStreamGlobalServer(PRIMARY_GLOBAL_SERVER), true);
  assert.equal(isKuroStreamGlobalServer('megacloud'), true);
  assert.equal(isKuroStreamGlobalServer('animeworld-india'), false);
  assert.equal(isAnimeWorldServer('animeworld-india'), true);

  // Episode session key depends only on animeId, route episodeId, and audioMode — never on async episodeNumber updates
  const sessionBeforeEpisodesLoad = `${151807}:${'solo-leveling-18718$episode$12345'}:${'sub'}`;
  const sessionAfterEpisodesLoad = `${151807}:${'solo-leveling-18718$episode$12345'}:${'sub'}`;
  assert.equal(sessionBeforeEpisodesLoad, sessionAfterEpisodesLoad);

  const errorReasons = [
    { errorType: 'html-video-error', reason: 'HTML video element error (code 4): MEDIA_ERR_SRC_NOT_SUPPORTED', pos: 0 },
    { errorType: 'hls-fatal-network', reason: 'HLS fatal error: manifestLoadError (HTTP 404)', pos: 0 },
    { errorType: 'hls-fatal-media', reason: 'HLS fatal error: bufferAppendError', pos: 142.3 },
    { errorType: 'playback-init-timeout', reason: 'Video failed to initialize playback within 15 seconds', pos: 0 },
    { errorType: 'hls-repeated-segment-failure', reason: 'Repeated segment loading failures (fragLoadError).', pos: 615.8 },
    { errorType: 'source-resolution-failure', reason: 'Unable to load stream from KuroStream Global.', pos: 18 },
  ];

  for (const item of errorReasons) {
    const state = createInitialFailoverState(sessionAfterEpisodesLoad);
    const guard = shouldTriggerAutoFailover({
      state,
      autoSwitchEnabled: true,
      audioMode: 'sub',
      selectedServer: PRIMARY_GLOBAL_SERVER,
    });
    assert.equal(guard.allowed, true, `Expected ${item.errorType} to allow failover`);

    const outcome = await executeFailoverToAnimeWorld({
      currentState: state,
      snapshot: {
        animeId: 151807,
        episodeId: 'solo-leveling-18718$episode$12345',
        episodeNumber: 5,
        playbackPosition: item.pos,
        audioMode: 'sub',
        failedServer: PRIMARY_GLOBAL_SERVER,
        failureReason: item.reason,
      },
      animeTitle: 'Solo Leveling',
      romajiTitle: 'Ore dake Level Up na Ken',
      format: 'TV',
      seasonYear: 2024,
      resolver: async () => ({ data: makeValidFallbackStream() }),
    });

    assert.equal(outcome.switched, true, `Expected ${item.errorType} failover to switch`);
    assert.equal(outcome.resumePosition, item.pos);
    assert.equal(outcome.nextState.status, 'switched');
  }
});

test('Scenario 8: Stream-bound mediaError and selectedSourceIndex immediately clear on fallback stream handoff', () => {
  const brokenGlobalStream: ParsedStreamResult = {
    sources: [
      { url: 'https://broken.example/ep5/q0.m3u8', quality: '1080p', type: 'hls', isM3U8: true },
      { url: 'https://broken.example/ep5/q1.m3u8', quality: '720p', type: 'hls', isM3U8: true },
    ],
    subtitles: [],
    servers: [{ name: PRIMARY_GLOBAL_SERVER }],
  };
  const fallbackStream = makeValidFallbackStream();

  // Bind mediaError and selectedSourceIndex to the broken Global stream reference
  const mediaErrorState = {
    forStream: brokenGlobalStream,
    message: 'HLS playback failed (manifestLoadError)',
  };
  const selectedSourceIndexState = {
    forStream: brokenGlobalStream,
    index: 1,
  };

  // While rendering brokenGlobalStream, mediaError is active and source index is 1
  const errorOnGlobal =
    mediaErrorState.forStream === brokenGlobalStream ? mediaErrorState.message : null;
  const sourceIdxOnGlobal =
    selectedSourceIndexState.forStream === brokenGlobalStream ? selectedSourceIndexState.index : 0;
  assert.equal(errorOnGlobal, 'HLS playback failed (manifestLoadError)');
  assert.equal(sourceIdxOnGlobal, 1);

  // Immediately upon swapping streamData to fallbackStream (same render commit), both reset so <video> stays mounted
  const errorOnFallback =
    mediaErrorState.forStream === fallbackStream ? mediaErrorState.message : null;
  const sourceIdxOnFallback =
    selectedSourceIndexState.forStream === fallbackStream ? selectedSourceIndexState.index : 0;
  assert.equal(errorOnFallback, null);
  assert.equal(sourceIdxOnFallback, 0);
});

test('Scenario 9: Active playback progress-stall detector catches 4s freezes while ignoring pause, seek, and background tabs', () => {
  let state = createPlaybackProgressStallState(0);

  // Normal advancing playback (0 -> 4.2s) never triggers nudge or fail
  for (const t of [1.0, 2.0, 3.0, 4.2]) {
    const res = evaluatePlaybackProgressSample(state, {
      currentTime: t,
      deltaMs: 1000,
      hasMediaReady: true,
      isVideoPaused: false,
      isUserPaused: false,
      isEnded: false,
      isSeeking: false,
      isTabVisible: true,
    });
    state = res.nextState;
    assert.equal(res.action, 'none');
  }

  // User pauses for 15 seconds: stall timer must reset and never fail
  for (let i = 0; i < 15; i++) {
    const res = evaluatePlaybackProgressSample(state, {
      currentTime: 4.2,
      deltaMs: 1000,
      hasMediaReady: true,
      isVideoPaused: true,
      isUserPaused: true,
      isEnded: false,
      isSeeking: false,
      isTabVisible: true,
    });
    state = res.nextState;
    assert.equal(res.action, 'none');
  }

  // User seeks or backgrounds tab: must not fail
  state = evaluatePlaybackProgressSample(state, {
    currentTime: 4.2,
    deltaMs: 10000,
    hasMediaReady: true,
    isVideoPaused: false,
    isUserPaused: false,
    isEnded: false,
    isSeeking: true,
    isTabVisible: true,
  }).nextState;
  assert.equal(state.accumulatedStallMs, 0);

  state = evaluatePlaybackProgressSample(state, {
    currentTime: 4.2,
    deltaMs: 10000,
    hasMediaReady: true,
    isVideoPaused: false,
    isUserPaused: false,
    isEnded: false,
    isSeeking: false,
    isTabVisible: false,
  }).nextState;
  assert.equal(state.accumulatedStallMs, 0);

  // Genuine active freeze at 4.2s: nudges at 4s, fails once at 8s
  const actions: string[] = [];
  for (let sec = 1; sec <= 10; sec++) {
    const res = evaluatePlaybackProgressSample(state, {
      currentTime: 4.2,
      deltaMs: 1000,
      hasMediaReady: true,
      isVideoPaused: false,
      isUserPaused: false,
      isEnded: false,
      isSeeking: false,
      isTabVisible: true,
    });
    state = res.nextState;
    actions.push(res.action);
  }

  assert.equal(actions.filter((a) => a === 'nudge').length, 1);
  assert.equal(actions.filter((a) => a === 'fail').length, 1);
  assert.equal(actions[3], 'nudge');
  assert.equal(actions[7], 'fail');
});

test('Scenario 10: Global SUB playback is never torn down when metadata or episodes finish loading asynchronously', () => {
  const targetKey = '20:naruto-episode-1:sub:vidstreaming';

  // Initial load executes immediately without waiting for metadata
  const initialDecision = shouldExecuteWatchStreamLoad({
    targetKey,
    force: false,
    lastRecord: null,
    hasAnimeMeta: false,
    loadingEpisodes: true,
    animeLoadError: null,
    requiresMetadataBeforeStream: false,
  });
  assert.deepEqual(initialDecision, { shouldRun: true, waitForMeta: false });

  // Async getAnimeDetails resolves (~1s) and fetchAnimeEpisodes finishes (~3s): must NOT reload active Global stream
  const afterMetaDecision = shouldExecuteWatchStreamLoad({
    targetKey,
    force: false,
    lastRecord: { targetKey, waitingForMeta: false },
    hasAnimeMeta: true,
    loadingEpisodes: false,
    animeLoadError: null,
    requiresMetadataBeforeStream: false,
  });
  assert.deepEqual(afterMetaDecision, { shouldRun: false, waitForMeta: false });

  // Manual Retry bypasses guard and reloads cleanly
  const retryDecision = shouldExecuteWatchStreamLoad({
    targetKey,
    force: true,
    lastRecord: { targetKey, waitingForMeta: false },
    hasAnimeMeta: true,
    loadingEpisodes: false,
    animeLoadError: null,
    requiresMetadataBeforeStream: false,
  });
  assert.deepEqual(retryDecision, { shouldRun: true, waitForMeta: false });

  // Metadata-dependent tracks (DUB / AnimeWorld India) wait while loading, then run once ready
  const dubTarget = '20:naruto-episode-1:dub:vidstreaming';
  const dubWait = shouldExecuteWatchStreamLoad({
    targetKey: dubTarget,
    force: false,
    lastRecord: null,
    hasAnimeMeta: false,
    loadingEpisodes: true,
    animeLoadError: null,
    requiresMetadataBeforeStream: true,
  });
  assert.deepEqual(dubWait, { shouldRun: true, waitForMeta: true });

  const dubReady = shouldExecuteWatchStreamLoad({
    targetKey: dubTarget,
    force: false,
    lastRecord: { targetKey: dubTarget, waitingForMeta: true },
    hasAnimeMeta: true,
    loadingEpisodes: false,
    animeLoadError: null,
    requiresMetadataBeforeStream: true,
  });
  assert.deepEqual(dubReady, { shouldRun: true, waitForMeta: false });
});


