import React, { useCallback, useEffect, useRef, useState } from 'react';

export interface HoldToConfirmButtonProps {
  label: string;
  holdingLabel?: string;
  confirmKeyboardLabel?: string;
  onConfirm: () => void | Promise<void>;
  disabled?: boolean;
  /** Hold duration in ms (default 1000 ms). */
  holdMs?: number;
  className?: string;
  fillClassName?: string;
  icon?: React.ReactNode;
}

/**
 * Hold-to-Confirm destructive action button (Item #9):
 * - Press and hold for 1 second to fill like liquid across the button.
 * - Letting go early smoothly drains back to 0% and does nothing.
 * - A quick tap never confirms.
 * - Prevents duplicate firing even if held twice while executing.
 * - Keyboard (`Enter`/`Space`) and screen-reader users get a normal two-step Confirm/Cancel control.
 */
export const HoldToConfirmButton: React.FC<HoldToConfirmButtonProps> = ({
  label,
  holdingLabel = 'Keep holding…',
  confirmKeyboardLabel = 'Confirm?',
  onConfirm,
  disabled = false,
  holdMs = 1000,
  className = '',
  fillClassName = 'bg-red-600/85',
  icon,
}) => {
  const [progress, setProgress] = useState(0);
  const [holding, setHolding] = useState(false);
  const [keyboardConfirmOpen, setKeyboardConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const rafRef = useRef<number>(0);
  const startRef = useRef<number>(0);
  const lockedRef = useRef(false);
  const activePointerRef = useRef<number | null>(null);

  const stopRaf = useCallback(() => {
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
  }, []);

  useEffect(() => () => stopRaf(), [stopRaf]);

  const executeOnce = useCallback(async () => {
    if (lockedRef.current || disabled) return;
    lockedRef.current = true;
    setBusy(true);
    setHolding(false);
    setKeyboardConfirmOpen(false);
    try {
      await onConfirm();
    } finally {
      setBusy(false);
      setProgress(0);
      // Small debounce lock so holding twice cannot double-submit
      window.setTimeout(() => {
        lockedRef.current = false;
      }, 450);
    }
  }, [onConfirm, disabled]);

  const drain = useCallback(
    (fromValue: number) => {
      stopRaf();
      const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
      if (reduceMotion || fromValue <= 0.01) {
        setProgress(0);
        return;
      }
      const start = performance.now();
      const drainMs = 260;
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / drainMs);
        const eased = 1 - Math.pow(1 - t, 3);
        const next = Math.max(0, fromValue * (1 - eased));
        setProgress(next);
        if (t < 1) {
          rafRef.current = window.requestAnimationFrame(tick);
        } else {
          rafRef.current = 0;
        }
      };
      rafRef.current = window.requestAnimationFrame(tick);
    },
    [stopRaf]
  );

  const startHold = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled || busy || lockedRef.current) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    activePointerRef.current = e.pointerId;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setHolding(true);
    setKeyboardConfirmOpen(false);
    stopRaf();
    startRef.current = performance.now();

    const tick = (now: number) => {
      if (activePointerRef.current === null) return;
      const pct = Math.min(1, (now - startRef.current) / holdMs);
      setProgress(pct);
      if (pct >= 1) {
        activePointerRef.current = null;
        void executeOnce();
        return;
      }
      rafRef.current = window.requestAnimationFrame(tick);
    };
    rafRef.current = window.requestAnimationFrame(tick);
  };

  const cancelHold = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (activePointerRef.current === null || activePointerRef.current !== e.pointerId) return;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
    activePointerRef.current = null;
    setHolding(false);
    const elapsedPct = Math.min(1, (performance.now() - startRef.current) / holdMs);
    if (elapsedPct < 1) {
      drain(elapsedPct);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled || busy) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setKeyboardConfirmOpen(true);
    }
  };

  if (keyboardConfirmOpen) {
    return (
      <div
        role="group"
        aria-label={`Confirm ${label}`}
        className="inline-flex items-center gap-2"
      >
        <button
          type="button"
          autoFocus
          disabled={disabled || busy}
          onClick={() => void executeOnce()}
          className="inline-flex min-h-[38px] items-center rounded-full bg-red-600 px-3.5 text-xs font-bold text-white hover:bg-red-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
        >
          {busy ? 'Working…' : confirmKeyboardLabel}
        </button>
        <button
          type="button"
          onClick={() => setKeyboardConfirmOpen(false)}
          className="inline-flex min-h-[38px] items-center rounded-full border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 dark:border-white/15 dark:bg-zinc-900 dark:text-slate-200"
        >
          Cancel
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      disabled={disabled || busy}
      onPointerDown={startHold}
      onPointerUp={cancelHold}
      onPointerCancel={cancelHold}
      onPointerLeave={cancelHold}
      onKeyDown={handleKeyDown}
      aria-label={`${label} (hold for 1 second, or press Enter for keyboard confirm)`}
      className={`relative inline-flex min-h-[40px] touch-none select-none items-center justify-center gap-1.5 overflow-hidden rounded-full border border-red-500/45 bg-red-500/12 px-4 py-2 text-xs font-bold text-red-700 dark:text-red-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 disabled:opacity-50 ${className}`}
    >
      {/* Liquid fill layer */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-y-0 left-0 ${fillClassName}`}
        style={{
          width: `${Math.round(progress * 1000) / 10}%`,
          transition: holding ? 'none' : 'opacity 150ms ease',
        }}
      />
      <span
        className={`relative z-10 inline-flex items-center gap-1.5 ${
          progress > 0.45 ? 'text-white' : ''
        }`}
      >
        {icon}
        <span>{busy ? 'Working…' : holding ? holdingLabel : label}</span>
      </span>
    </button>
  );
};
