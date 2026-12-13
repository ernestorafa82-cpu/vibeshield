'use client';

import React from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import { useLocale } from '@/context/LocaleContext';
import type {
  FindingSeverity,
  ScanGrade,
  ScanReport,
} from '@/types/vibeshield';

export interface ScanScoreCardProps {
  readonly report: ScanReport;
}

const GRADE_STYLES: Readonly<Record<ScanGrade, string>> = {
  A: 'border-[#146C43]/30 bg-[#ECFDF5] text-[#146C43]',
  B: 'border-[#146C43]/25 bg-[#F0FDF4] text-[#146C43]',
  C: 'border-[#2563EB]/30 bg-[#EEF5FF] text-[#1A3B75]',
  D: 'border-[#C94A22]/35 bg-[#FFF4ED] text-[#9A3412]',
  F: 'border-[#B91C1C]/35 bg-[#FEF2F2] text-[#B91C1C]',
};

const SEVERITY_ORDER: readonly FindingSeverity[] = [
  'critical',
  'high',
  'medium',
  'low',
  'pass',
];

const SEVERITY_BADGE_STYLES: Readonly<Record<FindingSeverity, string>> = {
  critical: 'border-[#B91C1C]/30 bg-[#FEF2F2] text-[#B91C1C]',
  high: 'border-[#C94A22]/30 bg-[#FFF4ED] text-[#9A3412]',
  medium: 'border-[#2563EB]/25 bg-[#EEF5FF] text-[#1A3B75]',
  low: 'border-[#BFDBFE] bg-[#F8FAFD] text-[#52607A]',
  pass: 'border-[#146C43]/25 bg-[#ECFDF5] text-[#146C43]',
};

/**
 * Executive hardening score card with severity counters, HTTP metadata, and header matrix.
 */
export function ScanScoreCard({ report }: ScanScoreCardProps) {
  const { dict } = useLocale();
  const { scoreCard, severities, headersSection } = dict.scan;

  return (
    <section
      aria-labelledby="scan-score-heading"
      className="overflow-hidden rounded-[28px] border border-[#BFDBFE] bg-white shadow-luxury"
    >
      <div className="bg-ice-luxury grid gap-6 border-b border-[#DBEAFE] p-6 sm:p-8 lg:grid-cols-12 lg:items-center">
        <div className="space-y-3 lg:col-span-5">
          <span className="eyebrow-rule text-[#1D4ED8]">{scoreCard.heading}</span>
          <h2
            id="scan-score-heading"
            className="font-mono text-sm font-medium break-all text-[#0E2244] sm:text-base"
          >
            {report.finalUrl}
          </h2>
          <p className="text-xs text-[#52607A]">{scoreCard.finalUrlLabel}</p>
        </div>

        <div className="flex flex-wrap items-center gap-5 lg:col-span-7 lg:justify-end">
          <div className="rounded-2xl border border-[#BFDBFE] bg-white px-6 py-4 shadow-sm">
            <p className="text-[11px] font-semibold tracking-[0.18em] text-[#52607A] uppercase">
              {scoreCard.scoreLabel}
            </p>
            <p className="mt-1 font-serif text-4xl font-semibold text-[#0E2244] tabular-nums sm:text-5xl">
              <span>{report.score}</span>
              <span className="text-xl font-normal text-[#52607A]">/100</span>
            </p>
          </div>

          <div
            className={`flex min-w-[96px] flex-col items-center justify-center rounded-2xl border px-6 py-4 ${GRADE_STYLES[report.grade]}`}
          >
            <span className="text-[11px] font-semibold tracking-[0.18em] uppercase">
              {scoreCard.gradeLabel}
            </span>
            <span className="mt-1 font-serif text-4xl font-semibold sm:text-5xl">
              {report.grade}
            </span>
          </div>
        </div>
      </div>

      <div className="space-y-6 p-6 sm:p-8">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {SEVERITY_ORDER.map((severity) => (
            <div
              key={severity}
              className={`rounded-2xl border px-4 py-3 ${SEVERITY_BADGE_STYLES[severity]}`}
            >
              <p className="text-[11px] font-semibold tracking-wider uppercase">
                {severities[severity]}
              </p>
              <p className="mt-1 font-serif text-2xl font-semibold tabular-nums">
                {report.severityCounts[severity]}
              </p>
            </div>
          ))}
        </div>

        <dl className="grid grid-cols-2 gap-4 rounded-2xl border border-[#DBEAFE] bg-[#F8FAFD] p-4 sm:grid-cols-4">
          <div>
            <dt className="text-[11px] font-semibold tracking-wider text-[#52607A] uppercase">
              {scoreCard.statusLabel}
            </dt>
            <dd className="mt-1 font-mono text-sm font-medium text-[#0E2244] tabular-nums">
              HTTP {report.httpStatus}
            </dd>
          </div>

          <div>
            <dt className="text-[11px] font-semibold tracking-wider text-[#52607A] uppercase">
              {scoreCard.redirectsLabel}
            </dt>
            <dd className="mt-1 font-mono text-sm font-medium text-[#0E2244] tabular-nums">
              {report.redirectCount}
            </dd>
          </div>

          <div>
            <dt className="text-[11px] font-semibold tracking-wider text-[#52607A] uppercase">
              {scoreCard.bundlesLabel}
            </dt>
            <dd className="mt-1 font-mono text-sm font-medium text-[#0E2244] tabular-nums">
              {report.inspectedBundles.length}
            </dd>
          </div>

          <div>
            <dt className="text-[11px] font-semibold tracking-wider text-[#52607A] uppercase">
              {scoreCard.durationLabel}
            </dt>
            <dd className="mt-1 font-mono text-sm font-medium text-[#0E2244] tabular-nums">
              {report.durationMs} ms
            </dd>
          </div>
        </dl>

        <div className="space-y-3">
          <h3 className="text-sm font-semibold tracking-wide text-[#0E2244] uppercase">
            {headersSection.heading}
          </h3>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {report.headers.map((header) => (
              <div
                key={header.name}
                className={`flex items-start justify-between gap-3 rounded-xl border px-3.5 py-3 ${
                  header.present
                    ? 'border-[#146C43]/25 bg-[#ECFDF5]/60'
                    : 'border-[#C94A22]/25 bg-[#FFF4ED]/65'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-mono text-xs font-medium text-[#0E2244]">
                    {header.name}
                  </p>
                  {header.value ? (
                    <p
                      className="mt-1 truncate font-mono text-[11px] text-[#52607A]"
                      title={header.value}
                    >
                      {header.value}
                    </p>
                  ) : null}
                </div>

                <span
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    header.present
                      ? 'bg-[#146C43]/10 text-[#146C43]'
                      : 'bg-[#C94A22]/10 text-[#9A3412]'
                  }`}
                >
                  {header.present ? (
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {header.present
                      ? headersSection.presentLabel
                      : headersSection.missingLabel}
                  </span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
