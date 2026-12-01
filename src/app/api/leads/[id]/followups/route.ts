import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { z } from "zod";

const createFollowupSchema = z.object({
  scheduledAt: z
    .string()
    .trim()
    .refine((v) => !Number.isNaN(new Date(v).getTime()), "Valid scheduled date is required")
    .optional(),
  communicationType: z.enum(["CALL", "MEETING", "EMAIL", "WHATSAPP", "DEMO"]).default("CALL"),
  notes: z.string().trim().min(1, "Follow-up notes are required").max(2000),
  result: z.string().trim().max(200).optional(),
  nextAction: z.string().trim().max(300).optional(),
  status: z.enum(["PENDING", "COMPLETED", "CANCELLED"]).default("PENDING"),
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
    const parsed = createFollowupSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid follow-up payload" },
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

    const scheduledDate = parsed.data.scheduledAt ? new Date(parsed.data.scheduledAt) : new Date();

    const followup = await prisma.$transaction(async (tx) => {
      const created = await tx.leadFollowup.create({
        data: {
          leadId: lead.id,
          salespersonId: authRes.id,
          scheduledAt: scheduledDate,
          communicationType: parsed.data.communicationType,
          notes: parsed.data.notes,
          result: parsed.data.result || null,
          nextAction: parsed.data.nextAction || null,
          status: parsed.data.status,
        },
        include: { salesperson: { select: { id: true, name: true } } },
      });

      if (parsed.data.status === "PENDING") {
        await tx.lead.update({
          where: { id: lead.id },
          data: { nextFollowupAt: scheduledDate },
        });
      }

      await tx.leadActivity.create({
        data: {
          leadId: lead.id,
          actorId: authRes.id,
          action: "FOLLOWUP_LOGGED",
          detailsJson: JSON.stringify({
            type: parsed.data.communicationType,
            notes: parsed.data.notes,
            outcome: parsed.data.result || parsed.data.status,
            author: authRes.name,
          }),
        },
      });

      return created;
    });

    return NextResponse.json(
      {
        success: true,
        data: {
          id: followup.id,
          caller: followup.salesperson?.name || authRes.name,
          notes: followup.notes,
          date: followup.scheduledAt.toISOString(),
          outcome: followup.result || followup.status,
          status: followup.status,
          communicationType: followup.communicationType,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/leads/[id]/followups error:", error);
    return NextResponse.json({ success: false, error: "Failed to create follow-up" }, { status: 500 });
  }
}
