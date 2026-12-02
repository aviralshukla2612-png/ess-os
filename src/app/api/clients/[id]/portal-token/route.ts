import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { logActivityEvent } from "@/lib/events";
import crypto from "crypto";
import { z } from "zod";

const portalTokenSchema = z.object({
  projectId: z.string().trim().min(1).optional(),
  label: z.string().trim().max(120).optional(),
  expiresInDays: z.coerce.number().int().min(1).max(365).default(60),
  revokeExisting: z.boolean().default(true),
});

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authRes = await requireRole(["OWNER", "SALES"], "clients");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const { id } = await context.params;
    const client = await prisma.client.findFirst({
      where: { OR: [{ id }, { clientNumber: id }] },
      select: { id: true, createdById: true },
    });

    if (!client) {
      return NextResponse.json({ success: false, error: "Client not found" }, { status: 404 });
    }
    if (authRes.activeRole === "SALES" && client.createdById !== authRes.id) {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }

    const tokens = await prisma.clientPortalToken.findMany({
      where: { clientId: client.id },
      include: { project: { select: { id: true, name: true, projectNumber: true } } },
      orderBy: { createdAt: "desc" },
      take: 30,
    });

    return NextResponse.json({ success: true, data: tokens });
  } catch (error) {
    console.error("GET /api/clients/[id]/portal-token error:", error);
    return NextResponse.json({ success: false, error: "Failed to list portal tokens" }, { status: 500 });
  }
}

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

    if (authRes.activeRole === "SALES" && client.createdById !== authRes.id) {
      return NextResponse.json(
        { success: false, error: "Forbidden: You can only generate portal links for your own clients" },
        { status: 403 }
      );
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

    const token = crypto.randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + parsed.data.expiresInDays * 86_400_000);

    const record = await prisma.$transaction(async (tx) => {
      // True Rotation: deactivate previous active tokens for this project when revokeExisting is true
      if (parsed.data.revokeExisting) {
        await tx.clientPortalToken.updateMany({
          where: { clientId: client.id, projectId, isActive: true },
          data: { isActive: false },
        });
      }

      return tx.clientPortalToken.create({
        data: {
          clientId: client.id,
          projectId,
          token,
          label: parsed.data.label || "Client Portal Link",
          expiresAt,
          isActive: true,
        },
        include: { project: { select: { id: true, name: true, projectNumber: true } } },
      });
    });

    await logActivityEvent({
      eventType: "CLIENT_PORTAL_TOKEN_CREATED",
      actorId: authRes.id,
      entityType: "PORTAL_TOKEN",
      entityId: record.id,
      clientId: client.id,
      projectId,
      metadata: { expiresAt: expiresAt.toISOString(), rotatedPriorTokens: parsed.data.revokeExisting },
    });

    return NextResponse.json({ success: true, data: record }, { status: 201 });
  } catch (error) {
    console.error("POST /api/clients/[id]/portal-token error:", error);
    return NextResponse.json({ success: false, error: "Failed to generate portal token" }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authRes = await requireRole(["OWNER", "SALES"], "clients");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const { id } = await context.params;
    const { searchParams } = new URL(req.url);
    const tokenId = searchParams.get("tokenId")?.trim();
    const projectId = searchParams.get("projectId")?.trim();

    const client = await prisma.client.findFirst({
      where: { OR: [{ id }, { clientNumber: id }] },
      select: { id: true, createdById: true },
    });

    if (!client) {
      return NextResponse.json({ success: false, error: "Client not found" }, { status: 404 });
    }
    if (authRes.activeRole === "SALES" && client.createdById !== authRes.id) {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }

    if (!tokenId && !projectId) {
      return NextResponse.json(
        { success: false, error: "Provide tokenId or projectId to revoke portal access" },
        { status: 400 }
      );
    }

    const res = await prisma.clientPortalToken.updateMany({
      where: {
        clientId: client.id,
        ...(tokenId ? { id: tokenId } : {}),
        ...(projectId ? { projectId } : {}),
      },
      data: { isActive: false },
    });

    await logActivityEvent({
      eventType: "CLIENT_PORTAL_TOKEN_REVOKED",
      actorId: authRes.id,
      entityType: "PORTAL_TOKEN",
      entityId: tokenId || projectId || client.id,
      clientId: client.id,
      metadata: { revokedCount: res.count },
    });

    return NextResponse.json({ success: true, revokedCount: res.count });
  } catch (error) {
    console.error("DELETE /api/clients/[id]/portal-token error:", error);
    return NextResponse.json({ success: false, error: "Failed to revoke portal token" }, { status: 500 });
  }
}
