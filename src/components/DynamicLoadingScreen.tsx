import React, { useMemo } from 'react';
import { ASSETS } from '@/src/config/env';
import { useLoadingTheme } from '@/src/context/LoadingThemeContext';
import type { DynamicLoadingStyleId } from '@/src/types/anime';

interface DynamicLoadingScreenProps {
  mode?: 'fullscreen' | 'overlay' | 'embedded';
  backgroundImage?: string | null;
  message?: string;
  subMessage?: string;
  progress?: number | null;
  styleOverride?: DynamicLoadingStyleId;
  forceAnimated?: boolean;
}

const DEFAULT_MESSAGES = [
  'Connecting to CINEFLIX...',
  'Loading Movies, Anime & Series...',
  'Preparing your stream...',
  'Fetching catalog assets...',
];

export const DynamicLoadingScreen: React.FC<DynamicLoadingScreenProps> = ({
  mode = 'overlay',
  backgroundImage,
  message,
  subMessage,
  progress,
  styleOverride,
  forceAnimated = false,
}) => {
  const { effectiveStyle, animationsEnabled, lightweightMode } = useLoadingTheme();
  const activeStyle = styleOverride || effectiveStyle;
  const showAnimation = (animationsEnabled || forceAnimated) && !lightweightMode;

  const fallbackMessage = useMemo(
    () => DEFAULT_MESSAGES[Math.floor(Math.random() * DEFAULT_MESSAGES.length)],
    []
  );
  const displayMessage = message || fallbackMessage;

  const isEmbedded = mode === 'embedded';
  const hasRealProgress = typeof progress === 'number' && Number.isFinite(progress);

  const containerClasses =
    mode === 'fullscreen'
      ? 'fixed inset-0 z-[9999] flex h-screen w-screen flex-col items-center justify-center overflow-hidden bg-black'
      : isEmbedded
        ? 'absolute inset-0 flex h-full w-full flex-col items-center justify-center overflow-hidden z-20 bg-black'
        : 'absolute inset-0 flex h-full w-full flex-col items-center justify-center overflow-hidden z-30 bg-black/90 backdrop-blur-xl';

  return (
    <div className={containerClasses}>
      {/* Background artwork or pure CINEFLIX black + red studio atmosphere */}
      {backgroundImage ? (
        <div className="absolute inset-0 overflow-hidden">
          <img
            src={backgroundImage}
            alt="Loading background"
            className="h-full w-full object-cover object-center filter blur-2xl scale-110 opacity-35"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black via-black/82 to-black/55" />
        </div>
      ) : (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_35%,rgba(220,38,38,0.16),rgba(0,0,0,0.96)_62%,#000000_100%)]" />
      )}

      {/* Subtle ambient crimson pulse when animations enabled */}
      {showAnimation && activeStyle !== 'minimal-dark' && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute -top-28 -left-24 h-80 w-80 rounded-full bg-red-600/16 blur-3xl animate-pulse" />
          <div className="absolute -bottom-28 -right-24 h-80 w-80 rounded-full bg-rose-700/14 blur-3xl animate-pulse" />
        </div>
      )}

      {/* Center branded CINEFLIX stage */}
      <div className="relative z-10 mx-4 flex w-full max-w-xs sm:max-w-sm flex-col items-center gap-4 rounded-[28px] border border-white/12 bg-black/80 px-7 py-6 text-center shadow-[0_24px_64px_-16px_rgba(0,0,0,0.95),0_0_40px_-18px_rgba(239,68,68,0.45)] backdrop-blur-xl">
        <div className="relative flex h-20 w-20 items-center justify-center">
          <span
            aria-hidden="true"
            className={`absolute inset-0 rounded-[24px] border-2 border-red-500/25 border-t-red-500 border-r-white/80 shadow-[0_0_24px_rgba(239,68,68,0.4)] ${
              showAnimation ? 'animate-spin' : ''
            }`}
          />
          <div className="relative h-14 w-14 overflow-hidden rounded-2xl border border-red-500/50 bg-black shadow-[0_0_24px_rgba(239,68,68,0.45)]">
            <img
              src={ASSETS.officialLogo}
              alt="CINEFLIX"
              loading="eager"
              decoding="async"
              className="h-full w-full object-cover object-center"
            />
          </div>
        </div>

        <div className="space-y-1">
          <p className="font-display text-[11px] font-black tracking-[0.22em] uppercase text-white">
            CINE<span className="text-red-500">FLIX</span>
          </p>
          <h3 className="font-display text-sm sm:text-base font-bold tracking-tight text-white">
            {displayMessage}
          </h3>
          <p className="text-xs font-medium text-slate-300/85">
            {subMessage || 'Movies • Anime • Series'}
          </p>
        </div>

        {hasRealProgress ? (
          <div className="w-full max-w-[210px] space-y-1 pt-0.5">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/12">
              <div
                className="h-full rounded-full bg-gradient-to-r from-red-600 via-red-500 to-white transition-all duration-300"
                style={{ width: `${Math.max(4, Math.min(100, progress))}%` }}
              />
            </div>
            <p className="text-[11px] font-medium text-slate-300 tabular-nums">{Math.round(progress)}%</p>
          </div>
        ) : (
          <div className="w-full max-w-[210px] pt-0.5">
            <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-white/12">
              <div
                className={`h-full w-1/2 rounded-full bg-gradient-to-r from-transparent via-red-500 to-white ${
                  showAnimation ? 'cineflix-indeterminate-bar' : 'mx-auto w-2/3 opacity-75'
                }`}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
