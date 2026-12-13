const DEFAULT_LIMIT = 15;
const DEFAULT_WINDOW_MS = 60_000;
export const MAX_BUCKETS = 1000;

interface RateLimitBucket {
  timestamps: number[];
}

const buckets = new Map<string, RateLimitBucket>();

export interface RateLimitOptions {
  readonly limit?: number;
  readonly windowMs?: number;
  readonly now?: number;
}

export interface RateLimitResult {
  readonly allowed: boolean;
  readonly remaining: number;
  readonly resetAt: number;
}

/**
 * Extracts the client IP from trusted proxy headers with safe fallback.
 */
export function extractClientIp(request: Request): string {
  const vercelForwardedFor = request.headers.get('x-vercel-forwarded-for');
  if (vercelForwardedFor) {
    const firstIp = vercelForwardedFor.split(',')[0]?.trim();
    if (firstIp) {
      return firstIp;
    }
  }

  const cfConnectingIp = request.headers.get('cf-connecting-ip')?.trim();
  if (cfConnectingIp) {
    return cfConnectingIp;
  }

  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) {
    return realIp;
  }

  const forwardedFor = request.headers.get('x-forwarded-for');
  if (forwardedFor) {
    const hops = forwardedFor
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);
    const lastHop = hops[hops.length - 1];
    if (lastHop) {
      return lastHop;
    }
  }

  return 'unknown-ip';
}

function evictOverflowBuckets(windowStart: number): void {
  if (buckets.size < MAX_BUCKETS) {
    return;
  }

  for (const [bucketKey, bucket] of buckets.entries()) {
    if (bucket.timestamps.every((ts) => ts <= windowStart)) {
      buckets.delete(bucketKey);
    }
  }

  while (buckets.size >= MAX_BUCKETS) {
    const oldestKey = buckets.keys().next().value;
    if (oldestKey === undefined) {
      break;
    }
    buckets.delete(oldestKey);
  }
}

/**
 * Checks and records a request against an in-memory sliding-window rate limiter.
 */
export function checkRateLimit(
  key: string,
  options: RateLimitOptions = {},
): RateLimitResult {
  const limit = options.limit ?? DEFAULT_LIMIT;
  const windowMs = options.windowMs ?? DEFAULT_WINDOW_MS;
  const now = options.now ?? Date.now();
  const windowStart = now - windowMs;

  const existing = buckets.get(key);
  const activeTimestamps = existing
    ? existing.timestamps.filter((ts) => ts > windowStart)
    : [];

  if (!existing) {
    evictOverflowBuckets(windowStart);
  } else {
    // Refresh insertion order so active keys are not evicted before stale ones.
    buckets.delete(key);
  }

  if (activeTimestamps.length >= limit) {
    buckets.set(key, { timestamps: activeTimestamps });
    return {
      allowed: false,
      remaining: 0,
      resetAt: (activeTimestamps[0] ?? now) + windowMs,
    };
  }

  activeTimestamps.push(now);
  buckets.set(key, { timestamps: activeTimestamps });

  return {
    allowed: true,
    remaining: Math.max(0, limit - activeTimestamps.length),
    resetAt: (activeTimestamps[0] ?? now) + windowMs,
  };
}

/**
 * Returns the current number of active rate-limiter buckets.
 */
export function getRateLimiterBucketCount(): number {
  return buckets.size;
}

/**
 * Clears all tracked rate-limit buckets (intended for unit test isolation).
 */
export function resetRateLimiter(): void {
  buckets.clear();
}
