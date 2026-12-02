import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import {
  leadSchema,
  parsePaginationParams,
  normalizeLeadStage,
  getStageQueryValues,
} from "@/lib/validations";
import { notifyAdmins, createAndSendNotification } from "@/lib/notifications";
import { logActivityEvent } from "@/lib/events";
import crypto from "crypto";

const ALLOWED_SORT_FIELDS: Record<string, string> = {
  createdAt: "createdAt",
  updatedAt: "updatedAt",
  leadValue: "estimatedBudget",
  estimatedBudget: "estimatedBudget",
  nextFollowupAt: "nextFollowupAt",
};

function normalizeLast10(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

export async function GET(req: Request) {
  const authRes = await requireRole(["OWNER", "SALES"], "leads");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const isManager = authRes.activeRole !== "SALES";
    const { page, limit, skip, searchParams } = parsePaginationParams(req.url, 50, 100);
    const search = (searchParams.get("search") || "").trim();
    const stage = searchParams.get("stage");
    const priority = searchParams.get("priority");
    const source = searchParams.get("source");
    const assigneeId = isManager ? searchParams.get("assigneeId") : null;
    const staleOnly = searchParams.get("staleOnly") === "true";
    const sortParam = searchParams.get("sort") || "createdAt";
    const orderParam = searchParams.get("order") === "asc" ? "asc" : "desc";
    const sortField = ALLOWED_SORT_FIELDS[sortParam] || "createdAt";

    const andConditions: any[] = [];
    if (!isManager) {
      andConditions.push({
        OR: [{ assignedSalespersonId: authRes.id }, { createdById: authRes.id }],
      });
    }
    if (stage && stage !== "ALL") {
      andConditions.push({ status: { in: getStageQueryValues(stage) } });
    }
    if (priority && priority !== "ALL") {
      andConditions.push({ priority });
    }
    if (source && source !== "ALL") {
      andConditions.push({ source });
    }
    if (assigneeId && assigneeId !== "ALL") {
      andConditions.push({ assignedSalespersonId: assigneeId });
    }
    if (staleOnly) {
      const fiveDaysAgo = new Date(Date.now() - 5 * 86_400_000);
      andConditions.push({ status: { notIn: ["WON", "LOST"] } });
      andConditions.push({ updatedAt: { lt: fiveDaysAgo } });
    }
    if (search) {
      andConditions.push({
        OR: [
          { companyName: { contains: search } },
          { contactPerson: { contains: search } },
          { leadNumber: { contains: search } },
          { mobile: { contains: search } },
          { email: { contains: search } },
          { interestedService: { contains: search } },
        ],
      });
    }

    const where = andConditions.length > 0 ? { AND: andConditions } : {};

    const [total, leads, salesReps] = await Promise.all([
      prisma.lead.count({ where }),
      prisma.lead.findMany({
        where,
        skip,
        take: limit,
        orderBy: { [sortField]: orderParam },
        include: {
          assignedSalesperson: { select: { id: true, name: true } },
          createdBy: { select: { id: true, name: true } },
          _count: { select: { quotes: true } },
          followups: {
            include: { salesperson: { select: { name: true } } },
            orderBy: { scheduledAt: "desc" },
            take: 10,
          },
          activities: {
            orderBy: { createdAt: "desc" },
            take: 15,
          },
        },
      }),
      isManager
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

    const nowMs = Date.now();
    const formatted = leads.map((l) => {
      const effectiveGstNo = l.description?.startsWith("GST: ")
        ? l.description.replace("GST: ", "")
        : l.description || undefined;
      const effectiveRemarks = l.remarks || "";
      const daysIdle = Math.max(0, Math.floor((nowMs - l.updatedAt.getTime()) / 86_400_000));
      const hasOverdueFollowup = l.followups.some(
        (f) => f.status === "PENDING" && f.scheduledAt.getTime() < nowMs
      );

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
        whatsapp: l.whatsapp || "",
        source: l.source || "WEBSITE",
        stage: normalizeLeadStage(l.status),
        leadValue: l.estimatedBudget || 0,
        expectedRevenue: l.expectedValue || 0,
        projectScope: l.interestedService,
        assignedSalespersonId: l.assignedSalespersonId || null,
        assignedSales: l.assignedSalesperson?.name || l.createdBy?.name || "Unassigned",
        gstNo: effectiveGstNo,
        remarks: effectiveRemarks,
        lostReason: l.lostReason || null,
        convertedClientId: l.convertedClientId || null,
        nextFollowupDate: l.nextFollowupAt ? l.nextFollowupAt.toISOString() : null,
        leadPriority: l.priority,
        daysIdle,
        hasOverdueFollowup,
        quotesCount: l._count.quotes,
        createdAt: l.createdAt.toISOString(),
        updatedAt: l.updatedAt.toISOString(),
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
      salesReps,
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

    // Duplicate phone / email detection unless explicitly overridden
    if (!validData.allowDuplicate) {
      const phoneTail = normalizeLast10(validData.phone);
      const emailLower = (validData.email || "").trim().toLowerCase();
      const dupOr: any[] = [];
      if (phoneTail.length >= 10) dupOr.push({ mobile: { contains: phoneTail } });
      if (emailLower) dupOr.push({ email: emailLower });

      if (dupOr.length > 0) {
        const duplicate = await prisma.lead.findFirst({
          where: {
            OR: dupOr,
            status: { not: "LOST" },
          },
          select: {
            id: true,
            leadNumber: true,
            companyName: true,
            contactPerson: true,
            status: true,
          },
        });
        if (duplicate) {
          return NextResponse.json(
            {
              success: false,
              code: "DUPLICATE_LEAD",
              error: `A lead with this phone or email already exists (${duplicate.leadNumber}: ${duplicate.companyName || duplicate.contactPerson}).`,
              duplicate: {
                id: duplicate.id,
                leadNumber: duplicate.leadNumber,
                clientName: duplicate.companyName || duplicate.contactPerson,
                stage: duplicate.status,
              },
            },
            { status: 409 }
          );
        }
      }
    }

    // Owner / Sub-Admin may assign to a specific salesperson; SALES defaults to self
    let assigneeId = authRes.id;
    let assigneeName = authRes.name;
    if (authRes.activeRole !== "SALES" && validData.assignedSalespersonId) {
      const targetRep = await prisma.user.findFirst({
        where: { id: validData.assignedSalespersonId, isActive: true },
        select: { id: true, name: true },
      });
      if (targetRep) {
        assigneeId = targetRep.id;
        assigneeName = targetRep.name;
      }
    }

    const year = new Date().getFullYear();
    const leadNumber = `LEAD-${year}-${Date.now().toString().slice(-5)}${crypto.randomInt(10, 99)}`;

    const newLead = await prisma.lead.create({
      data: {
        leadNumber,
        contactPerson: validData.contactPerson,
        companyName: validData.clientName,
        mobile: validData.phone,
        whatsapp: validData.whatsapp || null,
        email: validData.email || null,
        source: validData.source,
        interestedService: validData.projectScope,
        description: validData.gstNo ? `GST: ${validData.gstNo}` : null,
        estimatedBudget: validData.leadValue,
        expectedValue: validData.expectedRevenue || validData.leadValue,
        priority: validData.leadPriority,
        status: validData.stage,
        remarks: validData.remarks || null,
        nextFollowupAt: validData.nextFollowupAt ?? null,
        assignedSalespersonId: assigneeId,
        createdById: authRes.id,
        activities: {
          create: {
            actorId: authRes.id,
            action: "LEAD_CREATED",
            detailsJson: JSON.stringify({
              text: `Lead created via ${validData.source} and assigned to ${assigneeName}`,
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
      metadata: {
        leadNumber: newLead.leadNumber,
        companyName: newLead.companyName,
        source: newLead.source,
        assignedTo: assigneeId,
      },
    });

    notifyAdmins({
      title: `New Lead: ${newLead.companyName || newLead.contactPerson}`,
      message: `${validData.contactPerson} - ${validData.projectScope} (Est: ₹${validData.leadValue.toLocaleString("en-IN")}).`,
      linkUrl: `/leads/${newLead.id}`,
      type: "LEAD_CREATED",
      urgency: validData.leadPriority === "HOT" || validData.leadPriority === "HIGH" ? "HIGH" : "MEDIUM",
      metadata: { leadId: newLead.id, leadNumber: newLead.leadNumber },
    }).catch(() => { });

    if (assigneeId !== authRes.id) {
      createAndSendNotification({
        recipientId: assigneeId,
        title: `Lead Assigned: ${newLead.companyName || newLead.contactPerson}`,
        message: `${authRes.name} assigned ${newLead.leadNumber} to you.`,
        linkUrl: `/leads/${newLead.id}`,
        type: "LEAD_CREATED",
        urgency: "HIGH",
      }).catch(() => { });
    }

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
          whatsapp: newLead.whatsapp || "",
          source: newLead.source,
          stage: newLead.status,
          leadValue: newLead.estimatedBudget,
          expectedRevenue: newLead.expectedValue,
          projectScope: newLead.interestedService,
          assignedSalespersonId: assigneeId,
          assignedSales: assigneeName,
          gstNo: validData.gstNo || undefined,
          remarks: newLead.remarks || "",
          lostReason: null,
          convertedClientId: null,
          nextFollowupDate: newLead.nextFollowupAt ? newLead.nextFollowupAt.toISOString() : null,
          leadPriority: newLead.priority,
          daysIdle: 0,
          hasOverdueFollowup: false,
          quotesCount: 0,
          createdAt: newLead.createdAt.toISOString(),
          updatedAt: newLead.updatedAt.toISOString(),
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
