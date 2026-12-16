import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bell,
  Check,
  CheckCheck,
  ExternalLink,
  Settings2,
  Trash2,
} from 'lucide-react';
import {
  formatRelativeNotificationTime,
  getNotificationCategoryMeta,
} from '@/src/components/NotificationBell';
import { ASSETS } from '@/src/config/env';
import { useNotifications } from '@/src/context/NotificationContext';
import {
  ALL_NOTIFICATION_CATEGORIES,
  NOTIFICATION_CATEGORY_LABELS,
} from '@/src/services/notificationService';
import type { NotificationCategory, UnifiedNotificationItem } from '@/src/types/anime';

type FilterMode = 'all' | 'unread' | NotificationCategory;

export const NotificationsPage: React.FC = () => {
  const navigate = useNavigate();
  const { notifications, unreadCount, loading, markRead, markAllRead, removeNotification } =
    useNotifications();

  const [filter, setFilter] = useState<FilterMode>('all');
  const [markingAll, setMarkingAll] = useState(false);

  const filtered = useMemo(() => {
    return notifications.filter((item) => {
      if (filter === 'all') return true;
      if (filter === 'unread') return !item.read;
      return item.category === filter;
    });
  }, [notifications, filter]);

  const handleMarkAll = async () => {
    setMarkingAll(true);
    try {
      await markAllRead();
    } finally {
      setMarkingAll(false);
    }
  };

  const handleAction = async (item: UnifiedNotificationItem) => {
    if (!item.read) {
      await markRead(item).catch(() => {});
    }
    if (item.actionUrl) {
      if (/^https?:\/\//i.test(item.actionUrl)) {
        window.location.assign(item.actionUrl);
      } else {
        navigate(item.actionUrl);
      }
    } else if (item.animeId) {
      navigate(`/anime/${item.animeId}`);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      {/* Header */}
      <div className="kuro-liquid-sheet rounded-[28px] border border-red-500/20 p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3.5">
            <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-2xl border border-red-500/45 bg-black shadow-[0_0_24px_rgba(239,68,68,0.3)]">
              <img
                src={ASSETS.officialLogo}
                alt="CINEFLIX"
                className="h-full w-full object-cover object-center"
              />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-display text-balance text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white">
                  CINEFLIX Notifications
                </h1>
                {unreadCount > 0 && (
                  <span className="kuro-liquid-pill rounded-full border-red-500/45 bg-red-500/15 px-3 py-0.5 text-xs font-bold text-red-700 dark:text-red-200 tabular-nums">
                    {unreadCount} unread
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                Episodes, movies, new releases, service alerts, account &amp; app updates
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link
              to="/settings?section=notifications"
              className="kuro-btn-glass inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold whitespace-nowrap"
            >
              <Settings2 className="h-4 w-4" />
              <span>Preferences</span>
            </Link>
            {unreadCount > 0 && (
              <button
                type="button"
                disabled={markingAll}
                onClick={handleMarkAll}
                className="kuro-crimson-cta inline-flex min-h-[42px] items-center justify-center gap-2 rounded-full px-5 py-2 text-xs sm:text-sm font-semibold text-white whitespace-nowrap"
              >
                <CheckCheck className="h-4 w-4" />
                <span>{markingAll ? 'Updating...' : 'Mark All Read'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="no-scrollbar mt-5 flex flex-nowrap sm:flex-wrap items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`min-h-[42px] shrink-0 whitespace-nowrap rounded-full px-4 py-1.5 text-xs font-semibold transition-colors tabular-nums ${
              filter === 'all' ? 'kuro-btn-active' : 'kuro-btn-glass text-slate-700 dark:text-slate-300'
            }`}
          >
            All ({notifications.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('unread')}
            className={`min-h-[42px] shrink-0 whitespace-nowrap rounded-full px-4 py-1.5 text-xs font-semibold transition-colors tabular-nums ${
              filter === 'unread' ? 'kuro-btn-active' : 'kuro-btn-glass text-slate-700 dark:text-slate-300'
            }`}
          >
            Unread ({unreadCount})
          </button>
          {ALL_NOTIFICATION_CATEGORIES.map((cat) => {
            const count = notifications.filter((n) => n.category === cat).length;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setFilter(cat)}
                className={`min-h-[42px] shrink-0 whitespace-nowrap rounded-full px-4 py-1.5 text-xs font-semibold transition-colors tabular-nums ${
                  filter === cat ? 'kuro-btn-active' : 'kuro-btn-glass text-slate-700 dark:text-slate-300'
                }`}
              >
                {NOTIFICATION_CATEGORY_LABELS[cat]} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* List */}
      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="kuro-skeleton h-24 rounded-3xl border border-slate-200 dark:border-white/[0.08]" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="kuro-liquid-glass rounded-[28px] px-6 py-14 text-center">
          <Bell className="mx-auto h-9 w-9 text-slate-400 dark:text-slate-500" />
          <h2 className="font-display mt-3 text-base font-bold text-slate-900 dark:text-white">No notifications to display</h2>
          <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            {filter === 'unread'
              ? 'All your notifications have been marked as read.'
              : 'Add airing anime to your watchlist or check back later for updates.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {filtered.map((item) => {
            const meta = getNotificationCategoryMeta(item.category);
            const Icon = meta.icon;
            const hasDestination = Boolean(item.actionUrl || item.animeId);
            return (
              <article
                key={`${item.source}-${item.id}`}
                className={`kuro-card-glass-rim rounded-3xl p-4 sm:p-5 transition-colors ${
                  item.read
                    ? ''
                    : 'border-red-500/45 shadow-[0_0_24px_-12px_rgba(239,68,68,0.32)] dark:shadow-[0_0_28px_-12px_rgba(239,68,68,0.48)]'
                }`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 flex-1 items-start gap-3.5">
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border ${meta.badgeClass}`}
                    >
                      <Icon className="h-5 w-5" />
                    </span>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                        {!item.read && (
                          <span className="rounded-full border border-rose-500/35 dark:border-rose-400/35 bg-rose-500/15 dark:bg-rose-500/20 px-2.5 py-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-200">
                            Unread
                          </span>
                        )}
                        <span className="text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
                          {formatRelativeNotificationTime(item.createdAt)} ·{' '}
                          {new Date(item.createdAt).toLocaleString(undefined, {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>

                      <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white break-words">
                        {item.title}
                      </h3>
                      <p className="text-xs sm:text-sm leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-line break-words">
                        {item.message}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
                    {hasDestination && (
                      <button
                        type="button"
                        onClick={() => void handleAction(item)}
                        className="kuro-btn-glass inline-flex min-h-[42px] items-center gap-1.5 rounded-full border-purple-500/35 dark:border-purple-400/35 px-4 py-1.5 text-xs font-semibold text-purple-700 dark:text-purple-200 hover:text-purple-900 dark:hover:text-white whitespace-nowrap shrink-0"
                      >
                        <span>Open</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </button>
                    )}

                    {!item.read && (
                      <button
                        type="button"
                        onClick={() => void markRead(item)}
                        className="kuro-btn-glass inline-flex min-h-[42px] items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:text-emerald-900 dark:hover:text-emerald-200 whitespace-nowrap shrink-0"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Mark Read</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void removeNotification(item)}
                      aria-label="Delete notification"
                      className="kuro-btn-glass inline-flex min-h-[42px] items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:border-rose-500/40 hover:text-rose-800 dark:hover:text-rose-200 whitespace-nowrap shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
