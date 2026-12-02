import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit, RATE_LIMIT_TIERS } from "@/lib/rateLimit";

export async function validatePublicPortalToken(req: Request, rawToken: string) {
  const token = (rawToken || "").trim();
  const rateBlocked = enforceRateLimit(req, RATE_LIMIT_TIERS.PORTAL, token.slice(0, 12) || "invalid");
  if (rateBlocked) {
    return { error: rateBlocked };
  }

  if (!token || token.length < 16 || token.length > 128) {
    return {
      error: NextResponse.json({ success: false, error: "Invalid or expired portal link" }, { status: 404 }),
    };
  }

  const portalToken = await prisma.clientPortalToken.findUnique({
    where: { token },
    include: {
      client: { select: { id: true, companyName: true, email: true, phone: true, billingAddress: true, taxId: true } },
      project: { select: { id: true, projectNumber: true, name: true, createdById: true, contractValue: true, targetDeadline: true } },
    },
  });

  if (!portalToken || !portalToken.isActive || new Date(portalToken.expiresAt) < new Date()) {
    return {
      error: NextResponse.json(
        { success: false, error: "This client portal link is invalid, expired, or has been revoked." },
        { status: 404 }
      ),
    };
  }

  return { portalToken };
}
