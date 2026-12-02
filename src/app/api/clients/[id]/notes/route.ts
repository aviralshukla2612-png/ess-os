import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { logActivityEvent } from "@/lib/events";
import { z } from "zod";

const createNoteSchema = z.object({
  content: z.string().trim().min(1, "Note content is required").max(2000),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authRes = await requireRole(["OWNER", "SALES"], "clients");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const { id } = await context.params;
    const rawBody = await req.json().catch(() => null);
    const parsed = createNoteSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid note" },
        { status: 400 }
      );
    }

    const client = await prisma.client.findFirst({
      where: { OR: [{ id }, { clientNumber: id }] },
      select: { id: true, createdById: true },
    });
    if (!client) {
      return NextResponse.json({ success: false, error: "Client not found" }, { status: 404 });
    }

    if (authRes.activeRole === "SALES" && client.createdById !== authRes.id) {
      return NextResponse.json(
        { success: false, error: "Forbidden: You can only add notes to your own clients" },
        { status: 403 }
      );
    }

    const note = await prisma.clientNote.create({
      data: {
        clientId: client.id,
        authorId: authRes.id,
        content: parsed.data.content,
      },
      include: { author: { select: { id: true, name: true } } },
    });

    await logActivityEvent({
      eventType: "CLIENT_NOTE_ADDED",
      actorId: authRes.id,
      entityType: "CLIENT",
      entityId: client.id,
      clientId: client.id,
    });

    return NextResponse.json({ success: true, data: note }, { status: 201 });
  } catch (error) {
    console.error("POST /api/clients/[id]/notes error:", error);
    return NextResponse.json({ success: false, error: "Failed to add client note" }, { status: 500 });
  }
}
