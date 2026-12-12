import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Film,
  Loader2,
  MonitorPlay,
  RefreshCw,
  Server,
} from 'lucide-react';
import { MOVIE_STREAM_SOURCES } from '@/src/services/movieStreamingApi';
import type {
  MovieExtractorStatusKind,
  MovieSourceHealthItem,
  MovieSourceId,
  MovieSourceOverview,
} from '@/src/types/anime';

export type MovieSourceChoice = 'animeworld' | MovieSourceId;

interface MovieSourceSelectorProps {
  selectedChoice: MovieSourceChoice;
  activeResolvedLabel?: string | null;
  loading?: boolean;
  showAnimeWorldOption?: boolean;
  animeWorldStatus?: 'available' | 'unavailable' | 'checking' | 'idle';
  sourceOverviews?: MovieSourceOverview[];
  sourceHealth?: MovieSourceHealthItem[];
  resolvedImdbId?: string | null;
  onSelectSource: (choice: MovieSourceChoice) => void;
  onRefreshProbe?: () => void;
}

function getStatusBadge(status?: MovieExtractorStatusKind | 'checking' | 'idle'): {
  label: string;
  toneClass: string;
  icon: 'ready' | 'embed' | 'offline' | 'loading';
} {
  switch (status) {
    case 'available':
      return {
        label: 'Available',
        toneClass: 'text-emerald-600 dark:text-emerald-400',
        icon: 'ready',
      };
    case 'embed_only':
      return {
        label: 'Available · Embed',
        toneClass: 'text-emerald-600 dark:text-sky-400',
        icon: 'embed',
      };
    case 'checking':
      return {
        label: 'Loading...',
        toneClass: 'text-violet-600 dark:text-violet-300',
        icon: 'loading',
      };
    case 'unavailable':
    case 'error':
      return {
        label: 'Unavailable',
        toneClass: 'text-rose-600 dark:text-rose-400',
        icon: 'offline',
      };
    default:
      return {
        label: 'Available on Tap',
        toneClass: 'text-slate-500 dark:text-slate-400',
        icon: 'embed',
      };
  }
}

export const MovieSourceSelector: React.FC<MovieSourceSelectorProps> = ({
  selectedChoice,
  activeResolvedLabel,
  loading = false,
  showAnimeWorldOption = false,
  animeWorldStatus = 'idle',
  sourceOverviews = [],
  sourceHealth = [],
  resolvedImdbId,
  onSelectSource,
  onRefreshProbe,
}) => {
  const selectedOverview = sourceOverviews.find((s) => s.id === selectedChoice);
  const selectedHealth = sourceHealth.find((s) => s.id === selectedChoice);

  return (
    <section
      aria-label="Movie Stream Sources"
      className="kuro-liquid-glass rounded-3xl p-4 sm:p-5 space-y-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl border border-violet-500/35 bg-violet-500/15 text-violet-600 dark:text-violet-300">
            <Film className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              Movie Stream Sources
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-400 truncate">
              {activeResolvedLabel
                ? `Active: ${activeResolvedLabel}`
                : 'Select a verified movie streaming source'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {resolvedImdbId && (
            <span className="font-mono text-[11px] font-semibold text-violet-700 dark:text-violet-300">
              IMDb · {resolvedImdbId}
            </span>
          )}
          {onRefreshProbe && (
            <button
              type="button"
              onClick={onRefreshProbe}
              disabled={loading}
              aria-label="Refresh movie sources"
              className="kuro-btn-glass inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Verify Source</span>
            </button>
          )}
        </div>
      </div>

      {/* Active Movie Sources Grid */}
      <div className={`grid grid-cols-1 gap-2 ${showAnimeWorldOption ? 'sm:grid-cols-2' : ''}`}>
        {showAnimeWorldOption && (
          <button
            type="button"
            onClick={() => onSelectSource('animeworld')}
            className={`flex min-h-[54px] items-center justify-between gap-3 rounded-2xl px-4 py-2.5 text-left transition ${
              selectedChoice === 'animeworld'
                ? 'kuro-btn-active text-slate-900 dark:text-white'
                : 'kuro-btn-glass text-slate-700 dark:text-slate-200'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Server className="h-4 w-4 shrink-0 text-amber-500 dark:text-amber-300" />
              <div className="min-w-0">
                <p className="text-xs font-bold truncate">AnimeWorld India</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {animeWorldStatus === 'available'
                    ? 'Available · Hindi & Multi-Audio'
                    : animeWorldStatus === 'unavailable'
                      ? 'Unavailable for this title'
                      : 'Primary Anime Movie Server'}
                </p>
              </div>
            </div>
            {selectedChoice === 'animeworld' && loading ? (
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-amber-400" />
            ) : animeWorldStatus === 'available' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
            ) : animeWorldStatus === 'unavailable' ? (
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
            ) : (
              <MonitorPlay className="h-4 w-4 shrink-0 text-amber-400/80" />
            )}
          </button>
        )}

        {MOVIE_STREAM_SOURCES.map((src) => {
          const overview = sourceOverviews.find((o) => o.id === src.id);
          const health = sourceHealth.find((h) => h.id === src.id);
          const status =
            selectedChoice === src.id && loading
              ? 'checking'
              : overview?.status || health?.status;
          const badge = getStatusBadge(status);
          const isSelected = selectedChoice === src.id;

          return (
            <button
              key={src.id}
              type="button"
              onClick={() => onSelectSource(src.id)}
              className={`flex min-h-[54px] items-center justify-between gap-3 rounded-2xl px-4 py-2.5 text-left transition ${
                isSelected
                  ? 'kuro-btn-active text-slate-900 dark:text-white'
                  : 'kuro-btn-glass text-slate-800 dark:text-slate-200'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Film className="h-4 w-4 shrink-0 text-violet-500 dark:text-violet-300" />
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold">{src.name}</p>
                  <p className={`truncate text-[11px] font-medium ${badge.toneClass}`}>
                    {badge.label}
                  </p>
                </div>
              </div>
              {badge.icon === 'loading' ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-violet-400" />
              ) : badge.icon === 'ready' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
              ) : badge.icon === 'embed' ? (
                <MonitorPlay className="h-4 w-4 shrink-0 text-sky-400" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
              )}
            </button>
          );
        })}
      </div>

      {(selectedOverview?.note || selectedHealth?.note) && (
        <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
          {selectedOverview?.note || selectedHealth?.note}
        </p>
      )}
    </section>
  );
};
