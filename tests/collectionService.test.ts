import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildContinueWatchingList,
  buildOrderedFranchiseSeasons,
  dedupeAnimeById,
  filterAndSortCollection,
  formatDurationLabel,
  formatProgressTime,
  isMovieFormat,
  isSeriesFormat,
  resolveEpisodeDuration,
} from '@/src/services/collectionUtils';
import type { AnimeDetail, AnimeSummary, WatchHistoryItem } from '@/src/types/anime';

function makeAnime(overrides: Partial<AnimeSummary>): AnimeSummary {
  return {
    id: 1,
    title: { romaji: 'Sample Anime', english: 'Sample Anime' },
    coverImage: { large: 'https://example.com/poster.jpg' },
    format: 'TV',
    status: 'FINISHED',
    episodes: 12,
    duration: 24,
    seasonYear: 2023,
    averageScore: 80,
    popularity: 10000,
    genres: ['Action'],
    ...overrides,
  };
}

test('dedupeAnimeById removes duplicate anime IDs and keeps first occurrence order', () => {
  const input = [
    makeAnime({ id: 10, popularity: 5000 }),
    makeAnime({ id: 20 }),
    makeAnime({ id: 10, popularity: 9999 }),
    makeAnime({ id: 30 }),
  ];
  const res = dedupeAnimeById(input);
  assert.deepEqual(
    res.map((a) => a.id),
    [10, 20, 30]
  );
  assert.equal(res[0].popularity, 5000);
});

test('isSeriesFormat and isMovieFormat cleanly separate series formats from movies', () => {
  assert.equal(isSeriesFormat('TV'), true);
  assert.equal(isSeriesFormat('TV_SHORT'), true);
  assert.equal(isSeriesFormat('ONA'), true);
  assert.equal(isSeriesFormat('OVA'), true);
  assert.equal(isSeriesFormat('SPECIAL'), true);
  assert.equal(isSeriesFormat('MOVIE'), false);
  assert.equal(isSeriesFormat('MUSIC'), false);

  assert.equal(isMovieFormat('MOVIE'), true);
  assert.equal(isMovieFormat('TV'), false);
});

test('filterAndSortCollection filters by format, genre, query and sorts accurately', () => {
  const catalog: AnimeSummary[] = [
    makeAnime({
      id: 1,
      title: { english: 'Demon Slayer', romaji: 'Kimetsu no Yaiba' },
      format: 'TV',
      genres: ['Action', 'Fantasy'],
      averageScore: 85,
      seasonYear: 2019,
      popularity: 90000,
    }),
    makeAnime({
      id: 2,
      title: { english: 'Your Name', romaji: 'Kimi no Na wa.' },
      format: 'MOVIE',
      genres: ['Drama', 'Romance'],
      averageScore: 91,
      seasonYear: 2016,
      popularity: 120000,
    }),
    makeAnime({
      id: 3,
      title: { english: 'Frieren', romaji: 'Sousou no Frieren' },
      format: 'TV',
      genres: ['Adventure', 'Fantasy'],
      averageScore: 93,
      seasonYear: 2023,
      popularity: 80000,
    }),
  ];

  const onlyMovies = filterAndSortCollection(catalog, { formatFilter: 'movies' });
  assert.deepEqual(
    onlyMovies.map((m) => m.id),
    [2]
  );

  const fantasySeriesByScore = filterAndSortCollection(catalog, {
    formatFilter: 'series',
    genre: 'Fantasy',
    sort: 'score',
  });
  assert.deepEqual(
    fantasySeriesByScore.map((s) => s.id),
    [3, 1]
  );

  const queryByRomaji = filterAndSortCollection(catalog, {
    query: 'kimetsu',
  });
  assert.deepEqual(
    queryByRomaji.map((s) => s.id),
    [1]
  );

  const sortedRecent = filterAndSortCollection(catalog, { sort: 'recent' });
  assert.deepEqual(
    sortedRecent.map((s) => s.id),
    [3, 1, 2]
  );

  const sortedTitle = filterAndSortCollection(catalog, { sort: 'title' });
  assert.deepEqual(
    sortedTitle.map((s) => s.id),
    [1, 3, 2]
  );
});

test('buildOrderedFranchiseSeasons sorts PREQUEL -> Current -> SEQUEL -> Movie and ignores manga', () => {
  const currentSeason: AnimeDetail = {
    ...makeAnime({
      id: 202,
      title: { english: 'Jujutsu Kaisen Season 2', romaji: 'Jujutsu Kaisen 2nd Season' },
      format: 'TV',
      seasonYear: 2023,
      episodes: 23,
    }),
    relations: {
      edges: [
        {
          relationType: 'SEQUEL',
          node: makeAnime({
            id: 203,
            title: { english: 'Jujutsu Kaisen Season 3' },
            format: 'TV',
            seasonYear: 2025,
            episodes: null,
          }),
        },
        {
          relationType: 'PREQUEL',
          node: makeAnime({
            id: 200,
            title: { english: 'Jujutsu Kaisen 0' },
            format: 'MOVIE',
            seasonYear: 2021,
            episodes: 1,
          }),
        },
        {
          relationType: 'PREQUEL',
          node: makeAnime({
            id: 201,
            title: { english: 'Jujutsu Kaisen' },
            format: 'TV',
            seasonYear: 2020,
            episodes: 24,
          }),
        },
        {
          relationType: 'ADAPTATION',
          node: makeAnime({
            id: 999,
            title: { english: 'Jujutsu Kaisen Manga' },
            format: 'MANGA',
            seasonYear: 2018,
          }),
        },
      ],
    },
  };

  const ordered = buildOrderedFranchiseSeasons(currentSeason);

  assert.deepEqual(
    ordered.map((s) => ({ id: s.id, label: s.label, isCurrent: s.isCurrent })),
    [
      { id: 201, label: 'Season 1', isCurrent: false },
      { id: 202, label: 'Season 2', isCurrent: true },
      { id: 203, label: 'Season 3', isCurrent: false },
      { id: 200, label: 'Movie', isCurrent: false },
    ]
  );
});

test('buildContinueWatchingList splits active progress from completed items and deduplicates', () => {
  const history: WatchHistoryItem[] = [
    {
      animeId: 101,
      title: 'Solo Leveling',
      coverImage: 'https://example.com/sl.jpg',
      episodeId: 'solo-ep-5',
      episodeNumber: 5,
      episodeTitle: 'A Pretty Good Deal',
      serverName: 'KuroStream Global',
      progressSeconds: 720,
      durationSeconds: 1440,
      audioMode: 'sub',
      updatedAt: 3000,
    },
    {
      animeId: 101,
      title: 'Solo Leveling',
      coverImage: 'https://example.com/sl.jpg',
      episodeId: 'solo-ep-4',
      episodeNumber: 4,
      serverName: 'KuroStream Global',
      progressSeconds: 1400,
      durationSeconds: 1440,
      audioMode: 'sub',
      updatedAt: 1000,
    },
    {
      animeId: 102,
      title: 'Suzume',
      coverImage: 'https://example.com/suzume.jpg',
      episodeId: 'suzume-ep-1',
      episodeNumber: 1,
      serverName: 'KuroStream Global',
      progressSeconds: 7250,
      durationSeconds: 7320,
      audioMode: 'sub',
      updatedAt: 2000,
    },
  ];

  const { continueWatching, recentlyWatched } = buildContinueWatchingList(history);

  assert.equal(recentlyWatched.length, 2);
  assert.equal(recentlyWatched[0].animeId, 101);
  assert.equal(recentlyWatched[1].animeId, 102);

  assert.equal(continueWatching.length, 1);
  assert.equal(continueWatching[0].animeId, 101);
  assert.equal(continueWatching[0].progressPercent, 50);
  assert.equal(continueWatching[0].watchUrl, '/watch/101/solo-ep-5?ep=5');
});

test('duration and progress formatters handle episodes and movies', () => {
  assert.equal(formatDurationLabel(24), '24m');
  assert.equal(formatDurationLabel(122), '2h 2m');
  assert.equal(formatDurationLabel(null), null);
  assert.equal(formatProgressTime(125), '2:05');
  assert.equal(resolveEpisodeDuration({ runtime: 25 }, 24), '25m');
  assert.equal(resolveEpisodeDuration({ runtime: null }, 24), '24m');
  assert.equal(resolveEpisodeDuration({ runtime: undefined }, null), null);
});
