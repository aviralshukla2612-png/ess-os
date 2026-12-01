import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { enforceRateLimit, RATE_LIMIT_TIERS } from "@/lib/rateLimit";
import { getISTDayRange } from "@/lib/attendance/dateUtils";
import { z } from "zod";

const aiQuerySchema = z.object({
  prompt: z.string().trim().min(1).max(500).optional(),
  query: z.string().trim().min(1).max(500).optional(),
});

export async function POST(req: Request) {
  const authRes = await requireRole(["OWNER"], "overview");
  if (authRes instanceof NextResponse) return authRes;

  const rateLimited = enforceRateLimit(req, RATE_LIMIT_TIERS.AI, authRes.id);
  if (rateLimited) return rateLimited;

  try {
    const rawBody = await req.json().catch(() => null);
    const parsed = aiQuerySchema.safeParse(rawBody);
    const rawText = parsed.success ? parsed.data.prompt || parsed.data.query || "" : "";

    if (!rawText) {
      return NextResponse.json({ success: false, error: "Prompt is required" }, { status: 400 });
    }

    const q = rawText.toLowerCase();
    const now = new Date();
    const { startOfDay, endOfDay } = getISTDayRange();

    const [
      activeEmployees,
      todayAttendance,
      overdueInvoices,
      activeProjects,
      openLeads,
      pendingLeaves,
      pendingPunchOuts,
    ] = await Promise.all([
      prisma.employee.count({ where: { status: "ACTIVE", user: { isActive: true } } }),
      prisma.attendance.count({ where: { date: { gte: startOfDay, lte: endOfDay } } }),
      prisma.invoice.findMany({
        where: { OR: [{ status: "OVERDUE" }, { status: "UNPAID", dueDate: { lt: now } }] },
        select: { invoiceNumber: true, grandTotal: true, client: { select: { companyName: true } } },
        take: 10,
      }),
      prisma.project.findMany({
        where: { status: { in: ["IN_PROGRESS", "PLANNING"] } },
        select: { name: true, progressPercentage: true, priority: true },
        orderBy: { updatedAt: "desc" },
        take: 10,
      }),
      prisma.lead.aggregate({
        where: { status: { notIn: ["WON", "LOST"] } },
        _count: { id: true },
        _sum: { expectedValue: true },
      }),
      prisma.leaveRequest.count({ where: { status: "PENDING" } }),
      prisma.attendance.count({ where: { punchOutRequestStatus: "PENDING" } }),
    ]);

    const overdueSum = overdueInvoices.reduce((s, i) => s + (i.grandTotal || 0), 0);
    const pipelineVal = openLeads._sum.expectedValue || 0;
    let reply = "";

    if (q.includes("overdue") || q.includes("payment") || q.includes("invoice") || q.includes("finance")) {
      if (overdueInvoices.length === 0) {
        reply = "All invoices are currently up to date — zero overdue payments recorded.";
      } else {
        const list = overdueInvoices
          .slice(0, 5)
          .map((i) => `• ${i.invoiceNumber} (${i.client.companyName}): ₹${i.grandTotal.toLocaleString("en-IN")}`)
          .join("\n");
        reply = `**Finance Pulse (${overdueInvoices.length} Overdue | Total: ₹${overdueSum.toLocaleString("en-IN")}):**\n${list}`;
      }
    } else if (q.includes("attendance") || q.includes("team") || q.includes("present") || q.includes("leave")) {
      reply = `**Live Workforce Pulse:**\n• Checked in today (IST): **${todayAttendance} / ${activeEmployees}** active employees.\n• Pending leave approvals: **${pendingLeaves}**\n• Pending early punch-out requests: **${pendingPunchOuts}**`;
    } else if (q.includes("lead") || q.includes("sales") || q.includes("pipeline")) {
      reply = `**Sales Pipeline Summary:**\n• Active open leads: **${openLeads._count.id}**\n• Expected pipeline value: **₹${pipelineVal.toLocaleString("en-IN")}**`;
    } else if (q.includes("project") || q.includes("progress")) {
      const list =
        activeProjects.length > 0
          ? activeProjects
              .slice(0, 5)
              .map((p) => `• **${p.name}** (${p.priority}): ${Math.round(p.progressPercentage)}% complete`)
              .join("\n")
          : "No active projects found.";
      reply = `**Active Projects (${activeProjects.length}):**\n${list}`;
    } else {
      reply = `**ESS OS Live Executive Summary:**\n• **Workforce:** ${todayAttendance}/${activeEmployees} active staff punched in today.\n• **Projects:** ${activeProjects.length} active projects in delivery.\n• **Sales Pipeline:** ${openLeads._count.id} open leads worth ₹${pipelineVal.toLocaleString("en-IN")}.\n• **Finance:** ${overdueInvoices.length} overdue invoice(s) totaling ₹${overdueSum.toLocaleString("en-IN")}.\n• **Approvals Queue:** ${pendingLeaves} leave request(s), ${pendingPunchOuts} early punch-out request(s).`;
    }

    return NextResponse.json({
      success: true,
      data: {
        reply,
        timestamp: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error("POST /api/ai/query error:", error);
    return NextResponse.json({ success: false, error: "AI query failed" }, { status: 500 });
  }
}
