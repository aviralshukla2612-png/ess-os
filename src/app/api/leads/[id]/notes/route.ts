import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { z } from "zod";

const leadNoteSchema = z.object({
  text: z.string().trim().min(1, "Note text is required").max(2000),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authRes = await requireRole(["OWNER", "SALES"], "leads");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const { id } = await context.params;
    const rawBody = await req.json().catch(() => null);
    const parsed = leadNoteSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Note text is required" },
        { status: 400 }
      );
    }

    const lead = await prisma.lead.findFirst({
      where: { OR: [{ id }, { leadNumber: id }] },
      select: { id: true, assignedSalespersonId: true, createdById: true },
    });

    if (!lead) {
      return NextResponse.json({ success: false, error: "Lead not found" }, { status: 404 });
    }

    if (
      authRes.activeRole === "SALES" &&
      lead.assignedSalespersonId !== authRes.id &&
      lead.createdById !== authRes.id
    ) {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }

    const activity = await prisma.leadActivity.create({
      data: {
        leadId: lead.id,
        actorId: authRes.id,
        action: "LEAD_NOTE",
        detailsJson: JSON.stringify({
          text: parsed.data.text,
          author: authRes.name,
        }),
      },
    });

    return NextResponse.json(
      {
        success: true,
        data: {
          id: activity.id,
          author: authRes.name,
          text: parsed.data.text,
          time: activity.createdAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/leads/[id]/notes error:", error);
    return NextResponse.json({ success: false, error: "Failed to save lead note" }, { status: 500 });
  }
}
