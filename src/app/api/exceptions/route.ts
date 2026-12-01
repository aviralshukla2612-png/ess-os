import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole, hasSubAdminModule } from "@/lib/auth";

export async function GET() {
  const authResult = await requireRole(["OWNER", "SALES"], "overview");
  if (authResult instanceof NextResponse) return authResult;

  try {
    const exceptions: any[] = [];
    const now = new Date();

    // 1. Overdue Invoices (only for Owner or Sub-Admin with finance/overview)
    const canViewFinance =
      authResult.activeRole === "OWNER" ||
      hasSubAdminModule(authResult, "finance") ||
      hasSubAdminModule(authResult, "overview");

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
        take: 25,
      });

      invoices.forEach((inv) => {
        const daysOverdue = Math.max(
          0,
          Math.floor((now.getTime() - new Date(inv.dueDate).getTime()) / (1000 * 60 * 60 * 24))
        );
        exceptions.push({
          id: `EXC-INV-${inv.id}`,
          severity: "HIGH",
          title: `₹${(inv.grandTotal || inv.totalAmount).toLocaleString("en-IN")} Payment Overdue (${inv.invoiceNumber})`,
          description: `${inv.client.companyName} invoice is overdue by ${daysOverdue} day(s).`,
          project: inv.project.name,
          actionText: "Review Finance",
          actionHref: "/finance?status=OVERDUE",
          badgeColor:
            "bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-500/20",
          time: `${daysOverdue} days overdue`,
          interactive: false,
        });
      });
    }

    // 2. Urgent Active Projects
    const projects = await prisma.project.findMany({
      where: {
        priority: "URGENT",
        status: "IN_PROGRESS",
      },
      include: { client: { select: { companyName: true } } },
      orderBy: { targetDeadline: "asc" },
      take: 25,
    });

    projects.forEach((prj) => {
      exceptions.push({
        id: `EXC-PRJ-${prj.id}`,
        severity: "CRITICAL",
        title: `Project ${prj.name}: High Risk / Urgent`,
        description: `Marked URGENT for ${prj.client.companyName} and requires immediate attention.`,
        project: prj.name,
        actionText: "Inspect Project Workspace",
        actionHref: `/projects/${prj.id}`,
        badgeColor:
          "bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-500/20",
        time: "Action Required",
        interactive: false,
      });
    });

    return NextResponse.json({ success: true, data: exceptions });
  } catch (error) {
    console.error("GET /api/exceptions error:", error);
    return NextResponse.json({ success: false, error: "Failed to fetch exceptions" }, { status: 500 });
  }
}
