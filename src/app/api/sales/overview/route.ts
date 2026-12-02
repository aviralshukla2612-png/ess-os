import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { LEAD_STAGES, STAGE_WEIGHTS, normalizeLeadStage } from "@/lib/validations";
import { getISTDayRange } from "@/lib/attendance/dateUtils";

const STALE_DAYS_THRESHOLD = 5;

function getISTMonthStart(): Date {
  const istNow = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const [year, month] = istNow.split("-");
  return new Date(`${year}-${month}-01T00:00:00.000+05:30`);
}

export async function GET() {
  const authRes = await requireRole(["OWNER", "SALES"], "leads");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const isManagerView = authRes.activeRole !== "SALES";
    const now = new Date();
    const { startOfDay: todayStart, endOfDay: todayEnd } = getISTDayRange();
    const monthStart = getISTMonthStart();
    const staleCutoff = new Date(now.getTime() - STALE_DAYS_THRESHOLD * 86_400_000);

    const leadWhere: any = isManagerView
      ? {}
      : { OR: [{ assignedSalespersonId: authRes.id }, { createdById: authRes.id }] };

    const followupWhere: any = isManagerView
      ? { status: "PENDING" }
      : {
          status: "PENDING",
          OR: [
            { salespersonId: authRes.id },
            { lead: { assignedSalespersonId: authRes.id } },
            { lead: { createdById: authRes.id } },
          ],
        };

    const [leads, pendingFollowups, assignableReps] = await Promise.all([
      prisma.lead.findMany({
        where: leadWhere,
        select: {
          id: true,
          leadNumber: true,
          companyName: true,
          contactPerson: true,
          mobile: true,
          whatsapp: true,
          source: true,
          status: true,
          priority: true,
          estimatedBudget: true,
          expectedValue: true,
          lostReason: true,
          convertedClientId: true,
          nextFollowupAt: true,
          assignedSalespersonId: true,
          createdAt: true,
          updatedAt: true,
          assignedSalesperson: { select: { id: true, name: true, designation: true } },
          createdBy: { select: { id: true, name: true } },
        },
      }),
      prisma.leadFollowup.findMany({
        where: followupWhere,
        orderBy: { scheduledAt: "asc" },
        include: {
          lead: {
            select: {
              id: true,
              leadNumber: true,
              companyName: true,
              contactPerson: true,
              mobile: true,
              whatsapp: true,
              status: true,
              priority: true,
              estimatedBudget: true,
            },
          },
          salesperson: { select: { id: true, name: true } },
        },
      }),
      isManagerView
        ? prisma.user.findMany({
            where: {
              isActive: true,
              activeRole: { in: ["OWNER", "SALES", "SUB_ADMIN"] },
            },
            select: { id: true, name: true, designation: true, activeRole: true },
            orderBy: { name: "asc" },
          })
        : Promise.resolve([]),
    ]);

    let pipelineValue = 0;
    let weightedForecast = 0;
    let activeDealsCount = 0;
    let hotDealsCount = 0;
    let wonThisMonthValue = 0;
    let wonThisMonthCount = 0;
    let totalWonCount = 0;
    let totalLostCount = 0;
    let cycleDaysSum = 0;

    const funnelMap = new Map<string, { stage: string; count: number; value: number; weightedValue: number }>();
    for (const st of LEAD_STAGES) {
      funnelMap.set(st, { stage: st, count: 0, value: 0, weightedValue: 0 });
    }

    const sourceMap = new Map<
      string,
      { source: string; total: number; won: number; pipelineValue: number; wonValue: number }
    >();
    const lostReasonMap = new Map<string, { reason: string; count: number; value: number }>();

    const staleLeads: Array<{
      id: string;
      leadNumber: string;
      clientName: string;
      contactPerson: string;
      stage: string;
      priority: string;
      leadValue: number;
      daysIdle: number;
      assignedSales: string;
    }> = [];

    const repMap = new Map<
      string,
      {
        id: string;
        name: string;
        designation: string;
        activeDeals: number;
        pipelineValue: number;
        weightedForecast: number;
        wonThisMonthCount: number;
        wonThisMonthValue: number;
        totalWon: number;
        totalLost: number;
        overdueFollowups: number;
      }
    >();

    for (const l of leads) {
      const value = Number(l.expectedValue || l.estimatedBudget || 0);
      const stage = normalizeLeadStage(l.status);
      const weight = STAGE_WEIGHTS[stage] ?? 0.1;
      const isActive = stage !== "WON" && stage !== "LOST";
      const src = (l.source || "OTHER").toUpperCase();

      const fEntry = funnelMap.get(stage)!;
      fEntry.count += 1;
      fEntry.value += value;
      fEntry.weightedValue += Math.round(value * weight);

      if (!sourceMap.has(src)) {
        sourceMap.set(src, { source: src, total: 0, won: 0, pipelineValue: 0, wonValue: 0 });
      }
      const sEntry = sourceMap.get(src)!;
      sEntry.total += 1;

      if (isActive) {
        activeDealsCount += 1;
        pipelineValue += value;
        weightedForecast += Math.round(value * weight);
        sEntry.pipelineValue += value;
        if (l.priority === "HOT" || l.priority === "HIGH") hotDealsCount += 1;

        const hasFutureFollowup = l.nextFollowupAt && l.nextFollowupAt > now;
        if (l.updatedAt < staleCutoff && !hasFutureFollowup) {
          const daysIdle = Math.max(
            STALE_DAYS_THRESHOLD,
            Math.floor((now.getTime() - l.updatedAt.getTime()) / 86_400_000)
          );
          staleLeads.push({
            id: l.id,
            leadNumber: l.leadNumber,
            clientName: l.companyName || l.contactPerson,
            contactPerson: l.contactPerson,
            stage,
            priority: l.priority,
            leadValue: value,
            daysIdle,
            assignedSales: l.assignedSalesperson?.name || l.createdBy?.name || "Unassigned",
          });
        }
      } else if (stage === "WON") {
        totalWonCount += 1;
        sEntry.won += 1;
        sEntry.wonValue += value;
        cycleDaysSum += Math.max(
          0,
          (l.updatedAt.getTime() - l.createdAt.getTime()) / 86_400_000
        );
        if (l.updatedAt >= monthStart) {
          wonThisMonthCount += 1;
          wonThisMonthValue += value;
        }
      } else if (stage === "LOST") {
        totalLostCount += 1;
        const reason = (l.lostReason || "Unspecified").trim() || "Unspecified";
        const rEntry = lostReasonMap.get(reason) || { reason, count: 0, value: 0 };
        rEntry.count += 1;
        rEntry.value += value;
        lostReasonMap.set(reason, rEntry);
      }

      if (isManagerView) {
        const repId = l.assignedSalesperson?.id || l.createdBy?.id || "unassigned";
        const repName = l.assignedSalesperson?.name || l.createdBy?.name || "Unassigned";
        const repDesig = l.assignedSalesperson?.designation || "Sales";
        if (!repMap.has(repId)) {
          repMap.set(repId, {
            id: repId,
            name: repName,
            designation: repDesig,
            activeDeals: 0,
            pipelineValue: 0,
            weightedForecast: 0,
            wonThisMonthCount: 0,
            wonThisMonthValue: 0,
            totalWon: 0,
            totalLost: 0,
            overdueFollowups: 0,
          });
        }
        const rep = repMap.get(repId)!;
        if (isActive) {
          rep.activeDeals += 1;
          rep.pipelineValue += value;
          rep.weightedForecast += Math.round(value * weight);
        } else if (stage === "WON") {
          rep.totalWon += 1;
          if (l.updatedAt >= monthStart) {
            rep.wonThisMonthCount += 1;
            rep.wonThisMonthValue += value;
          }
        } else if (stage === "LOST") {
          rep.totalLost += 1;
        }
      }
    }

    let overdueFollowupsCount = 0;
    let todayFollowupsCount = 0;
    const priorityQueue: Array<{
      id: string;
      leadId: string;
      leadNumber: string;
      clientName: string;
      contactPerson: string;
      phone: string;
      whatsapp: string | null;
      leadStage: string;
      communicationType: string;
      notes: string;
      scheduledAt: string;
      status: "OVERDUE" | "TODAY" | "UPCOMING";
      salespersonName: string;
    }> = [];

    for (const f of pendingFollowups) {
      const sched = new Date(f.scheduledAt);
      const isOverdue = sched < now;
      const isToday = !isOverdue && sched >= todayStart && sched <= todayEnd;

      if (isOverdue) {
        overdueFollowupsCount += 1;
        if (isManagerView) {
          const rep = repMap.get(f.salespersonId);
          if (rep) rep.overdueFollowups += 1;
        }
      } else if (isToday) {
        todayFollowupsCount += 1;
      }

      if ((isOverdue || isToday || priorityQueue.length < 6) && priorityQueue.length < 8) {
        priorityQueue.push({
          id: f.id,
          leadId: f.leadId,
          leadNumber: f.lead.leadNumber,
          clientName: f.lead.companyName || f.lead.contactPerson,
          contactPerson: f.lead.contactPerson,
          phone: f.lead.mobile,
          whatsapp: f.lead.whatsapp,
          leadStage: f.lead.status,
          communicationType: f.communicationType,
          notes: f.notes || "",
          scheduledAt: sched.toISOString(),
          status: isOverdue ? "OVERDUE" : isToday ? "TODAY" : "UPCOMING",
          salespersonName: f.salesperson?.name || "Sales",
        });
      }
    }

    const closedTotal = totalWonCount + totalLostCount;
    const winRate = closedTotal > 0 ? Math.round((totalWonCount / closedTotal) * 100) : 0;
    const avgDealCycleDays = totalWonCount > 0 ? Math.round(cycleDaysSum / totalWonCount) : 0;

    staleLeads.sort((a, b) => b.daysIdle - a.daysIdle);

    const sourceBreakdown = Array.from(sourceMap.values())
      .map((s) => ({
        ...s,
        winRate: s.total > 0 ? Math.round((s.won / s.total) * 100) : 0,
      }))
      .sort((a, b) => b.total - a.total);

    const lostReasonsBreakdown = Array.from(lostReasonMap.values()).sort(
      (a, b) => b.count - a.count
    );

    // Strictly return teamLeaderboard ONLY for OWNER and authorized SUB_ADMIN (private per rep for SALES)
    const teamLeaderboard = isManagerView
      ? Array.from(repMap.values())
          .map((r) => ({
            ...r,
            winRate:
              r.totalWon + r.totalLost > 0
                ? Math.round((r.totalWon / (r.totalWon + r.totalLost)) * 100)
                : 0,
          }))
          .sort((a, b) => b.wonThisMonthValue - a.wonThisMonthValue || b.pipelineValue - a.pipelineValue)
      : null;

    return NextResponse.json({
      success: true,
      data: {
        scope: isManagerView ? "COMPANY" : "PERSONAL",
        kpis: {
          pipelineValue,
          weightedForecast,
          activeDealsCount,
          hotDealsCount,
          overdueFollowupsCount,
          todayFollowupsCount,
          wonThisMonthValue,
          wonThisMonthCount,
          winRate,
          avgDealCycleDays,
          staleDealsCount: staleLeads.length,
        },
        funnel: Array.from(funnelMap.values()),
        sourceBreakdown,
        lostReasonsBreakdown,
        priorityQueue,
        staleLeads: staleLeads.slice(0, 8),
        teamLeaderboard,
        assignableReps: isManagerView ? assignableReps : [],
      },
    });
  } catch (error) {
    console.error("GET /api/sales/overview error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to compute sales overview" },
      { status: 500 }
    );
  }
}
