import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { logActivityEvent } from "@/lib/events";
import { z } from "zod";

const createContactSchema = z.object({
  name: z.string().trim().min(2, "Contact name is required").max(120),
  designation: z.string().trim().min(2, "Designation is required").max(120),
  email: z.string().trim().email().max(160).optional().or(z.literal("")),
  phone: z.string().trim().max(30).optional().or(z.literal("")),
  isPrimary: z.boolean().default(false),
});

export async function POST(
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

    const rawBody = await req.json().catch(() => null);
    const parsed = createContactSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid contact payload" },
        { status: 400 }
      );
    }

    const created = await prisma.$transaction(async (tx) => {
      if (parsed.data.isPrimary) {
        await tx.clientContact.updateMany({
          where: { clientId: client.id, isPrimary: true },
          data: { isPrimary: false },
        });
      }
      return tx.clientContact.create({
        data: {
          clientId: client.id,
          name: parsed.data.name,
          designation: parsed.data.designation,
          email: parsed.data.email || null,
          phone: parsed.data.phone || null,
          isPrimary: parsed.data.isPrimary,
        },
      });
    });

    await logActivityEvent({
      eventType: "CLIENT_CONTACT_ADDED",
      actorId: authRes.id,
      entityType: "CLIENT",
      entityId: client.id,
      clientId: client.id,
      metadata: { contactName: created.name, designation: created.designation },
    });

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (error) {
    console.error("POST /api/clients/[id]/contacts error:", error);
    return NextResponse.json({ success: false, error: "Failed to add contact" }, { status: 500 });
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
    const contactId = searchParams.get("contactId")?.trim();
    if (!contactId) {
      return NextResponse.json({ success: false, error: "contactId query parameter required" }, { status: 400 });
    }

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

    await prisma.clientContact.deleteMany({
      where: { id: contactId, clientId: client.id },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE /api/clients/[id]/contacts error:", error);
    return NextResponse.json({ success: false, error: "Failed to delete contact" }, { status: 500 });
  }
}
