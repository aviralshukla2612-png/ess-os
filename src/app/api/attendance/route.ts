import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { AttendanceService, AttendanceServiceError } from "@/lib/attendance/attendanceService";
import { AttendanceQuerySchema, CheckInSchema, ALLOWED_BREAK_TYPES } from "@/lib/attendance/types";
import { getISTDayRange } from "@/lib/attendance/dateUtils";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
  try {
    const authResult = await requireAuth();
    if (authResult instanceof NextResponse) return authResult;

    const { searchParams } = new URL(req.url);
    const rawQuery: Record<string, string> = {};
    for (const [key, value] of searchParams.entries()) {
      if (value !== undefined && value !== "") rawQuery[key] = value;
    }

    const parseResult = AttendanceQuerySchema.safeParse(rawQuery);
    if (!parseResult.success) {
      return NextResponse.json(
        { success: false, error: "Validation Error", details: parseResult.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const result = await AttendanceService.listAttendance(parseResult.data, authResult);
    return NextResponse.json({
      success: true,
      data: result.data.map((item) => ({ ...item, name: item.employeeName })),
      pagination: result.pagination,
    });
  } catch (error) {
    if (error instanceof AttendanceServiceError) {
      return NextResponse.json(
        { success: false, error: error.message, details: error.details },
        { status: error.statusCode }
      );
    }
    console.error("[API /api/attendance GET Error]:", error);
    return NextResponse.json({ success: false, error: "Failed to fetch attendance records" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const authResult = await requireAuth();
    if (authResult instanceof NextResponse) return authResult;
    const user = authResult;

    if (user.activeRole === "CLIENT") {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const actionType = body?.actionType;

    if (actionType === "PUNCH_IN" || !actionType) {
      const userAgent = req.headers.get("user-agent") || "";
      if (/android|iphone|ipad|ipod|blackberry|iemobile|opera mini/i.test(userAgent)) {
        return NextResponse.json(
          { success: false, error: "Punch-in is restricted to Desktop/Laptop browsers." },
          { status: 403 }
        );
      }
      const parsed = CheckInSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { success: false, error: "Validation Error", details: parsed.error.flatten().fieldErrors },
          { status: 400 }
        );
      }
      const data = await AttendanceService.checkIn(user, parsed.data);
      return NextResponse.json({ success: true, data }, { status: 201 });
    }

    if (actionType === "PUNCH_OUT") {
      const data = await AttendanceService.checkOut(user, {
        reason: typeof body?.notes === "string" ? body.notes : typeof body?.reason === "string" ? body.reason : undefined,
      });
      return NextResponse.json({ success: true, data });
    }

    if (actionType === "BREAK" || actionType === "RESUME") {
      if (!user.employeeId) {
        return NextResponse.json({ success: false, error: "Not associated with an employee profile" }, { status: 403 });
      }

      const { startOfDay, endOfDay, dateKey } = getISTDayRange();
      const openShift = await prisma.attendance.findFirst({
        where: {
          employeeId: user.employeeId,
          punchOut: null,
          OR: [{ dateKey }, { date: { gte: startOfDay, lte: endOfDay } }],
        },
        select: { id: true },
      });

      if (!openShift) {
        return NextResponse.json(
          { success: false, error: "No active open shift today. Please punch in first." },
          { status: 400 }
        );
      }

      const now = new Date();
      if (actionType === "BREAK") {
        const rawType = typeof body?.breakType === "string" ? body.breakType.trim() : "BREAK";
        const safeType = (ALLOWED_BREAK_TYPES as readonly string[]).includes(rawType) ? rawType : "BREAK";
        const notes = typeof body?.notes === "string" ? body.notes.slice(0, 300) : typeof body?.breakReason === "string" ? body.breakReason.slice(0, 300) : "Break";

        const evt = await prisma.$transaction(async (tx) => {
          await tx.employeeStatusEvent.updateMany({
            where: { employeeId: user.employeeId!, endedAt: null },
            data: { endedAt: now },
          });
          return tx.employeeStatusEvent.create({
            data: { employeeId: user.employeeId!, statusType: safeType, startedAt: now, notes },
          });
        });
        return NextResponse.json({ success: true, data: evt });
      }

      const taskNotes = typeof body?.task === "string" ? body.task.slice(0, 300) : "Resumed work sprint";
      const evt = await prisma.$transaction(async (tx) => {
        await tx.employeeStatusEvent.updateMany({
          where: { employeeId: user.employeeId!, endedAt: null },
          data: { endedAt: now },
        });
        return tx.employeeStatusEvent.create({
          data: { employeeId: user.employeeId!, statusType: "WORKING", startedAt: now, notes: taskNotes },
        });
      });
      return NextResponse.json({ success: true, data: evt });
    }

    return NextResponse.json({ success: false, error: `Unsupported actionType: ${String(actionType)}` }, { status: 400 });
  } catch (error) {
    if (error instanceof AttendanceServiceError) {
      return NextResponse.json(
        { success: false, error: error.message, details: error.details },
        { status: error.statusCode }
      );
    }
    console.error("[API /api/attendance POST Error]:", error);
    return NextResponse.json({ success: false, error: "Failed to record attendance action" }, { status: 500 });
  }
}
