import { EventEmitter } from 'node:events';
import type { IncomingHttpHeaders } from 'node:http';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const dnsLookupMock = vi.hoisted(() => vi.fn());
const httpsRequestMock = vi.hoisted(() => vi.fn());

vi.mock('node:dns/promises', () => ({
  lookup: dnsLookupMock,
}));

vi.mock('node:https', () => ({
  default: { request: httpsRequestMock },
  request: httpsRequestMock,
}));

import {
  SCANNER_USER_AGENT,
  ScanError,
  assertSafePublicHttpsUrl,
  calculateScanScoreAndGrade,
  createSafeSocketLookup,
  isPrivateOrReservedIp,
  redactSecret,
  scanTargetUrl,
} from '@/lib/scanner';
import {
  MAX_BUCKETS,
  checkRateLimit,
  extractClientIp,
  getRateLimiterBucketCount,
  resetRateLimiter,
} from '@/lib/rate-limit';
import { POST } from '@/app/api/scan/route';
import type { ScanApiResponse, ScanFinding } from '@/types/vibeshield';

const PUBLIC_DNS_LOOKUP = async () => [{ address: '93.184.216.34', family: 4 }];

function createMockResponse(
  body: string,
  init: {
    status?: number;
    headers?: Record<string, string>;
    setCookies?: string[];
  } = {},
): Response {
  const headers = new Headers(init.headers);
  if (init.setCookies) {
    for (const cookie of init.setCookies) {
      headers.append('set-cookie', cookie);
    }
  }
  const response = new Response(body, {
    status: init.status ?? 200,
    headers,
  });
  if (init.setCookies) {
    Object.defineProperty(headers, 'getSetCookie', {
      value: () => init.setCookies ?? [],
    });
  }
  return response;
}

function buildJwt(payload: Record<string, unknown>): string {
  const encode = (obj: Record<string, unknown>) =>
    Buffer.from(JSON.stringify(obj)).toString('base64url');
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(payload)}.signature_test_value_12345`;
}

function createMockNodeHttpsRequest(
  responder: (
    url: string,
    options: Record<string, unknown>,
  ) => {
    statusCode?: number;
    headers?: IncomingHttpHeaders;
    body?: string;
    error?: Error;
  },
) {
  return (
    urlOrOpts: string | URL | Record<string, unknown>,
    optsOrCb?: Record<string, unknown> | ((res: EventEmitter) => void),
  ) => {
    const req = new EventEmitter() as EventEmitter & {
      end: () => void;
      destroy: (err?: Error) => void;
    };
    const urlStr =
      typeof urlOrOpts === 'string'
        ? urlOrOpts
        : urlOrOpts instanceof URL
          ? urlOrOpts.toString()
          : `https://${String(urlOrOpts.hostname ?? '')}${String(urlOrOpts.path ?? '/')}`;
    const opts =
      typeof optsOrCb === 'object' && optsOrCb !== null ? optsOrCb : {};

    req.destroy = (err?: Error) => {
      if (err) {
        queueMicrotask(() => req.emit('error', err));
      }
    };

    req.end = () => {
      queueMicrotask(() => {
        const result = responder(urlStr, opts);
        if (result.error) {
          req.emit('error', result.error);
          return;
        }
        const res = new EventEmitter() as EventEmitter & {
          statusCode: number;
          headers: IncomingHttpHeaders;
          complete: boolean;
          destroy: () => void;
        };
        res.statusCode = result.statusCode ?? 200;
        res.headers = result.headers ?? {};
        res.complete = false;
        res.destroy = () => {
          res.emit('close');
        };
        req.emit('response', res);
        queueMicrotask(() => {
          if (result.body) {
            res.emit('data', Buffer.from(result.body, 'utf8'));
          }
          res.complete = true;
          res.emit('end');
          res.emit('close');
        });
      });
    };

    return req;
  };
}

describe('isPrivateOrReservedIp', () => {
  it('blocks private, loopback, link-local, CGNAT, multicast and reserved IPv4 ranges', () => {
    const blocked = [
      '0.0.0.0',
      '0.255.255.255',
      '10.0.0.1',
      '100.64.0.1',
      '100.127.255.254',
      '127.0.0.1',
      '127.255.255.254',
      '169.254.169.254',
      '172.16.0.1',
      '172.31.255.254',
      '192.0.0.1',
      '192.0.2.1',
      '192.88.99.1',
      '192.168.1.1',
      '198.18.0.1',
      '198.19.255.254',
      '198.51.100.1',
      '203.0.113.1',
      '224.0.0.1',
      '240.0.0.1',
      '255.255.255.255',
      '0177.0.0.1',
      '127.00.0.1',
    ];
    for (const ip of blocked) {
      expect(isPrivateOrReservedIp(ip), `expected ${ip} to be blocked`).toBe(
        true,
      );
    }
  });

  it('blocks loopback, ULA, link-local, multicast, transition and special IPv6 addresses', () => {
    const blocked = [
      '::',
      '::1',
      'fc00::1',
      'fd12:3456:789a::1',
      'fe80::1',
      'fec0::1',
      '100::1',
      'ff02::1',
      '::ffff:127.0.0.1',
      '::ffff:7f00:1',
      '::ffff:10.0.0.1',
      '::ffff:a9fe:a9fe',
      '::ffff:0:127.0.0.1',
      '0000:0000:0000:0000:0000:ffff:7f00:0001',
      '64:ff9b::a9fe:a9fe',
      '64:ff9b::7f00:1',
      '64:ff9b:1::1',
      '2002:7f00:1::',
      '2002:a9fe:a9fe::',
      '2001:db8::1',
      '2001::1',
      '2001:2::1',
      '2001:10::1',
      '2001:20::1',
    ];
    for (const ip of blocked) {
      expect(isPrivateOrReservedIp(ip), `expected ${ip} to be blocked`).toBe(
        true,
      );
    }
  });

  it('allows public IPv4 and public IPv6 addresses', () => {
    expect(isPrivateOrReservedIp('93.184.216.34')).toBe(false);
    expect(isPrivateOrReservedIp('1.1.1.1')).toBe(false);
    expect(isPrivateOrReservedIp('172.32.0.1')).toBe(false);
    expect(isPrivateOrReservedIp('100.128.0.1')).toBe(false);
    expect(isPrivateOrReservedIp('2606:4700:4700::1111')).toBe(false);
    expect(isPrivateOrReservedIp('::ffff:0808:0808')).toBe(false);
  });
});

describe('assertSafePublicHttpsUrl', () => {
  it('rejects non-https protocols with INVALID_PROTOCOL', async () => {
    for (const url of [
      'http://example.com',
      'javascript:alert(1)',
      'file:///etc/passwd',
      'data:text/html,<h1>hi</h1>',
    ]) {
      await expect(
        assertSafePublicHttpsUrl(url, { dnsLookup: PUBLIC_DNS_LOOKUP }),
      ).rejects.toSatisfy(
        (err: unknown) =>
          err instanceof ScanError &&
          err.code === 'INVALID_PROTOCOL' &&
          err.httpStatus === 400,
      );
    }
  });

  it('rejects malformed URLs and URLs with credentials', async () => {
    for (const url of ['not a url', 'https://user:pass@example.com']) {
      await expect(
        assertSafePublicHttpsUrl(url, { dnsLookup: PUBLIC_DNS_LOOKUP }),
      ).rejects.toMatchObject({
        code: 'INVALID_URL',
        httpStatus: 400,
      });
    }
  });

  it('rejects non-443 ports, localhost, internal suffixes and private IP literals', async () => {
    const blocked = [
      'https://example.com:8443',
      'https://example.com:80',
      'https://localhost',
      'https://app.localhost',
      'https://service.local',
      'https://metadata.internal',
      'https://printer.localdomain',
      'https://nas.home.arpa',
      'https://intranet',
      'https://127.0.0.1',
      'https://169.254.169.254/latest/meta-data',
      'https://[::1]/',
      'https://[::ffff:127.0.0.1]/',
      'https://[::ffff:7f00:1]/',
    ];
    for (const url of blocked) {
      await expect(
        assertSafePublicHttpsUrl(url, { dnsLookup: PUBLIC_DNS_LOOKUP }),
      ).rejects.toMatchObject({
        code: 'SSRF_BLOCKED',
        httpStatus: 400,
      });
    }
  });

  it('rejects domains whose DNS resolves to private IPs or empty records', async () => {
    await expect(
      assertSafePublicHttpsUrl('https://rebind.example.com', {
        dnsLookup: async () => [
          { address: '93.184.216.34', family: 4 },
          { address: '10.0.0.5', family: 4 },
        ],
      }),
    ).rejects.toMatchObject({
      code: 'SSRF_BLOCKED',
      httpStatus: 400,
    });

    await expect(
      assertSafePublicHttpsUrl('https://empty.example.com', {
        dnsLookup: async () => [],
      }),
    ).rejects.toMatchObject({
      code: 'SSRF_BLOCKED',
      httpStatus: 400,
    });
  });

  it('throws DNS_RESOLUTION_FAILED (422) when DNS lookup fails', async () => {
    await expect(
      assertSafePublicHttpsUrl('https://nonexistent.example.com', {
        dnsLookup: async () => {
          throw new Error('ENOTFOUND');
        },
      }),
    ).rejects.toMatchObject({
      code: 'DNS_RESOLUTION_FAILED',
      httpStatus: 422,
    });
  });

  it('accepts valid HTTPS URL on port 443 resolving to public IP', async () => {
    const parsed = await assertSafePublicHttpsUrl('https://app.example.com:443/path', {
      dnsLookup: PUBLIC_DNS_LOOKUP,
    });
    expect(parsed.hostname).toBe('app.example.com');
  });
});

describe('redactSecret', () => {
  it('never returns the raw secret and preserves bounded hints', () => {
    const stripeKey = ['sk', 'live', '51N9xAbCdEfGhIjKlMnOpQrStUvWxYz'].join('_');
    const redacted = redactSecret(stripeKey);
    expect(redacted).not.toBe(stripeKey);
    expect(redacted).not.toContain('51N9xAbCdEfGhIjKlMnOpQr');
    expect(redacted.length).toBeLessThan(stripeKey.length);
    expect(redacted).toBe('sk_liv••••xYz');

    // < 12 chars: full mask
    expect(redactSecret('short_123')).toBe('••••••••');

    // 12 <= len < 24 (e.g. 16 chars): max 2 prefix + 4 mask + 2 suffix (<= 33%)
    const mediumSecret = 'abcd1234efgh5678';
    expect(redactSecret(mediumSecret)).toBe('ab••••78');
  });
});

describe('createSafeSocketLookup & node:https transport', () => {
  it('rejects private/rebound IPs at socket connect time and passes validated public IPs', async () => {
    const reboundLookup = vi
      .fn()
      .mockResolvedValueOnce([{ address: '169.254.169.254', family: 4 }]);
    const safeLookup = createSafeSocketLookup(reboundLookup, 'en');

    await new Promise<void>((resolve) => {
      safeLookup('rebind.example.com', { all: true }, (err) => {
        expect(err).toBeInstanceOf(ScanError);
        expect((err as unknown as ScanError).code).toBe('SSRF_BLOCKED');
        resolve();
      });
    });

    const publicLookup = vi
      .fn()
      .mockResolvedValue([{ address: '93.184.216.34', family: 4 }]);
    const safePublicLookup = createSafeSocketLookup(publicLookup, 'en');

    await new Promise<void>((resolve, reject) => {
      safePublicLookup('example.com', { all: true }, (err, addresses) => {
        if (err) {
          reject(err);
          return;
        }
        expect(addresses).toEqual([{ address: '93.184.216.34', family: 4 }]);
        resolve();
      });
    });

    await new Promise<void>((resolve, reject) => {
      safePublicLookup('example.com', {}, (err, address, family) => {
        if (err) {
          reject(err);
          return;
        }
        expect(address).toBe('93.184.216.34');
        expect(family).toBe(4);
        resolve();
      });
    });
  });

  it('uses node:https with custom lookup and servername when fetchFn is not provided, preventing TTL=0 DNS rebinding', async () => {
    const dnsMock = vi
      .fn()
      .mockResolvedValueOnce([{ address: '93.184.216.34', family: 4 }])
      .mockResolvedValueOnce([{ address: '127.0.0.1', family: 4 }]);

    httpsRequestMock.mockImplementation(
      (urlOrOpts: string | URL, opts: Record<string, unknown>) => {
        const req = new EventEmitter() as EventEmitter & {
          end: () => void;
          destroy: () => void;
        };
        req.destroy = () => undefined;
        req.end = () => {
          expect(opts.servername).toBe('rebind-node.example.com');
          expect(typeof opts.lookup).toBe('function');
          const lookupFn = opts.lookup as ReturnType<
            typeof createSafeSocketLookup
          >;
          lookupFn('rebind-node.example.com', { all: true }, (err) => {
            if (err) {
              req.emit('error', err);
            }
          });
        };
        return req;
      },
    );

    await expect(
      scanTargetUrl('https://rebind-node.example.com', {
        dnsLookup: dnsMock,
        locale: 'en',
      }),
    ).rejects.toMatchObject({
      code: 'SSRF_BLOCKED',
      httpStatus: 400,
    });
    expect(httpsRequestMock).toHaveBeenCalledTimes(1);
  });
});

describe('calculateScanScoreAndGrade', () => {
  const makeFinding = (
    severity: ScanFinding['severity'],
    scoreDeduction: number,
  ): ScanFinding => ({
    id: `${severity}-${scoreDeduction}`,
    checkId: 'header-csp',
    category: 'headers',
    severity,
    title: 'Test',
    description: 'Test',
    evidence: null,
    recommendation: 'Fix',
    scoreDeduction,
  });

  it('caps score at 44 and forces grade F when any critical finding exists', () => {
    const result = calculateScanScoreAndGrade([makeFinding('critical', 40)]);
    expect(result.score).toBe(44);
    expect(result.grade).toBe('F');
    expect(result.severityCounts.critical).toBe(1);
  });

  it('requires high === 0 for grade A even when score >= 90', () => {
    const result = calculateScanScoreAndGrade([makeFinding('high', 5)]);
    expect(result.score).toBe(95);
    expect(result.grade).toBe('B');
  });

  it('assigns grade A when score >= 90 and critical/high === 0', () => {
    const result = calculateScanScoreAndGrade([
      makeFinding('pass', 0),
      makeFinding('low', 3),
    ]);
    expect(result.score).toBe(97);
    expect(result.grade).toBe('A');
  });
});

describe('scanTargetUrl', () => {
  it('uses velnea.es in SCANNER_USER_AGENT and sends it in fetchFn requests', async () => {
    expect(SCANNER_USER_AGENT).toContain('+https://velnea.es');
    expect(SCANNER_USER_AGENT).not.toContain('vibeshield.vercel.app');

    const fetchFn = vi.fn<typeof fetch>(async () =>
      createMockResponse('<html><body>OK</body></html>', { status: 200 }),
    );

    await scanTargetUrl('https://ua-check.example.com', {
      dnsLookup: PUBLIC_DNS_LOOKUP,
      fetchFn,
    });

    expect(fetchFn).toHaveBeenCalled();
    const firstCallInit = fetchFn.mock.calls[0]?.[1];
    const headers = new Headers(firstCallInit?.headers);
    expect(headers.get('user-agent')).toBe(SCANNER_USER_AGENT);
  });

  it('blocks redirects pointing to private networks', async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValueOnce(
      createMockResponse('', {
        status: 302,
        headers: { location: 'https://127.0.0.1/admin' },
      }),
    );

    await expect(
      scanTargetUrl('https://app.example.com', {
        dnsLookup: PUBLIC_DNS_LOOKUP,
        fetchFn,
      }),
    ).rejects.toMatchObject({
      code: 'SSRF_BLOCKED',
      httpStatus: 400,
    });
  });

  it('throws TOO_MANY_REDIRECTS (422) after more than 3 redirects', async () => {
    const fetchFn = vi.fn<typeof fetch>().mockImplementation(async () =>
      createMockResponse('', {
        status: 302,
        headers: { location: 'https://app.example.com/next' },
      }),
    );

    await expect(
      scanTargetUrl('https://app.example.com', {
        dnsLookup: PUBLIC_DNS_LOOKUP,
        fetchFn,
      }),
    ).rejects.toMatchObject({
      code: 'TOO_MANY_REDIRECTS',
      httpStatus: 422,
    });
  });

  it('evaluates hardened headers, clean bundles, clean cookies and security.txt as grade A', async () => {
    const fetchFn = vi.fn<typeof fetch>(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === 'https://secure.example.com/') {
        return createMockResponse(
          '<html><head><script src="/assets/app.js"></script><script src="https://www.googletagmanager.com/gtag/js?id=G-1"></script></head><body>Hello</body></html>',
          {
            status: 200,
            headers: {
              'content-security-policy': "default-src 'self'; script-src 'self'; frame-ancestors 'none'",
              'strict-transport-security': 'max-age=31536000; includeSubDomains',
              'x-frame-options': 'DENY',
              'x-content-type-options': 'nosniff',
              'referrer-policy': 'strict-origin-when-cross-origin',
              'permissions-policy': 'camera=(), microphone=()',
            },
            setCookies: ['__Host-session=abc123secretvalue; Path=/; Secure; HttpOnly; SameSite=Lax'],
          },
        );
      }
      if (url === 'https://secure.example.com/assets/app.js') {
        return createMockResponse('console.log("ok");', {
          status: 200,
          headers: { 'content-type': 'application/javascript' },
        });
      }
      if (url === 'https://secure.example.com/assets/app.js.map') {
        // SPA HTML 200 false positive must NOT trigger source-maps leak
        return createMockResponse('<!doctype html><html><body>Not found</body></html>', {
          status: 200,
          headers: { 'content-type': 'text/html' },
        });
      }
      if (url === 'https://secure.example.com/.well-known/security.txt') {
        return createMockResponse('Contact: mailto:security@example.com\n', {
          status: 200,
          headers: { 'content-type': 'text/plain' },
        });
      }
      return createMockResponse('', { status: 404 });
    });

    const report = await scanTargetUrl('https://secure.example.com', {
      locale: 'en',
      dnsLookup: PUBLIC_DNS_LOOKUP,
      fetchFn,
    });

    expect(report.score).toBe(100);
    expect(report.grade).toBe('A');
    expect(report.securityTxtFound).toBe(true);
    expect(report.inspectedBundles).toEqual(['https://secure.example.com/assets/app.js']);
    expect(report.findings.find((f) => f.checkId === 'source-maps')?.severity).toBe('pass');
    expect(report.findings.find((f) => f.checkId === 'cookie-hygiene')?.severity).toBe('pass');
    expect(report.findings.find((f) => f.checkId === 'secrets-clean')?.severity).toBe('pass');
    expect(JSON.stringify(report)).not.toContain('abc123secretvalue');
  });

  it('detects missing headers, real .js.map leaks, exposed server secrets (redacted), supabase anon exposure, and insecure cookies', async () => {
    const rawStripeSecret = ['sk', 'live', '999988887777666655554444'].join('_');
    const rawServiceJwt = buildJwt({ role: 'service_role', iss: 'supabase' });
    const rawAnonJwt = buildJwt({ role: 'anon', iss: 'supabase' });

    const fetchFn = vi.fn<typeof fetch>(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === 'https://leaky.example.com/') {
        return createMockResponse(
          '<html><head><script src="/app.js"></script></head><body></body></html>',
          {
            status: 200,
            setCookies: ['auth_token=super_secret_cookie_val; Path=/'],
          },
        );
      }
      if (url === 'https://leaky.example.com/app.js') {
        return createMockResponse(
          `const s="${rawStripeSecret}";const sr="${rawServiceJwt}";const sbUrl="https://myproj.supabase.co";const sbAnon="${rawAnonJwt}";//# sourceMappingURL=app.js.map`,
          { status: 200 },
        );
      }
      if (url === 'https://leaky.example.com/app.js.map') {
        return createMockResponse(
          JSON.stringify({ version: 3, sources: ['src/index.ts'] }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      return createMockResponse('', { status: 404 });
    });

    const report = await scanTargetUrl('https://leaky.example.com', {
      locale: 'es',
      dnsLookup: PUBLIC_DNS_LOOKUP,
      fetchFn,
    });

    const serialized = JSON.stringify(report);
    expect(serialized).not.toContain(rawStripeSecret);
    expect(serialized).not.toContain(rawServiceJwt);
    expect(serialized).not.toContain('super_secret_cookie_val');

    expect(report.grade).toBe('F');
    expect(report.score).toBeLessThanOrEqual(44);
    expect(report.securityTxtFound).toBe(false);

    expect(report.findings.find((f) => f.checkId === 'header-csp')?.severity).toBe('high');
    expect(report.findings.find((f) => f.checkId === 'header-hsts')?.scoreDeduction).toBe(12);
    expect(report.findings.find((f) => f.checkId === 'source-maps')?.severity).toBe('high');
    expect(report.findings.find((f) => f.checkId === 'source-maps')?.scoreDeduction).toBe(18);

    const exposedSecrets = report.findings.filter((f) => f.checkId === 'exposed-secret');
    expect(exposedSecrets.length).toBeGreaterThanOrEqual(2);
    expect(exposedSecrets.every((f) => f.severity === 'critical' && f.scoreDeduction === 40)).toBe(true);

    const supabaseFinding = report.findings.find((f) => f.checkId === 'supabase-anon-exposure');
    expect(supabaseFinding?.severity).toBe('medium');
    expect(supabaseFinding?.scoreDeduction).toBe(5);
    expect(supabaseFinding?.recommendation).toContain('ENABLE ROW LEVEL SECURITY');

    const cookieFinding = report.findings.find((f) => f.checkId === 'cookie-hygiene');
    expect(cookieFinding?.severity).toBe('medium');
    expect(cookieFinding?.scoreDeduction).toBe(8);
    expect(cookieFinding?.evidence).toContain('auth_token');
  });

  it('detects weak CSP/HSTS, inline data source maps, and additional server secret patterns', async () => {
    const rawOpenAi = ['sk', 'proj', 'AbCdEfGhIjKlMnOpQrStUvWxYz123456'].join('-');
    const rawServiceAssign = ['sb', 'secret', 'super_privileged_key_12345'].join('_');

    const fetchFn = vi.fn<typeof fetch>(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === 'https://weak.example.com/') {
        return createMockResponse(
          `<html><head><script src="/bundle.js"></script></head><body><script>const k="${rawOpenAi}";const SUPABASE_SERVICE_ROLE_KEY="${rawServiceAssign}";</script></body></html>`,
          {
            status: 200,
            headers: {
              'content-security-policy': "default-src 'self'; script-src 'self' 'unsafe-inline'",
              'strict-transport-security': 'max-age=3600',
              'x-content-type-options': 'nosniff',
              'referrer-policy': 'no-referrer',
              'permissions-policy': 'camera=()',
            },
          },
        );
      }
      if (url === 'https://weak.example.com/bundle.js') {
        return createMockResponse(
          'console.log(1);//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozfQ==',
          { status: 200 },
        );
      }
      return createMockResponse('', { status: 404 });
    });

    const report = await scanTargetUrl('https://weak.example.com', {
      locale: 'en',
      dnsLookup: PUBLIC_DNS_LOOKUP,
      fetchFn,
    });

    const serialized = JSON.stringify(report);
    expect(serialized).not.toContain(rawOpenAi);
    expect(serialized).not.toContain(rawServiceAssign);
    expect(report.findings.find((f) => f.checkId === 'header-csp')?.scoreDeduction).toBe(7);
    expect(report.findings.find((f) => f.checkId === 'header-hsts')?.scoreDeduction).toBe(6);
    expect(report.findings.find((f) => f.checkId === 'source-maps')?.severity).toBe('high');
    expect(
      report.findings.filter((f) => f.checkId === 'exposed-secret').length,
    ).toBe(2);
  });

  it('detects standalone sb_secret_ tokens without SUPABASE_SERVICE_ROLE assignment', async () => {
    const rawSbSecret = ['sb', 'secret', 'StandaloneKey_1234567890'].join('_');
    const fetchFn = vi.fn<typeof fetch>(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === 'https://sb-secret.example.com/') {
        return createMockResponse(
          `<html><body><script>const token="${rawSbSecret}";</script></body></html>`,
          { status: 200 },
        );
      }
      return createMockResponse('', { status: 404 });
    });

    const report = await scanTargetUrl('https://sb-secret.example.com', {
      locale: 'en',
      dnsLookup: PUBLIC_DNS_LOOKUP,
      fetchFn,
    });

    expect(JSON.stringify(report)).not.toContain(rawSbSecret);
    const secretFindings = report.findings.filter(
      (f) => f.checkId === 'exposed-secret',
    );
    expect(secretFindings).toHaveLength(1);
    expect(secretFindings[0]?.severity).toBe('critical');
    expect(secretFindings[0]?.evidence).toContain('sb_sec••••890');
  });

  it('truncates streamed bodies at maxHtmlBytes and maps timeouts/network errors', async () => {
    const encoder = new TextEncoder();
    const bigChunk = encoder.encode('A'.repeat(400));
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(bigChunk);
        controller.enqueue(bigChunk);
        controller.close();
      },
    });
    const streamRes = new Response(stream, { status: 200 });

    const okReport = await scanTargetUrl('https://stream.example.com', {
      dnsLookup: PUBLIC_DNS_LOOKUP,
      maxHtmlBytes: 512,
      fetchFn: vi.fn<typeof fetch>().mockResolvedValue(streamRes),
    });
    expect(okReport.httpStatus).toBe(200);

    const abortError = new Error('aborted');
    abortError.name = 'AbortError';
    await expect(
      scanTargetUrl('https://timeout.example.com', {
        dnsLookup: PUBLIC_DNS_LOOKUP,
        fetchFn: vi.fn<typeof fetch>().mockRejectedValue(abortError),
      }),
    ).rejects.toMatchObject({ code: 'UPSTREAM_TIMEOUT', httpStatus: 504 });

    await expect(
      scanTargetUrl('https://down.example.com', {
        dnsLookup: PUBLIC_DNS_LOOKUP,
        fetchFn: vi.fn<typeof fetch>().mockRejectedValue(new Error('ECONNREFUSED')),
      }),
    ).rejects.toMatchObject({ code: 'UPSTREAM_UNREACHABLE', httpStatus: 502 });
  });

  it('aborts with UPSTREAM_TIMEOUT when a slow-drip ReadableStream exceeds timeoutMs mid-body', async () => {
    const slowStream = new ReadableStream<Uint8Array>({
      async pull(controller) {
        controller.enqueue(new TextEncoder().encode('<html><body>'));
        await new Promise((resolve) => setTimeout(resolve, 150));
        try {
          controller.enqueue(new TextEncoder().encode('late</body></html>'));
          controller.close();
        } catch {
          // Stream may already be cancelled
        }
      },
    });
    const slowResponse = new Response(slowStream, { status: 200 });

    await expect(
      scanTargetUrl('https://slowloris.example.com', {
        dnsLookup: PUBLIC_DNS_LOOKUP,
        timeoutMs: 30,
        totalTimeoutMs: 500,
        fetchFn: vi.fn<typeof fetch>().mockResolvedValue(slowResponse),
      }),
    ).rejects.toMatchObject({ code: 'UPSTREAM_TIMEOUT', httpStatus: 504 });
  });

  it('enforces totalTimeoutMs global scan deadline and cancels discarded response bodies', async () => {
    const cancelSpy = vi.fn().mockResolvedValue(undefined);
    const makeDiscardableResponse = (status: number, headers?: Record<string, string>) => {
      const res = createMockResponse('unused body', { status, headers });
      if (res.body) {
        vi.spyOn(res.body, 'cancel').mockImplementation(cancelSpy);
      }
      return res;
    };

    const fetchFn = vi.fn<typeof fetch>(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === 'https://discard.example.com/') {
        return createMockResponse(
          '<html><head><script src="/a.js"></script><script src="/b.js"></script></head></html>',
          { status: 200 },
        );
      }
      if (url === 'https://discard.example.com/a.js') {
        await new Promise((resolve) => setTimeout(resolve, 40));
        return makeDiscardableResponse(500);
      }
      return makeDiscardableResponse(404);
    });

    const report = await scanTargetUrl('https://discard.example.com', {
      dnsLookup: PUBLIC_DNS_LOOKUP,
      timeoutMs: 100,
      totalTimeoutMs: 35,
      fetchFn,
    });

    expect(report.httpStatus).toBe(200);
    expect(cancelSpy).toHaveBeenCalled();
  });
});

describe('rate-limit & extractClientIp', () => {
  beforeEach(() => {
    resetRateLimiter();
  });

  it('enforces hard MAX_BUCKETS cap by evicting expired and oldest entries under IP flood', () => {
    // Exhaust bucket limit + 1 with distinct IPs in the same window
    checkRateLimit('flood-first', { limit: 5, now: 1000 });
    for (let i = 1; i < MAX_BUCKETS; i++) {
      checkRateLimit(`flood-${i}`, { limit: 5, now: 1000 });
    }
    expect(getRateLimiterBucketCount()).toBe(MAX_BUCKETS);

    // 1001st IP must evict 'flood-first' so total stays <= MAX_BUCKETS
    checkRateLimit('flood-overflow', { limit: 5, now: 1000 });
    expect(getRateLimiterBucketCount()).toBe(MAX_BUCKETS);

    // 'flood-first' should have been evicted, so its remaining count resets to limit - 1 (4)
    const rechecked = checkRateLimit('flood-first', { limit: 5, now: 1000 });
    expect(rechecked.remaining).toBe(4);
  });

  it('extracts client IP prioritizing x-vercel-forwarded-for, cf-connecting-ip, x-real-ip, last x-forwarded-for hop, and unknown-ip fallback', () => {
    expect(
      extractClientIp(
        new Request('http://localhost/api/scan', {
          headers: {
            'x-vercel-forwarded-for': '198.51.100.1, 10.0.0.1',
            'cf-connecting-ip': '198.51.100.2',
            'x-real-ip': '198.51.100.3',
            'x-forwarded-for': '198.51.100.4, 198.51.100.5',
          },
        }),
      ),
    ).toBe('198.51.100.1');

    expect(
      extractClientIp(
        new Request('http://localhost/api/scan', {
          headers: {
            'cf-connecting-ip': '198.51.100.2',
            'x-real-ip': '198.51.100.3',
            'x-forwarded-for': '198.51.100.4, 198.51.100.5',
          },
        }),
      ),
    ).toBe('198.51.100.2');

    expect(
      extractClientIp(
        new Request('http://localhost/api/scan', {
          headers: {
            'x-real-ip': '198.51.100.3',
            'x-forwarded-for': '198.51.100.4, 198.51.100.5',
          },
        }),
      ),
    ).toBe('198.51.100.3');

    expect(
      extractClientIp(
        new Request('http://localhost/api/scan', {
          headers: {
            'x-forwarded-for': 'spoofed-client, 198.51.100.5',
          },
        }),
      ),
    ).toBe('198.51.100.5');

    expect(extractClientIp(new Request('http://localhost/api/scan'))).toBe(
      'unknown-ip',
    );
  });
});

describe('POST /api/scan', () => {
  beforeEach(() => {
    resetRateLimiter();
    dnsLookupMock.mockReset();
    dnsLookupMock.mockResolvedValue([{ address: '93.184.216.34', family: 4 }]);
    httpsRequestMock.mockReset();
  });

  it('returns 200 OK with ScanReport on valid public HTTPS target', async () => {
    httpsRequestMock.mockImplementation(
      createMockNodeHttpsRequest((url) => {
        if (url === 'https://api-target.example.com/') {
          return {
            statusCode: 200,
            headers: {
              'content-security-policy': "default-src 'self'",
              'strict-transport-security': 'max-age=31536000',
              'x-frame-options': 'DENY',
              'x-content-type-options': 'nosniff',
              'referrer-policy': 'no-referrer',
              'permissions-policy': 'geolocation=()',
            },
            body: '<html><body>OK</body></html>',
          };
        }
        return { statusCode: 404, body: '' };
      }),
    );

    const req = new Request('http://localhost/api/scan', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-forwarded-for': '203.0.113.10',
      },
      body: JSON.stringify({ url: 'https://api-target.example.com', locale: 'en' }),
    });

    const res = await POST(req);
    const json = (await res.json()) as ScanApiResponse;

    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(json.ok).toBe(true);
    if (json.ok) {
      expect(json.report.finalUrl).toBe('https://api-target.example.com/');
      expect(json.report.grade).toBe('A');
    }
  });

  it('returns 400 INVALID_REQUEST when body exceeds 4096 bytes or url exceeds 2048 chars', async () => {
    const oversizedBodyReq = new Request('http://localhost/api/scan', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-forwarded-for': '203.0.113.20',
      },
      body: JSON.stringify({
        url: 'https://api-target.example.com',
        extra: 'x'.repeat(4100),
      }),
    });

    const oversizedRes = await POST(oversizedBodyReq);
    const oversizedJson = (await oversizedRes.json()) as ScanApiResponse;
    expect(oversizedRes.status).toBe(400);
    expect(oversizedJson.ok).toBe(false);
    if (!oversizedJson.ok) {
      expect(oversizedJson.error.code).toBe('INVALID_REQUEST');
    }

    const longUrlReq = new Request('http://localhost/api/scan', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-forwarded-for': '203.0.113.21',
      },
      body: JSON.stringify({
        url: `https://api-target.example.com/${'a'.repeat(2030)}`,
      }),
    });

    const longUrlRes = await POST(longUrlReq);
    const longUrlJson = (await longUrlRes.json()) as ScanApiResponse;
    expect(longUrlRes.status).toBe(400);
    expect(longUrlJson.ok).toBe(false);
    if (!longUrlJson.ok) {
      expect(longUrlJson.error.code).toBe('INVALID_REQUEST');
    }
  });

  it('returns 400 SSRF_BLOCKED for localhost/private targets', async () => {
    const req = new Request('http://localhost/api/scan', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-forwarded-for': '203.0.113.11',
      },
      body: JSON.stringify({ url: 'https://127.0.0.1/secret', locale: 'es' }),
    });

    const res = await POST(req);
    const json = (await res.json()) as ScanApiResponse;

    expect(res.status).toBe(400);
    expect(json.ok).toBe(false);
    if (!json.ok) {
      expect(json.error.code).toBe('SSRF_BLOCKED');
    }
  });

  it('returns 429 RATE_LIMITED after 15 requests per 60s from the same IP', async () => {
    for (let i = 0; i < 15; i++) {
      const req = new Request('http://localhost/api/scan', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-forwarded-for': '203.0.113.99',
        },
        body: JSON.stringify({ url: 'https://127.0.0.1', locale: 'es' }),
      });
      const res = await POST(req);
      expect(res.status).toBe(400);
    }

    const blockedReq = new Request('http://localhost/api/scan', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-forwarded-for': '203.0.113.99',
      },
      body: JSON.stringify({ url: 'https://127.0.0.1', locale: 'es' }),
    });
    const blockedRes = await POST(blockedReq);
    const blockedJson = (await blockedRes.json()) as ScanApiResponse;

    expect(blockedRes.status).toBe(429);
    expect(blockedJson.ok).toBe(false);
    if (!blockedJson.ok) {
      expect(blockedJson.error.code).toBe('RATE_LIMITED');
    }
  });
});
