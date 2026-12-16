import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  Clock,
  Download,
  HardDrive,
  Pause,
  Play,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { OfflinePlayerModal } from '@/src/components/OfflinePlayerModal';
import {
  cancelOrDeleteDownload,
  getStoredDownloads,
  pauseDownload,
  resumeDownload,
  retryDownload,
  type DownloadItem,
} from '@/src/services/downloadService';

interface DownloadManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPlayOffline?: (item: DownloadItem) => void;
}

type DownloadFilterTab = 'all' | 'completed' | 'active';

export function formatDownloadBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) {
    return `${(mb / 1024).toFixed(2)} GB`;
  }
  if (mb < 0.1) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${mb.toFixed(1)} MB`;
}

export function formatDownloadSpeed(bytesPerSec: number): string {
  if (!Number.isFinite(bytesPerSec) || bytesPerSec <= 0) return '0 KB/s';
  const kb = bytesPerSec / 1024;
  if (kb >= 1024) {
    return `${(kb / 1024).toFixed(1)} MB/s`;
  }
  return `${Math.round(kb)} KB/s`;
}

export const DownloadManagerModal: React.FC<DownloadManagerModalProps> = ({
  isOpen,
  onClose,
  onPlayOffline,
}) => {
  const [downloads, setDownloads] = useState<DownloadItem[]>([]);
  const [filterTab, setFilterTab] = useState<DownloadFilterTab>('all');
  const [internalOfflineItem, setInternalOfflineItem] = useState<DownloadItem | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const load = () => {
      setDownloads(getStoredDownloads());
    };
    load();
    window.addEventListener('kurostream:downloads-updated', load);
    const timer = window.setInterval(load, 800);
    return () => {
      window.removeEventListener('kurostream:downloads-updated', load);
      window.clearInterval(timer);
    };
  }, [isOpen]);

  const stats = useMemo(() => {
    let totalBytes = 0;
    let completedCount = 0;
    let activeCount = 0;
    for (const d of downloads) {
      totalBytes += d.status === 'completed' ? d.fileSize || d.downloadedBytes : d.downloadedBytes;
      if (d.status === 'completed') completedCount += 1;
      if (d.status === 'downloading' || d.status === 'queued' || d.status === 'paused') {
        activeCount += 1;
      }
    }
    return { totalBytes, completedCount, activeCount };
  }, [downloads]);

  const filteredDownloads = useMemo(() => {
    if (filterTab === 'completed') {
      return downloads.filter((d) => d.status === 'completed');
    }
    if (filterTab === 'active') {
      return downloads.filter(
        (d) =>
          d.status === 'downloading' ||
          d.status === 'queued' ||
          d.status === 'paused' ||
          d.status === 'error'
      );
    }
    return downloads;
  }, [downloads, filterTab]);

  if (!isOpen && !internalOfflineItem) return null;

  const handlePlay = (item: DownloadItem) => {
    if (onPlayOffline) {
      onPlayOffline(item);
      onClose();
    } else {
      setInternalOfflineItem(item);
    }
  };

  const handleClearFinished = async () => {
    const removable = downloads.filter((d) => d.status === 'completed' || d.status === 'error');
    for (const item of removable) {
      await cancelOrDeleteDownload(item.id);
    }
    setDownloads(getStoredDownloads());
  };

  // Visual quota reference (8 GB soft target bar)
  const softQuotaBytes = 8 * 1024 * 1024 * 1024;
  const storagePct = Math.min(100, Math.max(stats.totalBytes > 0 ? 4 : 0, Math.round((stats.totalBytes / softQuotaBytes) * 100)));

  return (
    <>
      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Downloads"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 sm:p-4 backdrop-blur-md"
        >
          <div className="kuro-liquid-sheet flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-[28px] border border-white/10">
            {/* Header matching Reference Row 3 Col 1 */}
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/[0.08] px-4 sm:px-6 py-4">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Back"
                  className="kuro-btn-glass flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <div className="min-w-0">
                  <h2 className="font-display truncate text-lg font-black text-slate-900 dark:text-white">
                    Downloads
                  </h2>
                  <p className="flex flex-wrap items-center gap-x-2 text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
                    <span>{stats.completedCount} offline ready</span>
                    {stats.activeCount > 0 && (
                      <span className="text-red-500 dark:text-red-400">· {stats.activeCount} active</span>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {stats.completedCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleClearFinished()}
                    aria-label="Clear completed downloads"
                    title="Clear completed downloads"
                    className="kuro-btn-glass flex h-10 w-10 items-center justify-center rounded-full text-slate-500 hover:text-red-500 dark:text-slate-300 dark:hover:text-red-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close download manager"
                  className="kuro-btn-glass flex h-10 w-10 items-center justify-center rounded-full"
                >
                  <X className="h-4.5 w-4.5" />
                </button>
              </div>
            </div>

            {/* Segmented Crimson Filter Tabs */}
            <div className="flex items-center gap-2 border-b border-slate-200/70 dark:border-white/[0.06] px-4 sm:px-6 py-3">
              {(
                [
                  { id: 'all', label: `All (${downloads.length})` },
                  { id: 'completed', label: `Ready (${stats.completedCount})` },
                  { id: 'active', label: `Active (${stats.activeCount})` },
                ] as const
              ).map((tab) => {
                const isActive = filterTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilterTab(tab.id)}
                    className={`flex-1 sm:flex-none rounded-full px-4 py-2 text-xs font-bold transition-all ${
                      isActive
                        ? 'kuro-crimson-cta text-white'
                        : 'kuro-glass-chip-dark hover:border-white/25'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Content list */}
            <div className="flex-1 space-y-3 overflow-y-auto p-4 sm:p-5">
              {filteredDownloads.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-14 text-center">
                  <div className="kuro-liquid-pill mb-3 flex h-14 w-14 items-center justify-center rounded-2xl text-slate-500 dark:text-slate-400">
                    <Download className="h-6 w-6" />
                  </div>
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    {downloads.length === 0 ? 'No Downloads Yet' : 'No Downloads in This Filter'}
                  </h3>
                  <p className="mt-1 max-w-xs text-xs text-slate-600 dark:text-slate-400">
                    Tap Download on any anime episode or video player control bar to save it for offline viewing.
                  </p>
                </div>
              ) : (
                filteredDownloads.map((item) => {
                  const isCompleted = item.status === 'completed';
                  const isDownloading = item.status === 'downloading';
                  const isQueued = item.status === 'queued';
                  const isError = item.status === 'error';
                  const isPaused = item.status === 'paused';
                  const isUnsupported = item.status === 'unsupported';

                  return (
                    <div
                      key={item.id}
                      className="kuro-card-glass-rim flex flex-col gap-3 rounded-[22px] p-3 sm:p-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-center gap-3.5 min-w-0 flex-1">
                        {/* Landscape thumbnail with centered Play button overlay */}
                        <div className="relative h-16 w-24 sm:h-[70px] sm:w-28 shrink-0 overflow-hidden rounded-2xl bg-slate-200 dark:bg-[#080910] ring-1 ring-slate-200 dark:ring-white/10">
                          {item.coverImage ? (
                            <img
                              src={item.coverImage}
                              alt={item.animeTitle}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-slate-500 dark:text-slate-400">
                              <Download className="h-5 w-5" />
                            </div>
                          )}
                          {isCompleted && (
                            <button
                              type="button"
                              onClick={() => handlePlay(item)}
                              aria-label={`Play ${item.animeTitle} EP ${item.episodeNumber} offline`}
                              className="absolute inset-0 flex items-center justify-center bg-black/35 transition-colors hover:bg-black/50"
                            >
                              <span className="flex h-9 w-9 items-center justify-center rounded-full border border-white/40 bg-black/60 text-white backdrop-blur-sm shadow-lg">
                                <Play className="h-4 w-4 fill-current translate-x-[1px]" />
                              </span>
                            </button>
                          )}
                        </div>

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="font-display truncate text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                              {item.animeTitle}
                            </h4>
                            <span className="shrink-0 font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                              {formatDownloadBytes(item.fileSize || item.downloadedBytes)}
                            </span>
                          </div>

                          <p className="truncate text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
                            EP {item.episodeNumber} · {item.audioMode.toUpperCase()} · {item.format.toUpperCase()}
                            {isDownloading && item.speedBytesPerSec > 0
                              ? ` · ${formatDownloadSpeed(item.speedBytesPerSec)}`
                              : ''}
                          </p>

                          {(isDownloading || isPaused || isQueued) && (
                            <div className="space-y-1 pt-0.5">
                              <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                                <span className="inline-flex items-center gap-1">
                                  {isQueued && <Clock className="h-3 w-3 text-amber-500" />}
                                  <span>
                                    {isQueued
                                      ? 'Queued'
                                      : isDownloading
                                        ? 'Downloading'
                                        : 'Paused'}{' '}
                                    ({item.progress}%)
                                  </span>
                                </span>
                                <span>
                                  {formatDownloadBytes(item.downloadedBytes)}
                                  {item.fileSize > 0
                                    ? ` / ${formatDownloadBytes(item.fileSize)}`
                                    : ''}
                                </span>
                              </div>
                              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                                <div
                                  className="h-full bg-gradient-to-r from-red-500 via-rose-500 to-purple-500 transition-all duration-300"
                                  style={{ width: `${Math.max(2, item.progress)}%` }}
                                />
                              </div>
                            </div>
                          )}

                          {isUnsupported && (
                            <p className="flex items-start gap-1 text-[11px] text-amber-700 dark:text-amber-300">
                              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                              <span className="line-clamp-1">
                                {item.errorMessage || 'Embed-only stream not supported offline.'}
                              </span>
                            </p>
                          )}

                          {isError && (
                            <p className="flex items-start gap-1 text-[11px] text-red-600 dark:text-red-400">
                              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                              <span className="line-clamp-1">
                                {item.errorMessage || 'Download failed'}
                              </span>
                            </p>
                          )}

                          {isCompleted && (
                            <p className="flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                              <CheckCircle2 className="h-3 w-3 shrink-0" />
                              <span>Offline ready</span>
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="flex items-center justify-end gap-2 shrink-0">
                        {isUnsupported && (
                          <span className="kuro-liquid-pill rounded-full border-amber-500/35 bg-amber-500/10 px-3 py-1.5 text-[11px] font-semibold text-amber-800 dark:text-amber-200">
                            Unsupported
                          </span>
                        )}
                        {(isDownloading || isQueued) && (
                          <button
                            type="button"
                            onClick={() => {
                              pauseDownload(item.id);
                              setDownloads(getStoredDownloads());
                            }}
                            className="kuro-btn-glass inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap"
                          >
                            <Pause className="h-3.5 w-3.5" />
                            <span>Pause</span>
                          </button>
                        )}

                        {isPaused && (
                          <button
                            type="button"
                            onClick={() => {
                              resumeDownload(item.id);
                              setDownloads(getStoredDownloads());
                            }}
                            className="kuro-crimson-cta inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold whitespace-nowrap"
                          >
                            <Play className="h-3.5 w-3.5" />
                            <span>Resume</span>
                          </button>
                        )}

                        {isError && (
                          <button
                            type="button"
                            onClick={() => {
                              void retryDownload(item.id).then(() =>
                                setDownloads(getStoredDownloads())
                              );
                            }}
                            className="kuro-crimson-cta inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold whitespace-nowrap"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            <span>Retry</span>
                          </button>
                        )}

                        {isCompleted && (
                          <button
                            type="button"
                            onClick={() => handlePlay(item)}
                            className="kuro-crimson-cta inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold whitespace-nowrap"
                          >
                            <Play className="h-3.5 w-3.5 fill-current" />
                            <span>Play</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            void cancelOrDeleteDownload(item.id).then(() =>
                              setDownloads(getStoredDownloads())
                            );
                          }}
                          aria-label={isCompleted ? 'Delete downloaded episode' : 'Cancel download'}
                          title={isCompleted ? 'Delete from device' : 'Cancel download'}
                          className="kuro-btn-glass flex h-10 w-10 items-center justify-center rounded-full text-rose-600 hover:text-rose-700 dark:text-rose-300 dark:hover:text-rose-200"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Bottom Storage Used Bar matching Reference Row 3 Col 1 */}
            <div className="border-t border-slate-200 dark:border-white/[0.08] bg-slate-50/70 dark:bg-black/60 px-4 sm:px-6 py-3.5">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                    <span className="inline-flex items-center gap-1.5">
                      <HardDrive className="h-3.5 w-3.5 text-purple-500" />
                      <span>Storage Used: {formatDownloadBytes(stats.totalBytes)}</span>
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {downloads.length} {downloads.length === 1 ? 'item' : 'items'}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-red-500 via-rose-500 to-purple-500 transition-all duration-300"
                      style={{ width: `${storagePct}%` }}
                    />
                  </div>
                </div>
                {stats.completedCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleClearFinished()}
                    aria-label="Clean up completed downloads"
                    title="Clean up completed downloads"
                    className="kuro-btn-glass flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-600 hover:text-red-500 dark:text-slate-300 dark:hover:text-red-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <OfflinePlayerModal
        item={internalOfflineItem}
        onClose={() => setInternalOfflineItem(null)}
      />
    </>
  );
};

