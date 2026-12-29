import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion, MotionConfig } from 'motion/react';
import { Clapperboard, Film, Home, Search, User } from 'lucide-react';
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
  const isFullscreen = useAppFullscreen();
  const { t } = useAppLocale();

  if (isFullscreen) return null;

  const activeTabId = (() => {
    const { pathname } = location;
    if (pathname === '/') return 'home';
    if (pathname === '/movie' || pathname.startsWith('/movie/')) {
      return 'movie';
    }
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
  })();

  return (
    <MotionConfig reducedMotion="user">
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-2.5 sm:px-6 lg:hidden"
        style={{ paddingBottom: 'max(0.55rem, env(safe-area-inset-bottom))' }}
      >
        <nav
          aria-label="Bottom navigation"
          className="kuro-dock-pill pointer-events-auto relative mx-auto grid w-full max-w-[min(392px,calc(100vw-1.25rem))] sm:max-w-[444px] grid-cols-5 items-center rounded-full px-2 py-1.5 sm:px-3.5 sm:py-1.5 [@media(max-height:480px)]:py-1"
        >
          {MOBILE_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTabId === tab.id;
            return (
              <Link
                key={tab.id}
                to={tab.to}
                aria-current={active ? 'page' : undefined}
                aria-label={t(tab.labelKey)}
                className="group relative flex min-h-[44px] min-w-0 flex-col items-center justify-center gap-1 py-0.5 select-none focus-visible:outline-none [@media(max-height:480px)]:gap-0.5"
              >
                <span className="relative flex h-9 w-9 max-[359px]:h-8 max-[359px]:w-8 sm:h-10 sm:w-10 [@media(max-height:480px)]:h-8 [@media(max-height:480px)]:w-8 items-center justify-center rounded-full transition-transform duration-150 ease-out group-active:scale-[0.91] group-focus-visible:ring-2 group-focus-visible:ring-purple-400">
                  <span
                    aria-hidden="true"
                    className="kuro-dock-orb-idle absolute inset-0 rounded-full group-hover:border-white/[0.16]"
                  />

                  {active && (
                    <motion.span
                      layoutId="kuro-dock-active-orb"
                      transition={{
                        type: 'spring',
                        stiffness: 460,
                        damping: 32,
                        mass: 0.78,
                      }}
                      aria-hidden="true"
                      className="kuro-dock-orb-active absolute inset-0 rounded-full"
                    />
                  )}

                  <Icon
                    strokeWidth={active ? 2.25 : 1.75}
                    className={`relative z-10 h-[18px] w-[18px] max-[359px]:h-4 max-[359px]:w-4 sm:h-5 sm:w-5 [@media(max-height:480px)]:h-4 [@media(max-height:480px)]:w-4 transition-colors duration-200 ${
                      active
                        ? 'text-red-500 drop-shadow-[0_0_8px_rgba(239,68,68,0.72)]'
                        : 'text-slate-600 dark:text-slate-300/80 group-hover:text-slate-950 dark:group-hover:text-white'
                    }`}
                  />
                </span>

                <span
                  className={`max-w-full truncate text-[10px] max-[359px]:text-[9px] sm:text-[10.5px] leading-none tracking-tight whitespace-nowrap transition-colors duration-200 [@media(max-height:480px)]:hidden ${
                    active
                      ? 'font-bold text-red-600 dark:text-red-500'
                      : 'font-medium text-slate-600 dark:text-slate-400 group-hover:text-slate-950 dark:group-hover:text-slate-200'
                  }`}
                >
                  {t(tab.labelKey)}
                </span>
              </Link>
            );
          })}
        </nav>
      </div>
    </MotionConfig>
  );
};
