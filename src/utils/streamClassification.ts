export type ClassifiedStreamType = 'hls' | 'mp4' | 'embed';

export function unwrapProxiedStreamUrl(url: string): string {
  const lower = url.toLowerCase();
  if (lower.includes('/api/anime/proxy') && lower.includes('url=')) {
    try {
      const parsed = new URL(url, 'https://localhost');
      const inner = parsed.searchParams.get('url');
      if (inner) return inner.trim();
    } catch {
      // keep outer URL
    }
  }
  return url;
}

/**
 * Classifies a resolved stream URL as HLS, direct MP4/video, or iframe embed.
 * Checks explicit HTML embed routes first, then direct media / HLS manifests
 * BEFORE host-level embed domain matching (so ravok.buzz/cdn/hls/.../master.m3u8
 * is classified as 'hls' rather than 'embed').
 */
export function classifyStreamType(
  url: string,
  explicitM3u8?: boolean,
  explicitType?: unknown
): ClassifiedStreamType {
  if (explicitType === 'embed' || explicitType === 'iframe') return 'embed';
  if (explicitType === 'mp4') return 'mp4';

  const inspectUrl = unwrapProxiedStreamUrl(url).toLowerCase();

  // Explicit iframe/embed page paths must remain embeds even if query params contain media hints
  if (
    inspectUrl.includes('/embed') ||
    inspectUrl.includes('/e/') ||
    inspectUrl.includes('/video/') ||
    inspectUrl.includes('multi-lang-plyr') ||
    inspectUrl.includes('plyr/player.php') ||
    inspectUrl.includes('abyssplayer') ||
    inspectUrl.includes('megaplay') ||
    inspectUrl.includes('short.icu') ||
    inspectUrl.includes('vidmoly') ||
    inspectUrl.includes('streamtape') ||
    inspectUrl.includes('filemoon') ||
    inspectUrl.includes('streamwish') ||
    inspectUrl.includes('voe.sx') ||
    inspectUrl.includes('dood') ||
    inspectUrl.includes('mixdrop')
  ) {
    return 'embed';
  }

  if (/\.(mp4|webm|mkv)(\?|$)/i.test(inspectUrl)) return 'mp4';

  if (
    explicitM3u8 === true ||
    explicitType === 'hls' ||
    inspectUrl.includes('.m3u8') ||
    inspectUrl.includes('.m3u?') ||
    inspectUrl.endsWith('.m3u') ||
    inspectUrl.includes('/master.txt')
  ) {
    return 'hls';
  }

  if (inspectUrl.includes('iframe') || inspectUrl.includes('ravok')) {
    return 'embed';
  }

  return 'embed';
}
