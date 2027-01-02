import { useEffect, type RefObject } from 'react';

interface UseSpecularTrackingOptions {
  /** Whether tracking is enabled. Automatically pauses when tab is hidden or reduced motion is active. */
  enabled?: boolean;
  /** Minimum angle in degrees (default 105 = top-left bias). */
  minAngle?: number;
  /** Maximum angle in degrees (default 165 = top-right bias). */
  maxAngle?: number;
}

/**
 * Gently shifts `--lg-edge-angle` on a glass surface in response to pointer movement (desktop)
 * or scroll position (touch devices without requesting iOS motion permission on open).
 * - Smoothly damped with rAF lerp, zero React re-renders per frame.
 * - Immediately stops work when `document.visibilityState === 'hidden'`.
 * - Respects `prefers-reduced-motion: reduce`.
 */
export function useSpecularTracking(
  ref: RefObject<HTMLElement | null>,
  options: UseSpecularTrackingOptions = {}
): void {
  const { enabled = true, minAngle = 105, maxAngle = 165 } = options;

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;
    const el = ref.current;
    if (!el) return;

    const motionMq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (motionMq?.matches) return;

    let currentAngle = 135;
    let targetAngle = 135;
    let raf = 0;
    let active = document.visibilityState === 'visible';
    let hasPointer = false;

    const commit = () => {
      raf = 0;
      if (!active) return;
      const diff = targetAngle - currentAngle;
      if (Math.abs(diff) < 0.08) {
        currentAngle = targetAngle;
        el.style.setProperty('--lg-edge-angle', `${currentAngle.toFixed(1)}deg`);
        return;
      }
      currentAngle += diff * 0.14;
      el.style.setProperty('--lg-edge-angle', `${currentAngle.toFixed(1)}deg`);
      raf = window.requestAnimationFrame(commit);
    };

    const schedule = () => {
      if (!active || raf !== 0) return;
      raf = window.requestAnimationFrame(commit);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!active || e.pointerType === 'touch') return;
      hasPointer = true;
      const w = window.innerWidth || 1;
      const norm = Math.max(0, Math.min(1, e.clientX / w));
      targetAngle = minAngle + norm * (maxAngle - minAngle);
      schedule();
    };

    const onScroll = () => {
      if (!active || hasPointer) return;
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const wave = (Math.sin((window.scrollY / Math.min(maxScroll, 1400)) * Math.PI * 2) + 1) / 2;
      targetAngle = minAngle + wave * (maxAngle - minAngle);
      schedule();
    };

    const onVisibilityChange = () => {
      active = document.visibilityState === 'visible';
      if (!active && raf !== 0) {
        window.cancelAnimationFrame(raf);
        raf = 0;
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      if (raf !== 0) window.cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [ref, enabled, minAngle, maxAngle]);
}

/**
 * Optional tap-triggered permission helper for iOS 13+ browsers that require an explicit
 * user gesture before reading DeviceOrientation. Never call this on page open!
 */
export async function requestTiltPermissionOnTap(): Promise<'granted' | 'denied' | 'unsupported'> {
  if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
    return 'unsupported';
  }
  const ctor = window.DeviceOrientationEvent as unknown as {
    requestPermission?: () => Promise<'granted' | 'denied'>;
  };
  if (typeof ctor.requestPermission === 'function') {
    try {
      return await ctor.requestPermission();
    } catch {
      return 'denied';
    }
  }
  return 'granted';
}
