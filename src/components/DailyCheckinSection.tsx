import React, { useState } from 'react';
import { CalendarCheck, Gift, Flame, Sparkles, CheckCircle2, ShieldCheck } from 'lucide-react';
import { CHECKIN_REWARDS, claimDailyCheckin, computeCheckinStatus } from '@/src/services/checkinService';
import { useAuth } from '@/src/context/AuthContext';

interface DailyCheckinSectionProps {
  userData: Record<string, unknown> | undefined;
  onCheckinSuccess: () => void;
}

export const DailyCheckinSection: React.FC<DailyCheckinSectionProps> = ({
  userData,
  onCheckinSuccess,
}) => {
  const { user, isAdmin } = useAuth();
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const status = computeCheckinStatus(userData);
  const streak = status.checkinStreak || 0;
  const checkedInToday = status.checkedInToday;

  const handleClaim = async () => {
    if (!user) return;
    setLoading(true);
    setMessage(null);
    const res = await claimDailyCheckin(user.uid, isAdmin);
    setMessage(res.message);
    setLoading(false);
    if (res.ok) {
      onCheckinSuccess();
    }
  };

  return (
    <div className="kuro-liquid-glass rounded-[28px] p-5 sm:p-6 space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <CalendarCheck className="w-6 h-6 text-purple-600 dark:text-purple-400 shrink-0" />
            <span>Daily Check-in Rewards</span>
          </h3>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            Check in every day to maintain your streak and claim XP and coin bonuses!
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="kuro-liquid-pill flex items-center gap-2.5 border-purple-400/35 px-4 py-2 rounded-2xl">
            <Flame className="w-5 h-5 text-orange-500 dark:text-orange-400" />
            <div>
              <div className="text-[10px] text-purple-700 dark:text-purple-200 font-semibold">Streak</div>
              <div className="text-lg font-black text-slate-900 dark:text-white tabular-nums">{streak} Days</div>
            </div>
          </div>
        </div>
      </div>

      {message && (
        <div className="px-4 py-3 bg-purple-50 dark:bg-purple-500/15 border border-purple-300 dark:border-purple-400/40 text-purple-800 dark:text-purple-200 text-xs sm:text-sm rounded-2xl flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-amber-500 dark:text-amber-300 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      {/* 7-Day Rewards Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        {CHECKIN_REWARDS.map((reward) => {
          const isCompletedDay = streak >= reward.dayIndex || (streak === 0 && reward.dayIndex === 1 && checkedInToday);
          const isCurrentTargetDay = (streak % 7) + 1 === reward.dayIndex || (streak === 0 && reward.dayIndex === 1);

          return (
            <div
              key={reward.dayIndex}
              className={`kuro-card-glass-rim relative rounded-2xl p-4 flex flex-col items-center text-center transition-all ${
                isCompletedDay
                  ? 'border-purple-400/60 dark:border-purple-400/45 text-purple-900 dark:text-purple-100 shadow-md'
                  : isCurrentTargetDay
                  ? 'border-purple-500 dark:border-purple-400 shadow-[0_0_20px_rgba(168,85,247,0.22)] dark:shadow-[0_0_20px_rgba(168,85,247,0.35)] ring-1 ring-purple-400/60'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <div className="text-xs font-bold text-purple-700 dark:text-purple-300 mb-1 tabular-nums">Day {reward.dayIndex}</div>
              <div className="w-10 h-10 rounded-full bg-purple-100 dark:bg-purple-500/15 border border-purple-300 dark:border-purple-400/35 flex items-center justify-center my-2">
                {isCompletedDay ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Gift className="w-5 h-5 text-amber-500 dark:text-amber-300" />
                )}
              </div>
              <div className="text-xs font-bold text-slate-900 dark:text-white mb-0.5 tabular-nums">+{reward.xp} XP</div>
              <div className="text-[10px] text-amber-600 dark:text-amber-300 font-medium tabular-nums">+{reward.coins} Coins</div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-white/[0.08]">
        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <ShieldCheck className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
          <span>Server-side verification active. Reset at midnight UTC.</span>
        </div>

        <button
          type="button"
          onClick={handleClaim}
          disabled={loading || (checkedInToday && !isAdmin)}
          className={`min-h-[44px] py-2.5 px-7 rounded-full font-bold text-sm flex items-center justify-center gap-2 shadow-lg transition-all whitespace-nowrap shrink-0 ${
            checkedInToday && !isAdmin
              ? 'bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-400/35 text-emerald-700 dark:text-emerald-300 cursor-not-allowed'
              : 'kuro-btn-primary text-white'
          }`}
        >
          {loading ? (
            'Claiming Reward...'
          ) : checkedInToday && !isAdmin ? (
            <>
              <CheckCircle2 className="w-5 h-5" />
              <span>Claimed Today</span>
            </>
          ) : (
            <>
              <Sparkles className="w-5 h-5 text-amber-300" />
              <span>Claim Today&apos;s Check-in</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};
