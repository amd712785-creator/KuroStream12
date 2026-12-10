import React, { useEffect, useState } from 'react';
import { Loader2, Sparkles, Check, Play } from 'lucide-react';
import {
  DEFAULT_DYNAMIC_LOADING_CONFIG,
  LOADING_STYLE_DEFINITIONS,
  saveDynamicLoadingConfigInFirestore,
  subscribeDynamicLoadingConfig,
} from '@/src/services/dynamicLoadingService';
import { DynamicLoadingScreen } from '@/src/components/DynamicLoadingScreen';
import { useAuth } from '@/src/context/AuthContext';
import type { DynamicLoadingConfig, DynamicLoadingStyleId } from '@/src/types/anime';

export const AdminDynamicLoadingSection: React.FC = () => {
  const { user } = useAuth();
  const [config, setConfig] = useState<DynamicLoadingConfig>(DEFAULT_DYNAMIC_LOADING_CONFIG);
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [previewStyle, setPreviewStyle] = useState<DynamicLoadingStyleId | null>(null);

  useEffect(() => {
    const unsub = subscribeDynamicLoadingConfig((cfg) => {
      setConfig(cfg);
    });
    return unsub;
  }, []);

  const handleSave = async (patch: Partial<DynamicLoadingConfig>) => {
    setSaving(true);
    setErrorMsg(null);
    try {
      await saveDynamicLoadingConfigInFirestore(patch, user?.uid || 'admin');
      setSavedToast(true);
      window.setTimeout(() => setSavedToast(false), 2500);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save loading configuration.');
    } finally {
      setSaving(false);
    }
  };

  const toggleStyleEnabled = (styleId: DynamicLoadingStyleId) => {
    const currentList = config.enabledStyles;
    let nextList: DynamicLoadingStyleId[];
    if (currentList.includes(styleId)) {
      if (currentList.length <= 1) return; // keep at least 1
      nextList = currentList.filter((id) => id !== styleId);
    } else {
      nextList = [...currentList, styleId];
    }
    handleSave({ enabledStyles: nextList });
  };

  return (
    <div className="space-y-6">
      <div>
        <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white text-balance">Dynamic Loading Themes Management</h3>
        <p className="text-xs text-slate-600 dark:text-slate-400">
          Configure default loading themes, animation duration, and enabled styles across KuroStream.
        </p>
      </div>

      <div className="kuro-liquid-glass rounded-[28px] p-5 sm:p-6 space-y-6">
        {/* Global Enable Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">Global Dynamic Loading</h4>
            <p className="text-xs text-slate-600 dark:text-slate-400">Enable anime artwork-based loading themes globally.</p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave({ globalEnabled: !config.globalEnabled })}
            className={`min-h-[44px] shrink-0 whitespace-nowrap rounded-full px-5 py-2 text-xs font-semibold ${
              config.globalEnabled ? 'kuro-btn-active' : 'kuro-btn-glass'
            }`}
          >
            {config.globalEnabled ? 'Enabled' : 'Disabled'}
          </button>
        </div>

        {/* Default Theme Selector */}
        <div className="border-t border-slate-200 dark:border-white/[0.08] pt-5 space-y-3">
          <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">Default Loading Theme Style</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {LOADING_STYLE_DEFINITIONS.map((style) => {
              const isDefault = config.defaultStyle === style.id;
              const isEnabled = config.enabledStyles.includes(style.id);
              return (
                <div
                  key={style.id}
                  className={`kuro-card-glass-rim rounded-3xl p-4 space-y-3 transition-all ${
                    isDefault ? 'kuro-glow-border' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">{style.name}</span>
                    {isDefault ? (
                      <span className="kuro-liquid-pill rounded-full border-purple-400/40 bg-purple-500/20 px-2.5 py-0.5 text-[10px] font-bold text-purple-700 dark:text-purple-200 shrink-0">
                        Default
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => toggleStyleEnabled(style.id)}
                        className={`kuro-liquid-pill rounded-full px-2.5 py-0.5 text-[10px] font-semibold transition-colors shrink-0 ${
                          isEnabled
                            ? 'border-emerald-400/40 dark:border-emerald-400/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-200'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {isEnabled ? 'Active' : 'Disabled'}
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">{style.tagline}</p>
                  <div className="flex items-center justify-between gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => handleSave({ defaultStyle: style.id })}
                      disabled={!isEnabled || saving}
                      className="kuro-btn-glass min-h-[38px] shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold disabled:opacity-40"
                    >
                      {isDefault ? 'Current Default' : 'Set as Default'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewStyle(style.id)}
                      className="kuro-btn-glass inline-flex min-h-[38px] shrink-0 whitespace-nowrap items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-purple-700 dark:text-purple-200"
                    >
                      <Play className="h-3.5 w-3.5" />
                      <span>Preview</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Duration Slider */}
        <div className="border-t border-slate-200 dark:border-white/[0.08] pt-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">Animation Duration</h4>
              <p className="text-xs text-slate-600 dark:text-slate-400">Minimum loading screen display duration.</p>
            </div>
            <span className="kuro-liquid-pill rounded-full px-3 py-1 text-xs font-bold text-purple-700 dark:text-purple-300 tabular-nums">
              {config.durationMs}ms
            </span>
          </div>
          <input
            type="range"
            min={400}
            max={3000}
            step={100}
            value={config.durationMs}
            onChange={(e) => setConfig((prev) => ({ ...prev, durationMs: Number(e.target.value) }))}
            onMouseUp={(e) => handleSave({ durationMs: Number((e.target as HTMLInputElement).value) })}
            onTouchEnd={(e) => handleSave({ durationMs: Number((e.target as HTMLInputElement).value) })}
            className="w-full accent-purple-600 dark:accent-purple-500"
          />
        </div>

        {errorMsg && (
          <p className="rounded-2xl border border-rose-300 dark:border-rose-500/35 bg-rose-50 dark:bg-rose-950/30 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-200">
            {errorMsg}
          </p>
        )}

        {savedToast && (
          <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            Dynamic loading configuration saved and applied globally.
          </p>
        )}
      </div>

      {/* Preview Modal */}
      {previewStyle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
          <div className="kuro-liquid-sheet relative h-[480px] w-full max-w-lg overflow-hidden rounded-[28px]">
            <DynamicLoadingScreen
              mode="embedded"
              styleOverride={previewStyle}
              forceAnimated
              message="Live Theme Preview..."
              subMessage={LOADING_STYLE_DEFINITIONS.find((s) => s.id === previewStyle)?.name}
              progress={65}
            />
            <button
              type="button"
              onClick={() => setPreviewStyle(null)}
              className="kuro-btn-glass absolute top-4 right-4 z-40 min-h-[40px] shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-xs font-bold"
            >
              Close Preview
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
