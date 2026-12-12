import net from 'net';

export const MOVIE_BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function isBlockedPrivateIp(ipRaw: string): boolean {
  const ip = ipRaw.trim().replace(/^\[|\]$/g, '').toLowerCase();
  const ver = net.isIP(ip);
  if (!ver) return false;
  if (ver === 4) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (ip === '::' || ip === '::1') return true;
  if (ip.startsWith('fc') || ip.startsWith('fd') || ip.startsWith('fe80:')) return true;
  if (ip.startsWith('::ffff:')) {
    return isBlockedPrivateIp(ip.slice('::ffff:'.length));
  }
  return false;
}

export function isBlockedHostOrPlaceholder(hostname: string): boolean {
  const h = hostname.trim().replace(/^\[|\]$/g, '').toLowerCase();
  if (
    !h ||
    h === 'localhost' ||
    h === '127.0.0.1' ||
    h === '::1' ||
    h === '0.0.0.0' ||
    h.endsWith('.local') ||
    h.endsWith('.internal') ||
    h.endsWith('.localhost') ||
    h === 'example.com' ||
    h.endsWith('.example.com') ||
    h === 'example.org' ||
    h.endsWith('.example.org') ||
    h === 'example.net' ||
    h.endsWith('.example.net')
  ) {
    return true;
  }
  if (net.isIP(h)) {
    return isBlockedPrivateIp(h);
  }
  if (/^10\./.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h)) {
    return true;
  }
  const m = h.match(/^172\.(\d+)\./);
  if (m) {
    const second = Number(m[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

export function normalizeExternalHttpUrl(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('//')) return `https:${trimmed}`;
  return trimmed.replace(/^https:\/{3,}/i, 'https://').replace(/^http:\/{3,}/i, 'http://');
}

export function isSafeExternalHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(normalizeExternalHttpUrl(rawUrl));
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    return !isBlockedHostOrPlaceholder(parsed.hostname);
  } catch {
    return false;
  }
}

export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&#x2F;/gi, '/');
}

export async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 7000
): Promise<globalThis.Response> {
  if (!isSafeExternalHttpUrl(url)) {
    throw new Error(`Blocked unsafe URL: ${url}`);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchFollowingSafeRedirects(
  initialUrl: string,
  init: RequestInit = {},
  timeoutMs = 8000,
  maxHops = 5
): Promise<{ response: globalThis.Response; finalUrl: string; redirectChain: string[] }> {
  let currentUrl = normalizeExternalHttpUrl(initialUrl);
  const redirectChain: string[] = [currentUrl];

  for (let hop = 0; hop < maxHops; hop++) {
    const response = await fetchWithTimeout(
      currentUrl,
      { ...init, redirect: 'manual' },
      timeoutMs
    );
    const isRedirect = response.status >= 300 && response.status < 400;
    const locationHeader = response.headers.get('location');
    if (!isRedirect || !locationHeader) {
      return { response, finalUrl: currentUrl, redirectChain };
    }

    const nextUrl = new URL(locationHeader, currentUrl).toString();
    if (!isSafeExternalHttpUrl(nextUrl)) {
      throw new Error(`Blocked redirect target: ${nextUrl}`);
    }
    redirectChain.push(nextUrl);
    currentUrl = nextUrl;
  }

  throw new Error('Exceeded maximum HTTP redirect hops');
}

const PARKED_HOST_PATTERNS = [
  'instantfwding.com',
  'hugedomains.com',
  'sedoparking.com',
  'parkingcrew.net',
  'bodis.com',
  'dan.com',
  'afternic.com',
  'lander.parity.domains',
  'ww17.',
  'ww38.',
  'ww25.',
  'ww1.',
  'ww7.',
];

export function detectParkedDomainSignal(urlOrHost: string, htmlSample = ''): string | null {
  const lowerUrl = urlOrHost.toLowerCase();
  for (const pat of PARKED_HOST_PATTERNS) {
    if (lowerUrl.includes(pat)) {
      return `Redirected to parked/forsale domain (${pat})`;
    }
  }
  const lowerHtml = htmlSample.slice(0, 6000).toLowerCase();
  if (
    lowerHtml.includes('lander.parity.domains') ||
    lowerHtml.includes('domain may be for sale') ||
    lowerHtml.includes('buy this domain') ||
    lowerHtml.includes('parking-lander')
  ) {
    return 'Domain returned parked lander page';
  }
  return null;
}

export async function verifyEmbedPageUrl(
  url: string,
  headers: Record<string, string> = {}
): Promise<{ ok: boolean; finalUrl: string; html?: string; reason?: string }> {
  if (!isSafeExternalHttpUrl(url)) {
    return { ok: false, finalUrl: url, reason: 'Blocked or unsafe embed URL' };
  }
  try {
    const { response, finalUrl, redirectChain } = await fetchFollowingSafeRedirects(
      url,
      {
        method: 'GET',
        headers: {
          'User-Agent': MOVIE_BROWSER_UA,
          Accept: 'text/html,application/xhtml+xml,*/*;q=0.9',
          ...headers,
        },
      },
      7500,
      5
    );

    if (!response.ok) {
      return { ok: false, finalUrl, reason: `HTTP ${response.status}` };
    }

    const xfo = (response.headers.get('x-frame-options') || '').toLowerCase();
    if (xfo.includes('deny') || xfo.includes('sameorigin')) {
      return { ok: false, finalUrl, reason: `Blocked by X-Frame-Options: ${xfo}` };
    }

    const html = await response.text();
    const parkedReason =
      detectParkedDomainSignal(finalUrl, html) ||
      redirectChain.map((u) => detectParkedDomainSignal(u)).find(Boolean);
    if (parkedReason) {
      return { ok: false, finalUrl, reason: parkedReason };
    }

    return { ok: true, finalUrl, html };
  } catch (err) {
    return {
      ok: false,
      finalUrl: url,
      reason: err instanceof Error ? err.message : 'Embed probe failed',
    };
  }
}
