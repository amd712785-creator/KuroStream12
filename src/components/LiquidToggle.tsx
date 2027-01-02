import React, { useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';

export interface LiquidToggleProps {
  checked: boolean;
  disabled?: boolean;
  label?: string;
  onChange: (next: boolean) => void;
  className?: string;
}

/**
 * Accessible liquid-squash toggle switch (Item #8):
 * - Supports both tap and horizontal thumb drag.
 * - While pressed or dragged, the knob lifts into a slightly taller drop and stretches
 *   in the direction of movement (capped at 30%), then settles in ~300 ms.
 * - Announces real `on` / `off` state via `role="switch"` and `aria-checked`.
 * - Respects reduced motion with a clean short fade/slide.
 */
export const LiquidToggle: React.FC<LiquidToggleProps> = ({
  checked,
  disabled = false,
  label,
  onChange,
  className = '',
}) => {
  const prefersReduced = useReducedMotion();
  const trackRef = useRef<HTMLButtonElement | null>(null);
  const pointerRef = useRef<{
    id: number;
    startX: number;
    moved: boolean;
    startChecked: boolean;
  } | null>(null);

  const [pressed, setPressed] = useState(false);
  const [dragProgress, setDragProgress] = useState<number | null>(null); // 0..1 while dragging
  const [stretchDir, setStretchDir] = useState<number>(0); // -1..1 velocity/drag direction

  const displayProgress = dragProgress !== null ? dragProgress : checked ? 1 : 0;
  const knobTravelPx = 20;
  const baseX = 4 + displayProgress * knobTravelPx;

  // Squash & stretch: widens gently during press/drag (max +30%) and stays slightly taller
  const isInteractive = pressed || dragProgress !== null;
  const scaleX = prefersReduced
    ? 1
    : isInteractive
      ? 1 + Math.min(0.3, 0.16 + Math.abs(stretchDir) * 0.14)
      : 1;
  const scaleY = prefersReduced ? 1 : isInteractive ? 1.06 : 1;

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    pointerRef.current = {
      id: e.pointerId,
      startX: e.clientX,
      moved: false,
      startChecked: checked,
    };
    setPressed(true);
    setStretchDir(checked ? -0.35 : 0.35);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const p = pointerRef.current;
    if (!p || p.id !== e.pointerId) return;
    const dx = e.clientX - p.startX;
    if (Math.abs(dx) > 3) p.moved = true;
    if (p.moved) {
      const startPos = p.startChecked ? 1 : 0;
      const nextProgress = Math.max(0, Math.min(1, startPos + dx / knobTravelPx));
      setDragProgress(nextProgress);
      setStretchDir(Math.max(-1, Math.min(1, dx / 18)));
    }
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLButtonElement>) => {
    const p = pointerRef.current;
    if (!p || p.id !== e.pointerId) return;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
    const wasMoved = p.moved;
    const finalProg = dragProgress;
    pointerRef.current = null;
    setPressed(false);
    setDragProgress(null);
    setStretchDir(0);

    if (disabled) return;
    if (wasMoved && finalProg !== null) {
      const nextVal = finalProg >= 0.5;
      if (nextVal !== checked) onChange(nextVal);
    } else {
      onChange(!checked);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      onChange(!checked);
    }
  };

  const isOnVisual = displayProgress >= 0.5;

  return (
    <button
      ref={trackRef}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onKeyDown={handleKeyDown}
      className={`relative mt-0.5 inline-flex h-7 w-12 shrink-0 touch-none select-none items-center rounded-full border transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 disabled:opacity-50 ${
        isOnVisual
          ? 'border-red-500/70 bg-red-600'
          : 'border-slate-300 bg-slate-200 dark:border-white/15 dark:bg-white/12'
      } ${className}`}
    >
      <motion.span
        aria-hidden="true"
        animate={{
          x: baseX,
          scaleX,
          scaleY,
        }}
        transition={
          prefersReduced
            ? { duration: 0.12 }
            : dragProgress !== null
              ? { type: 'spring', stiffness: 700, damping: 40, mass: 0.4 }
              : { type: 'spring', stiffness: 460, damping: 24, mass: 0.65 }
        }
        style={{
          originX: stretchDir >= 0 ? 0.25 : 0.75,
          originY: 0.5,
        }}
        className="pointer-events-none absolute left-0 inline-block h-5 w-5 rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,0.28)]"
      />
    </button>
  );
};
