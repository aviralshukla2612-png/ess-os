import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import fs from "fs/promises";
import path from "path";

const SAFE_MIME_TYPES: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".heic": "image/heic",
  ".pdf": "application/pdf",
};

// Matches kyc-<ownerUserId>-<suffix>.<ext>
const KYC_FILENAME_REGEX = /^kyc-([0-9a-fA-F-]{36})-[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp|heic|pdf)$/;

export async function GET(
  req: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  try {
    const { path: rawSegments = [] } = await context.params;
    if (rawSegments.length === 0 || rawSegments.length > 3) {
      return new NextResponse("Not Found", { status: 404 });
    }

    // Strictly reject traversal segments, separators, hidden files, or null bytes
    for (const seg of rawSegments) {
      if (
        !seg ||
        seg === "." ||
        seg === ".." ||
        seg.includes("..") ||
        seg.includes("/") ||
        seg.includes("\\") ||
        seg.includes("\0") ||
        seg.startsWith(".")
      ) {
        return new NextResponse("Forbidden", { status: 403 });
      }
    }

    const folder = rawSegments[0];
    const filename = rawSegments[rawSegments.length - 1];
    const ext = path.extname(filename).toLowerCase();

    // Reject disallowed extensions including .svg / .html
    const contentType = SAFE_MIME_TYPES[ext];
    if (!contentType) {
      return new NextResponse("Unsupported Media Type", { status: 415 });
    }

    // Strict Authorization: KYC documents may ONLY be accessed by OWNER or the document's owner
    if (folder === "kyc") {
      if (authRes.activeRole !== "OWNER") {
        const match = KYC_FILENAME_REGEX.exec(filename);
        let isOwnerOfFile = Boolean(match && match[1] === authRes.id);

        if (!isOwnerOfFile && authRes.employeeId) {
          // Also check DB record in case of legacy filename format
          const ownKyc = await prisma.employeeKyc.findUnique({
            where: { employeeId: authRes.employeeId },
            select: {
              aadharFrontUrl: true,
              aadharBackUrl: true,
              panCardUrl: true,
              passportPhotoUrl: true,
              selfieUrl: true,
              bankProofUrl: true,
            },
          });
          if (ownKyc) {
            const ownUrls = Object.values(ownKyc).filter((v): v is string => typeof v === "string");
            isOwnerOfFile = ownUrls.some((u) => u.endsWith(`/${filename}`));
          }
        }

        if (!isOwnerOfFile) {
          return new NextResponse("Forbidden", { status: 403 });
        }
      }
    } else if (authRes.activeRole !== "OWNER") {
      return new NextResponse("Forbidden", { status: 403 });
    }

    const searchBases = [
      path.resolve(process.cwd(), "prisma", "data", "uploads"),
      path.resolve("/tmp", "ess-private-uploads"),
    ];

    let foundFilePath: string | null = null;

    for (const base of searchBases) {
      const candidate = path.resolve(base, ...rawSegments);
      // Enforce strict trailing path separator boundary against sibling-directory prefix bypass
      if (!candidate.startsWith(base + path.sep)) continue;

      try {
        const realBase = await fs.realpath(base);
        const realCandidate = await fs.realpath(candidate);
        if (!realCandidate.startsWith(realBase + path.sep)) continue;

        const stat = await fs.stat(realCandidate);
        if (stat.isFile()) {
          foundFilePath = realCandidate;
          break;
        }
      } catch {
        // File doesn't exist in this search base
      }
    }

    if (!foundFilePath) {
      return new NextResponse("File Not Found", { status: 404 });
    }

    const fileBuffer = await fs.readFile(foundFilePath);
    const { searchParams } = new URL(req.url);
    const forceDownload = searchParams.get("download") === "1";

    return new NextResponse(new Uint8Array(fileBuffer), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "Content-Disposition": forceDownload
          ? `attachment; filename="${path.basename(filename)}"`
          : `inline; filename="${path.basename(filename)}"`,
      },
    });
  } catch (error) {
    console.error("GET /api/uploads error:", error);
    return new NextResponse("Internal Server Error", { status: 500 });
  }
}
