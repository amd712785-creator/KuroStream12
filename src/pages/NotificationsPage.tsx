import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bell,
  BellOff,
  CheckCheck,
  Clock,
  Layers,
  Moon,
  Settings2,
  Trash2,
} from 'lucide-react';
import {
  NotificationGroupCard,
  RichNotificationCard,
} from '@/src/components/RichNotificationCard';
import { ASSETS } from '@/src/config/env';
import { useAuth } from '@/src/context/AuthContext';
import { useNotifications } from '@/src/context/NotificationContext';
import {
  groupSimilarNotifications,
  inferContentType,
  resolveNotificationRoute,
} from '@/src/services/notificationService';
import type { UnifiedNotificationItem } from '@/src/types/anime';

type InboxFilterTab =
  | 'all'
  | 'unread'
  | 'anime'
  | 'movies'
  | 'episodes'
  | 'announcements'
  | 'reminders';

function matchesTab(item: UnifiedNotificationItem, tab: InboxFilterTab): boolean {
  if (tab === 'all') return true;
  if (tab === 'unread') return !item.read;
  if (tab === 'episodes') {
    return item.category === 'new_episode';
  }
  if (tab === 'movies') {
    return item.category === 'new_movie' || Boolean(item.movieId) || item.contentType === 'movie';
  }
  if (tab === 'anime') {
    const ct = inferContentType(item);
    return (
      item.category === 'new_release' ||
      item.category === 'new_content' ||
      ct === 'anime' ||
      ct === 'series'
    );
  }
  if (tab === 'announcements') {
    return (
      item.category === 'admin_announcement' ||
      item.category === 'app_update' ||
      item.category === 'maintenance' ||
      item.category === 'service_alert' ||
      item.category === 'account_alert'
    );
  }
  return false;
}

export const NotificationsPage: React.FC = () => {
  const navigate = useNavigate();
  const { isInWatchlist, toggleWatchlist } = useAuth();
  const {
    notifications,
    reminders,
    unreadCount,
    loading,
    scheduleSettings,
    isQuietHoursActive,
    markRead,
    markUnread,
    markAllRead,
    removeNotification,
    clearAllNotifications,
    scheduleReminder,
    dismissReminder,
  } = useNotifications();

  const [activeTab, setActiveTab] = useState<InboxFilterTab>('all');
  const [groupSimilar, setGroupSimilar] = useState<boolean>(true);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [markingAll, setMarkingAll] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const tabCounts = useMemo(() => {
    return {
      all: notifications.length,
      unread: unreadCount,
      anime: notifications.filter((n) => matchesTab(n, 'anime')).length,
      movies: notifications.filter((n) => matchesTab(n, 'movies')).length,
      episodes: notifications.filter((n) => matchesTab(n, 'episodes')).length,
      announcements: notifications.filter((n) => matchesTab(n, 'announcements')).length,
      reminders: reminders.filter((r) => r.status === 'pending').length,
    };
  }, [notifications, unreadCount, reminders]);

  const filtered = useMemo(() => {
    if (activeTab === 'reminders') return [];
    return notifications.filter((item) => matchesTab(item, activeTab));
  }, [notifications, activeTab]);

  const groupedBuckets = useMemo(() => {
    return groupSimilarNotifications(filtered);
  }, [filtered]);

  const navigateToTarget = async (item: UnifiedNotificationItem, route: string) => {
    if (!item.read) {
      await markRead(item).catch(() => {});
    }
    if (/^https?:\/\//i.test(route)) {
      window.location.assign(route);
    } else {
      navigate(route);
    }
  };

  const handleToggleWatchlist = async (item: UnifiedNotificationItem) => {
    if (!item.animeId) return;
    const cleanTitle = item.title
      .replace(/^(New Episode Released:|Episode Releasing Soon:|New Anime:)\s*/i, '')
      .trim();
    await toggleWatchlist({
      id: item.animeId,
      title: { english: cleanTitle || item.title, romaji: cleanTitle || item.title },
      coverImage: { large: item.posterUrl || ASSETS.officialLogo, medium: item.posterUrl || ASSETS.officialLogo },
      episodes: item.episodeNumber,
    });
  };

  const handleMarkAll = async () => {
    setMarkingAll(true);
    try {
      await markAllRead();
    } finally {
      setMarkingAll(false);
    }
  };

  const handleClearAll = async () => {
    setClearingAll(true);
    try {
      await clearAllNotifications();
      setConfirmClear(false);
    } finally {
      setClearingAll(false);
    }
  };

  const handleMarkGroupRead = (items: UnifiedNotificationItem[]) => {
    items.forEach((it) => {
      if (!it.read) {
        void markRead(it).catch(() => {});
      }
    });
  };

  const renderCard = (item: UnifiedNotificationItem) => (
    <RichNotificationCard
      item={item}
      showPoster={scheduleSettings.posterNotificationsEnabled}
      isWatchlisted={typeof item.animeId === 'number' ? isInWatchlist(item.animeId) : false}
      defaultSnoozeMinutes={scheduleSettings.snoozeMinutes}
      onOpenDetails={(n, route) => void navigateToTarget(n, route)}
      onWatchNow={(n, route) => void navigateToTarget(n, route)}
      onToggleWatchlist={handleToggleWatchlist}
      onRemindLater={async (n, atMs) => {
        await scheduleReminder(n, atMs);
      }}
      onMarkRead={(n) => void markRead(n)}
      onMarkUnread={(n) => void markUnread(n)}
      onDelete={(n) => void removeNotification(n)}
    />
  );

  const tabs: Array<{ id: InboxFilterTab; label: string; count: number }> = [
    { id: 'all', label: 'All', count: tabCounts.all },
    { id: 'unread', label: 'Unread', count: tabCounts.unread },
    { id: 'anime', label: 'New Anime', count: tabCounts.anime },
    { id: 'movies', label: 'New Movies', count: tabCounts.movies },
    { id: 'episodes', label: 'New Episodes', count: tabCounts.episodes },
    { id: 'announcements', label: 'Announcements', count: tabCounts.announcements },
    { id: 'reminders', label: 'Reminders', count: tabCounts.reminders },
  ];

  const pendingReminders = reminders.filter((r) => r.status === 'pending');

  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 py-6 sm:px-6 sm:py-8">
      {/* Smart Inbox Header */}
      <header className="rounded-[28px] border border-red-500/20 bg-white/90 p-5 backdrop-blur-xl dark:bg-[#09090d]/95 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-2xl border border-red-500/50 bg-black shadow-[0_0_24px_rgba(239,68,68,0.28)]">
              <img
                src={ASSETS.officialLogo}
                alt="CINEFLIX"
                className="h-full w-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                <h1 className="font-display text-xl sm:text-2xl font-black tracking-tight text-slate-950 dark:text-white">
                  Smart Notification Inbox
                </h1>
                {unreadCount > 0 && (
                  <span className="text-xs font-bold text-red-600 dark:text-red-400 tabular-nums">
                    {unreadCount} unread
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                Movies · Anime · New Episodes · Announcements
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeTab !== 'reminders' && (
              <button
                type="button"
                onClick={() => setGroupSimilar((v) => !v)}
                className={`inline-flex min-h-[42px] shrink-0 whitespace-nowrap items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition-colors ${
                  groupSimilar ? 'kuro-btn-active' : 'kuro-btn-glass'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                <span>{groupSimilar ? 'Grouped' : 'Group Similar'}</span>
              </button>
            )}

            <Link
              to="/settings?section=notifications"
              className="kuro-btn-glass inline-flex min-h-[42px] shrink-0 whitespace-nowrap items-center gap-1.5 rounded-full px-4 text-xs font-semibold"
            >
              <Settings2 className="h-3.5 w-3.5" />
              <span>Schedule</span>
            </Link>

            {unreadCount > 0 && (
              <button
                type="button"
                disabled={markingAll}
                onClick={() => void handleMarkAll()}
                className="kuro-crimson-cta inline-flex min-h-[42px] shrink-0 whitespace-nowrap items-center gap-1.5 rounded-full px-4 text-xs font-bold disabled:opacity-60"
              >
                <CheckCheck className="h-4 w-4" />
                <span>{markingAll ? 'Updating...' : 'Mark All Read'}</span>
              </button>
            )}

            {notifications.length > 0 &&
              (confirmClear ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={clearingAll}
                    onClick={() => void handleClearAll()}
                    className="min-h-[42px] shrink-0 whitespace-nowrap rounded-full bg-rose-600 px-4 text-xs font-bold text-white disabled:opacity-60"
                  >
                    {clearingAll ? 'Clearing...' : 'Confirm Clear'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="kuro-btn-glass min-h-[42px] shrink-0 whitespace-nowrap rounded-full px-3.5 text-xs font-semibold"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="kuro-btn-glass inline-flex min-h-[42px] shrink-0 whitespace-nowrap items-center gap-1.5 rounded-full px-4 text-xs font-semibold text-rose-700 dark:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Clear All</span>
                </button>
              ))}
          </div>
        </div>

        {/* Status notice when alerts are paused or quiet hours are active */}
        {(!scheduleSettings.enabled || isQuietHoursActive) && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-200">
            <span className="inline-flex items-center gap-2 font-medium">
              {!scheduleSettings.enabled ? (
                <>
                  <BellOff className="h-4 w-4 shrink-0" />
                  <span>Notifications are currently paused in your schedule settings.</span>
                </>
              ) : (
                <>
                  <Moon className="h-4 w-4 shrink-0" />
                  <span>
                    Quiet Hours active ({scheduleSettings.quietHoursStart} –{' '}
                    {scheduleSettings.quietHoursEnd}). Popups and sounds are muted.
                  </span>
                </>
              )}
            </span>
            <Link
              to="/settings?section=notifications"
              className="font-bold underline underline-offset-2 whitespace-nowrap"
            >
              Adjust schedule
            </Link>
          </div>
        )}

        {/* Filter Tabs */}
        <nav
          aria-label="Notification categories"
          className="no-scrollbar mt-5 flex flex-nowrap items-center gap-2 overflow-x-auto pb-1"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex min-h-[40px] shrink-0 whitespace-nowrap items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition-colors tabular-nums ${
                  active
                    ? 'kuro-crimson-cta'
                    : 'kuro-btn-glass text-slate-700 dark:text-slate-300'
                }`}
              >
                <span>{tab.label}</span>
                <span className={active ? 'text-white/85' : 'text-slate-500 dark:text-slate-400'}>
                  {tab.count}
                </span>
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Content */}
      {loading ? (
        <div className="space-y-3.5">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="kuro-skeleton h-32 rounded-[24px] border border-slate-200 dark:border-white/[0.08]"
            />
          ))}
        </div>
      ) : activeTab === 'reminders' ? (
        pendingReminders.length === 0 ? (
          <div className="rounded-[28px] border border-slate-200/80 bg-white/80 px-6 py-14 text-center dark:border-white/[0.08] dark:bg-[#0c0d12]/80">
            <Clock className="mx-auto h-9 w-9 text-slate-400 dark:text-slate-500" />
            <h2 className="mt-3 font-display text-base font-bold text-slate-900 dark:text-white">
              No scheduled reminders
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              Tap &ldquo;Remind Me Later&rdquo; on any notification to schedule a personal watch alert.
            </p>
          </div>
        ) : (
          <div className="space-y-3.5">
            {pendingReminders.map((rem) => {
              const targetRoute = resolveNotificationRoute(rem);
              const dueLabel = new Date(rem.remindAt).toLocaleString(undefined, {
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              });
              return (
                <article
                  key={rem.id}
                  className="flex flex-col gap-3 rounded-[24px] border border-red-500/25 bg-white/90 p-4 dark:bg-[#0e0d12]/95 sm:flex-row sm:items-center sm:justify-between sm:p-5"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3.5">
                    <div className="flex h-12 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-red-500/15 text-red-500">
                      {rem.posterUrl && scheduleSettings.posterNotificationsEnabled ? (
                        <img
                          src={rem.posterUrl}
                          alt={rem.title}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <Clock className="h-5 w-5" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-bold text-red-600 dark:text-red-400 tabular-nums">
                        Scheduled · {dueLabel}
                      </p>
                      <h3 className="mt-0.5 font-display text-sm sm:text-base font-bold text-slate-950 dark:text-white break-words">
                        {rem.title}
                      </h3>
                      <p className="mt-0.5 line-clamp-2 text-xs text-slate-600 dark:text-slate-400">
                        {rem.message}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2 self-end sm:self-auto">
                    <button
                      type="button"
                      onClick={() => navigate(targetRoute)}
                      className="kuro-btn-glass min-h-[40px] rounded-full px-4 text-xs font-semibold whitespace-nowrap"
                    >
                      Open Now
                    </button>
                    <button
                      type="button"
                      onClick={() => void dismissReminder(rem.id)}
                      className="kuro-btn-glass flex h-10 w-10 items-center justify-center rounded-full text-slate-500 hover:text-rose-500"
                      aria-label="Remove reminder"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : filtered.length === 0 ? (
        <div className="rounded-[28px] border border-slate-200/80 bg-white/80 px-6 py-14 text-center dark:border-white/[0.08] dark:bg-[#0c0d12]/80">
          <Bell className="mx-auto h-9 w-9 text-slate-400 dark:text-slate-500" />
          <h2 className="mt-3 font-display text-base font-bold text-slate-900 dark:text-white">
            {activeTab === 'unread' ? 'All caught up' : 'No notifications here yet'}
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            {activeTab === 'unread'
              ? 'Every alert in your inbox has been read.'
              : 'Follow anime or check back soon for new movies, episodes, and CINEFLIX updates.'}
          </p>
        </div>
      ) : groupSimilar ? (
        <div className="space-y-3.5">
          {groupedBuckets.map((bucket) => {
            if (bucket.items.length === 1) {
              const single = bucket.items[0];
              return <React.Fragment key={bucket.groupKey}>{renderCard(single)}</React.Fragment>;
            }
            const expanded = Boolean(expandedGroups[bucket.groupKey]);
            return (
              <NotificationGroupCard
                key={bucket.groupKey}
                group={bucket}
                expanded={expanded}
                onToggleExpand={() =>
                  setExpandedGroups((prev) => ({
                    ...prev,
                    [bucket.groupKey]: !prev[bucket.groupKey],
                  }))
                }
                onMarkGroupRead={handleMarkGroupRead}
                renderCard={renderCard}
              />
            );
          })}
        </div>
      ) : (
        <div className="space-y-3.5">
          {filtered.map((item) => (
            <React.Fragment key={`${item.source}-${item.id}`}>{renderCard(item)}</React.Fragment>
          ))}
        </div>
      )}
    </div>
  );
};
