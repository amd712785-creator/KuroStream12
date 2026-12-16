import React from 'react';
import { Link } from 'react-router-dom';
import { Crown, Heart, Play, Send, Users } from 'lucide-react';
import { handleTelegramSupportClick } from '@/src/components/TelegramSupportButton';
import { ASSETS } from '@/src/config/env';

const FACEBOOK_GROUP_URL = 'https://facebook.com/groups/4577806405820098/';

export const Footer: React.FC = () => {
  return (
    <footer className="mt-16 bg-white dark:bg-[var(--theme-bg,#000000)] pb-[calc(6.5rem+env(safe-area-inset-bottom))] lg:pb-10">
      <div className="kuro-neon-divider" aria-hidden="true" />
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
          <div className="md:col-span-2 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Showcase Card 1: Brand & Dream Big. Stream More. */}
            <div className="kuro-liquid-glass relative overflow-hidden rounded-3xl p-5 flex flex-col justify-between">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-rose-500/20 blur-2xl"
              />
              <div>
                <Link
                  to="/"
                  className="group inline-flex items-center gap-2.5 text-xl font-black tracking-tight"
                  aria-label="CINEFLIX Home"
                >
                  <span className="flex h-9 w-9 overflow-hidden items-center justify-center rounded-xl border border-red-500/45 bg-black shadow-[0_0_20px_-2px_rgba(239,68,68,0.45)] transition-transform duration-200 group-hover:scale-105">
                    <img
                      src={ASSETS.officialLogo}
                      alt="CINEFLIX Logo"
                      className="h-full w-full object-cover object-center"
                    />
                  </span>
                  <span className="font-display text-xl font-black tracking-[-0.02em]">
                    <span className="text-slate-900 dark:text-white">CINE</span>
                    <span className="text-red-600 dark:text-red-500">FLIX</span>
                  </span>
                </Link>
                <p className="mt-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Movies • Anime • Series
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  Adaptive HLS streaming, multi-audio tracks, and Hindi-first cinema discovery.
                </p>
              </div>
              <div className="mt-4 flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-red-500/15 text-red-500">
                  <Play className="h-3 w-3 fill-current" />
                </span>
                <span>Dream Big. Stream More.</span>
                <Heart className="h-3.5 w-3.5 fill-red-500 text-red-500" />
              </div>
            </div>

            {/* Showcase Card 2: Thanks for Using CINEFLIX! + Community Support */}
            <div className="kuro-liquid-glass relative overflow-hidden rounded-3xl p-5 flex flex-col justify-between text-center">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-10 left-1/2 h-32 w-40 -translate-x-1/2 rounded-full bg-red-600/20 blur-2xl"
              />
              <div>
                <p className="font-display text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
                  Thanks for Using CINEFLIX!
                </p>
                <div className="mt-2 flex items-center justify-center gap-1.5 text-red-500">
                  <Heart className="h-4 w-4 fill-red-500" />
                  <Crown className="h-4 w-4 text-amber-400" />
                </div>
                <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                  Support Us for a Better Tomorrow
                </p>
              </div>

              <div className="mt-4 flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={handleTelegramSupportClick}
                  aria-label="Contact Support on Telegram"
                  className="inline-flex h-10 items-center gap-1.5 rounded-full border border-sky-400/35 bg-sky-500/15 px-3.5 text-xs font-semibold text-sky-700 dark:text-sky-300 hover:bg-sky-500/25 transition-colors"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>Telegram</span>
                </button>
                <a
                  href={FACEBOOK_GROUP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Join CINEFLIX Facebook Community"
                  className="inline-flex h-10 items-center gap-1.5 rounded-full border border-blue-400/35 bg-blue-500/15 px-3.5 text-xs font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-500/25 transition-colors"
                >
                  <Users className="h-3.5 w-3.5" />
                  <span>Community</span>
                </a>
              </div>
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
                <Link to="/movie" className="hover:text-rose-600 dark:hover:text-rose-300 transition-colors">
                  Movies (Hindi &amp; Dubbed)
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
                <Link to="/search?tab=search&q=Action" className="hover:text-rose-600 dark:hover:text-rose-300 transition-colors">
                  Action
                </Link>
              </li>
              <li>
                <Link to="/search?tab=search&q=Fantasy" className="hover:text-rose-600 dark:hover:text-rose-300 transition-colors">
                  Fantasy
                </Link>
              </li>
              <li>
                <Link to="/search?tab=search&q=Romance" className="hover:text-rose-600 dark:hover:text-rose-300 transition-colors">
                  Romance
                </Link>
              </li>
              <li>
                <Link to="/profile?tab=watchlist" className="hover:text-rose-600 dark:hover:text-rose-300 transition-colors">
                  Watchlist &amp; Favorites
                </Link>
              </li>
              <li>
                <Link to="/profile" className="hover:text-rose-600 dark:hover:text-rose-300 transition-colors">
                  Profile &amp; ID Card
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-4 border-t border-slate-200 dark:border-white/[0.06] pt-6 text-xs text-slate-500 sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} CINEFLIX. Movies • Anime • Series.</p>
          <p>Respects external streaming provider permissions and copyright.</p>
        </div>
      </div>
    </footer>
  );
};
