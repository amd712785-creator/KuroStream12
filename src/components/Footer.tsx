import React from 'react';
import { Link } from 'react-router-dom';
import { ASSETS } from '@/src/config/env';

export const Footer: React.FC = () => {
  return (
    <footer className="mt-16 border-t border-white/[0.08] bg-[#05060a] pb-[calc(7rem+env(safe-area-inset-bottom))]">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-4">
          <div className="md:col-span-2">
            <Link
              to="/"
              className="group inline-flex items-center gap-2.5 text-xl font-black tracking-tight"
              aria-label="KuroStream Home"
            >
              <span className="flex h-9 w-9 overflow-hidden items-center justify-center rounded-2xl border border-violet-400/45 bg-[#120e1e] shadow-[0_0_18px_-2px_rgba(168,85,247,0.55)] transition-transform duration-200 group-hover:scale-105">
                <img
                  src={ASSETS.officialLogo}
                  alt="KuroStream Logo"
                  className="h-full w-full object-cover object-center"
                />
              </span>
              <span className="font-display text-xl font-black tracking-[-0.02em] drop-shadow-[0_0_14px_rgba(168,85,247,0.4)]">
                <span className="text-white">Kuro</span>
                <span className="bg-gradient-to-r from-violet-400 via-purple-300 to-fuchsia-400 bg-clip-text text-transparent">Stream</span>
              </span>
            </Link>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-400">
              Curated dark-cinema anime discovery and adaptive streaming platform powered by
              AniList metadata, HLS.js playback, and real-time watchlist sync.
            </p>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white">Explore</h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-400">
              <li>
                <Link to="/" className="hover:text-white transition-colors">
                  Home
                </Link>
              </li>
              <li>
                <Link to="/movies" className="hover:text-white transition-colors">
                  Anime Movies
                </Link>
              </li>
              <li>
                <Link to="/tv-series" className="hover:text-white transition-colors">
                  TV Series
                </Link>
              </li>
              <li>
                <Link to="/animeworld-india" className="hover:text-white transition-colors">
                  AnimeWorld India
                </Link>
              </li>
              <li>
                <Link to="/schedule" className="hover:text-white transition-colors">
                  Airing Schedule
                </Link>
              </li>
              <li>
                <Link to="/characters" className="hover:text-white transition-colors">
                  Character Database
                </Link>
              </li>
              <li>
                <Link to="/search" className="hover:text-white transition-colors">
                  Browse &amp; Filter
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white">Genres &amp; Account</h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-400">
              <li>
                <Link to="/search?genre=Action" className="hover:text-white transition-colors">
                  Action
                </Link>
              </li>
              <li>
                <Link to="/search?genre=Fantasy" className="hover:text-white transition-colors">
                  Fantasy
                </Link>
              </li>
              <li>
                <Link to="/search?genre=Sci-Fi" className="hover:text-white transition-colors">
                  Sci-Fi
                </Link>
              </li>
              <li>
                <Link to="/profile" className="hover:text-white transition-colors">
                  Watchlist &amp; History
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-4 border-t border-white/[0.06] pt-6 text-xs text-slate-500 sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} KuroStream. Metadata provided by AniList.</p>
          <p>Respects external streaming provider permissions and copyright.</p>
        </div>
      </div>
    </footer>
  );
};
