import type { SiteConfig } from '@/types/vibeshield';

function sanitizeExternalUrl(rawUrl: string | undefined): string | null {
  if (!rawUrl) {
    return null;
  }

  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return null;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.username || parsed.password) {
      return null;
    }
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

const EMAIL_PATTERN = /^[^\s@<>?&#/]+@[^\s@<>?&#/]+\.[^\s@<>?&#/]+$/;

function sanitizeEmail(rawEmail: string | undefined): string | null {
  if (!rawEmail) {
    return null;
  }

  const trimmed = rawEmail.trim();
  if (!trimmed || /[\r\n]/.test(trimmed)) {
    return null;
  }

  return EMAIL_PATTERN.test(trimmed) ? trimmed : null;
}

export function getSiteConfig(): SiteConfig {
  const explicitSiteUrl = sanitizeExternalUrl(process.env.NEXT_PUBLIC_SITE_URL);
  const siteUrl = explicitSiteUrl ?? 'https://velnea.es';
  const hasExplicitSiteUrl = explicitSiteUrl !== null;
  const contactEmail =
    sanitizeEmail(process.env.NEXT_PUBLIC_CONTACT_EMAIL) ?? 'hola@velnea.es';
  const bookingUrl = sanitizeExternalUrl(process.env.NEXT_PUBLIC_BOOKING_URL);
  const expressCheckoutUrl = sanitizeExternalUrl(
    process.env.NEXT_PUBLIC_EXPRESS_CHECKOUT_URL,
  );
  const auditCheckoutUrl = sanitizeExternalUrl(
    process.env.NEXT_PUBLIC_AUDIT_CHECKOUT_URL,
  );

  return {
    brandName: 'VibeShield',
    siteUrl,
    hasExplicitSiteUrl,
    contactEmail,
    bookingUrl,
    expressCheckoutUrl,
    auditCheckoutUrl,
    defaultLocale: 'es',
  };
}

export function resolveClientSiteUrl(
  config: Pick<SiteConfig, 'siteUrl' | 'hasExplicitSiteUrl'>,
  runtimeOrigin?: string | null,
): string {
  if (config.hasExplicitSiteUrl) {
    return config.siteUrl;
  }

  const candidate =
    runtimeOrigin !== undefined
      ? runtimeOrigin
      : typeof window !== 'undefined'
        ? window.location?.origin
        : null;

  const sanitized = sanitizeExternalUrl(candidate ?? undefined);
  if (sanitized) {
    return new URL(sanitized).origin;
  }

  return config.siteUrl;
}
