import { prisma } from "./prisma";
import { getServerSession } from "next-auth/next";
import { authOptions, SESSION_COOKIE_NAME } from "@/lib/auth-options";
import { NextResponse } from "next/server";

export type RoleContext = "OWNER" | "SALES" | "EMPLOYEE" | "CLIENT" | "SUB_ADMIN";

export interface CurrentUserSession {
  id: string;
  name: string;
  email: string;
  designation: string;
  department: string;
  activeRole: RoleContext;
  subAdminPermissions: string[];
  avatarUrl: string | null;
  employeeId?: string;
}

/**
 * Retrieves the currently authenticated user based on the secure server session.
 * Verifies DB `isActive` and `tokenVersion` on every call so deactivated or
 * credential-changed sessions are rejected immediately.
 */
export async function getCurrentUser(): Promise<CurrentUserSession | null> {
  let userId: string | undefined;
  let userEmail: string | undefined;
  let tokenVersion: number | undefined;

  try {
    const session = await getServerSession(authOptions);
    if (session?.user?.id || session?.user?.email) {
      if ((session.user as any).role === "REVOKED") return null;
      userId = session.user.id;
      userEmail = session.user.email ?? undefined;
      tokenVersion = session.user.tokenVersion;
    }
  } catch (err) {
    console.warn("getServerSession notice:", err instanceof Error ? err.message : "session error");
  }

  // Fallback to JWT getToken using the exact custom cookieName
  if (!userId && !userEmail) {
    try {
      const { cookies, headers } = await import("next/headers");
      const { getToken } = await import("next-auth/jwt");
      const cookieStore = await cookies();
      const headerStore = await headers();
      const allCookies = cookieStore.getAll();
      const token = await getToken({
        req: {
          headers: Object.fromEntries(headerStore.entries()),
          cookies: Object.fromEntries(allCookies.map((c) => [c.name, c.value])),
        } as any,
        secret: process.env.NEXTAUTH_SECRET,
        cookieName: SESSION_COOKIE_NAME,
      });
      if (token && !token.revoked) {
        userId = (token.id as string) || undefined;
        userEmail = (token.email as string) || undefined;
        tokenVersion = typeof token.tokenVersion === "number" ? token.tokenVersion : undefined;
      }
    } catch {
      // Ignore fallback failures cleanly
    }
  }

  if (!userId && !userEmail) {
    return null;
  }

  try {
    const user = await prisma.user.findFirst({
      where: userId ? { id: userId } : { email: userEmail },
      select: {
        id: true,
        name: true,
        email: true,
        designation: true,
        department: true,
        activeRole: true,
        subAdminPermissions: true,
        tokenVersion: true,
        avatarUrl: true,
        isActive: true,
        employeeProfile: { select: { id: true } },
      },
    });

    if (!user || !user.isActive) return null;
    if (tokenVersion !== undefined && user.tokenVersion !== tokenVersion) {
      return null;
    }

    let parsedPermissions: string[] = [];
    try {
      if (user.subAdminPermissions) {
        const parsed = JSON.parse(user.subAdminPermissions);
        if (Array.isArray(parsed)) parsedPermissions = parsed;
      }
    } catch {
      parsedPermissions = [];
    }

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      designation: user.designation,
      department: user.department,
      activeRole: user.activeRole as RoleContext,
      subAdminPermissions: parsedPermissions,
      avatarUrl: user.avatarUrl,
      employeeId: user.employeeProfile?.id,
    };
  } catch (dbErr) {
    console.error("Database error in getCurrentUser:", dbErr);
    return null;
  }
}

/**
 * Standardized auth helper for APIs.
 * Returns CurrentUserSession or a sanitized 401 NextResponse.
 */
export async function requireAuth(): Promise<CurrentUserSession | NextResponse> {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }
    return user;
  } catch (err) {
    console.error("requireAuth error:", err);
    return NextResponse.json({ success: false, error: "Authentication check failed" }, { status: 500 });
  }
}

/**
 * Standardized Zero-Trust RBAC helper for APIs.
 * FAIL-CLOSED for SUB_ADMIN:
 * - OWNER always passes.
 * - SUB_ADMIN ONLY inherits OWNER-level routes if `requiredModule` is explicitly specified
 *   AND present in `user.subAdminPermissions`. Omitting `requiredModule` denies SUB_ADMIN
 *   unless `"SUB_ADMIN"` is explicitly included in `allowedRoles` for module-agnostic actions.
 */
export async function requireRole(
  allowedRoles: RoleContext[],
  requiredModule?: string
): Promise<CurrentUserSession | NextResponse> {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  if (user.activeRole === "OWNER") {
    return user;
  }

  if (user.activeRole === "SUB_ADMIN") {
    if (requiredModule) {
      if (allowedRoles.includes("OWNER") || allowedRoles.includes("SUB_ADMIN")) {
        if (user.subAdminPermissions.includes(requiredModule)) {
          return user;
        }
        return NextResponse.json(
          { success: false, error: `Forbidden: Missing '${requiredModule}' module permission.` },
          { status: 403 }
        );
      }
    } else if (allowedRoles.includes("SUB_ADMIN")) {
      return user;
    }
    return NextResponse.json({ success: false, error: "Forbidden: Insufficient Permissions" }, { status: 403 });
  }

  if (!allowedRoles.includes(user.activeRole)) {
    return NextResponse.json({ success: false, error: "Forbidden: Insufficient Permissions" }, { status: 403 });
  }

  return user;
}

export function hasSubAdminModule(user: CurrentUserSession, moduleId: string): boolean {
  return user.activeRole === "OWNER" || (user.activeRole === "SUB_ADMIN" && user.subAdminPermissions.includes(moduleId));
}
