import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole, hasSubAdminModule } from "@/lib/auth";
import { clientUpdateSchema } from "@/lib/validations";
import { logActivityEvent } from "@/lib/events";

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
      include: {
        contacts: { orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }] },
        projects: {
          include: {
            memberships: {
              where: { isActive: true },
              include: { employee: { include: { user: { select: { name: true } } } } },
            },
          },
          orderBy: { createdAt: "desc" },
        },
        invoices: {
          include: { project: { select: { id: true, name: true } } },
          orderBy: { issueDate: "desc" },
        },
        quotes: {
          orderBy: { createdAt: "desc" },
          take: 30,
        },
        portalTokens: {
          where: { isActive: true, expiresAt: { gt: new Date() } },
          include: { project: { select: { id: true, name: true, projectNumber: true } } },
          orderBy: { createdAt: "desc" },
          take: 15,
        },
        clientNotes: {
          include: { author: { select: { id: true, name: true } } },
          orderBy: { createdAt: "desc" },
          take: 50,
        },
      },
    });

    if (!client) {
      return NextResponse.json({ success: false, error: "Client not found" }, { status: 404 });
    }

    if (authRes.activeRole === "SALES" && client.createdById !== authRes.id) {
      return NextResponse.json(
        { success: false, error: "Forbidden: You can only view clients assigned to your territory" },
        { status: 403 }
      );
    }

    return NextResponse.json({ success: true, data: client });
  } catch (error) {
    console.error("GET /api/clients/[id] error:", error);
    return NextResponse.json({ success: false, error: "Failed to fetch client" }, { status: 500 });
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authRes = await requireRole(["OWNER", "SALES"], "clients");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const { id } = await context.params;
    const rawBody = await req.json().catch(() => null);
    const parsed = clientUpdateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid client update" },
        { status: 400 }
      );
    }

    const existing = await prisma.client.findFirst({
      where: { OR: [{ id }, { clientNumber: id }] },
      select: { id: true, createdById: true },
    });
    if (!existing) {
      return NextResponse.json({ success: false, error: "Client not found" }, { status: 404 });
    }

    if (authRes.activeRole === "SALES" && existing.createdById !== authRes.id) {
      return NextResponse.json(
        { success: false, error: "Forbidden: You can only edit clients you created" },
        { status: 403 }
      );
    }

    const data = { ...parsed.data };
    // Only OWNER or SUB_ADMIN with clients/finance may edit financial totals directly
    if (authRes.activeRole === "SALES") {
      delete data.totalBusiness;
      delete data.outstandingBalance;
    }

    const client = await prisma.client.update({
      where: { id: existing.id },
      data,
    });

    await logActivityEvent({
      eventType: "CLIENT_UPDATED",
      actorId: authRes.id,
      entityType: "CLIENT",
      entityId: client.id,
      clientId: client.id,
      metadata: { fields: Object.keys(data) },
    });

    return NextResponse.json({ success: true, data: client });
  } catch (error) {
    console.error("PATCH /api/clients/[id] error:", error);
    return NextResponse.json({ success: false, error: "Failed to update client" }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authRes = await requireRole(["OWNER"], "clients");
  if (authRes instanceof NextResponse) return authRes;

  if (!hasSubAdminModule(authRes, "clients")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  try {
    const { id } = await context.params;
    const existing = await prisma.client.findFirst({
      where: { OR: [{ id }, { clientNumber: id }] },
      select: { id: true, companyName: true },
    });
    if (!existing) {
      return NextResponse.json({ success: false, error: "Client not found" }, { status: 404 });
    }

    await prisma.client.delete({ where: { id: existing.id } });

    await logActivityEvent({
      eventType: "CLIENT_DELETED",
      actorId: authRes.id,
      entityType: "CLIENT",
      entityId: existing.id,
      metadata: { companyName: existing.companyName },
    });

    return NextResponse.json({ success: true, message: "Client deleted successfully" });
  } catch (error) {
    console.error("DELETE /api/clients/[id] error:", error);
    return NextResponse.json({ success: false, error: "Failed to delete client" }, { status: 500 });
  }
}
