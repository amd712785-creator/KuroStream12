import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { AppUpdateModal } from '@/src/components/AppUpdateModal';
import { AuthModal } from '@/src/components/AuthModal';
import { ErrorBoundary } from '@/src/components/ErrorBoundary';
import { Footer } from '@/src/components/Footer';
import { LoginVpnNoticeModal } from '@/src/components/LoginVpnNoticeModal';
import { MobileBottomNav } from '@/src/components/MobileBottomNav';
import { Navbar } from '@/src/components/Navbar';
import { StartupSplashIntro } from '@/src/components/StartupSplashIntro';
import { LevelUpModal } from '@/src/components/UserLevelXpSection';
import { ASSETS } from '@/src/config/env';
import { AuthProvider, useAuth } from '@/src/context/AuthContext';
import { LoadingThemeProvider } from '@/src/context/LoadingThemeContext';
import { NotificationProvider } from '@/src/context/NotificationContext';
import { ServerProvider } from '@/src/context/ServerContext';
import { DynamicLoadingScreen } from '@/src/components/DynamicLoadingScreen';
import { resolveLoadingArtworkForPath } from '@/src/services/dynamicLoadingService';
import { useAppFullscreen } from '@/src/services/fullscreenBridge';
import { HomePage } from '@/src/pages/HomePage';
import {
  recordSiteVisit,
  sendPresenceHeartbeat,
  sendPresenceOfflineBeacon,
} from '@/src/services/adminService';

import { PopupBannerModal } from '@/src/components/PopupBannerModal';
import {
  ADVANCED_SETTINGS_EVENT,
  getAdvancedSettings,
  getLastVisitedRoute,
  loadAdvancedSettingsFromCloud,
  recordLastVisitedRoute,
} from '@/src/services/advancedSettingsService';
import {
  registerOrHeartbeatCurrentDevice,
  subscribeToCurrentDeviceRevocation,
} from '@/src/services/deviceSessionService';
import { initPushNotifications } from '@/src/services/pushNotificationsClient';
const AnimeDetailPage = lazy(() =>
  import('@/src/pages/AnimeDetailPage').then((m) => ({ default: m.AnimeDetailPage }))
);
const AnimeWorldBrowsePage = lazy(() =>
  import('@/src/pages/AnimeWorldBrowsePage').then((m) => ({ default: m.AnimeWorldBrowsePage }))
);
const AnimeWorldSeriesPage = lazy(() =>
  import('@/src/pages/AnimeWorldSeriesPage').then((m) => ({ default: m.AnimeWorldSeriesPage }))
);
const AnimeWorldWatchPage = lazy(() =>
  import('@/src/pages/AnimeWorldWatchPage').then((m) => ({ default: m.AnimeWorldWatchPage }))
);
const ProfilePage = lazy(() =>
  import('@/src/pages/ProfilePage').then((m) => ({ default: m.ProfilePage }))
);
const ProfileCustomizePage = lazy(() =>
  import('@/src/pages/ProfileCustomizePage').then((m) => ({ default: m.ProfileCustomizePage }))
);
const ProfileEditPage = lazy(() =>
  import('@/src/pages/ProfileEditPage').then((m) => ({ default: m.ProfileEditPage }))
);
const SchedulePage = lazy(() =>
  import('@/src/pages/SchedulePage').then((m) => ({ default: m.SchedulePage }))
);
const ServerCatalogPage = lazy(() =>
  import('@/src/pages/ServerCatalogPage').then((m) => ({ default: m.ServerCatalogPage }))
);
const SettingsPage = lazy(() =>
  import('@/src/pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);
const NotificationsPage = lazy(() =>
  import('@/src/pages/NotificationsPage').then((m) => ({ default: m.NotificationsPage }))
);
const CommunityPage = lazy(() =>
  import('@/src/pages/CommunityPage').then((m) => ({ default: m.CommunityPage }))
);
const WatchPage = lazy(() =>
  import('@/src/pages/WatchPage').then((m) => ({ default: m.WatchPage }))
);
const CharacterDatabasePage = lazy(() =>
  import('@/src/pages/CharacterDatabasePage').then((m) => ({ default: m.CharacterDatabasePage }))
);
const CharacterDetailPage = lazy(() =>
  import('@/src/pages/CharacterDetailPage').then((m) => ({ default: m.CharacterDetailPage }))
);
const CollectionBoxPage = lazy(() =>
  import('@/src/pages/CollectionBoxPage').then((m) => ({ default: m.CollectionBoxPage }))
);
const MoviesPage = lazy(() =>
  import('@/src/pages/MoviesPage').then((m) => ({ default: m.MoviesPage }))
);
const MovieDetailPage = lazy(() =>
  import('@/src/pages/MovieDetailPage').then((m) => ({ default: m.MovieDetailPage }))
);
const MovieWatchPage = lazy(() =>
  import('@/src/pages/MovieWatchPage').then((m) => ({ default: m.MovieWatchPage }))
);
const GlassLabPage = lazy(() =>
  import('@/src/pages/GlassLabPage').then((m) => ({ default: m.GlassLabPage }))
);

function RouteLoadingFallback() {
  const location = useLocation();
  const artwork = resolveLoadingArtworkForPath(location.pathname);
  return (
    <div className="relative mx-auto flex min-h-[62vh] max-w-7xl items-center justify-center overflow-hidden rounded-3xl px-4 py-12">
      <DynamicLoadingScreen
        mode="embedded"
        backgroundImage={artwork}
        message="Preparing CINEFLIX..."
        subMessage="Loading view & media assets"
      />
    </div>
  );
}

function PresenceTracker() {
  const { user, authReady } = useAuth();

  useEffect(() => {
    if (!authReady) return;
    const uid = user?.uid || null;
    const isPrivate = () => getAdvancedSettings().privacy.profilePrivate;
    const visitTimer = window.setTimeout(() => {
      if (!isPrivate()) {
        recordSiteVisit(uid);
      }
    }, 1500);

    const heartbeatTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible' && !isPrivate()) {
        sendPresenceHeartbeat(uid);
      }
    }, 25_000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && !isPrivate()) {
        sendPresenceHeartbeat(uid);
      }
    };

    const handlePageHide = () => {
      sendPresenceOfflineBeacon();
    };

    const handleSettingsChange = () => {
      if (isPrivate()) {
        sendPresenceOfflineBeacon();
      } else if (document.visibilityState === 'visible') {
        sendPresenceHeartbeat(uid);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('beforeunload', handlePageHide);
    window.addEventListener(ADVANCED_SETTINGS_EVENT, handleSettingsChange);

    return () => {
      window.clearTimeout(visitTimer);
      window.clearInterval(heartbeatTimer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('beforeunload', handlePageHide);
      window.removeEventListener(ADVANCED_SETTINGS_EVENT, handleSettingsChange);
    };
  }, [authReady, user?.uid]);

  return null;
}

function AnimatedRoutes() {
  const location = useLocation();
  const navigate = useNavigate();

  return (
    <ErrorBoundary
      resetKey={`${location.pathname}${location.search}`}
      onResetHome={() => navigate('/', { replace: true })}
      fallbackTitle="Unable to display this page"
    >
      <div className="kuro-page-enter">
        <Suspense fallback={<RouteLoadingFallback />}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route
              path="/anime"
              element={
                <ServerCatalogPage
                  key="catalog-anime"
                  animeWorldDefaultTab="home"
                  heading="Anime Catalog"
                  subheading="Explore trending series, films, and verified Hindi dubbed anime"
                />
              }
            />
            <Route
              path="/movies"
              element={
                <ServerCatalogPage
                  key="catalog-movies"
                  animeWorldDefaultTab="movies"
                  presetFormat="MOVIE"
                  heading="Anime Movies"
                  subheading="Feature-length theatrical anime films and cinema specials"
                />
              }
            />
            <Route
              path="/tv-series"
              element={
                <ServerCatalogPage
                  key="catalog-tv"
                  animeWorldDefaultTab="series"
                  presetFormat="TV"
                  heading="Anime TV Series"
                  subheading="Episodic anime series from classic arcs to current simulcasts"
                />
              }
            />
            <Route path="/schedule" element={<SchedulePage />} />
            <Route
              path="/search"
              element={
                <ServerCatalogPage
                  key="catalog-search"
                  animeWorldDefaultTab="search"
                  heading="Browse & Search"
                  subheading="Filter the anime catalog by title, genre, language, format, and release status"
                />
              }
            />
            <Route path="/movie" element={<MoviesPage />} />
            <Route path="/movie/:movieId" element={<MovieDetailPage />} />
            <Route path="/movie/watch/:movieId" element={<MovieWatchPage />} />
            <Route path="/collection" element={<CollectionBoxPage />} />
            <Route path="/anime/:id" element={<AnimeDetailPage />} />
            <Route path="/watch/:id/:episodeId" element={<WatchPage />} />
            <Route path="/animeworld-india" element={<AnimeWorldBrowsePage />} />
            <Route path="/animeworld-india/series/:seriesId" element={<AnimeWorldSeriesPage />} />
            <Route path="/animeworld-india/watch/:kind/:contentId" element={<AnimeWorldWatchPage />} />
            <Route path="/characters" element={<CharacterDatabasePage />} />
            <Route path="/characters/:characterKey" element={<CharacterDetailPage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/profile/customize" element={<ProfileCustomizePage />} />
            <Route path="/profile/edit" element={<ProfileEditPage />} />
            <Route path="/community" element={<CommunityPage />} />
            <Route path="/notifications" element={<NotificationsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/glass-lab" element={<GlassLabPage />} />
            <Route path="/about" element={<Navigate to="/settings?section=about" replace />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </div>
    </ErrorBoundary>
  );
}

function AppShell() {
  const {
    user,
    authReady,
    showLoginVpnNotice,
    dismissLoginVpnNotice,
    toggleWatchlist,
    preferences,
    history,
    signOut,
  } = useAuth();
  const appFullscreen = useAppFullscreen();
  const navigate = useNavigate();
  const location = useLocation();
  const prevUidRef = useRef<string | null>(null);
  const wasUnauthenticatedRef = useRef(false);
  const hasAppliedStartupRouteRef = useRef(false);
  const [sessionRevokedNotice, setSessionRevokedNotice] = useState(false);

  const isAuthenticated = Boolean(user && user.emailVerified);

  useEffect(() => {
    if (!authReady) return;
    if (isAuthenticated) {
      void initPushNotifications({
        onNavigate: (url) => navigate(url),
        sound: preferences.notificationSchedule?.sound,
        snoozeMinutes: preferences.notificationSchedule?.snoozeMinutes,
        onAddAnimeToWatchlist: async ({ animeId, title, posterUrl, episodeNumber }) => {
          await toggleWatchlist({
            id: animeId,
            title: { english: title, romaji: title },
            coverImage: { large: posterUrl || ASSETS.officialLogo, medium: posterUrl || ASSETS.officialLogo },
            episodes: episodeNumber,
          });
        },
      });
    }
    if (!isAuthenticated || !user) {
      prevUidRef.current = null;
      wasUnauthenticatedRef.current = true;
      return;
    }
    const switchedAccount = prevUidRef.current !== null && prevUidRef.current !== user.uid;
    prevUidRef.current = user.uid;
    if (wasUnauthenticatedRef.current || switchedAccount) {
      wasUnauthenticatedRef.current = false;
      hasAppliedStartupRouteRef.current = false;
      if (location.pathname !== '/') {
        navigate('/', { replace: true });
      }
    }
  }, [authReady, isAuthenticated, user, location.pathname, navigate, toggleWatchlist, preferences.notificationSchedule?.sound, preferences.notificationSchedule?.snoozeMinutes]);

  // Hydrate cloud advanced settings & register/monitor current device session
  useEffect(() => {
    if (!authReady || !isAuthenticated || !user) return;
    const uid = user.uid;
    void loadAdvancedSettingsFromCloud(uid);
    void registerOrHeartbeatCurrentDevice(uid);

    const heartbeat = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void registerOrHeartbeatCurrentDevice(uid);
      }
    }, 5 * 60_000);

    const unsubRevocation = subscribeToCurrentDeviceRevocation(uid, () => {
      setSessionRevokedNotice(true);
      void signOut();
    });

    return () => {
      window.clearInterval(heartbeat);
      unsubRevocation();
    };
  }, [authReady, isAuthenticated, user, signOut]);

  // Record last visited tab for Smart App Behavior
  useEffect(() => {
    if (!authReady || !isAuthenticated) return;
    recordLastVisitedRoute(location.pathname);
  }, [authReady, isAuthenticated, location.pathname]);

  // Apply cold-start Smart App Behavior navigation once per authenticated session
  useEffect(() => {
    if (!authReady || !isAuthenticated || hasAppliedStartupRouteRef.current) return;
    if (location.pathname !== '/') {
      hasAppliedStartupRouteRef.current = true;
      return;
    }
    const { behavior } = getAdvancedSettings();
    if (behavior.autoResumeLastSession && history.length > 0) {
      hasAppliedStartupRouteRef.current = true;
      const latest = history[0];
      if (latest?.animeId && latest?.episodeId) {
        navigate(
          `/watch/${latest.animeId}/${encodeURIComponent(latest.episodeId)}?ep=${latest.episodeNumber || 1}`,
          { replace: true }
        );
        return;
      }
    }
    if (behavior.rememberLastTab) {
      const saved = getLastVisitedRoute();
      if (saved && saved !== '/') {
        hasAppliedStartupRouteRef.current = true;
        navigate(saved, { replace: true });
        return;
      }
    }
    if (behavior.defaultStartupPage && behavior.defaultStartupPage !== '/') {
      hasAppliedStartupRouteRef.current = true;
      navigate(behavior.defaultStartupPage, { replace: true });
      return;
    }
    hasAppliedStartupRouteRef.current = true;
  }, [authReady, isAuthenticated, location.pathname, history, navigate]);

  // Listen for native Android notification quick actions forwarded from CineflixMessagingService
  useEffect(() => {
    if (!authReady) return;
    const processNativeAction = (detail: Record<string, unknown> | undefined) => {
      if (!detail) return;
      const actionId = String(detail.actionId || 'tap');
      const rawAnimeId = Number(detail.animeId);
      const animeId = Number.isFinite(rawAnimeId) && rawAnimeId > 0 ? Math.round(rawAnimeId) : undefined;
      const rawEp = Number(detail.episodeNumber);
      const episodeNumber = Number.isFinite(rawEp) && rawEp >= 0 ? Math.round(rawEp) : undefined;
      const movieId = typeof detail.movieId === 'string' && detail.movieId.trim() ? detail.movieId.trim() : undefined;
      const actionUrl = typeof detail.actionUrl === 'string' && detail.actionUrl.trim() ? detail.actionUrl.trim() : undefined;
      const title = typeof detail.title === 'string' && detail.title.trim() ? detail.title.trim() : 'CINEFLIX';
      const message = typeof detail.message === 'string' ? detail.message : '';
      const posterUrl = typeof detail.posterUrl === 'string' && detail.posterUrl.trim() ? detail.posterUrl.trim() : undefined;
      const contentType = typeof detail.contentType === 'string' ? detail.contentType : undefined;
      const notifId = typeof detail.notificationId === 'string' && detail.notificationId.trim()
        ? detail.notificationId.trim()
        : `native_${Date.now()}`;

      if (actionId === 'add_watchlist' && animeId && isAuthenticated) {
        void toggleWatchlist({
          id: animeId,
          title: { english: title, romaji: title },
          coverImage: { large: posterUrl || ASSETS.officialLogo, medium: posterUrl || ASSETS.officialLogo },
          episodes: episodeNumber,
        }).catch(() => {});
      }

      if (actionId === 'remind_later' && user && user.emailVerified) {
        const snoozeMin = preferences.notificationSchedule?.snoozeMinutes || 60;
        void import('@/src/services/notificationService').then((mod) =>
          mod.scheduleNotificationReminder(
            user.uid,
            {
              id: notifId,
              title,
              message,
              posterUrl,
              contentType: contentType as 'anime' | 'movie' | 'episode' | 'series' | 'announcement' | undefined,
              animeId,
              movieId,
              episodeNumber,
              actionUrl,
            },
            Date.now() + snoozeMin * 60_000
          )
        ).catch(() => {});
        navigate('/notifications');
        return;
      }

      if (actionId === 'watch_now' || actionId === 'open_episode') {
        if (movieId) {
          navigate(`/movie/watch/${encodeURIComponent(movieId)}`);
        } else if (animeId) {
          navigate(episodeNumber ? `/anime/${animeId}?ep=${episodeNumber}` : `/anime/${animeId}`);
        } else if (actionUrl) {
          navigate(actionUrl);
        } else {
          navigate('/notifications');
        }
        return;
      }

      if (actionUrl) {
        navigate(actionUrl);
      } else if (movieId) {
        navigate(`/movie/${encodeURIComponent(movieId)}`);
      } else if (animeId) {
        navigate(`/anime/${animeId}`);
      } else {
        navigate('/notifications');
      }
    };

    const handler = (ev: Event) => {
      processNativeAction((ev as CustomEvent<Record<string, unknown>>).detail);
    };

    window.addEventListener('cineflix:native-notification-action', handler);
    const pending = (window as unknown as { __CINEFLIX_PENDING_NOTIF__?: Record<string, unknown> })
      .__CINEFLIX_PENDING_NOTIF__;
    if (pending) {
      delete (window as unknown as { __CINEFLIX_PENDING_NOTIF__?: Record<string, unknown> })
        .__CINEFLIX_PENDING_NOTIF__;
      processNativeAction(pending);
    }
    return () => window.removeEventListener('cineflix:native-notification-action', handler);
  }, [authReady, isAuthenticated, user, navigate, toggleWatchlist, preferences.notificationSchedule?.snoozeMinutes]);

  if (!authReady) {
    return (
      <div className="relative flex min-h-screen flex-col items-center justify-center bg-white text-slate-900 dark:bg-black dark:text-slate-100">
        <StartupSplashIntro />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-white text-slate-900 dark:bg-black dark:text-slate-100">
        {sessionRevokedNotice && (
          <div className="fixed top-4 left-1/2 z-[120] w-[min(92vw,420px)] -translate-x-1/2 rounded-2xl border border-red-500/45 bg-black/95 px-4 py-3 text-center text-xs font-semibold text-white shadow-2xl">
            This device session was signed out remotely from another device.
            <button
              type="button"
              onClick={() => setSessionRevokedNotice(false)}
              className="ml-3 text-red-400 underline hover:text-red-300"
            >
              Dismiss
            </button>
          </div>
        )}
        <AuthModal mandatory />
        <StartupSplashIntro />
      </div>
    );
  }

  return (
    <div
      className={`relative flex min-h-screen flex-col overflow-x-clip text-slate-900 dark:text-slate-100 ${
        appFullscreen ? 'bg-black' : 'bg-white dark:bg-[var(--theme-bg,#000000)]'
      }`}
    >
      {/* Subtle ambient neon purple & crimson red spotlight behind viewport */}
      {!appFullscreen && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 -top-44 h-[26rem] opacity-45 dark:opacity-100 bg-[radial-gradient(ellipse_60%_100%_at_35%_0%,rgba(124,58,237,0.12),transparent_68%),radial-gradient(ellipse_55%_90%_at_75%_0%,rgba(225,29,72,0.08),transparent_70%)] dark:bg-[radial-gradient(ellipse_60%_100%_at_32%_0%,rgba(147,51,234,0.18),transparent_68%),radial-gradient(ellipse_55%_90%_at_76%_0%,rgba(225,29,72,0.13),transparent_70%)]"
        />
      )}
      {!appFullscreen && <Navbar />}
      <main
        className={`flex-1 ${
          appFullscreen
            ? 'p-0'
            : 'relative pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-10'
        }`}
      >
        <AnimatedRoutes />
      </main>
      {!appFullscreen && <Footer />}
      {!appFullscreen && <MobileBottomNav />}
      <AuthModal />
      <AppUpdateModal />
      <LevelUpModal />
      <LoginVpnNoticeModal open={showLoginVpnNotice} onDismiss={dismissLoginVpnNotice} />
      <PopupBannerModal />
      <StartupSplashIntro />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary fallbackTitle="CINEFLIX encountered an unexpected error">
      <BrowserRouter>
        <AuthProvider>
          <NotificationProvider>
            <ServerProvider>
              <LoadingThemeProvider>
                <PresenceTracker />
                <AppShell />
              </LoadingThemeProvider>
            </ServerProvider>
          </NotificationProvider>
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
