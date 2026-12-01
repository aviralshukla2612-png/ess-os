import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import {
  AttendanceService,
  AttendanceServiceError,
  hasAdminAttendanceAccess,
} from "@/lib/attendance/attendanceService";
import { generateAttendancePdf } from "@/lib/attendance/pdfReportGenerator";
import { AttendanceQuerySchema } from "@/lib/attendance/types";
import { getISTDateString } from "@/lib/attendance/dateUtils";

const MAX_PDF_ROWS = 200;

async function handlePdfGeneration(
  req: NextRequest,
  paramsObj: Record<string, string | undefined>
) {
  const authResult = await requireAuth();
  if (authResult instanceof NextResponse) return authResult;

  if (authResult.activeRole === "CLIENT") {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  try {
    const isAdmin = hasAdminAttendanceAccess(authResult);

    const parsed = AttendanceQuerySchema.safeParse({
      startDate: paramsObj.startDate || undefined,
      endDate: paramsObj.endDate || undefined,
      employeeId: paramsObj.employeeId || undefined,
      departmentId: isAdmin ? paramsObj.departmentId || undefined : undefined,
      page: 1,
      limit: 100,
      sortBy: "date",
      sortOrder: "desc",
    });

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Invalid PDF query parameters", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const page1 = await AttendanceService.listAttendance(parsed.data, authResult);
    let allRecords = [...page1.data];

    // Fetch page 2 cleanly if total > 100 (up to MAX_PDF_ROWS = 200) so table and totals always match!
    if (page1.pagination.total > 100 && allRecords.length < MAX_PDF_ROWS) {
      const page2 = await AttendanceService.listAttendance({ ...parsed.data, page: 2, limit: 100 }, authResult);
      allRecords = allRecords.concat(page2.data).slice(0, MAX_PDF_ROWS);
    }

    const totalMinutes = allRecords.reduce((sum, r) => sum + (r.totalMinutes || 0), 0);
    const totalHours = Math.round((totalMinutes / 60) * 10) / 10;
    const totalLate = allRecords.filter((r) => r.isLate).length;

    const scopeLabel = !isAdmin
      ? authResult.name
      : parsed.data.departmentId
        ? parsed.data.departmentId
        : "All Company";

    const title = !isAdmin
      ? `Personal Attendance Report — ${authResult.name}`
      : parsed.data.departmentId
        ? `${parsed.data.departmentId} Department Attendance Report`
        : "Organization Attendance & Work Hours Report";

    const dateRange =
      parsed.data.startDate && parsed.data.endDate
        ? `${parsed.data.startDate} to ${parsed.data.endDate}`
        : parsed.data.startDate
          ? `From ${parsed.data.startDate}`
          : parsed.data.endDate
            ? `Up to ${parsed.data.endDate}`
            : `As of ${getISTDateString()}`;

    const truncatedNote =
      page1.pagination.total > allRecords.length
        ? `Showing most recent ${allRecords.length} of ${page1.pagination.total} matching records. Summary KPIs reflect the ${allRecords.length} displayed records.`
        : undefined;

    const pdfBuffer = await generateAttendancePdf({
      title,
      generatedBy: authResult.name,
      dateRange,
      truncatedNote,
      summary: {
        totalRecords: allRecords.length,
        totalHours,
        totalLate,
        department: scopeLabel,
      },
      records: allRecords.map((r) => ({
        employeeName: r.employeeName,
        employeeCode: r.employeeCode,
        department: r.department,
        date: r.date,
        punchIn: r.punchIn || "--:--",
        punchOut: r.punchOut || "--:--",
        status: r.status,
        workHours: r.workHours,
      })),
    });

    const filename = `ESS_Attendance_Report_${getISTDateString()}.pdf`;

    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof AttendanceServiceError) {
      return NextResponse.json({ success: false, error: error.message }, { status: error.statusCode });
    }
    console.error("[API /api/attendance/reports/pdf Error]:", error);
    return NextResponse.json({ success: false, error: "Failed to generate PDF report" }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  return handlePdfGeneration(req, {
    startDate: searchParams.get("startDate") || undefined,
    endDate: searchParams.get("endDate") || undefined,
    employeeId: searchParams.get("employeeId") || undefined,
    departmentId: searchParams.get("departmentId") || undefined,
  });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  return handlePdfGeneration(req, {
    startDate: typeof body?.startDate === "string" ? body.startDate : undefined,
    endDate: typeof body?.endDate === "string" ? body.endDate : undefined,
    employeeId: typeof body?.employeeId === "string" ? body.employeeId : undefined,
    departmentId: typeof body?.departmentId === "string" ? body.departmentId : undefined,
  });
}
