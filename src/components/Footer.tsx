import React from 'react';
import { Link } from 'react-router-dom';
import { ASSETS } from '@/src/config/env';

export const Footer: React.FC = () => {
  return (
    <footer className="mt-16 bg-white dark:bg-[var(--theme-bg,#000000)] pb-[calc(6.5rem+env(safe-area-inset-bottom))] lg:pb-10">
      <div className="kuro-neon-divider" aria-hidden="true" />
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-4">
          <div className="md:col-span-2">
            <div className="kuro-liquid-glass inline-block rounded-3xl p-5 sm:p-6">
              <Link
                to="/"
                className="group inline-flex items-center gap-2.5 text-xl font-black tracking-tight"
                aria-label="KuroStream Home"
              >
                <span className="flex h-9 w-9 overflow-hidden items-center justify-center rounded-2xl border border-violet-400/45 bg-slate-100 dark:bg-[#120e1e] shadow-[0_0_20px_-2px_rgba(168,85,247,0.35)] dark:shadow-[0_0_20px_-2px_rgba(168,85,247,0.55)] transition-transform duration-200 group-hover:scale-105">
                  <img
                    src={ASSETS.officialLogo}
                    alt="KuroStream Logo"
                    className="h-full w-full object-cover object-center"
                  />
                </span>
                <span className="font-display text-xl font-black tracking-[-0.02em] dark:drop-shadow-[0_0_14px_rgba(168,85,247,0.4)]">
                  <span className="text-slate-900 dark:text-white">Kuro</span>
                  <span className="bg-gradient-to-r from-violet-600 via-fuchsia-600 to-pink-600 dark:from-violet-400 dark:via-fuchsia-400 dark:to-pink-400 bg-clip-text text-transparent">
                    Stream
                  </span>
                </span>
              </Link>
              <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                Cinematic anime discovery and adaptive streaming platform powered by
                AniList metadata, HLS.js playback, and real-time watchlist sync.
              </p>
            </div>
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">Explore</h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-400">
              <li>
                <Link to="/" className="hover:text-violet-700 dark:hover:text-violet-300 transition-colors">
                  Home
                </Link>
              </li>
              <li>
                <Link to="/movies" className="hover:text-violet-700 dark:hover:text-violet-300 transition-colors">
                  Anime Movies
                </Link>
              </li>
              <li>
                <Link to="/tv-series" className="hover:text-violet-700 dark:hover:text-violet-300 transition-colors">
                  TV Series
                </Link>
              </li>
              <li>
                <Link to="/animeworld-india" className="hover:text-violet-700 dark:hover:text-violet-300 transition-colors">
                  AnimeWorld India
                </Link>
              </li>
              <li>
                <Link to="/schedule" className="hover:text-violet-700 dark:hover:text-violet-300 transition-colors">
                  Airing Schedule
                </Link>
              </li>
              <li>
                <Link to="/characters" className="hover:text-violet-700 dark:hover:text-violet-300 transition-colors">
                  Character Database
                </Link>
              </li>
              <li>
                <Link to="/search" className="hover:text-violet-700 dark:hover:text-violet-300 transition-colors">
                  Browse &amp; Filter
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">Account &amp; Genres</h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-400">
              <li>
                <Link to="/search?tab=search&q=Action" className="hover:text-pink-600 dark:hover:text-pink-300 transition-colors">
                  Action
                </Link>
              </li>
              <li>
                <Link to="/search?tab=search&q=Fantasy" className="hover:text-pink-600 dark:hover:text-pink-300 transition-colors">
                  Fantasy
                </Link>
              </li>
              <li>
                <Link to="/search?tab=search&q=Romance" className="hover:text-pink-600 dark:hover:text-pink-300 transition-colors">
                  Romance
                </Link>
              </li>
              <li>
                <Link to="/profile?tab=watchlist" className="hover:text-pink-600 dark:hover:text-pink-300 transition-colors">
                  Watchlist &amp; Favorites
                </Link>
              </li>
              <li>
                <Link to="/profile" className="hover:text-pink-600 dark:hover:text-pink-300 transition-colors">
                  Profile &amp; ID Card
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-4 border-t border-slate-200 dark:border-white/[0.06] pt-6 text-xs text-slate-500 sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} KuroStream. Metadata provided by AniList.</p>
          <p>Respects external streaming provider permissions and copyright.</p>
        </div>
      </div>
    </footer>
  );
};
