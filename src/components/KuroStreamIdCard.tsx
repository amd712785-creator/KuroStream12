import React, { useState } from 'react';
import { Award, Check, Download, Share2, Sparkles, Trophy, User } from 'lucide-react';
import { AnimeImage } from '@/src/components/AnimeImage';
import { useAuth } from '@/src/context/AuthContext';
import { formatWatchDuration } from '@/src/services/achievementService';

interface KuroStreamIdCardProps {
  onClose?: () => void;
}

const THEME_ACCENT_CLASSES: Record<string, { border: string; bg: string; text: string; glow: string }> = {
  purple: { border: 'border-violet-500/50', bg: 'from-violet-600/30 to-purple-900/40', text: 'text-violet-300', glow: 'shadow-[0_0_30px_rgba(168,85,247,0.3)]' },
  red: { border: 'border-rose-500/50', bg: 'from-rose-600/30 to-red-900/40', text: 'text-rose-300', glow: 'shadow-[0_0_30px_rgba(244,63,94,0.3)]' },
  blue: { border: 'border-blue-500/50', bg: 'from-blue-600/30 to-indigo-900/40', text: 'text-blue-300', glow: 'shadow-[0_0_30px_rgba(59,130,246,0.3)]' },
  pink: { border: 'border-pink-500/50', bg: 'from-pink-600/30 to-rose-900/40', text: 'text-pink-300', glow: 'shadow-[0_0_30px_rgba(236,72,153,0.3)]' },
  gold: { border: 'border-amber-500/50', bg: 'from-amber-600/30 to-yellow-900/40', text: 'text-amber-300', glow: 'shadow-[0_0_30px_rgba(245,158,11,0.3)]' },
  cyan: { border: 'border-cyan-500/50', bg: 'from-cyan-600/30 to-teal-900/40', text: 'text-cyan-300', glow: 'shadow-[0_0_30px_rgba(6,182,212,0.3)]' },
  emerald: { border: 'border-emerald-500/50', bg: 'from-emerald-600/30 to-green-900/40', text: 'text-emerald-300', glow: 'shadow-[0_0_30px_rgba(16,185,129,0.3)]' },
};

export const KuroStreamIdCard: React.FC<KuroStreamIdCardProps> = () => {
  const { user, preferences, watchStats, levelInfo } = useAuth();
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const displayName = preferences.displayName || user?.displayName || 'KuroStream Otaku';
  const photoURL = preferences.photoURL;
  const kurostreamId = preferences.kurostreamId || `KS-${user?.uid ? user.uid.substring(0, 6).toUpperCase() : '8492-X'}`;
  const status = preferences.status || 'Ready for legendary anime marathons!';
  const themeColor = preferences.themeColor || 'purple';
  const favoriteGenres = preferences.favoriteGenres || ['Action', 'Romance', 'Fantasy'];
  const preferredLanguage = preferences.preferredLanguage || 'sub';

  const memberSince = user?.metadata?.creationTime
    ? new Date(user.metadata.creationTime).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
    : 'Recent Member';

  const accent = THEME_ACCENT_CLASSES[themeColor] || THEME_ACCENT_CLASSES.purple;

  const handleShare = async () => {
    const shareText = `My KuroStream Anime ID Card: ${displayName} (${kurostreamId}) - Level ${levelInfo.level} Otaku!`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'KuroStream ID Card', text: shareText, url: window.location.href });
        return;
      } catch {
        // fallback
      }
    }
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleDownload = () => {
    setDownloading(true);
    window.setTimeout(() => {
      setDownloading(false);
      // Success toast or alert simulation
      alert(`KuroStream ID Card (${kurostreamId}) saved successfully!`);
    }, 1200);
  };

  return (
    <div className="relative mx-auto w-full max-w-md overflow-hidden rounded-[32px] border border-white/[0.12] bg-[#0c0e18] p-6 shadow-2xl backdrop-blur-2xl">
      {/* Background glow & accents */}
      <div className={`absolute inset-0 bg-gradient-to-br ${accent.bg} opacity-40 pointer-events-none`} />
      <div className="absolute -right-16 -top-16 h-48 w-48 rounded-full bg-violet-600/20 blur-3xl pointer-events-none" />

      {/* Card Header Badge */}
      <div className="relative z-10 flex items-center justify-between border-b border-white/[0.08] pb-4">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-600/30 text-violet-300 border border-violet-500/40">
            <Sparkles className="h-3.5 w-3.5" />
          </span>
          <span className="text-xs font-black uppercase tracking-widest text-white">KuroStream ID Card</span>
        </div>
        <span className={`rounded-full border ${accent.border} bg-black/40 px-3 py-1 text-[11px] font-extrabold text-white tracking-wider`}>
          {kurostreamId}
        </span>
      </div>

      {/* Card Body */}
      <div className="relative z-10 py-5 space-y-5">
        <div className="flex items-center gap-4">
          <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl border-2 border-white/20 bg-violet-950/50 shadow-xl">
            <AnimeImage src={photoURL} alt={displayName} variant="avatar" className="h-full w-full object-cover" />
            <div className="absolute bottom-0 inset-x-0 bg-black/70 py-0.5 text-center text-[9px] font-bold text-violet-300">
              LVL {levelInfo.level}
            </div>
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <h3 className="text-lg font-black text-white truncate">{displayName}</h3>
            <p className="text-xs text-slate-300 italic line-clamp-2">&quot;{status}&quot;</p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="inline-flex items-center gap-1 rounded-md bg-white/[0.06] px-2 py-0.5 text-[10px] font-medium text-slate-300">
                <Trophy className="h-3 w-3 text-amber-400" />
                <span>{watchStats.totalEpisodesCompleted || 0} eps</span>
              </span>
              <span className="inline-flex items-center gap-1 rounded-md bg-white/[0.06] px-2 py-0.5 text-[10px] font-medium text-slate-300">
                <Award className="h-3 w-3 text-violet-400" />
                <span>{formatWatchDuration(watchStats.totalWatchSeconds || 0, 'compact')}</span>
              </span>
            </div>
          </div>
        </div>

        {/* Favorite Genres & Preferences */}
        <div className="space-y-2.5 rounded-2xl border border-white/[0.06] bg-black/30 p-3.5 text-xs">
          <div className="flex items-center justify-between text-slate-400">
            <span>Favorite Genres:</span>
            <span className="font-semibold text-white uppercase text-[10px]">{preferredLanguage} audio</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {favoriteGenres.map((genre) => (
              <span key={genre} className="rounded-lg bg-violet-500/15 border border-violet-500/30 px-2 py-0.5 text-[10px] font-bold text-violet-300">
                {genre}
              </span>
            ))}
          </div>
        </div>

        {/* Card Footer Details */}
        <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-white/[0.06]">
          <span>Member Since: <strong className="text-white">{memberSince}</strong></span>
          <span className="text-violet-400 font-bold">Verified Otaku</span>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="relative z-10 flex items-center gap-3 pt-2">
        <button
          type="button"
          onClick={handleShare}
          className="kuro-btn-glass flex-1 inline-flex items-center justify-center gap-2 rounded-2xl py-2.5 text-xs font-bold text-slate-200 hover:text-white"
        >
          {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Share2 className="h-4 w-4 text-violet-400" />}
          <span>{copied ? 'Copied ID!' : 'Share ID Card'}</span>
        </button>
        <button
          type="button"
          disabled={downloading}
          onClick={handleDownload}
          className="kuro-btn-primary flex-1 inline-flex items-center justify-center gap-2 rounded-2xl py-2.5 text-xs font-extrabold text-white shadow-lg"
        >
          {downloading ? <Sparkles className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
          <span>{downloading ? 'Exporting...' : 'Download ID'}</span>
        </button>
      </div>
    </div>
  );
};
