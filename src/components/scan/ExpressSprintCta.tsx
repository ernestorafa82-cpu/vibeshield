'use client';

import React, { useMemo, useState, useSyncExternalStore } from 'react';
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  Mail,
  Share2,
} from 'lucide-react';
import {
  buildScanExpressMailtoHref,
  buildScanShareUrl,
  buildScanSummaryText,
} from '@/components/scan/scan-report';
import { useLocale } from '@/context/LocaleContext';
import { getSiteConfig, resolveClientSiteUrl } from '@/lib/config';
import type { ScanReport } from '@/types/vibeshield';

export interface ExpressSprintCtaProps {
  readonly report: ScanReport;
}

type CopyFeedbackState = 'idle' | 'summary' | 'share' | 'error';

const subscribeNoop = () => () => {};

/**
 * High-conversion deep-navy Express 24h Hardening Sprint CTA card ($500 USD / 480 €).
 */
export function ExpressSprintCta({ report }: ExpressSprintCtaProps) {
  const { locale, dict } = useLocale();
  const { expressSprint } = dict.scan;
  const [copyFeedback, setCopyFeedback] = useState<CopyFeedbackState>('idle');

  const config = getSiteConfig();
  const runtimeOrigin = useSyncExternalStore(
    subscribeNoop,
    () => (typeof window !== 'undefined' ? window.location.origin : null),
    () => null,
  );
  const effectiveSiteUrl = resolveClientSiteUrl(config, runtimeOrigin);

  const summaryText = useMemo(
    () => buildScanSummaryText(report, dict, locale),
    [report, dict, locale],
  );

  const shareUrl = useMemo(
    () =>
      buildScanShareUrl(
        effectiveSiteUrl,
        report.finalUrl || report.targetUrl,
        locale,
      ),
    [effectiveSiteUrl, report.finalUrl, report.targetUrl, locale],
  );

  const mailtoHref = useMemo(
    () =>
      buildScanExpressMailtoHref(
        report,
        dict,
        locale,
        config.contactEmail,
        effectiveSiteUrl,
      ),
    [report, dict, locale, config.contactEmail, effectiveSiteUrl],
  );

  const copyToClipboard = async (
    text: string,
    successState: 'summary' | 'share',
  ) => {
    try {
      if (
        typeof navigator === 'undefined' ||
        !navigator.clipboard ||
        typeof navigator.clipboard.writeText !== 'function'
      ) {
        setCopyFeedback('error');
        return;
      }

      await navigator.clipboard.writeText(text);
      setCopyFeedback(successState);
    } catch {
      setCopyFeedback('error');
    }
  };

  let statusMessage = '';
  if (copyFeedback === 'summary') {
    statusMessage = expressSprint.copiedSummaryFeedback;
  } else if (copyFeedback === 'share') {
    statusMessage = expressSprint.copiedShareUrlFeedback;
  } else if (copyFeedback === 'error') {
    statusMessage = expressSprint.copyErrorFeedback;
  }

  return (
    <section
      id="express-sprint-cta"
      aria-labelledby="express-sprint-heading"
      className="bg-navy-pinstripe ice-shimmer-top scroll-mt-28 overflow-hidden rounded-[28px] border border-[#93C5FD]/30 p-6 text-white shadow-luxury-dark sm:p-8 lg:p-10"
    >
      <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
        <div className="space-y-5 lg:col-span-7">
          <div className="flex flex-wrap items-center gap-3">
            <span className="eyebrow-rule text-[#93C5FD]">
              {expressSprint.badge}
            </span>
            <span className="rounded-full border border-[#93C5FD]/40 bg-[#DBEAFE]/15 px-3.5 py-1 font-mono text-xs font-semibold text-[#DBEAFE]">
              {expressSprint.priceBadge}
            </span>
          </div>

          <h2
            id="express-sprint-heading"
            className="font-serif text-3xl leading-[1.08] font-normal text-white sm:text-4xl"
          >
            {expressSprint.title}
          </h2>

          <p className="max-w-2xl text-sm leading-relaxed text-[#DBEAFE]/85 sm:text-base">
            {expressSprint.subtitle}
          </p>

          <ul className="space-y-2.5 pt-1">
            {expressSprint.guarantees.map((guarantee) => (
              <li
                key={guarantee}
                className="flex items-start gap-2.5 text-xs text-white/90 sm:text-sm"
              >
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#93C5FD]"
                  aria-hidden="true"
                />
                <span>{guarantee}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex flex-col gap-3 rounded-2xl border border-white/15 bg-white/5 p-5 backdrop-blur-sm lg:col-span-5">
          {config.expressCheckoutUrl ? (
            <a
              href={config.expressCheckoutUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-white px-5 py-3.5 text-center text-sm font-semibold text-[#0E2244] shadow-sm transition-colors hover:bg-[#DBEAFE] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#93C5FD]"
            >
              <span>{expressSprint.checkoutCta}</span>
              <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </a>
          ) : null}

          <a
            href={mailtoHref}
            className={`inline-flex items-center justify-center gap-2 rounded-full px-5 py-3.5 text-center text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#93C5FD] ${
              config.expressCheckoutUrl
                ? 'border border-[#93C5FD]/45 bg-[#1A3B75]/70 text-white hover:bg-[#1A3B75]'
                : 'bg-white text-[#0E2244] shadow-sm hover:bg-[#DBEAFE]'
            }`}
          >
            <Mail className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{expressSprint.emailCta}</span>
          </a>

          {config.auditCheckoutUrl ? (
            <a
              href={config.auditCheckoutUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-full border border-[#93C5FD]/50 bg-[#0E2244]/60 px-5 py-3 text-center text-sm font-semibold text-[#DBEAFE] transition-colors hover:border-[#93C5FD] hover:bg-[#1A3B75]/75 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#93C5FD]"
            >
              <span>{expressSprint.auditCheckoutCta}</span>
              <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </a>
          ) : null}

          <div className="grid gap-2.5 pt-1 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => copyToClipboard(summaryText, 'summary')}
              className="inline-flex items-center justify-center gap-2 rounded-full border border-white/25 bg-white/5 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#93C5FD]"
            >
              {copyFeedback === 'summary' ? (
                <Check className="h-3.5 w-3.5 shrink-0 text-[#93C5FD]" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>{expressSprint.copySummaryCta}</span>
            </button>

            <button
              type="button"
              onClick={() => copyToClipboard(shareUrl, 'share')}
              className="inline-flex items-center justify-center gap-2 rounded-full border border-white/25 bg-white/5 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#93C5FD]"
            >
              {copyFeedback === 'share' ? (
                <Check className="h-3.5 w-3.5 shrink-0 text-[#93C5FD]" aria-hidden="true" />
              ) : (
                <Share2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>{expressSprint.copyShareUrlCta}</span>
            </button>
          </div>

          <div
            role="status"
            aria-live="polite"
            aria-label={expressSprint.copySummaryCta}
            className="min-h-[1.25rem] text-center text-xs text-[#DBEAFE]"
          >
            {statusMessage}
          </div>
        </div>
      </div>
    </section>
  );
}
