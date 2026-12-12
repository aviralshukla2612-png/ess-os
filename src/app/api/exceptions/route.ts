import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole, hasSubAdminModule } from "@/lib/auth";
import { formatDateIST, formatTimeIST } from "@/lib/attendance/dateUtils";

export async function GET() {
  // Restricted strictly to Owner and Operations Sub-Admins (never SALES)
  const authResult = await requireRole(["OWNER"], "overview");
  if (authResult instanceof NextResponse) return authResult;

  try {
    const exceptions: any[] = [];
    const now = new Date();
    const in15Days = new Date(now.getTime() + 15 * 86_400_000);

    const canViewFinance =
      authResult.activeRole === "OWNER" ||
      hasSubAdminModule(authResult, "finance") ||
      hasSubAdminModule(authResult, "overview");
    const canViewAttendance =
      authResult.activeRole === "OWNER" ||
      hasSubAdminModule(authResult, "attendance") ||
      hasSubAdminModule(authResult, "attendance-requests") ||
      hasSubAdminModule(authResult, "overview");
    const canViewKyc =
      authResult.activeRole === "OWNER" ||
      hasSubAdminModule(authResult, "kyc") ||
      hasSubAdminModule(authResult, "overview");

    // 1. Overdue Invoices
    if (canViewFinance) {
      const invoices = await prisma.invoice.findMany({
        where: {
          OR: [{ status: "OVERDUE" }, { status: "UNPAID", dueDate: { lt: now } }],
        },
        include: {
          client: { select: { companyName: true } },
          project: { select: { name: true } },
        },
        orderBy: { dueDate: "asc" },
        take: 15,
      });

      invoices.forEach((inv) => {
        const daysOverdue = Math.max(
          0,
          Math.floor((now.getTime() - new Date(inv.dueDate).getTime()) / (1000 * 60 * 60 * 24))
        );
        const remaining = Math.max(0, (inv.grandTotal || inv.totalAmount) - (inv.paidAmount || 0));
        exceptions.push({
          id: `EXC-INV-${inv.id}`,
          category: "FINANCE",
          severity: "HIGH",
          title: `₹${remaining.toLocaleString("en-IN")} Payment Overdue (${inv.invoiceNumber})`,
          description: `${inv.client.companyName} invoice is overdue by ${daysOverdue} day(s).`,
          project: inv.project.name,
          actionText: "Review Finance",
          actionHref: "/finance?status=OVERDUE",
          badgeColor:
            "bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-500/20",
          time: `${daysOverdue}d overdue`,
          interactive: false,
        });
      });
    }

    // 2. Pending Early Punch-Out Requests & Pending Leave Requests
    if (canViewAttendance) {
      const [pendingEarlyOuts, pendingLeaves] = await Promise.all([
        prisma.attendance.findMany({
          where: { punchOutRequestStatus: "PENDING", punchOut: null },
          include: { employee: { include: { user: { select: { name: true } } } } },
          orderBy: { punchOutRequestedAt: "desc" },
          take: 10,
        }),
        prisma.leaveRequest.findMany({
          where: { status: "PENDING" },
          include: { employee: { include: { user: { select: { name: true } } } } },
          orderBy: { createdAt: "desc" },
          take: 10,
        }),
      ]);

      pendingEarlyOuts.forEach((att) => {
        exceptions.push({
          id: `EXC-PO-${att.id}`,
          category: "APPROVALS",
          actionType: "PUNCH_OUT_APPROVAL",
          entityId: att.id,
          employeeId: att.employeeId,
          severity: "HIGH",
          title: `Early Punch-Out Pending: ${att.employee?.user?.name || "Employee"}`,
          description: att.punchOutReason || "Awaiting manager review (shift clock paused).",
          project: "Attendance",
          actionText: "Review Request",
          actionHref: "/attendance-requests",
          badgeColor:
            "bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/20",
          time: att.punchOutRequestedAt
            ? `Requested ${formatTimeIST(att.punchOutRequestedAt)} IST`
            : "Pending Review",
          interactive: true,
        });
      });

      pendingLeaves.slice(0, 5).forEach((lv) => {
        exceptions.push({
          id: `EXC-LEAVE-${lv.id}`,
          category: "APPROVALS",
          actionType: "LEAVE_APPROVAL",
          entityId: lv.id,
          employeeId: lv.employeeId,
          severity: "MEDIUM",
          title: `Leave Request: ${lv.employee?.user?.name || "Team Member"} (${lv.leaveType})`,
          description: `${formatDateIST(lv.startDate)} – ${formatDateIST(lv.endDate)} (${lv.days}d) · ${lv.reason}`,
          project: "Workforce",
          actionText: "Review Leaves",
          actionHref: "/leave-requests",
          badgeColor:
            "bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-500/20",
          time: `${lv.days} day${lv.days === 1 ? "" : "s"}`,
          interactive: true,
        });
      });
    }

    // 3. Pending KYC Submissions
    if (canViewKyc) {
      const pendingKycs = await prisma.employeeKyc.count({ where: { status: "PENDING" } });
      if (pendingKycs > 0) {
        exceptions.push({
          id: "EXC-KYC-SUMMARY",
          category: "APPROVALS",
          severity: "MEDIUM",
          title: `${pendingKycs} Employee KYC Submission${pendingKycs === 1 ? "" : "s"} Awaiting Verification`,
          description: "Review submitted identity & banking documents to complete onboarding.",
          project: "Compliance",
          actionText: "Review KYC",
          actionHref: "/admin/kyc",
          badgeColor:
            "bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/20",
          time: "Needs Verification",
          interactive: false,
        });
      }
    }

    // 4. Expiring / Expired Client Websites (<= 15 days)
    const expiringSites = await prisma.clientWebsite.findMany({
      where: { serverDate: { lte: in15Days } },
      orderBy: { serverDate: "asc" },
      take: 10,
    });
    expiringSites.forEach((site) => {
      const daysLeft = site.serverDate
        ? Math.ceil((new Date(site.serverDate).getTime() - now.getTime()) / 86_400_000)
        : 0;
      exceptions.push({
        id: `EXC-WEB-${site.id}`,
        category: "WEBSITES",
        actionType: "WEBSITE_RENEW",
        entityId: site.id,
        metadata: {
          serverDate: site.serverDate ? new Date(site.serverDate).toISOString() : null,
          serverPrice: site.serverPrice,
          clientName: site.clientName,
        },
        severity: daysLeft <= 0 ? "CRITICAL" : "HIGH",
        title: `Server Renewal ${daysLeft <= 0 ? "Expired" : "Due Soon"}: ${site.clientName}`,
        description: `${site.websiteLink || "Hosted website"} • Renewal ₹${(site.serverPrice || 0).toLocaleString("en-IN")}`,
        project: "Client Websites",
        actionText: "Manage Renewal",
        actionHref: "/client-websites",
        badgeColor:
          daysLeft <= 0
            ? "bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-500/20"
            : "bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/20",
        time: daysLeft <= 0 ? `${Math.abs(daysLeft)}d expired` : `${daysLeft}d left`,
        interactive: true,
      });
    });

    // 5. Urgent / Past-Deadline Projects & Client-Submitted Change Requests needing estimation
    const [projects, pendingCRs] = await Promise.all([
      prisma.project.findMany({
        where: {
          status: { notIn: ["COMPLETED", "CANCELLED"] },
          OR: [{ priority: "URGENT" }, { targetDeadline: { lt: now } }],
        },
        include: { client: { select: { companyName: true } } },
        orderBy: { targetDeadline: "asc" },
        take: 10,
      }),
      prisma.changeRequest.findMany({
        where: { status: "PENDING_ESTIMATE" },
        include: { project: { select: { id: true, name: true } } },
        orderBy: { createdAt: "desc" },
        take: 10,
      }),
    ]);

    pendingCRs.forEach((cr) => {
      exceptions.push({
        id: `EXC-CR-${cr.id}`,
        category: "PROJECTS",
        severity: "HIGH",
        title: `Client Change Request (${cr.requestNumber}) Needs Estimate`,
        description: `${cr.requestedBy}: ${cr.requestedChange.slice(0, 100)}`,
        project: cr.project.name,
        actionText: "Scope & Estimate",
        actionHref: `/projects/${cr.project.id}`,
        badgeColor:
          "bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-500/20",
        time: "Client Request",
        interactive: false,
      });
    });

    projects.forEach((prj) => {
      const isPastDue = prj.targetDeadline && new Date(prj.targetDeadline) < now;
      exceptions.push({
        id: `EXC-PRJ-${prj.id}`,
        category: "PROJECTS",
        severity: "CRITICAL",
        title: `Project ${prj.name}: ${isPastDue ? "Past Target Deadline" : "Urgent Priority"}`,
        description: `${prj.client.companyName} • Status: ${prj.status.replace(/_/g, " ")}`,
        project: prj.name,
        actionText: "Inspect Project",
        actionHref: `/projects/${prj.id}`,
        badgeColor:
          "bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-500/20",
        time: isPastDue ? "Past Due" : "Urgent",
        interactive: false,
      });
    });

    return NextResponse.json({ success: true, data: exceptions });
  } catch (error) {
    console.error("GET /api/exceptions error:", error);
    return NextResponse.json({ success: false, error: "Failed to fetch exceptions" }, { status: 500 });
  }
}
