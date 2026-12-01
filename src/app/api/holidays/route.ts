import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, requireRole } from "@/lib/auth";
import { logActivityEvent } from "@/lib/events";
import { z } from "zod";

const createHolidaySchema = z.object({
  title: z.string().trim().min(2, "Holiday title is required").max(160),
  date: z
    .string()
    .trim()
    .refine((v) => !Number.isNaN(new Date(v).getTime()), "Valid holiday date is required"),
  description: z.string().trim().max(500).optional().nullable(),
});

export async function GET() {
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  if (authRes.activeRole === "CLIENT") {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  try {
    const holidays = await prisma.companyHoliday.findMany({
      orderBy: { date: "asc" },
      take: 100,
    });
    return NextResponse.json({ success: true, data: holidays });
  } catch (error) {
    console.error("GET /api/holidays error:", error);
    return NextResponse.json({ success: false, error: "Failed to fetch company holidays" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const authRes = await requireRole(["OWNER"], "settings");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const rawBody = await req.json().catch(() => null);
    const parsed = createHolidaySchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Title and valid date are required" },
        { status: 400 }
      );
    }

    const holiday = await prisma.companyHoliday.create({
      data: {
        title: parsed.data.title,
        date: new Date(parsed.data.date),
        description: parsed.data.description || null,
      },
    });

    await logActivityEvent({
      eventType: "HOLIDAY_CREATED",
      actorId: authRes.id,
      entityType: "HOLIDAY",
      entityId: holiday.id,
      metadata: { title: holiday.title, date: holiday.date.toISOString() },
    });

    return NextResponse.json({ success: true, data: holiday }, { status: 201 });
  } catch (error) {
    console.error("POST /api/holidays error:", error);
    return NextResponse.json({ success: false, error: "Failed to create holiday" }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const authRes = await requireRole(["OWNER"], "settings");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id")?.trim();

    if (!id) {
      return NextResponse.json({ success: false, error: "Missing holiday id" }, { status: 400 });
    }

    const existing = await prisma.companyHoliday.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ success: false, error: "Holiday not found" }, { status: 404 });
    }

    await prisma.companyHoliday.delete({ where: { id: existing.id } });

    await logActivityEvent({
      eventType: "HOLIDAY_DELETED",
      actorId: authRes.id,
      entityType: "HOLIDAY",
      entityId: existing.id,
      metadata: { title: existing.title },
    });

    return NextResponse.json({ success: true, message: "Holiday deleted successfully" });
  } catch (error) {
    console.error("DELETE /api/holidays error:", error);
    return NextResponse.json({ success: false, error: "Failed to delete holiday" }, { status: 500 });
  }
}
