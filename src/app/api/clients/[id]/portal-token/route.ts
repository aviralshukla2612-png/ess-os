import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { logActivityEvent } from "@/lib/events";
import crypto from "crypto";
import { z } from "zod";

const portalTokenSchema = z.object({
  projectId: z.string().trim().min(1).optional(),
  expiresInDays: z.coerce.number().int().min(1).max(365).default(30),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authRes = await requireRole(["OWNER", "SALES"], "clients");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const { id } = await context.params;
    const rawBody = await req.json().catch(() => ({}));
    const parsed = portalTokenSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json({ success: false, error: "Invalid portal token options" }, { status: 400 });
    }

    const client = await prisma.client.findFirst({
      where: { OR: [{ id }, { clientNumber: id }] },
      include: { projects: { orderBy: { createdAt: "desc" }, take: 1 } },
    });

    if (!client) {
      return NextResponse.json({ success: false, error: "Client not found" }, { status: 404 });
    }

    let projectId = parsed.data.projectId;
    if (projectId) {
      const proj = await prisma.project.findFirst({
        where: { id: projectId, clientId: client.id },
        select: { id: true },
      });
      if (!proj) {
        return NextResponse.json({ success: false, error: "Project does not belong to this client" }, { status: 404 });
      }
    } else {
      projectId = client.projects[0]?.id;
    }

    if (!projectId) {
      return NextResponse.json(
        { success: false, error: "Client must have at least one project before generating a portal link" },
        { status: 400 }
      );
    }

    // Cryptographically strong 256-bit URL-safe portal token
    const token = crypto.randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + parsed.data.expiresInDays * 86_400_000);

    const record = await prisma.clientPortalToken.create({
      data: {
        clientId: client.id,
        projectId,
        token,
        expiresAt,
        isActive: true,
      },
    });

    await logActivityEvent({
      eventType: "CLIENT_PORTAL_TOKEN_CREATED",
      actorId: authRes.id,
      entityType: "CLIENT",
      entityId: client.id,
      clientId: client.id,
      projectId,
      metadata: { expiresAt: expiresAt.toISOString() },
    });

    return NextResponse.json({ success: true, data: record }, { status: 201 });
  } catch (error) {
    console.error("POST /api/clients/[id]/portal-token error:", error);
    return NextResponse.json({ success: false, error: "Failed to generate portal token" }, { status: 500 });
  }
}
