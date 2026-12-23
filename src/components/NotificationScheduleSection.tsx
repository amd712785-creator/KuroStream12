import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  BellOff,
  CalendarClock,
  Check,
  Clock,
  Image as ImageIcon,
  Moon,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { useAuth } from '@/src/context/AuthContext';
import { useNotifications } from '@/src/context/NotificationContext';
import {
  ALL_NOTIFICATION_CATEGORIES,
  DEFAULT_USER_NOTIFICATION_PREFERENCES,
  DIGEST_FREQUENCY_OPTIONS,
  NOTIFICATION_CATEGORY_LABELS,
  NOTIFICATION_SOUND_OPTIONS,
  WEEKDAY_OPTIONS,
} from '@/src/services/notificationService';
import { playNotificationSound } from '@/src/services/notificationSoundService';
import {
  checkNativePushPermission,
  requestNativePushPermission,
} from '@/src/services/pushNotificationsClient';
import type {
  NotificationCategory,
  NotificationSchedulePreferences,
  NotificationSoundOption,
} from '@/src/types/anime';

interface NotificationScheduleSectionProps {
  browserNotifPermission: NotificationPermission | 'unsupported';
  onBrowserPermissionChange: (next: NotificationPermission | 'unsupported') => void;
}

const LEAD_TIME_OPTIONS = [
  { value: 0, label: 'At release time' },
  { value: 15, label: '15 min before' },
  { value: 30, label: '30 min before' },
  { value: 60, label: '1 hour before' },
  { value: 180, label: '3 hours before' },
];

const SNOOZE_OPTIONS = [
  { value: 15, label: '15 min' },
  { value: 30, label: '30 min' },
  { value: 60, label: '1 hour' },
  { value: 180, label: '3 hours' },
  { value: 720, label: '12 hours' },
];

export const NotificationScheduleSection: React.FC<NotificationScheduleSectionProps> = ({
  browserNotifPermission,
  onBrowserPermissionChange,
}) => {
  const { preferences, updatePreferences, user } = useAuth();
  const { scheduleSettings, isQuietHoursActive } = useNotifications();
  const isNative = Capacitor.isNativePlatform();

  const [nativePermission, setNativePermission] = useState<
    'granted' | 'denied' | 'prompt' | 'unsupported'
  >('unsupported');
  const [savedToast, setSavedToast] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savingKey, setSavingKey] = useState<string | null>(null);

  useEffect(() => {
    if (!isNative) return;
    void checkNativePushPermission().then(setNativePermission);
  }, [isNative]);

  const showSaved = (msg: string) => {
    setSaveError(null);
    setSavedToast(msg);
    window.setTimeout(() => setSavedToast(null), 2200);
  };

  const patchSchedule = async (
    key: string,
    patch: Partial<NotificationSchedulePreferences>,
    toastLabel: string
  ) => {
    setSavingKey(key);
    setSaveError(null);
    try {
      await updatePreferences({
        notificationSchedule: {
          ...scheduleSettings,
          ...patch,
        },
      });
      showSaved(toastLabel);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to save notification schedule.');
    } finally {
      setSavingKey(null);
    }
  };

  const currentCategoryPrefs = {
    ...DEFAULT_USER_NOTIFICATION_PREFERENCES,
    ...(preferences.notificationPreferences || {}),
  };

  const effectivePermission = isNative ? nativePermission : browserNotifPermission;

  const handleRequestPermission = async () => {
    if (isNative) {
      const next = await requestNativePushPermission();
      setNativePermission(next);
      return;
    }
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const result = await window.Notification.requestPermission();
      onBrowserPermissionChange(result);
    } catch {
      // ignore unsupported prompt
    }
  };

  const handleSoundSelect = async (sound: NotificationSoundOption) => {
    playNotificationSound(sound);
    await patchSchedule('sound', { sound }, 'Notification sound updated');
  };

  return (
    <div className="space-y-5">
      {(savedToast || saveError) && (
        <div
          className={`flex items-center gap-2 rounded-2xl border px-4 py-3 text-xs font-semibold ${
            saveError
              ? 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-200'
              : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-200'
          }`}
        >
          {saveError ? <span>{saveError}</span> : <><Check className="h-4 w-4" /><span>{savedToast}</span></>}
        </div>
      )}

      {/* Header + Master Toggle */}
      <section className="rounded-[28px] border border-red-500/20 bg-white/90 p-5 dark:bg-[#09090d]/95 sm:p-6 space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-lg font-black text-slate-950 dark:text-white">
              Smart Notification Schedule
            </h2>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              {user
                ? 'Synced to your CINEFLIX account across devices.'
                : 'Sign in to sync your notification schedule across devices.'}
            </p>
          </div>
          <Link
            to="/notifications"
            className="kuro-btn-glass inline-flex min-h-[42px] items-center gap-1.5 rounded-full px-4 text-xs font-semibold whitespace-nowrap self-start sm:self-auto"
          >
            <Bell className="h-3.5 w-3.5 text-red-500" />
            <span>Open Smart Inbox</span>
          </Link>
        </div>

        {/* Master Enable / Disable */}
        <div className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-white/[0.08] dark:bg-black/45">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                scheduleSettings.enabled
                  ? 'bg-red-500/15 text-red-500'
                  : 'bg-slate-200 text-slate-500 dark:bg-white/[0.08] dark:text-slate-400'
              }`}
            >
              {scheduleSettings.enabled ? (
                <Bell className="h-5 w-5" />
              ) : (
                <BellOff className="h-5 w-5" />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-950 dark:text-white">
                All Notifications
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {scheduleSettings.enabled
                  ? 'Receiving movie, anime, episode, and announcement alerts.'
                  : 'Paused. Alerts stay silent until you re-enable them.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={scheduleSettings.enabled}
            disabled={savingKey === 'enabled'}
            onClick={() =>
              void patchSchedule(
                'enabled',
                { enabled: !scheduleSettings.enabled },
                !scheduleSettings.enabled ? 'Notifications enabled' : 'Notifications paused'
              )
            }
            className={`min-h-[40px] min-w-[84px] shrink-0 rounded-full px-4 text-xs font-bold transition-colors ${
              scheduleSettings.enabled ? 'kuro-crimson-cta' : 'kuro-btn-glass text-slate-400'
            }`}
          >
            {scheduleSettings.enabled ? 'On' : 'Off'}
          </button>
        </div>

        {/* Device Push Permission */}
        {effectivePermission !== 'unsupported' && (
          <div className="flex flex-col gap-3 rounded-2xl border border-red-500/20 bg-neutral-950 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-bold text-white">
                {isNative ? 'Android Push Notifications' : 'Browser Push Alerts'}
              </p>
              <p className="text-xs text-slate-300">
                {effectivePermission === 'granted'
                  ? 'Background and system alerts are permitted on this device.'
                  : effectivePermission === 'denied'
                    ? 'Notifications are blocked in device or browser settings.'
                    : 'Allow push alerts so new episodes and movies notify you immediately.'}
              </p>
            </div>
            {effectivePermission === 'default' || effectivePermission === 'prompt' ? (
              <button
                type="button"
                onClick={() => void handleRequestPermission()}
                className="kuro-crimson-cta inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-full px-4 text-xs font-bold whitespace-nowrap"
              >
                <Bell className="h-3.5 w-3.5" />
                <span>Enable Alerts</span>
              </button>
            ) : (
              <span
                className={`text-xs font-bold whitespace-nowrap ${
                  effectivePermission === 'granted' ? 'text-emerald-400' : 'text-slate-400'
                }`}
              >
                {effectivePermission === 'granted' ? 'Permission Granted' : 'Blocked'}
              </span>
            )}
          </div>
        )}
      </section>

      {/* Quiet Hours & Poster Notifications */}
      <section className="rounded-[28px] border border-slate-200/80 bg-white/90 p-5 dark:border-white/[0.08] dark:bg-[#09090d]/95 sm:p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-red-500/12 text-red-500">
              <Moon className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-slate-950 dark:text-white">
                Quiet Hours
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {scheduleSettings.quietHoursEnabled
                  ? isQuietHoursActive
                    ? 'Active right now — popups and sounds are muted.'
                    : `Scheduled daily from ${scheduleSettings.quietHoursStart} to ${scheduleSettings.quietHoursEnd}.`
                  : 'Mute sounds and popups automatically while you sleep.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={scheduleSettings.quietHoursEnabled}
            onClick={() =>
              void patchSchedule(
                'quietHoursEnabled',
                { quietHoursEnabled: !scheduleSettings.quietHoursEnabled },
                !scheduleSettings.quietHoursEnabled ? 'Quiet hours enabled' : 'Quiet hours off'
              )
            }
            className={`min-h-[40px] min-w-[84px] shrink-0 rounded-full px-4 text-xs font-bold transition-colors ${
              scheduleSettings.quietHoursEnabled ? 'kuro-crimson-cta' : 'kuro-btn-glass text-slate-400'
            }`}
          >
            {scheduleSettings.quietHoursEnabled ? 'On' : 'Off'}
          </button>
        </div>

        {scheduleSettings.quietHoursEnabled && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Start Time
              </span>
              <input
                type="time"
                value={scheduleSettings.quietHoursStart}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val) {
                    void patchSchedule('quietHoursStart', { quietHoursStart: val }, 'Quiet start saved');
                  }
                }}
                className="kuro-liquid-input h-11 w-full rounded-2xl px-3.5 text-sm tabular-nums"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                End Time
              </span>
              <input
                type="time"
                value={scheduleSettings.quietHoursEnd}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val) {
                    void patchSchedule('quietHoursEnd', { quietHoursEnd: val }, 'Quiet end saved');
                  }
                }}
                className="kuro-liquid-input h-11 w-full rounded-2xl px-3.5 text-sm tabular-nums"
              />
            </label>
          </div>
        )}

        <div className="border-t border-slate-200/70 pt-4 dark:border-white/[0.08]">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-red-500/12 text-red-500">
                <ImageIcon className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-sm sm:text-base font-bold text-slate-950 dark:text-white">
                  Poster Artwork Notifications
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Show rich movie and anime poster thumbnails inside alerts.
                </p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={scheduleSettings.posterNotificationsEnabled}
              onClick={() =>
                void patchSchedule(
                  'posterNotificationsEnabled',
                  { posterNotificationsEnabled: !scheduleSettings.posterNotificationsEnabled },
                  !scheduleSettings.posterNotificationsEnabled
                    ? 'Poster notifications enabled'
                    : 'Compact text alerts enabled'
                )
              }
              className={`min-h-[40px] min-w-[84px] shrink-0 rounded-full px-4 text-xs font-bold transition-colors ${
                scheduleSettings.posterNotificationsEnabled
                  ? 'kuro-crimson-cta'
                  : 'kuro-btn-glass text-slate-400'
              }`}
            >
              {scheduleSettings.posterNotificationsEnabled ? 'On' : 'Off'}
            </button>
          </div>
        </div>
      </section>

      {/* Notification Sound Selector */}
      <section className="rounded-[28px] border border-slate-200/80 bg-white/90 p-5 dark:border-white/[0.08] dark:bg-[#09090d]/95 sm:p-6 space-y-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-red-500/12 text-red-500">
            {scheduleSettings.sound === 'silent' ? (
              <VolumeX className="h-5 w-5" />
            ) : (
              <Volume2 className="h-5 w-5" />
            )}
          </div>
          <div>
            <h3 className="font-display text-base font-bold text-slate-950 dark:text-white">
              Notification Sound
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Tap any option to preview and apply it to your account.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {NOTIFICATION_SOUND_OPTIONS.map((opt) => {
            const active = scheduleSettings.sound === opt.id;
            return (
              <div
                key={opt.id}
                className={`flex items-center justify-between gap-2 rounded-2xl border p-3.5 transition-colors ${
                  active
                    ? 'border-red-500/55 bg-red-500/10'
                    : 'border-slate-200/80 bg-slate-50/70 dark:border-white/[0.08] dark:bg-black/40'
                }`}
              >
                <button
                  type="button"
                  onClick={() => void handleSoundSelect(opt.id)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                >
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                      active ? 'border-red-500 bg-red-500' : 'border-slate-400 dark:border-slate-600'
                    }`}
                  >
                    {active && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs sm:text-sm font-bold text-slate-950 dark:text-white">
                      {opt.label}
                    </p>
                    <p className="truncate text-[11px] text-slate-600 dark:text-slate-400">
                      {opt.description}
                    </p>
                  </div>
                </button>

                {opt.id !== 'silent' && (
                  <button
                    type="button"
                    onClick={() => playNotificationSound(opt.id)}
                    className="kuro-btn-glass flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-red-500"
                    aria-label={`Preview ${opt.label}`}
                  >
                    <Volume2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Digest & Reminders */}
      <section className="rounded-[28px] border border-slate-200/80 bg-white/90 p-5 dark:border-white/[0.08] dark:bg-[#09090d]/95 sm:p-6 space-y-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-red-500/12 text-red-500">
            <CalendarClock className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-display text-base font-bold text-slate-950 dark:text-white">
              Digest &amp; Reminder Preferences
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Choose how CINEFLIX groups updates and reminds you about upcoming episodes.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {DIGEST_FREQUENCY_OPTIONS.map((opt) => {
            const active = scheduleSettings.digestFrequency === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() =>
                  void patchSchedule('digestFrequency', { digestFrequency: opt.id }, `Switched to ${opt.label}`)
                }
                className={`min-h-[68px] rounded-2xl border p-3.5 text-left transition-colors ${
                  active
                    ? 'border-red-500/55 bg-red-500/10'
                    : 'border-slate-200/80 bg-slate-50/70 dark:border-white/[0.08] dark:bg-black/40'
                }`}
              >
                <p className="text-xs sm:text-sm font-bold text-slate-950 dark:text-white">
                  {opt.label}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                  {opt.description}
                </p>
              </button>
            );
          })}
        </div>

        {scheduleSettings.digestFrequency !== 'off' && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Digest Delivery Time
              </span>
              <input
                type="time"
                value={scheduleSettings.dailyDigestTime}
                onChange={(e) => {
                  if (e.target.value) {
                    void patchSchedule('dailyDigestTime', { dailyDigestTime: e.target.value }, 'Digest time saved');
                  }
                }}
                className="kuro-liquid-input h-11 w-full rounded-2xl px-3.5 text-sm tabular-nums"
              />
            </label>

            {scheduleSettings.digestFrequency === 'weekly' && (
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Weekly Summary Day
                </span>
                <select
                  value={scheduleSettings.weeklyDigestDay}
                  onChange={(e) =>
                    void patchSchedule(
                      'weeklyDigestDay',
                      { weeklyDigestDay: Number(e.target.value) },
                      'Weekly digest day saved'
                    )
                  }
                  className="kuro-liquid-input h-11 w-full rounded-2xl px-3.5 text-sm"
                >
                  {WEEKDAY_OPTIONS.map((d) => (
                    <option
                      key={d.value}
                      value={d.value}
                      className="bg-white text-slate-900 dark:bg-[#09090d] dark:text-white"
                    >
                      {d.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        )}

        <div className="border-t border-slate-200/70 pt-4 dark:border-white/[0.08] space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <Clock className="h-5 w-5 shrink-0 text-red-500" />
              <div>
                <p className="text-sm font-bold text-slate-950 dark:text-white">
                  Remind Before Episode Airs
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Alert before new episodes of anime on your watchlist drop.
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={scheduleSettings.remindBeforeEpisode}
              onClick={() =>
                void patchSchedule(
                  'remindBeforeEpisode',
                  { remindBeforeEpisode: !scheduleSettings.remindBeforeEpisode },
                  'Episode reminder updated'
                )
              }
              className={`min-h-[38px] min-w-[78px] shrink-0 rounded-full px-3.5 text-xs font-bold ${
                scheduleSettings.remindBeforeEpisode
                  ? 'kuro-crimson-cta'
                  : 'kuro-btn-glass text-slate-400'
              }`}
            >
              {scheduleSettings.remindBeforeEpisode ? 'On' : 'Off'}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Episode Reminder Lead Time
              </span>
              <select
                value={scheduleSettings.reminderLeadMinutes}
                onChange={(e) =>
                  void patchSchedule(
                    'reminderLeadMinutes',
                    { reminderLeadMinutes: Number(e.target.value) },
                    'Lead time updated'
                  )
                }
                className="kuro-liquid-input h-11 w-full rounded-2xl px-3.5 text-sm"
              >
                {LEAD_TIME_OPTIONS.map((opt) => (
                  <option
                    key={opt.value}
                    value={opt.value}
                    className="bg-white text-slate-900 dark:bg-[#09090d] dark:text-white"
                  >
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Default &ldquo;Remind Me Later&rdquo; Snooze
              </span>
              <select
                value={scheduleSettings.snoozeMinutes}
                onChange={(e) =>
                  void patchSchedule(
                    'snoozeMinutes',
                    { snoozeMinutes: Number(e.target.value) },
                    'Snooze duration updated'
                  )
                }
                className="kuro-liquid-input h-11 w-full rounded-2xl px-3.5 text-sm"
              >
                {SNOOZE_OPTIONS.map((opt) => (
                  <option
                    key={opt.value}
                    value={opt.value}
                    className="bg-white text-slate-900 dark:bg-[#09090d] dark:text-white"
                  >
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      </section>

      {/* Preferred Categories (Preserves All 9 Existing Categories) */}
      <section className="rounded-[28px] border border-slate-200/80 bg-white/90 p-5 dark:border-white/[0.08] dark:bg-[#09090d]/95 sm:p-6 space-y-4">
        <div>
          <h3 className="font-display text-base font-bold text-slate-950 dark:text-white">
            Preferred Categories
          </h3>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
            Choose exactly which types of alerts appear in your Smart Inbox.
          </p>
        </div>

        <div className="divide-y divide-slate-200/70 overflow-hidden rounded-2xl border border-slate-200/80 dark:divide-white/[0.08] dark:border-white/[0.08]">
          {ALL_NOTIFICATION_CATEGORIES.map((cat: NotificationCategory) => {
            const enabled = currentCategoryPrefs[cat] !== false;
            return (
              <div
                key={cat}
                className="flex items-center justify-between gap-4 bg-white/50 px-4 py-3.5 dark:bg-black/35"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {NOTIFICATION_CATEGORY_LABELS[cat]}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {enabled ? 'Showing in Notification Center' : 'Hidden for your account'}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  onClick={() =>
                    void updatePreferences({
                      notificationPreferences: {
                        ...currentCategoryPrefs,
                        [cat]: !enabled,
                      },
                    })
                  }
                  className={`min-h-[38px] min-w-[78px] shrink-0 rounded-full px-3.5 text-xs font-bold transition-colors ${
                    enabled ? 'kuro-crimson-cta' : 'kuro-btn-glass text-slate-400'
                  }`}
                >
                  {enabled ? 'On' : 'Off'}
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
