import { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import { checkRateLimit, extractClientIp, RATE_LIMIT_TIERS } from "@/lib/rateLimit";

const useSecureCookies = process.env.NEXTAUTH_URL?.startsWith("https://") ?? false;
const cookiePrefix = useSecureCookies ? "__Secure-" : "";

export const SESSION_COOKIE_NAME = `${cookiePrefix}ess-crm.session-token`;

function getAllowedRedirectOrigins(): Set<string> {
  const origins = new Set<string>();
  const envOrigins = (process.env.ALLOWED_REDIRECT_ORIGINS || "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);
  for (const raw of envOrigins) {
    try {
      origins.add(new URL(raw).origin);
    } catch {
      // Ignore invalid origin entries
    }
  }
  if (process.env.NEXTAUTH_URL) {
    try {
      origins.add(new URL(process.env.NEXTAUTH_URL).origin);
    } catch {
      // Ignore
    }
  }
  return origins;
}

export const authOptions: NextAuthOptions = {
  cookies: {
    sessionToken: {
      name: SESSION_COOKIE_NAME,
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: useSecureCookies,
      },
    },
    callbackUrl: {
      name: `${cookiePrefix}ess-crm.callback-url`,
      options: {
        sameSite: "lax",
        path: "/",
        secure: useSecureCookies,
      },
    },
    csrfToken: {
      name: `${cookiePrefix}ess-crm.csrf-token`,
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: useSecureCookies,
      },
    },
  },
  session: {
    strategy: "jwt",
    maxAge: 8 * 60 * 60, // 8 hours
  },
  providers: [
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email", placeholder: "you@example.com" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials, req) {
        if (!credentials?.email || !credentials?.password) {
          throw new Error("Invalid credentials");
        }

        const rawIdentifier = credentials.email.trim();
        const rawPassword = credentials.password;

        // Composite rate limit (IP + identifier) to defend against credential stuffing & brute force
        if (process.env.DISABLE_RATE_LIMIT_FOR_E2E !== "true" || process.env.NODE_ENV === "production") {
          const clientIp = extractClientIp((req?.headers as Record<string, string | string[] | undefined>) || {});
          const rl = checkRateLimit(RATE_LIMIT_TIERS.AUTH, `${clientIp}:${rawIdentifier.toLowerCase()}`);
          if (!rl.allowed) {
            throw new Error("Too many login attempts. Please wait a minute and try again.");
          }
        }

        const user = await prisma.user.findFirst({
          where: {
            OR: [
              { email: rawIdentifier },
              { email: rawIdentifier.toLowerCase() },
              { employeeProfile: { employeeIdCode: rawIdentifier } },
              { employeeProfile: { employeeIdCode: rawIdentifier.toUpperCase() } },
            ],
          },
          include: { employeeProfile: true },
        });

        // Unified constant error message prevents user/email enumeration
        if (!user || !user.isActive) {
          throw new Error("Invalid credentials");
        }

        // Strictly reject plaintext passwords; require valid bcrypt hash ($2a$/$2b$/$2y$)
        if (!user.passwordHash.startsWith("$2")) {
          throw new Error("Invalid credentials");
        }

        const isPasswordValid = await bcrypt.compare(rawPassword, user.passwordHash);
        if (!isPasswordValid) {
          throw new Error("Invalid credentials");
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
          email: user.email,
          name: user.name,
          role: user.activeRole,
          permissions: parsedPermissions,
          employeeId: user.employeeProfile?.id || undefined,
          tokenVersion: user.tokenVersion,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
        token.permissions = user.permissions;
        token.employeeId = user.employeeId;
        token.tokenVersion = user.tokenVersion ?? 1;
        token.revoked = false;
        return token;
      }

      // Revalidate active status, tokenVersion, role, and permissions against DB
      if (token?.id) {
        try {
          const dbUser = await prisma.user.findUnique({
            where: { id: String(token.id) },
            select: {
              isActive: true,
              activeRole: true,
              subAdminPermissions: true,
              tokenVersion: true,
              email: true,
              name: true,
              employeeProfile: { select: { id: true } },
            },
          });

          if (!dbUser || !dbUser.isActive || (token.tokenVersion !== undefined && dbUser.tokenVersion !== token.tokenVersion)) {
            token.revoked = true;
            token.role = "REVOKED";
            token.permissions = [];
            return token;
          }

          let parsedPermissions: string[] = [];
          try {
            if (dbUser.subAdminPermissions) {
              const p = JSON.parse(dbUser.subAdminPermissions);
              if (Array.isArray(p)) parsedPermissions = p;
            }
          } catch {
            parsedPermissions = [];
          }

          token.email = dbUser.email;
          token.name = dbUser.name;
          token.role = dbUser.activeRole;
          token.permissions = parsedPermissions;
          token.employeeId = dbUser.employeeProfile?.id || undefined;
          token.tokenVersion = dbUser.tokenVersion;
          token.revoked = false;
        } catch {
          // If DB temporarily unavailable, fail safely without crashing middleware
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (!token || token.revoked || !session.user) {
        return { ...session, user: undefined as unknown as typeof session.user };
      }
      session.user.id = token.id as string;
      session.user.role = token.role as string;
      session.user.permissions = (token.permissions as string[]) || [];
      session.user.employeeId = token.employeeId as string | undefined;
      session.user.tokenVersion = token.tokenVersion as number | undefined;
      return session;
    },
    async redirect({ url, baseUrl }) {
      // Allow strictly relative internal paths (not protocol-relative //evil.com)
      if (url.startsWith("/") && !url.startsWith("//")) {
        return `${baseUrl}${url}`;
      }
      try {
        const parsed = new URL(url);
        const allowed = getAllowedRedirectOrigins();
        allowed.add(new URL(baseUrl).origin);
        if (allowed.has(parsed.origin)) {
          return url;
        }
      } catch {
        // Fallback to baseUrl on invalid URL
      }
      return baseUrl;
    },
  },
  pages: {
    signIn: "/login",
  },
  debug: process.env.NODE_ENV === "development",
  secret: process.env.NEXTAUTH_SECRET,
};
