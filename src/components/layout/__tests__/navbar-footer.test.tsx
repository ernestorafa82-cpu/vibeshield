import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Footer } from '@/components/layout/Footer';
import { Navbar } from '@/components/layout/Navbar';
import { LocaleProvider } from '@/context/LocaleContext';
import { dictionaries } from '@/data/i18n';
import { DIAGNOSTIC_CTA_EVENT, type Locale } from '@/types/vibeshield';

const mockUsePathname = vi.fn<() => string>();
const mockUseSearchParams = vi.fn<() => URLSearchParams>();

vi.mock('next/navigation', () => ({
  usePathname: () => mockUsePathname(),
  useSearchParams: () => mockUseSearchParams(),
}));

function renderWithLocale(ui: React.ReactElement, locale: Locale = 'es') {
  return render(
    <LocaleProvider dictionaries={dictionaries} initialLocale={locale}>
      {ui}
    </LocaleProvider>,
  );
}

describe('Navbar and Footer route & locale integration', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    Object.defineProperty(window, 'scrollY', {
      value: 0,
      writable: true,
      configurable: true,
    });
    mockUsePathname.mockReturnValue('/');
    mockUseSearchParams.mockReturnValue(new URLSearchParams());
  });

  it('keeps transparent header at scrollY=0 on / and includes Live Scanner link in desktop and mobile nav (ES)', () => {
    const es = dictionaries.es;
    const { container } = renderWithLocale(<Navbar />, 'es');

    const pillContainer = container.querySelector('header > div');
    expect(pillContainer?.className).toContain('bg-transparent');
    expect(pillContainer?.className).not.toContain('bg-[#0E2244]/88');

    const desktopNav = screen.getByRole('navigation', {
      name: 'Navegación principal',
    });
    expect(
      within(desktopNav).getByRole('link', { name: es.nav.howItWorks }),
    ).toHaveAttribute('href', '#how-it-works');
    expect(
      within(desktopNav).getByRole('link', { name: es.nav.calculator }),
    ).toHaveAttribute('href', '#calculator');
    expect(
      within(desktopNav).getByRole('link', { name: es.nav.demoXray }),
    ).toHaveAttribute('href', '/demo?lang=es');

    const scanLink = within(desktopNav).getByRole('link', {
      name: es.nav.liveScanner,
    });
    expect(scanLink).toHaveAttribute('href', '/scan?lang=es');
    expect(scanLink).not.toHaveAttribute('aria-current', 'page');

    // Open mobile menu and verify Live Scanner link and diagnostic button
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menú' }));
    const mobileNav = screen.getByRole('navigation', { name: 'Menú móvil' });
    const mobileScanLink = within(mobileNav).getByRole('link', {
      name: es.nav.liveScanner,
    });
    expect(mobileScanLink).toHaveAttribute('href', '/scan?lang=es');
    expect(mobileScanLink).not.toHaveAttribute('aria-current', 'page');
    expect(
      within(mobileNav).getByRole('button', { name: es.nav.diagnosticCta }),
    ).toBeInTheDocument();
  });

  it('forces dark floating pill on /scan at scrollY=0, routes anchors back to /?lang=es, marks Live Scanner aria-current="page", and uses link CTA for diagnostic', () => {
    mockUsePathname.mockReturnValue('/scan');
    const es = dictionaries.es;
    const { container } = renderWithLocale(<Navbar />, 'es');

    const pillContainer = container.querySelector('header > div');
    expect(pillContainer?.className).toContain('bg-[#0E2244]/88');
    expect(pillContainer?.className).not.toContain('bg-transparent');

    const desktopNav = screen.getByRole('navigation', {
      name: 'Navegación principal',
    });
    expect(
      within(desktopNav).getByRole('link', { name: es.nav.howItWorks }),
    ).toHaveAttribute('href', '/?lang=es#how-it-works');
    expect(
      within(desktopNav).getByRole('link', { name: es.nav.calculator }),
    ).toHaveAttribute('href', '/?lang=es#calculator');

    const scanLink = within(desktopNav).getByRole('link', {
      name: es.nav.liveScanner,
    });
    expect(scanLink).toHaveAttribute('href', '/scan?lang=es');
    expect(scanLink).toHaveAttribute('aria-current', 'page');

    const diagnosticLink = screen.getByRole('link', {
      name: es.nav.diagnosticCta,
    });
    expect(diagnosticLink).toHaveAttribute('href', '/?lang=es&diagnostic=1#calculator');
    expect(
      screen.queryByRole('button', { name: es.nav.diagnosticCta }),
    ).not.toBeInTheDocument();

    // Mobile nav on /scan
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menú' }));
    const mobileNav = screen.getByRole('navigation', { name: 'Menú móvil' });
    expect(
      within(mobileNav).getByRole('link', { name: es.nav.howItWorks }),
    ).toHaveAttribute('href', '/?lang=es#how-it-works');
    expect(
      within(mobileNav).getByRole('link', { name: es.nav.calculator }),
    ).toHaveAttribute('href', '/?lang=es#calculator');
    expect(
      within(mobileNav).getByRole('link', { name: es.nav.liveScanner }),
    ).toHaveAttribute('aria-current', 'page');
    expect(
      within(mobileNav).getByRole('link', { name: es.nav.diagnosticCta }),
    ).toHaveAttribute('href', '/?lang=es&diagnostic=1#calculator');
  });

  it('resolves English routes and floating pill on /scan/report and /demo', () => {
    mockUsePathname.mockReturnValue('/scan/report');
    const en = dictionaries.en;
    const { container, unmount } = renderWithLocale(<Navbar />, 'en');

    const pillContainer = container.querySelector('header > div');
    expect(pillContainer?.className).toContain('bg-[#0E2244]/88');

    const desktopNav = screen.getByRole('navigation', {
      name: 'Primary navigation',
    });
    expect(
      within(desktopNav).getByRole('link', { name: en.nav.howItWorks }),
    ).toHaveAttribute('href', '/?lang=en#how-it-works');
    expect(
      within(desktopNav).getByRole('link', { name: en.nav.calculator }),
    ).toHaveAttribute('href', '/?lang=en#calculator');
    expect(
      within(desktopNav).getByRole('link', { name: en.nav.liveScanner }),
    ).toHaveAttribute('href', '/scan?lang=en');
    expect(
      within(desktopNav).getByRole('link', { name: en.nav.liveScanner }),
    ).toHaveAttribute('aria-current', 'page');
    expect(
      screen.getByRole('link', { name: en.nav.diagnosticCta }),
    ).toHaveAttribute('href', '/?lang=en&diagnostic=1#calculator');

    unmount();

    mockUsePathname.mockReturnValue('/demo');
    const demoRender = renderWithLocale(<Navbar />, 'en');
    expect(
      demoRender.container.querySelector('header > div')?.className,
    ).toContain('bg-[#0E2244]/88');
  });

  it('uses lg: breakpoints and max-w-6xl pill to prevent horizontal overflow on tablet viewports', () => {
    mockUsePathname.mockReturnValue('/scan');
    const es = dictionaries.es;
    const { container } = renderWithLocale(<Navbar />, 'es');

    const pillContainer = container.querySelector('header > div');
    expect(pillContainer?.className).toContain('max-w-6xl');
    expect(pillContainer?.className).not.toContain('max-w-5xl');

    const desktopNav = screen.getByRole('navigation', {
      name: 'Navegación principal',
    });
    expect(desktopNav.className).toContain('lg:flex');
    expect(desktopNav.className).not.toContain('md:flex');

    const desktopCta = screen.getByRole('link', {
      name: es.nav.diagnosticCta,
    });
    expect(desktopCta.className).toContain('lg:inline-flex');
    expect(desktopCta.className).not.toContain('md:inline-flex');

    const menuToggle = screen.getByRole('button', { name: 'Abrir menú' });
    expect(menuToggle.className).toContain('lg:hidden');
    expect(menuToggle.className).not.toContain('md:hidden');

    fireEvent.click(menuToggle);
    const mobileMenuPanel = container.querySelector('#mobile-nav-menu');
    expect(mobileMenuPanel?.className).toContain('lg:hidden');
    expect(mobileMenuPanel?.className).not.toContain('md:hidden');
  });

  it('renders Footer with Live Scanner link and adapts calculatorHref and top CTA between / and secondary pages (/scan, /demo)', () => {
    const eventListener = vi.fn();
    window.addEventListener(DIAGNOSTIC_CTA_EVENT, eventListener);

    try {
      // 1. On / (ES)
      const es = dictionaries.es;
      const homeRender = renderWithLocale(<Footer />, 'es');

      expect(
        screen.getByRole('link', { name: es.footer.links.scan }),
      ).toHaveAttribute('href', '/scan?lang=es');
      expect(
        screen.getByRole('link', { name: es.footer.links.calculator }),
      ).toHaveAttribute('href', '#calculator');

      const topCtaBtn = screen.getByRole('button', {
        name: es.nav.diagnosticCta,
      });
      fireEvent.click(topCtaBtn);
      expect(eventListener).toHaveBeenCalledTimes(1);

      homeRender.unmount();

      // 2. On /scan (EN)
      mockUsePathname.mockReturnValue('/scan');
      const en = dictionaries.en;
      const scanRender = renderWithLocale(<Footer />, 'en');

      expect(
        screen.getByRole('link', { name: en.footer.links.scan }),
      ).toHaveAttribute('href', '/scan?lang=en');
      expect(
        screen.getByRole('link', { name: en.footer.links.calculator }),
      ).toHaveAttribute('href', '/?lang=en#calculator');
      expect(
        screen.getByRole('link', { name: en.nav.diagnosticCta }),
      ).toHaveAttribute('href', '/?lang=en&diagnostic=1#calculator');
      expect(
        screen.queryByRole('button', { name: en.nav.diagnosticCta }),
      ).not.toBeInTheDocument();

      scanRender.unmount();

      // 3. On /demo (ES)
      mockUsePathname.mockReturnValue('/demo');
      renderWithLocale(<Footer />, 'es');
      expect(
        screen.getByRole('link', { name: es.footer.links.scan }),
      ).toHaveAttribute('href', '/scan?lang=es');
      expect(
        screen.getByRole('link', { name: es.footer.links.calculator }),
      ).toHaveAttribute('href', '/?lang=es#calculator');
      expect(
        screen.getByRole('link', { name: es.nav.diagnosticCta }),
      ).toHaveAttribute('href', '/?lang=es&diagnostic=1#calculator');
    } finally {
      window.removeEventListener(DIAGNOSTIC_CTA_EVENT, eventListener);
    }
  });
});
