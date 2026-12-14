import { describe, expect, it } from 'vitest';
import {
  SECURITY_HEADER_PATCHES,
  buildNextConfigSnippet,
  buildNginxConfSnippet,
  buildQuickFixBundle,
  buildVercelJsonSnippet,
  detectQuickFixIssues,
} from '@/components/scan/quick-fix-snippets';
import type { ScanFinding, ScanHeaderSummary, ScanReport } from '@/types/vibeshield';

function makeReport(overrides: {
  findings?: readonly ScanFinding[];
  headers?: readonly ScanHeaderSummary[];
} = {}): ScanReport {
  return {
    targetUrl: 'https://acme.example.com',
    finalUrl: 'https://acme.example.com/',
    scannedAt: '2026-12-14T08:00:00.000Z',
    durationMs: 310,
    httpStatus: 200,
    redirectCount: 0,
    score: 70,
    grade: 'C',
    severityCounts: {
      critical: 0,
      high: 1,
      medium: 1,
      low: 0,
      pass: 4,
    },
    findings: overrides.findings ?? [],
    inspectedBundles: ['https://acme.example.com/app.js'],
    headers: overrides.headers ?? [],
    securityTxtFound: true,
  };
}

function makeFinding(
  checkId: ScanFinding['checkId'],
  severity: ScanFinding['severity'],
): ScanFinding {
  return {
    id: `f-${checkId}`,
    checkId,
    category: checkId === 'source-maps' ? 'source_maps' : 'headers',
    severity,
    title: `${checkId} (${severity})`,
    description: 'Test finding',
    evidence: null,
    recommendation: 'Fix',
    scoreDeduction: severity === 'pass' ? 0 : 10,
  };
}

describe('quick-fix-snippets', () => {
  it('enforces a strict CSP without unsafe-inline, unsafe-eval, or wildcard *', () => {
    const cspSpec = SECURITY_HEADER_PATCHES.find(
      (spec) => spec.checkId === 'header-csp',
    );
    expect(cspSpec).toBeDefined();
    expect(cspSpec?.headerName).toBe('Content-Security-Policy');
    expect(cspSpec?.headerValue).not.toContain("'unsafe-inline'");
    expect(cspSpec?.headerValue).not.toContain("'unsafe-eval'");
    expect(cspSpec?.headerValue).not.toContain('*');
    expect(cspSpec?.headerValue).toContain("default-src 'self'");
    expect(cspSpec?.headerValue).toContain("frame-ancestors 'none'");
    expect(SECURITY_HEADER_PATCHES).toHaveLength(6);
  });

  it('generates targeted snippets for partial missing headers + exposed source maps', () => {
    const report = makeReport({
      findings: [
        makeFinding('header-csp', 'high'),
        makeFinding('header-hsts', 'pass'),
        makeFinding('header-frame', 'medium'),
        makeFinding('header-nosniff', 'pass'),
        makeFinding('header-referrer', 'pass'),
        makeFinding('header-permissions', 'pass'),
        makeFinding('source-maps', 'high'),
      ],
    });

    const bundle = buildQuickFixBundle(report);
    expect(bundle.hasIssues).toBe(true);
    expect(bundle.hasExposedSourceMaps).toBe(true);
    expect(bundle.missingCheckIds).toEqual([
      'header-csp',
      'header-frame',
      'source-maps',
    ]);
    expect(bundle.missingHeaderNames).toEqual([
      'Content-Security-Policy',
      'X-Frame-Options',
    ]);
    expect(bundle.snippets.map((s) => s.target)).toEqual([
      'next_config',
      'vercel_json',
      'nginx_conf',
    ]);

    const nextSnippet = bundle.snippets[0];
    expect(nextSnippet.filename).toBe('next.config.ts');
    expect(nextSnippet.language).toBe('typescript');
    expect(nextSnippet.code).toContain('productionBrowserSourceMaps: false');
    expect(nextSnippet.code).toContain('Content-Security-Policy');
    expect(nextSnippet.code).toContain('X-Frame-Options');
    expect(nextSnippet.code).not.toContain('Strict-Transport-Security');
    expect(nextSnippet.code).not.toContain('X-Content-Type-Options');

    const vercelSnippet = bundle.snippets[1];
    expect(vercelSnippet.filename).toBe('vercel.json');
    expect(vercelSnippet.language).toBe('json');
    const parsedVercel = JSON.parse(vercelSnippet.code) as {
      headers?: { source: string; headers: { key: string; value: string }[] }[];
      rewrites?: { source: string; destination: string }[];
    };
    expect(parsedVercel.headers?.[0]?.headers).toHaveLength(2);
    expect(
      parsedVercel.headers?.[0]?.headers.map((h) => h.key),
    ).toEqual(['Content-Security-Policy', 'X-Frame-Options']);
    expect(parsedVercel.rewrites).toEqual([
      { source: '/:path*.map', destination: '/404' },
    ]);

    const nginxSnippet = bundle.snippets[2];
    expect(nginxSnippet.filename).toBe('nginx.conf');
    expect(nginxSnippet.language).toBe('nginx');
    expect(nginxSnippet.code).toContain('add_header Content-Security-Policy');
    expect(nginxSnippet.code).toContain('add_header X-Frame-Options "DENY" always;');
    expect(nginxSnippet.code).not.toContain('Strict-Transport-Security');
    expect(nginxSnippet.code).toContain('location ~* \\.map$');
    expect(nginxSnippet.code).toContain('return 404;');
  });

  it('generates source-map-only snippets when all headers pass', () => {
    const report = makeReport({
      findings: [
        makeFinding('header-csp', 'pass'),
        makeFinding('header-hsts', 'pass'),
        makeFinding('header-frame', 'pass'),
        makeFinding('header-nosniff', 'pass'),
        makeFinding('header-referrer', 'pass'),
        makeFinding('header-permissions', 'pass'),
        makeFinding('source-maps', 'high'),
      ],
    });

    const bundle = buildQuickFixBundle(report);
    expect(bundle.hasIssues).toBe(true);
    expect(bundle.hasExposedSourceMaps).toBe(true);
    expect(bundle.missingCheckIds).toEqual(['source-maps']);
    expect(bundle.missingHeaderNames).toEqual([]);

    const [nextSnippet, vercelSnippet, nginxSnippet] = bundle.snippets;
    expect(nextSnippet.code).toContain('productionBrowserSourceMaps: false');
    expect(nextSnippet.code).not.toContain('async headers()');

    const parsedVercel = JSON.parse(vercelSnippet.code) as Record<
      string,
      unknown
    >;
    expect(parsedVercel.headers).toBeUndefined();
    expect(parsedVercel.rewrites).toBeDefined();

    expect(nginxSnippet.code).not.toContain('add_header');
    expect(nginxSnippet.code).toContain('location ~* \\.map$');
  });

  it('returns an empty clean bundle when all header and source-map checks pass', () => {
    const report = makeReport({
      findings: [
        makeFinding('header-csp', 'pass'),
        makeFinding('header-hsts', 'pass'),
        makeFinding('header-frame', 'pass'),
        makeFinding('header-nosniff', 'pass'),
        makeFinding('header-referrer', 'pass'),
        makeFinding('header-permissions', 'pass'),
        makeFinding('source-maps', 'pass'),
      ],
    });

    const bundle = buildQuickFixBundle(report);
    expect(bundle).toEqual({
      hasIssues: false,
      missingCheckIds: [],
      missingHeaderNames: [],
      hasExposedSourceMaps: false,
      snippets: [],
    });
  });

  it('includes all 6 headers when all are missing and omits source-map blocking when clean', () => {
    const report = makeReport({
      findings: [
        makeFinding('header-csp', 'high'),
        makeFinding('header-hsts', 'medium'),
        makeFinding('header-frame', 'medium'),
        makeFinding('header-nosniff', 'low'),
        makeFinding('header-referrer', 'low'),
        makeFinding('header-permissions', 'low'),
        makeFinding('source-maps', 'pass'),
      ],
    });

    const bundle = buildQuickFixBundle(report);
    expect(bundle.hasIssues).toBe(true);
    expect(bundle.hasExposedSourceMaps).toBe(false);
    expect(bundle.missingHeaderNames).toEqual([
      'Content-Security-Policy',
      'Strict-Transport-Security',
      'X-Frame-Options',
      'X-Content-Type-Options',
      'Referrer-Policy',
      'Permissions-Policy',
    ]);

    const [nextSnippet, vercelSnippet, nginxSnippet] = bundle.snippets;
    expect(nextSnippet.code).not.toContain('productionBrowserSourceMaps');
    for (const spec of SECURITY_HEADER_PATCHES) {
      expect(nextSnippet.code).toContain(spec.headerName);
      expect(nginxSnippet.code).toContain(`add_header ${spec.headerName}`);
    }
    expect(nginxSnippet.code).not.toContain('.map');

    const parsedVercel = JSON.parse(vercelSnippet.code) as {
      headers?: { headers: { key: string; value: string }[] }[];
      rewrites?: unknown;
    };
    expect(parsedVercel.headers?.[0]?.headers).toHaveLength(6);
    expect(parsedVercel.rewrites).toBeUndefined();
  });

  it('falls back case-insensitively to report.headers when findings omit a header check', () => {
    const report = makeReport({
      findings: [makeFinding('header-csp', 'pass')],
      headers: [
        { name: 'content-security-policy', present: false, value: null }, // overridden by pass finding
        { name: 'strict-transport-security', present: false, value: null },
        { name: 'X-FRAME-OPTIONS', present: false, value: null },
        { name: 'X-Content-Type-Options', present: true, value: 'nosniff' },
      ],
    });

    const detected = detectQuickFixIssues(report);
    expect(detected.hasExposedSourceMaps).toBe(false);
    expect(detected.missingHeaderSpecs.map((s) => s.checkId)).toEqual([
      'header-hsts',
      'header-frame',
    ]);

    expect(
      buildNextConfigSnippet(detected.missingHeaderSpecs, false),
    ).toContain('Strict-Transport-Security');
    expect(
      JSON.parse(buildVercelJsonSnippet(detected.missingHeaderSpecs, false)),
    ).toBeTruthy();
    expect(
      buildNginxConfSnippet(detected.missingHeaderSpecs, false),
    ).toContain('X-Frame-Options');
  });
});
