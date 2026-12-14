'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  FileCode2,
} from 'lucide-react';
import { buildQuickFixBundle } from '@/components/scan/quick-fix-snippets';
import { useLocale } from '@/context/LocaleContext';
import type { QuickFixTargetId, ScanReport } from '@/types/vibeshield';

export interface QuickFixSnippetCardProps {
  readonly report: ScanReport;
}

type CopyFeedbackState = {
  readonly status: 'idle' | 'copied' | 'error';
  readonly target: QuickFixTargetId | null;
};

/**
 * Copy-pasteable quick-fix configuration card tailored to missing HTTP security headers
 * and publicly exposed source maps, with explicit passive-scan scope boundaries.
 */
export function QuickFixSnippetCard({ report }: QuickFixSnippetCardProps) {
  const { dict } = useLocale();
  const { quickFix } = dict.scan;

  const bundle = useMemo(() => buildQuickFixBundle(report), [report]);
  const [activeTarget, setActiveTarget] =
    useState<QuickFixTargetId>('next_config');
  const [copyFeedback, setCopyFeedback] = useState<CopyFeedbackState>({
    status: 'idle',
    target: null,
  });

  const tabRefs = useRef<
    Partial<Record<QuickFixTargetId, HTMLButtonElement | null>>
  >({});

  if (!bundle.hasIssues) {
    return (
      <section
        aria-labelledby="quick-fix-heading"
        className="overflow-hidden rounded-[28px] border border-[#BFDBFE] bg-white shadow-luxury"
      >
        <div className="bg-ice-luxury space-y-3 border-b border-[#DBEAFE] p-6 sm:p-8">
          <span className="eyebrow-rule text-[#1D4ED8]">
            {quickFix.eyebrow}
          </span>
          <div className="flex items-start gap-3">
            <span className="mt-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#146C43]/25 bg-[#ECFDF5] text-[#146C43]">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="space-y-2">
              <h2
                id="quick-fix-heading"
                className="font-serif text-3xl font-normal text-[#0E2244]"
              >
                {quickFix.cleanTitle}
              </h2>
              <p className="max-w-3xl text-sm leading-relaxed text-[#52607A]">
                {quickFix.cleanDescription}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
          <p className="max-w-2xl text-xs leading-relaxed text-[#52607A] sm:text-sm">
            {quickFix.cleanScopeNote}
          </p>
          <a
            href="#express-sprint-cta"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full border border-[#0E2244] bg-[#0E2244] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#1A3B75] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] sm:text-sm"
          >
            <span>{quickFix.limitationCta}</span>
            <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </a>
        </div>
      </section>
    );
  }

  const activeSnippet =
    bundle.snippets.find((snippet) => snippet.target === activeTarget) ??
    bundle.snippets[0];

  const focusAndSelectTab = (nextTarget: QuickFixTargetId) => {
    setActiveTarget(nextTarget);
    setCopyFeedback({ status: 'idle', target: null });
    tabRefs.current[nextTarget]?.focus();
  };

  const handleTabKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    currentIndex: number,
  ) => {
    const snippets = bundle.snippets;
    let nextIndex: number | null = null;

    if (event.key === 'ArrowRight') {
      nextIndex = (currentIndex + 1) % snippets.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + snippets.length) % snippets.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = snippets.length - 1;
    }

    if (nextIndex !== null) {
      event.preventDefault();
      focusAndSelectTab(snippets[nextIndex].target);
    }
  };

  const handleCopySnippet = async () => {
    try {
      if (
        typeof navigator === 'undefined' ||
        !navigator.clipboard ||
        typeof navigator.clipboard.writeText !== 'function'
      ) {
        setCopyFeedback({ status: 'error', target: activeSnippet.target });
        return;
      }

      await navigator.clipboard.writeText(activeSnippet.code);
      setCopyFeedback({ status: 'copied', target: activeSnippet.target });
    } catch {
      setCopyFeedback({ status: 'error', target: activeSnippet.target });
    }
  };

  const showFeedbackForActive = copyFeedback.target === activeSnippet.target;
  let statusMessage = '';
  if (showFeedbackForActive && copyFeedback.status === 'copied') {
    statusMessage = quickFix.copiedFeedback;
  } else if (showFeedbackForActive && copyFeedback.status === 'error') {
    statusMessage = quickFix.copyErrorFeedback;
  }

  return (
    <section
      aria-labelledby="quick-fix-heading"
      className="overflow-hidden rounded-[28px] border border-[#BFDBFE] bg-white shadow-luxury"
    >
      <div className="bg-ice-luxury space-y-4 border-b border-[#DBEAFE] p-6 sm:p-8">
        <span className="eyebrow-rule text-[#1D4ED8]">{quickFix.eyebrow}</span>

        <div className="space-y-2">
          <h2
            id="quick-fix-heading"
            className="font-serif text-3xl font-normal text-[#0E2244]"
          >
            {quickFix.title}
          </h2>
          <p className="max-w-3xl text-sm leading-relaxed text-[#52607A]">
            {quickFix.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-xs font-semibold tracking-wider text-[#52607A] uppercase">
            {quickFix.detectedPrefix}
          </span>
          {bundle.missingHeaderNames.map((headerName) => (
            <span
              key={headerName}
              className="rounded-full border border-[#C94A22]/30 bg-[#FFF4ED] px-3 py-1 font-mono text-xs font-medium text-[#9A3412]"
            >
              {headerName}
            </span>
          ))}
          {bundle.hasExposedSourceMaps ? (
            <span className="rounded-full border border-[#B91C1C]/30 bg-[#FEF2F2] px-3 py-1 text-xs font-semibold text-[#B91C1C]">
              {quickFix.sourceMapsTag}
            </span>
          ) : null}
        </div>
      </div>

      <div className="space-y-5 p-6 sm:p-8">
        <div
          role="tablist"
          aria-label={quickFix.tabListLabel}
          className="inline-flex flex-wrap gap-2 rounded-full border border-[#BFDBFE] bg-[#F8FAFD] p-1.5"
        >
          {bundle.snippets.map((snippet, index) => {
            const isSelected = activeSnippet.target === snippet.target;
            return (
              <button
                key={snippet.target}
                ref={(el) => {
                  tabRefs.current[snippet.target] = el;
                }}
                type="button"
                role="tab"
                id={`quickfix-tab-${snippet.target}`}
                aria-selected={isSelected}
                aria-controls={`quickfix-panel-${snippet.target}`}
                tabIndex={isSelected ? 0 : -1}
                onClick={() => {
                  setActiveTarget(snippet.target);
                  setCopyFeedback({ status: 'idle', target: null });
                }}
                onKeyDown={(event) => handleTabKeyDown(event, index)}
                className={`rounded-full px-4 py-2 font-mono text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] sm:text-sm ${
                  isSelected
                    ? 'bg-[#0E2244] text-white shadow-sm'
                    : 'text-[#52607A] hover:text-[#0E2244]'
                }`}
              >
                {quickFix.tabs[snippet.target]}
              </button>
            );
          })}
        </div>

        <div
          role="tabpanel"
          id={`quickfix-panel-${activeSnippet.target}`}
          aria-labelledby={`quickfix-tab-${activeSnippet.target}`}
          className="overflow-hidden rounded-2xl border border-[#BFDBFE] bg-[#0E2244]"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/15 bg-[#091833] px-4 py-3 sm:px-5">
            <div className="flex items-center gap-2 font-mono text-xs font-medium text-[#DBEAFE]">
              <FileCode2 className="h-4 w-4 shrink-0 text-[#93C5FD]" aria-hidden="true" />
              <span>{activeSnippet.filename}</span>
            </div>

            <div className="flex items-center gap-3">
              <div
                role="status"
                aria-live="polite"
                aria-label={quickFix.copyButton}
                className="text-xs font-medium text-[#DBEAFE]"
              >
                {statusMessage}
              </div>

              <button
                type="button"
                onClick={handleCopySnippet}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#93C5FD]"
              >
                {showFeedbackForActive && copyFeedback.status === 'copied' ? (
                  <Check
                    className="h-3.5 w-3.5 shrink-0 text-[#93C5FD]"
                    aria-hidden="true"
                  />
                ) : (
                  <Copy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>{quickFix.copyButton}</span>
              </button>
            </div>
          </div>

          <pre
            tabIndex={0}
            className="overflow-x-auto bg-[#0E2244] p-4 font-mono text-xs leading-relaxed text-[#EFF6FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#93C5FD] sm:p-5"
          >
            <code>{activeSnippet.code}</code>
          </pre>
        </div>

        <div className="flex flex-col gap-4 rounded-2xl border border-[#C94A22]/25 bg-[#FFF4ED]/65 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.16em] text-[#9A3412] uppercase">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{quickFix.limitationBadge}</span>
            </div>
            <p className="text-xs leading-relaxed text-[#0E2244] sm:text-sm">
              {quickFix.limitationText}
            </p>
          </div>

          <a
            href="#express-sprint-cta"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-[#0E2244] px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#1A3B75] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] sm:text-sm"
          >
            <span>{quickFix.limitationCta}</span>
            <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </a>
        </div>
      </div>
    </section>
  );
}
