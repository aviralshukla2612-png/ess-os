import "next-auth";
import "next-auth/jwt";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      name?: string | null;
      email?: string | null;
      image?: string | null;
      role?: string;
      permissions?: string[];
      employeeId?: string;
      tokenVersion?: number;
    };
  }

  interface User {
    id: string;
    role?: string;
    permissions?: string[];
    employeeId?: string;
    tokenVersion?: number;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id: string;
    role?: string;
    permissions?: string[];
    employeeId?: string;
    tokenVersion?: number;
    revoked?: boolean;
  }
}
