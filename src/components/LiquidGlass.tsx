import React, { useEffect, useId, useMemo, useRef, useState } from 'react';

export type LiquidGlassTint = 'auto' | 'dark' | 'light' | 'crimson' | 'clear';

export interface LiquidGlassProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Backdrop blur radius in pixels (never animated for 60fps safety). */
  blur?: number;
  /** Readability tint preset or custom CSS rgba() color. Tint is applied before blur. */
  tint?: LiquidGlassTint | string;
  /** Strength of the 1px directional specular light edge (0 = off, 1 = crisp top-left highlight). */
  edge?: number;
  /** Edge refraction strength (0 = off, 1 = full rim bend). Uses SVG feDisplacementMap only on Chromium. */
  bend?: number;
  /** Bezel thickness in px where bending occurs (middle stays at 0 bend). Defaults to 18px. */
  bezel?: number;
  /** Force plain solid fallback (e.g. for testing reduced transparency). */
  forceSolid?: boolean;
  /** Force blur-only fallback (e.g. to preview Safari/Firefox output in Chromium). */
  forceNoBend?: boolean;
  /** Light/dark surface polarity used for safe text contrast when tint='auto'. */
  polarity?: 'auto' | 'dark' | 'light';
  /** Corner radius in px used by the displacement map geometry (default 24). */
  radius?: number;
  /** Override specular light angle in degrees (default 135 = bright top-left). */
  lightAngleDeg?: number;
  as?: 'div' | 'section' | 'nav' | 'header' | 'aside' | 'button';
  ref?: React.Ref<HTMLElement>;
}

const mapCache = new Map<string, string>();
let cachedSvgBackdropSupport: boolean | null = null;

/**
 * Checks whether the current browser reliably supports SVG filters inside CSS `backdrop-filter`.
 * Chromium (Chrome, Edge, Arc, Brave, Android System WebView >= modern) supports it.
 * Safari (WebKit) and Firefox (Gecko) have missing or incomplete support, so they get blur + tint.
 */
export function supportsBackdropSvgFilter(): boolean {
  if (cachedSvgBackdropSupport !== null) return cachedSvgBackdropSupport;
  if (typeof window === 'undefined' || typeof CSS === 'undefined' || !CSS.supports) {
    return false;
  }
  const cssSaysYes = CSS.supports('backdrop-filter', 'url("#cineflix-lg-probe")');
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isFirefox = /Firefox\//i.test(ua);
  const isSafariOnly =
    /Safari\//i.test(ua) && !/(Chrome|Chromium|Edg|OPR|CriOS|Brave)\//i.test(ua);
  cachedSvgBackdropSupport = cssSaysYes && !isFirefox && !isSafariOnly;
  return cachedSvgBackdropSupport;
}

/**
 * Generates a rounded-rectangle edge displacement map as a PNG data URI.
 * - Outer `bezel` px (15–20px default) encodes outward surface normals in R (X) and G (Y)
 *   so feDisplacementMap pulls pixels radially toward the center like a convex glass lip.
 * - The interior center region is exact neutral (128, 128, 0) → zero distortion over text.
 */
function buildEdgeDisplacementMap(
  width: number,
  height: number,
  radius: number,
  bezel: number
): string {
  const w = Math.max(48, Math.min(512, Math.round(width)));
  const h = Math.max(32, Math.min(512, Math.round(height)));
  const r = Math.max(0, Math.min(Math.round(radius), Math.floor(Math.min(w, h) / 2)));
  const b = Math.max(8, Math.min(28, Math.round(bezel), Math.floor(Math.min(w, h) / 2)));
  const key = `${w}x${h}_r${r}_b${b}`;
  const existing = mapCache.get(key);
  if (existing) return existing;

  if (typeof document === 'undefined') return '';
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const img = ctx.createImageData(w, h);
  const data = img.data;
  const halfW = w / 2;
  const halfH = h / 2;
  const innerHalfW = Math.max(0, halfW - r);
  const innerHalfH = Math.max(0, halfH - r);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // Signed distance to rounded rectangle boundary (negative inside)
      const px = x + 0.5 - halfW;
      const py = y + 0.5 - halfH;
      const ax = Math.abs(px);
      const ay = Math.abs(py);
      const qx = ax - innerHalfW;
      const qy = ay - innerHalfH;
      const ox = Math.max(qx, 0);
      const oy = Math.max(qy, 0);
      const outside = Math.hypot(ox, oy);
      const inside = Math.min(Math.max(qx, qy), 0);
      const sdf = outside + inside - r; // <= 0 inside shape

      let rv = 128;
      let gv = 128;

      if (sdf <= 0 && sdf > -b) {
        // Compute inward surface normal from rounded rect SDF
        let nx = 0;
        let ny = 0;
        if (ox > 0 || oy > 0) {
          const len = Math.hypot(ox, oy) || 1;
          nx = (ox / len) * (px < 0 ? -1 : 1);
          ny = (oy / len) * (py < 0 ? -1 : 1);
        } else if (qx > qy) {
          nx = px < 0 ? -1 : 1;
        } else {
          ny = py < 0 ? -1 : 1;
        }

        // Smooth convex bezel profile: strongest right at the outer edge, strictly 0 at bezel end
        const t = 1 + sdf / b; // 1 at outer edge, 0 at interior boundary
        const strength = t * t * (3 - 2 * t); // smoothstep
        rv = Math.round(128 + nx * strength * 127);
        gv = Math.round(128 + ny * strength * 127);
      }

      const idx = (y * w + x) * 4;
      data[idx] = Math.max(0, Math.min(255, rv));
      data[idx + 1] = Math.max(0, Math.min(255, gv));
      data[idx + 2] = 128;
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const uri = canvas.toDataURL('image/png');
  if (mapCache.size > 24) {
    const oldest = mapCache.keys().next().value;
    if (oldest) mapCache.delete(oldest);
  }
  mapCache.set(key, uri);
  return uri;
}

function resolveTintBackground(
  tint: LiquidGlassTint | string,
  polarity: 'auto' | 'dark' | 'light',
  reducedTransparency: boolean
): { bg: string; isLightSurface: boolean } {
  const docIsLight =
    typeof document !== 'undefined' && document.documentElement.classList.contains('light');
  const effectiveLight = polarity === 'light' || (polarity === 'auto' && docIsLight);

  if (reducedTransparency) {
    if (tint === 'light' || (tint === 'auto' && effectiveLight)) {
      return { bg: 'rgb(248, 250, 252)', isLightSurface: true };
    }
    if (tint === 'crimson') {
      return { bg: 'rgb(40, 12, 18)', isLightSurface: false };
    }
    return { bg: 'rgb(14, 15, 22)', isLightSurface: false };
  }

  switch (tint) {
    case 'dark':
      return { bg: 'rgba(10, 11, 18, 0.72)', isLightSurface: false };
    case 'light':
      return { bg: 'rgba(255, 255, 255, 0.78)', isLightSurface: true };
    case 'crimson':
      return { bg: 'rgba(44, 10, 18, 0.72)', isLightSurface: false };
    case 'clear':
      return {
        bg: effectiveLight ? 'rgba(255, 255, 255, 0.24)' : 'rgba(14, 15, 22, 0.24)',
        isLightSurface: effectiveLight,
      };
    case 'auto':
      return effectiveLight
        ? { bg: 'rgba(255, 255, 255, 0.78)', isLightSurface: true }
        : { bg: 'rgba(10, 11, 18, 0.72)', isLightSurface: false };
    default:
      return { bg: tint, isLightSurface: effectiveLight };
  }
}

export const LiquidGlass: React.FC<LiquidGlassProps> = ({
  blur = 18,
  tint = 'auto',
  edge = 0.75,
  bend = 0.65,
  bezel = 18,
  forceSolid = false,
  forceNoBend = false,
  polarity = 'auto',
  radius = 24,
  lightAngleDeg = 135,
  as = 'div',
  className = '',
  style,
  children,
  ref: externalRef,
  ...rest
}) => {
  const rawId = useId();
  const filterId = useMemo(() => `lg-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`, [rawId]);
  const rootRef = useRef<HTMLElement | null>(null);

  const setMergedRef = React.useCallback(
    (node: HTMLElement | null) => {
      rootRef.current = node;
      if (typeof externalRef === 'function') {
        externalRef(node);
      } else if (externalRef && typeof externalRef === 'object') {
        (externalRef as React.MutableRefObject<HTMLElement | null>).current = node;
      }
    },
    [externalRef]
  );

  const [size, setSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [prefersSolid, setPrefersSolid] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-transparency: reduce)');
    const sync = () => setPrefersSolid(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  const canSvgBend = !forceSolid && !forceNoBend && !prefersSolid && bend > 0 && supportsBackdropSvgFilter();

  useEffect(() => {
    if (!canSvgBend) return;
    const el = rootRef.current;
    if (!el) return;

    let raf = 0;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSize((prev) =>
          Math.abs(prev.w - rect.width) > 4 || Math.abs(prev.h - rect.height) > 4
            ? { w: Math.round(rect.width), h: Math.round(rect.height) }
            : prev
        );
      }
    };

    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => {
        if (raf) cancelAnimationFrame(raf);
        raf = requestAnimationFrame(measure);
      });
      ro.observe(el);
      return () => {
        if (raf) cancelAnimationFrame(raf);
        ro.disconnect();
      };
    }
    return undefined;
  }, [canSvgBend]);

  const mapUri = useMemo(() => {
    if (!canSvgBend || size.w === 0 || size.h === 0) return '';
    return buildEdgeDisplacementMap(size.w, size.h, radius, bezel);
  }, [canSvgBend, size.w, size.h, radius, bezel]);

  const reducedTransparency = forceSolid || prefersSolid;
  const { bg, isLightSurface } = resolveTintBackground(tint, polarity, reducedTransparency);

  const clampedBlur = Math.max(0, Math.min(40, blur));
  const clampedEdge = Math.max(0, Math.min(1, edge));
  const clampedBend = Math.max(0, Math.min(1, bend));
  const scaleBase = Math.round(clampedBend * 22);
  const scaleR = Math.round(scaleBase * 1.18);
  const scaleG = scaleBase;
  const scaleB = Math.round(scaleBase * 0.82);

  const backdropValue = reducedTransparency
    ? 'none'
    : canSvgBend && mapUri
      ? `url(#${filterId}) blur(${clampedBlur}px) saturate(165%)`
      : `blur(${clampedBlur}px) saturate(160%)`;

  const edgeAlphaTop = isLightSurface
    ? (0.95 * clampedEdge).toFixed(3)
    : (0.48 * clampedEdge).toFixed(3);
  const edgeAlphaBottom = isLightSurface
    ? (0.14 * clampedEdge).toFixed(3)
    : (0.08 * clampedEdge).toFixed(3);

  const composedStyle: React.CSSProperties = {
    borderRadius: `${radius}px`,
    backgroundColor: bg,
    backdropFilter: backdropValue,
    WebkitBackdropFilter: backdropValue,
    ['--lg-edge-angle' as string]: `${lightAngleDeg}deg`,
    ['--lg-edge-top' as string]: isLightSurface
      ? `rgba(255, 255, 255, ${edgeAlphaTop})`
      : `rgba(255, 255, 255, ${edgeAlphaTop})`,
    ['--lg-edge-mid' as string]: isLightSurface
      ? `rgba(15, 23, 42, ${(0.08 * clampedEdge).toFixed(3)})`
      : `rgba(255, 255, 255, ${(0.08 * clampedEdge).toFixed(3)})`,
    ['--lg-edge-bottom' as string]: isLightSurface
      ? `rgba(15, 23, 42, ${edgeAlphaBottom})`
      : `rgba(255, 255, 255, ${edgeAlphaBottom})`,
    ...style,
  };

  const Component = as as React.ElementType;

  return (
    <Component
      ref={setMergedRef}
      data-liquid-glass={reducedTransparency ? 'solid' : canSvgBend && mapUri ? 'svg-bend' : 'blur'}
      className={`lg-surface ${reducedTransparency ? 'lg-surface-solid' : ''} ${
        isLightSurface ? 'lg-surface-light' : 'lg-surface-dark'
      } ${className}`}
      style={composedStyle}
      {...rest}
    >
      {canSvgBend && mapUri && (
        <svg
          aria-hidden="true"
          width="0"
          height="0"
          className="pointer-events-none absolute overflow-hidden"
          style={{ position: 'absolute', width: 0, height: 0 }}
        >
          <defs>
            <filter
              id={filterId}
              x="0%"
              y="0%"
              width="100%"
              height="100%"
              colorInterpolationFilters="sRGB"
            >
              <feImage
                href={mapUri}
                x="0"
                y="0"
                width="100%"
                height="100%"
                preserveAspectRatio="none"
                result="lg-map"
              />
              {/* Red channel displacement (strongest chromatic bend at outer rim) */}
              <feDisplacementMap
                in="SourceGraphic"
                in2="lg-map"
                scale={scaleR}
                xChannelSelector="R"
                yChannelSelector="G"
                result="lg-disp-r"
              />
              <feColorMatrix
                in="lg-disp-r"
                type="matrix"
                values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0"
                result="lg-r"
              />
              {/* Green channel displacement */}
              <feDisplacementMap
                in="SourceGraphic"
                in2="lg-map"
                scale={scaleG}
                xChannelSelector="R"
                yChannelSelector="G"
                result="lg-disp-g"
              />
              <feColorMatrix
                in="lg-disp-g"
                type="matrix"
                values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0"
                result="lg-g"
              />
              {/* Blue channel displacement (lightest bend for subtle dispersion) */}
              <feDisplacementMap
                in="SourceGraphic"
                in2="lg-map"
                scale={scaleB}
                xChannelSelector="R"
                yChannelSelector="G"
                result="lg-disp-b"
              />
              <feColorMatrix
                in="lg-disp-b"
                type="matrix"
                values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0"
                result="lg-b"
              />
              <feBlend in="lg-r" in2="lg-g" mode="screen" result="lg-rg" />
              <feBlend in="lg-rg" in2="lg-b" mode="screen" result="lg-rgb" />
            </filter>
          </defs>
        </svg>
      )}
      {children}
    </Component>
  );
};
