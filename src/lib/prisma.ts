import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  dbReadyPromise: Promise<void> | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

async function configureSqlitePragmas(): Promise<void> {
  try {
    // Enable WAL mode, busy timeout, and FK enforcement for SQLite concurrency & integrity
    await prisma.$queryRawUnsafe("PRAGMA journal_mode = WAL;");
    await prisma.$queryRawUnsafe("PRAGMA busy_timeout = 5000;");
    await prisma.$queryRawUnsafe("PRAGMA foreign_keys = ON;");
    await prisma.$queryRawUnsafe("PRAGMA synchronous = NORMAL;");
  } catch (err) {
    console.warn("[Prisma] SQLite pragma initialization notice:", err);
  }
}

export async function ensureDbReady(): Promise<void> {
  if (!globalForPrisma.dbReadyPromise) {
    globalForPrisma.dbReadyPromise = configureSqlitePragmas();
  }
  return globalForPrisma.dbReadyPromise;
}

ensureDbReady().catch(() => {});
