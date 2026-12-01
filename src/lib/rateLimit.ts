import { NextResponse } from "next/server";

export interface RateLimitTier {
  name: string;
  limit: number;
  windowMs: number;
}

export const RATE_LIMIT_TIERS = {
  AUTH: { name: "auth", limit: 10, windowMs: 60_000 },
  CREDENTIALS: { name: "credentials", limit: 5, windowMs: 60_000 },
  UPLOAD: { name: "upload", limit: 15, windowMs: 60_000 },
  AI: { name: "ai", limit: 20, windowMs: 60_000 },
  PORTAL: { name: "portal", limit: 30, windowMs: 60_000 },
  API_WRITE: { name: "api-write", limit: 120, windowMs: 60_000 },
} as const satisfies Record<string, RateLimitTier>;

interface BucketEntry {
  timestamps: number[];
  blockedUntil?: number;
}

// Single-node sliding window store (swap with Redis Lua when scaling beyond 1 VPS container)
const globalRateStore = globalThis as unknown as {
  __essRateLimitStore?: Map<string, BucketEntry>;
};

const store: Map<string, BucketEntry> =
  globalRateStore.__essRateLimitStore ?? (globalRateStore.__essRateLimitStore = new Map());

/**
 * Extracts client IP safely using TRUST_PROXY_HOPS so callers cannot spoof X-Forwarded-For.
 */
export function extractClientIp(headers: Headers | Record<string, string | string[] | undefined>): string {
  const getHeader = (name: string): string | null => {
    if (headers instanceof Headers) return headers.get(name);
    const val = headers[name] ?? headers[name.toLowerCase()];
    return Array.isArray(val) ? val[0] ?? null : val ?? null;
  };

  // Cloudflare connecting IP when deployed behind Cloudflare
  const cfIp = getHeader("cf-connecting-ip");
  if (cfIp && cfIp.trim()) return cfIp.trim();

  const trustHops = Math.max(0, parseInt(process.env.TRUST_PROXY_HOPS || "1", 10) || 1);
  const xff = getHeader("x-forwarded-for");
  if (xff && trustHops > 0) {
    const parts = xff
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length > 0) {
      const idx = Math.max(0, parts.length - trustHops);
      return parts[idx];
    }
  }

  const realIp = getHeader("x-real-ip");
  if (realIp && realIp.trim()) return realIp.trim();

  return "127.0.0.1";
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
}

export function checkRateLimit(tier: RateLimitTier, compositeKey: string): RateLimitResult {
  const now = Date.now();
  const fullKey = `${tier.name}:${compositeKey}`;

  // Periodic opportunistic pruning to bound memory usage
  if (store.size > 10_000) {
    for (const [k, v] of store.entries()) {
      const recent = v.timestamps.filter((t) => now - t < tier.windowMs);
      if (recent.length === 0 && (!v.blockedUntil || v.blockedUntil <= now)) {
        store.delete(k);
      }
    }
  }

  let entry = store.get(fullKey);
  if (!entry) {
    entry = { timestamps: [] };
    store.set(fullKey, entry);
  }

  if (entry.blockedUntil && entry.blockedUntil > now) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSec: Math.ceil((entry.blockedUntil - now) / 1000),
    };
  }

  entry.timestamps = entry.timestamps.filter((t) => now - t < tier.windowMs);

  if (entry.timestamps.length >= tier.limit) {
    const oldest = entry.timestamps[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + tier.windowMs - now) / 1000));
    return { allowed: false, remaining: 0, retryAfterSec };
  }

  entry.timestamps.push(now);
  return {
    allowed: true,
    remaining: Math.max(0, tier.limit - entry.timestamps.length),
    retryAfterSec: 0,
  };
}

export function enforceRateLimit(
  req: Request,
  tier: RateLimitTier,
  extraKey?: string
): NextResponse | null {
  // Allow automated tests to opt out only when explicitly running under dedicated test harness flag
  if (process.env.DISABLE_RATE_LIMIT_FOR_E2E === "true" && process.env.NODE_ENV !== "production") {
    return null;
  }

  const ip = extractClientIp(req.headers);
  const key = extraKey ? `${ip}:${extraKey}` : ip;
  const result = checkRateLimit(tier, key);

  if (!result.allowed) {
    return NextResponse.json(
      {
        success: false,
        error: "Too many requests. Please try again shortly.",
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(result.retryAfterSec),
          "X-RateLimit-Limit": String(tier.limit),
          "X-RateLimit-Remaining": "0",
        },
      }
    );
  }

  return null;
}

export function resetRateLimitsForTests(): void {
  store.clear();
}
