import React, { useState } from 'react';
import { Award, Check, Download, Heart, Share2, Sparkles, Trophy } from 'lucide-react';
import { AnimeImage } from '@/src/components/AnimeImage';
import { useAuth } from '@/src/context/AuthContext';
import { formatWatchDuration } from '@/src/services/achievementService';

interface KuroStreamIdCardProps {
  onClose?: () => void;
}

interface ThemeAccentSpec {
  border: string;
  bg: string;
  text: string;
  badgeBg: string;
  glow: string;
  hexPrimary: string;
  hexSecondary: string;
  btnGradient: string;
}

const THEME_ACCENT_CLASSES: Record<string, ThemeAccentSpec> = {
  purple: {
    border: 'border-purple-500/45',
    bg: 'from-purple-600/25 via-fuchsia-600/15 to-pink-600/25',
    text: 'text-purple-700 dark:text-purple-300',
    badgeBg: 'bg-purple-100 dark:bg-purple-500/15 border-purple-300 dark:border-purple-400/35 text-purple-800 dark:text-purple-200',
    glow: 'shadow-[0_0_36px_-10px_rgba(168,85,247,0.35)] dark:shadow-[0_0_36px_-10px_rgba(168,85,247,0.45)]',
    hexPrimary: '#a855f7',
    hexSecondary: '#ec4899',
    btnGradient: 'from-purple-600 via-fuchsia-600 to-pink-600',
  },
  red: {
    border: 'border-rose-500/45',
    bg: 'from-rose-600/25 via-red-600/15 to-orange-600/20',
    text: 'text-rose-600 dark:text-rose-300',
    badgeBg: 'bg-rose-100 dark:bg-rose-500/15 border-rose-300 dark:border-rose-400/35 text-rose-800 dark:text-rose-200',
    glow: 'shadow-[0_0_36px_-10px_rgba(244,63,94,0.35)] dark:shadow-[0_0_36px_-10px_rgba(244,63,94,0.45)]',
    hexPrimary: '#f43f5e',
    hexSecondary: '#fb7185',
    btnGradient: 'from-rose-600 to-red-600',
  },
  blue: {
    border: 'border-blue-500/45',
    bg: 'from-blue-600/25 via-indigo-600/15 to-cyan-600/20',
    text: 'text-blue-600 dark:text-blue-300',
    badgeBg: 'bg-blue-100 dark:bg-blue-500/15 border-blue-300 dark:border-blue-400/35 text-blue-800 dark:text-blue-200',
    glow: 'shadow-[0_0_36px_-10px_rgba(59,130,246,0.35)] dark:shadow-[0_0_36px_-10px_rgba(59,130,246,0.45)]',
    hexPrimary: '#3b82f6',
    hexSecondary: '#38bdf8',
    btnGradient: 'from-blue-600 to-indigo-600',
  },
  pink: {
    border: 'border-pink-500/45',
    bg: 'from-pink-600/25 via-fuchsia-600/15 to-rose-600/20',
    text: 'text-pink-600 dark:text-pink-300',
    badgeBg: 'bg-pink-100 dark:bg-pink-500/15 border-pink-300 dark:border-pink-400/35 text-pink-800 dark:text-pink-200',
    glow: 'shadow-[0_0_36px_-10px_rgba(236,72,153,0.35)] dark:shadow-[0_0_36px_-10px_rgba(236,72,153,0.45)]',
    hexPrimary: '#ec4899',
    hexSecondary: '#f472b6',
    btnGradient: 'from-pink-600 to-rose-600',
  },
  gold: {
    border: 'border-amber-500/45',
    bg: 'from-amber-500/25 via-yellow-600/15 to-orange-600/20',
    text: 'text-amber-600 dark:text-amber-300',
    badgeBg: 'bg-amber-100 dark:bg-amber-500/15 border-amber-300 dark:border-amber-400/35 text-amber-800 dark:text-amber-200',
    glow: 'shadow-[0_0_36px_-10px_rgba(245,158,11,0.35)] dark:shadow-[0_0_36px_-10px_rgba(245,158,11,0.45)]',
    hexPrimary: '#f59e0b',
    hexSecondary: '#fbbf24',
    btnGradient: 'from-amber-500 to-orange-600',
  },
  cyan: {
    border: 'border-cyan-500/45',
    bg: 'from-cyan-500/25 via-teal-600/15 to-sky-600/20',
    text: 'text-cyan-700 dark:text-cyan-300',
    badgeBg: 'bg-cyan-100 dark:bg-cyan-500/15 border-cyan-300 dark:border-cyan-400/35 text-cyan-800 dark:text-cyan-200',
    glow: 'shadow-[0_0_36px_-10px_rgba(6,182,212,0.35)] dark:shadow-[0_0_36px_-10px_rgba(6,182,212,0.45)]',
    hexPrimary: '#06b6d4',
    hexSecondary: '#22d3ee',
    btnGradient: 'from-cyan-500 to-teal-600',
  },
  emerald: {
    border: 'border-emerald-500/45',
    bg: 'from-emerald-500/25 via-green-600/15 to-teal-600/20',
    text: 'text-emerald-700 dark:text-emerald-300',
    badgeBg: 'bg-emerald-100 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-400/35 text-emerald-800 dark:text-emerald-200',
    glow: 'shadow-[0_0_36px_-10px_rgba(16,185,129,0.35)] dark:shadow-[0_0_36px_-10px_rgba(16,185,129,0.45)]',
    hexPrimary: '#10b981',
    hexSecondary: '#34d399',
    btnGradient: 'from-emerald-500 to-green-600',
  },
};

const LANGUAGE_LABELS: Record<string, string> = {
  sub: 'Japanese SUB',
  dub: 'English DUB',
  hindi: 'Hindi DUB',
  bengali: 'Bengali DUB',
};

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function loadCorsImage(url: string): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => resolve(null), 3500);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = url;
  });
}

export const KuroStreamIdCard: React.FC<KuroStreamIdCardProps> = () => {
  const { user, preferences, watchStats, levelInfo, favorites } = useAuth();
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadToast, setDownloadToast] = useState<string | null>(null);

  const displayName = preferences.displayName || user?.displayName || 'KuroStream Otaku';
  const photoURL = preferences.photoURL || user?.photoURL || '';
  const kurostreamId =
    preferences.kurostreamId ||
    `KS-${user?.uid ? user.uid.substring(0, 6).toUpperCase() : '8492-X'}`;
  const status = preferences.status || 'Ready for legendary anime marathons!';
  const themeColor = preferences.themeColor || 'purple';
  const favoriteGenres =
    preferences.favoriteGenres && preferences.favoriteGenres.length > 0
      ? preferences.favoriteGenres
      : ['Action', 'Romance', 'Fantasy'];
  const preferredLanguage = preferences.preferredLanguage || 'sub';
  const favoriteAnimeTitle = favorites[0]?.title || 'Not Selected Yet';

  const memberSince = user?.metadata?.creationTime
    ? new Date(user.metadata.creationTime).toLocaleDateString('en-US', {
        month: 'short',
        year: 'numeric',
      })
    : 'Recent Member';

  const accent = THEME_ACCENT_CLASSES[themeColor] || THEME_ACCENT_CLASSES.purple;
  const languageLabel = LANGUAGE_LABELS[preferredLanguage] || preferredLanguage.toUpperCase();

  const handleShare = async () => {
    const shareText = `My KuroStream Anime ID Card: ${displayName} (${kurostreamId}) · Level ${levelInfo.level} · Favorite: ${favoriteAnimeTitle}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'KuroStream ID Card',
          text: shareText,
          url: window.location.href,
        });
        return;
      } catch {
        // Fallback to clipboard copy
      }
    }
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleDownload = async () => {
    if (downloading) return;
    setDownloading(true);
    setDownloadToast(null);
    try {
      const width = 960;
      const height = 580;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');

      // Background base
      ctx.fillStyle = '#04050a';
      ctx.fillRect(0, 0, width, height);

      // Theme aura gradient
      const aura = ctx.createRadialGradient(width - 140, 90, 20, width - 140, 90, 480);
      aura.addColorStop(0, `${accent.hexPrimary}44`);
      aura.addColorStop(0.55, `${accent.hexSecondary}20`);
      aura.addColorStop(1, 'rgba(4,5,10,0)');
      ctx.fillStyle = aura;
      ctx.fillRect(0, 0, width, height);

      // Card inner glass panel
      drawRoundedRect(ctx, 28, 28, width - 56, height - 56, 36);
      ctx.fillStyle = 'rgba(10, 11, 20, 0.92)';
      ctx.fill();
      ctx.lineWidth = 2;
      const strokeGrad = ctx.createLinearGradient(28, 28, width - 28, height - 28);
      strokeGrad.addColorStop(0, accent.hexPrimary);
      strokeGrad.addColorStop(1, accent.hexSecondary);
      ctx.strokeStyle = strokeGrad;
      ctx.stroke();

      // Header line
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 22px system-ui, sans-serif';
      ctx.fillText('KUROSTREAM DIGITAL ID CARD', 64, 86);

      // ID Pill
      drawRoundedRect(ctx, width - 270, 56, 206, 42, 21);
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fill();
      ctx.strokeStyle = accent.hexPrimary;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 18px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(kurostreamId, width - 167, 83);
      ctx.textAlign = 'left';

      // Divider
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(64, 114, width - 128, 1.5);

      // Avatar container
      const avX = 64;
      const avY = 148;
      const avSize = 156;
      const avatarImg = await loadCorsImage(photoURL);
      ctx.save();
      drawRoundedRect(ctx, avX, avY, avSize, avSize, 28);
      ctx.clip();
      if (avatarImg) {
        ctx.drawImage(avatarImg, avX, avY, avSize, avSize);
      } else {
        const avGrad = ctx.createLinearGradient(avX, avY, avX + avSize, avY + avSize);
        avGrad.addColorStop(0, accent.hexPrimary);
        avGrad.addColorStop(1, accent.hexSecondary);
        ctx.fillStyle = avGrad;
        ctx.fillRect(avX, avY, avSize, avSize);
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 58px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(displayName.charAt(0).toUpperCase(), avX + avSize / 2, avY + 98);
        ctx.textAlign = 'left';
      }
      ctx.restore();
      drawRoundedRect(ctx, avX, avY, avSize, avSize, 28);
      ctx.strokeStyle = accent.hexPrimary;
      ctx.lineWidth = 3;
      ctx.stroke();

      // Profile info
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 34px system-ui, sans-serif';
      ctx.fillText(displayName.slice(0, 26), 252, 188);

      ctx.fillStyle = accent.hexSecondary;
      ctx.font = '700 18px system-ui, sans-serif';
      ctx.fillText(`LVL ${levelInfo.level} · ${levelInfo.title}`, 252, 222);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = 'italic 18px system-ui, sans-serif';
      ctx.fillText(`"${status.slice(0, 62)}"`, 252, 260);

      // Stats summary line
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 17px system-ui, sans-serif';
      ctx.fillText(
        `Episodes: ${watchStats.totalEpisodesCompleted || 0}   ·   Watch Time: ${formatWatchDuration(
          watchStats.totalWatchSeconds || 0,
          'compact'
        )}   ·   Audio: ${languageLabel}`,
        252,
        298
      );

      // Favorite Anime box
      drawRoundedRect(ctx, 64, 340, width - 128, 72, 20);
      ctx.fillStyle = 'rgba(255,255,255,0.04)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.09)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = '#94a3b8';
      ctx.font = '700 14px system-ui, sans-serif';
      ctx.fillText('FAVORITE ANIME', 88, 369);
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 20px system-ui, sans-serif';
      ctx.fillText(favoriteAnimeTitle.slice(0, 52), 88, 397);

      // Genres line
      ctx.fillStyle = '#94a3b8';
      ctx.font = '700 15px system-ui, sans-serif';
      ctx.fillText(`FAVORITE GENRES:  ${favoriteGenres.slice(0, 5).join('  ·  ')}`, 64, 454);

      // Footer
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(64, 480, width - 128, 1.5);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 16px system-ui, sans-serif';
      ctx.fillText(`Member Since: ${memberSince}`, 64, 518);

      ctx.fillStyle = accent.hexPrimary;
      ctx.font = '800 16px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('Verified KuroStream Member', width - 64, 518);
      ctx.textAlign = 'left';

      const filename = `kurostream-id-${kurostreamId.toLowerCase()}.png`;
      await new Promise<void>((resolve) => {
        canvas.toBlob((blob) => {
          const url = blob ? URL.createObjectURL(blob) : canvas.toDataURL('image/png');
          const link = document.createElement('a');
          link.href = url;
          link.download = filename;
          document.body.appendChild(link);
          link.click();
          link.remove();
          if (blob) {
            window.setTimeout(() => URL.revokeObjectURL(url), 1500);
          }
          resolve();
        }, 'image/png');
      });

      setDownloadToast(`Downloaded ${filename}`);
      window.setTimeout(() => setDownloadToast(null), 2800);
    } catch {
      setDownloadToast('Unable to export PNG right now.');
      window.setTimeout(() => setDownloadToast(null), 2800);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      className={`kuro-liquid-sheet relative mx-auto w-full max-w-md overflow-hidden rounded-[28px] border ${accent.border} p-5 sm:p-6 ${accent.glow}`}
    >
      {/* Top holographic hairline */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px]"
        style={{
          background: `linear-gradient(90deg, transparent 0%, ${accent.hexPrimary} 35%, ${accent.hexSecondary} 65%, transparent 100%)`,
        }}
      />

      {/* Ambient theme glow */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${accent.bg} opacity-40`}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full blur-3xl opacity-30"
        style={{ background: accent.hexPrimary }}
      />

      {/* Card Header */}
      <div className="relative z-10 flex items-center justify-between gap-2 border-b border-slate-200 dark:border-white/[0.08] pb-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${accent.badgeBg}`}
          >
            <Sparkles className="h-4 w-4" />
          </span>
          <span className="font-display text-xs font-black tracking-wide text-slate-900 dark:text-white truncate">
            KuroStream ID
          </span>
        </div>
        <span
          className={`kuro-liquid-pill shrink-0 rounded-full border ${accent.border} px-3 py-1 font-mono text-[11px] font-extrabold tracking-wider tabular-nums`}
        >
          {kurostreamId}
        </span>
      </div>

      {/* Card Body */}
      <div className="relative z-10 py-5 space-y-4">
        <div className="flex items-center gap-4">
          <div
            className={`relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl border-2 ${accent.border} bg-slate-200 dark:bg-[#080910] shadow-xl`}
          >
            <AnimeImage
              src={photoURL}
              alt={displayName}
              variant="avatar"
              className="h-full w-full object-cover object-top"
            />
            <div
              className="absolute bottom-0 inset-x-0 bg-black/80 py-0.5 text-center font-mono text-[9px] font-bold text-white tabular-nums"
            >
              LVL {levelInfo.level}
            </div>
          </div>

          <div className="min-w-0 flex-1 space-y-1.5">
            <h3 className="font-display text-lg font-black text-slate-900 dark:text-white truncate">{displayName}</h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 italic line-clamp-2">&quot;{status}&quot;</p>
            <div className="flex flex-wrap items-center gap-3 pt-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 tabular-nums">
              <span className="inline-flex items-center gap-1">
                <Trophy className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400" />
                <span>{watchStats.totalEpisodesCompleted || 0} eps</span>
              </span>
              <span className="text-slate-400 dark:text-slate-600">·</span>
              <span className="inline-flex items-center gap-1">
                <Award className={`h-3.5 w-3.5 ${accent.text}`} />
                <span>{formatWatchDuration(watchStats.totalWatchSeconds || 0, 'compact')}</span>
              </span>
            </div>
          </div>
        </div>

        {/* Favorite Anime Highlight */}
        <div className="kuro-card-glass-rim rounded-2xl px-3.5 py-2.5">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-500 dark:text-slate-400">
              <Heart className={`h-3 w-3 ${accent.text}`} />
              <span>Favorite Anime</span>
            </span>
            <span className="font-semibold text-slate-900 dark:text-white truncate max-w-[190px]">
              {favoriteAnimeTitle}
            </span>
          </div>
        </div>

        {/* Favorite Genres & Audio */}
        <div className="kuro-card-glass-rim space-y-2 rounded-2xl p-3.5 text-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span>Favorite Genres</span>
            <span className={`font-semibold uppercase text-[10px] ${accent.text}`}>
              {languageLabel}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {favoriteGenres.map((genre) => (
              <span
                key={genre}
                className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${accent.badgeBg}`}
              >
                {genre}
              </span>
            ))}
          </div>
        </div>

        {/* Card Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 dark:border-white/[0.08] pt-3 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
          <span>
            Member Since <strong className="text-slate-900 dark:text-white">{memberSince}</strong>
          </span>
          <span className={`font-bold ${accent.text}`}>Verified Member</span>
        </div>
      </div>

      {/* Inline Toast */}
      {downloadToast && (
        <div className="relative z-10 mb-3 rounded-full border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-500/15 px-3 py-2 text-center text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
          {downloadToast}
        </div>
      )}

      {/* Action Buttons */}
      <div className="relative z-10 flex items-center gap-3 pt-1">
        <button
          type="button"
          onClick={handleShare}
          className="kuro-btn-glass inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full px-3 text-xs font-bold whitespace-nowrap"
        >
          {copied ? (
            <Check className="h-4 w-4 text-emerald-500 dark:text-emerald-400 shrink-0" />
          ) : (
            <Share2 className={`h-4 w-4 shrink-0 ${accent.text}`} />
          )}
          <span>{copied ? 'Copied ID!' : 'Share ID Card'}</span>
        </button>

        <button
          type="button"
          disabled={downloading}
          onClick={handleDownload}
          className={`inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full bg-gradient-to-r ${accent.btnGradient} border border-white/25 px-3 text-xs font-extrabold text-white shadow-lg transition-transform active:scale-[0.97] disabled:opacity-60 whitespace-nowrap`}
        >
          {downloading ? (
            <Sparkles className="h-4 w-4 animate-spin shrink-0" />
          ) : (
            <Download className="h-4 w-4 shrink-0" />
          )}
          <span>{downloading ? 'Exporting...' : 'Download PNG'}</span>
        </button>
      </div>
    </div>
  );
};

