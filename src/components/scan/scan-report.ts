import { buildMailtoHref } from '@/lib/calculator';
import type {
  Dictionary,
  FindingSeverity,
  Locale,
  ScanFinding,
  ScanReport,
} from '@/types/vibeshield';

const SCHEME_PREFIX_RE = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;

const SEVERITY_ORDER: readonly FindingSeverity[] = [
  'critical',
  'high',
  'medium',
  'low',
  'pass',
];

const SEVERITY_RANK: Readonly<Record<FindingSeverity, number>> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
  pass: 4,
};

const MAX_MAILTO_BODY_LENGTH = 1320;

/**
 * Normalizes user-entered URL input by trimming whitespace and prepending
 * `https://` when no explicit URI scheme is provided.
 */
export function normalizeUserUrlInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    return '';
  }

  if (!SCHEME_PREFIX_RE.test(trimmed)) {
    return `https://${trimmed}`;
  }

  return trimmed;
}

/**
 * Builds a clean absolute shareable link for a scanned target URL and locale.
 */
export function buildScanShareUrl(
  siteUrl: string,
  targetUrl: string,
  locale: Locale,
): string {
  let origin: string;
  try {
    origin = new URL(siteUrl).origin;
  } catch {
    origin = siteUrl.replace(/\/+$/, '');
  }

  return `${origin}/scan?url=${encodeURIComponent(targetUrl)}&lang=${locale}`;
}

function sortFindingsBySeverity(
  findings: readonly ScanFinding[],
): ScanFinding[] {
  return [...findings].sort(
    (a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity],
  );
}

/**
 * Builds a human-readable plain-text technical summary of a ScanReport.
 */
export function buildScanSummaryText(
  report: ScanReport,
  dict: Dictionary,
  locale: Locale,
): string {
  const lines: string[] = [
    `VibeShield — ${dict.scan.scoreCard.heading}`,
    '',
    `${dict.scan.scoreCard.finalUrlLabel}: ${report.finalUrl}`,
    `${dict.scan.scoreCard.scoreLabel}: ${report.score}/100 · ${dict.scan.scoreCard.gradeLabel}: ${report.grade}`,
    `${dict.scan.scoreCard.statusLabel}: HTTP ${report.httpStatus} · ${dict.scan.scoreCard.redirectsLabel}: ${report.redirectCount} · ${dict.scan.scoreCard.bundlesLabel}: ${report.inspectedBundles.length} · ${dict.scan.scoreCard.durationLabel}: ${report.durationMs} ms`,
    '',
  ];

  const countsLine = SEVERITY_ORDER.map(
    (severity) => `${dict.scan.severities[severity]}: ${report.severityCounts[severity]}`,
  ).join(' | ');
  lines.push(countsLine);

  const actionableFindings = sortFindingsBySeverity(
    report.findings.filter((finding) => finding.severity !== 'pass'),
  );

  lines.push('');
  lines.push(`${dict.scan.findingsSection.heading}:`);

  if (actionableFindings.length === 0) {
    lines.push(
      locale === 'es'
        ? '- Sin hallazgos de riesgo detectados en el escaneo pasivo.'
        : '- No risk findings detected in the passive scan.',
    );
    return lines.join('\n');
  }

  for (const finding of actionableFindings) {
    lines.push(
      `- [${dict.scan.severities[finding.severity].toUpperCase()}] (${dict.scan.categories[finding.category]}) ${finding.title}`,
    );
    if (finding.evidence) {
      lines.push(`  ${dict.scan.findingsSection.evidenceLabel}: ${finding.evidence}`);
    }
    lines.push(
      `  ${dict.scan.findingsSection.recommendationLabel}: ${finding.recommendation}`,
    );
  }

  return lines.join('\n');
}

function extractHost(url: string): string {
  try {
    return new URL(url).host || url;
  } catch {
    return url;
  }
}

/**
 * Builds a pre-filled `mailto:` link for the Express 24h Hardening Sprint
 * keeping the unencoded body strictly under 1350 characters for mail client compatibility.
 */
export function buildScanExpressMailtoHref(
  report: ScanReport,
  dict: Dictionary,
  locale: Locale,
  contactEmail: string,
  siteUrl: string,
): string {
  const host = extractHost(report.finalUrl || report.targetUrl);
  const subject = `${dict.scan.expressSprint.mailtoSubjectPrefix} · ${host} (${report.score}/100)`;
  const shareUrl = buildScanShareUrl(
    siteUrl,
    report.finalUrl || report.targetUrl,
    locale,
  );

  const headerLines = [
    dict.scan.expressSprint.title,
    `${dict.scan.scoreCard.finalUrlLabel}: ${report.finalUrl}`,
    `${dict.scan.scoreCard.scoreLabel}: ${report.score}/100 (${report.grade})`,
    `${locale === 'es' ? 'Enlace de auditoría' : 'Audit link'}: ${shareUrl}`,
    '',
    locale === 'es'
      ? 'Principales hallazgos para cerrar en 24h:'
      : 'Top findings to fix in 24h:',
  ];

  const actionableFindings = sortFindingsBySeverity(
    report.findings.filter((finding) => finding.severity !== 'pass'),
  );

  const findingLines =
    actionableFindings.length > 0
      ? actionableFindings.slice(0, 5).map(
          (finding) =>
            `- [${dict.scan.severities[finding.severity].toUpperCase()}] ${finding.title}`,
        )
      : [
          locale === 'es'
            ? '- Revisión preventiva de hardening antes de producción.'
            : '- Preventive pre-launch hardening check.',
        ];

  const bodyLines = [...headerLines];
  for (const line of findingLines) {
    const candidate = [...bodyLines, line].join('\n');
    if (candidate.length > MAX_MAILTO_BODY_LENGTH) {
      break;
    }
    bodyLines.push(line);
  }

  let body = bodyLines.join('\n');
  if (body.length > MAX_MAILTO_BODY_LENGTH) {
    body = `${body.slice(0, MAX_MAILTO_BODY_LENGTH - 3)}...`;
  }

  return buildMailtoHref(contactEmail, subject, body);
}
