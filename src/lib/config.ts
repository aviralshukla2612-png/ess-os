export const BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH || "/crmtesting").replace(/\/+$/, "");

/**
 * Builds an API or internal path prefixed with the canonical BASE_PATH.
 * Safe against accidental double-prefixing.
 */
export function apiUrl(path: string): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  if (normalized === BASE_PATH || normalized.startsWith(`${BASE_PATH}/`)) {
    return normalized;
  }
  return `${BASE_PATH}${normalized}`;
}

/**
 * Strict protocol allowlist for user-supplied external links.
 * Rejects javascript:, data:, vbscript:, file:, etc.
 */
export function isSafeHttpUrl(raw?: string | null): boolean {
  if (!raw || !raw.trim()) return true;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

/**
 * Returns a sanitized external URL or null if unsafe/malformed.
 */
export function sanitizeExternalUrl(raw?: string | null): string | null {
  if (!raw || !raw.trim()) return null;
  const trimmed = raw.trim();
  if (!isSafeHttpUrl(trimmed)) return null;
  return trimmed;
}
