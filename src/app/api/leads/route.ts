import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { leadSchema, parsePaginationParams } from "@/lib/validations";
import { notifyAdmins } from "@/lib/notifications";
import { logActivityEvent } from "@/lib/events";
import crypto from "crypto";

export async function GET(req: Request) {
  const authRes = await requireRole(["OWNER", "SALES"], "leads");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const { page, limit, skip, searchParams } = parsePaginationParams(req.url, 50, 100);
    const search = (searchParams.get("search") || "").trim();
    const stage = searchParams.get("stage");

    const where: any = {};
    if (authRes.activeRole === "SALES") {
      where.OR = [{ assignedSalespersonId: authRes.id }, { createdById: authRes.id }];
    }
    if (stage && stage !== "ALL") {
      where.status = stage;
    }
    if (search) {
      const searchCond = [
        { companyName: { contains: search } },
        { contactPerson: { contains: search } },
        { leadNumber: { contains: search } },
        { mobile: { contains: search } },
        { email: { contains: search } },
      ];
      if (where.OR) {
        where.AND = [{ OR: where.OR }, { OR: searchCond }];
        delete where.OR;
      } else {
        where.OR = searchCond;
      }
    }

    const [total, leads] = await Promise.all([
      prisma.lead.count({ where }),
      prisma.lead.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          assignedSalesperson: { select: { id: true, name: true } },
          createdBy: { select: { id: true, name: true } },
          followups: {
            include: { salesperson: { select: { name: true } } },
            orderBy: { scheduledAt: "desc" },
            take: 15,
          },
          activities: {
            orderBy: { createdAt: "desc" },
            take: 20,
          },
        },
      }),
    ]);

    const formatted = leads.map((l) => {
      const effectiveGstNo = l.description?.startsWith("GST: ")
        ? l.description.replace("GST: ", "")
        : l.description || undefined;
      const effectiveRemarks = l.remarks || "";

      const notes = l.activities
        .filter((a) => a.action === "LEAD_NOTE")
        .map((a) => {
          let text = "";
          let author = l.createdBy?.name || "Sales";
          try {
            const parsed = JSON.parse(a.detailsJson || "{}");
            text = parsed.text || "";
            author = parsed.author || author;
          } catch {
            text = a.detailsJson || "";
          }
          return {
            id: a.id,
            author,
            text,
            time: a.createdAt.toISOString(),
          };
        });

      return {
        id: l.id,
        leadNumber: l.leadNumber,
        clientName: l.companyName || l.contactPerson,
        contactPerson: l.contactPerson,
        email: l.email || "",
        phone: l.mobile,
        stage: l.status,
        leadValue: l.estimatedBudget || 0,
        expectedRevenue: l.expectedValue || 0,
        projectScope: l.interestedService,
        assignedSales: l.assignedSalesperson?.name || l.createdBy?.name || "Unassigned",
        gstNo: effectiveGstNo,
        remarks: effectiveRemarks,
        nextFollowupDate: l.nextFollowupAt ? l.nextFollowupAt.toISOString() : null,
        leadPriority: l.priority,
        notes,
        callHistory: l.followups.map((f) => ({
          id: f.id,
          caller: f.salesperson?.name || "Sales",
          notes: f.notes || "",
          date: f.scheduledAt.toISOString(),
          outcome: f.result || f.status,
          status: f.status,
          communicationType: f.communicationType,
        })),
        activityHistory: l.activities.map((a) => ({
          id: a.id,
          time: a.createdAt.toISOString(),
          text: a.action,
        })),
      };
    });

    return NextResponse.json({
      success: true,
      data: formatted,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (error) {
    console.error("GET /api/leads error:", error);
    return NextResponse.json({ success: false, error: "Failed to fetch leads" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const authRes = await requireRole(["OWNER", "SALES"], "leads");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const rawBody = await req.json().catch(() => null);
    const parsed = leadSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Validation failed" },
        { status: 400 }
      );
    }

    const validData = parsed.data;
    const year = new Date().getFullYear();
    const leadNumber = `LEAD-${year}-${Date.now().toString().slice(-5)}${crypto.randomInt(10, 99)}`;

    const newLead = await prisma.lead.create({
      data: {
        leadNumber,
        contactPerson: validData.contactPerson,
        companyName: validData.clientName,
        mobile: validData.phone,
        email: validData.email || null,
        interestedService: validData.projectScope,
        description: validData.gstNo ? `GST: ${validData.gstNo}` : null,
        estimatedBudget: validData.leadValue,
        expectedValue: validData.expectedRevenue,
        priority: validData.leadPriority,
        status: validData.stage,
        remarks: validData.remarks || null,
        nextFollowupAt: validData.nextFollowupAt ?? null,
        assignedSalespersonId: authRes.id,
        createdById: authRes.id,
        activities: {
          create: {
            actorId: authRes.id,
            action: "LEAD_CREATED",
            detailsJson: JSON.stringify({
              leadNumber,
              companyName: validData.clientName,
              author: authRes.name,
            }),
          },
        },
      },
      include: { activities: true },
    });

    await logActivityEvent({
      eventType: "LEAD_CREATED",
      actorId: authRes.id,
      entityType: "LEAD",
      entityId: newLead.id,
      metadata: { leadNumber: newLead.leadNumber, companyName: newLead.companyName },
    });

    notifyAdmins({
      title: `New Lead: ${newLead.companyName || newLead.contactPerson}`,
      message: `${validData.contactPerson} - ${validData.projectScope} (Est: ₹${validData.leadValue.toLocaleString("en-IN")}).`,
      linkUrl: "/leads",
      type: "LEAD_CREATED",
      urgency: validData.leadPriority === "HOT" || validData.leadPriority === "HIGH" ? "HIGH" : "MEDIUM",
      metadata: { leadId: newLead.id, leadNumber: newLead.leadNumber },
    }).catch(() => {});

    return NextResponse.json(
      {
        success: true,
        data: {
          id: newLead.id,
          leadNumber: newLead.leadNumber,
          clientName: newLead.companyName,
          contactPerson: newLead.contactPerson,
          email: newLead.email || "",
          phone: newLead.mobile,
          stage: newLead.status,
          leadValue: newLead.estimatedBudget,
          expectedRevenue: newLead.expectedValue,
          projectScope: newLead.interestedService,
          assignedSales: authRes.name,
          gstNo: validData.gstNo || undefined,
          remarks: newLead.remarks || "",
          nextFollowupDate: newLead.nextFollowupAt ? newLead.nextFollowupAt.toISOString() : null,
          leadPriority: newLead.priority,
          notes: [],
          callHistory: [],
          activityHistory: newLead.activities.map((a) => ({
            id: a.id,
            time: a.createdAt.toISOString(),
            text: a.action,
          })),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/leads error:", error);
    return NextResponse.json({ success: false, error: "Failed to create lead" }, { status: 500 });
  }
}
