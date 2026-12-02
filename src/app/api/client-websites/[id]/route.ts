import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { clientWebsiteUpdateSchema } from "@/lib/validations";
import { logActivityEvent } from "@/lib/events";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authRes = await requireRole(["OWNER", "SALES"], "client-websites");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const { id } = await context.params;
    const website = await prisma.clientWebsite.findUnique({
      where: { id },
      include: {
        createdBy: {
          select: { id: true, name: true, email: true, designation: true, activeRole: true },
        },
      },
    });

    if (!website) {
      return NextResponse.json({ success: false, error: "Record not found" }, { status: 404 });
    }

    if (authRes.activeRole === "SALES" && website.createdById !== authRes.id) {
      return NextResponse.json(
        { success: false, error: "Forbidden: You can only view website records you created" },
        { status: 403 }
      );
    }

    return NextResponse.json({ success: true, data: website });
  } catch (error) {
    console.error("GET /api/client-websites/[id] error:", error);
    return NextResponse.json({ success: false, error: "Failed to fetch record" }, { status: 500 });
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authRes = await requireRole(["OWNER", "SALES"], "client-websites");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const { id } = await context.params;
    const rawBody = await req.json().catch(() => null);
    const parsed = clientWebsiteUpdateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid update payload" },
        { status: 400 }
      );
    }

    const existing = await prisma.clientWebsite.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ success: false, error: "Record not found" }, { status: 404 });
    }

    // Horizontal IDOR fix: SALES may only modify records they created
    if (authRes.activeRole === "SALES" && existing.createdById !== authRes.id) {
      return NextResponse.json(
        { success: false, error: "Forbidden: You can only edit website records you created" },
        { status: 403 }
      );
    }

    const updated = await prisma.clientWebsite.update({
      where: { id: existing.id },
      data: parsed.data,
      include: {
        createdBy: {
          select: { id: true, name: true, email: true, designation: true, activeRole: true },
        },
      },
    });

    await logActivityEvent({
      eventType: "CLIENT_WEBSITE_UPDATED",
      actorId: authRes.id,
      entityType: "CLIENT_WEBSITE",
      entityId: updated.id,
      metadata: { fields: Object.keys(parsed.data) },
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    console.error("PATCH /api/client-websites/[id] error:", error);
    return NextResponse.json({ success: false, error: "Failed to update record" }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authRes = await requireRole(["OWNER", "SALES"], "client-websites");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const { id } = await context.params;
    const existing = await prisma.clientWebsite.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ success: false, error: "Record not found" }, { status: 404 });
    }

    if (authRes.activeRole === "SALES" && existing.createdById !== authRes.id) {
      return NextResponse.json(
        { success: false, error: "Forbidden: You can only delete records you created" },
        { status: 403 }
      );
    }

    await prisma.clientWebsite.delete({ where: { id: existing.id } });

    await logActivityEvent({
      eventType: "CLIENT_WEBSITE_DELETED",
      actorId: authRes.id,
      entityType: "CLIENT_WEBSITE",
      entityId: existing.id,
      metadata: { clientName: existing.clientName },
    });

    return NextResponse.json({ success: true, message: "Deleted successfully" });
  } catch (error) {
    console.error("DELETE /api/client-websites/[id] error:", error);
    return NextResponse.json({ success: false, error: "Failed to delete record" }, { status: 500 });
  }
}
