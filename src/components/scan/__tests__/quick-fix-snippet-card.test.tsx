import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QuickFixSnippetCard } from '@/components/scan/QuickFixSnippetCard';
import { LocaleProvider } from '@/context/LocaleContext';
import { dictionaries } from '@/data/i18n';
import type { Locale, ScanFinding, ScanReport } from '@/types/vibeshield';

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
}));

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

const PARTIAL_REPORT: ScanReport = {
  targetUrl: 'https://acme.example.com',
  finalUrl: 'https://acme.example.com/',
  scannedAt: '2026-12-14T08:00:00.000Z',
  durationMs: 320,
  httpStatus: 200,
  redirectCount: 0,
  score: 64,
  grade: 'C',
  severityCounts: {
    critical: 0,
    high: 2,
    medium: 0,
    low: 0,
    pass: 5,
  },
  findings: [
    makeFinding('header-csp', 'high'),
    makeFinding('header-hsts', 'pass'),
    makeFinding('header-frame', 'pass'),
    makeFinding('header-nosniff', 'pass'),
    makeFinding('header-referrer', 'pass'),
    makeFinding('header-permissions', 'pass'),
    makeFinding('source-maps', 'high'),
  ],
  inspectedBundles: ['https://acme.example.com/app.js'],
  headers: [],
  securityTxtFound: true,
};

const CLEAN_REPORT: ScanReport = {
  ...PARTIAL_REPORT,
  score: 100,
  grade: 'A',
  severityCounts: {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
    pass: 7,
  },
  findings: [
    makeFinding('header-csp', 'pass'),
    makeFinding('header-hsts', 'pass'),
    makeFinding('header-frame', 'pass'),
    makeFinding('header-nosniff', 'pass'),
    makeFinding('header-referrer', 'pass'),
    makeFinding('header-permissions', 'pass'),
    makeFinding('source-maps', 'pass'),
  ],
};

function renderQuickFixCard(report: ScanReport, locale: Locale = 'es') {
  return render(
    <LocaleProvider dictionaries={dictionaries} initialLocale={locale}>
      <QuickFixSnippetCard report={report} />
    </LocaleProvider>,
  );
}

describe('QuickFixSnippetCard', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('uses WCAG AA compliant text color tokens and avoids low-contrast orange/cobalt eyebrows', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'src/components/scan/QuickFixSnippetCard.tsx'),
      'utf8',
    );
    expect(source).not.toContain('text-[#C94A22]');
    expect(source).not.toContain('text-[#2563EB]');
    expect(source).toContain('text-[#1D4ED8]');
    expect(source).toContain('text-[#9A3412]');
  });

  it('renders detected tags, limitation CTA, and supports WAI-ARIA keyboard tab navigation (ArrowRight, ArrowLeft, Home, End)', () => {
    renderQuickFixCard(PARTIAL_REPORT, 'es');
    const qf = dictionaries.es.scan.quickFix;

    expect(
      screen.getByRole('heading', { name: qf.title }),
    ).toBeInTheDocument();
    expect(screen.getByText('Content-Security-Policy')).toBeInTheDocument();
    expect(screen.getByText(qf.sourceMapsTag)).toBeInTheDocument();
    expect(screen.getByText(qf.limitationBadge)).toBeInTheDocument();
    expect(screen.getByText(qf.limitationText)).toBeInTheDocument();

    const ctaLink = screen.getByRole('link', { name: qf.limitationCta });
    expect(ctaLink).toHaveAttribute('href', '#express-sprint-cta');

    const tablist = screen.getByRole('tablist', { name: qf.tabListLabel });
    const tabs = within(tablist).getAllByRole('tab');
    expect(tabs).toHaveLength(3);

    const [nextTab, vercelTab, nginxTab] = tabs;
    expect(nextTab).toHaveAttribute('aria-selected', 'true');
    expect(nextTab).toHaveAttribute('tabindex', '0');
    expect(vercelTab).toHaveAttribute('aria-selected', 'false');
    expect(vercelTab).toHaveAttribute('tabindex', '-1');
    expect(nginxTab).toHaveAttribute('aria-selected', 'false');
    expect(nginxTab).toHaveAttribute('tabindex', '-1');

    let panel = screen.getByRole('tabpanel');
    expect(panel).toHaveAttribute('aria-labelledby', nextTab.id);
    expect(panel.textContent).toContain('productionBrowserSourceMaps: false');

    nextTab.focus();
    fireEvent.keyDown(nextTab, { key: 'ArrowRight' });
    expect(vercelTab).toHaveFocus();
    expect(vercelTab).toHaveAttribute('aria-selected', 'true');
    panel = screen.getByRole('tabpanel');
    expect(panel).toHaveAttribute('aria-labelledby', vercelTab.id);
    expect(panel.textContent).toContain('"source": "/:path*.map"');

    fireEvent.keyDown(vercelTab, { key: 'ArrowRight' });
    expect(nginxTab).toHaveFocus();
    expect(nginxTab).toHaveAttribute('aria-selected', 'true');
    panel = screen.getByRole('tabpanel');
    expect(panel).toHaveAttribute('aria-labelledby', nginxTab.id);
    expect(panel.textContent).toContain('location ~* \\.map$');

    // Wrap ArrowRight from last to first
    fireEvent.keyDown(nginxTab, { key: 'ArrowRight' });
    expect(nextTab).toHaveFocus();
    expect(nextTab).toHaveAttribute('aria-selected', 'true');

    // Wrap ArrowLeft from first to last
    fireEvent.keyDown(nextTab, { key: 'ArrowLeft' });
    expect(nginxTab).toHaveFocus();
    expect(nginxTab).toHaveAttribute('aria-selected', 'true');

    // Home -> first tab; End -> last tab
    fireEvent.keyDown(nginxTab, { key: 'Home' });
    expect(nextTab).toHaveFocus();
    expect(nextTab).toHaveAttribute('aria-selected', 'true');

    fireEvent.keyDown(nextTab, { key: 'End' });
    expect(nginxTab).toHaveFocus();
    expect(nginxTab).toHaveAttribute('aria-selected', 'true');
  });

  it('copies the active snippet to clipboard and reports success or error via live status region', async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    renderQuickFixCard(PARTIAL_REPORT, 'en');
    const qf = dictionaries.en.scan.quickFix;

    fireEvent.click(screen.getByRole('tab', { name: 'vercel.json' }));
    const copyBtn = screen.getByRole('button', { name: qf.copyButton });
    fireEvent.click(copyBtn);

    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledTimes(1);
    });
    expect(writeTextMock.mock.calls[0]?.[0]).toContain('"headers"');
    expect(writeTextMock.mock.calls[0]?.[0]).toContain('"rewrites"');
    expect(await screen.findByRole('status')).toHaveTextContent(
      qf.copiedFeedback,
    );

    // Error fallback when clipboard write rejects
    writeTextMock.mockRejectedValueOnce(new Error('Clipboard blocked'));
    fireEvent.click(copyBtn);
    expect(await screen.findByRole('status')).toHaveTextContent(
      qf.copyErrorFeedback,
    );

    // Error fallback when navigator.clipboard is unavailable
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: undefined,
    });
    fireEvent.click(copyBtn);
    expect(await screen.findByRole('status')).toHaveTextContent(
      qf.copyErrorFeedback,
    );
  });

  it('renders clean state without tablist when no header or source-map issues exist', () => {
    renderQuickFixCard(CLEAN_REPORT, 'es');
    const qf = dictionaries.es.scan.quickFix;

    expect(
      screen.getByRole('heading', { name: qf.cleanTitle }),
    ).toBeInTheDocument();
    expect(screen.getByText(qf.cleanDescription)).toBeInTheDocument();
    expect(screen.getByText(qf.cleanScopeNote)).toBeInTheDocument();
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();

    const ctaLink = screen.getByRole('link', { name: qf.limitationCta });
    expect(ctaLink).toHaveAttribute('href', '#express-sprint-cta');
  });
});
