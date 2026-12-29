import { resolveApiUrl } from '@/src/config/env';
import { testConnection } from '@/src/lib/firebase';
import { authorizedApiFetch } from '@/src/services/authorizedFetch';

export interface NetworkConnectionSnapshot {
  supported: boolean;
  online: boolean;
  type: string; // 'wifi' | 'cellular' | 'ethernet' | 'none' | 'unknown'
  effectiveType: string; // '4g' | '3g' | '2g' | 'slow-2g' | 'unknown'
  downlinkMbps: number | null;
  rttMs: number | null;
  saveData: boolean | null;
  qualityLabel: 'Excellent' | 'Good' | 'Fair' | 'Poor' | 'Offline' | 'Unknown';
}

export interface SpeedTestResult {
  downloadMbps: number;
  bytesDownloaded: number;
  durationMs: number;
  pingAvgMs: number;
  jitterMs: number;
  qualityLabel: 'Excellent' | 'Good' | 'Fair' | 'Poor';
  measuredAt: number;
}

export interface SessionDataUsage {
  supported: boolean;
  totalTransferBytes: number;
  videoBytes: number;
  imageBytes: number;
  apiBytes: number;
  resourceCount: number;
}

export interface TroubleshootingCheck {
  id: string;
  label: string;
  status: 'ok' | 'warn' | 'fail';
  detail: string;
  latencyMs?: number;
}

interface BrowserNetworkInformation {
  type?: string;
  effectiveType?: string;
  downlink?: number;
  rtt?: number;
  saveData?: boolean;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

export function getNetworkInformationObject(): BrowserNetworkInformation | null {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as Navigator & {
    connection?: BrowserNetworkInformation;
    mozConnection?: BrowserNetworkInformation;
    webkitConnection?: BrowserNetworkInformation;
  };
  return nav.connection || nav.mozConnection || nav.webkitConnection || null;
}

export function classifyConnectionQuality(
  online: boolean,
  downlinkMbps: number | null,
  rttMs: number | null,
  effectiveType: string
): NetworkConnectionSnapshot['qualityLabel'] {
  if (!online) return 'Offline';
  if (downlinkMbps !== null && downlinkMbps > 0) {
    if (downlinkMbps >= 15 && (rttMs === null || rttMs < 80)) return 'Excellent';
    if (downlinkMbps >= 5 && (rttMs === null || rttMs < 150)) return 'Good';
    if (downlinkMbps >= 1.5) return 'Fair';
    return 'Poor';
  }
  if (effectiveType === '4g') return 'Good';
  if (effectiveType === '3g') return 'Fair';
  if (effectiveType === '2g' || effectiveType === 'slow-2g') return 'Poor';
  return 'Unknown';
}

export function readNetworkConnectionSnapshot(): NetworkConnectionSnapshot {
  const online = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
  const conn = getNetworkInformationObject();
  if (!conn) {
    return {
      supported: false,
      online,
      type: 'unknown',
      effectiveType: 'unknown',
      downlinkMbps: null,
      rttMs: null,
      saveData: null,
      qualityLabel: online ? 'Unknown' : 'Offline',
    };
  }

  const type = typeof conn.type === 'string' && conn.type ? conn.type : 'unknown';
  const effectiveType =
    typeof conn.effectiveType === 'string' && conn.effectiveType ? conn.effectiveType : 'unknown';
  const downlinkMbps =
    typeof conn.downlink === 'number' && Number.isFinite(conn.downlink) ? conn.downlink : null;
  const rttMs = typeof conn.rtt === 'number' && Number.isFinite(conn.rtt) ? conn.rtt : null;
  const saveData = typeof conn.saveData === 'boolean' ? conn.saveData : null;

  return {
    supported: true,
    online,
    type,
    effectiveType,
    downlinkMbps,
    rttMs,
    saveData,
    qualityLabel: classifyConnectionQuality(online, downlinkMbps, rttMs, effectiveType),
  };
}

export async function runLiveSpeedTest(
  onProgress?: (pct: number, stage: string) => void
): Promise<SpeedTestResult> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('Your device is currently offline. Connect to Wi-Fi or mobile data and retry.');
  }

  // 1. Measure real RTT latency & jitter via 3 uncached pings
  const pingUrl = resolveApiUrl('/api/network/ping');
  const rtts: number[] = [];
  for (let i = 0; i < 3; i++) {
    onProgress?.(Math.round(((i + 1) / 3) * 25), `Measuring latency (${i + 1}/3)...`);
    const t0 = performance.now();
    const res = await fetch(`${pingUrl}?t=${Date.now()}_${i}`, { cache: 'no-store' });
    if (!res.ok) {
      throw new Error(`Latency probe failed with HTTP ${res.status}.`);
    }
    await res.json().catch(() => ({}));
    rtts.push(Math.max(1, Math.round(performance.now() - t0)));
  }

  const pingAvgMs = Math.round(rtts.reduce((s, n) => s + n, 0) / rtts.length);
  let jitterSum = 0;
  for (let i = 1; i < rtts.length; i++) {
    jitterSum += Math.abs(rtts[i] - rtts[i - 1]);
  }
  const jitterMs = rtts.length > 1 ? Math.round(jitterSum / (rtts.length - 1)) : 0;

  // 2. Download real 2 MB binary stream from backend speedtest route
  const targetBytes = 2 * 1024 * 1024;
  const speedUrl = `${resolveApiUrl('/api/network/speedtest')}?bytes=${targetBytes}&t=${Date.now()}`;
  onProgress?.(30, 'Downloading 2 MB test payload...');

  const startMs = performance.now();
  const response = await fetch(speedUrl, { cache: 'no-store' });
  if (!response.ok) {
    throw new Error(`Speed test endpoint returned HTTP ${response.status}.`);
  }

  let received = 0;
  if (response.body) {
    const reader = response.body.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        received += value.byteLength;
        const pct = 30 + Math.min(68, Math.round((received / targetBytes) * 68));
        onProgress?.(pct, 'Measuring real throughput...');
      }
    }
  } else {
    const buf = await response.arrayBuffer();
    received = buf.byteLength;
  }

  const durationMs = Math.max(1, Math.round(performance.now() - startMs));
  if (received <= 0) {
    throw new Error('Speed test received 0 bytes from server.');
  }
  const downloadMbps = Number((((received * 8) / (durationMs / 1000)) / 1_000_000).toFixed(2));
  const rawQuality = classifyConnectionQuality(true, downloadMbps, pingAvgMs, '');
  const qualityLabel: SpeedTestResult['qualityLabel'] =
    rawQuality === 'Offline' || rawQuality === 'Unknown' ? 'Fair' : rawQuality;

  onProgress?.(100, 'Complete');
  return {
    downloadMbps,
    bytesDownloaded: received,
    durationMs,
    pingAvgMs,
    jitterMs,
    qualityLabel,
    measuredAt: Date.now(),
  };
}

export function readSessionDataUsage(): SessionDataUsage {
  if (typeof performance === 'undefined' || typeof performance.getEntriesByType !== 'function') {
    return {
      supported: false,
      totalTransferBytes: 0,
      videoBytes: 0,
      imageBytes: 0,
      apiBytes: 0,
      resourceCount: 0,
    };
  }
  const entries = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
  let totalTransferBytes = 0;
  let videoBytes = 0;
  let imageBytes = 0;
  let apiBytes = 0;

  for (const entry of entries) {
    const size = Number(entry.transferSize || entry.encodedBodySize || 0);
    if (!Number.isFinite(size) || size <= 0) continue;
    totalTransferBytes += size;
    const name = (entry.name || '').toLowerCase();
    if (
      entry.initiatorType === 'video' ||
      /\.(mp4|m3u8|ts|m4s|webm)(\?|$)/.test(name) ||
      name.includes('/api/anime/proxy')
    ) {
      videoBytes += size;
    } else if (entry.initiatorType === 'img' || /\.(png|jpe?g|webp|gif|svg|avif)(\?|$)/.test(name)) {
      imageBytes += size;
    } else if (name.includes('/api/')) {
      apiBytes += size;
    }
  }

  return {
    supported: true,
    totalTransferBytes,
    videoBytes,
    imageBytes,
    apiBytes,
    resourceCount: entries.length,
  };
}

export async function runConnectionTroubleshooting(isAuthenticated: boolean): Promise<TroubleshootingCheck[]> {
  const checks: TroubleshootingCheck[] = [];

  // 1. Browser Online state
  const online = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
  checks.push({
    id: 'internet',
    label: 'Device Connectivity',
    status: online ? 'ok' : 'fail',
    detail: online
      ? 'Browser reports an active network connection.'
      : 'Device is offline. Enable Wi-Fi or mobile data.',
  });

  if (!online) return checks;

  // 2. Backend API Health
  const apiStart = performance.now();
  try {
    const res = await fetch(resolveApiUrl('/api/health'), { cache: 'no-store' });
    const ms = Math.round(performance.now() - apiStart);
    checks.push({
      id: 'api',
      label: 'CINEFLIX API Server',
      status: res.ok ? (ms > 1200 ? 'warn' : 'ok') : 'fail',
      latencyMs: ms,
      detail: res.ok
        ? `API responded HTTP ${res.status} in ${ms} ms.`
        : `API responded HTTP ${res.status}.`,
    });
  } catch (err) {
    checks.push({
      id: 'api',
      label: 'CINEFLIX API Server',
      status: 'fail',
      detail: err instanceof Error ? err.message : 'Unable to reach CINEFLIX API server.',
    });
  }

  // 3. Firestore Database reachability
  const fbStart = performance.now();
  try {
    const ok = await testConnection();
    const ms = Math.round(performance.now() - fbStart);
    checks.push({
      id: 'firestore',
      label: 'Cloud Firestore Sync',
      status: ok ? 'ok' : 'fail',
      latencyMs: ms,
      detail: ok
        ? `Firestore backend reachable (${ms} ms).`
        : 'Firestore is unreachable or offline. Check firewall/VPN or refresh.',
    });
  } catch {
    checks.push({
      id: 'firestore',
      label: 'Cloud Firestore Sync',
      status: 'fail',
      detail: 'Firestore check threw an unexpected error.',
    });
  }

  // 4. Streaming Upstream Diagnostics (authenticated)
  if (isAuthenticated) {
    const diagStart = performance.now();
    try {
      const res = await authorizedApiFetch(resolveApiUrl('/api/streaming/diagnostics'), {
        timeoutMs: 8000,
      });
      const ms = Math.round(performance.now() - diagStart);
      if (res.ok) {
        const data = (await res.json().catch(() => null)) as {
          results?: Array<{ name?: string; ok?: boolean; status?: number; latencyMs?: number }>;
        } | null;
        const okCount = Array.isArray(data?.results)
          ? data.results.filter((r) => r.ok).length
          : 0;
        const total = Array.isArray(data?.results) ? data.results.length : 0;
        checks.push({
          id: 'streaming',
          label: 'Streaming Upstream Providers',
          status: total > 0 && okCount === total ? 'ok' : okCount > 0 ? 'warn' : 'fail',
          latencyMs: ms,
          detail:
            total > 0
              ? `${okCount}/${total} streaming upstream providers responded (${ms} ms).`
              : `Diagnostics returned HTTP ${res.status} (${ms} ms).`,
        });
      } else {
        checks.push({
          id: 'streaming',
          label: 'Streaming Upstream Providers',
          status: 'warn',
          latencyMs: ms,
          detail: `Provider diagnostics returned HTTP ${res.status}.`,
        });
      }
    } catch (err) {
      checks.push({
        id: 'streaming',
        label: 'Streaming Upstream Providers',
        status: 'warn',
        detail: err instanceof Error ? err.message : 'Streaming diagnostics timed out.',
      });
    }
  } else {
    checks.push({
      id: 'streaming',
      label: 'Streaming Upstream Providers',
      status: 'warn',
      detail: 'Sign in to run authenticated streaming provider diagnostics.',
    });
  }

  return checks;
}

export function getRecommendedQualityForConnection(
  speedMbps: number | null,
  effectiveType: string,
  dataSaver: boolean
): 'auto' | '360p' | '480p' | '720p' | '1080p' {
  if (dataSaver) return '480p';
  if (speedMbps !== null && speedMbps > 0) {
    if (speedMbps >= 12) return '1080p';
    if (speedMbps >= 5) return '720p';
    if (speedMbps >= 2) return '480p';
    return '360p';
  }
  if (effectiveType === '2g' || effectiveType === 'slow-2g') return '360p';
  if (effectiveType === '3g') return '480p';
  return 'auto';
}
