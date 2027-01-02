import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Info, Play, Sparkles } from 'lucide-react';
import brightPhoto from '@/src/assets/images/glass_lab_bright_1798893089641.jpg';
import { ASSETS } from '@/src/config/env';
import {
  LiquidGlass,
  supportsBackdropSvgFilter,
  type LiquidGlassTint,
} from '@/src/components/LiquidGlass';

function relativeLuminance(r: number, g: number, b: number): number {
  const chan = [r, g, b].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * chan[0] + 0.7152 * chan[1] + 0.0722 * chan[2];
}

function contrastRatio(rgbA: [number, number, number], rgbB: [number, number, number]): number {
  const l1 = relativeLuminance(rgbA[0], rgbA[1], rgbA[2]);
  const l2 = relativeLuminance(rgbB[0], rgbB[1], rgbB[2]);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

function blendOver(
  fg: [number, number, number, number],
  bg: [number, number, number]
): [number, number, number] {
  const a = fg[3];
  return [
    Math.round(fg[0] * a + bg[0] * (1 - a)),
    Math.round(fg[1] * a + bg[1] * (1 - a)),
    Math.round(fg[2] * a + bg[2] * (1 - a)),
  ];
}

const TINT_PRESETS: Array<{ id: LiquidGlassTint; label: string }> = [
  { id: 'dark', label: 'Dark Tint' },
  { id: 'light', label: 'Light Tint' },
  { id: 'crimson', label: 'Crimson Tint' },
  { id: 'clear', label: 'Clear' },
];

export const GlassLabPage: React.FC = () => {
  const [blur, setBlur] = useState(18);
  const [edge, setEdge] = useState(0.8);
  const [bend, setBend] = useState(0.7);
  const [tintPreset, setTintPreset] = useState<LiquidGlassTint>('dark');
  const [forceSolid, setForceSolid] = useState(false);
  const [forceNoBend, setForceNoBend] = useState(false);
  const [reduceMotionPreview, setReduceMotionPreview] = useState(false);

  const svgSupported = useMemo(() => supportsBackdropSvgFilter(), []);

  // Worst-case blended contrast estimate for bright white (248,250,252) & deep black (8,10,16) backdrops
  const contrastSummary = useMemo(() => {
    const isLightCard = tintPreset === 'light';
    const textRgb: [number, number, number] = isLightCard ? [15, 23, 42] : [255, 255, 255];
    const overlayRgba: [number, number, number, number] = forceSolid
      ? isLightCard
        ? [248, 250, 252, 1]
        : tintPreset === 'crimson'
          ? [40, 12, 18, 1]
          : [14, 15, 22, 1]
      : tintPreset === 'light'
        ? [255, 255, 255, 0.78]
        : tintPreset === 'crimson'
          ? [44, 10, 18, 0.72]
          : tintPreset === 'clear'
            ? [14, 15, 22, 0.24]
            : [10, 11, 18, 0.72];

    const overBright = contrastRatio(textRgb, blendOver(overlayRgba, [248, 250, 252]));
    const overDark = contrastRatio(textRgb, blendOver(overlayRgba, [8, 10, 16]));
    return {
      isLightCard,
      overBright: overBright.toFixed(1),
      overDark: overDark.toFixed(1),
      brightPass: overBright >= 4.5,
      darkPass: overDark >= 4.5,
    };
  }, [tintPreset, forceSolid]);

  const cardTextClass = contrastSummary.isLightCard ? 'text-slate-900' : 'text-white';
  const cardSubClass = contrastSummary.isLightCard ? 'text-slate-700' : 'text-slate-200';
  const chipBgClass = contrastSummary.isLightCard
    ? 'bg-slate-900/10 text-slate-900'
    : 'bg-white/15 text-white';

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/80 pb-4 dark:border-white/10">
        <div className="flex items-center gap-3">
          <Link
            to="/"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-300/70 bg-white text-slate-900 dark:border-white/15 dark:bg-zinc-900 dark:text-white"
            aria-label="Back to Home"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
              Liquid Glass Component Preview
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Isolated test surface · Zero live database calls · Detected engine:{' '}
              <span className="font-semibold text-slate-900 dark:text-white">
                {svgSupported && !forceNoBend && !forceSolid
                  ? 'Chromium SVG feDisplacementMap bend + blur'
                  : forceSolid
                    ? 'Solid surface (reduced transparency)'
                    : 'Blur + tint fallback (Safari / Firefox / older WebView)'}
              </span>
            </p>
          </div>
        </div>
      </div>

      {/* Controls (kept crisp & solid — NOT glass) */}
      <section className="rounded-3xl border border-slate-200 bg-slate-50 p-4 sm:p-5 dark:border-white/10 dark:bg-zinc-950 space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <label className="space-y-1.5 text-xs">
            <div className="flex justify-between font-semibold text-slate-700 dark:text-slate-200">
              <span>Blur</span>
              <span className="font-mono tabular-nums">{blur}px</span>
            </div>
            <input
              type="range"
              min={0}
              max={32}
              value={blur}
              onChange={(e) => setBlur(Number(e.target.value))}
              className="w-full accent-red-600"
            />
          </label>
          <label className="space-y-1.5 text-xs">
            <div className="flex justify-between font-semibold text-slate-700 dark:text-slate-200">
              <span>Specular Edge</span>
              <span className="font-mono tabular-nums">{Math.round(edge * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(edge * 100)}
              onChange={(e) => setEdge(Number(e.target.value) / 100)}
              className="w-full accent-red-600"
            />
          </label>
          <label className="space-y-1.5 text-xs">
            <div className="flex justify-between font-semibold text-slate-700 dark:text-slate-200">
              <span>Rim Bend (18px bezel)</span>
              <span className="font-mono tabular-nums">{Math.round(bend * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(bend * 100)}
              onChange={(e) => setBend(Number(e.target.value) / 100)}
              className="w-full accent-red-600"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap gap-2">
            {TINT_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setTintPreset(p.id)}
                className={`min-h-[36px] rounded-full border px-3.5 text-xs font-bold transition-colors ${
                  tintPreset === p.id
                    ? 'border-red-500 bg-red-600 text-white'
                    : 'border-slate-300 bg-white text-slate-700 dark:border-white/15 dark:bg-zinc-900 dark:text-slate-200'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-2 text-xs">
            <button
              type="button"
              onClick={() => setForceNoBend((v) => !v)}
              className={`min-h-[36px] rounded-full border px-3 font-semibold ${
                forceNoBend
                  ? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  : 'border-slate-300 bg-white text-slate-700 dark:border-white/15 dark:bg-zinc-900 dark:text-slate-200'
              }`}
            >
              {forceNoBend ? 'Safari/Firefox Fallback: ON' : 'Simulate No-Bend Fallback'}
            </button>
            <button
              type="button"
              onClick={() => setForceSolid((v) => !v)}
              className={`min-h-[36px] rounded-full border px-3 font-semibold ${
                forceSolid
                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'border-slate-300 bg-white text-slate-700 dark:border-white/15 dark:bg-zinc-900 dark:text-slate-200'
              }`}
            >
              {forceSolid ? 'Reduced Transparency: ON' : 'Test Reduced Transparency'}
            </button>
            <button
              type="button"
              onClick={() => setReduceMotionPreview((v) => !v)}
              className={`min-h-[36px] rounded-full border px-3 font-semibold ${
                reduceMotionPreview
                  ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                  : 'border-slate-300 bg-white text-slate-700 dark:border-white/15 dark:bg-zinc-900 dark:text-slate-200'
              }`}
            >
              {reduceMotionPreview ? 'Reduced Motion: ON' : 'Test Reduced Motion'}
            </button>
          </div>
        </div>

        {/* Live Contrast Estimate */}
        <div className="flex flex-wrap items-center gap-4 border-t border-slate-200 pt-3 text-xs dark:border-white/10">
          <span
            className={`inline-flex items-center gap-1.5 font-semibold ${
              contrastSummary.brightPass
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-red-600 dark:text-red-400'
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            Worst-case over bright photo: {contrastSummary.overBright}:1{' '}
            {contrastSummary.brightPass ? '(PASS ≥4.5:1)' : '(FAIL — add tint)'}
          </span>
          <span
            className={`inline-flex items-center gap-1.5 font-semibold ${
              contrastSummary.darkPass
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-red-600 dark:text-red-400'
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            Worst-case over dark photo: {contrastSummary.overDark}:1{' '}
            {contrastSummary.darkPass ? '(PASS ≥4.5:1)' : '(FAIL — add tint)'}
          </span>
        </div>
      </section>

      {/* Three Required Background Tests: Bright Photo, Dark Photo, Plain White */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* 1. Bright Photo */}
        <div className="space-y-2">
          <p className="px-1 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
            1. Bright Photo (High-Key Daylight)
          </p>
          <div className="relative h-[300px] overflow-hidden rounded-3xl border border-slate-200 dark:border-white/10">
            <img
              src={brightPhoto}
              alt="Bright sunlit coastal terrace background for glass test"
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 flex items-center justify-center p-5">
              <LiquidGlass
                blur={blur}
                tint={tintPreset}
                edge={edge}
                bend={bend}
                forceSolid={forceSolid}
                forceNoBend={forceNoBend}
                radius={24}
                className={`w-full p-5 ${reduceMotionPreview ? '!transition-opacity !duration-150' : ''}`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${chipBgClass}`}
                  >
                    <Sparkles className="h-3 w-3" />
                    CINEFLIX
                  </span>
                  <span className={`font-mono text-[11px] tabular-nums ${cardSubClass}`}>
                    {forceSolid ? 'SOLID' : svgSupported && !forceNoBend ? 'BEND' : 'BLUR'}
                  </span>
                </div>
                <h2 className={`mt-3 font-display text-lg font-extrabold ${cardTextClass}`}>
                  Floating Action Bar
                </h2>
                <p className={`mt-1 text-xs leading-relaxed ${cardSubClass}`}>
                  Center stays razor sharp while the outer 18px rim bends sunlit clouds and edges.
                </p>
                <div className="mt-4 flex items-center gap-2">
                  <button
                    type="button"
                    className="kuro-crimson-cta inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-4 text-xs font-bold"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    Watch
                  </button>
                  <button
                    type="button"
                    className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold ${chipBgClass}`}
                  >
                    <Info className="h-3.5 w-3.5" />
                    Details
                  </button>
                </div>
              </LiquidGlass>
            </div>
          </div>
        </div>

        {/* 2. Dark Photo */}
        <div className="space-y-2">
          <p className="px-1 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
            2. Dark Photo (Cinema Artwork)
          </p>
          <div className="relative h-[300px] overflow-hidden rounded-3xl border border-slate-200 dark:border-white/10">
            <img
              src={ASSETS.heroFallback}
              alt="Dark cinematic artwork background for glass test"
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 flex items-center justify-center p-5">
              <LiquidGlass
                blur={blur}
                tint={tintPreset}
                edge={edge}
                bend={bend}
                forceSolid={forceSolid}
                forceNoBend={forceNoBend}
                radius={24}
                className={`w-full p-5 ${reduceMotionPreview ? '!transition-opacity !duration-150' : ''}`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${chipBgClass}`}
                  >
                    <Sparkles className="h-3 w-3" />
                    CINEFLIX
                  </span>
                  <span className={`font-mono text-[11px] tabular-nums ${cardSubClass}`}>
                    {forceSolid ? 'SOLID' : svgSupported && !forceNoBend ? 'BEND' : 'BLUR'}
                  </span>
                </div>
                <h2 className={`mt-3 font-display text-lg font-extrabold ${cardTextClass}`}>
                  Floating Action Bar
                </h2>
                <p className={`mt-1 text-xs leading-relaxed ${cardSubClass}`}>
                  Top-left 1px light edge stays crisp over dark frames without muddying contrast.
                </p>
                <div className="mt-4 flex items-center gap-2">
                  <button
                    type="button"
                    className="kuro-crimson-cta inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-4 text-xs font-bold"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    Watch
                  </button>
                  <button
                    type="button"
                    className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold ${chipBgClass}`}
                  >
                    <Info className="h-3.5 w-3.5" />
                    Details
                  </button>
                </div>
              </LiquidGlass>
            </div>
          </div>
        </div>

        {/* 3. Plain White (Rule: nothing to bend, use crisp solid surface instead!) */}
        <div className="space-y-2">
          <p className="px-1 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
            3. Plain White (Use Solid, Not Glass)
          </p>
          <div className="relative flex h-[300px] items-center justify-center rounded-3xl border border-slate-300 bg-white p-5">
            <div className="w-full rounded-3xl border border-slate-200 bg-white p-5 shadow-[0_10px_28px_-14px_rgba(15,23,42,0.18)]">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-800">
                  <Sparkles className="h-3 w-3 text-red-600" />
                  CINEFLIX
                </span>
                <span className="font-mono text-[11px] font-semibold text-slate-500">
                  SOLID RULE
                </span>
              </div>
              <h2 className="mt-3 font-display text-lg font-extrabold text-slate-900">
                No Glass Over White
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Over a plain white background there is nothing behind the surface to bend or blur.
                Keep it crisp solid white with a clean 1px border and soft shadow.
              </p>
              <div className="mt-4 flex items-center gap-2">
                <button
                  type="button"
                  className="kuro-crimson-cta inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-4 text-xs font-bold"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  Watch
                </button>
                <button
                  type="button"
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3.5 text-xs font-semibold text-slate-800"
                >
                  <Info className="h-3.5 w-3.5" />
                  Details
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Note about next steps */}
      <p className="text-center text-xs text-slate-500 dark:text-slate-400">
        Try the <strong>Clear</strong> tint above to watch worst-case contrast drop below 4.5:1 over
        bright highlights—that is why CINEFLIX defaults to tinted glass before blur.
      </p>
    </div>
  );
};
