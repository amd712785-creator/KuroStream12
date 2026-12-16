import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldAlert, Users } from 'lucide-react';
import { ASSETS } from '@/src/config/env';

interface KidsModeRestrictedNoticeProps {
  title?: string;
  backTo?: string;
  backLabel?: string;
  onSwitchProfile?: () => void;
}

export const KidsModeRestrictedNotice: React.FC<KidsModeRestrictedNoticeProps> = ({
  title,
  backTo = '/',
  backLabel = 'Back to Safe Picks',
  onSwitchProfile,
}) => {
  return (
    <div className="mx-auto max-w-xl px-4 py-14">
      <div className="rounded-[28px] border border-red-500/30 bg-black/90 p-7 sm:p-9 text-center shadow-[0_24px_60px_-16px_rgba(0,0,0,0.9),0_0_32px_-16px_rgba(239,68,68,0.4)]">
        <div className="mx-auto flex items-center justify-center gap-3">
          <div className="h-12 w-12 overflow-hidden rounded-2xl border border-red-500/45 bg-black">
            <img
              src={ASSETS.officialLogo}
              alt="CINEFLIX"
              className="h-full w-full object-cover object-center"
            />
          </div>
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-red-500/35 bg-red-500/15 text-red-400">
            <ShieldAlert className="h-6 w-6" />
          </div>
        </div>

        <span className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-red-500/35 bg-red-500/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-red-300">
          Kids Profile Protection
        </span>

        <h1 className="font-display mt-3 text-xl sm:text-2xl font-black text-white">
          Restricted in Kids Mode
        </h1>

        <p className="mt-2 text-xs sm:text-sm leading-relaxed text-slate-300">
          {title
            ? `"${title}" is marked as mature or restricted for Kids Profiles.`
            : 'This title is outside the age rating for Kids Profiles.'}{' '}
          Switch to a standard profile to watch this title.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link
            to={backTo}
            className="kuro-btn-glass inline-flex min-h-[44px] items-center gap-2 rounded-full px-5 text-xs sm:text-sm font-semibold text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{backLabel}</span>
          </Link>
          {onSwitchProfile && (
            <button
              type="button"
              onClick={onSwitchProfile}
              className="kuro-crimson-cta inline-flex min-h-[44px] items-center gap-2 rounded-full px-5 text-xs sm:text-sm font-bold"
            >
              <Users className="h-4 w-4" />
              <span>Switch Profile</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
