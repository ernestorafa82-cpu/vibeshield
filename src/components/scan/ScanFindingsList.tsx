'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Info,
  ShieldAlert,
} from 'lucide-react';
import { useLocale } from '@/context/LocaleContext';
import type {
  FindingSeverity,
  ScanFinding,
  ScanSeverityCounts,
} from '@/types/vibeshield';

export interface ScanFindingsListProps {
  readonly findings: readonly ScanFinding[];
  readonly severityCounts: ScanSeverityCounts;
}

type FilterOption = 'all' | FindingSeverity;

const SEVERITY_FILTERS: readonly FindingSeverity[] = [
  'critical',
  'high',
  'medium',
  'low',
  'pass',
];

const SEVERITY_PILL_STYLES: Readonly<Record<FindingSeverity, string>> = {
  critical: 'border-[#B91C1C]/35 bg-[#FEF2F2] text-[#B91C1C]',
  high: 'border-[#C94A22]/35 bg-[#FFF4ED] text-[#9A3412]',
  medium: 'border-[#2563EB]/30 bg-[#EEF5FF] text-[#1A3B75]',
  low: 'border-[#BFDBFE] bg-[#F8FAFD] text-[#52607A]',
  pass: 'border-[#146C43]/30 bg-[#ECFDF5] text-[#146C43]',
};

const SEVERITY_CARD_ACCENT: Readonly<Record<FindingSeverity, string>> = {
  critical: 'border-[#B91C1C]/25',
  high: 'border-[#C94A22]/25',
  medium: 'border-[#BFDBFE]',
  low: 'border-[#DBEAFE]',
  pass: 'border-[#146C43]/20',
};

function renderSeverityIcon(severity: FindingSeverity) {
  switch (severity) {
    case 'critical':
      return <AlertOctagon className="h-3.5 w-3.5" aria-hidden="true" />;
    case 'high':
      return <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />;
    case 'medium':
      return <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />;
    case 'low':
      return <Info className="h-3.5 w-3.5" aria-hidden="true" />;
    case 'pass':
      return <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />;
  }
}

/**
 * Filterable WAI-ARIA findings list with observed monospace evidence and remediation guidance.
 */
export function ScanFindingsList({
  findings,
  severityCounts,
}: ScanFindingsListProps) {
  const { dict } = useLocale();
  const { findingsSection, severities, categories } = dict.scan;
  const [selectedFilter, setSelectedFilter] = useState<FilterOption>('all');

  const filteredFindings = useMemo(() => {
    if (selectedFilter === 'all') {
      return findings;
    }
    return findings.filter((finding) => finding.severity === selectedFilter);
  }, [findings, selectedFilter]);

  return (
    <section
      aria-labelledby="scan-findings-heading"
      className="space-y-5 rounded-[28px] border border-[#BFDBFE] bg-white p-6 shadow-luxury sm:p-8"
    >
      <div className="flex flex-col gap-4 border-b border-[#DBEAFE] pb-5 lg:flex-row lg:items-center lg:justify-between">
        <h2
          id="scan-findings-heading"
          className="font-serif text-3xl font-normal text-[#0E2244]"
        >
          {findingsSection.heading}
        </h2>

        <div
          role="group"
          aria-label={findingsSection.heading}
          className="flex flex-wrap gap-2"
        >
          <button
            type="button"
            aria-pressed={selectedFilter === 'all'}
            onClick={() => setSelectedFilter('all')}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
              selectedFilter === 'all'
                ? 'border-[#0E2244] bg-[#0E2244] text-white'
                : 'border-[#BFDBFE] bg-[#F8FAFD] text-[#0E2244] hover:border-[#2563EB]'
            }`}
          >
            {findingsSection.filterAllLabel} ({findings.length})
          </button>

          {SEVERITY_FILTERS.map((severity) => {
            const isActive = selectedFilter === severity;
            return (
              <button
                key={severity}
                type="button"
                aria-pressed={isActive}
                onClick={() => setSelectedFilter(severity)}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                  isActive
                    ? 'border-[#0E2244] bg-[#0E2244] text-white'
                    : 'border-[#BFDBFE] bg-[#F8FAFD] text-[#52607A] hover:border-[#2563EB] hover:text-[#0E2244]'
                }`}
              >
                {severities[severity]} ({severityCounts[severity]})
              </button>
            );
          })}
        </div>
      </div>

      {filteredFindings.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-[#BFDBFE] bg-[#F8FAFD] px-5 py-8 text-center text-sm text-[#52607A]">
          {findingsSection.emptyFilterLabel}
        </p>
      ) : (
        <ul className="space-y-4">
          {filteredFindings.map((finding) => (
            <li
              key={finding.id}
              className={`rounded-2xl border bg-[#F8FAFD]/70 p-5 sm:p-6 ${SEVERITY_CARD_ACCENT[finding.severity]}`}
            >
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${SEVERITY_PILL_STYLES[finding.severity]}`}
                >
                  {renderSeverityIcon(finding.severity)}
                  <span>{severities[finding.severity]}</span>
                </span>

                <span className="rounded-full border border-[#BFDBFE] bg-white px-3 py-1 text-xs font-medium text-[#1A3B75]">
                  {categories[finding.category]}
                </span>
              </div>

              <h3 className="mt-3 font-serif text-2xl font-normal text-[#0E2244]">
                {finding.title}
              </h3>

              <p className="mt-1.5 text-sm leading-relaxed text-[#52607A]">
                {finding.description}
              </p>

              <div className="mt-4 grid gap-3 lg:grid-cols-2">
                <div className="rounded-xl border border-[#DBEAFE] bg-white p-3.5">
                  <p className="text-[11px] font-semibold tracking-wider text-[#52607A] uppercase">
                    {findingsSection.evidenceLabel}
                  </p>
                  <pre className="mt-1.5 overflow-x-auto font-mono text-xs whitespace-pre-wrap break-all text-[#0E2244]">
                    {finding.evidence ?? findingsSection.noEvidenceLabel}
                  </pre>
                </div>

                <div className="rounded-xl border border-[#BFDBFE] bg-[#EEF5FF]/70 p-3.5">
                  <p className="text-[11px] font-semibold tracking-wider text-[#1A3B75] uppercase">
                    {findingsSection.recommendationLabel}
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#0E2244] sm:text-sm">
                    {finding.recommendation}
                  </p>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
