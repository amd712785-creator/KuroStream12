import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  MailOpen,
  Play,
  Trash2,
} from 'lucide-react';
import { ASSETS } from '@/src/config/env';
import {
  formatRelativeNotificationTime,
  getNotificationCategoryMeta,
} from '@/src/components/NotificationBell';
import {
  inferContentType,
  resolveNotificationRoute,
  resolveNotificationWatchRoute,
  type NotificationGroupBucket,
} from '@/src/services/notificationService';
import type { UnifiedNotificationItem } from '@/src/types/anime';

interface RichNotificationCardProps {
  item: UnifiedNotificationItem;
  showPoster: boolean;
  isWatchlisted: boolean;
  defaultSnoozeMinutes: number;
  onOpenDetails: (item: UnifiedNotificationItem, route: string) => void;
  onWatchNow: (item: UnifiedNotificationItem, route: string) => void;
  onToggleWatchlist: (item: UnifiedNotificationItem) => Promise<void>;
  onRemindLater: (item: UnifiedNotificationItem, remindAtMs: number) => Promise<void>;
  onMarkRead: (item: UnifiedNotificationItem) => void;
  onMarkUnread: (item: UnifiedNotificationItem) => void;
  onDelete: (item: UnifiedNotificationItem) => void;
}

function buildRemindOptions(defaultSnoozeMinutes: number): Array<{ label: string; atMs: number }> {
  const now = new Date();
  const options: Array<{ label: string; atMs: number }> = [
    { label: 'In 30 min', atMs: now.getTime() + 30 * 60_000 },
    { label: 'In 1 hour', atMs: now.getTime() + 60 * 60_000 },
    { label: 'In 3 hours', atMs: now.getTime() + 3 * 60 * 60_000 },
  ];

  if (
    defaultSnoozeMinutes !== 30 &&
    defaultSnoozeMinutes !== 60 &&
    defaultSnoozeMinutes !== 180
  ) {
    options.unshift({
      label: `Default (${defaultSnoozeMinutes >= 60 ? `${Math.round(defaultSnoozeMinutes / 60)}h` : `${defaultSnoozeMinutes}m`})`,
      atMs: now.getTime() + defaultSnoozeMinutes * 60_000,
    });
  }

  const tonight = new Date(now);
  tonight.setHours(21, 0, 0, 0);
  if (tonight.getTime() > now.getTime() + 20 * 60_000) {
    options.push({ label: 'Tonight 9 PM', atMs: tonight.getTime() });
  }

  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(20, 0, 0, 0);
  options.push({ label: 'Tomorrow 8 PM', atMs: tomorrow.getTime() });

  return options;
}

export const RichNotificationCard: React.FC<RichNotificationCardProps> = ({
  item,
  showPoster,
  isWatchlisted,
  defaultSnoozeMinutes,
  onOpenDetails,
  onWatchNow,
  onToggleWatchlist,
  onRemindLater,
  onMarkRead,
  onMarkUnread,
  onDelete,
}) => {
  const [posterFailed, setPosterFailed] = useState(false);
  const [remindOpen, setRemindOpen] = useState(false);
  const [reminderFeedback, setReminderFeedback] = useState<string | null>(null);
  const [busyWatchlist, setBusyWatchlist] = useState(false);
  const [busyRemind, setBusyRemind] = useState(false);
  const [expandedText, setExpandedText] = useState(false);

  const meta = getNotificationCategoryMeta(item.category);
  const Icon = meta.icon;
  const contentType = inferContentType(item);
  const detailRoute = resolveNotificationRoute(item);
  const watchRoute = resolveNotificationWatchRoute(item);
  const hasDestination = detailRoute !== '/notifications' || Boolean(item.actionUrl);
  const canWatch =
    contentType === 'movie' ||
    contentType === 'episode' ||
    contentType === 'anime' ||
    typeof item.animeId === 'number' ||
    Boolean(item.movieId);
  const canWatchlist = typeof item.animeId === 'number' && item.animeId > 0;
  const showArtwork = showPoster && Boolean(item.posterUrl) && !posterFailed;
  const isLongMessage = item.message.length > 150;

  const remindOptions = useMemo(
    () => buildRemindOptions(defaultSnoozeMinutes),
    [defaultSnoozeMinutes]
  );

  const handleWatchlistClick = async () => {
    if (!canWatchlist || busyWatchlist) return;
    setBusyWatchlist(true);
    try {
      await onToggleWatchlist(item);
    } finally {
      setBusyWatchlist(false);
    }
  };

  const handleScheduleRemind = async (label: string, atMs: number) => {
    setBusyRemind(true);
    try {
      await onRemindLater(item, atMs);
      setRemindOpen(false);
      setReminderFeedback(`Scheduled for ${label}`);
      window.setTimeout(() => setReminderFeedback(null), 3000);
    } finally {
      setBusyRemind(false);
    }
  };

  const fullTimestamp = new Date(item.createdAt).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <article
      className={`group relative overflow-visible rounded-[24px] border transition-colors ${
        item.read
          ? 'border-slate-200/80 bg-white/85 dark:border-white/[0.08] dark:bg-[#0c0d12]/90'
          : 'border-red-500/45 bg-white dark:bg-[#110c0e]/95 shadow-[0_12px_32px_-20px_rgba(239,68,68,0.5)]'
      }`}
    >
      <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-start sm:p-5">
        {/* Poster Artwork or Branded Category Frame */}
        <button
          type="button"
          onClick={() => onOpenDetails(item, detailRoute)}
          className="relative flex w-full shrink-0 overflow-hidden rounded-2xl bg-gradient-to-br from-neutral-900 via-black to-red-950/60 text-left sm:h-[132px] sm:w-[92px] h-[168px]"
          aria-label={`Open ${item.title}`}
        >
          {showArtwork ? (
            <>
              <img
                src={item.posterUrl}
                alt={item.title}
                loading="lazy"
                referrerPolicy="no-referrer"
                onError={() => setPosterFailed(true)}
                className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.03]"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/25" />
              <div className="absolute left-2 top-2 flex items-center gap-1 rounded-md bg-black/70 px-1.5 py-0.5 backdrop-blur-sm">
                <img
                  src={ASSETS.officialLogo}
                  alt="CINEFLIX"
                  className="h-3.5 w-3.5 rounded-sm object-cover"
                />
                <span className="text-[9px] font-black tracking-[0.14em] text-white">CF</span>
              </div>
              {typeof item.episodeNumber === 'number' && item.episodeNumber > 0 && (
                <span className="absolute bottom-2 left-2 rounded-md bg-red-600/95 px-2 py-0.5 text-[10px] font-black tracking-wide text-white tabular-nums">
                  EP {item.episodeNumber}
                </span>
              )}
            </>
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-3 text-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-red-500/15 text-red-400">
                <Icon className="h-5 w-5" />
              </div>
              <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/75">
                {contentType}
              </span>
            </div>
          )}
        </button>

        {/* Body & Quick Actions */}
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div className="space-y-1.5">
            {/* Clean unboxed metadata row */}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-medium text-slate-600 dark:text-slate-400">
              <span
                className={`inline-flex items-center gap-1.5 font-bold ${
                  item.read ? 'text-slate-600 dark:text-slate-300' : 'text-red-600 dark:text-red-400'
                }`}
              >
                {!item.read && (
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-red-500"
                    aria-hidden="true"
                  />
                )}
                {meta.label}
              </span>
              <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">
                ·
              </span>
              <span className="tabular-nums">{formatRelativeNotificationTime(item.createdAt)}</span>
              <span aria-hidden="true" className="hidden sm:inline text-slate-400 dark:text-slate-600">
                ·
              </span>
              <span className="hidden sm:inline tabular-nums">{fullTimestamp}</span>
              {typeof item.episodeNumber === 'number' && item.episodeNumber > 0 && !showArtwork && (
                <>
                  <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">
                    ·
                  </span>
                  <span className="font-bold text-red-500 tabular-nums">
                    Episode {item.episodeNumber}
                  </span>
                </>
              )}
            </div>

            <h3 className="font-display text-base sm:text-[17px] font-bold leading-snug text-slate-950 dark:text-white break-words">
              {item.title}
            </h3>

            <p
              className={`text-xs sm:text-sm leading-relaxed text-slate-700 dark:text-slate-300 break-words whitespace-pre-line ${
                expandedText || !isLongMessage ? '' : 'line-clamp-2'
              }`}
            >
              {item.message}
            </p>

            {isLongMessage && (
              <button
                type="button"
                onClick={() => setExpandedText((v) => !v)}
                className="text-xs font-semibold text-red-600 dark:text-red-400 hover:underline"
              >
                {expandedText ? 'Show less' : 'Read full message'}
              </button>
            )}

            {reminderFeedback && (
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                <Check className="h-3.5 w-3.5" />
                <span>{reminderFeedback}</span>
              </p>
            )}
          </div>

          {/* Functional Quick Action Bar */}
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            {canWatch && (
              <button
                type="button"
                onClick={() => onWatchNow(item, watchRoute)}
                className="kuro-crimson-cta inline-flex min-h-[40px] shrink-0 whitespace-nowrap items-center gap-1.5 rounded-full px-4 text-xs font-bold"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>
                  {typeof item.episodeNumber === 'number' && item.episodeNumber > 0
                    ? 'Open Episode'
                    : 'Watch Now'}
                </span>
              </button>
            )}

            {hasDestination && (
              <button
                type="button"
                onClick={() => onOpenDetails(item, detailRoute)}
                className="kuro-btn-glass inline-flex min-h-[40px] shrink-0 whitespace-nowrap items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>View Details</span>
              </button>
            )}

            {canWatchlist && (
              <button
                type="button"
                disabled={busyWatchlist}
                onClick={() => void handleWatchlistClick()}
                className={`inline-flex min-h-[40px] shrink-0 whitespace-nowrap items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-colors disabled:opacity-60 ${
                  isWatchlisted
                    ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'kuro-btn-glass'
                }`}
              >
                {isWatchlisted ? (
                  <BookmarkCheck className="h-3.5 w-3.5" />
                ) : (
                  <Bookmark className="h-3.5 w-3.5" />
                )}
                <span>{isWatchlisted ? 'In Watchlist' : 'Add to Watchlist'}</span>
              </button>
            )}

            <div className="relative">
              <button
                type="button"
                onClick={() => setRemindOpen((v) => !v)}
                className="kuro-btn-glass inline-flex min-h-[40px] shrink-0 whitespace-nowrap items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold"
              >
                <Clock className="h-3.5 w-3.5" />
                <span>Remind Me Later</span>
              </button>

              {remindOpen && (
                <div className="absolute left-0 top-11 z-30 w-52 overflow-hidden rounded-2xl border border-red-500/25 bg-white p-1.5 shadow-2xl dark:bg-[#14151c]">
                  <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Remind me
                  </p>
                  {remindOptions.map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      disabled={busyRemind}
                      onClick={() => void handleScheduleRemind(opt.label, opt.atMs)}
                      className="flex min-h-[38px] w-full items-center justify-between rounded-xl px-2.5 text-left text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-white/[0.08] disabled:opacity-50"
                    >
                      <span>{opt.label}</span>
                      <Clock className="h-3 w-3 text-red-500" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="ml-auto flex items-center gap-1.5">
              {item.read ? (
                <button
                  type="button"
                  onClick={() => onMarkUnread(item)}
                  title="Mark as unread"
                  aria-label="Mark as unread"
                  className="kuro-btn-glass flex h-10 w-10 items-center justify-center rounded-full text-slate-600 dark:text-slate-300"
                >
                  <MailOpen className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onMarkRead(item)}
                  title="Mark as read"
                  aria-label="Mark as read"
                  className="kuro-btn-glass flex h-10 w-10 items-center justify-center rounded-full text-emerald-600 dark:text-emerald-400"
                >
                  <Check className="h-4 w-4" />
                </button>
              )}

              <button
                type="button"
                onClick={() => onDelete(item)}
                title="Delete notification"
                aria-label="Delete notification"
                className="kuro-btn-glass flex h-10 w-10 items-center justify-center rounded-full text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
};

interface NotificationGroupCardProps {
  group: NotificationGroupBucket;
  expanded: boolean;
  onToggleExpand: () => void;
  onMarkGroupRead: (items: UnifiedNotificationItem[]) => void;
  renderCard: (item: UnifiedNotificationItem) => React.ReactNode;
}

export const NotificationGroupCard: React.FC<NotificationGroupCardProps> = ({
  group,
  expanded,
  onToggleExpand,
  onMarkGroupRead,
  renderCard,
}) => {
  const [thumbFailed, setThumbFailed] = useState(false);
  const meta = getNotificationCategoryMeta(group.category);
  const Icon = meta.icon;

  return (
    <div className="space-y-2.5">
      <div
        className={`flex flex-col gap-3 rounded-[24px] border p-4 sm:flex-row sm:items-center sm:justify-between ${
          group.unreadCount > 0
            ? 'border-red-500/40 bg-white dark:bg-[#120d0f]/95'
            : 'border-slate-200/80 bg-white/80 dark:border-white/[0.08] dark:bg-[#0c0d12]/85'
        }`}
      >
        <button
          type="button"
          onClick={onToggleExpand}
          className="flex min-w-0 flex-1 items-center gap-3.5 text-left"
        >
          <div className="relative h-14 w-11 shrink-0 overflow-hidden rounded-xl bg-neutral-900">
            {group.posterUrl && !thumbFailed ? (
              <img
                src={group.posterUrl}
                alt={group.label}
                referrerPolicy="no-referrer"
                onError={() => setThumbFailed(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-red-500/15 text-red-400">
                <Icon className="h-5 w-5" />
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-400">
              <span className="font-bold text-red-600 dark:text-red-400">{meta.label}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{group.items.length} alerts grouped</span>
              {group.unreadCount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                    {group.unreadCount} unread
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {formatRelativeNotificationTime(group.latestCreatedAt)}
              </span>
            </div>
            <h3 className="mt-0.5 truncate font-display text-sm sm:text-base font-bold text-slate-950 dark:text-white">
              {group.label}
            </h3>
          </div>
        </button>

        <div className="flex shrink-0 items-center gap-2 self-end sm:self-auto">
          {group.unreadCount > 0 && (
            <button
              type="button"
              onClick={() => onMarkGroupRead(group.items)}
              className="kuro-btn-glass inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 whitespace-nowrap"
            >
              <Check className="h-3.5 w-3.5" />
              <span>Mark group read</span>
            </button>
          )}
          <button
            type="button"
            onClick={onToggleExpand}
            className="kuro-btn-glass inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold whitespace-nowrap"
          >
            <span>{expanded ? 'Collapse' : 'View all'}</span>
            {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="space-y-3 pl-2 sm:pl-4">
          {group.items.map((child) => (
            <React.Fragment key={`${child.source}-${child.id}`}>{renderCard(child)}</React.Fragment>
          ))}
        </div>
      )}
    </div>
  );
};
