import React, { useEffect, useState } from 'react';
import { ASSETS } from '@/src/config/env';

const INTRO_SESSION_KEY = 'cineflix_startup_intro_seen_v1';
const LOGO_SRC = ASSETS.officialLogo;

interface ParticleSpec {
  id: number;
  left: string;
  bottom: string;
  size: number;
  delay: string;
  duration: string;
  tone: 'crimson' | 'white';
}

interface OrbitalParticleSpec {
  id: number;
  left: string;
  top: string;
  size: number;
  delay: string;
  tx: string;
  ty: string;
  tone: 'crimson' | 'white';
}

// Lightweight ambient glow embers (GPU transform/opacity only)
const AMBIENT_PARTICLES: ParticleSpec[] = [
  { id: 1, left: '14%', bottom: '18%', size: 4, delay: '0.00s', duration: '0.9s', tone: 'crimson' },
  { id: 2, left: '28%', bottom: '14%', size: 3, delay: '0.06s', duration: '0.9s', tone: 'white' },
  { id: 3, left: '46%', bottom: '12%', size: 4, delay: '0.04s', duration: '0.9s', tone: 'crimson' },
  { id: 4, left: '66%', bottom: '15%', size: 3, delay: '0.08s', duration: '0.9s', tone: 'white' },
  { id: 5, left: '82%', bottom: '20%', size: 4, delay: '0.05s', duration: '0.9s', tone: 'crimson' },
  { id: 6, left: '18%', bottom: '68%', size: 3, delay: '0.10s', duration: '0.85s', tone: 'white' },
];

// Subtle accent sparks around the centered official logo
const ORBITAL_PARTICLES: OrbitalParticleSpec[] = [
  { id: 1, left: '10%', top: '20%', size: 4, delay: '0.22s', tx: '-14px', ty: '-16px', tone: 'crimson' },
  { id: 2, left: '90%', top: '22%', size: 4, delay: '0.26s', tx: '16px', ty: '-14px', tone: 'white' },
  { id: 3, left: '8%', top: '76%', size: 3, delay: '0.30s', tx: '-16px', ty: '12px', tone: 'white' },
  { id: 4, left: '92%', top: '74%', size: 4, delay: '0.33s', tx: '16px', ty: '12px', tone: 'crimson' },
];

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

    // Lightweight launch transition (~1.1s total) straight to Login or Home
    const exitStartMs = prefersReduced ? 260 : 780;
    const unmountMs = prefersReduced ? 460 : 1120;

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
      className={`fixed inset-0 z-[100] flex items-center justify-center overflow-hidden bg-[#000000] select-none ${
        exiting ? 'pointer-events-none kuro-splash-exit' : ''
      }`}
      style={{
        paddingTop: 'env(safe-area-inset-top)',
        paddingBottom: 'env(safe-area-inset-bottom)',
        paddingLeft: 'env(safe-area-inset-left)',
        paddingRight: 'env(safe-area-inset-right)',
      }}
    >
      {/* Subtle crimson red atmospheric lighting on pure black */}
      <div
        className={`pointer-events-none absolute -left-24 -top-24 h-[62vmax] w-[62vmax] rounded-full ${
          reducedMotion ? 'opacity-25' : 'kuro-splash-atmosphere'
        }`}
        style={{
          background:
            'radial-gradient(circle, rgba(220, 38, 38, 0.24) 0%, rgba(153, 27, 27, 0.08) 42%, rgba(0, 0, 0, 0) 72%)',
        }}
      />
      <div
        className={`pointer-events-none absolute -bottom-24 -right-24 h-[62vmax] w-[62vmax] rounded-full ${
          reducedMotion ? 'opacity-20' : 'kuro-splash-atmosphere'
        }`}
        style={{
          background:
            'radial-gradient(circle, rgba(239, 68, 68, 0.22) 0%, rgba(127, 29, 29, 0.08) 42%, rgba(0, 0, 0, 0) 72%)',
        }}
      />

      {/* Ambient crimson & white embers (GPU transform/opacity only) */}
      {!reducedMotion && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {AMBIENT_PARTICLES.map((p) => {
            const bg =
              p.tone === 'crimson' ? 'rgba(239, 68, 68, 0.88)' : 'rgba(255, 255, 255, 0.72)';
            return (
              <span
                key={p.id}
                className="kuro-splash-particle absolute rounded-full"
                style={{
                  left: p.left,
                  bottom: p.bottom,
                  width: `${p.size}px`,
                  height: `${p.size}px`,
                  backgroundColor: bg,
                  animationDelay: p.delay,
                  animationDuration: p.duration,
                }}
              />
            );
          })}
        </div>
      )}

      {/* Sleek crimson-red & white cinema light sweep */}
      {!reducedMotion && (
        <div className="kuro-splash-sweep pointer-events-none fixed inset-0 z-20 flex items-center justify-center">
          <div
            className="h-[140vh] w-28 sm:w-36 -rotate-12"
            style={{
              background:
                'linear-gradient(90deg, transparent 0%, rgba(220, 38, 38, 0.14) 30%, rgba(239, 68, 68, 0.34) 50%, rgba(255, 255, 255, 0.16) 60%, transparent 100%)',
            }}
          />
        </div>
      )}

      {/* Center Stage: Official CINEFLIX Logo + Wordmark + Tagline + Bottom Spinner */}
      <div className="relative z-10 flex h-full w-full flex-col items-center justify-between py-14 px-6">
        <div aria-hidden="true" className="h-10" />

        <div className="flex flex-col items-center">
          <div className="relative flex flex-col items-center">
            <div
              className={`pointer-events-none absolute -inset-12 rounded-full ${
                reducedMotion ? 'opacity-35' : 'kuro-splash-halo'
              }`}
              style={{
                background:
                  'radial-gradient(circle, rgba(239, 68, 68, 0.38) 0%, rgba(185, 28, 28, 0.2) 46%, rgba(0, 0, 0, 0) 74%)',
              }}
            />

            {!reducedMotion && (
              <div className="pointer-events-none absolute -inset-6">
                {ORBITAL_PARTICLES.map((p) => {
                  const bg =
                    p.tone === 'crimson' ? 'rgba(248, 113, 113, 0.94)' : 'rgba(255, 255, 255, 0.85)';
                  return (
                    <span
                      key={p.id}
                      className="kuro-splash-ring-particle absolute rounded-full"
                      style={
                        {
                          left: p.left,
                          top: p.top,
                          width: `${p.size}px`,
                          height: `${p.size}px`,
                          backgroundColor: bg,
                          animationDelay: p.delay,
                          '--tx': p.tx,
                          '--ty': p.ty,
                        } as React.CSSProperties
                      }
                    />
                  );
                })}
              </div>
            )}

            {/* Official CINEFLIX Brand Emblem */}
            <div
              className={`relative flex items-center justify-center ${
                reducedMotion ? 'kuro-splash-logo-reduced' : 'kuro-splash-logo-reveal'
              }`}
            >
              <div className="relative h-32 w-32 sm:h-36 sm:w-36 overflow-hidden rounded-[28px] border border-red-500/45 bg-black shadow-[0_0_44px_rgba(239,68,68,0.45),0_0_20px_rgba(255,255,255,0.1)]">
                <img
                  src={LOGO_SRC}
                  alt="CINEFLIX"
                  loading="eager"
                  decoding="async"
                  draggable={false}
                  className="h-full w-full object-cover object-center"
                />
              </div>
            </div>
          </div>

          <h1
            className={`mt-7 font-display text-4xl sm:text-5xl font-black tracking-tight text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.85)] ${
              reducedMotion ? 'kuro-splash-tagline-reduced' : 'kuro-splash-tagline'
            }`}
          >
            <span>CINE</span>
            <span className="text-red-500">FLIX</span>
          </h1>

          <p
            className={`mt-2 text-sm sm:text-base font-medium tracking-wider text-slate-200/90 ${
              reducedMotion ? 'kuro-splash-tagline-reduced' : 'kuro-splash-tagline'
            }`}
          >
            Movies <span className="text-red-500">•</span> Anime <span className="text-red-500">•</span> Series
          </p>
        </div>

        {/* Bottom Crimson Indicator */}
        <div className="flex flex-col items-center gap-2.5">
          <div className="h-8 w-8 rounded-full border-[3px] border-white/15 border-t-red-500 border-r-red-400 animate-spin" />
          <span className="text-xs font-medium tracking-wider text-slate-300/85">Loading...</span>
        </div>
      </div>
    </div>
  );
};

