import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { notifyAdmins, formatToIST } from "@/lib/notifications";
import { getISTDayRange } from "@/lib/attendance/dateUtils";
import { normalizeBreakType } from "@/lib/attendance/types";
import { z } from "zod";

const breakActionSchema = z.object({
  action: z.enum(["START", "END"]),
  statusType: z.string().trim().max(40).optional(),
  notes: z.string().trim().max(300).optional(),
});

export async function POST(req: Request) {
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  if (authRes.activeRole === "CLIENT") {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  try {
    const rawBody = await req.json().catch(() => null);
    const parsed = breakActionSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid break action" },
        { status: 400 }
      );
    }

    const employee = await prisma.employee.findFirst({
      where: authRes.employeeId ? { id: authRes.employeeId } : { userId: authRes.id },
      select: { id: true, user: { select: { name: true } } },
    });

    if (!employee) {
      return NextResponse.json({ success: false, error: "Employee profile not found" }, { status: 403 });
    }

    const { startOfDay, endOfDay, dateKey } = getISTDayRange();
    const activeShift = await prisma.attendance.findFirst({
      where: {
        employeeId: employee.id,
        punchOut: null,
        OR: [{ dateKey }, { date: { gte: startOfDay, lte: endOfDay } }],
      },
      select: { id: true, punchOutRequestStatus: true },
    });

    if (!activeShift) {
      return NextResponse.json(
        { success: false, error: "No active open shift today. Please punch in first." },
        { status: 400 }
      );
    }

    if (activeShift.punchOutRequestStatus === "PENDING") {
      return NextResponse.json(
        {
          success: false,
          error: "Your early punch-out request is pending approval. Cancel the request first to resume or take a break.",
        },
        { status: 409 }
      );
    }

    const { action, statusType, notes } = parsed.data;
    const now = new Date();
    const empName = employee.user?.name || authRes.name;

    if (action === "START") {
      const normalizedType = normalizeBreakType(statusType);

      const breakEvent = await prisma.$transaction(async (tx) => {
        await tx.employeeStatusEvent.updateMany({
          where: { employeeId: employee.id, endedAt: null },
          data: { endedAt: now },
        });

        return tx.employeeStatusEvent.create({
          data: {
            employeeId: employee.id,
            statusType: normalizedType,
            startedAt: now,
            notes: notes || "Break started",
          },
        });
      });

      notifyAdmins({
        title: `Break Started: ${empName}`,
        message: `${empName} started ${normalizedType} at ${formatToIST(now)}.${notes ? ` (${notes})` : ""}`,
        linkUrl: "/attendance",
        type: "BREAK_STARTED",
        metadata: { employeeId: employee.id, statusType: normalizedType },
      }).catch(() => {});

      return NextResponse.json({ success: true, data: breakEvent });
    }

    // END break -> resume WORKING atomically
    const resumeEvent = await prisma.$transaction(async (tx) => {
      await tx.employeeStatusEvent.updateMany({
        where: { employeeId: employee.id, endedAt: null },
        data: { endedAt: now },
      });

      return tx.employeeStatusEvent.create({
        data: {
          employeeId: employee.id,
          statusType: "WORKING",
          startedAt: now,
          notes: notes || "Resumed work after break",
        },
      });
    });

    notifyAdmins({
      title: `Work Resumed: ${empName}`,
      message: `${empName} resumed work at ${formatToIST(now)}.`,
      linkUrl: "/attendance",
      type: "BREAK_ENDED",
      metadata: { employeeId: employee.id },
    }).catch(() => {});

    return NextResponse.json({ success: true, data: resumeEvent });
  } catch (error) {
    console.error("POST /api/attendance/breaks error:", error);
    return NextResponse.json({ success: false, error: "Failed to update break status" }, { status: 500 });
  }
}
