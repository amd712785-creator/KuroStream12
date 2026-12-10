import React, { useEffect, useState } from 'react';
import { Check, Contrast, Moon, Palette, RotateCcw, Sun } from 'lucide-react';
import { useAuth } from '@/src/context/AuthContext';
import {
  applyTheme,
  applyThemeMode,
  DEFAULT_THEME_ID,
  DEFAULT_THEME_MODE,
  getStoredTheme,
  getStoredThemeMode,
  THEME_MODE_CHANGED_EVENT,
  THEMES,
} from '@/src/services/themeService';
import type { ThemeId, ThemeMode } from '@/src/types/anime';

interface ThemeModeSelectorProps {
  className?: string;
  compact?: boolean;
}

export const ThemeModeSelector: React.FC<ThemeModeSelectorProps> = ({
  className = '',
  compact = false,
}) => {
  const { preferences, updatePreferences } = useAuth();
  const [activeMode, setActiveMode] = useState<ThemeMode>(() => {
    return preferences.themeMode || getStoredThemeMode();
  });
  const [modeToast, setModeToast] = useState<string | null>(null);

  useEffect(() => {
    if (preferences.themeMode) {
      setActiveMode(preferences.themeMode);
    }
  }, [preferences.themeMode]);

  useEffect(() => {
    const onModeChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ mode?: ThemeMode }>).detail;
      if (detail?.mode) {
        setActiveMode(detail.mode);
      }
    };
    window.addEventListener(THEME_MODE_CHANGED_EVENT, onModeChanged);
    return () => window.removeEventListener(THEME_MODE_CHANGED_EVENT, onModeChanged);
  }, []);

  const handleSelectMode = async (mode: ThemeMode) => {
    setActiveMode(mode);
    applyThemeMode(mode);
    try {
      await updatePreferences({ themeMode: mode });
    } catch {
      // Theme mode is already persisted to localStorage via applyThemeMode
    }
    setModeToast(
      mode === 'dark' ? 'Dark Mode 🌙 applied across KuroStream' : 'Light Mode ☀️ applied across KuroStream'
    );
    window.setTimeout(() => setModeToast(null), 2400);
  };

  return (
    <div className={`space-y-4 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            {activeMode === 'dark' ? (
              <Moon className="h-4 w-4 text-violet-600 dark:text-purple-300" />
            ) : (
              <Sun className="h-4 w-4 text-amber-500 dark:text-amber-300" />
            )}
            <span>Theme Mode</span>
          </h3>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
            Switch instantly between AMOLED Dark Mode and crisp Pure White Light Mode
          </p>
        </div>

        <span className="kuro-liquid-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold text-violet-700 dark:text-purple-200">
          {activeMode === 'dark' ? '🌙 Dark Mode' : '☀️ Light Mode'}
        </span>
      </div>

      {modeToast && (
        <div className="flex items-center gap-2 rounded-full border border-emerald-500/35 bg-emerald-500/12 px-4 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 transition-all">
          <Check className="h-4 w-4 shrink-0" />
          <span>{modeToast}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {/* Dark Mode Card */}
        <button
          type="button"
          onClick={() => handleSelectMode('dark')}
          aria-pressed={activeMode === 'dark'}
          className={`group relative flex flex-col justify-between overflow-hidden rounded-3xl p-4 text-left transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
            activeMode === 'dark'
              ? 'border-2 border-violet-500 bg-[#05050a] shadow-[0_14px_34px_-10px_rgba(168,85,247,0.48)]'
              : 'border border-slate-200 dark:border-white/[0.12] bg-[#06070d] hover:border-violet-400/60 hover:-translate-y-0.5'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-violet-500/20 border border-violet-400/35 text-lg">
                🌙
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="font-display text-sm font-bold text-white">Dark Mode</h4>
                  <span className="rounded-full bg-purple-600/30 border border-purple-400/35 px-2 py-0.5 text-[10px] font-semibold text-purple-200">
                    Default
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  AMOLED black · White text · Purple accents
                </p>
              </div>
            </div>

            <span
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors ${
                activeMode === 'dark'
                  ? 'border-purple-300/60 bg-gradient-to-br from-purple-500 to-fuchsia-500 text-white shadow-md'
                  : 'border-white/20 bg-white/[0.06] text-transparent'
              }`}
            >
              <Check className="h-3.5 w-3.5" />
            </span>
          </div>

          {!compact && (
            <div className="mt-3.5 rounded-2xl border border-white/[0.09] bg-black p-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="h-6 w-6 rounded-lg bg-[#141624] border border-white/10" />
                  <div className="space-y-1">
                    <div className="h-2 w-20 rounded-full bg-white/90" />
                    <div className="h-1.5 w-14 rounded-full bg-slate-500" />
                  </div>
                </div>
                <span className="rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500 px-2.5 py-0.5 text-[10px] font-bold text-white">
                  AMOLED
                </span>
              </div>
            </div>
          )}
        </button>

        {/* Light Mode Card */}
        <button
          type="button"
          onClick={() => handleSelectMode('light')}
          aria-pressed={activeMode === 'light'}
          className={`group relative flex flex-col justify-between overflow-hidden rounded-3xl p-4 text-left transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
            activeMode === 'light'
              ? 'border-2 border-violet-600 bg-white shadow-[0_14px_34px_-10px_rgba(124,58,237,0.3)]'
              : 'border border-slate-200 dark:border-white/[0.12] bg-white hover:border-violet-400 hover:-translate-y-0.5'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-violet-100 border border-violet-200 text-lg">
                ☀️
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="font-display text-sm font-bold text-slate-900">Light Mode</h4>
                  <span className="rounded-full bg-violet-100 border border-violet-200 px-2 py-0.5 text-[10px] font-semibold text-violet-700">
                    Clean White
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-600">
                  Pure white · Light gray cards · Soft purple
                </p>
              </div>
            </div>

            <span
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors ${
                activeMode === 'light'
                  ? 'border-violet-400 bg-gradient-to-br from-violet-600 to-purple-600 text-white shadow-md'
                  : 'border-slate-300 bg-slate-100 text-transparent'
              }`}
            >
              <Check className="h-3.5 w-3.5" />
            </span>
          </div>

          {!compact && (
            <div className="mt-3.5 rounded-2xl border border-slate-200 bg-[#f4f5f9] p-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="h-6 w-6 rounded-lg bg-white border border-slate-200 shadow-xs" />
                  <div className="space-y-1">
                    <div className="h-2 w-20 rounded-full bg-slate-900" />
                    <div className="h-1.5 w-14 rounded-full bg-slate-400" />
                  </div>
                </div>
                <span className="rounded-full bg-gradient-to-r from-violet-600 to-purple-600 px-2.5 py-0.5 text-[10px] font-bold text-white">
                  Light
                </span>
              </div>
            </div>
          )}
        </button>
      </div>
    </div>
  );
};

interface ThemeSelectorProps {
  className?: string;
}

export const ThemeSelector: React.FC<ThemeSelectorProps> = ({ className = '' }) => {
  const { preferences, updatePreferences } = useAuth();
  const [activeTheme, setActiveTheme] = useState<ThemeId>(() => {
    return preferences.theme || getStoredTheme();
  });
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    if (preferences.theme) {
      setActiveTheme(preferences.theme);
    }
  }, [preferences.theme]);

  const handleSelectTheme = async (themeId: ThemeId) => {
    setActiveTheme(themeId);
    applyTheme(themeId);
    try {
      await updatePreferences({ theme: themeId });
    } catch {
      // Theme preference already persisted locally via applyTheme
    }
    const target = THEMES.find((t) => t.id === themeId);
    setToastMessage(`Accent theme updated to ${target?.name || themeId}`);
    window.setTimeout(() => setToastMessage(null), 2400);
  };

  const handleResetDefault = async () => {
    applyThemeMode(DEFAULT_THEME_MODE);
    setActiveTheme(DEFAULT_THEME_ID);
    applyTheme(DEFAULT_THEME_ID);
    try {
      await updatePreferences({ theme: DEFAULT_THEME_ID, themeMode: DEFAULT_THEME_MODE });
    } catch {
      // Fallback already persisted locally
    }
    setToastMessage('Reset to Default Dark Mode & Midnight Purple');
    window.setTimeout(() => setToastMessage(null), 2400);
  };

  return (
    <div className={`space-y-6 ${className}`}>
      <ThemeModeSelector />

      <div className="border-t border-slate-200 dark:border-white/[0.08] pt-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Palette className="h-4 w-4 text-violet-600 dark:text-purple-300" />
              <span>Accent Colors &amp; Dark Palettes</span>
            </h3>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              Personalize buttons, bottom navigation and luminous accent glows
            </p>
          </div>

          <button
            type="button"
            onClick={handleResetDefault}
            className="kuro-btn-glass inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Default</span>
          </button>
        </div>

        {toastMessage && (
          <div className="flex items-center gap-2 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-4 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 transition-all">
            <Check className="h-4 w-4 shrink-0" />
            <span>{toastMessage}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
          {THEMES.map((theme) => {
            const isSelected = activeTheme === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                onClick={() => handleSelectTheme(theme.id)}
                aria-pressed={isSelected}
                className={`group relative flex flex-col justify-between overflow-hidden rounded-3xl p-4 text-left transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 ${
                  isSelected
                    ? 'border-2 border-purple-400 shadow-xl'
                    : 'border border-slate-200 dark:border-white/10 hover:border-purple-400/60 hover:-translate-y-0.5'
                }`}
                style={{
                  backgroundColor: theme.bgDark,
                  boxShadow: isSelected ? `0 12px 30px -8px ${theme.glowColor}` : undefined,
                }}
              >
                {/* Top Row: Color Preview Swatches & Checkmark */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-5 w-5 rounded-full shadow-md"
                      style={{
                        background: `linear-gradient(135deg, ${theme.accentFrom}, ${theme.accentTo})`,
                        boxShadow: `0 0 10px ${theme.glowColor}`,
                      }}
                    />
                    <span
                      className="h-4 w-4 rounded-full border border-white/20"
                      style={{ backgroundColor: theme.surfaceDark }}
                    />
                    <span
                      className="h-3 w-3 rounded-full border border-white/10"
                      style={{ backgroundColor: theme.bgDark }}
                    />
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.08] px-2 py-0.5 text-[10px] font-mono text-slate-300 tabular-nums">
                      <Contrast className="h-2.5 w-2.5" />
                      <span>{theme.contrastRatio}</span>
                    </span>

                    {isSelected && (
                      <span
                        className="flex h-5 w-5 items-center justify-center rounded-full text-white"
                        style={{ backgroundColor: theme.previewColor }}
                      >
                        <Check className="h-3 w-3" />
                      </span>
                    )}
                  </div>
                </div>

                {/* Title & Description */}
                <div className="mt-3">
                  <div className="flex items-center gap-1.5">
                    <h4 className="text-sm font-bold text-white group-hover:text-slate-100">
                      {theme.name}
                    </h4>
                    {theme.id === DEFAULT_THEME_ID && (
                      <span className="rounded-full bg-purple-600/30 border border-purple-400/30 px-2 py-0.5 text-[9px] font-semibold text-purple-200">
                        Default
                      </span>
                    )}
                    {theme.id === 'amoled-black' && (
                      <span className="rounded-full bg-zinc-800 border border-zinc-700 px-2 py-0.5 text-[9px] font-semibold text-purple-300">
                        OLED
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] font-medium text-slate-400">
                    {theme.tagline}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400 line-clamp-2">
                    {theme.description}
                  </p>
                </div>

                {/* Bottom Mini Mockup Preview */}
                <div
                  className="mt-3 flex items-center justify-between rounded-2xl p-2 border border-white/[0.08]"
                  style={{ backgroundColor: theme.surfaceDark }}
                >
                  <div className="flex items-center gap-1.5">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: theme.previewColor }}
                    />
                    <span className="text-[10px] text-slate-300 font-medium">Nav Orb</span>
                  </div>
                  <div
                    className="rounded-full px-2.5 py-0.5 text-[10px] font-bold text-white shadow-sm"
                    style={{
                      background: `linear-gradient(135deg, ${theme.accentFrom}, ${theme.accentTo})`,
                    }}
                  >
                    Active
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
