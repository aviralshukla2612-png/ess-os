import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { logActivityEvent } from "@/lib/events";
import crypto from "crypto";
import { z } from "zod";

const importRowSchema = z.object({
  companyName: z.string().trim().min(2).max(160),
  email: z.string().trim().email().toLowerCase(),
  phone: z.string().trim().min(10).max(20),
  contactPerson: z.string().trim().min(2).max(120).optional(),
  billingAddress: z.string().trim().max(400).optional(),
  taxId: z.string().trim().max(40).optional(),
  totalBilling: z.coerce.number().finite().nonnegative().max(1_000_000_000).default(0),
});

const importPayloadSchema = z
  .array(importRowSchema)
  .min(1, "At least one client row is required")
  .max(500, "Maximum 500 clients per import batch");

export async function POST(req: Request) {
  const authRes = await requireRole(["OWNER", "SALES"], "clients");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const rawBody = await req.json().catch(() => null);
    const rawArray = Array.isArray(rawBody) ? rawBody : rawBody?.clients;
    const parsed = importPayloadSchema.safeParse(rawArray);

    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: parsed.error.issues[0]?.message || "Invalid import payload",
        },
        { status: 400 }
      );
    }

    const rows = parsed.data;
    const batchTag = Date.now().toString().slice(-5);

    const created = await prisma.$transaction(async (tx) => {
      const results = [];
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const clientNumber = `CLT-${batchTag}-${String(i + 1).padStart(3, "0")}-${crypto.randomInt(10, 99)}`;
        const client = await tx.client.create({
          data: {
            clientNumber,
            companyName: row.companyName,
            email: row.email,
            phone: row.phone,
            billingAddress: row.billingAddress || null,
            taxId: row.taxId || null,
            totalBusiness: row.totalBilling,
            outstandingBalance: row.totalBilling,
            createdById: authRes.id,
            contacts: {
              create: {
                name: row.contactPerson || row.companyName,
                designation: "Primary Contact",
                email: row.email,
                phone: row.phone,
                isPrimary: true,
              },
            },
          },
        });
        results.push(client);
      }
      return results;
    });

    await logActivityEvent({
      eventType: "CLIENTS_IMPORTED",
      actorId: authRes.id,
      entityType: "CLIENT",
      entityId: "BATCH",
      metadata: { count: created.length },
    });

    return NextResponse.json({
      success: true,
      importedCount: created.length,
      data: created,
    });
  } catch (error) {
    console.error("POST /api/clients/import error:", error);
    return NextResponse.json({ success: false, error: "Failed to import clients" }, { status: 500 });
  }
}
