import type {
  QuickFixBundle,
  QuickFixCheckId,
  QuickFixSnippet,
  ScanReport,
} from '@/types/vibeshield';

export type HeaderQuickFixCheckId = Exclude<QuickFixCheckId, 'source-maps'>;

export interface SecurityHeaderPatchSpec {
  readonly checkId: HeaderQuickFixCheckId;
  readonly headerName: string;
  readonly headerValue: string;
}

export interface QuickFixDetection {
  readonly missingHeaderSpecs: readonly SecurityHeaderPatchSpec[];
  readonly hasExposedSourceMaps: boolean;
}

export const SECURITY_HEADER_PATCHES: readonly SecurityHeaderPatchSpec[] = [
  {
    checkId: 'header-csp',
    headerName: 'Content-Security-Policy',
    headerValue:
      "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: https:; font-src 'self'; connect-src 'self' https:; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; upgrade-insecure-requests",
  },
  {
    checkId: 'header-hsts',
    headerName: 'Strict-Transport-Security',
    headerValue: 'max-age=31536000; includeSubDomains',
  },
  {
    checkId: 'header-frame',
    headerName: 'X-Frame-Options',
    headerValue: 'DENY',
  },
  {
    checkId: 'header-nosniff',
    headerName: 'X-Content-Type-Options',
    headerValue: 'nosniff',
  },
  {
    checkId: 'header-referrer',
    headerName: 'Referrer-Policy',
    headerValue: 'strict-origin-when-cross-origin',
  },
  {
    checkId: 'header-permissions',
    headerName: 'Permissions-Policy',
    headerValue: 'camera=(), microphone=(), geolocation=()',
  },
] as const;

/**
 * Inspects a passive ScanReport to determine which security headers and source-map
 * protections require remediation snippets.
 */
export function detectQuickFixIssues(report: ScanReport): QuickFixDetection {
  const missingHeaderSpecs: SecurityHeaderPatchSpec[] = [];

  for (const spec of SECURITY_HEADER_PATCHES) {
    const matchingFindings = report.findings.filter(
      (finding) => finding.checkId === spec.checkId,
    );

    if (matchingFindings.length > 0) {
      if (matchingFindings.some((finding) => finding.severity !== 'pass')) {
        missingHeaderSpecs.push(spec);
      }
      continue;
    }

    const targetHeaderName = spec.headerName.toLowerCase();
    const headerEntry = report.headers.find(
      (header) => header.name.toLowerCase() === targetHeaderName,
    );
    if (headerEntry && headerEntry.present === false) {
      missingHeaderSpecs.push(spec);
    }
  }

  const hasExposedSourceMaps = report.findings.some(
    (finding) =>
      finding.checkId === 'source-maps' && finding.severity !== 'pass',
  );

  return {
    missingHeaderSpecs,
    hasExposedSourceMaps,
  };
}

/**
 * Builds a tailored `next.config.ts` snippet containing only missing headers
 * and/or disabling public production browser source maps.
 */
export function buildNextConfigSnippet(
  missingHeaderSpecs: readonly SecurityHeaderPatchSpec[],
  hasExposedSourceMaps: boolean,
): string {
  const configEntries: string[] = [];

  if (hasExposedSourceMaps) {
    configEntries.push('  productionBrowserSourceMaps: false,');
  }

  if (missingHeaderSpecs.length > 0) {
    const includesCsp = missingHeaderSpecs.some(
      (spec) => spec.checkId === 'header-csp',
    );
    const headerLines = missingHeaderSpecs.map(
      (spec) =>
        `          {\n            key: ${JSON.stringify(spec.headerName)},\n            value: ${JSON.stringify(spec.headerValue)},\n          },`,
    );
    configEntries.push(
      [
        '  async headers() {',
        ...(includesCsp
          ? [
              '    // Note: For Next.js App Router inline RSC scripts, pair strict CSP with per-request nonces in middleware.',
            ]
          : []),
        '    return [',
        '      {',
        "        source: '/:path*',",
        '        headers: [',
        ...headerLines,
        '        ],',
        '      },',
        '    ];',
        '  },',
      ].join('\n'),
    );
  }

  return [
    "import type { NextConfig } from 'next';",
    '',
    'const nextConfig: NextConfig = {',
    ...configEntries,
    '};',
    '',
    'export default nextConfig;',
  ].join('\n');
}

/**
 * Builds a valid `vercel.json` snippet containing only missing security headers
 * and/or a rewrite blocking public `.map` files.
 */
export function buildVercelJsonSnippet(
  missingHeaderSpecs: readonly SecurityHeaderPatchSpec[],
  hasExposedSourceMaps: boolean,
): string {
  const config: {
    headers?: {
      source: string;
      headers: { key: string; value: string }[];
    }[];
    rewrites?: { source: string; destination: string }[];
  } = {};

  if (missingHeaderSpecs.length > 0) {
    config.headers = [
      {
        source: '/(.*)',
        headers: missingHeaderSpecs.map((spec) => ({
          key: spec.headerName,
          value: spec.headerValue,
        })),
      },
    ];
  }

  if (hasExposedSourceMaps) {
    config.rewrites = [
      {
        source: '/:path*.map',
        destination: '/404',
      },
    ];
  }

  return JSON.stringify(config, null, 2);
}

/**
 * Builds an `nginx.conf` server block snippet containing only missing security
 * headers and/or blocking public `.map` files.
 */
export function buildNginxConfSnippet(
  missingHeaderSpecs: readonly SecurityHeaderPatchSpec[],
  hasExposedSourceMaps: boolean,
): string {
  const lines: string[] = ['server {'];

  for (const spec of missingHeaderSpecs) {
    const escapedValue = spec.headerValue
      .replace(/\\/g, '\\\\')
      .replace(/"/g, '\\"');
    lines.push(`  add_header ${spec.headerName} "${escapedValue}" always;`);
  }

  if (hasExposedSourceMaps) {
    if (missingHeaderSpecs.length > 0) {
      lines.push('');
    }
    lines.push('  location ~* \\.map$ {');
    lines.push('    return 404;');
    lines.push('  }');
  }

  lines.push('}');
  return lines.join('\n');
}

/**
 * Generates the complete QuickFixBundle for a ScanReport across Next.js, Vercel,
 * and Nginx targets, or an empty clean bundle when no issues are detected.
 */
export function buildQuickFixBundle(report: ScanReport): QuickFixBundle {
  const { missingHeaderSpecs, hasExposedSourceMaps } =
    detectQuickFixIssues(report);

  if (missingHeaderSpecs.length === 0 && !hasExposedSourceMaps) {
    return {
      hasIssues: false,
      missingCheckIds: [],
      missingHeaderNames: [],
      hasExposedSourceMaps: false,
      snippets: [],
    };
  }

  const missingCheckIds: QuickFixCheckId[] = [
    ...missingHeaderSpecs.map((spec) => spec.checkId),
    ...(hasExposedSourceMaps ? (['source-maps'] as const) : []),
  ];

  const snippets: readonly QuickFixSnippet[] = [
    {
      target: 'next_config',
      filename: 'next.config.ts',
      language: 'typescript',
      code: buildNextConfigSnippet(missingHeaderSpecs, hasExposedSourceMaps),
    },
    {
      target: 'vercel_json',
      filename: 'vercel.json',
      language: 'json',
      code: buildVercelJsonSnippet(missingHeaderSpecs, hasExposedSourceMaps),
    },
    {
      target: 'nginx_conf',
      filename: 'nginx.conf',
      language: 'nginx',
      code: buildNginxConfSnippet(missingHeaderSpecs, hasExposedSourceMaps),
    },
  ];

  return {
    hasIssues: true,
    missingCheckIds,
    missingHeaderNames: missingHeaderSpecs.map((spec) => spec.headerName),
    hasExposedSourceMaps,
    snippets,
  };
}
