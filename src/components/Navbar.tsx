import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Bell,
  Calendar,
  Library,
  LogIn,
  LogOut,
  Menu,
  Search,
  Send,
  Settings2,
  User,
  Users,
  X,
} from 'lucide-react';
import { AnimeImage } from '@/src/components/AnimeImage';
import { NotificationBell } from '@/src/components/NotificationBell';
import { handleTelegramSupportClick } from '@/src/components/TelegramSupportButton';
import { ASSETS } from '@/src/config/env';
import { useAuth } from '@/src/context/AuthContext';
import { useNotifications } from '@/src/context/NotificationContext';
import { searchAnimeWorld } from '@/src/services/animeWorldApi';
import { useAppFullscreen } from '@/src/services/fullscreenBridge';
import type { AnimeWorldItem } from '@/src/types/anime';

export const Navbar: React.FC = () => {
  const { user, preferences, openAuthModal, signOut } = useAuth();
  const { unreadCount } = useNotifications();
  const appFullscreen = useAppFullscreen();
  const navigate = useNavigate();

  const [query, setQuery] = useState('');
  const [awSuggestions, setAwSuggestions] = useState<AnimeWorldItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const searchContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(event.target as Node)
      ) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setAwSuggestions([]);
      setSearching(false);
      return;
    }

    let active = true;
    const controller = new AbortController();
    setSearching(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await searchAnimeWorld(trimmed, 1, { signal: controller.signal });
        if (!active || controller.signal.aborted) return;
        setAwSuggestions((res.results || []).slice(0, 6));
      } catch (err) {
        if (!active || controller.signal.aborted || (err instanceof Error && err.name === 'AbortError')) {
          return;
        }
        setAwSuggestions([]);
      } finally {
        if (active && !controller.signal.aborted) setSearching(false);
      }
    }, 300);

    return () => {
      active = false;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    setShowDropdown(false);
    setMobileMenuOpen(false);
    navigate(
      trimmed
        ? `/search?tab=search&q=${encodeURIComponent(trimmed)}`
        : '/search?tab=search'
    );
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `group relative inline-flex items-center whitespace-nowrap shrink-0 py-2 text-[13px] font-semibold tracking-wide transition-colors duration-200 ${
      isActive
        ? 'text-slate-950 dark:text-white'
        : 'text-slate-600 hover:text-slate-950 dark:text-slate-300/75 dark:hover:text-white'
    }`;

  const renderNavLink = (to: string, label: string, end = false) => (
    <NavLink key={to} to={to} end={end} className={navLinkClass}>
      {({ isActive }) => (
        <>
          <span>{label}</span>
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute inset-x-0 -bottom-[1px] h-[2px] rounded-full transition-all duration-200 ${
              isActive
                ? 'opacity-100 scale-x-100 bg-gradient-to-r from-violet-600 via-purple-600 to-fuchsia-600 dark:from-violet-400 dark:via-fuchsia-400 dark:to-pink-400 shadow-[0_0_10px_rgba(124,58,237,0.45)] dark:shadow-[0_0_10px_rgba(168,85,247,0.85)]'
                : 'opacity-0 scale-x-50 bg-slate-900/30 dark:bg-white/40 group-hover:opacity-60 group-hover:scale-x-100'
            }`}
          />
        </>
      )}
    </NavLink>
  );

  const hasCustomAvatar =
    Boolean(preferences.photoURL) && preferences.photoURL !== ASSETS.defaultAvatar;

  if (appFullscreen) return null;

  return (
    <header
      className="sticky top-0 z-40 border-b border-slate-200/80 dark:border-white/[0.07] bg-white/85 dark:bg-[#020206]/78 backdrop-blur-2xl backdrop-saturate-150 shadow-[0_8px_28px_-16px_rgba(15,23,42,0.14)] dark:shadow-[0_12px_36px_-18px_rgba(0,0,0,0.94)]"
      style={{ paddingTop: 'env(safe-area-inset-top)' }}
    >
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-3 sm:h-16 sm:gap-5 sm:px-6 lg:gap-7">
        {/* Brand Zone */}
        <Link
          to="/"
          className="group flex items-center gap-2.5 sm:gap-3 whitespace-nowrap shrink-0 min-w-0 select-none"
          aria-label="KuroStream Home"
        >
          <div className="relative flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl overflow-hidden border border-violet-400/40 bg-slate-100 dark:bg-[#100e1c] kuro-brand-logo group-hover:scale-105 transition-transform duration-300">
            <img
              src={ASSETS.officialLogo}
              alt="KuroStream Logo"
              className="h-full w-full object-cover object-center"
            />
          </div>
          <span className="font-display text-lg max-[359px]:text-base sm:text-[22px] font-extrabold tracking-[-0.025em] leading-none kuro-brand-text">
            KuroStream
          </span>
        </Link>

        {/* Desktop Nav Zone — Clean Editorial Typographic Links */}
        <nav
          className="hidden lg:flex items-center gap-4 xl:gap-6 shrink-0"
          aria-label="Main navigation"
        >
          {renderNavLink('/', 'Home', true)}
          {renderNavLink('/anime', 'Anime')}
          {renderNavLink('/collection', 'Collection')}
          {renderNavLink('/movies', 'Movies')}
          {renderNavLink('/tv-series', 'Series')}
          {renderNavLink('/schedule', 'Schedule')}
          {renderNavLink('/characters', 'Characters')}
          {renderNavLink('/community', 'Community')}
        </nav>

        {/* Search + Profile / Menu Action Zone */}
        <div className="flex shrink-0 items-center justify-end gap-2 sm:gap-2.5 lg:flex-1 lg:min-w-0">
          <div ref={searchContainerRef} className="relative w-full max-w-[200px] xl:max-w-[250px] hidden sm:block min-w-0">
            <form onSubmit={handleSubmit} className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setShowDropdown(true);
                }}
                onFocus={() => setShowDropdown(true)}
                placeholder="Search anime..."
                aria-label="Search anime titles"
                className="kuro-liquid-input h-9.5 w-full rounded-full pl-9.5 pr-8 text-[13px]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setAwSuggestions([]);
                  }}
                  aria-label="Clear search query"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-white/[0.08] hover:text-slate-900 dark:hover:text-white transition-colors"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </form>

            {showDropdown && query.trim().length >= 2 && (
              <div className="kuro-liquid-sheet absolute left-0 right-0 top-12 z-50 overflow-hidden rounded-[26px]">
                {searching ? (
                  <div className="space-y-2 p-3">
                    {Array.from({ length: 3 }).map((_, idx) => (
                      <div key={idx} className="kuro-skeleton h-12 rounded-2xl" />
                    ))}
                  </div>
                ) : awSuggestions.length === 0 ? (
                  <div className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-400">
                    No matching anime found. Press Enter for full search.
                  </div>
                ) : (
                  <ul className="divide-y divide-slate-200 dark:divide-white/[0.06]">
                    {awSuggestions.map((item) => {
                      const target = item.seriesId
                        ? `/animeworld-india/series/${encodeURIComponent(item.seriesId)}`
                        : item.movieId
                          ? `/animeworld-india/watch/movie/${encodeURIComponent(item.movieId)}`
                          : '/anime';
                      return (
                        <li key={`${item.seriesId || item.movieId || item.title}`}>
                          <Link
                            to={target}
                            onClick={() => setShowDropdown(false)}
                            className="flex items-center gap-3 px-3.5 py-2.5 hover:bg-slate-100 dark:hover:bg-white/[0.07] transition-colors"
                          >
                            <AnimeImage
                              src={item.image}
                              alt={item.title}
                              className="h-12 w-9 shrink-0 rounded-2xl object-cover ring-1 ring-slate-200 dark:ring-white/10"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                                {item.title}
                              </p>
                              <p className="truncate text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                                {[
                                  item.seriesId ? 'Series' : 'Movie',
                                  item.year,
                                  item.rating ? `★ ${item.rating}` : null,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </p>
                            </div>
                          </Link>
                        </li>
                      );
                    })}
                    <li>
                      <button
                        type="button"
                        onClick={handleSubmit}
                        className="w-full px-4 py-2.5 text-left text-xs font-semibold text-violet-700 dark:text-violet-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
                      >
                        View all results for &ldquo;{query.trim()}&rdquo;
                      </button>
                    </li>
                  </ul>
                )}
              </div>
            )}
          </div>

          {user && <NotificationBell />}

          {user ? (
            <Link
              to="/profile"
              aria-label="Open profile"
              className="kuro-btn-glass flex h-10 w-10 max-[359px]:h-9 max-[359px]:w-9 sm:h-10 sm:w-auto sm:px-2.5 items-center justify-center gap-2 rounded-full text-sm font-semibold whitespace-nowrap shrink-0"
            >
              <AnimeImage
                src={preferences.photoURL}
                alt={preferences.displayName}
                variant="avatar"
                className="h-6 w-6 rounded-full object-cover object-top ring-1 ring-violet-400/60"
              />
              <span className="hidden lg:inline max-w-[104px] truncate">
                {preferences.displayName}
              </span>
            </Link>
          ) : (
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <Link
                to="/profile"
                aria-label="Profile avatar and library"
                className="kuro-btn-glass inline-flex h-10 w-10 max-[359px]:h-9 max-[359px]:w-9 sm:h-10 sm:w-auto sm:px-2.5 items-center justify-center gap-2 rounded-full text-sm font-medium whitespace-nowrap shrink-0"
              >
                {hasCustomAvatar ? (
                  <AnimeImage
                    src={preferences.photoURL}
                    alt={preferences.displayName}
                    variant="avatar"
                    className="h-6 w-6 rounded-full object-cover object-top ring-1 ring-violet-400/50"
                  />
                ) : (
                  <User className="h-4 w-4 text-violet-600 dark:text-violet-300" />
                )}
                <span className="hidden lg:inline">Profile</span>
              </Link>
              <button
                type="button"
                onClick={openAuthModal}
                className="kuro-btn-primary inline-flex h-10 max-[359px]:h-9 items-center gap-1.5 rounded-full px-3.5 max-[359px]:px-2.5 sm:px-4 text-xs max-[359px]:text-[11px] font-semibold whitespace-nowrap shrink-0 sm:text-sm"
              >
                <LogIn className="h-3.5 w-3.5 max-[359px]:hidden sm:hidden" />
                <span>Sign In</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            className="kuro-btn-glass flex h-10 w-10 max-[359px]:h-9 max-[359px]:w-9 items-center justify-center rounded-full lg:hidden shrink-0"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* iOS 26 Liquid Glass Mobile Menu Sheet */}
      {mobileMenuOpen && (
        <div className="kuro-liquid-sheet max-h-[calc(100dvh-4rem)] overflow-y-auto border-t border-slate-200 dark:border-white/[0.1] px-4 py-4 lg:hidden space-y-3.5">
          <form onSubmit={handleSubmit} className="relative sm:hidden">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search anime titles..."
              aria-label="Search anime titles"
              className="kuro-liquid-input h-11 w-full rounded-full pl-10 pr-4 text-sm"
            />
          </form>

          {/* User Account Card */}
          <div className="kuro-liquid-glass rounded-3xl p-4 flex items-center gap-3.5">
            <AnimeImage
              src={preferences.photoURL}
              alt={preferences.displayName}
              variant="avatar"
              className="h-12 w-12 rounded-full object-cover ring-1 ring-violet-400/60"
            />
            <div className="min-w-0 flex-1">
              <p className="font-display truncate text-sm font-bold text-slate-900 dark:text-white">{preferences.displayName}</p>
              <p className="truncate text-xs text-slate-600 dark:text-slate-400">
                {user ? user.email : 'Signed out · Guest'}
              </p>
            </div>
          </div>

          <nav className="grid grid-cols-1 gap-2" aria-label="Account menu">
            <Link
              to="/collection"
              onClick={() => setMobileMenuOpen(false)}
              className="kuro-btn-active flex min-h-[46px] items-center gap-3 rounded-2xl px-4 py-2.5 text-sm font-semibold"
            >
              <Library className="h-4 w-4 text-violet-700 dark:text-violet-200" />
              <span>Anime Collection Box</span>
            </Link>
            <Link
              to="/schedule"
              onClick={() => setMobileMenuOpen(false)}
              className="kuro-btn-glass flex min-h-[46px] items-center gap-3 rounded-2xl px-4 py-2.5 text-sm font-medium"
            >
              <Calendar className="h-4 w-4 text-pink-600 dark:text-pink-300" />
              <span>Airing Schedule</span>
            </Link>
            <Link
              to="/settings"
              onClick={() => setMobileMenuOpen(false)}
              className="kuro-btn-glass flex min-h-[46px] items-center gap-3 rounded-2xl px-4 py-2.5 text-sm font-medium text-violet-700 dark:text-violet-300"
            >
              <Settings2 className="h-4 w-4" />
              <span>Settings</span>
            </Link>
            <Link
              to="/notifications"
              onClick={() => setMobileMenuOpen(false)}
              className="kuro-btn-glass flex min-h-[46px] items-center justify-between gap-3 rounded-2xl px-4 py-2.5 text-sm font-medium"
            >
              <span className="flex items-center gap-3">
                <Bell className="h-4 w-4 text-violet-600 dark:text-violet-300" />
                <span>Notifications</span>
              </span>
              {unreadCount > 0 && (
                <span className="rounded-full bg-gradient-to-r from-violet-500 to-pink-500 px-2 py-0.5 text-[11px] font-bold text-white tabular-nums">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </Link>
            <Link
              to="/profile"
              onClick={() => setMobileMenuOpen(false)}
              className="kuro-btn-glass flex min-h-[46px] items-center gap-3 rounded-2xl px-4 py-2.5 text-sm font-medium"
            >
              <User className="h-4 w-4 text-violet-600 dark:text-violet-300" />
              <span>User Profile &amp; Library</span>
            </Link>
            <Link
              to="/characters"
              onClick={() => setMobileMenuOpen(false)}
              className="kuro-btn-glass flex min-h-[46px] items-center gap-3 rounded-2xl px-4 py-2.5 text-sm font-medium"
            >
              <Users className="h-4 w-4 text-violet-600 dark:text-violet-300" />
              <span>Character Database</span>
            </Link>
            <button
              type="button"
              onClick={(e) => {
                setMobileMenuOpen(false);
                handleTelegramSupportClick(e);
              }}
              className="kuro-btn-glass flex min-h-[46px] items-center gap-3 rounded-2xl px-4 py-2.5 text-sm font-medium text-cyan-700 dark:text-cyan-300 border-cyan-500/30 bg-cyan-500/10"
            >
              <Send className="h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-400" />
              <div className="flex-1 text-left">
                <span className="block font-semibold">Contact Support</span>
                <span className="block text-[11px] text-slate-600 dark:text-slate-400">Telegram: @rifat_hossain125</span>
              </div>
            </button>
            {user ? (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  signOut();
                }}
                className="kuro-btn-glass flex min-h-[46px] items-center gap-3 rounded-2xl px-4 py-2.5 text-sm font-medium text-rose-600 dark:text-rose-300"
              >
                <LogOut className="h-4 w-4" />
                <span>Sign Out</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  openAuthModal();
                }}
                className="kuro-btn-primary flex min-h-[46px] items-center justify-center gap-2.5 rounded-2xl px-4 py-2.5 text-sm font-semibold text-white"
              >
                <LogIn className="h-4 w-4" />
                <span>Sign In / Create Account</span>
              </button>
            )}
          </nav>
        </div>
      )}
    </header>
  );
};
