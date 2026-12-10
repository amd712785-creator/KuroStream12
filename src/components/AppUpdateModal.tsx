import React, { useEffect, useState } from 'react';
import { AlertCircle, ArrowDown, CheckCircle2, Download, ExternalLink, Loader2, RefreshCw, ShieldCheck, Sparkles, X } from 'lucide-react';
import { ASSETS } from '@/src/config/env';
import { subscribeAppUpdateConfig, type AppUpdateConfig, CURRENT_CLIENT_VERSION_CODE } from '@/src/services/updateService';

interface AppUpdateModalProps {
  previewConfig?: AppUpdateConfig | null;
  onClosePreview?: () => void;
}

export const AppUpdateModal: React.FC<AppUpdateModalProps> = ({
  previewConfig = null,
  onClosePreview,
}) => {
  const [config, setConfig] = useState<AppUpdateConfig | null>(previewConfig);
  const [loadingConfig, setLoadingConfig] = useState(!previewConfig);
  const [dismissed, setDismissed] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [downloadComplete, setDownloadComplete] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  useEffect(() => {
    if (previewConfig) {
      setConfig(previewConfig);
      setLoadingConfig(false);
      return;
    }

    const unsub = subscribeAppUpdateConfig(
      (c) => {
        setConfig(c);
        setLoadingConfig(false);
      },
      () => setLoadingConfig(false)
    );
    return () => unsub();
  }, [previewConfig]);

  if (loadingConfig || !config || !config.enabled) {
    if (!previewConfig) return null;
  }

  const isPreview = Boolean(previewConfig);
  const ignoredKey = `kurostream_ignored_update_${config?.latestVersion}`;
  const isIgnored = !isPreview && !config?.mandatory && localStorage.getItem(ignoredKey) === 'true';

  if (!isPreview && (dismissed || isIgnored)) {
    if (!config?.enabled || config.versionCode <= CURRENT_CLIENT_VERSION_CODE) {
      return null;
    }
  }

  // Determine if popup should display automatically
  const shouldShow =
    isPreview ||
    (config?.enabled && config.versionCode > CURRENT_CLIENT_VERSION_CODE && !dismissed && !isIgnored);

  if (!shouldShow) return null;
  if (!config) return null;

  const handleLater = () => {
    if (isPreview) {
      if (onClosePreview) onClosePreview();
      return;
    }
    if (config?.mandatory) return; // Cannot dismiss mandatory updates
    if (config?.latestVersion) {
      localStorage.setItem(`kurostream_ignored_update_${config.latestVersion}`, 'true');
    }
    setDismissed(true);
  };

  const handleUpdateNow = () => {
    if (!config?.apkUrl) {
      setDownloadError('Update download URL is missing.');
      return;
    }
    setDownloadError(null);
    setDownloading(true);
    setDownloadComplete(false);

    try {
      const targetUrl = config.apkUrl.trim();
      if (!/^https?:\/\//i.test(targetUrl)) {
        throw new Error('Invalid APK download URL.');
      }

      // MainActivity intercepts .apk and github.com URLs and opens them in Android system browser/installer
      const link = document.createElement('a');
      link.href = targetUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setDownloadProgress(100);
      setDownloadComplete(true);
    } catch (err) {
      setDownloading(false);
      setDownloadComplete(false);
      setDownloadError(err instanceof Error ? err.message : 'Unable to launch APK download.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="App Update Available"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md"
    >
      <div className="kuro-liquid-sheet relative w-full max-w-lg overflow-hidden rounded-[28px] p-6 sm:p-8">
        {/* Ambient background aura */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-purple-600/20 blur-3xl"
        />

        {!config.mandatory && !isPreview && (
          <button
            type="button"
            onClick={handleLater}
            aria-label="Close update modal"
            className="kuro-btn-glass absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        )}

        <div className="relative z-10 flex flex-col items-center text-center">
          {/* KuroStream Logo / Update Icon */}
          <div className="kuro-card-glass-rim relative flex h-20 w-20 items-center justify-center rounded-3xl border-purple-500/40 dark:border-purple-400/50 bg-gradient-to-br from-purple-600/20 via-slate-900 to-pink-600/20 dark:from-purple-600/30 dark:via-[#080910] dark:to-pink-600/30 shadow-[0_0_35px_rgba(168,85,247,0.35)] dark:shadow-[0_0_35px_rgba(168,85,247,0.45)]">
            <span className="absolute -top-2 -right-2 flex h-7 w-7 items-center justify-center rounded-full bg-emerald-500 text-white shadow-md ring-2 ring-white dark:ring-[#06070c]">
              <Sparkles className="h-3.5 w-3.5" />
            </span>
            <img
              src={ASSETS.officialLogo}
              alt="KuroStream Logo"
              className="h-14 w-14 rounded-2xl object-cover object-center"
            />
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <span className="kuro-liquid-pill rounded-full border-purple-500/35 dark:border-purple-400/40 bg-purple-500/15 dark:bg-purple-500/20 px-3 py-1 text-xs font-bold text-purple-700 dark:text-purple-200 tabular-nums">
              Version {config.latestVersion}
            </span>
            {config.mandatory && (
              <span className="kuro-liquid-pill rounded-full border-rose-500/40 dark:border-rose-400/50 bg-rose-500/15 dark:bg-rose-500/20 px-3 py-1 text-xs font-bold text-rose-700 dark:text-rose-200">
                Mandatory Update
              </span>
            )}
            {isPreview && (
              <span className="kuro-liquid-pill rounded-full border-amber-500/40 dark:border-amber-400/50 bg-amber-500/15 dark:bg-amber-500/20 px-3 py-1 text-xs font-bold text-amber-800 dark:text-amber-200">
                Admin Preview Mode
              </span>
            )}
          </div>

          <h2 className="font-display mt-2.5 text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight text-balance">
            {config.title || 'New KuroStream Update Available'}
          </h2>

          {config.description && (
            <p className="mt-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-md">
              {config.description}
            </p>
          )}

          {/* Release Notes */}
          {config.releaseNotes && (
            <div className="kuro-card-glass-rim mt-4 w-full max-h-40 overflow-y-auto rounded-2xl p-4 text-left">
              <span className="block text-xs font-semibold text-purple-700 dark:text-purple-300 mb-1.5">
                Release Notes
              </span>
              <div className="whitespace-pre-line text-xs text-slate-700 dark:text-slate-300 font-mono leading-relaxed">
                {config.releaseNotes}
              </div>
            </div>
          )}

          {/* Downloading state */}
          {downloading && (
            <div className="kuro-card-glass-rim mt-5 w-full space-y-2 rounded-2xl border-purple-500/35 dark:border-purple-400/40 p-4 text-left">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-800 dark:text-slate-200">
                <span className="flex items-center gap-2">
                  {!downloadComplete ? (
                    <Loader2 className="h-4 w-4 animate-spin text-purple-600 dark:text-purple-400" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  )}
                  <span>
                    {downloadComplete ? 'APK Download Ready' : 'Downloading KuroStream APK...'}
                  </span>
                </span>
                <span className="font-mono text-purple-700 dark:text-purple-300 tabular-nums">{downloadProgress}%</span>
              </div>

              <div className="h-2 w-full overflow-hidden rounded-full border border-slate-300 dark:border-white/10 bg-slate-200 dark:bg-black/60">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-purple-500 to-pink-500 transition-all duration-300"
                  style={{ width: `${downloadProgress}%` }}
                />
              </div>

              {downloadComplete && (
                <p className="text-[11px] text-emerald-700 dark:text-emerald-300 font-medium">
                  Opening Android package installer... If download did not start automatically, click below.
                </p>
              )}
            </div>
          )}

          {downloadError && (
            <p className="mt-3 text-xs font-semibold text-rose-600 dark:text-rose-300 flex items-center gap-1.5">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{downloadError}</span>
            </p>
          )}

          {/* Action Buttons */}
          <div className="mt-6 flex flex-col sm:flex-row items-center gap-3 w-full">
            <a
              href={config.apkUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => {
                e.preventDefault();
                handleUpdateNow();
              }}
              className="kuro-btn-primary inline-flex min-h-[48px] w-full flex-1 items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-bold text-white whitespace-nowrap"
            >
              {downloadComplete ? (
                <>
                  <ExternalLink className="h-5 w-5" />
                  <span>Open APK / Re-download</span>
                </>
              ) : (
                <>
                  <Download className="h-5 w-5" />
                  <span>{config.buttonText || 'Update Now'}</span>
                </>
              )}
            </a>

            {(!config.mandatory || isPreview) && (
              <button
                type="button"
                onClick={handleLater}
                className="kuro-btn-glass inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center rounded-full px-6 py-3 text-xs sm:text-sm font-semibold whitespace-nowrap"
              >
                <span>Later</span>
              </button>
            )}
          </div>

          <p className="mt-4 text-[11px] text-slate-500">
            Secure KuroStream APK updater · Installs over previous version while preserving logins, watch history &amp; preferences.
          </p>
        </div>
      </div>
    </div>
  );
};
