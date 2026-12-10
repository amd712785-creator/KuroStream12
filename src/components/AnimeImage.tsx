import React, { useEffect, useRef, useState } from 'react';
import { ASSETS } from '@/src/config/env';
import { resolveMediaDisplayUrl } from '@/src/services/imageCacheService';

interface AnimeImageProps {
  src?: string | null;
  fallbackSrc?: string | null;
  alt: string;
  variant?: 'poster' | 'banner' | 'avatar';
  className?: string;
  priority?: boolean;
}

export const AnimeImage: React.FC<AnimeImageProps> = ({
  src,
  fallbackSrc,
  alt,
  variant = 'poster',
  className = '',
  priority = false,
}) => {
  const assetFallback =
    variant === 'banner'
      ? ASSETS.heroFallback
      : variant === 'avatar'
        ? ASSETS.defaultAvatar
        : ASSETS.posterFallback;

  const resolvedSrc = src && src.trim() ? resolveMediaDisplayUrl(src.trim()) : '';
  const resolvedFallbackProp =
    fallbackSrc && fallbackSrc.trim() ? resolveMediaDisplayUrl(fallbackSrc.trim()) : '';

  const cleanFallbackSrc =
    resolvedFallbackProp && resolvedFallbackProp !== resolvedSrc ? resolvedFallbackProp : null;

  const resolvedInitial = resolvedSrc || cleanFallbackSrc || assetFallback;
  const [imgSrc, setImgSrc] = useState<string>(resolvedInitial);
  const [loaded, setLoaded] = useState(false);
  const [failedAll, setFailedAll] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const nextSrc = resolvedSrc || cleanFallbackSrc || assetFallback;
    setImgSrc(nextSrc);
    setFailedAll(false);
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0 && el.getAttribute('src') === nextSrc) {
      setLoaded(true);
    } else {
      setLoaded(false);
    }
  }, [resolvedSrc, cleanFallbackSrc, assetFallback]);

  if (failedAll) {
    return (
      <div
        className={`flex items-center justify-center bg-gradient-to-br from-slate-100 via-violet-50 to-slate-200 dark:from-[#131526] dark:via-[#1a1330] dark:to-[#110f1b] p-4 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 line-clamp-2">{alt}</span>
      </div>
    );
  }

  const objectFitClass = className.includes('object-contain') ? 'object-contain' : 'object-cover';
  const objectPosClass = className.includes('object-top') ? 'object-top' : 'object-center';
  const eager = Boolean(priority);

  return (
    <div
      className={`relative isolate overflow-hidden bg-slate-100 dark:bg-gradient-to-br dark:from-[#111322] dark:via-[#161329] dark:to-[#0c0e18] ${className}`}
    >
      {!loaded && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 bg-slate-100 dark:bg-gradient-to-br dark:from-violet-950/20 dark:via-[#141626] dark:to-[#0d0f1a]"
        />
      )}
      <img
        ref={imgRef}
        src={imgSrc}
        alt={alt}
        referrerPolicy="no-referrer"
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        fetchPriority={priority ? 'high' : undefined}
        onLoad={() => setLoaded(true)}
        onError={() => {
          if (cleanFallbackSrc && imgSrc !== cleanFallbackSrc && imgSrc !== assetFallback) {
            setImgSrc(cleanFallbackSrc);
            setLoaded(false);
          } else if (imgSrc !== assetFallback) {
            setImgSrc(assetFallback);
            setLoaded(false);
          } else {
            setFailedAll(true);
          }
        }}
        className={`relative z-[1] h-full w-full ${objectFitClass} ${objectPosClass}`}
      />
    </div>
  );
};
