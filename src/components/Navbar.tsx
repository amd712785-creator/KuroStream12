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
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { AnimeImage } from '@/src/components/AnimeImage';
import { NotificationBell } from '@/src/components/NotificationBell';
import { ProfileSwitcherModal } from '@/src/components/ProfileSwitcherModal';
import { handleTelegramSupportClick } from '@/src/components/TelegramSupportButton';
import { ASSETS } from '@/src/config/env';
import { useAuth } from '@/src/context/AuthContext';
import { useNotifications } from '@/src/context/NotificationContext';
import { useSpecularTracking } from '@/src/hooks/useSpecularTracking';
import { searchAnimeWorld } from '@/src/services/animeWorldApi';
import { useAppFullscreen } from '@/src/services/fullscreenBridge';
import { useAppLocale } from '@/src/services/i18nService';
import { filterKidsSafeCatalogItems } from '@/src/utils/kidsFilter';
import type { AnimeWorldItem } from '@/src/types/anime';

export const Navbar: React.FC = () => {
  const { user, preferences, activeProfile, isKidsProfile, profiles, openAuthModal, signOut } = useAuth();
  const [profileSwitcherOpen, setProfileSwitcherOpen] = useState(false);
  const { unreadCount } = useNotifications();
  const appFullscreen = useAppFullscreen();
  const { t } = useAppLocale();
  const navigate = useNavigate();

  const [query, setQuery] = useState('');
  const [awSuggestions, setAwSuggestions] = useState<AnimeWorldItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const searchContainerRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const prefersReduced = useReducedMotion();
  useSpecularTracking(headerRef, { enabled: !appFullscreen });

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
        const rawSuggestions = res.results || [];
        setAwSuggestions(
          filterKidsSafeCatalogItems(rawSuggestions, isKidsProfile).slice(0, 6)
        );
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
  }, [query, isKidsProfile]);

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
                ? 'opacity-100 scale-x-100 bg-gradient-to-r from-purple-600 via-violet-500 to-rose-500 dark:from-purple-400 dark:via-violet-400 dark:to-rose-500 shadow-[0_0_10px_rgba(147,51,234,0.5)] dark:shadow-[0_0_12px_rgba(225,29,72,0.58)]'
                : 'opacity-0 scale-x-50 bg-slate-900/30 dark:bg-white/40 group-hover:opacity-60 group-hover:scale-x-100'
            }`}
          />
        </>
      )}
    </NavLink>
  );

  const effectiveAvatar = user ? activeProfile.avatarUrl : preferences.photoURL;
  const effectiveName = user ? activeProfile.name : preferences.displayName;
  const hasCustomAvatar =
    Boolean(effectiveAvatar) && effectiveAvatar !== ASSETS.defaultAvatar;

  if (appFullscreen) return null;

  return (
    <header
      ref={headerRef}
      className="lg-progressive-header"
      style={{ paddingTop: 'env(safe-area-inset-top)' }}
    >
      {/* Item #2: 5 stacked gradient-masked progressive blur layers (0px bottom → 20px top, no hard seam) */}
      <div aria-hidden="true" className="lg-progressive-blur-stack">
        <div
          className="lg-progressive-blur-layer"
          style={{
            backdropFilter: 'blur(2px)',
            WebkitBackdropFilter: 'blur(2px)',
            maskImage: 'linear-gradient(to bottom, #000 0%, #000 72%, transparent 100%)',
            WebkitMaskImage: 'linear-gradient(to bottom, #000 0%, #000 72%, transparent 100%)',
          }}
        />
        <div
          className="lg-progressive-blur-layer"
          style={{
            backdropFilter: 'blur(5px)',
            WebkitBackdropFilter: 'blur(5px)',
            maskImage: 'linear-gradient(to bottom, #000 0%, #000 58%, transparent 88%)',
            WebkitMaskImage: 'linear-gradient(to bottom, #000 0%, #000 58%, transparent 88%)',
          }}
        />
        <div
          className="lg-progressive-blur-layer"
          style={{
            backdropFilter: 'blur(10px)',
            WebkitBackdropFilter: 'blur(10px)',
            maskImage: 'linear-gradient(to bottom, #000 0%, #000 42%, transparent 74%)',
            WebkitMaskImage: 'linear-gradient(to bottom, #000 0%, #000 42%, transparent 74%)',
          }}
        />
        <div
          className="lg-progressive-blur-layer"
          style={{
            backdropFilter: 'blur(15px)',
            WebkitBackdropFilter: 'blur(15px)',
            maskImage: 'linear-gradient(to bottom, #000 0%, #000 28%, transparent 58%)',
            WebkitMaskImage: 'linear-gradient(to bottom, #000 0%, #000 28%, transparent 58%)',
          }}
        />
        <div
          className="lg-progressive-blur-layer"
          style={{
            backdropFilter: 'blur(20px) saturate(160%)',
            WebkitBackdropFilter: 'blur(20px) saturate(160%)',
            maskImage: 'linear-gradient(to bottom, #000 0%, #000 18%, transparent 45%)',
            WebkitMaskImage: 'linear-gradient(to bottom, #000 0%, #000 18%, transparent 45%)',
          }}
        />
        {/* Readability tint scrim (top opaque → transparent bottom, no hard line) */}
        <div className="lg-progressive-blur-layer bg-gradient-to-b from-white/92 via-white/75 to-transparent dark:from-[#020205]/92 dark:via-[#020205]/74 dark:to-transparent" />
      </div>
      <div className="relative z-10 mx-auto flex h-14 max-w-7xl items-center justify-between gap-2.5 px-3 sm:h-16 sm:gap-5 sm:px-6 lg:gap-6">
        {/* Left Zone on Mobile: Menu trigger; Desktop: Brand Logo */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            className="flex h-10 w-10 items-center justify-center rounded-full text-slate-700 dark:text-white hover:bg-slate-200/70 dark:hover:bg-white/[0.08] lg:hidden shrink-0 transition-colors"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>

          <Link
            to="/"
            className="group hidden lg:flex items-center gap-3 whitespace-nowrap shrink-0 min-w-0 select-none"
            aria-label="CINEFLIX Home"
          >
            <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl overflow-hidden border border-red-500/45 bg-black kuro-brand-logo group-hover:scale-105 transition-transform duration-300">
              <img
                src={ASSETS.officialLogo}
                alt="CINEFLIX Logo"
                className="h-full w-full object-cover object-center"
              />
            </div>
            <span className="font-display text-[22px] font-black tracking-[-0.025em] leading-none">
              <span className="text-slate-900 dark:text-white">CINE</span>
              <span className="text-red-600 dark:text-red-500">FLIX</span>
            </span>
          </Link>
        </div>

        {/* Centered Mobile Brand Wordmark */}
        <Link
          to="/"
          className="flex lg:hidden items-center gap-2 whitespace-nowrap min-w-0 select-none"
          aria-label="CINEFLIX Home"
        >
          <div className="relative flex h-7 w-7 max-[359px]:h-6 max-[359px]:w-6 shrink-0 items-center justify-center rounded-lg overflow-hidden border border-red-500/45 bg-black shadow-[0_0_12px_rgba(239,68,68,0.35)]">
            <img
              src={ASSETS.officialLogo}
              alt="CINEFLIX Logo"
              className="h-full w-full object-cover object-center"
            />
          </div>
          <span className="font-display text-lg max-[359px]:text-base font-black tracking-[-0.025em] leading-none">
            <span className="text-slate-900 dark:text-white">CINE</span>
            <span className="text-red-600 dark:text-red-500">FLIX</span>
          </span>
        </Link>

        {/* Desktop Nav Zone — Clean Editorial Typographic Links */}
        <nav
          className="hidden lg:flex items-center gap-3.5 xl:gap-5 shrink-0"
          aria-label="Main navigation"
        >
          {renderNavLink('/', t('nav.home'), true)}
          {renderNavLink('/anime', t('nav.anime'))}
          {renderNavLink('/movie', t('nav.movies'))}
          {renderNavLink('/movies', t('nav.films'))}
          {renderNavLink('/tv-series', t('nav.series'))}
          {renderNavLink('/collection', t('nav.collection'))}
          {renderNavLink('/schedule', t('nav.schedule'))}
          {renderNavLink('/characters', t('nav.characters'))}
          {renderNavLink('/community', t('nav.community'))}
        </nav>

        {/* Right Zone: Search Icon (Mobile) / Search Input (Desktop) + Notifications + Profile / Sign In */}
        <div className="flex shrink-0 items-center justify-end gap-1.5 sm:gap-2.5 lg:flex-1 lg:min-w-0">
          <Link
            to="/search?tab=search"
            aria-label="Search anime and movies"
            className="flex h-10 w-10 items-center justify-center rounded-full text-slate-700 dark:text-white hover:bg-slate-200/70 dark:hover:bg-white/[0.08] sm:hidden shrink-0 transition-colors"
          >
            <Search className="h-5 w-5" />
          </Link>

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
                placeholder={t('nav.searchPlaceholder')}
                aria-label={t('nav.search')}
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

            <AnimatePresence>
            {showDropdown && query.trim().length >= 2 && (
              <motion.div
                initial={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.9, y: -6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.92, y: -4 }}
                transition={
                  prefersReduced
                    ? { duration: 0.14 }
                    : { type: 'spring', stiffness: 420, damping: 30, mass: 0.7 }
                }
                style={{ transformOrigin: 'top right' }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setShowDropdown(false);
                  }
                }}
                className="kuro-liquid-sheet absolute right-0 top-12 z-50 w-[min(320px,calc(100vw-1.5rem))] overflow-hidden rounded-[26px]"
              >
                <motion.div
                  initial={prefersReduced ? { opacity: 1 } : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: prefersReduced ? 0 : 0.09, duration: 0.14 }}
                >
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
                </motion.div>
              </motion.div>
            )}
            </AnimatePresence>
          </div>

          {user ? (
            <NotificationBell />
          ) : (
            <Link
              to="/notifications"
              aria-label="Notifications"
              className="flex h-10 w-10 items-center justify-center rounded-full text-slate-700 dark:text-white hover:bg-slate-200/70 dark:hover:bg-white/[0.08] sm:hidden shrink-0 transition-colors"
            >
              <Bell className="h-5 w-5" />
            </Link>
          )}

          {user ? (
            <div className="hidden sm:flex items-center gap-1.5 shrink-0">
              <Link
                to="/profile"
                aria-label="Open profile"
                className="kuro-btn-glass flex h-10 px-2.5 items-center justify-center gap-2 rounded-full text-sm font-semibold whitespace-nowrap shrink-0"
              >
                <AnimeImage
                  src={effectiveAvatar}
                  alt={effectiveName}
                  variant="avatar"
                  className="h-6 w-6 rounded-full object-cover object-top ring-1 ring-red-500/70"
                />
                <span className="hidden lg:inline max-w-[104px] truncate">
                  {effectiveName}
                </span>
                {isKidsProfile && (
                  <span className="rounded-full bg-red-600 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-white">
                    KIDS
                  </span>
                )}
              </Link>
              <button
                type="button"
                onClick={() => setProfileSwitcherOpen(true)}
                aria-label="Switch viewer profile"
                title={`Switch profile (${profiles.length}/5)`}
                className="kuro-btn-glass flex h-10 w-10 items-center justify-center rounded-full text-slate-700 dark:text-slate-200 hover:text-red-500 dark:hover:text-red-400 transition-colors"
              >
                <Users className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="hidden sm:flex items-center gap-1.5 sm:gap-2 shrink-0">
              <Link
                to="/profile"
                aria-label="Profile avatar and library"
                className="kuro-btn-glass inline-flex h-10 w-auto px-2.5 items-center justify-center gap-2 rounded-full text-sm font-medium whitespace-nowrap shrink-0"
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
                className="kuro-crimson-cta inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-xs font-semibold whitespace-nowrap shrink-0 sm:text-sm"
              >
                <span>{t('common.signIn')}</span>
              </button>
            </div>
          )}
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
              placeholder={t('nav.searchPlaceholder')}
              aria-label={t('nav.search')}
              className="kuro-liquid-input h-11 w-full rounded-full pl-10 pr-4 text-sm"
            />
          </form>

          {/* User Account Card */}
          <div className="kuro-liquid-glass rounded-3xl p-4 flex items-center gap-3.5">
            <AnimeImage
              src={effectiveAvatar}
              alt={effectiveName}
              variant="avatar"
              className="h-12 w-12 rounded-full object-cover ring-1 ring-red-500/70"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <p className="font-display truncate text-sm font-bold text-slate-900 dark:text-white">{effectiveName}</p>
                {isKidsProfile && (
                  <span className="rounded-full bg-red-600 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-white shrink-0">
                    KIDS
                  </span>
                )}
              </div>
              <p className="truncate text-xs text-slate-600 dark:text-slate-400">
                {user ? user.email : 'Signed out · Guest'}
              </p>
            </div>
            {user && (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setProfileSwitcherOpen(true);
                }}
                className="kuro-crimson-pill shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold"
              >
                Switch
              </button>
            )}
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
              <Calendar className="h-4 w-4 text-rose-600 dark:text-rose-400" />
              <span>Airing Schedule</span>
            </Link>
            <Link
              to="/settings"
              onClick={() => setMobileMenuOpen(false)}
              className="kuro-btn-glass flex min-h-[46px] items-center gap-3 rounded-2xl px-4 py-2.5 text-sm font-medium text-violet-700 dark:text-violet-300"
            >
              <Settings2 className="h-4 w-4" />
              <span>{t('settings.title')}</span>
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
                <span className="rounded-full bg-gradient-to-r from-purple-600 to-rose-500 px-2 py-0.5 text-[11px] font-bold text-white tabular-nums">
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

      <ProfileSwitcherModal
        isOpen={profileSwitcherOpen}
        onClose={() => setProfileSwitcherOpen(false)}
      />
    </header>
  );
};
