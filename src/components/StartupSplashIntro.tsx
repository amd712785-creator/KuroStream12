import React, { useEffect, useState } from 'react';
import { ASSETS } from '@/src/config/env';

const INTRO_SESSION_KEY = 'cineflix_startup_intro_seen_v1';
const SPACE_EARTH_BG = '/assets/aistudio/file_00000000999882089d492d084054ac05_140a1175.png';
const LOGO_SRC = ASSETS.officialLogo;

let hasPlayedInCurrentProcess = false;

function shouldShowIntroOnLaunch(): boolean {
  if (typeof window === 'undefined') return false;
  if (hasPlayedInCurrentProcess) return false;

  try {
    if (window.sessionStorage.getItem(INTRO_SESSION_KEY) === '1') {
      return false;
    }
  } catch {
    // ignore storage errors
  }

  return true;
}

export const StartupSplashIntro: React.FC = () => {
  const [visible, setVisible] = useState<boolean>(() => shouldShowIntroOnLaunch());
  const [exiting, setExiting] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    if (!visible) return;

    hasPlayedInCurrentProcess = true;
    try {
      window.sessionStorage.setItem(INTRO_SESSION_KEY, '1');
    } catch {
      // ignore storage errors
    }

    const mediaQuery =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    const prefersReduced = Boolean(mediaQuery?.matches);
    setReducedMotion(prefersReduced);

    // Smooth entry and service initialization sync (~900ms total)
    const exitStartMs = prefersReduced ? 220 : 680;
    const unmountMs = prefersReduced ? 400 : 950;

    const exitTimer = window.setTimeout(() => {
      setExiting(true);
    }, exitStartMs);

    const doneTimer = window.setTimeout(() => {
      setVisible(false);
    }, unmountMs);

    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-[120] flex items-center justify-center overflow-hidden bg-black select-none transition-opacity duration-300 ${
        exiting ? 'pointer-events-none opacity-0 scale-[1.02]' : 'opacity-100'
      }`}
      style={{
        paddingTop: 'env(safe-area-inset-top)',
        paddingBottom: 'env(safe-area-inset-bottom)',
        paddingLeft: 'env(safe-area-inset-left)',
        paddingRight: 'env(safe-area-inset-right)',
      }}
    >
      {/* 4K Space & Earth Splash Background Image with subtle drift & high fidelity */}
      <div className="absolute inset-0 overflow-hidden bg-black">
        <img
          src={SPACE_EARTH_BG}
          alt="CINEFLIX Space & Earth"
          loading="eager"
          decoding="async"
          draggable={false}
          className={`h-full w-full object-cover object-center ${
            reducedMotion ? '' : 'scale-105 animate-[pulse_6s_ease-in-out_infinite]'
          }`}
          style={{
            willChange: 'transform',
          }}
        />
        {/* Immersive cinematic vignette overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/30 to-black/60 pointer-events-none" />
      </div>

      {/* Subtle Star Twinkle & Bottom Red Light Waves */}
      {!reducedMotion && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_80%_at_50%_30%,rgba(239,68,68,0.12),transparent_70%)] animate-pulse" />
          <div className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-red-600/25 via-red-600/10 to-transparent blur-2xl animate-[pulse_4s_ease-in-out_infinite]" />
        </div>
      )}

      {/* Content Container */}
      <div className="relative z-10 flex h-full w-full flex-col items-center justify-between py-12 px-6">
        <div aria-hidden="true" className="h-6" />

        <div className="flex flex-col items-center text-center">
          <div className="relative flex flex-col items-center">
            {/* Cinematic Logo Glow Halo */}
            <div
              className="pointer-events-none absolute -inset-10 rounded-full opacity-75 blur-2xl animate-pulse"
              style={{
                background:
                  'radial-gradient(circle, rgba(239, 68, 68, 0.45) 0%, rgba(220, 38, 38, 0.22) 50%, transparent 75%)',
              }}
            />

            {/* Official CINEFLIX Logo Emblem */}
            <div className="relative h-28 w-28 sm:h-32 sm:w-32 overflow-hidden rounded-[26px] border border-red-500/50 bg-black shadow-[0_0_36px_rgba(239,68,68,0.55),0_0_16px_rgba(255,255,255,0.15)] transform transition-transform hover:scale-105">
              <img
                src={LOGO_SRC}
                alt="CINEFLIX Logo"
                loading="eager"
                decoding="async"
                draggable={false}
                className="h-full w-full object-cover object-center"
              />
            </div>
          </div>

          <h1 className="mt-6 font-display text-3xl sm:text-4xl font-black tracking-tight text-white drop-shadow-[0_4px_20px_rgba(0,0,0,0.9)]">
            <span>CINE</span>
            <span className="text-red-500">FLIX</span>
          </h1>

          <p className="mt-1.5 text-xs sm:text-sm font-semibold tracking-[0.2em] text-slate-200 uppercase drop-shadow">
            Movies <span className="text-red-500">•</span> Anime <span className="text-red-500">•</span> Series
          </p>
        </div>

        {/* Bottom Smooth Loading Indicator */}
        <div className="flex flex-col items-center gap-2.5">
          <div className="h-7 w-7 rounded-full border-[3px] border-white/20 border-t-red-500 border-r-red-400 animate-spin" />
          <span className="text-[11px] font-medium tracking-wider text-slate-300/80">Initializing CINEFLIX...</span>
        </div>
      </div>
    </div>
  );
};
