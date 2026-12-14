import React from 'react';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildScanExpressMailtoHref,
  buildScanShareUrl,
  buildScanSummaryText,
  normalizeUserUrlInput,
} from '@/components/scan/scan-report';
import { ScanExperience } from '@/components/scan/ScanExperience';
import { LocaleProvider } from '@/context/LocaleContext';
import { dictionaries } from '@/data/i18n';
import type { Locale, ScanReport } from '@/types/vibeshield';

let mockSearchParams = new URLSearchParams();

vi.mock('next/navigation', () => ({
  useSearchParams: () => mockSearchParams,
}));

const SAMPLE_REPORT: ScanReport = {
  targetUrl: 'https://acme.vercel.app',
  finalUrl: 'https://acme.vercel.app/',
  scannedAt: '2026-12-13T16:00:00.000Z',
  durationMs: 420,
  httpStatus: 200,
  redirectCount: 1,
  score: 58,
  grade: 'D',
  severityCounts: {
    critical: 1,
    high: 1,
    medium: 1,
    low: 0,
    pass: 1,
  },
  findings: [
    {
      id: 'f-secret',
      checkId: 'exposed-secret',
      category: 'secrets',
      severity: 'critical',
      title: 'Supabase service_role JWT exposed in client bundle',
      description: 'A privileged server secret was matched inside a public JS asset.',
      evidence: '/_next/static/chunks/app-123.js -> eyJhbGciOiJIUzI1NiIs...',
      recommendation: 'Rotate the service_role key immediately and move privileged queries to server routes.',
      scoreDeduction: 30,
    },
    {
      id: 'f-csp',
      checkId: 'header-csp',
      category: 'headers',
      severity: 'high',
      title: 'Missing Content-Security-Policy header',
      description: 'No CSP policy restricts inline scripts or unauthorized third-party origins.',
      evidence: 'HTTP 200 response omitted Content-Security-Policy',
      recommendation: 'Configure a strict Content-Security-Policy header in next.config or middleware.',
      scoreDeduction: 8,
    },
    {
      id: 'f-maps',
      checkId: 'source-maps',
      category: 'source_maps',
      severity: 'medium',
      title: 'Public production source map accessible',
      description: 'Original TypeScript source files can be reconstructed from .js.map.',
      evidence: 'HTTP 200 https://acme.vercel.app/_next/static/chunks/app-123.js.map',
      recommendation: 'Disable productionBrowserSourceMaps or restrict .map file serving at the edge.',
      scoreDeduction: 4,
    },
    {
      id: 'f-hsts',
      checkId: 'header-hsts',
      category: 'headers',
      severity: 'pass',
      title: 'Strict-Transport-Security enabled',
      description: 'HSTS header enforces HTTPS connections.',
      evidence: 'max-age=63072000; includeSubDomains',
      recommendation: 'Keep HSTS max-age >= 31536000.',
      scoreDeduction: 0,
    },
  ],
  inspectedBundles: [
    'https://acme.vercel.app/_next/static/chunks/app-123.js',
    'https://acme.vercel.app/_next/static/chunks/vendor-456.js',
  ],
  headers: [
    {
      name: 'Content-Security-Policy',
      present: false,
      value: null,
    },
    {
      name: 'Strict-Transport-Security',
      present: true,
      value: 'max-age=63072000; includeSubDomains',
    },
    {
      name: 'X-Content-Type-Options',
      present: true,
      value: 'nosniff',
    },
  ],
  securityTxtFound: false,
};

function renderScanExperience(initialLocale: Locale = 'es') {
  return render(
    <LocaleProvider dictionaries={dictionaries} initialLocale={initialLocale}>
      <ScanExperience />
    </LocaleProvider>,
  );
}

describe('scan-report helpers', () => {
  it('normalizes URL inputs without scheme to https:// while preserving explicit schemes', () => {
    expect(normalizeUserUrlInput('app.vercel.app')).toBe('https://app.vercel.app');
    expect(normalizeUserUrlInput('  my-app.com/dashboard  ')).toBe(
      'https://my-app.com/dashboard',
    );
    expect(normalizeUserUrlInput('http://insecure.example.com')).toBe(
      'http://insecure.example.com',
    );
    expect(normalizeUserUrlInput('https://secure.example.com')).toBe(
      'https://secure.example.com',
    );
    expect(normalizeUserUrlInput('   ')).toBe('');
  });

  it('builds shareable URL, plain-text summary, and concise Express 24h mailto href', () => {
    const shareUrl = buildScanShareUrl(
      'https://velnea.es/',
      'https://acme.vercel.app/',
      'es',
    );
    expect(shareUrl).toBe(
      'https://velnea.es/scan?url=https%3A%2F%2Facme.vercel.app%2F&lang=es',
    );

    const summary = buildScanSummaryText(SAMPLE_REPORT, dictionaries.es, 'es');
    expect(summary).toContain('https://acme.vercel.app/');
    expect(summary).toContain('58/100');
    expect(summary).toContain('D');
    expect(summary).toContain('Supabase service_role JWT exposed in client bundle');
    expect(summary).toContain('Rotate the service_role key immediately');

    const mailtoHref = buildScanExpressMailtoHref(
      SAMPLE_REPORT,
      dictionaries.es,
      'es',
      'hola@velnea.es',
      'https://velnea.es',
    );
    expect(mailtoHref.startsWith('mailto:hola@velnea.es?')).toBe(true);

    const parsedMailto = new URL(mailtoHref);
    const subject = parsedMailto.searchParams.get('subject') ?? '';
    const body = parsedMailto.searchParams.get('body') ?? '';

    expect(subject).toContain(dictionaries.es.scan.expressSprint.mailtoSubjectPrefix);
    expect(subject).toContain('acme.vercel.app');
    expect(subject).toContain('(58/100)');
    expect(body.length).toBeLessThan(1350);
    expect(body).toContain(shareUrl);
    expect(body).toContain('Supabase service_role JWT exposed in client bundle');
  });
});

describe('ScanExperience', () => {
  const originalCheckoutUrl = process.env.NEXT_PUBLIC_EXPRESS_CHECKOUT_URL;
  const originalAuditCheckoutUrl = process.env.NEXT_PUBLIC_AUDIT_CHECKOUT_URL;
  const originalSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;

  beforeEach(() => {
    mockSearchParams = new URLSearchParams();
    window.localStorage.clear();
    document.documentElement.lang = 'es';
    window.history.replaceState(null, '', '/scan');
    delete process.env.NEXT_PUBLIC_EXPRESS_CHECKOUT_URL;
    delete process.env.NEXT_PUBLIC_AUDIT_CHECKOUT_URL;
    delete process.env.NEXT_PUBLIC_SITE_URL;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (originalCheckoutUrl === undefined) {
      delete process.env.NEXT_PUBLIC_EXPRESS_CHECKOUT_URL;
    } else {
      process.env.NEXT_PUBLIC_EXPRESS_CHECKOUT_URL = originalCheckoutUrl;
    }
    if (originalAuditCheckoutUrl === undefined) {
      delete process.env.NEXT_PUBLIC_AUDIT_CHECKOUT_URL;
    } else {
      process.env.NEXT_PUBLIC_AUDIT_CHECKOUT_URL = originalAuditCheckoutUrl;
    }
    if (originalSiteUrl === undefined) {
      delete process.env.NEXT_PUBLIC_SITE_URL;
    } else {
      process.env.NEXT_PUBLIC_SITE_URL = originalSiteUrl;
    }
  });

  it('normalizes scheme-less input on submit, updates URL query, and renders full ScanReport with header matrix & finding filters', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ ok: true, report: SAMPLE_REPORT }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    renderScanExperience('es');

    const input = screen.getByLabelText(dictionaries.es.scan.inputLabel);
    const submitBtn = screen.getByRole('button', {
      name: dictionaries.es.scan.submitButton,
    });

    fireEvent.change(input, { target: { value: 'app.vercel.app' } });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    const [requestUrl, requestInit] = fetchMock.mock.calls[0];
    expect(requestUrl).toBe('/api/scan');
    expect(requestInit?.method).toBe('POST');
    expect(JSON.parse(String(requestInit?.body))).toEqual({
      url: 'https://app.vercel.app',
      locale: 'es',
    });

    expect(window.location.search).toContain(
      'url=https%3A%2F%2Fapp.vercel.app',
    );
    expect(window.location.search).toContain('lang=es');

    // Score card & metadata
    expect(await screen.findByText('58')).toBeInTheDocument();
    expect(screen.getByText('D')).toBeInTheDocument();
    expect(screen.getByText('https://acme.vercel.app/')).toBeInTheDocument();
    expect(screen.getByText('HTTP 200')).toBeInTheDocument();
    expect(screen.getByText('420 ms')).toBeInTheDocument();

    // Header matrix
    const scoreSection = screen.getByRole('region', {
      name: SAMPLE_REPORT.finalUrl,
    });
    expect(
      within(scoreSection).getByText('Content-Security-Policy'),
    ).toBeInTheDocument();
    expect(
      within(scoreSection).getByText('Strict-Transport-Security'),
    ).toBeInTheDocument();
    expect(
      within(scoreSection).getByText('X-Content-Type-Options'),
    ).toBeInTheDocument();

    // Findings & severity filters
    expect(
      screen.getByText('Supabase service_role JWT exposed in client bundle'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Missing Content-Security-Policy header'),
    ).toBeInTheDocument();

    const findingsSection = screen.getByRole('region', {
      name: dictionaries.es.scan.findingsSection.heading,
    });
    const criticalFilter = within(findingsSection).getByRole('button', {
      name: new RegExp(dictionaries.es.scan.severities.critical, 'i'),
    });
    fireEvent.click(criticalFilter);

    expect(criticalFilter).toHaveAttribute('aria-pressed', 'true');
    expect(
      within(findingsSection).getByText(
        'Supabase service_role JWT exposed in client bundle',
      ),
    ).toBeInTheDocument();
    expect(
      within(findingsSection).queryByText('Missing Content-Security-Policy header'),
    ).not.toBeInTheDocument();
  });

  it('auto-scans on mount when ?url= query parameter is present', async () => {
    mockSearchParams = new URLSearchParams('url=https://acme.vercel.app');
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ ok: true, report: SAMPLE_REPORT }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    renderScanExperience('es');

    const input = screen.getByLabelText(
      dictionaries.es.scan.inputLabel,
    ) as HTMLInputElement;
    expect(input.value).toBe('https://acme.vercel.app');

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      url: 'https://acme.vercel.app',
      locale: 'es',
    });

    expect(await screen.findByText('58')).toBeInTheDocument();
  });

  it('completes auto-scan cleanly under React 19 StrictMode despite initial effect abort', async () => {
    mockSearchParams = new URLSearchParams('url=https://acme.vercel.app');
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation((_input, init) => {
        const signal = init?.signal;
        return new Promise((resolve, reject) => {
          if (signal?.aborted) {
            reject(new DOMException('Aborted', 'AbortError'));
            return;
          }
          const onAbort = () => {
            reject(new DOMException('Aborted', 'AbortError'));
          };
          signal?.addEventListener('abort', onAbort, { once: true });
          queueMicrotask(() => {
            if (signal?.aborted) {
              return;
            }
            signal?.removeEventListener('abort', onAbort);
            resolve(
              new Response(JSON.stringify({ ok: true, report: SAMPLE_REPORT }), {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
              }),
            );
          });
        });
      });

    render(
      <React.StrictMode>
        <LocaleProvider dictionaries={dictionaries} initialLocale="es">
          <ScanExperience />
        </LocaleProvider>
      </React.StrictMode>,
    );

    expect(await screen.findByText('58')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('renders Express 24h CTA with mailto:hola@velnea.es, conditional checkout link, and clipboard copy feedback', async () => {
    process.env.NEXT_PUBLIC_EXPRESS_CHECKOUT_URL =
      'https://buy.stripe.com/test_express500';
    mockSearchParams = new URLSearchParams('url=https://acme.vercel.app');

    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ ok: true, report: SAMPLE_REPORT }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    renderScanExperience('es');

    const checkoutLink = await screen.findByRole('link', {
      name: dictionaries.es.scan.expressSprint.checkoutCta,
    });
    expect(checkoutLink).toHaveAttribute(
      'href',
      'https://buy.stripe.com/test_express500',
    );
    expect(checkoutLink).toHaveAttribute('target', '_blank');

    const emailLink = screen.getByRole('link', {
      name: dictionaries.es.scan.expressSprint.emailCta,
    });
    const mailtoHref = emailLink.getAttribute('href') ?? '';
    expect(mailtoHref.startsWith('mailto:hola@velnea.es?')).toBe(true);
    expect(decodeURIComponent(mailtoHref)).toContain('58/100');

    expect(screen.getByText('$500 USD / 480 €')).toBeInTheDocument();

    const expressSection = screen.getByRole('region', {
      name: dictionaries.es.scan.expressSprint.title,
    });

    // Copy summary
    fireEvent.click(
      within(expressSection).getByRole('button', {
        name: dictionaries.es.scan.expressSprint.copySummaryCta,
      }),
    );
    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledWith(
        expect.stringContaining('58/100'),
      );
    });
    expect(within(expressSection).getByRole('status')).toHaveTextContent(
      dictionaries.es.scan.expressSprint.copiedSummaryFeedback,
    );

    // Copy share URL
    fireEvent.click(
      within(expressSection).getByRole('button', {
        name: dictionaries.es.scan.expressSprint.copyShareUrlCta,
      }),
    );
    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledWith(
        expect.stringContaining('/scan?url=https%3A%2F%2Facme.vercel.app'),
      );
    });
    expect(within(expressSection).getByRole('status')).toHaveTextContent(
      dictionaries.es.scan.expressSprint.copiedShareUrlFeedback,
    );
  });

  it('omits checkout CTA when NEXT_PUBLIC_EXPRESS_CHECKOUT_URL is unset', async () => {
    mockSearchParams = new URLSearchParams('url=https://acme.vercel.app');
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ ok: true, report: SAMPLE_REPORT }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    renderScanExperience('es');

    await screen.findByRole('link', {
      name: dictionaries.es.scan.expressSprint.emailCta,
    });
    expect(
      screen.queryByRole('link', {
        name: dictionaries.es.scan.expressSprint.checkoutCta,
      }),
    ).not.toBeInTheDocument();
  });

  it('shows vercel.com, nextjs.org, and supabase.com example pills without vibeshield.vercel.app', () => {
    renderScanExperience('es');

    expect(screen.getByRole('button', { name: 'vercel.com' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'nextjs.org' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'supabase.com' })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /vibeshield\.vercel\.app/i }),
    ).not.toBeInTheDocument();
  });

  it('uses window.location.origin for share URL when NEXT_PUBLIC_SITE_URL is unset and honors explicit NEXT_PUBLIC_SITE_URL', async () => {
    mockSearchParams = new URLSearchParams('url=https://acme.vercel.app');
    vi.spyOn(globalThis, 'fetch').mockImplementation(
      async () =>
        new Response(JSON.stringify({ ok: true, report: SAMPLE_REPORT }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    );

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    const { unmount } = renderScanExperience('es');

    const shareButton = await screen.findByRole('button', {
      name: dictionaries.es.scan.expressSprint.copyShareUrlCta,
    });
    fireEvent.click(shareButton);

    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledWith(
        `${window.location.origin}/scan?url=https%3A%2F%2Facme.vercel.app%2F&lang=es`,
      );
    });
    unmount();

    writeTextMock.mockClear();
    process.env.NEXT_PUBLIC_SITE_URL = 'https://security.velnea.es';
    renderScanExperience('es');

    const explicitShareButton = await screen.findByRole('button', {
      name: dictionaries.es.scan.expressSprint.copyShareUrlCta,
    });
    fireEvent.click(explicitShareButton);

    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledWith(
        'https://security.velnea.es/scan?url=https%3A%2F%2Facme.vercel.app%2F&lang=es',
      );
    });
  });

  it('renders secondary $149 audit checkout CTA only when NEXT_PUBLIC_AUDIT_CHECKOUT_URL is a valid http(s) URL', async () => {
    mockSearchParams = new URLSearchParams('url=https://acme.vercel.app');
    vi.spyOn(globalThis, 'fetch').mockImplementation(
      async () =>
        new Response(JSON.stringify({ ok: true, report: SAMPLE_REPORT }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    );

    process.env.NEXT_PUBLIC_EXPRESS_CHECKOUT_URL =
      'https://buy.stripe.com/test_express500';
    process.env.NEXT_PUBLIC_AUDIT_CHECKOUT_URL =
      'https://buy.stripe.com/test_audit149';

    const { unmount } = renderScanExperience('es');

    const expressLink = await screen.findByRole('link', {
      name: dictionaries.es.scan.expressSprint.checkoutCta,
    });
    const auditLink = screen.getByRole('link', {
      name: dictionaries.es.scan.expressSprint.auditCheckoutCta,
    });

    expect(expressLink).toHaveAttribute(
      'href',
      'https://buy.stripe.com/test_express500',
    );
    expect(auditLink).toHaveAttribute(
      'href',
      'https://buy.stripe.com/test_audit149',
    );
    expect(auditLink).toHaveAttribute('target', '_blank');
    expect(auditLink).toHaveAttribute('rel', 'noopener noreferrer');
    unmount();

    // Absent NEXT_PUBLIC_AUDIT_CHECKOUT_URL
    delete process.env.NEXT_PUBLIC_AUDIT_CHECKOUT_URL;
    const secondRender = renderScanExperience('es');
    await screen.findByRole('link', {
      name: dictionaries.es.scan.expressSprint.checkoutCta,
    });
    expect(
      screen.queryByRole('link', {
        name: dictionaries.es.scan.expressSprint.auditCheckoutCta,
      }),
    ).not.toBeInTheDocument();
    secondRender.unmount();

    // Unsafe javascript: URL must be rejected
    process.env.NEXT_PUBLIC_AUDIT_CHECKOUT_URL = 'javascript:alert(1)';
    renderScanExperience('es');
    await screen.findByRole('link', {
      name: dictionaries.es.scan.expressSprint.checkoutCta,
    });
    expect(
      screen.queryByRole('link', {
        name: dictionaries.es.scan.expressSprint.auditCheckoutCta,
      }),
    ).not.toBeInTheDocument();
  });

  it('displays localized SSRF_BLOCKED errors in Spanish and English', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      new Response(
        JSON.stringify({
          ok: false,
          error: {
            code: 'SSRF_BLOCKED',
            message: 'Blocked host',
          },
        }),
        {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        },
      ),
    );

    const { unmount } = renderScanExperience('es');
    fireEvent.change(screen.getByLabelText(dictionaries.es.scan.inputLabel), {
      target: { value: 'https://127.0.0.1' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: dictionaries.es.scan.submitButton }),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      dictionaries.es.scan.errors.SSRF_BLOCKED,
    );
    unmount();

    renderScanExperience('en');
    fireEvent.change(screen.getByLabelText(dictionaries.en.scan.inputLabel), {
      target: { value: 'https://127.0.0.1' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: dictionaries.en.scan.submitButton }),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      dictionaries.en.scan.errors.SSRF_BLOCKED,
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('reactively syncs ?url= changes after mount, clears prior errors, and ignores empty normalized values', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      new Response(JSON.stringify({ ok: true, report: SAMPLE_REPORT }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const { rerender } = render(
      <LocaleProvider dictionaries={dictionaries} initialLocale="es">
        <ScanExperience />
      </LocaleProvider>,
    );

    const input = screen.getByLabelText(
      dictionaries.es.scan.inputLabel,
    ) as HTMLInputElement;

    // Trigger a client-side validation error first
    fireEvent.click(
      screen.getByRole('button', { name: dictionaries.es.scan.submitButton }),
    );
    expect(screen.getByRole('alert')).toHaveTextContent(
      dictionaries.es.scan.errors.INVALID_URL,
    );
    expect(fetchMock).not.toHaveBeenCalled();

    // Client-side navigation to ?url=nextjs.org should sync input, clear error, and scan
    mockSearchParams = new URLSearchParams('url=nextjs.org');
    rerender(
      <LocaleProvider dictionaries={dictionaries} initialLocale="es">
        <ScanExperience />
      </LocaleProvider>,
    );

    expect(input.value).toBe('https://nextjs.org');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      url: 'https://nextjs.org',
      locale: 'es',
    });
    expect(await screen.findByText('58')).toBeInTheDocument();

    // Client-side navigation to whitespace-only ?url= must not launch a scan
    mockSearchParams = new URLSearchParams('url=   ');
    rerender(
      <LocaleProvider dictionaries={dictionaries} initialLocale="es">
        <ScanExperience />
      </LocaleProvider>,
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('sets aria-invalid and aria-describedby pointing to role="alert" on error and uses WCAG AA high-contrast tokens', async () => {
    mockSearchParams = new URLSearchParams('url=https://acme.vercel.app');
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ ok: true, report: SAMPLE_REPORT }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const { container } = renderScanExperience('es');
    const input = screen.getByLabelText(dictionaries.es.scan.inputLabel);

    expect(input).not.toHaveAttribute('aria-invalid');
    expect(input).not.toHaveAttribute('aria-describedby');

    // Hero eyebrow on .bg-ice-luxury uses WCAG AA #1D4ED8
    const heroEyebrow = screen.getByText(dictionaries.es.scan.eyebrow);
    expect(heroEyebrow.className).toContain('text-[#1D4ED8]');
    expect(heroEyebrow.className).not.toContain('text-[#2563EB]');

    // Wait for SAMPLE_REPORT (grade D, high finding, missing header)
    expect(await screen.findByText('58')).toBeInTheDocument();

    const scoreHeadingEyebrow = screen.getByText(
      dictionaries.es.scan.scoreCard.heading,
    );
    expect(scoreHeadingEyebrow.className).toContain('text-[#1D4ED8]');
    expect(scoreHeadingEyebrow.className).not.toContain('text-[#2563EB]');

    expect(container.innerHTML).not.toContain('text-[#C94A22]');
    expect(container.innerHTML).toContain('text-[#9A3412]');

    // Trigger empty input error and verify ARIA attributes
    fireEvent.change(input, { target: { value: '   ' } });
    fireEvent.click(
      screen.getByRole('button', { name: dictionaries.es.scan.submitButton }),
    );

    const alert = screen.getByRole('alert');
    expect(alert).toHaveAttribute('id');
    const alertId = alert.getAttribute('id') ?? '';
    expect(alertId.length).toBeGreaterThan(0);
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAttribute('aria-describedby', alertId);
  });

  it('renders QuickFixSnippetCard inside ScanExperience for missing headers and exposed source maps with jump link to ExpressSprintCta', async () => {
    mockSearchParams = new URLSearchParams('url=https://acme.vercel.app');
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ ok: true, report: SAMPLE_REPORT }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    renderScanExperience('es');

    const quickFixRegion = await screen.findByRole('region', {
      name: dictionaries.es.scan.quickFix.title,
    });
    expect(
      within(quickFixRegion).getByText('Content-Security-Policy'),
    ).toBeInTheDocument();
    expect(
      within(quickFixRegion).getByText(dictionaries.es.scan.quickFix.sourceMapsTag),
    ).toBeInTheDocument();

    const sprintJumpLink = within(quickFixRegion).getByRole('link', {
      name: dictionaries.es.scan.quickFix.limitationCta,
    });
    expect(sprintJumpLink).toHaveAttribute('href', '#express-sprint-cta');
    expect(document.getElementById('express-sprint-cta')).toBeInTheDocument();
  });
});
