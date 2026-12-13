import { DEFAULT_LOCALE, getDictionary, isValidLocale } from '@/data/i18n';
import { checkRateLimit, extractClientIp } from '@/lib/rate-limit';
import { ScanError, scanTargetUrl } from '@/lib/scanner';
import type {
  Locale,
  ScanApiResponse,
  ScanErrorCode,
  ScanRequestPayload,
} from '@/types/vibeshield';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const RATE_LIMIT_MAX_REQUESTS = 15;
const RATE_LIMIT_WINDOW_MS = 60_000;
const MAX_REQUEST_BODY_BYTES = 4096;
const MAX_TARGET_URL_LENGTH = 2048;

async function readBoundedRequestJson(request: Request): Promise<unknown> {
  const contentLengthHeader = request.headers.get('content-length');
  if (contentLengthHeader !== null) {
    const contentLength = Number(contentLengthHeader);
    if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BODY_BYTES) {
      await request.body?.cancel?.().catch(() => undefined);
      throw new Error('REQUEST_BODY_TOO_LARGE');
    }
  }

  let rawText: string;
  const reader = request.body?.getReader?.();
  if (!reader) {
    rawText = await request.text();
    if (new TextEncoder().encode(rawText).byteLength > MAX_REQUEST_BODY_BYTES) {
      throw new Error('REQUEST_BODY_TOO_LARGE');
    }
  } else {
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done || !value) {
          break;
        }
        totalBytes += value.byteLength;
        if (totalBytes > MAX_REQUEST_BODY_BYTES) {
          await reader.cancel().catch(() => undefined);
          throw new Error('REQUEST_BODY_TOO_LARGE');
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }

    const combined = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      combined.set(chunk, offset);
      offset += chunk.byteLength;
    }
    rawText = new TextDecoder('utf-8', { fatal: false }).decode(combined);
  }

  return JSON.parse(rawText);
}

function errorResponse(
  code: ScanErrorCode,
  locale: Locale,
  status: number,
): Response {
  const dict = getDictionary(locale);
  const payload: ScanApiResponse = {
    ok: false,
    error: {
      code,
      message: dict.scan.errors[code],
    },
  };
  return Response.json(payload, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function POST(request: Request): Promise<Response> {
  let rawBody: unknown;
  try {
    rawBody = await readBoundedRequestJson(request);
  } catch {
    return errorResponse('INVALID_REQUEST', DEFAULT_LOCALE, 400);
  }

  const candidate =
    typeof rawBody === 'object' && rawBody !== null
      ? (rawBody as Partial<ScanRequestPayload>)
      : null;

  const locale: Locale = isValidLocale(candidate?.locale)
    ? candidate.locale
    : DEFAULT_LOCALE;

  const clientIp = extractClientIp(request);
  const rateLimit = checkRateLimit(clientIp, {
    limit: RATE_LIMIT_MAX_REQUESTS,
    windowMs: RATE_LIMIT_WINDOW_MS,
  });

  if (!rateLimit.allowed) {
    return errorResponse('RATE_LIMITED', locale, 429);
  }

  if (
    !candidate ||
    typeof candidate.url !== 'string' ||
    candidate.url.length > MAX_TARGET_URL_LENGTH
  ) {
    return errorResponse('INVALID_REQUEST', locale, 400);
  }

  try {
    const report = await scanTargetUrl(candidate.url, { locale });
    const payload: ScanApiResponse = {
      ok: true,
      report,
    };
    return Response.json(payload, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    if (error instanceof ScanError) {
      return errorResponse(error.code, locale, error.httpStatus);
    }
    return errorResponse('UPSTREAM_UNREACHABLE', locale, 502);
  }
}
