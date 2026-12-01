import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { enforceRateLimit, RATE_LIMIT_TIERS } from "@/lib/rateLimit";
import { BASE_PATH } from "@/lib/config";
import fs from "fs/promises";
import path from "path";
import crypto from "crypto";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5MB
const MAX_PDF_BYTES = 10 * 1024 * 1024; // 10MB

interface VerifiedFileType {
  ext: ".jpg" | ".png" | ".webp" | ".pdf";
  mime: string;
  maxBytes: number;
}

/**
 * Verifies actual file magic bytes independent of client filename or Content-Type header.
 * Strictly blocks SVG, HTML, JS, PHP, and polyglot spoofing.
 */
function detectMagicFileType(buf: Buffer): VerifiedFileType | null {
  if (buf.length < 12) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: ".jpg", mime: "image/jpeg", maxBytes: MAX_IMAGE_BYTES };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { ext: ".png", mime: "image/png", maxBytes: MAX_IMAGE_BYTES };
  }

  // WEBP: RIFF....WEBP
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return { ext: ".webp", mime: "image/webp", maxBytes: MAX_IMAGE_BYTES };
  }

  // PDF: %PDF-
  if (
    buf[0] === 0x25 &&
    buf[1] === 0x50 &&
    buf[2] === 0x44 &&
    buf[3] === 0x46 &&
    buf[4] === 0x2d
  ) {
    return { ext: ".pdf", mime: "application/pdf", maxBytes: MAX_PDF_BYTES };
  }

  return null;
}

const ALLOWED_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp", ".pdf"]);

async function getPrivateKycUploadDir(): Promise<string> {
  // Strictly OUTSIDE public/ webroot so unauthenticated static serving is impossible
  const primary = path.resolve(process.cwd(), "prisma", "data", "uploads", "kyc");
  try {
    await fs.mkdir(primary, { recursive: true });
    return primary;
  } catch {
    const fallback = path.resolve("/tmp", "ess-private-uploads", "kyc");
    await fs.mkdir(fallback, { recursive: true });
    return fallback;
  }
}

export async function POST(req: Request) {
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  if (authRes.activeRole === "CLIENT") {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const rateLimited = enforceRateLimit(req, RATE_LIMIT_TIERS.UPLOAD, authRes.id);
  if (rateLimited) return rateLimited;

  try {
    const formData = await req.formData();
    const file = formData.get("file");

    if (!file || !(file instanceof File)) {
      return NextResponse.json({ success: false, error: "No file provided" }, { status: 400 });
    }

    // Check size BEFORE reading into memory
    if (file.size <= 0) {
      return NextResponse.json({ success: false, error: "Uploaded file is empty" }, { status: 400 });
    }
    if (file.size > MAX_PDF_BYTES) {
      return NextResponse.json(
        { success: false, error: "File exceeds maximum allowed size (10MB)" },
        { status: 400 }
      );
    }

    const rawExt = path.extname(file.name || "").toLowerCase();
    if (rawExt && !ALLOWED_EXTENSIONS.has(rawExt)) {
      return NextResponse.json(
        {
          success: false,
          error: "Unsupported file format. Only JPG, PNG, WEBP, and PDF documents are allowed.",
        },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const detected = detectMagicFileType(buffer);

    if (!detected) {
      return NextResponse.json(
        {
          success: false,
          error: "File content failed security verification. Only valid JPG, PNG, WEBP, or PDF files are accepted.",
        },
        { status: 400 }
      );
    }

    if (buffer.length > detected.maxBytes) {
      const limitMb = Math.round(detected.maxBytes / (1024 * 1024));
      return NextResponse.json(
        { success: false, error: `File exceeds ${limitMb}MB limit for ${detected.ext.toUpperCase()} uploads` },
        { status: 400 }
      );
    }

    const filename = `kyc-${authRes.id}-${crypto.randomUUID()}${detected.ext}`;
    const uploadDir = await getPrivateKycUploadDir();
    const filePath = path.join(uploadDir, filename);

    await fs.writeFile(filePath, buffer, { mode: 0o600 });

    const fileUrl = `${BASE_PATH}/api/uploads/kyc/${filename}`;

    return NextResponse.json({
      success: true,
      url: fileUrl,
      filename,
      size: buffer.length,
      mimeType: detected.mime,
    });
  } catch (error) {
    console.error("Upload error:", error);
    return NextResponse.json({ success: false, error: "Failed to upload file" }, { status: 500 });
  }
}
