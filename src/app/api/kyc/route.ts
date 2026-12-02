import { NextResponse } from "next/server";
import { prisma, ensureDbReady } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { encryptPii, decryptPii } from "@/lib/crypto";
import { logActivityEvent } from "@/lib/events";
import { notifyAdmins } from "@/lib/notifications";
import { BASE_PATH } from "@/lib/config";
import { z } from "zod";

function buildKycSchema(userId: string) {
  const escapedBase = BASE_PATH.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const escapedUserId = userId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const uploadUrlRegex = new RegExp(
    `^${escapedBase}/api/uploads/kyc/kyc-${escapedUserId}-[a-zA-Z0-9_-]+\\.(jpg|jpeg|png|webp|pdf)$`
  );

  const optionalDocUrl = z
    .string()
    .trim()
    .refine((v) => v === "" || uploadUrlRegex.test(v), {
      message: "Invalid document URL. Please upload documents through the KYC uploader.",
    })
    .nullable()
    .optional();

  return z.object({
    aadharNumber: z
      .string()
      .trim()
      .transform((v) => v.replace(/\s+/g, ""))
      .refine((v) => v === "" || /^\d{12}$/.test(v), "Aadhaar number must be exactly 12 digits")
      .nullable()
      .optional(),
    aadharFrontUrl: optionalDocUrl,
    aadharBackUrl: optionalDocUrl,
    panNumber: z
      .string()
      .trim()
      .transform((v) => v.toUpperCase())
      .refine((v) => v === "" || /^[A-Z]{5}\d{4}[A-Z]$/.test(v), "PAN must match format ABCDE1234F")
      .nullable()
      .optional(),
    panCardUrl: optionalDocUrl,
    passportPhotoUrl: optionalDocUrl,
    selfieUrl: optionalDocUrl,
    bankName: z.string().trim().max(120).nullable().optional(),
    accountHolderName: z.string().trim().max(120).nullable().optional(),
    accountNumber: z
      .string()
      .trim()
      .transform((v) => v.replace(/\s+/g, ""))
      .refine((v) => v === "" || /^\d{9,18}$/.test(v), "Bank account number must be 9 to 18 digits")
      .nullable()
      .optional(),
    ifscCode: z
      .string()
      .trim()
      .transform((v) => v.toUpperCase())
      .refine((v) => v === "" || /^[A-Z]{4}0[A-Z0-9]{6}$/.test(v), "Invalid IFSC code format")
      .nullable()
      .optional(),
    bankProofUrl: optionalDocUrl,
    markNotified: z.boolean().optional(),
    isNotified: z.boolean().optional(),
  });
}

function decryptKycRecord(kyc: any) {
  if (!kyc) return null;
  return {
    ...kyc,
    aadharNumber: decryptPii(kyc.aadharNumber) || "",
    panNumber: decryptPii(kyc.panNumber) || "",
    accountNumber: decryptPii(kyc.accountNumber) || "",
    ifscCode: decryptPii(kyc.ifscCode) || "",
  };
}

function hasAnyKycField(data: {
  aadharNumber?: string | null;
  aadharFrontUrl?: string | null;
  aadharBackUrl?: string | null;
  panNumber?: string | null;
  panCardUrl?: string | null;
  passportPhotoUrl?: string | null;
  selfieUrl?: string | null;
  accountNumber?: string | null;
  bankProofUrl?: string | null;
}): boolean {
  return Boolean(
    (data.aadharNumber && data.aadharNumber.trim()) ||
      data.aadharFrontUrl ||
      data.aadharBackUrl ||
      (data.panNumber && data.panNumber.trim()) ||
      data.panCardUrl ||
      data.passportPhotoUrl ||
      data.selfieUrl ||
      (data.accountNumber && data.accountNumber.trim()) ||
      data.bankProofUrl
  );
}

export async function GET() {
  await ensureDbReady();
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  if (authRes.activeRole === "CLIENT") {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  try {
    const employee = await prisma.employee.findFirst({
      where: {
        OR: [
          { userId: authRes.id },
          ...(authRes.employeeId ? [{ id: authRes.employeeId }] : []),
        ],
      },
      include: {
        kyc: true,
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            designation: true,
            department: true,
          },
        },
      },
    });

    if (!employee) {
      return NextResponse.json({ success: false, error: "Employee profile not found" }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      data: decryptKycRecord(employee.kyc) || {
        status: "NOT_SUBMITTED",
        aadharNumber: "",
        aadharFrontUrl: "",
        aadharBackUrl: "",
        panNumber: "",
        panCardUrl: "",
        passportPhotoUrl: "",
        selfieUrl: "",
        bankName: "",
        accountHolderName: "",
        accountNumber: "",
        ifscCode: "",
        bankProofUrl: "",
        rejectionReason: null,
        isNotified: false,
      },
      employee: {
        id: employee.id,
        name: employee.user?.name,
        email: employee.user?.email,
        employeeCode: employee.employeeIdCode,
        department: employee.user?.department,
        designation: employee.user?.designation,
      },
    });
  } catch (error) {
    console.error("GET /api/kyc error:", error);
    return NextResponse.json({ success: false, error: "Failed to fetch KYC data" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  await ensureDbReady();
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  if (authRes.activeRole === "CLIENT") {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  try {
    const rawBody = await req.json().catch(() => null);
    const parsed = buildKycSchema(authRes.id).safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid KYC fields" },
        { status: 400 }
      );
    }
    const body = parsed.data;

    const employee = await prisma.employee.findFirst({
      where: {
        OR: [
          { userId: authRes.id },
          ...(authRes.employeeId ? [{ id: authRes.employeeId }] : []),
        ],
      },
    });

    if (!employee) {
      return NextResponse.json({ success: false, error: "Employee profile not found" }, { status: 404 });
    }

    const existingKyc = await prisma.employeeKyc.findUnique({
      where: { employeeId: employee.id },
    });

    const plainAadhar =
      body.aadharNumber !== undefined
        ? body.aadharNumber || null
        : decryptPii(existingKyc?.aadharNumber) || null;
    const plainPan =
      body.panNumber !== undefined
        ? body.panNumber || null
        : decryptPii(existingKyc?.panNumber) || null;
    const plainAccount =
      body.accountNumber !== undefined
        ? body.accountNumber || null
        : decryptPii(existingKyc?.accountNumber) || null;
    const plainIfsc =
      body.ifscCode !== undefined
        ? body.ifscCode || null
        : decryptPii(existingKyc?.ifscCode) || null;

    const kycPlainSummary = {
      aadharNumber: plainAadhar,
      aadharFrontUrl: body.aadharFrontUrl !== undefined ? body.aadharFrontUrl || null : existingKyc?.aadharFrontUrl || null,
      aadharBackUrl: body.aadharBackUrl !== undefined ? body.aadharBackUrl || null : existingKyc?.aadharBackUrl || null,
      panNumber: plainPan,
      panCardUrl: body.panCardUrl !== undefined ? body.panCardUrl || null : existingKyc?.panCardUrl || null,
      passportPhotoUrl: body.passportPhotoUrl !== undefined ? body.passportPhotoUrl || null : existingKyc?.passportPhotoUrl || null,
      selfieUrl: body.selfieUrl !== undefined ? body.selfieUrl || null : existingKyc?.selfieUrl || null,
      bankName: body.bankName !== undefined ? body.bankName || null : existingKyc?.bankName || null,
      accountHolderName: body.accountHolderName !== undefined ? body.accountHolderName || null : existingKyc?.accountHolderName || null,
      accountNumber: plainAccount,
      ifscCode: plainIfsc,
      bankProofUrl: body.bankProofUrl !== undefined ? body.bankProofUrl || null : existingKyc?.bankProofUrl || null,
    };

    const nextStatus = hasAnyKycField(kycPlainSummary) ? "PENDING" : "NOT_SUBMITTED";

    const dbPayload = {
      ...kycPlainSummary,
      aadharNumber: encryptPii(plainAadhar),
      panNumber: encryptPii(plainPan),
      accountNumber: encryptPii(plainAccount),
      ifscCode: encryptPii(plainIfsc),
      status: nextStatus,
      rejectionReason: null,
      reviewedAt: null,
      reviewedById: null,
      submittedAt: nextStatus === "PENDING" ? new Date() : null,
      isNotified: false,
    };

    const updatedKyc = await prisma.employeeKyc.upsert({
      where: { employeeId: employee.id },
      create: {
        employeeId: employee.id,
        ...dbPayload,
      },
      update: {
        ...dbPayload,
        updatedAt: new Date(),
      },
    });

    await logActivityEvent({
      eventType: existingKyc?.status === "APPROVED" ? "KYC_RESUBMITTED" : "KYC_SUBMITTED",
      actorId: authRes.id,
      entityType: "KYC",
      entityId: updatedKyc.id,
      metadata: { employeeId: employee.id, status: nextStatus },
    });

    if (nextStatus === "PENDING") {
      notifyAdmins({
        title: `KYC Submitted: ${authRes.name}`,
        message: `${authRes.name} submitted KYC documents for review.`,
        linkUrl: "/admin/kyc",
        type: "KYC_SUBMITTED",
        urgency: "MEDIUM",
        metadata: { employeeId: employee.id },
      }).catch(() => {});
    }

    return NextResponse.json({
      success: true,
      message: "KYC documents submitted successfully for Admin verification",
      data: decryptKycRecord(updatedKyc),
    });
  } catch (error) {
    console.error("POST /api/kyc error:", error);
    return NextResponse.json({ success: false, error: "Failed to submit KYC data" }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  await ensureDbReady();
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  if (authRes.activeRole === "CLIENT") {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  try {
    const rawBody = await req.json().catch(() => null);

    // Explicitly block self-approval / status tampering attempts
    if (rawBody && typeof rawBody === "object" && "status" in rawBody) {
      return NextResponse.json(
        { success: false, error: "Forbidden: KYC status can only be changed by an Administrator." },
        { status: 403 }
      );
    }

    const parsed = buildKycSchema(authRes.id).safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid KYC update payload" },
        { status: 400 }
      );
    }
    const body = parsed.data;

    const employee = await prisma.employee.findFirst({
      where: {
        OR: [
          { userId: authRes.id },
          ...(authRes.employeeId ? [{ id: authRes.employeeId }] : []),
        ],
      },
    });

    if (!employee) {
      return NextResponse.json({ success: false, error: "Employee profile not found" }, { status: 404 });
    }

    const existingKyc = await prisma.employeeKyc.findUnique({
      where: { employeeId: employee.id },
    });

    const patchData: Record<string, any> = {};
    let sensitiveFieldChanged = false;

    const sensitiveKeys = [
      "aadharNumber",
      "aadharFrontUrl",
      "aadharBackUrl",
      "panNumber",
      "panCardUrl",
      "passportPhotoUrl",
      "selfieUrl",
      "bankName",
      "accountHolderName",
      "accountNumber",
      "ifscCode",
      "bankProofUrl",
    ] as const;

    for (const key of sensitiveKeys) {
      if (body[key] !== undefined) {
        sensitiveFieldChanged = true;
        const val = body[key] || null;
        if (key === "aadharNumber" || key === "panNumber" || key === "accountNumber" || key === "ifscCode") {
          patchData[key] = encryptPii(val);
        } else {
          patchData[key] = val;
        }
      }
    }

    if (body.markNotified || body.isNotified === true) {
      patchData.isNotified = true;
    }

    const mergedPlain = {
      aadharNumber:
        body.aadharNumber !== undefined ? body.aadharNumber || null : decryptPii(existingKyc?.aadharNumber) || null,
      aadharFrontUrl:
        body.aadharFrontUrl !== undefined ? body.aadharFrontUrl || null : existingKyc?.aadharFrontUrl || null,
      aadharBackUrl:
        body.aadharBackUrl !== undefined ? body.aadharBackUrl || null : existingKyc?.aadharBackUrl || null,
      panNumber:
        body.panNumber !== undefined ? body.panNumber || null : decryptPii(existingKyc?.panNumber) || null,
      panCardUrl:
        body.panCardUrl !== undefined ? body.panCardUrl || null : existingKyc?.panCardUrl || null,
      passportPhotoUrl:
        body.passportPhotoUrl !== undefined ? body.passportPhotoUrl || null : existingKyc?.passportPhotoUrl || null,
      selfieUrl:
        body.selfieUrl !== undefined ? body.selfieUrl || null : existingKyc?.selfieUrl || null,
      accountNumber:
        body.accountNumber !== undefined ? body.accountNumber || null : decryptPii(existingKyc?.accountNumber) || null,
      bankProofUrl:
        body.bankProofUrl !== undefined ? body.bankProofUrl || null : existingKyc?.bankProofUrl || null,
    };

    const hasData = hasAnyKycField(mergedPlain);

    // Only reset APPROVED KYC back to PENDING when sensitive fields change (prevents post-approval tampering).
    // For NOT_SUBMITTED or REJECTED drafts, uploading a single file preserves draft/rejected status and remarks
    // until the employee clicks Submit (POST /api/kyc).
    if (sensitiveFieldChanged) {
      if (existingKyc?.status === "APPROVED") {
        patchData.status = hasData ? "PENDING" : "NOT_SUBMITTED";
        patchData.reviewedAt = null;
        patchData.reviewedById = null;
        patchData.rejectionReason = null;
        if (hasData) patchData.submittedAt = new Date();
      } else if (!hasData) {
        patchData.status = "NOT_SUBMITTED";
      }
    } else if (!hasData && existingKyc?.status !== "APPROVED") {
      patchData.status = "NOT_SUBMITTED";
    }

    const updatedKyc = await prisma.employeeKyc.upsert({
      where: { employeeId: employee.id },
      create: {
        employeeId: employee.id,
        status: "NOT_SUBMITTED",
        ...patchData,
      },
      update: {
        ...patchData,
        updatedAt: new Date(),
      },
    });

    if (sensitiveFieldChanged) {
      await logActivityEvent({
        eventType: "KYC_UPDATED",
        actorId: authRes.id,
        entityType: "KYC",
        entityId: updatedKyc.id,
        metadata: { employeeId: employee.id, status: updatedKyc.status },
      });
    }

    return NextResponse.json({ success: true, data: decryptKycRecord(updatedKyc) });
  } catch (error) {
    console.error("PATCH /api/kyc error:", error);
    return NextResponse.json({ success: false, error: "Failed to update KYC" }, { status: 500 });
  }
}
