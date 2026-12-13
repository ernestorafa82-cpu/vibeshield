import type { LookupOptions } from 'node:dns';
import { lookup } from 'node:dns/promises';
import type { IncomingMessage } from 'node:http';
import https from 'node:https';
import type { LookupFunction } from 'node:net';
import { getDictionary } from '@/data/i18n';
import type {
  FindingCategory,
  FindingSeverity,
  Locale,
  ScanCheckId,
  ScanErrorCode,
  ScanFinding,
  ScanGrade,
  ScanHeaderSummary,
  ScanReport,
  ScanSeverityCounts,
} from '@/types/vibeshield';

export interface DnsRecord {
  readonly address: string;
  readonly family: number;
}

export interface ScanOptions {
  locale?: Locale;
  timeoutMs?: number;
  totalTimeoutMs?: number;
  maxHtmlBytes?: number;
  maxBundleBytes?: number;
  maxBundles?: number;
  maxRedirects?: number;
  dnsLookup?: (hostname: string) => Promise<readonly DnsRecord[]>;
  fetchFn?: typeof fetch;
}

export class ScanError extends Error {
  readonly code: ScanErrorCode;
  readonly httpStatus: number;

  constructor(code: ScanErrorCode, message: string, httpStatus = 400) {
    super(message);
    this.name = 'ScanError';
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

const DEFAULT_TIMEOUT_MS = 6000;
const DEFAULT_MAX_BYTES = 512 * 1024;
const DEFAULT_MAX_BUNDLES = 3;
const DEFAULT_MAX_REDIRECTS = 3;
const MIN_HSTS_MAX_AGE = 15552000;
const SCANNER_USER_AGENT =
  'VibeShield-PassiveAudit/1.0 (+https://vibeshield.vercel.app/scan)';

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

const BLOCKED_HOST_SUFFIXES = [
  '.localhost',
  '.local',
  '.internal',
  '.localdomain',
  '.home.arpa',
];

const EXCLUDED_ANALYTICS_HOSTS = [
  'googletagmanager',
  'google-analytics',
  'plausible',
  'posthog',
  'stripe.com',
];

const TRACKED_SECURITY_HEADERS = [
  'content-security-policy',
  'strict-transport-security',
  'x-frame-options',
  'x-content-type-options',
  'referrer-policy',
  'permissions-policy',
] as const;

function normalizeIpString(ip: string): string {
  return ip
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .split('%')[0] ?? '';
}

function parseIpv4Octets(ip: string): [number, number, number, number] | null {
  if (!/^\d{1,3}(?:\.\d{1,3}){3}$/.test(ip)) {
    return null;
  }
  const tokens = ip.split('.');
  if (
    tokens.length !== 4 ||
    tokens.some((token) => token.length > 1 && token.startsWith('0'))
  ) {
    return null;
  }
  const parts = tokens.map((part) => Number(part));
  if (
    parts.some((octet) => !Number.isInteger(octet) || octet < 0 || octet > 255)
  ) {
    return null;
  }
  return [parts[0], parts[1], parts[2], parts[3]];
}

function isPrivateIpv4Octets(
  octets: readonly [number, number, number, number],
): boolean {
  const [a, b, c] = octets;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10
  if (a === 127) return true; // 127.0.0.0/8
  if (a === 169 && b === 254) return true; // 169.254.0.0/16
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 0 && c === 0) return true; // 192.0.0.0/24
  if (a === 192 && b === 0 && c === 2) return true; // 192.0.2.0/24 (TEST-NET-1)
  if (a === 192 && b === 88 && c === 99) return true; // 192.88.99.0/24 (6to4 Relay Anycast)
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15
  if (a === 198 && b === 51 && c === 100) return true; // 198.51.100.0/24 (TEST-NET-2)
  if (a === 203 && b === 0 && c === 113) return true; // 203.0.113.0/24 (TEST-NET-3)
  if (a >= 224) return true; // 224.0.0.0/4 & 240.0.0.0/4
  return false;
}

function extractEmbeddedIpv4Octets(
  hi: number,
  lo: number,
): [number, number, number, number] {
  return [(hi >> 8) & 0xff, hi & 0xff, (lo >> 8) & 0xff, lo & 0xff];
}

function parseIpv6Groups(ip: string): number[] | null {
  if (!ip.includes(':')) {
    return null;
  }

  let normalized = ip;
  const lastColon = normalized.lastIndexOf(':');
  const tail = normalized.slice(lastColon + 1);
  if (tail.includes('.')) {
    const v4 = parseIpv4Octets(tail);
    if (!v4) {
      return null;
    }
    const hi = ((v4[0] << 8) | v4[1]).toString(16);
    const lo = ((v4[2] << 8) | v4[3]).toString(16);
    normalized = `${normalized.slice(0, lastColon)}:${hi}:${lo}`;
  }

  const doubleColonParts = normalized.split('::');
  if (doubleColonParts.length > 2) {
    return null;
  }

  const parseSide = (side: string): number[] | null => {
    if (!side) return [];
    const tokens = side.split(':');
    const parsed: number[] = [];
    for (const token of tokens) {
      if (!/^[0-9a-f]{1,4}$/i.test(token)) {
        return null;
      }
      parsed.push(Number.parseInt(token, 16));
    }
    return parsed;
  };

  if (doubleColonParts.length === 1) {
    const groups = parseSide(doubleColonParts[0]);
    return groups && groups.length === 8 ? groups : null;
  }

  const left = parseSide(doubleColonParts[0]);
  const right = parseSide(doubleColonParts[1]);
  if (!left || !right) {
    return null;
  }
  const missing = 8 - (left.length + right.length);
  if (missing < 1) {
    return null;
  }
  return [...left, ...new Array<number>(missing).fill(0), ...right];
}

/**
 * Checks whether an IPv4 or IPv6 address belongs to a private, loopback,
 * link-local, multicast, or otherwise reserved range.
 */
export function isPrivateOrReservedIp(ip: string): boolean {
  const cleaned = normalizeIpString(ip);
  if (!cleaned) {
    return true;
  }

  const v4 = parseIpv4Octets(cleaned);
  if (v4) {
    return isPrivateIpv4Octets(v4);
  }

  const v6 = parseIpv6Groups(cleaned);
  if (!v6) {
    return true;
  }

  // :: (unspecified)
  if (v6.every((g) => g === 0)) {
    return true;
  }
  // ::1 (loopback)
  if (v6.slice(0, 7).every((g) => g === 0) && v6[7] === 1) {
    return true;
  }
  // fc00::/7 (Unique Local Address)
  if ((v6[0] & 0xfe00) === 0xfc00) {
    return true;
  }
  // fe80::/10 (Link-Local)
  if ((v6[0] & 0xffc0) === 0xfe80) {
    return true;
  }
  // fec0::/10 (Site-Local, deprecated)
  if ((v6[0] & 0xffc0) === 0xfec0) {
    return true;
  }
  // ff00::/8 (Multicast)
  if ((v6[0] & 0xff00) === 0xff00) {
    return true;
  }
  // 100::/64 (Discard-Only)
  if (v6[0] === 0x0100 && v6[1] === 0 && v6[2] === 0 && v6[3] === 0) {
    return true;
  }
  // 2001::/32 (Teredo), 2001:db8::/32 (Documentation), 2001:2::/48 (Benchmarking),
  // 2001:10::/28 (ORCHID), 2001:20::/28 (ORCHIDv2)
  if (v6[0] === 0x2001) {
    if (v6[1] === 0 || v6[1] === 0x0db8) {
      return true;
    }
    if (v6[1] === 0x0002 && v6[2] === 0) {
      return true;
    }
    if ((v6[1] & 0xfff0) === 0x0010 || (v6[1] & 0xfff0) === 0x0020) {
      return true;
    }
  }
  // 64:ff9b::/96 (NAT64 Well-Known) & 64:ff9b:1::/48 (NAT64 Local-Use)
  if (v6[0] === 0x0064 && v6[1] === 0xff9b) {
    if (v6[2] === 0x0001) {
      return true;
    }
    if (v6[2] === 0 && v6[3] === 0 && v6[4] === 0 && v6[5] === 0) {
      return true;
    }
  }
  // 2002::/16 (6to4 encapsulating IPv4 in v6[1] and v6[2])
  if (
    v6[0] === 0x2002 &&
    isPrivateIpv4Octets(extractEmbeddedIpv4Octets(v6[1], v6[2]))
  ) {
    return true;
  }

  // ::ffff:0:0/96 (IPv4-mapped IPv6)
  const isV4Mapped =
    v6[0] === 0 &&
    v6[1] === 0 &&
    v6[2] === 0 &&
    v6[3] === 0 &&
    v6[4] === 0 &&
    v6[5] === 0xffff;
  if (isV4Mapped) {
    return isPrivateIpv4Octets(extractEmbeddedIpv4Octets(v6[6], v6[7]));
  }

  // ::ffff:0:0:0/96 (SIIT IPv4-translated IPv6)
  const isSiitTranslated =
    v6[0] === 0 &&
    v6[1] === 0 &&
    v6[2] === 0 &&
    v6[3] === 0 &&
    v6[4] === 0xffff &&
    v6[5] === 0;
  if (isSiitTranslated) {
    return isPrivateIpv4Octets(extractEmbeddedIpv4Octets(v6[6], v6[7]));
  }

  // IPv4-compatible IPv6 (::w.x.y.z)
  if (v6.slice(0, 6).every((g) => g === 0)) {
    return isPrivateIpv4Octets(extractEmbeddedIpv4Octets(v6[6], v6[7]));
  }

  return false;
}

function isIpLiteral(hostname: string): boolean {
  return parseIpv4Octets(hostname) !== null || parseIpv6Groups(hostname) !== null;
}

function getLocalizedError(locale: Locale, code: ScanErrorCode): string {
  return getDictionary(locale).scan.errors[code];
}

async function defaultDnsLookup(hostname: string): Promise<readonly DnsRecord[]> {
  return lookup(hostname, { all: true });
}

/**
 * Creates a socket-level DNS lookup callback for `node:https` that validates
 * every resolved IP at connect time to prevent TTL=0 DNS rebinding (TOCTOU).
 */
export function createSafeSocketLookup(
  dnsLookup: (hostname: string) => Promise<readonly DnsRecord[]> = defaultDnsLookup,
  locale: Locale = 'es',
): LookupFunction {
  return (
    hostname: string,
    options: LookupOptions,
    callback: (
      err: NodeJS.ErrnoException | null,
      address: string | { address: string; family: number }[],
      family?: number,
    ) => void,
  ) => {
    const normalized = hostname
      .trim()
      .toLowerCase()
      .replace(/\.+$/, '')
      .replace(/^\[|\]$/g, '');

    const respondWithRecords = (records: readonly DnsRecord[]) => {
      const requestedFamily =
        options?.family === 4 || options?.family === 6
          ? options.family
          : undefined;
      const filtered = requestedFamily
        ? records.filter((record) => {
            const fam =
              record.family === 4 || record.family === 6
                ? record.family
                : parseIpv4Octets(record.address)
                  ? 4
                  : 6;
            return fam === requestedFamily;
          })
        : records;

      if (filtered.length === 0) {
        callback(
          new ScanError(
            'DNS_RESOLUTION_FAILED',
            getLocalizedError(locale, 'DNS_RESOLUTION_FAILED'),
            422,
          ) as unknown as NodeJS.ErrnoException,
          '',
        );
        return;
      }

      const normalizedRecords = filtered.map((record) => ({
        address: record.address,
        family:
          record.family === 4 || record.family === 6
            ? record.family
            : parseIpv4Octets(record.address)
              ? 4
              : 6,
      }));

      if (options?.all) {
        callback(null, normalizedRecords);
      } else {
        callback(
          null,
          normalizedRecords[0].address,
          normalizedRecords[0].family,
        );
      }
    };

    if (isIpLiteral(normalized)) {
      if (isPrivateOrReservedIp(normalized)) {
        callback(
          new ScanError(
            'SSRF_BLOCKED',
            getLocalizedError(locale, 'SSRF_BLOCKED'),
            400,
          ) as unknown as NodeJS.ErrnoException,
          '',
        );
        return;
      }
      const family = parseIpv4Octets(normalized) ? 4 : 6;
      respondWithRecords([{ address: normalized, family }]);
      return;
    }

    dnsLookup(normalized)
      .then((records) => {
        if (
          !records ||
          records.length === 0 ||
          records.some((record) => isPrivateOrReservedIp(record.address))
        ) {
          callback(
            new ScanError(
              'SSRF_BLOCKED',
              getLocalizedError(locale, 'SSRF_BLOCKED'),
              400,
            ) as unknown as NodeJS.ErrnoException,
            '',
          );
          return;
        }
        respondWithRecords(records);
      })
      .catch(() => {
        callback(
          new ScanError(
            'DNS_RESOLUTION_FAILED',
            getLocalizedError(locale, 'DNS_RESOLUTION_FAILED'),
            422,
          ) as unknown as NodeJS.ErrnoException,
          '',
        );
      });
  };
}

/**
 * Validates that a URL uses HTTPS on port 443, targets a public hostname,
 * and resolves exclusively to non-private/non-reserved IP addresses.
 */
export async function assertSafePublicHttpsUrl(
  rawUrl: string,
  options?: Pick<ScanOptions, 'dnsLookup'> & { locale?: Locale },
): Promise<URL> {
  const locale: Locale = options?.locale === 'en' ? 'en' : 'es';
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new ScanError(
      'INVALID_URL',
      getLocalizedError(locale, 'INVALID_URL'),
      400,
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new ScanError(
      'INVALID_URL',
      getLocalizedError(locale, 'INVALID_URL'),
      400,
    );
  }

  if (parsed.protocol !== 'https:') {
    throw new ScanError(
      'INVALID_PROTOCOL',
      getLocalizedError(locale, 'INVALID_PROTOCOL'),
      400,
    );
  }

  if (parsed.username || parsed.password) {
    throw new ScanError(
      'INVALID_URL',
      getLocalizedError(locale, 'INVALID_URL'),
      400,
    );
  }

  if (parsed.port !== '' && parsed.port !== '443') {
    throw new ScanError(
      'SSRF_BLOCKED',
      getLocalizedError(locale, 'SSRF_BLOCKED'),
      400,
    );
  }

  const normalizedHost = parsed.hostname
    .toLowerCase()
    .replace(/\.+$/, '')
    .replace(/^\[|\]$/g, '');

  if (!normalizedHost) {
    throw new ScanError(
      'INVALID_URL',
      getLocalizedError(locale, 'INVALID_URL'),
      400,
    );
  }

  if (
    normalizedHost === 'localhost' ||
    BLOCKED_HOST_SUFFIXES.some((suffix) => normalizedHost.endsWith(suffix))
  ) {
    throw new ScanError(
      'SSRF_BLOCKED',
      getLocalizedError(locale, 'SSRF_BLOCKED'),
      400,
    );
  }

  if (isIpLiteral(normalizedHost)) {
    if (isPrivateOrReservedIp(normalizedHost)) {
      throw new ScanError(
        'SSRF_BLOCKED',
        getLocalizedError(locale, 'SSRF_BLOCKED'),
        400,
      );
    }
    return parsed;
  }

  if (!normalizedHost.includes('.')) {
    throw new ScanError(
      'SSRF_BLOCKED',
      getLocalizedError(locale, 'SSRF_BLOCKED'),
      400,
    );
  }

  const lookupFn = options?.dnsLookup ?? defaultDnsLookup;
  let records: readonly DnsRecord[];
  try {
    records = await lookupFn(normalizedHost);
  } catch {
    throw new ScanError(
      'DNS_RESOLUTION_FAILED',
      getLocalizedError(locale, 'DNS_RESOLUTION_FAILED'),
      422,
    );
  }

  if (
    !records ||
    records.length === 0 ||
    records.some((record) => isPrivateOrReservedIp(record.address))
  ) {
    throw new ScanError(
      'SSRF_BLOCKED',
      getLocalizedError(locale, 'SSRF_BLOCKED'),
      400,
    );
  }

  return parsed;
}

/**
 * Redacts a discovered secret or token so only non-sensitive prefix/suffix hints remain.
 */
export function redactSecret(secret: string): string {
  const trimmed = secret.trim();
  if (trimmed.length < 12) {
    return '••••••••';
  }
  if (trimmed.length < 24) {
    return `${trimmed.slice(0, 2)}••••${trimmed.slice(-2)}`;
  }
  return `${trimmed.slice(0, 6)}••••${trimmed.slice(-3)}`;
}

/**
 * Aggregates severity counts and computes the normalized 0-100 score and letter grade.
 */
export function calculateScanScoreAndGrade(findings: readonly ScanFinding[]): {
  score: number;
  grade: ScanGrade;
  severityCounts: ScanSeverityCounts;
} {
  let critical = 0;
  let high = 0;
  let medium = 0;
  let low = 0;
  let pass = 0;
  let totalDeduction = 0;

  for (const finding of findings) {
    totalDeduction += finding.scoreDeduction;
    if (finding.severity === 'critical') critical += 1;
    else if (finding.severity === 'high') high += 1;
    else if (finding.severity === 'medium') medium += 1;
    else if (finding.severity === 'low') low += 1;
    else pass += 1;
  }

  let score = Math.max(0, 100 - totalDeduction);
  if (critical > 0) {
    score = Math.min(score, 44);
  }

  let grade: ScanGrade;
  if (critical > 0 || score < 45) {
    grade = 'F';
  } else if (score >= 90 && high === 0) {
    grade = 'A';
  } else if (score >= 75) {
    grade = 'B';
  } else if (score >= 60) {
    grade = 'C';
  } else {
    grade = 'D';
  }

  return {
    score,
    grade,
    severityCounts: { critical, high, medium, low, pass },
  };
}

interface PassiveTransport {
  readonly fetchFn?: typeof fetch;
  readonly dnsLookup?: ScanOptions['dnsLookup'];
}

interface PassiveFetchHandle {
  readonly response: Response;
  readonly signal: AbortSignal;
  readonly isTimedOut: () => boolean;
  readonly dispose: () => void;
}

async function cancelResponseBody(response: Response): Promise<void> {
  await response.body?.cancel?.().catch(() => undefined);
}

function incomingMessageToResponse(
  res: IncomingMessage,
  signal: AbortSignal,
): Response {
  const status = res.statusCode ?? 502;
  const headers = new Headers();
  for (const [key, value] of Object.entries(res.headers)) {
    if (Array.isArray(value)) {
      for (const item of value) {
        headers.append(key, item);
      }
    } else if (typeof value === 'string') {
      headers.set(key, value);
    }
  }

  const isNullBodyStatus =
    status === 101 || status === 204 || status === 205 || status === 304;
  if (isNullBodyStatus) {
    res.destroy();
    return new Response(null, { status, headers });
  }

  const body = new ReadableStream<Uint8Array>({
    start(streamController) {
      let finished = false;
      const cleanup = () => {
        signal.removeEventListener('abort', onAbort);
      };
      const onAbort = () => {
        if (finished) return;
        finished = true;
        cleanup();
        res.destroy();
        const abortErr = new Error('The operation was aborted');
        abortErr.name = 'AbortError';
        try {
          streamController.error(abortErr);
        } catch {
          // Stream already closed or errored
        }
      };

      if (signal.aborted) {
        onAbort();
        return;
      }
      signal.addEventListener('abort', onAbort, { once: true });

      res.on('data', (chunk: Buffer | Uint8Array) => {
        if (finished) return;
        try {
          const copy = new Uint8Array(chunk.byteLength);
          copy.set(chunk);
          streamController.enqueue(copy);
        } catch {
          // Stream already closed or cancelled
        }
      });
      res.on('end', () => {
        if (finished) return;
        finished = true;
        cleanup();
        try {
          streamController.close();
        } catch {
          // Stream already closed or errored
        }
      });
      res.on('error', (err) => {
        if (finished) return;
        finished = true;
        cleanup();
        try {
          streamController.error(err);
        } catch {
          // Stream already closed or errored
        }
      });
      res.on('close', () => {
        if (finished) return;
        finished = true;
        cleanup();
        if (res.complete) {
          try {
            streamController.close();
          } catch {
            // Stream already closed or errored
          }
        } else {
          const err = signal.aborted
            ? Object.assign(new Error('Aborted'), { name: 'AbortError' })
            : new Error('Response stream closed prematurely');
          try {
            streamController.error(err);
          } catch {
            // Stream already closed or errored
          }
        }
      });
    },
    cancel() {
      res.destroy();
    },
  });

  return new Response(body, { status, headers });
}

async function fetchWithNodeHttps(
  url: string,
  options: {
    dnsLookup?: ScanOptions['dnsLookup'];
    locale: Locale;
    signal: AbortSignal;
  },
): Promise<Response> {
  const { dnsLookup, locale, signal } = options;
  const parsedUrl = new URL(url);
  const normalizedHost = parsedUrl.hostname
    .toLowerCase()
    .replace(/\.+$/, '')
    .replace(/^\[|\]$/g, '');

  return await new Promise<Response>((resolve, reject) => {
    let settled = false;

    const req = https.request(parsedUrl, {
      method: 'GET',
      headers: {
        'User-Agent': SCANNER_USER_AGENT,
        Accept:
          'text/html,application/xhtml+xml,application/javascript,application/json,text/plain;q=0.9,*/*;q=0.8',
      },
      lookup: createSafeSocketLookup(dnsLookup ?? defaultDnsLookup, locale),
      servername: isIpLiteral(normalizedHost) ? undefined : normalizedHost,
      signal,
    });

    req.on('response', (res: IncomingMessage) => {
      if (settled) {
        res.destroy();
        return;
      }
      settled = true;
      resolve(incomingMessageToResponse(res, signal));
    });

    req.on('error', (err: Error) => {
      if (settled) {
        return;
      }
      settled = true;
      reject(err);
    });

    req.end();
  });
}

async function fetchPassiveGet(
  url: string,
  transport: PassiveTransport,
  timeoutMs: number,
  locale: Locale,
): Promise<PassiveFetchHandle> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, Math.max(1, timeoutMs));

  try {
    const response = transport.fetchFn
      ? await transport.fetchFn(url, {
          method: 'GET',
          redirect: 'manual',
          headers: {
            'User-Agent': SCANNER_USER_AGENT,
            Accept:
              'text/html,application/xhtml+xml,application/javascript,application/json,text/plain;q=0.9,*/*;q=0.8',
          },
          signal: controller.signal,
        })
      : await fetchWithNodeHttps(url, {
          dnsLookup: transport.dnsLookup,
          locale,
          signal: controller.signal,
        });

    return {
      response,
      signal: controller.signal,
      isTimedOut: () => timedOut,
      dispose: () => clearTimeout(timer),
    };
  } catch (error) {
    clearTimeout(timer);
    if (error instanceof ScanError) {
      throw error;
    }
    if (
      timedOut ||
      (error instanceof Error && error.name === 'AbortError')
    ) {
      throw new ScanError(
        'UPSTREAM_TIMEOUT',
        getLocalizedError(locale, 'UPSTREAM_TIMEOUT'),
        504,
      );
    }
    throw new ScanError(
      'UPSTREAM_UNREACHABLE',
      getLocalizedError(locale, 'UPSTREAM_UNREACHABLE'),
      502,
    );
  }
}

async function readTruncatedText(
  response: Response,
  maxBytes: number,
  options?: {
    signal?: AbortSignal;
    isTimedOut?: () => boolean;
    locale?: Locale;
  },
): Promise<string> {
  const signal = options?.signal;
  const locale: Locale = options?.locale === 'en' ? 'en' : 'es';
  const throwTimeoutIfAborted = () => {
    if (options?.isTimedOut?.() || signal?.aborted) {
      throw new ScanError(
        'UPSTREAM_TIMEOUT',
        getLocalizedError(locale, 'UPSTREAM_TIMEOUT'),
        504,
      );
    }
  };

  throwTimeoutIfAborted();

  const reader = response.body?.getReader?.();
  if (!reader) {
    const raw = await response.text();
    throwTimeoutIfAborted();
    const bytes = new TextEncoder().encode(raw);
    if (bytes.byteLength <= maxBytes) {
      return raw;
    }
    return new TextDecoder('utf-8', { fatal: false }).decode(
      bytes.subarray(0, maxBytes),
    );
  }

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  let onAbort: (() => void) | undefined;
  const abortPromise = signal
    ? new Promise<never>((_, reject) => {
        onAbort = () => {
          reject(
            new ScanError(
              'UPSTREAM_TIMEOUT',
              getLocalizedError(locale, 'UPSTREAM_TIMEOUT'),
              504,
            ),
          );
          void reader.cancel().catch(() => undefined);
        };
        if (signal.aborted) {
          onAbort();
        } else {
          signal.addEventListener('abort', onAbort, { once: true });
        }
      })
    : null;

  try {
    while (totalBytes < maxBytes) {
      const readPromise = reader.read();
      if (abortPromise) {
        void readPromise.catch(() => undefined);
      }
      const { done, value } = abortPromise
        ? await Promise.race([readPromise, abortPromise])
        : await readPromise;
      if (done || !value) {
        break;
      }
      const remaining = maxBytes - totalBytes;
      const slice =
        value.byteLength > remaining ? value.subarray(0, remaining) : value;
      chunks.push(slice);
      totalBytes += slice.byteLength;
      if (totalBytes >= maxBytes) {
        await reader.cancel().catch(() => undefined);
        break;
      }
    }
    throwTimeoutIfAborted();
  } catch (error) {
    await reader.cancel().catch(() => undefined);
    if (error instanceof ScanError) {
      throw error;
    }
    if (
      options?.isTimedOut?.() ||
      signal?.aborted ||
      (error instanceof Error && error.name === 'AbortError')
    ) {
      throw new ScanError(
        'UPSTREAM_TIMEOUT',
        getLocalizedError(locale, 'UPSTREAM_TIMEOUT'),
        504,
      );
    }
    throw new ScanError(
      'UPSTREAM_UNREACHABLE',
      getLocalizedError(locale, 'UPSTREAM_UNREACHABLE'),
      502,
    );
  } finally {
    if (signal && onAbort) {
      signal.removeEventListener('abort', onAbort);
    }
    reader.releaseLock();
  }

  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(combined);
}

interface BilingualText {
  readonly es: string;
  readonly en: string;
}

function t(locale: Locale, copy: BilingualText): string {
  return locale === 'en' ? copy.en : copy.es;
}

function makeFinding(
  locale: Locale,
  params: {
    id: string;
    checkId: ScanCheckId;
    category: FindingCategory;
    severity: FindingSeverity;
    title: BilingualText;
    description: BilingualText;
    evidence: string | null;
    recommendation: BilingualText;
    scoreDeduction: number;
  },
): ScanFinding {
  return {
    id: params.id,
    checkId: params.checkId,
    category: params.category,
    severity: params.severity,
    title: t(locale, params.title),
    description: t(locale, params.description),
    evidence: params.evidence,
    recommendation: t(locale, params.recommendation),
    scoreDeduction: params.scoreDeduction,
  };
}

function evaluateSecurityHeaders(
  headers: Headers,
  locale: Locale,
): { summary: ScanHeaderSummary[]; findings: ScanFinding[] } {
  const summary: ScanHeaderSummary[] = TRACKED_SECURITY_HEADERS.map((name) => {
    const value = headers.get(name)?.trim() ?? null;
    return {
      name,
      present: Boolean(value),
      value: value || null,
    };
  });

  const findings: ScanFinding[] = [];
  const csp = headers.get('content-security-policy')?.trim() ?? null;
  const cspReportOnly =
    headers.get('content-security-policy-report-only')?.trim() ?? null;
  const hsts = headers.get('strict-transport-security')?.trim() ?? null;
  const xfo = headers.get('x-frame-options')?.trim() ?? null;
  const xcto = headers.get('x-content-type-options')?.trim() ?? null;
  const rp = headers.get('referrer-policy')?.trim() ?? null;
  const pp = headers.get('permissions-policy')?.trim() ?? null;

  // 1. CSP
  if (!csp && !cspReportOnly) {
    findings.push(
      makeFinding(locale, {
        id: 'header-csp',
        checkId: 'header-csp',
        category: 'headers',
        severity: 'high',
        title: {
          es: 'Falta cabecera Content-Security-Policy (CSP)',
          en: 'Missing Content-Security-Policy (CSP) header',
        },
        description: {
          es: 'El documento HTML no define una política CSP activa para mitigar ejecución de scripts inyectados (XSS).',
          en: 'The HTML response does not enforce an active CSP policy to mitigate cross-site scripting (XSS).',
        },
        evidence: null,
        recommendation: {
          es: "Configura Content-Security-Policy con default-src 'self', script-src restringido por nonce o hash y frame-ancestors 'none'.",
          en: "Configure Content-Security-Policy with default-src 'self', nonce/hash-scoped script-src, and frame-ancestors 'none'.",
        },
        scoreDeduction: 15,
      }),
    );
  } else if (!csp && cspReportOnly) {
    findings.push(
      makeFinding(locale, {
        id: 'header-csp',
        checkId: 'header-csp',
        category: 'headers',
        severity: 'medium',
        title: {
          es: 'CSP configurada solo en modo Report-Only',
          en: 'CSP configured in Report-Only mode only',
        },
        description: {
          es: 'La cabecera Content-Security-Policy-Report-Only monitoriza infracciones pero no bloquea scripts no autorizados.',
          en: 'Content-Security-Policy-Report-Only logs violations without blocking unauthorized scripts.',
        },
        evidence: `Content-Security-Policy-Report-Only: ${cspReportOnly.slice(0, 140)}`,
        recommendation: {
          es: 'Promueve la política probada a la cabecera Content-Security-Policy en modo de bloqueo.',
          en: 'Promote the validated policy to an enforcing Content-Security-Policy header.',
        },
        scoreDeduction: 7,
      }),
    );
  } else if (csp) {
    const scriptDirectiveMatch = /(?:^|;)\s*(?:script-src|default-src)\s+([^;]+)/i.exec(
      csp,
    );
    const scriptSource = scriptDirectiveMatch?.[1] ?? '';
    const hasWeakDirective =
      /'unsafe-inline'|'unsafe-eval'|\*/i.test(scriptSource) ||
      /'unsafe-inline'|'unsafe-eval'/i.test(csp);
    if (hasWeakDirective) {
      findings.push(
        makeFinding(locale, {
          id: 'header-csp',
          checkId: 'header-csp',
          category: 'headers',
          severity: 'medium',
          title: {
            es: 'Content-Security-Policy permisiva (unsafe-inline / unsafe-eval)',
            en: 'Permissive Content-Security-Policy (unsafe-inline / unsafe-eval)',
          },
          description: {
            es: 'La CSP activa permite directivas inseguras en scripts que reducen la protección frente a XSS.',
            en: 'The active CSP permits unsafe script directives that weaken XSS protection.',
          },
          evidence: `Content-Security-Policy: ${csp.slice(0, 140)}`,
          recommendation: {
            es: "Elimina 'unsafe-inline' y 'unsafe-eval' de script-src usando nonces o hashes SHA-256.",
            en: "Remove 'unsafe-inline' and 'unsafe-eval' from script-src by adopting nonces or SHA-256 hashes.",
          },
          scoreDeduction: 7,
        }),
      );
    } else {
      findings.push(
        makeFinding(locale, {
          id: 'header-csp',
          checkId: 'header-csp',
          category: 'headers',
          severity: 'pass',
          title: {
            es: 'Content-Security-Policy activa y restrictiva',
            en: 'Enforcing and restrictive Content-Security-Policy',
          },
          description: {
            es: 'La respuesta incluye una política CSP activa sin directivas permisivas en script-src.',
            en: 'The response enforces a CSP header without permissive script-src directives.',
          },
          evidence: `Content-Security-Policy: ${csp.slice(0, 140)}`,
          recommendation: {
            es: 'Mantén la política CSP bajo revisión continua en CI al añadir nuevos orígenes.',
            en: 'Keep CSP directives covered in CI whenever adding third-party origins.',
          },
          scoreDeduction: 0,
        }),
      );
    }
  }

  // 2. HSTS
  if (!hsts) {
    findings.push(
      makeFinding(locale, {
        id: 'header-hsts',
        checkId: 'header-hsts',
        category: 'headers',
        severity: 'medium',
        title: {
          es: 'Falta cabecera Strict-Transport-Security (HSTS)',
          en: 'Missing Strict-Transport-Security (HSTS) header',
        },
        description: {
          es: 'Sin HSTS, el navegador puede intentar conexiones HTTP iniciales antes de redirigir a HTTPS.',
          en: 'Without HSTS, browsers may attempt initial plaintext HTTP connections susceptible to downgrade attacks.',
        },
        evidence: null,
        recommendation: {
          es: 'Añade Strict-Transport-Security: max-age=31536000; includeSubDomains.',
          en: 'Add Strict-Transport-Security: max-age=31536000; includeSubDomains.',
        },
        scoreDeduction: 12,
      }),
    );
  } else {
    const maxAgeMatch = /max-age\s*=\s*(\d+)/i.exec(hsts);
    const maxAge = maxAgeMatch ? Number.parseInt(maxAgeMatch[1], 10) : 0;
    if (!Number.isFinite(maxAge) || maxAge < MIN_HSTS_MAX_AGE) {
      findings.push(
        makeFinding(locale, {
          id: 'header-hsts',
          checkId: 'header-hsts',
          category: 'headers',
          severity: 'low',
          title: {
            es: 'Strict-Transport-Security con max-age insuficiente',
            en: 'Strict-Transport-Security max-age too short',
          },
          description: {
            es: 'El valor max-age de HSTS es inferior a 180 días (15552000 segundos).',
            en: 'The HSTS max-age value is below 180 days (15552000 seconds).',
          },
          evidence: `Strict-Transport-Security: ${hsts}`,
          recommendation: {
            es: 'Incrementa max-age a al menos 31536000 (1 año) con includeSubDomains.',
            en: 'Increase max-age to at least 31536000 (1 year) with includeSubDomains.',
          },
          scoreDeduction: 6,
        }),
      );
    } else {
      findings.push(
        makeFinding(locale, {
          id: 'header-hsts',
          checkId: 'header-hsts',
          category: 'headers',
          severity: 'pass',
          title: {
            es: 'Strict-Transport-Security (HSTS) correcta',
            en: 'Strict-Transport-Security (HSTS) properly configured',
          },
          description: {
            es: 'HSTS fuerza HTTPS durante al menos 6 meses.',
            en: 'HSTS enforces HTTPS pinning for at least 6 months.',
          },
          evidence: `Strict-Transport-Security: ${hsts}`,
          recommendation: {
            es: 'Sin cambios necesarios; considera preload si todos los subdominios soportan HTTPS.',
            en: 'No changes required; optionally enable preload once all subdomains support HTTPS.',
          },
          scoreDeduction: 0,
        }),
      );
    }
  }

  // 3. Anti-clickjacking (X-Frame-Options or CSP frame-ancestors)
  const normalizedXfo = xfo?.toUpperCase() ?? '';
  const hasValidXfo =
    normalizedXfo === 'DENY' || normalizedXfo === 'SAMEORIGIN';
  const hasFrameAncestors =
    Boolean(csp) &&
    /(?:^|;)\s*frame-ancestors\s+[^;]+/i.test(csp ?? '') &&
    !/(?:^|;)\s*frame-ancestors\s+\*/i.test(csp ?? '');

  if (hasValidXfo || hasFrameAncestors) {
    findings.push(
      makeFinding(locale, {
        id: 'header-frame',
        checkId: 'header-frame',
        category: 'headers',
        severity: 'pass',
        title: {
          es: 'Protección anti-clickjacking activa',
          en: 'Clickjacking protection enabled',
        },
        description: {
          es: 'La respuesta restringe el embebido en iframes mediante X-Frame-Options o frame-ancestors.',
          en: 'Iframe embedding is restricted via X-Frame-Options or CSP frame-ancestors.',
        },
        evidence: xfo
          ? `X-Frame-Options: ${xfo}`
          : 'CSP frame-ancestors directive present',
        recommendation: {
          es: 'Mantén DENY o SAMEORIGIN salvo embeds explícitamente autorizados.',
          en: 'Keep DENY or SAMEORIGIN unless explicit partner embeds are required.',
        },
        scoreDeduction: 0,
      }),
    );
  } else {
    findings.push(
      makeFinding(locale, {
        id: 'header-frame',
        checkId: 'header-frame',
        category: 'headers',
        severity: 'medium',
        title: {
          es: 'Falta protección contra clickjacking',
          en: 'Missing clickjacking protection',
        },
        description: {
          es: 'No se detecta X-Frame-Options (DENY/SAMEORIGIN) ni directiva CSP frame-ancestors.',
          en: 'Neither X-Frame-Options (DENY/SAMEORIGIN) nor CSP frame-ancestors is configured.',
        },
        evidence: xfo ? `X-Frame-Options: ${xfo}` : null,
        recommendation: {
          es: "Añade X-Frame-Options: DENY y frame-ancestors 'none' en tu CSP.",
          en: "Set X-Frame-Options: DENY and frame-ancestors 'none' in CSP.",
        },
        scoreDeduction: 10,
      }),
    );
  }

  // 4. X-Content-Type-Options
  if (xcto?.toLowerCase() === 'nosniff') {
    findings.push(
      makeFinding(locale, {
        id: 'header-nosniff',
        checkId: 'header-nosniff',
        category: 'headers',
        severity: 'pass',
        title: {
          es: 'X-Content-Type-Options: nosniff activo',
          en: 'X-Content-Type-Options: nosniff enabled',
        },
        description: {
          es: 'Previene que el navegador interprete tipos MIME arbitrarios (MIME sniffing).',
          en: 'Prevents browsers from MIME-sniffing responses away from declared Content-Type.',
        },
        evidence: `X-Content-Type-Options: ${xcto}`,
        recommendation: {
          es: 'Configuración correcta.',
          en: 'Configuration verified.',
        },
        scoreDeduction: 0,
      }),
    );
  } else {
    findings.push(
      makeFinding(locale, {
        id: 'header-nosniff',
        checkId: 'header-nosniff',
        category: 'headers',
        severity: 'low',
        title: {
          es: 'Falta X-Content-Type-Options: nosniff',
          en: 'Missing X-Content-Type-Options: nosniff',
        },
        description: {
          es: 'La ausencia de nosniff permite que ciertos navegadores infieran tipos MIME ejecutables.',
          en: 'Missing nosniff allows browsers to guess content types and potentially execute uploaded assets.',
        },
        evidence: xcto ? `X-Content-Type-Options: ${xcto}` : null,
        recommendation: {
          es: 'Incluye X-Content-Type-Options: nosniff en todas las respuestas.',
          en: 'Send X-Content-Type-Options: nosniff on all responses.',
        },
        scoreDeduction: 6,
      }),
    );
  }

  // 5. Referrer-Policy
  if (rp && rp.toLowerCase() !== 'unsafe-url') {
    findings.push(
      makeFinding(locale, {
        id: 'header-referrer',
        checkId: 'header-referrer',
        category: 'headers',
        severity: 'pass',
        title: {
          es: 'Referrer-Policy configurada',
          en: 'Referrer-Policy configured',
        },
        description: {
          es: 'Limita la fuga de rutas o tokens en URL hacia sitios externos.',
          en: 'Limits leakage of paths or URL parameters to third-party origins.',
        },
        evidence: `Referrer-Policy: ${rp}`,
        recommendation: {
          es: 'Configuración correcta.',
          en: 'Configuration verified.',
        },
        scoreDeduction: 0,
      }),
    );
  } else {
    findings.push(
      makeFinding(locale, {
        id: 'header-referrer',
        checkId: 'header-referrer',
        category: 'headers',
        severity: 'low',
        title: {
          es: 'Falta cabecera Referrer-Policy segura',
          en: 'Missing secure Referrer-Policy header',
        },
        description: {
          es: 'Sin Referrer-Policy restrictiva, rutas con parámetros sensibles pueden filtrarse en el header Referer.',
          en: 'Without a restrictive Referrer-Policy, sensitive URL query strings may leak via Referer headers.',
        },
        evidence: rp ? `Referrer-Policy: ${rp}` : null,
        recommendation: {
          es: 'Configura Referrer-Policy: strict-origin-when-cross-origin.',
          en: 'Configure Referrer-Policy: strict-origin-when-cross-origin.',
        },
        scoreDeduction: 5,
      }),
    );
  }

  // 6. Permissions-Policy
  if (pp) {
    findings.push(
      makeFinding(locale, {
        id: 'header-permissions',
        checkId: 'header-permissions',
        category: 'headers',
        severity: 'pass',
        title: {
          es: 'Permissions-Policy declarada',
          en: 'Permissions-Policy declared',
        },
        description: {
          es: 'Restringe el acceso de scripts a APIs del navegador como cámara, micrófono o geolocalización.',
          en: 'Restricts browser feature access such as camera, microphone, and geolocation.',
        },
        evidence: `Permissions-Policy: ${pp.slice(0, 120)}`,
        recommendation: {
          es: 'Configuración correcta.',
          en: 'Configuration verified.',
        },
        scoreDeduction: 0,
      }),
    );
  } else {
    findings.push(
      makeFinding(locale, {
        id: 'header-permissions',
        checkId: 'header-permissions',
        category: 'headers',
        severity: 'low',
        title: {
          es: 'Falta cabecera Permissions-Policy',
          en: 'Missing Permissions-Policy header',
        },
        description: {
          es: 'No se deshabilitan explícitamente APIs sensibles del navegador para el origen ni embeds.',
          en: 'Browser hardware and sensor APIs are not explicitly restricted via Permissions-Policy.',
        },
        evidence: null,
        recommendation: {
          es: 'Añade Permissions-Policy: camera=(), microphone=(), geolocation=().',
          en: 'Add Permissions-Policy: camera=(), microphone=(), geolocation=().',
        },
        scoreDeduction: 4,
      }),
    );
  }

  return { summary, findings };
}

function isExcludedAnalyticsHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return EXCLUDED_ANALYTICS_HOSTS.some(
    (excluded) => lower === excluded || lower.includes(excluded),
  );
}

async function extractCandidateBundleUrls(
  html: string,
  baseUrl: string,
  maxBundles: number,
  dnsLookup?: ScanOptions['dnsLookup'],
  locale: Locale = 'es',
): Promise<string[]> {
  const scriptRegex =
    /<script\b[^>]*\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/gi;
  const seen = new Set<string>();
  const candidates: string[] = [];

  for (const match of html.matchAll(scriptRegex)) {
    if (candidates.length >= maxBundles) {
      break;
    }
    const rawSrc = (match[1] ?? match[2] ?? match[3] ?? '').trim();
    if (!rawSrc || rawSrc.startsWith('data:') || rawSrc.startsWith('javascript:')) {
      continue;
    }

    let resolved: URL;
    try {
      resolved = new URL(rawSrc, baseUrl);
    } catch {
      continue;
    }

    if (isExcludedAnalyticsHost(resolved.hostname)) {
      continue;
    }

    const normalized = resolved.toString();
    if (seen.has(normalized)) {
      continue;
    }
    seen.add(normalized);

    try {
      await assertSafePublicHttpsUrl(normalized, { dnsLookup, locale });
      candidates.push(normalized);
    } catch {
      // Skip non-HTTPS or SSRF-blocked external script sources safely.
    }
  }

  return candidates;
}

function isValidSourceMapJson(body: string): boolean {
  try {
    const parsed: unknown = JSON.parse(body);
    if (typeof parsed !== 'object' || parsed === null) {
      return false;
    }
    const candidate = parsed as { version?: unknown; sources?: unknown };
    return (
      typeof candidate.version === 'number' && Array.isArray(candidate.sources)
    );
  } catch {
    return false;
  }
}

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  const parts = token.split('.');
  if (parts.length !== 3) {
    return null;
  }
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    const jsonText = Buffer.from(padded, 'base64').toString('utf8');
    const parsed: unknown = JSON.parse(jsonText);
    return typeof parsed === 'object' && parsed !== null
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

interface DetectedSecret {
  readonly label: BilingualText;
  readonly redacted: string;
  readonly source: string;
}

const DIRECT_SECRET_RULES: readonly {
  readonly pattern: RegExp;
  readonly label: BilingualText;
}[] = [
  {
    pattern: /\bsk_live_[A-Za-z0-9]{16,}\b/g,
    label: {
      es: 'Clave secreta Stripe Live (sk_live_)',
      en: 'Stripe Live secret key (sk_live_)',
    },
  },
  {
    pattern: /\brk_live_[A-Za-z0-9]{16,}\b/g,
    label: {
      es: 'Clave restringida Stripe Live (rk_live_)',
      en: 'Stripe Live restricted key (rk_live_)',
    },
  },
  {
    pattern: /\bsk-(?:proj|svcacct|admin)-[A-Za-z0-9_-]{20,}\b/g,
    label: {
      es: 'Clave de API OpenAI de servidor',
      en: 'OpenAI server API key',
    },
  },
  {
    pattern: /\bsk-ant-[A-Za-z0-9_-]{20,}\b/g,
    label: {
      es: 'Clave de API Anthropic (sk-ant-)',
      en: 'Anthropic API key (sk-ant-)',
    },
  },
  {
    pattern: /\bghp_[A-Za-z0-9]{20,}\b/g,
    label: {
      es: 'Token personal de GitHub (ghp_)',
      en: 'GitHub personal access token (ghp_)',
    },
  },
  {
    pattern: /\bgithub_pat_[A-Za-z0-9_]{20,}\b/g,
    label: {
      es: 'Token fine-grained de GitHub (github_pat_)',
      en: 'GitHub fine-grained PAT (github_pat_)',
    },
  },
  {
    pattern: /\bxox[bp]-[A-Za-z0-9-]{16,}\b/g,
    label: {
      es: 'Token de Slack (xoxb/xoxp)',
      en: 'Slack workspace token (xoxb/xoxp)',
    },
  },
  {
    pattern: /\bsb_secret_[A-Za-z0-9_-]{16,}\b/g,
    label: {
      es: 'Clave secreta de Supabase (sb_secret_)',
      en: 'Supabase secret key (sb_secret_)',
    },
  },
];

function inspectArtifactsForSecrets(
  artifacts: readonly { readonly source: string; readonly content: string }[],
  locale: Locale,
): ScanFinding[] {
  const seenSecrets = new Set<string>();
  const criticalSecrets: DetectedSecret[] = [];
  let supabaseUrl: string | null = null;
  let supabaseAnonRedacted: string | null = null;
  let supabaseSource: string | null = null;

  for (const artifact of artifacts) {
    const { content, source } = artifact;

    for (const rule of DIRECT_SECRET_RULES) {
      for (const match of content.matchAll(
        new RegExp(rule.pattern.source, rule.pattern.flags),
      )) {
        const raw = match[0];
        if (!seenSecrets.has(raw)) {
          seenSecrets.add(raw);
          criticalSecrets.push({
            label: rule.label,
            redacted: redactSecret(raw),
            source,
          });
        }
      }
    }

    const serviceRoleAssignRegex =
      /SUPABASE_SERVICE_ROLE(?:_KEY)?\s*[:=]\s*["']([^"'\s]{16,})["']/g;
    for (const match of content.matchAll(serviceRoleAssignRegex)) {
      const raw = match[1];
      if (raw && !seenSecrets.has(raw)) {
        seenSecrets.add(raw);
        criticalSecrets.push({
          label: {
            es: 'Clave SUPABASE_SERVICE_ROLE asignada en cliente',
            en: 'Client-exposed SUPABASE_SERVICE_ROLE secret',
          },
          redacted: redactSecret(raw),
          source,
        });
      }
    }

    const jwtRegex =
      /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g;
    for (const match of content.matchAll(jwtRegex)) {
      const token = match[0];
      const payload = decodeJwtPayload(token);
      if (!payload) {
        continue;
      }
      if (payload.role === 'service_role' && !seenSecrets.has(token)) {
        seenSecrets.add(token);
        criticalSecrets.push({
          label: {
            es: 'JWT con privilegios service_role expuesto',
            en: 'Privileged service_role JWT exposed',
          },
          redacted: redactSecret(token),
          source,
        });
      } else if (payload.role === 'anon' && !supabaseAnonRedacted) {
        supabaseAnonRedacted = redactSecret(token);
        supabaseSource = source;
      }
    }

    if (!supabaseUrl) {
      const sbUrlMatch = /https:\/\/[a-z0-9-]+\.supabase\.co\b/i.exec(content);
      if (sbUrlMatch) {
        supabaseUrl = sbUrlMatch[0];
      }
    }

    if (!supabaseAnonRedacted) {
      const sbPubMatch = /\bsb_publishable_[A-Za-z0-9_-]{12,}\b/.exec(content);
      if (sbPubMatch) {
        supabaseAnonRedacted = redactSecret(sbPubMatch[0]);
        supabaseSource = source;
      }
    }
  }

  const findings: ScanFinding[] = [];

  criticalSecrets.forEach((secret, index) => {
    findings.push(
      makeFinding(locale, {
        id: `exposed-secret-${index + 1}`,
        checkId: 'exposed-secret',
        category: 'secrets',
        severity: 'critical',
        title: {
          es: `Secreto de servidor expuesto: ${secret.label.es}`,
          en: `Exposed server secret: ${secret.label.en}`,
        },
        description: {
          es: 'Se detectó una credencial privilegiada accesible públicamente en el HTML o bundle JavaScript del cliente.',
          en: 'A privileged server credential was found publicly embedded in the client HTML or JavaScript bundle.',
        },
        evidence: `${secret.redacted} (${secret.source})`,
        recommendation: {
          es: 'Revoca y rota inmediatamente la credencial comprometida, muévela a variables de entorno exclusivas de servidor y limpia el historial del bundle.',
          en: 'Revoke and rotate the compromised key immediately, move it to server-only environment variables, and redeploy clean bundles.',
        },
        scoreDeduction: 40,
      }),
    );
  });

  if (supabaseUrl && supabaseAnonRedacted) {
    findings.push(
      makeFinding(locale, {
        id: 'supabase-anon-exposure',
        checkId: 'supabase-anon-exposure',
        category: 'secrets',
        severity: 'medium',
        title: {
          es: 'Proyecto Supabase y clave pública detectados en bundle cliente',
          en: 'Supabase URL and public anon key detected in client bundle',
        },
        description: {
          es: 'El bundle expone la URL del proyecto Supabase junto con la clave anon/publishable, lo que permite consultar la API REST pública si falta RLS.',
          en: 'The bundle exposes a Supabase project URL alongside an anon/publishable key, allowing direct public REST calls unless RLS is enforced.',
        },
        evidence: `${supabaseUrl} · ${supabaseAnonRedacted} (${supabaseSource ?? 'bundle'})`,
        recommendation: {
          es: 'Verifica que todas las tablas en el esquema public tengan activado ENABLE ROW LEVEL SECURITY con políticas estrictas por auth.uid().',
          en: 'Verify every table in the public schema enforces ENABLE ROW LEVEL SECURITY with strict auth.uid() policies.',
        },
        scoreDeduction: 5,
      }),
    );
  }

  if (criticalSecrets.length === 0) {
    findings.push(
      makeFinding(locale, {
        id: 'secrets-clean',
        checkId: 'secrets-clean',
        category: 'secrets',
        severity: 'pass',
        title: {
          es: 'Sin secretos de servidor expuestos en bundles inspeccionados',
          en: 'No server secrets exposed in inspected bundles',
        },
        description: {
          es: 'No se detectaron claves privadas de Stripe, OpenAI, Anthropic, GitHub, Slack ni tokens service_role en el HTML o JS públicos.',
          en: 'No Stripe, OpenAI, Anthropic, GitHub, Slack, or service_role keys were found in the inspected HTML or JS bundles.',
        },
        evidence: null,
        recommendation: {
          es: 'Mantén reglas de escaneo de secretos en pre-commit y CI.',
          en: 'Keep automated secret scanning enabled in pre-commit hooks and CI.',
        },
        scoreDeduction: 0,
      }),
    );
  }

  return findings;
}

function extractSetCookieHeaders(headers: Headers): string[] {
  const withGetSetCookie = headers as Headers & {
    getSetCookie?: () => string[];
  };
  if (typeof withGetSetCookie.getSetCookie === 'function') {
    const cookies = withGetSetCookie.getSetCookie();
    if (cookies.length > 0) {
      return cookies;
    }
  }
  const combined = headers.get('set-cookie');
  if (!combined) {
    return [];
  }
  return combined
    .split(/,(?=[^;,]+=)/)
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function evaluateCookies(headers: Headers, locale: Locale): ScanFinding {
  const rawCookies = extractSetCookieHeaders(headers);
  const issues: string[] = [];

  for (const rawCookie of rawCookies) {
    const parts = rawCookie.split(';').map((part) => part.trim());
    const nameValue = parts[0] ?? '';
    const eqIndex = nameValue.indexOf('=');
    const cookieName = (
      eqIndex >= 0 ? nameValue.slice(0, eqIndex) : nameValue
    ).trim();
    if (!cookieName) {
      continue;
    }

    const attrs = parts.slice(1).map((attr) => attr.toLowerCase());
    const hasSecure = attrs.includes('secure');
    const hasHttpOnly = attrs.includes('httponly');
    const hasSameSite = attrs.some((attr) => attr.startsWith('samesite='));
    const isSessionCookie = /(?:session|sess|token|auth|jwt|sid|csrf)/i.test(
      cookieName,
    );

    const missingAttrs: string[] = [];
    if (!hasSecure) missingAttrs.push('Secure');
    if (isSessionCookie && !hasHttpOnly) missingAttrs.push('HttpOnly');
    if (!hasSameSite) missingAttrs.push('SameSite');

    if (missingAttrs.length > 0) {
      issues.push(`${cookieName} (${missingAttrs.join(', ')})`);
    }
  }

  if (issues.length > 0) {
    return makeFinding(locale, {
      id: 'cookie-hygiene',
      checkId: 'cookie-hygiene',
      category: 'cookies',
      severity: 'medium',
      title: {
        es: 'Cookies emitidas sin atributos de seguridad completos',
        en: 'Cookies issued without full security attributes',
      },
      description: {
        es: 'Una o más cookies carecen de Secure, SameSite o HttpOnly en cookies de sesión/autenticación.',
        en: 'One or more cookies omit Secure, SameSite, or HttpOnly on session/authentication cookies.',
      },
      evidence: issues.join('; '),
      recommendation: {
        es: 'Configura Secure, HttpOnly (para sesión/auth) y SameSite=Lax o Strict en todas las cookies sensibles.',
        en: 'Set Secure, HttpOnly (for session/auth cookies), and SameSite=Lax or Strict on sensitive cookies.',
      },
      scoreDeduction: 8,
    });
  }

  return makeFinding(locale, {
    id: 'cookie-hygiene',
    checkId: 'cookie-hygiene',
    category: 'cookies',
    severity: 'pass',
    title: {
      es:
        rawCookies.length > 0
          ? 'Atributos de cookies de sesión verificados'
          : 'Sin cookies inseguras emitidas en la respuesta inicial',
      en:
        rawCookies.length > 0
          ? 'Session cookie security attributes verified'
          : 'No insecure cookies issued on initial response',
    },
    description: {
      es: 'No se detectaron cookies sin atributos Secure, SameSite o HttpOnly requeridos.',
      en: 'No cookies missing required Secure, SameSite, or HttpOnly attributes were observed.',
    },
    evidence: null,
    recommendation: {
      es: 'Mantén los flags Secure, HttpOnly y SameSite al renovar cookies de autenticación.',
      en: 'Keep Secure, HttpOnly, and SameSite flags enforced whenever issuing session cookies.',
    },
    scoreDeduction: 0,
  });
}

async function checkSecurityTxt(
  finalUrl: string,
  options: {
    transport: PassiveTransport;
    timeoutMs: number;
    deadlineAt: number;
    maxBytes: number;
    dnsLookup?: ScanOptions['dnsLookup'];
    locale: Locale;
  },
): Promise<{ found: boolean; finding: ScanFinding }> {
  const { transport, timeoutMs, deadlineAt, maxBytes, dnsLookup, locale } =
    options;
  let found = false;

  const remainingBudget = deadlineAt - Date.now();
  if (remainingBudget > 0) {
    try {
      const secTxtUrl = new URL('/.well-known/security.txt', finalUrl).toString();
      await assertSafePublicHttpsUrl(secTxtUrl, { dnsLookup, locale });
      const handle = await fetchPassiveGet(
        secTxtUrl,
        transport,
        Math.min(timeoutMs, remainingBudget),
        locale,
      );
      try {
        if (handle.response.status === 200) {
          const contentType =
            handle.response.headers.get('content-type')?.toLowerCase() ?? '';
          const body = await readTruncatedText(
            handle.response,
            Math.min(maxBytes, 64 * 1024),
            {
              signal: handle.signal,
              isTimedOut: handle.isTimedOut,
              locale,
            },
          );
          const looksLikeHtml =
            contentType.includes('text/html') ||
            /^\s*(?:<!doctype\s+html|<html)/i.test(body);
          if (!looksLikeHtml && /^Contact:/im.test(body)) {
            found = true;
          }
        } else {
          await cancelResponseBody(handle.response);
        }
      } finally {
        handle.dispose();
      }
    } catch {
      found = false;
    }
  }

  if (found) {
    return {
      found: true,
      finding: makeFinding(locale, {
        id: 'security-txt',
        checkId: 'security-txt',
        category: 'security_txt',
        severity: 'pass',
        title: {
          es: 'Archivo /.well-known/security.txt disponible',
          en: '/.well-known/security.txt available',
        },
        description: {
          es: 'El dominio publica un canal RFC 9116 válido para divulgación responsable de vulnerabilidades.',
          en: 'The domain publishes a valid RFC 9116 vulnerability disclosure contact file.',
        },
        evidence: new URL('/.well-known/security.txt', finalUrl).toString(),
        recommendation: {
          es: 'Verifica periódicamente la fecha Expires del archivo security.txt.',
          en: 'Keep the Expires directive in security.txt updated periodically.',
        },
        scoreDeduction: 0,
      }),
    };
  }

  return {
    found: false,
    finding: makeFinding(locale, {
      id: 'security-txt',
      checkId: 'security-txt',
      category: 'security_txt',
      severity: 'low',
      title: {
        es: 'No se encontró /.well-known/security.txt',
        en: '/.well-known/security.txt not found',
      },
      description: {
        es: 'No hay un archivo RFC 9116 con campo Contact: para reportar vulnerabilidades de forma segura.',
        en: 'No RFC 9116 security.txt file with a Contact: field was found for responsible disclosure.',
      },
      evidence: null,
      recommendation: {
        es: 'Publica /.well-known/security.txt en texto plano con Contact: mailto:security@tu-dominio.com.',
        en: 'Serve /.well-known/security.txt as text/plain with a Contact: mailto:security@your-domain.com entry.',
      },
      scoreDeduction: 3,
    }),
  };
}

/**
 * Performs a passive, SSRF-protected HTTPS security audit against a public web deployment.
 */
export async function scanTargetUrl(
  rawUrl: string,
  options: ScanOptions = {},
): Promise<ScanReport> {
  const startedAt = Date.now();
  const locale: Locale = options.locale === 'en' ? 'en' : 'es';
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const totalBudgetMs =
    options.totalTimeoutMs ?? Math.max(timeoutMs * 2, 10_000);
  const deadlineAt = startedAt + totalBudgetMs;
  const maxHtmlBytes = options.maxHtmlBytes ?? DEFAULT_MAX_BYTES;
  const maxBundleBytes = options.maxBundleBytes ?? DEFAULT_MAX_BYTES;
  const maxBundles = options.maxBundles ?? DEFAULT_MAX_BUNDLES;
  const maxRedirects = options.maxRedirects ?? DEFAULT_MAX_REDIRECTS;
  const dnsLookup = options.dnsLookup;
  const transport: PassiveTransport = {
    fetchFn: options.fetchFn,
    dnsLookup,
  };

  let currentUrl = await assertSafePublicHttpsUrl(rawUrl, {
    dnsLookup,
    locale,
  });
  const targetUrl = currentUrl.toString();
  let redirectCount = 0;
  let mainHandle: PassiveFetchHandle;

  while (true) {
    const remainingBudget = deadlineAt - Date.now();
    if (remainingBudget <= 0) {
      throw new ScanError(
        'UPSTREAM_TIMEOUT',
        getLocalizedError(locale, 'UPSTREAM_TIMEOUT'),
        504,
      );
    }

    const handle = await fetchPassiveGet(
      currentUrl.toString(),
      transport,
      Math.min(timeoutMs, remainingBudget),
      locale,
    );

    if (REDIRECT_STATUSES.has(handle.response.status)) {
      const location = handle.response.headers.get('location');
      if (!location) {
        mainHandle = handle;
        break;
      }
      await cancelResponseBody(handle.response);
      handle.dispose();
      redirectCount += 1;
      if (redirectCount > maxRedirects) {
        throw new ScanError(
          'TOO_MANY_REDIRECTS',
          getLocalizedError(locale, 'TOO_MANY_REDIRECTS'),
          422,
        );
      }

      let nextRaw: string;
      try {
        nextRaw = new URL(location, currentUrl).toString();
      } catch {
        throw new ScanError(
          'INVALID_URL',
          getLocalizedError(locale, 'INVALID_URL'),
          400,
        );
      }
      currentUrl = await assertSafePublicHttpsUrl(nextRaw, {
        dnsLookup,
        locale,
      });
      continue;
    }

    mainHandle = handle;
    break;
  }

  const finalUrl = currentUrl.toString();
  const mainStatus = mainHandle.response.status;
  const mainHeaders = mainHandle.response.headers;
  let html: string;
  try {
    html = await readTruncatedText(mainHandle.response, maxHtmlBytes, {
      signal: mainHandle.signal,
      isTimedOut: mainHandle.isTimedOut,
      locale,
    });
  } finally {
    mainHandle.dispose();
  }

  const { summary: headers, findings: headerFindings } = evaluateSecurityHeaders(
    mainHeaders,
    locale,
  );

  const bundleUrls = await extractCandidateBundleUrls(
    html,
    finalUrl,
    maxBundles,
    dnsLookup,
    locale,
  );

  const inspectedBundles: string[] = [];
  const bundleContents: { source: string; content: string }[] = [];
  const leakedSourceMaps = new Set<string>();

  const inlineMapRegex =
    /[#@]\s*sourceMappingURL\s*=\s*data:application\/json[^\s'"]*/i;
  if (inlineMapRegex.test(html)) {
    leakedSourceMaps.add(`inline data URL (${finalUrl})`);
  }

  for (const bundleUrl of bundleUrls) {
    const bundleBudget = deadlineAt - Date.now();
    if (bundleBudget <= 0) {
      break;
    }
    try {
      const bundleHandle = await fetchPassiveGet(
        bundleUrl,
        transport,
        Math.min(timeoutMs, bundleBudget),
        locale,
      );
      let bundleText: string;
      try {
        if (
          bundleHandle.response.status < 200 ||
          bundleHandle.response.status >= 300
        ) {
          await cancelResponseBody(bundleHandle.response);
          continue;
        }
        bundleText = await readTruncatedText(
          bundleHandle.response,
          maxBundleBytes,
          {
            signal: bundleHandle.signal,
            isTimedOut: bundleHandle.isTimedOut,
            locale,
          },
        );
      } finally {
        bundleHandle.dispose();
      }
      inspectedBundles.push(bundleUrl);
      bundleContents.push({ source: bundleUrl, content: bundleText });

      if (inlineMapRegex.test(bundleText)) {
        leakedSourceMaps.add(`inline data URL (${bundleUrl})`);
        continue;
      }

      const mapDirectiveMatch =
        /[#@]\s*sourceMappingURL\s*=\s*([^\s'"]+)/i.exec(bundleText);
      const mapCandidate = mapDirectiveMatch
        ? new URL(mapDirectiveMatch[1], bundleUrl).toString()
        : `${bundleUrl.split(/[?#]/)[0]}.map`;

      const mapBudget = deadlineAt - Date.now();
      if (mapBudget <= 0) {
        break;
      }
      try {
        await assertSafePublicHttpsUrl(mapCandidate, { dnsLookup, locale });
        const mapHandle = await fetchPassiveGet(
          mapCandidate,
          transport,
          Math.min(timeoutMs, mapBudget),
          locale,
        );
        try {
          if (mapHandle.response.status === 200) {
            const mapBody = await readTruncatedText(
              mapHandle.response,
              maxBundleBytes,
              {
                signal: mapHandle.signal,
                isTimedOut: mapHandle.isTimedOut,
                locale,
              },
            );
            if (isValidSourceMapJson(mapBody)) {
              leakedSourceMaps.add(mapCandidate);
            }
          } else {
            await cancelResponseBody(mapHandle.response);
          }
        } finally {
          mapHandle.dispose();
        }
      } catch {
        // Ignore unreachable or blocked source map candidates safely.
      }
    } catch {
      // Skip bundle errors without aborting the entire passive audit.
    }
  }

  const sourceMapFinding =
    leakedSourceMaps.size > 0
      ? makeFinding(locale, {
          id: 'source-maps',
          checkId: 'source-maps',
          category: 'source_maps',
          severity: 'high',
          title: {
            es: 'Source maps de producción accesibles públicamente',
            en: 'Production source maps publicly accessible',
          },
          description: {
            es: 'Los archivos .js.map exponen el código fuente original, rutas internas y lógica de negocio en el navegador.',
            en: 'Accessible .js.map files expose original TypeScript/React source code and internal module structure.',
          },
          evidence: Array.from(leakedSourceMaps).join(', '),
          recommendation: {
            es: 'Desactiva productionBrowserSourceMaps en Next.js/Vite o bloquea el acceso público a *.map en el CDN.',
            en: 'Disable public production source maps in Next.js/Vite or restrict *.map access to internal observability tools.',
          },
          scoreDeduction: 18,
        })
      : makeFinding(locale, {
          id: 'source-maps',
          checkId: 'source-maps',
          category: 'source_maps',
          severity: 'pass',
          title: {
            es: 'Sin fuga de source maps de producción',
            en: 'No production source maps leaked',
          },
          description: {
            es: 'Los bundles inspeccionados no exponen archivos .js.map válidos ni source maps inline.',
            en: 'Inspected bundles do not expose valid .js.map files or inline source maps.',
          },
          evidence: null,
          recommendation: {
            es: 'Mantén los source maps privados fuera del despliegue público.',
            en: 'Keep production source maps private outside public deployments.',
          },
          scoreDeduction: 0,
        });

  const secretFindings = inspectArtifactsForSecrets(
    [{ source: finalUrl, content: html }, ...bundleContents],
    locale,
  );

  const cookieFinding = evaluateCookies(mainHeaders, locale);

  const { found: securityTxtFound, finding: securityTxtFinding } =
    await checkSecurityTxt(finalUrl, {
      transport,
      timeoutMs,
      deadlineAt,
      maxBytes: maxBundleBytes,
      dnsLookup,
      locale,
    });

  const findings: ScanFinding[] = [
    ...headerFindings,
    sourceMapFinding,
    ...secretFindings,
    cookieFinding,
    securityTxtFinding,
  ];

  const { score, grade, severityCounts } = calculateScanScoreAndGrade(findings);

  return {
    targetUrl,
    finalUrl,
    scannedAt: new Date().toISOString(),
    durationMs: Math.max(1, Date.now() - startedAt),
    httpStatus: mainStatus,
    redirectCount,
    score,
    grade,
    severityCounts,
    findings,
    inspectedBundles,
    headers,
    securityTxtFound,
  };
}
