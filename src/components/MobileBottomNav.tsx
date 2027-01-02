import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, MotionConfig, useReducedMotion } from 'motion/react';
import { Clapperboard, Film, Home, LayoutGrid, Search, User, X } from 'lucide-react';
import { LiquidGlass } from '@/src/components/LiquidGlass';
import { useSpecularTracking } from '@/src/hooks/useSpecularTracking';
import { useAppFullscreen } from '@/src/services/fullscreenBridge';
import { useAppLocale, type TranslationKey } from '@/src/services/i18nService';

interface NavTabItem {
  id: 'home' | 'anime' | 'movie' | 'search' | 'profile';
  labelKey: TranslationKey;
  to: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

const MOBILE_TABS: NavTabItem[] = [
  { id: 'home', labelKey: 'nav.home', to: '/', icon: Home },
  { id: 'anime', labelKey: 'nav.anime', to: '/anime', icon: Film },
  { id: 'movie', labelKey: 'nav.movies', to: '/movie', icon: Clapperboard },
  { id: 'search', labelKey: 'nav.search', to: '/search', icon: Search },
  { id: 'profile', labelKey: 'nav.profile', to: '/profile', icon: User },
];

export const MobileBottomNav: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const isFullscreen = useAppFullscreen();
  const prefersReduced = useReducedMotion();
  const { t } = useAppLocale();

  const dockRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const savedScrollYRef = useRef<number>(0);

  // Specular rim tracking (desktop mouse or mobile scroll, pauses in background)
  useSpecularTracking(dockRef, { enabled: !isFullscreen });

  const activeTabId = useMemo<NavTabItem['id']>(() => {
    const { pathname } = location;
    if (pathname === '/') return 'home';
    if (pathname === '/movie' || pathname.startsWith('/movie/')) return 'movie';
    if (
      pathname === '/anime' ||
      pathname === '/collection' ||
      pathname === '/movies' ||
      pathname === '/tv-series' ||
      pathname.startsWith('/anime/') ||
      pathname.startsWith('/animeworld-india') ||
      pathname.startsWith('/watch/')
    ) {
      return 'anime';
    }
    if (pathname === '/search') return 'search';
    if (pathname === '/profile' || pathname.startsWith('/profile/') || pathname === '/settings') {
      return 'profile';
    }
    return 'home';
  }, [location]);

  const activeIndex = useMemo(
    () => Math.max(0, MOBILE_TABS.findIndex((tab) => tab.id === activeTabId)),
    [activeTabId]
  );

  // Liquid Glass Pill continuous drag/lift state (Item #1)
  const [dragging, setDragging] = useState(false);
  const [pressing, setPressing] = useState(false);
  const [pillPos, setPillPos] = useState<number>(activeIndex); // continuous 0..4
  const [velocityStretch, setVelocityStretch] = useState<number>(0); // 0..0.30
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    lastX: number;
    lastT: number;
    moved: boolean;
  } | null>(null);

  // Keep pill in sync with route changes when not actively dragging
  useEffect(() => {
    if (!dragging) {
      setPillPos(activeIndex);
    }
  }, [activeIndex, dragging]);

  // Search Expand state (Item #3)
  const [searchExpanded, setSearchExpanded] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const openSearchExpand = useCallback(() => {
    savedScrollYRef.current = window.scrollY;
    setSearchExpanded(true);
    // Focus immediately so mobile keyboard opens at once during user gesture
    requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });
  }, []);

  const closeSearchExpand = useCallback(() => {
    setSearchExpanded(false);
    setSearchQuery('');
    const restoreY = savedScrollYRef.current;
    requestAnimationFrame(() => {
      window.scrollTo({ top: restoreY, behavior: 'auto' });
    });
  }, []);

  useEffect(() => {
    if (!searchExpanded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeSearchExpand();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [searchExpanded, closeSearchExpand]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    setSearchExpanded(false);
    navigate(
      trimmed
        ? `/search?tab=search&q=${encodeURIComponent(trimmed)}`
        : '/search?tab=search'
    );
  };

  const getIndexFromClientX = useCallback((clientX: number): number => {
    const el = dockRef.current;
    if (!el) return activeIndex;
    const rect = el.getBoundingClientRect();
    const pad = 8;
    const innerW = Math.max(1, rect.width - pad * 2);
    const ratio = (clientX - rect.left - pad) / innerW;
    return Math.max(0, Math.min(MOBILE_TABS.length - 1, ratio * MOBILE_TABS.length - 0.5));
  }, [activeIndex]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (searchExpanded) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      lastX: e.clientX,
      lastT: performance.now(),
      moved: false,
    };
    setPressing(true);
    const pos = getIndexFromClientX(e.clientX);
    setPillPos(pos);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragStateRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const now = performance.now();
    const dx = e.clientX - d.startX;
    if (!d.moved && Math.abs(dx) > 6) {
      d.moved = true;
      setDragging(true);
      e.currentTarget.setPointerCapture?.(e.pointerId);
    }
    if (d.moved) {
      const dt = Math.max(8, now - d.lastT);
      const speedPxPerMs = Math.abs(e.clientX - d.lastX) / dt;
      // Smooth velocity stretch capped strictly at 30%
      setVelocityStretch(Math.min(0.3, speedPxPerMs * 0.22));
      setPillPos(getIndexFromClientX(e.clientX));
    }
    d.lastX = e.clientX;
    d.lastT = now;
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragStateRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const wasDragging = d.moved;
    const targetIdx = Math.round(
      Math.max(0, Math.min(MOBILE_TABS.length - 1, getIndexFromClientX(e.clientX)))
    );
    dragStateRef.current = null;
    setPressing(false);
    setDragging(false);
    setVelocityStretch(0);
    setPillPos(targetIdx);

    if (wasDragging) {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    }

    const tab = MOBILE_TABS[targetIdx];
    if (!tab) return;
    if (tab.id === 'search') {
      openSearchExpand();
      return;
    }
    if (location.pathname !== tab.to) {
      navigate(tab.to);
    }
  };

  if (isFullscreen) return null;

  const isLifted = (pressing || dragging) && !prefersReduced;
  const tabCount = MOBILE_TABS.length;
  const slotPercent = 100 / tabCount;
  const hoveredIndex = Math.round(pillPos);

  return (
    <MotionConfig reducedMotion="user">
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-2.5 sm:px-6 lg:hidden"
        style={{ paddingBottom: 'max(0.55rem, env(safe-area-inset-bottom))' }}
      >
        <div className="pointer-events-auto mx-auto flex w-full max-w-[min(392px,calc(100vw-1.25rem))] sm:max-w-[444px] items-center gap-2">
          {/* Item #3: Unified Search Expand — Left side shrinks to 1 round button while Search expands */}
          <AnimatePresence initial={false} mode="popLayout">
            {searchExpanded ? (
              <motion.button
                key="dock-tabs-return"
                type="button"
                layout={!prefersReduced}
                initial={prefersReduced ? { opacity: 0 } : { scale: 0.72, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={prefersReduced ? { opacity: 0 } : { scale: 0.72, opacity: 0 }}
                transition={
                  prefersReduced
                    ? { duration: 0.14 }
                    : { type: 'spring', stiffness: 360, damping: 28, mass: 0.8 }
                }
                onClick={closeSearchExpand}
                aria-label="Back to navigation tabs"
                className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full"
              >
                <LiquidGlass
                  blur={14}
                  tint="auto"
                  edge={0.85}
                  bend={0.55}
                  radius={999}
                  className="flex h-14 w-14 items-center justify-center text-slate-900 dark:text-white"
                >
                  <LayoutGrid className="h-5 w-5" />
                </LiquidGlass>
              </motion.button>
            ) : null}
          </AnimatePresence>

          {/* Main Dock / Expanded Search Field (single morphing surface) */}
          <motion.div
            layout={!prefersReduced}
            transition={
              prefersReduced
                ? { duration: 0.14 }
                : { type: 'spring', stiffness: 350, damping: 28, mass: 0.85 }
            }
            className="min-w-0 flex-1"
          >
            <LiquidGlass
              ref={dockRef}
              as="nav"
              aria-label="Bottom navigation"
              blur={14}
              tint="auto"
              edge={0.85}
              bend={isLifted ? 0.85 : 0.45}
              bezel={16}
              radius={999}
              className="relative mx-auto w-full px-2 py-1.5"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerEnd}
              onPointerCancel={handlePointerEnd}
              style={{ touchAction: searchExpanded ? 'auto' : 'pan-y' }}
            >
              {searchExpanded ? (
                <form
                  onSubmit={handleSearchSubmit}
                  className="flex h-[44px] w-full items-center gap-2 px-2"
                >
                  <Search className="h-4.5 w-4.5 shrink-0 text-red-500" />
                  <input
                    ref={searchInputRef}
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t('nav.searchPlaceholder')}
                    aria-label={t('nav.search')}
                    autoFocus
                    className="h-full min-w-0 flex-1 bg-transparent text-sm font-medium text-slate-900 placeholder:text-slate-500 focus:outline-none dark:text-white dark:placeholder:text-slate-400"
                  />
                  <button
                    type="button"
                    onClick={closeSearchExpand}
                    aria-label="Close search"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-600 hover:bg-slate-900/10 dark:text-slate-300 dark:hover:bg-white/10"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </form>
              ) : (
                <div className="relative grid grid-cols-5 items-center">
                  {/* Item #1: Continuous Liquid Glass Sliding Pill / Lifted Lens */}
                  <motion.div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 left-0 z-0 flex items-center justify-center"
                    style={{ width: `${slotPercent}%` }}
                    animate={{
                      x: `${pillPos * 100}%`,
                      scaleX: isLifted ? 1 + velocityStretch : 1,
                      scaleY: isLifted ? 1.24 : 1,
                      y: isLifted ? -3 : 0,
                    }}
                    transition={
                      prefersReduced
                        ? { duration: 0.12 }
                        : dragging
                          ? { type: 'spring', stiffness: 760, damping: 42, mass: 0.45 }
                          : { type: 'spring', stiffness: 340, damping: 26, mass: 0.9 } // ~450 ms, small bounce
                    }
                  >
                    <div
                      className={`h-full w-[92%] rounded-full border transition-colors duration-150 ${
                        isLifted
                          ? 'border-white/55 bg-white/18 shadow-[0_12px_28px_-6px_rgba(0,0,0,0.55),inset_0_1px_1px_rgba(255,255,255,0.55)] dark:bg-white/12'
                          : 'border-red-500/35 bg-red-500/14 shadow-[inset_0_1px_0_rgba(255,255,255,0.28)] dark:bg-red-500/18'
                      }`}
                    />
                  </motion.div>

                  {MOBILE_TABS.map((tab, idx) => {
                    const Icon = tab.icon;
                    const active = activeTabId === tab.id;
                    const underLens = isLifted && hoveredIndex === idx;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        aria-current={active ? 'page' : undefined}
                        aria-label={t(tab.labelKey)}
                        className="relative z-10 flex min-h-[46px] min-w-0 flex-col items-center justify-center gap-0.5 select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 rounded-full"
                        onClick={(e) => {
                          // Keyboard activation fallback (pointer events handle touch/mouse taps & drags)
                          if (e.detail === 0) {
                            if (tab.id === 'search') {
                              openSearchExpand();
                            } else if (location.pathname !== tab.to) {
                              navigate(tab.to);
                            }
                          }
                        }}
                      >
                        <motion.span
                          animate={{ scale: underLens ? 1.12 : 1 }}
                          transition={
                            prefersReduced
                              ? { duration: 0.1 }
                              : { type: 'spring', stiffness: 460, damping: 28 }
                          }
                          className="flex flex-col items-center justify-center gap-0.5"
                        >
                          <Icon
                            strokeWidth={active || underLens ? 2.35 : 1.8}
                            className={`h-[19px] w-[19px] transition-colors duration-150 ${
                              active || underLens
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-slate-700 dark:text-slate-200'
                            }`}
                          />
                          <span
                            className={`max-w-full truncate text-[10px] leading-none tracking-tight whitespace-nowrap transition-colors duration-150 [@media(max-height:480px)]:hidden ${
                              active || underLens
                                ? 'font-bold text-red-700 dark:text-red-400'
                                : 'font-semibold text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {t(tab.labelKey)}
                          </span>
                        </motion.span>
                      </button>
                    );
                  })}
                </div>
              )}
            </LiquidGlass>
          </motion.div>
        </div>
      </div>
    </MotionConfig>
  );
};
