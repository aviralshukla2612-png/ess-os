import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import {
  leadImportPayloadSchema,
  leadImportRowSchema,
  LEAD_PRIORITIES,
  LEAD_SOURCES,
} from "@/lib/validations";
import { logActivityEvent } from "@/lib/events";
import crypto from "crypto";

function normalizeDigits(phone: unknown): string {
  const digits = String(phone || "").replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

function normalizeSource(raw: unknown): (typeof LEAD_SOURCES)[number] {
  const upper = String(raw || "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
  if ((LEAD_SOURCES as readonly string[]).includes(upper)) {
    return upper as (typeof LEAD_SOURCES)[number];
  }
  return "OTHER";
}

function normalizePriority(raw: unknown): (typeof LEAD_PRIORITIES)[number] {
  const upper = String(raw || "").trim().toUpperCase();
  if ((LEAD_PRIORITIES as readonly string[]).includes(upper)) {
    return upper as (typeof LEAD_PRIORITIES)[number];
  }
  return "MEDIUM";
}

export async function POST(req: Request) {
  const authRes = await requireRole(["OWNER", "SALES"], "leads");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const rawBody = await req.json().catch(() => null);
    const payload = Array.isArray(rawBody) ? { leads: rawBody } : rawBody;
    const parsedBatch = leadImportPayloadSchema.safeParse(payload);
    if (!parsedBatch.success) {
      return NextResponse.json(
        {
          success: false,
          error: parsedBatch.error.issues[0]?.message || "Invalid import batch",
        },
        { status: 400 }
      );
    }

    let assigneeId = authRes.id;
    if (authRes.activeRole !== "SALES" && parsedBatch.data.assignedSalespersonId) {
      const targetUser = await prisma.user.findFirst({
        where: { id: parsedBatch.data.assignedSalespersonId, isActive: true },
        select: { id: true },
      });
      if (targetUser) assigneeId = targetUser.id;
    }

    const existingLeads = await prisma.lead.findMany({
      select: { mobile: true, email: true },
    });

    const seenPhones = new Set<string>(
      existingLeads.map((l) => normalizeDigits(l.mobile)).filter((d) => d.length >= 10)
    );
    const seenEmails = new Set<string>(
      existingLeads
        .map((l) => (l.email || "").trim().toLowerCase())
        .filter((e) => e.length > 0)
    );

    const validRows: Array<ReturnType<typeof leadImportRowSchema.parse>> = [];
    let skippedDuplicates = 0;
    const failedRows: Array<{ row: number; reason: string }> = [];

    parsedBatch.data.leads.forEach((rawRow, idx) => {
      const r = rawRow as Record<string, unknown>;
      const mapped = {
        clientName: String(
          r["Company"] ?? r["Company Name"] ?? r["clientName"] ?? r["Client"] ?? ""
        ).trim(),
        contactPerson: String(
          r["Contact Person"] ?? r["contactPerson"] ?? r["Contact"] ?? r["Name"] ?? ""
        ).trim(),
        phone: String(r["Phone"] ?? r["phone"] ?? r["Mobile"] ?? r["mobile"] ?? "").trim(),
        whatsapp: String(r["WhatsApp"] ?? r["whatsapp"] ?? "").trim() || null,
        email: String(r["Email"] ?? r["email"] ?? "").trim(),
        source: normalizeSource(r["Source"] ?? r["source"]),
        projectScope:
          String(
            r["Scope"] ?? r["projectScope"] ?? r["Project Details"] ?? r["Service"] ?? ""
          ).trim() || "Imported inquiry",
        leadValue: r["Value"] ?? r["Deal Value"] ?? r["leadValue"] ?? r["Budget"] ?? 0,
        leadPriority: normalizePriority(r["Priority"] ?? r["leadPriority"]),
        gstNo: String(r["GST"] ?? r["gstNo"] ?? "").trim() || null,
        remarks: String(r["Remarks"] ?? r["Notes"] ?? r["remarks"] ?? "").trim() || null,
      };

      const check = leadImportRowSchema.safeParse(mapped);
      if (!check.success) {
        failedRows.push({
          row: idx + 1,
          reason: check.error.issues[0]?.message || "Invalid row",
        });
        return;
      }

      const normPhone = normalizeDigits(check.data.phone);
      const normEmail = (check.data.email || "").trim().toLowerCase();

      if (
        (normPhone.length >= 10 && seenPhones.has(normPhone)) ||
        (normEmail && seenEmails.has(normEmail))
      ) {
        skippedDuplicates += 1;
        return;
      }

      if (normPhone.length >= 10) seenPhones.add(normPhone);
      if (normEmail) seenEmails.add(normEmail);
      validRows.push(check.data);
    });

    if (validRows.length === 0) {
      return NextResponse.json({
        success: true,
        data: {
          importedCount: 0,
          skippedDuplicates,
          failedCount: failedRows.length,
          failedRows: failedRows.slice(0, 20),
        },
      });
    }

    const year = new Date().getFullYear();
    const batchTag = Date.now().toString().slice(-4);

    const createdCount = await prisma.$transaction(async (tx) => {
      let count = 0;
      for (let i = 0; i < validRows.length; i++) {
        const row = validRows[i];
        const leadNumber = `LEAD-${year}-${batchTag}${String(i + 1).padStart(3, "0")}${crypto.randomInt(10, 99)}`;
        await tx.lead.create({
          data: {
            leadNumber,
            companyName: row.clientName,
            contactPerson: row.contactPerson,
            mobile: row.phone,
            whatsapp: row.whatsapp || null,
            email: row.email || null,
            source: row.source,
            interestedService: row.projectScope,
            description: row.gstNo ? `GST: ${row.gstNo}` : null,
            estimatedBudget: row.leadValue,
            expectedValue: row.leadValue,
            priority: row.leadPriority,
            status: "NEW",
            remarks: row.remarks || null,
            assignedSalespersonId: assigneeId,
            createdById: authRes.id,
            activities: {
              create: {
                actorId: authRes.id,
                action: "LEAD_CREATED",
                detailsJson: JSON.stringify({
                  text: `Imported via CSV (${row.source})`,
                  author: authRes.name,
                }),
              },
            },
          },
        });
        count++;
      }
      return count;
    });

    await logActivityEvent({
      eventType: "LEADS_IMPORTED",
      actorId: authRes.id,
      entityType: "LEAD",
      entityId: "BATCH",
      metadata: {
        importedCount: createdCount,
        skippedDuplicates,
        failedCount: failedRows.length,
      },
    });

    return NextResponse.json(
      {
        success: true,
        data: {
          importedCount: createdCount,
          skippedDuplicates,
          failedCount: failedRows.length,
          failedRows: failedRows.slice(0, 20),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/leads/import error:", error);
    return NextResponse.json({ success: false, error: "Failed to import leads" }, { status: 500 });
  }
}
