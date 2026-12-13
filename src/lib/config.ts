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
  const siteUrl =
    sanitizeExternalUrl(process.env.NEXT_PUBLIC_SITE_URL) ??
    'https://vibeshield.vercel.app';
  const contactEmail =
    sanitizeEmail(process.env.NEXT_PUBLIC_CONTACT_EMAIL) ?? 'hola@velnea.es';
  const bookingUrl = sanitizeExternalUrl(process.env.NEXT_PUBLIC_BOOKING_URL);
  const expressCheckoutUrl = sanitizeExternalUrl(
    process.env.NEXT_PUBLIC_EXPRESS_CHECKOUT_URL,
  );

  return {
    brandName: 'VibeShield',
    siteUrl,
    contactEmail,
    bookingUrl,
    expressCheckoutUrl,
    defaultLocale: 'es',
  };
}
