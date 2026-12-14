'use client';

import React, {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import {
  AlertCircle,
  Loader2,
  Lock,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { ExpressSprintCta } from '@/components/scan/ExpressSprintCta';
import { QuickFixSnippetCard } from '@/components/scan/QuickFixSnippetCard';
import { ScanFindingsList } from '@/components/scan/ScanFindingsList';
import { ScanScoreCard } from '@/components/scan/ScanScoreCard';
import { normalizeUserUrlInput } from '@/components/scan/scan-report';
import { useLocale } from '@/context/LocaleContext';
import type {
  ScanApiResponse,
  ScanErrorCode,
  ScanReport,
} from '@/types/vibeshield';

type ScanStatus = 'idle' | 'loading' | 'success' | 'error';

interface ScanErrorState {
  readonly code: ScanErrorCode;
  readonly message: string;
}

const EXAMPLE_URLS: readonly string[] = [
  'https://vercel.com',
  'https://nextjs.org',
  'https://supabase.com',
];

function syncScanQueryParams(targetUrl: string, locale: string): void {
  if (
    typeof window === 'undefined' ||
    typeof window.history?.replaceState !== 'function'
  ) {
    return;
  }

  try {
    const nextUrl = new URL(window.location.href);
    nextUrl.searchParams.set('url', targetUrl);
    nextUrl.searchParams.set('lang', locale);
    window.history.replaceState(
      window.history.state,
      '',
      `${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`,
    );
  } catch {
    // Ignore history API errors in restricted environments
  }
}

/**
 * Interactive live passive scanner orchestrator for /scan.
 */
export function ScanExperience() {
  const { locale, dict } = useLocale();
  const searchParams = useSearchParams();
  const initialUrlParam = searchParams.get('url');

  const [urlInput, setUrlInput] = useState<string>(
    () => initialUrlParam ?? '',
  );
  const [status, setStatus] = useState<ScanStatus>(() =>
    initialUrlParam?.trim() ? 'loading' : 'idle',
  );
  const [report, setReport] = useState<ScanReport | null>(null);
  const [error, setError] = useState<ScanErrorState | null>(null);

  const inputId = useId();
  const errorMessageId = useId();
  const localeRef = useRef(locale);
  const dictRef = useRef(dict);
  const completedAutoUrlRef = useRef<string | null>(null);
  const activeControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    localeRef.current = locale;
    dictRef.current = dict;
  }, [locale, dict]);

  const executeScan = useCallback(
    async (
      normalizedUrl: string,
      signal: AbortSignal,
      onSettled?: () => void,
    ) => {
      try {
        const response = await fetch('/api/scan', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            url: normalizedUrl,
            locale: localeRef.current,
          }),
          signal,
        });

        let payload: ScanApiResponse | null = null;
        try {
          payload = (await response.json()) as ScanApiResponse;
        } catch {
          payload = null;
        }

        if (signal.aborted) {
          return;
        }

        onSettled?.();

        if (!payload) {
          setReport(null);
          setError({
            code: 'UPSTREAM_UNREACHABLE',
            message: dictRef.current.scan.errors.UPSTREAM_UNREACHABLE,
          });
          setStatus('error');
          return;
        }

        if (!payload.ok) {
          setReport(null);
          setError({
            code: payload.error.code,
            message:
              dictRef.current.scan.errors[payload.error.code] ??
              payload.error.message,
          });
          setStatus('error');
          return;
        }

        setError(null);
        setReport(payload.report);
        setStatus('success');
      } catch (err) {
        if (
          signal.aborted ||
          (err instanceof DOMException && err.name === 'AbortError')
        ) {
          return;
        }

        onSettled?.();
        setReport(null);
        setError({
          code: 'UPSTREAM_UNREACHABLE',
          message: dictRef.current.scan.errors.UPSTREAM_UNREACHABLE,
        });
        setStatus('error');
      }
    },
    [],
  );

  useEffect(() => {
    const trimmedParam = initialUrlParam?.trim() ?? '';
    if (!trimmedParam) {
      return;
    }

    const normalized = normalizeUserUrlInput(trimmedParam);
    if (!normalized || completedAutoUrlRef.current === normalized) {
      return;
    }

    activeControllerRef.current?.abort();
    const controller = new AbortController();
    activeControllerRef.current = controller;

    setUrlInput(normalized);
    setError(null);
    setStatus('loading');

    void executeScan(normalized, controller.signal, () => {
      completedAutoUrlRef.current = normalized;
    });

    return () => {
      controller.abort();
    };
  }, [initialUrlParam, executeScan]);

  const startManualScan = (rawCandidate: string) => {
    const normalized = normalizeUserUrlInput(rawCandidate);
    if (!normalized) {
      setReport(null);
      setError({
        code: 'INVALID_URL',
        message: dict.scan.errors.INVALID_URL,
      });
      setStatus('error');
      return;
    }

    setUrlInput(normalized);
    setError(null);
    setStatus('loading');

    activeControllerRef.current?.abort();
    const controller = new AbortController();
    activeControllerRef.current = controller;
    completedAutoUrlRef.current = normalized;

    syncScanQueryParams(normalized, locale);
    void executeScan(normalized, controller.signal);
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    startManualScan(urlInput);
  };

  const localizedErrorMessage = error
    ? (dict.scan.errors[error.code] ?? error.message)
    : null;

  return (
    <div className="mx-auto max-w-[1360px] space-y-8 px-5 py-8 sm:px-8 lg:px-10 lg:py-12">
      <section
        aria-labelledby="scan-hero-title"
        className="overflow-hidden rounded-[30px] border border-[#BFDBFE] bg-white shadow-luxury"
      >
        <div className="bg-ice-luxury border-b border-[#DBEAFE] px-6 py-8 sm:px-10 sm:py-10">
          <span className="eyebrow-rule text-[#1D4ED8]">
            {dict.scan.eyebrow}
          </span>

          <h1
            id="scan-hero-title"
            className="mt-4 max-w-4xl font-serif text-4xl leading-[1.04] font-normal text-[#0E2244] sm:text-5xl lg:text-[3.25rem]"
          >
            {dict.scan.title}
          </h1>

          <p className="mt-4 max-w-3xl text-sm leading-relaxed text-[#52607A] sm:text-base">
            {dict.scan.subtitle}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-6 sm:p-10" noValidate>
          <div className="space-y-2">
            <label
              htmlFor={inputId}
              className="block text-xs font-semibold tracking-wider text-[#0E2244] uppercase"
            >
              {dict.scan.inputLabel}
            </label>

            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#52607A]"
                  aria-hidden="true"
                />
                <input
                  id={inputId}
                  name="url"
                  type="text"
                  inputMode="url"
                  autoComplete="url"
                  value={urlInput}
                  onChange={(event) => setUrlInput(event.target.value)}
                  placeholder={dict.scan.inputPlaceholder}
                  disabled={status === 'loading'}
                  aria-invalid={status === 'error' ? true : undefined}
                  aria-describedby={
                    status === 'error' && localizedErrorMessage
                      ? errorMessageId
                      : undefined
                  }
                  className="w-full rounded-full border border-[#BFDBFE] bg-[#F8FAFD] py-3.5 pr-4 pl-11 font-mono text-sm text-[#0E2244] placeholder:text-[#52607A]/65 focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 disabled:cursor-not-allowed disabled:opacity-65"
                />
              </div>

              <button
                type="submit"
                disabled={status === 'loading'}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-[#0E2244] px-7 py-3.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#1A3B75] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] disabled:cursor-not-allowed disabled:opacity-75"
              >
                {status === 'loading' ? (
                  <>
                    <Loader2
                      className="h-4 w-4 animate-spin"
                      aria-hidden="true"
                    />
                    <span>{dict.scan.scanningButton}</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    <span>{dict.scan.submitButton}</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              {EXAMPLE_URLS.map((exampleUrl) => (
                <button
                  key={exampleUrl}
                  type="button"
                  disabled={status === 'loading'}
                  onClick={() => startManualScan(exampleUrl)}
                  className="rounded-full border border-[#DBEAFE] bg-[#EEF5FF]/70 px-3 py-1 font-mono text-xs text-[#1A3B75] transition-colors hover:border-[#2563EB] hover:bg-[#DBEAFE]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] disabled:opacity-50"
                >
                  {exampleUrl.replace(/^https:\/\//, '')}
                </button>
              ))}
            </div>

            <p className="flex items-center gap-1.5 text-xs text-[#52607A]">
              <Lock className="h-3.5 w-3.5 shrink-0 text-[#146C43]" aria-hidden="true" />
              <span>{dict.scan.legalNote}</span>
            </p>
          </div>
        </form>
      </section>

      {status === 'loading' ? (
        <section
          role="status"
          aria-live="polite"
          aria-busy="true"
          className="rounded-[28px] border border-[#BFDBFE] bg-white p-6 shadow-luxury sm:p-8"
        >
          <div className="flex items-center gap-3">
            <Loader2
              className="h-5 w-5 animate-spin text-[#2563EB]"
              aria-hidden="true"
            />
            <p className="font-serif text-2xl font-normal text-[#0E2244]">
              {dict.scan.scanningButton}
            </p>
          </div>

          <ul className="mt-5 grid gap-3 sm:grid-cols-3">
            {dict.scan.loadingSteps.map((step, index) => (
              <li
                key={step}
                className="rounded-2xl border border-[#DBEAFE] bg-[#F8FAFD] p-4"
              >
                <span className="font-mono text-xs font-semibold text-[#1D4ED8]">
                  0{index + 1}
                </span>
                <p className="mt-1.5 text-xs leading-relaxed text-[#0E2244] sm:text-sm">
                  {step}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {status === 'error' && localizedErrorMessage ? (
        <div
          id={errorMessageId}
          role="alert"
          className="flex items-start gap-3.5 rounded-[24px] border border-[#C94A22]/35 bg-[#FFF4ED] p-5 text-[#9A3412] shadow-sm sm:p-6"
        >
          <AlertCircle
            className="mt-0.5 h-5 w-5 shrink-0 text-[#C94A22]"
            aria-hidden="true"
          />
          <p className="text-sm font-medium leading-relaxed">
            {localizedErrorMessage}
          </p>
        </div>
      ) : null}

      {status === 'success' && report ? (
        <div className="space-y-8">
          <ScanScoreCard report={report} />
          <QuickFixSnippetCard report={report} />
          <ScanFindingsList
            findings={report.findings}
            severityCounts={report.severityCounts}
          />
          <ExpressSprintCta report={report} />
        </div>
      ) : null}
    </div>
  );
}
