import { useCallback, useRef } from 'react';

interface VelocitySample {
  x: number;
  t: number;
}

/**
 * Enhances horizontal card rows that already use CSS `snap-x snap-mandatory`.
 * Projects where the row would stop based on release velocity:
 * - Soft flick advances 1 card.
 * - Hard flick advances multiple cards proportionally.
 * - Always settles squarely on the nearest card snap edge.
 * Works for touch flicks natively and adds velocity projection for pointer drags too.
 */
export function useCarouselMomentum<T extends HTMLElement = HTMLDivElement>() {
  const ref = useRef<T | null>(null);
  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startScrollLeft: number;
    samples: VelocitySample[];
  }>({
    active: false,
    pointerId: -1,
    startX: 0,
    startScrollLeft: 0,
    samples: [],
  });
  const animRafRef = useRef<number>(0);

  const stopAnim = useCallback(() => {
    if (animRafRef.current) {
      window.cancelAnimationFrame(animRafRef.current);
      animRafRef.current = 0;
    }
  }, []);

  const springToScrollLeft = useCallback(
    (el: T, target: number, initialVelocityPxPerMs: number) => {
      stopAnim();
      const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
      if (reduceMotion) {
        el.scrollLeft = target;
        return;
      }

      // Critically damped spring seeded with release velocity
      let x = el.scrollLeft;
      let v = initialVelocityPxPerMs * 1000; // px/s
      const stiffness = 190;
      const damping = 26;
      let last = performance.now();
      const prevSnap = el.style.scrollSnapType;
      el.style.scrollSnapType = 'none';

      const step = (now: number) => {
        const dt = Math.min(0.032, (now - last) / 1000);
        last = now;
        const disp = x - target;
        const acc = -stiffness * disp - damping * v;
        v += acc * dt;
        x += v * dt;
        el.scrollLeft = x;

        if (Math.abs(disp) < 0.75 && Math.abs(v) < 12) {
          el.scrollLeft = target;
          el.style.scrollSnapType = prevSnap;
          animRafRef.current = 0;
          return;
        }
        animRafRef.current = window.requestAnimationFrame(step);
      };

      animRafRef.current = window.requestAnimationFrame(step);
    },
    [stopAnim]
  );

  const getCardStride = (el: T): number => {
    const first = el.firstElementChild as HTMLElement | null;
    if (!first) return 220;
    const style = window.getComputedStyle(el);
    const gap = parseFloat(style.columnGap || style.gap || '14') || 14;
    return Math.max(80, first.getBoundingClientRect().width + gap);
  };

  const onPointerDown = useCallback(
    (e: React.PointerEvent<T>) => {
      // Let native touch momentum handle touch scrolling unless user cancels a spring
      if (e.pointerType === 'touch') {
        stopAnim();
        return;
      }
      if (e.button !== 0) return;
      const el = ref.current;
      if (!el) return;
      stopAnim();
      dragRef.current = {
        active: true,
        pointerId: e.pointerId,
        startX: e.clientX,
        startScrollLeft: el.scrollLeft,
        samples: [{ x: e.clientX, t: performance.now() }],
      };
    },
    [stopAnim]
  );

  const onPointerMove = useCallback((e: React.PointerEvent<T>) => {
    const d = dragRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;
    const el = ref.current;
    if (!el) return;
    const dx = e.clientX - d.startX;
    if (Math.abs(dx) > 4) {
      el.scrollLeft = d.startScrollLeft - dx;
    }
    const now = performance.now();
    d.samples.push({ x: e.clientX, t: now });
    if (d.samples.length > 6) d.samples.shift();
  }, []);

  const endDrag = useCallback(
    (e: React.PointerEvent<T>) => {
      const d = dragRef.current;
      if (!d.active || d.pointerId !== e.pointerId) return;
      d.active = false;
      const el = ref.current;
      if (!el) return;

      // Compute velocity in scroll px/ms
      const samples = d.samples;
      let vx = 0;
      if (samples.length >= 2) {
        const first = samples[0];
        const last = samples[samples.length - 1];
        const dt = Math.max(12, last.t - first.t);
        vx = (first.x - last.x) / dt; // inverted because dragging left scrolls right
      }

      const stride = getCardStride(el);
      const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
      // Exponential deceleration projection (~280 ms time constant)
      const projected = el.scrollLeft + vx * 280;
      const currentIdx = Math.round(el.scrollLeft / stride);
      let targetIdx = Math.round(projected / stride);

      // Ensure a deliberate gentle flick moves at least 1 card
      if (targetIdx === currentIdx && Math.abs(vx) > 0.25) {
        targetIdx = currentIdx + Math.sign(vx);
      }

      const clampedTarget = Math.max(0, Math.min(maxScroll, targetIdx * stride));
      springToScrollLeft(el, clampedTarget, vx);
    },
    [springToScrollLeft]
  );

  return {
    ref,
    momentumHandlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: endDrag,
      onPointerCancel: endDrag,
    },
  };
}
