import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";

const BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH || "/crmtesting").replace(/\/+$/, "");

const PUBLIC_STATIC_REGEX =
  /^\/(?:ess-logo\.png|favicon\.ico|firebase-messaging-sw\.js|widget\.js|robots\.txt|sitemap\.xml)$/;

function applySecurityHeaders(res: NextResponse, isHttps: boolean): NextResponse {
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("X-Frame-Options", "DENY");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  res.headers.set("Permissions-Policy", "camera=(self), geolocation=(self), microphone=(), payment=()");
  if (isHttps) {
    res.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  return res;
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const isHttps =
    req.nextUrl.protocol === "https:" ||
    req.headers.get("x-forwarded-proto") === "https" ||
    (process.env.NEXTAUTH_URL?.startsWith("https://") ?? false);

  // Exclude Next.js internals, API routes (each enforces requireAuth/requireRole), public legal/login/portal, and explicit static assets
  if (
    pathname.startsWith("/api") ||
    pathname.startsWith("/_next") ||
    pathname === "/login" ||
    pathname === "/privacy" ||
    pathname === "/terms" ||
    pathname.startsWith("/portal") ||
    PUBLIC_STATIC_REGEX.test(pathname)
  ) {
    return applySecurityHeaders(NextResponse.next(), isHttps);
  }

  const useSecureCookies = process.env.NEXTAUTH_URL?.startsWith("https://") ?? false;
  const cookiePrefix = useSecureCookies ? "__Secure-" : "";
  const cookieName = `${cookiePrefix}ess-crm.session-token`;

  const token = await getToken({ req, cookieName, secret: process.env.NEXTAUTH_SECRET });

  if (!token || token.revoked || token.role === "REVOKED") {
    return applySecurityHeaders(NextResponse.redirect(new URL(`${BASE_PATH}/login`, req.url)), isHttps);
  }

  // Universal access for OWNER
  if (token.role === "OWNER") {
    return applySecurityHeaders(NextResponse.next(), isHttps);
  }

  // Strictly OWNER-only routes (even SUB_ADMIN cannot access Employee KYC administration)
  if (pathname === "/admin/kyc" || pathname.startsWith("/admin/kyc/")) {
    const dest =
      token.role === "SALES" ? `${BASE_PATH}/sales` : `${BASE_PATH}/employee`;
    return applySecurityHeaders(NextResponse.redirect(new URL(dest, req.url)), isHttps);
  }

  // Route-to-module mapping for SUB_ADMIN administrative pages
  const subAdminRouteMap: Record<string, string> = {
    "/owner": "overview",
    "/sales": "leads",
    "/leads": "leads",
    "/quotes": "quotes",
    "/clients": "clients",
    "/client-websites": "client-websites",
    "/employees": "employees",
    "/attendance-requests": "attendance-requests",
    "/leave-requests": "leave-requests",
    "/attendance-assistant": "attendance-assistant",
    "/finance": "finance",
    "/audit": "audit",
  };

  if (token.role === "SUB_ADMIN") {
    const userPerms = (token.permissions as string[]) || [];
    const matchedPrefix = Object.keys(subAdminRouteMap).find(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
    );
    if (matchedPrefix) {
      const requiredModule = subAdminRouteMap[matchedPrefix];
      if (userPerms.includes(requiredModule)) {
        return applySecurityHeaders(NextResponse.next(), isHttps);
      }
      const firstAllowedKey = Object.keys(subAdminRouteMap).find((prefix) =>
        userPerms.includes(subAdminRouteMap[prefix])
      );
      const destination = firstAllowedKey ? `${BASE_PATH}${firstAllowedKey}` : `${BASE_PATH}/employee`;
      return applySecurityHeaders(NextResponse.redirect(new URL(destination, req.url)), isHttps);
    }
    return applySecurityHeaders(NextResponse.next(), isHttps);
  }

  // CLIENT role is restricted to public portal routes only
  if (token.role === "CLIENT") {
    return applySecurityHeaders(NextResponse.redirect(new URL(`${BASE_PATH}/login`, req.url)), isHttps);
  }

  // Admin-only routes blocked for EMPLOYEE and SALES
  const adminOnlyRoutes = [
    "/owner",
    "/finance",
    "/audit",
    "/attendance-requests",
    "/leave-requests",
    "/employees",
    "/admin",
  ];
  if (adminOnlyRoutes.some((r) => pathname === r || pathname.startsWith(`${r}/`))) {
    const dest = token.role === "SALES" ? `${BASE_PATH}/sales` : `${BASE_PATH}/employee`;
    return applySecurityHeaders(NextResponse.redirect(new URL(dest, req.url)), isHttps);
  }

  // SALES-only routes blocked for EMPLOYEE
  const salesRoutes = ["/leads", "/clients", "/sales", "/quotes", "/client-websites"];
  if (salesRoutes.some((r) => pathname === r || pathname.startsWith(`${r}/`)) && token.role !== "SALES") {
    return applySecurityHeaders(NextResponse.redirect(new URL(`${BASE_PATH}/employee`, req.url)), isHttps);
  }

  return applySecurityHeaders(NextResponse.next(), isHttps);
}

export const config = {
  matcher: ["/:path*"],
};
