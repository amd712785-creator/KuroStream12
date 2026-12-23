import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  CalendarClock,
  Check,
  Edit3,
  Loader2,
  Megaphone,
  Plus,
  Power,
  Search,
  Send,
  Trash2,
  Users,
} from 'lucide-react';
import { useAuth } from '@/src/context/AuthContext';
import { formatFirestoreUiError } from '@/src/lib/firebase';
import { useNotifications } from '@/src/context/NotificationContext';
import {
  ALL_NOTIFICATION_CATEGORIES,
  NOTIFICATION_CATEGORY_LABELS,
  createAnnouncementNotification,
  deleteAnnouncementNotification,
  dispatchAdminPushBroadcast,
  fetchUsersForNotificationTargeting,
  isNotificationScheduleActive,
  sendPersonalTestNotification,
  subscribeAllGlobalNotificationsForAdmin,
  updateAnnouncementNotification,
  updateNotificationCategorySettings,
  type AdminAnnouncementInput,
  type TargetableUserOption,
} from '@/src/services/notificationService';
import type {
  GlobalNotificationRecord,
  NotificationCategory,
  NotificationContentType,
} from '@/src/types/anime';

const EMPTY_FORM: AdminAnnouncementInput = {
  category: 'admin_announcement',
  title: '',
  message: '',
  targetType: 'all',
  targetUserIds: [],
  actionUrl: '',
  posterUrl: '',
  contentType: 'announcement',
  contentId: '',
  animeId: undefined,
  movieId: '',
  episodeNumber: undefined,
  enabled: true,
  startAt: '',
  expiresAt: '',
};

export const AdminNotificationsSection: React.FC = () => {
  const { user, authReady, isAdmin, getIdToken } = useAuth();
  const { categorySettings } = useNotifications();

  const [announcements, setAnnouncements] = useState<GlobalNotificationRecord[]>([]);
  const [usersList, setUsersList] = useState<TargetableUserOption[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [form, setForm] = useState<AdminAnnouncementInput>(EMPTY_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [savingCategories, setSavingCategories] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (!authReady || !isAdmin || !user || !user.emailVerified) return;
    const unsub = subscribeAllGlobalNotificationsForAdmin(
      (items) => setAnnouncements(items),
      (msg) => setError(formatFirestoreUiError(msg, 'Unable to load announcements.'))
    );
    fetchUsersForNotificationTargeting()
      .then((list) => setUsersList(list))
      .catch((err) => {
        setError(formatFirestoreUiError(err, 'Unable to load users for targeting.'));
      });
    return () => unsub();
  }, [authReady, isAdmin, user]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return usersList;
    return usersList.filter(
      (u) =>
        u.displayName.toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q)
    );
  }, [usersList, userSearch]);

  const handleToggleCategory = async (cat: NotificationCategory) => {
    if (!user) return;
    setSavingCategories(true);
    setError(null);
    try {
      const nextMap = {
        ...categorySettings.enabledCategories,
        [cat]: !categorySettings.enabledCategories[cat],
      };
      await updateNotificationCategorySettings(user.uid, nextMap);
      setNotice(
        `${NOTIFICATION_CATEGORY_LABELS[cat]} notifications ${nextMap[cat] ? 'enabled' : 'disabled'}.`
      );
      window.setTimeout(() => setNotice(null), 2500);
    } catch (err) {
      setError(formatFirestoreUiError(err, 'Failed to update category settings.'));
    } finally {
      setSavingCategories(false);
    }
  };

  const toggleTargetUser = (uid: string) => {
    setForm((prev) => {
      const exists = prev.targetUserIds.includes(uid);
      return {
        ...prev,
        targetUserIds: exists
          ? prev.targetUserIds.filter((id) => id !== uid)
          : [...prev.targetUserIds, uid],
      };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);
    setNotice(null);

    if (!form.title.trim()) {
      setError('Notification title is required.');
      return;
    }
    if (!form.message.trim()) {
      setError('Notification message is required.');
      return;
    }
    if (form.targetType === 'selected' && form.targetUserIds.length === 0) {
      setError('Select at least one recipient user, or switch targeting to All Users.');
      return;
    }

    setSaving(true);
    try {
      if (editingId) {
        await updateAnnouncementNotification(editingId, form);
        setNotice('Notification announcement updated.');
      } else {
        const createdId = await createAnnouncementNotification(user.uid, form);
        if (form.enabled && !form.startAt) {
          const idToken = await getIdToken().catch(() => null);
          const pushResult = await dispatchAdminPushBroadcast(idToken, {
            ...form,
            notificationId: createdId,
          });
          if (pushResult.pushDispatched) {
            setNotice(
              `Published to Smart Inbox & pushed to ${pushResult.deliveredCount} device(s).`
            );
          } else {
            setNotice(
              `Published to Smart Inbox. ${pushResult.reason || 'Push dispatch requires server FCM credentials.'}`
            );
          }
        } else {
          setNotice('Notification scheduled successfully.');
        }
      }
      setForm(EMPTY_FORM);
      setEditingId(null);
      window.setTimeout(() => setNotice(null), 5000);
    } catch (err) {
      setError(formatFirestoreUiError(err, 'Failed to save notification.'));
    } finally {
      setSaving(false);
    }
  };

  const handleSendTest = async () => {
    if (!user) return;
    setError(null);
    setNotice(null);
    if (!form.title.trim() || !form.message.trim()) {
      setError('Enter a title and message before sending a test notification.');
      return;
    }
    setSendingTest(true);
    try {
      await sendPersonalTestNotification(user.uid, {
        category: form.category,
        title: form.title,
        message: form.message,
        posterUrl: form.posterUrl,
        contentType: form.contentType,
        contentId: form.contentId,
        animeId: form.animeId,
        movieId: form.movieId,
        episodeNumber: form.episodeNumber,
        actionUrl: form.actionUrl,
      });
      setNotice('Test notification sent to your personal Smart Inbox.');
      window.setTimeout(() => setNotice(null), 4000);
    } catch (err) {
      setError(formatFirestoreUiError(err, 'Failed to send test notification.'));
    } finally {
      setSendingTest(false);
    }
  };

  const handleEdit = (item: GlobalNotificationRecord) => {
    setEditingId(item.id);
    setForm({
      category: item.category,
      title: item.title,
      message: item.message,
      targetType: item.targetType,
      targetUserIds: item.targetUserIds,
      actionUrl: item.actionUrl || '',
      posterUrl: item.posterUrl || '',
      contentType: item.contentType || 'announcement',
      contentId: item.contentId || '',
      animeId: item.animeId,
      movieId: item.movieId || '',
      episodeNumber: item.episodeNumber,
      enabled: item.enabled,
      startAt: item.startAt || '',
      expiresAt: item.expiresAt || '',
    });
    setError(null);
  };

  const handleToggleEnabled = async (item: GlobalNotificationRecord) => {
    try {
      await updateAnnouncementNotification(item.id, { enabled: !item.enabled });
    } catch (err) {
      setError(formatFirestoreUiError(err, 'Unable to update status.'));
    }
  };

  const handleDelete = async (notifId: string) => {
    try {
      await deleteAnnouncementNotification(notifId);
      if (editingId === notifId) {
        setEditingId(null);
        setForm(EMPTY_FORM);
      }
      setConfirmDeleteId(null);
      setNotice('Announcement deleted.');
      window.setTimeout(() => setNotice(null), 2500);
    } catch (err) {
      setError(formatFirestoreUiError(err, 'Failed to delete notification.'));
    }
  };

  const getScheduleBadge = (item: GlobalNotificationRecord) => {
    if (!item.enabled) return { label: 'Disabled', cls: 'border-slate-300 dark:border-slate-500/30 bg-slate-100 dark:bg-slate-500/15 text-slate-600 dark:text-slate-300' };
    const now = Date.now();
    if (item.startAt && Date.parse(item.startAt) > now) {
      return { label: 'Scheduled', cls: 'border-amber-300 dark:border-amber-400/35 bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300' };
    }
    if (item.expiresAt && Date.parse(item.expiresAt) < now) {
      return { label: 'Expired', cls: 'border-rose-300 dark:border-rose-400/35 bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300' };
    }
    return isNotificationScheduleActive(item, now)
      ? { label: 'Active', cls: 'border-emerald-300 dark:border-emerald-400/35 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' }
      : { label: 'Inactive', cls: 'border-slate-300 dark:border-slate-500/30 bg-slate-100 dark:bg-slate-500/15 text-slate-600 dark:text-slate-300' };
  };

  return (
    <div className="space-y-6">
      {(notice || error) && (
        <div className="space-y-2">
          {notice && (
            <div className="flex items-center gap-2 rounded-2xl border border-emerald-300 dark:border-emerald-500/35 bg-emerald-50 dark:bg-emerald-950/35 px-4 py-3 text-xs font-medium text-emerald-700 dark:text-emerald-200">
              <Check className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>{notice}</span>
            </div>
          )}
          {error && (
            <div className="rounded-2xl border border-rose-300 dark:border-rose-500/35 bg-rose-50 dark:bg-rose-950/35 px-4 py-3 text-xs font-medium text-rose-700 dark:text-rose-200">
              {error}
            </div>
          )}
        </div>
      )}

      {/* Global Notification Type Switches */}
      <section className="kuro-liquid-glass rounded-[28px] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2 text-balance">
              <Bell className="h-5 w-5 text-purple-600 dark:text-purple-400" />
              <span>Notification Category Controls</span>
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Globally enable or disable specific notification categories across CINEFLIX
            </p>
          </div>
          {savingCategories && (
            <span className="inline-flex items-center gap-1.5 text-xs text-purple-700 dark:text-purple-300">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Saving...
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {ALL_NOTIFICATION_CATEGORIES.map((cat) => {
            const enabled = categorySettings.enabledCategories[cat] !== false;
            return (
              <button
                key={cat}
                type="button"
                disabled={savingCategories}
                onClick={() => void handleToggleCategory(cat)}
                className={`kuro-card-glass-rim flex min-h-[48px] items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left transition-colors ${
                  enabled
                    ? 'border-emerald-300 dark:border-emerald-500/35 bg-emerald-50 dark:bg-emerald-500/10 text-slate-900 dark:text-white'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <span className="text-xs font-semibold">{NOTIFICATION_CATEGORY_LABELS[cat]}</span>
                <span
                  className={`kuro-liquid-pill rounded-full px-2.5 py-0.5 text-[11px] font-bold shrink-0 ${
                    enabled
                      ? 'border-emerald-300 dark:border-emerald-400/30 bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {enabled ? 'Enabled' : 'Disabled'}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Create / Schedule Notification Form */}
      <section className="kuro-liquid-glass rounded-[28px] p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2 text-balance">
              <Megaphone className="h-5 w-5 text-amber-500 dark:text-amber-400" />
              <span>
                {editingId ? 'Edit Notification Announcement' : 'Create & Schedule Notification'}
              </span>
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Send real-time notifications to all registered users or targeted recipients
            </p>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setForm(EMPTY_FORM);
              }}
              className="kuro-btn-glass min-h-[40px] shrink-0 whitespace-nowrap rounded-full px-4 py-1.5 text-xs font-semibold"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                Notification Type *
              </label>
              <select
                value={form.category}
                onChange={(e) =>
                  setForm((p) => ({ ...p, category: e.target.value as NotificationCategory }))
                }
                className="kuro-liquid-input h-11 w-full rounded-2xl px-3.5 text-xs sm:text-sm"
              >
                {ALL_NOTIFICATION_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat} className="bg-white text-slate-900 dark:bg-[#080910] dark:text-slate-100">
                    {NOTIFICATION_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                Target Audience *
              </label>
              <div className="kuro-segment-track grid grid-cols-2 gap-1.5 rounded-full p-1">
                <button
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, targetType: 'all' }))}
                  className={`h-9 rounded-full text-xs font-bold transition-all ${
                    form.targetType === 'all' ? 'kuro-segment-active' : 'kuro-segment-idle'
                  }`}
                >
                  All Users
                </button>
                <button
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, targetType: 'selected' }))}
                  className={`h-9 rounded-full text-xs font-bold tabular-nums transition-all ${
                    form.targetType === 'selected' ? 'kuro-segment-active' : 'kuro-segment-idle'
                  }`}
                >
                  Selected ({form.targetUserIds.length})
                </button>
              </div>
            </div>
          </div>

          {form.targetType === 'selected' && (
            <div className="kuro-card-glass-rim rounded-3xl p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 tabular-nums">
                  <Users className="h-4 w-4 text-purple-600 dark:text-purple-400" />
                  <span>Select Recipients ({form.targetUserIds.length} selected)</span>
                </span>
                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Filter by name or email..."
                    className="kuro-liquid-input h-10 w-full rounded-full pl-9 pr-3.5 text-xs"
                  />
                </div>
              </div>
              <div className="max-h-48 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2">
                {filteredUsers.map((u) => {
                  const selected = form.targetUserIds.includes(u.uid);
                  return (
                    <button
                      key={u.uid}
                      type="button"
                      onClick={() => toggleTargetUser(u.uid)}
                      className={`flex items-center justify-between gap-2 rounded-2xl border px-3 py-2 text-left text-xs transition-colors ${
                        selected
                          ? 'border-purple-400/60 bg-purple-100 dark:bg-purple-500/20 text-purple-950 dark:text-white'
                          : 'border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-white/[0.03] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{u.displayName}</p>
                        {u.email && <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">{u.email}</p>}
                      </div>
                      {selected && <Check className="h-4 w-4 shrink-0 text-purple-600 dark:text-purple-300" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                Title *
              </label>
              <input
                type="text"
                required
                maxLength={160}
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="e.g. Scheduled Maintenance Tonight"
                className="kuro-liquid-input h-11 w-full rounded-2xl px-3.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                Optional Link URL (internal /path or https://...)
              </label>
              <input
                type="text"
                maxLength={500}
                value={form.actionUrl || ''}
                onChange={(e) => setForm((p) => ({ ...p, actionUrl: e.target.value }))}
                placeholder="/schedule or /anime/21"
                className="kuro-liquid-input h-11 w-full rounded-2xl px-3.5 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
              Message *
            </label>
            <textarea
              rows={3}
              required
              maxLength={1200}
              value={form.message}
              onChange={(e) => setForm((p) => ({ ...p, message: e.target.value }))}
              placeholder="Write the full notification message..."
              className="kuro-liquid-input w-full rounded-2xl p-3.5 text-sm"
            />
          </div>

          {/* Rich Poster & Deep-Link Content Metadata */}
          <div className="rounded-2xl border border-red-500/20 bg-black/10 p-4 dark:bg-black/40 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-slate-900 dark:text-white">
                  Rich Poster &amp; Quick Action Metadata (Optional)
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Attaches poster artwork and enables Watch Now / Open Episode / Add to Watchlist quick actions.
                </p>
              </div>
              {form.posterUrl && /^https?:\/\//i.test(form.posterUrl.trim()) && (
                <img
                  src={form.posterUrl.trim()}
                  alt="Poster preview"
                  referrerPolicy="no-referrer"
                  className="h-14 w-10 shrink-0 rounded-lg object-cover border border-white/15 bg-black"
                />
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Poster Image URL (HTTPS)
                </label>
                <input
                  type="url"
                  maxLength={500}
                  value={form.posterUrl || ''}
                  onChange={(e) => setForm((p) => ({ ...p, posterUrl: e.target.value }))}
                  placeholder="https://image.tmdb.org/t/p/w500/..."
                  className="kuro-liquid-input h-10 w-full rounded-2xl px-3 text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Content Type
                </label>
                <select
                  value={form.contentType || 'announcement'}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      contentType: e.target.value as NotificationContentType,
                    }))
                  }
                  className="kuro-liquid-input h-10 w-full rounded-2xl px-3 text-xs"
                >
                  <option value="announcement" className="bg-white text-slate-900 dark:bg-[#080910] dark:text-white">Announcement</option>
                  <option value="anime" className="bg-white text-slate-900 dark:bg-[#080910] dark:text-white">Anime</option>
                  <option value="episode" className="bg-white text-slate-900 dark:bg-[#080910] dark:text-white">Episode</option>
                  <option value="movie" className="bg-white text-slate-900 dark:bg-[#080910] dark:text-white">Movie</option>
                  <option value="series" className="bg-white text-slate-900 dark:bg-[#080910] dark:text-white">Series</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Content ID (Optional)
                </label>
                <input
                  type="text"
                  maxLength={128}
                  value={form.contentId || ''}
                  onChange={(e) => setForm((p) => ({ ...p, contentId: e.target.value }))}
                  placeholder="Series slug or ID"
                  className="kuro-liquid-input h-10 w-full rounded-2xl px-3 text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  AniList Anime ID
                </label>
                <input
                  type="number"
                  min={0}
                  value={form.animeId ?? ''}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      animeId: e.target.value === '' ? undefined : Number(e.target.value),
                    }))
                  }
                  placeholder="e.g. 21"
                  className="kuro-liquid-input h-10 w-full rounded-2xl px-3 text-xs tabular-nums"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  TMDB Movie ID
                </label>
                <input
                  type="text"
                  maxLength={64}
                  value={form.movieId || ''}
                  onChange={(e) => setForm((p) => ({ ...p, movieId: e.target.value }))}
                  placeholder="e.g. 550"
                  className="kuro-liquid-input h-10 w-full rounded-2xl px-3 text-xs tabular-nums"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Episode Number
                </label>
                <input
                  type="number"
                  min={0}
                  value={form.episodeNumber ?? ''}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      episodeNumber: e.target.value === '' ? undefined : Number(e.target.value),
                    }))
                  }
                  placeholder="e.g. 12"
                  className="kuro-liquid-input h-10 w-full rounded-2xl px-3 text-xs tabular-nums"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5 flex items-center gap-1.5">
                <CalendarClock className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                <span>Schedule Start (Optional)</span>
              </label>
              <input
                type="datetime-local"
                value={form.startAt || ''}
                onChange={(e) => setForm((p) => ({ ...p, startAt: e.target.value }))}
                className="kuro-liquid-input h-11 w-full rounded-2xl px-3 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5 flex items-center gap-1.5">
                <CalendarClock className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                <span>Expires At (Optional)</span>
              </label>
              <input
                type="datetime-local"
                value={form.expiresAt || ''}
                onChange={(e) => setForm((p) => ({ ...p, expiresAt: e.target.value }))}
                className="kuro-liquid-input h-11 w-full rounded-2xl px-3 text-xs"
              />
            </div>

            <div className="flex items-end">
              <label className="kuro-liquid-input flex h-11 w-full cursor-pointer items-center justify-between rounded-2xl px-3.5 text-xs font-semibold">
                <span>Publish Active Immediately</span>
                <input
                  type="checkbox"
                  checked={form.enabled}
                  onChange={(e) => setForm((p) => ({ ...p, enabled: e.target.checked }))}
                  className="h-4 w-4 accent-purple-600 dark:accent-purple-500"
                />
              </label>
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-2.5 pt-1">
            <button
              type="button"
              disabled={sendingTest || saving}
              onClick={() => void handleSendTest()}
              className="kuro-btn-glass inline-flex min-h-[44px] shrink-0 whitespace-nowrap items-center gap-2 rounded-full px-5 py-2.5 text-xs sm:text-sm font-semibold disabled:opacity-60"
            >
              {sendingTest ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Bell className="h-4 w-4 text-red-500" />
              )}
              <span>Send Test to Me</span>
            </button>
            <button
              type="submit"
              disabled={saving || sendingTest}
              className="kuro-btn-primary inline-flex min-h-[44px] shrink-0 whitespace-nowrap items-center gap-2 rounded-full px-6 py-2.5 text-xs sm:text-sm font-semibold text-white"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : editingId ? (
                <Check className="h-4 w-4" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              <span>{editingId ? 'Save Changes' : 'Publish Notification'}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Published & Scheduled Announcements */}
      <section className="kuro-liquid-glass rounded-[28px] p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white tabular-nums">
            Published &amp; Scheduled Announcements ({announcements.length})
          </h2>
          <button
            type="button"
            onClick={() => {
              setEditingId(null);
              setForm(EMPTY_FORM);
            }}
            className="kuro-btn-glass inline-flex min-h-[40px] shrink-0 whitespace-nowrap items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold text-purple-700 dark:text-purple-200"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New</span>
          </button>
        </div>

        {announcements.length === 0 ? (
          <p className="kuro-card-glass-rim rounded-2xl border-dashed py-8 text-center text-xs text-slate-500 dark:text-slate-400">
            No announcements published yet. Create one above to notify CINEFLIX users.
          </p>
        ) : (
          <div className="space-y-3">
            {announcements.map((item) => {
              const status = getScheduleBadge(item);
              return (
                <div
                  key={item.id}
                  className="kuro-card-glass-rim flex flex-col gap-3 rounded-3xl p-4 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`kuro-liquid-pill rounded-full px-2.5 py-0.5 text-[10px] font-bold ${status.cls}`}>
                        {status.label}
                      </span>
                      <span className="kuro-liquid-pill rounded-full border-purple-400/25 bg-purple-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-purple-700 dark:text-purple-200">
                        {NOTIFICATION_CATEGORY_LABELS[item.category]}
                      </span>
                      <span className="kuro-liquid-pill rounded-full px-2.5 py-0.5 text-[10px] font-medium text-slate-600 dark:text-slate-300">
                        {item.targetType === 'all'
                          ? 'All Users'
                          : `${item.targetUserIds.length} Selected User${item.targetUserIds.length === 1 ? '' : 's'}`}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white break-words">{item.title}</h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400 break-words">{item.message}</p>
                    {(item.startAt || item.expiresAt) && (
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        {item.startAt ? `Starts: ${new Date(item.startAt).toLocaleString()}` : ''}
                        {item.startAt && item.expiresAt ? ' · ' : ''}
                        {item.expiresAt ? `Expires: ${new Date(item.expiresAt).toLocaleString()}` : ''}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleEdit(item)}
                      className="kuro-btn-glass inline-flex min-h-[38px] shrink-0 whitespace-nowrap items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleEnabled(item)}
                      className="kuro-btn-glass inline-flex min-h-[38px] shrink-0 whitespace-nowrap items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold"
                    >
                      <Power className="h-3.5 w-3.5" />
                      <span>{item.enabled ? 'Disable' : 'Enable'}</span>
                    </button>
                    {confirmDeleteId === item.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleDelete(item.id)}
                          className="min-h-[38px] shrink-0 whitespace-nowrap rounded-full bg-rose-600 px-3.5 py-1.5 text-xs font-bold text-white"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="kuro-btn-glass min-h-[38px] shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-xs"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        className="kuro-btn-glass flex h-9 w-9 items-center justify-center rounded-full text-rose-600 dark:text-rose-300 hover:border-rose-500/40"
                        aria-label="Delete announcement"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
