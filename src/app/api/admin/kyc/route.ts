import { NextResponse } from "next/server";
import { prisma, ensureDbReady } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { createAndSendNotification } from "@/lib/notifications";
import { decryptPii, maskAadhaar, maskPan, maskAccountNumber } from "@/lib/crypto";
import { logActivityEvent } from "@/lib/events";
import { z } from "zod";

const reviewKycSchema = z.object({
  employeeId: z.string().trim().min(1, "employeeId is required"),
  action: z.enum(["APPROVE", "REJECT"]),
  rejectionReason: z.string().trim().max(500).optional(),
});

function hasSubmittedKycData(kyc: {
  aadharNumber?: string | null;
  aadharFrontUrl?: string | null;
  aadharBackUrl?: string | null;
  panNumber?: string | null;
  panCardUrl?: string | null;
  passportPhotoUrl?: string | null;
  selfieUrl?: string | null;
  accountNumber?: string | null;
  bankProofUrl?: string | null;
} | null): boolean {
  if (!kyc) return false;
  return Boolean(
    (kyc.aadharNumber && kyc.aadharNumber.trim()) ||
      kyc.aadharFrontUrl ||
      kyc.aadharBackUrl ||
      (kyc.panNumber && kyc.panNumber.trim()) ||
      kyc.panCardUrl ||
      kyc.passportPhotoUrl ||
      kyc.selfieUrl ||
      (kyc.accountNumber && kyc.accountNumber.trim()) ||
      kyc.bankProofUrl
  );
}

export async function GET(req: Request) {
  await ensureDbReady();
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  // STRICT PRIVACY: ONLY OWNER (Super Admin) can access all employee KYC data
  if (authRes.activeRole !== "OWNER") {
    return NextResponse.json(
      { success: false, error: "Forbidden: Only Owner has access to employee KYC data" },
      { status: 403 }
    );
  }

  try {
    const { searchParams } = new URL(req.url);
    const statusFilter = searchParams.get("status") || "ALL";
    const departmentFilter = searchParams.get("department") || "ALL";
    const searchQuery = (searchParams.get("search") || "").trim().toLowerCase();
    const unmask = searchParams.get("unmask") === "true";
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") || "50", 10) || 50));

    const employees = await prisma.employee.findMany({
      where: { user: { isActive: true } },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            designation: true,
            department: true,
            avatarUrl: true,
            activeRole: true,
          },
        },
        kyc: true,
      },
      orderBy: { createdAt: "desc" },
    });

    const allDepartments = Array.from(
      new Set(employees.map((e) => e.user?.department).filter((d): d is string => Boolean(d)))
    ).sort();

    let results = employees.map((emp) => {
      const rawKyc = emp.kyc;
      const decrypted = rawKyc
        ? {
            ...rawKyc,
            aadharNumber: decryptPii(rawKyc.aadharNumber),
            panNumber: decryptPii(rawKyc.panNumber),
            accountNumber: decryptPii(rawKyc.accountNumber),
            ifscCode: decryptPii(rawKyc.ifscCode),
          }
        : null;

      const hasData = hasSubmittedKycData(decrypted);
      const status = decrypted && hasData ? decrypted.status || "NOT_SUBMITTED" : "NOT_SUBMITTED";

      return {
        id: emp.id,
        employeeCode: emp.employeeIdCode,
        userId: emp.userId,
        name: emp.user?.name || "Employee",
        email: emp.user?.email || "",
        department: emp.user?.department || "General",
        designation: emp.user?.designation || "Staff",
        avatarUrl: emp.user?.avatarUrl,
        activeRole: emp.user?.activeRole,
        joiningDate: emp.joiningDate,
        kyc:
          decrypted && hasData
            ? {
                ...decrypted,
                aadharNumber: unmask ? decrypted.aadharNumber : maskAadhaar(decrypted.aadharNumber),
                panNumber: unmask ? decrypted.panNumber : maskPan(decrypted.panNumber),
                accountNumber: unmask ? decrypted.accountNumber : maskAccountNumber(decrypted.accountNumber),
                _searchAadhar: decrypted.aadharNumber || "",
                _searchPan: decrypted.panNumber || "",
                _searchAccount: decrypted.accountNumber || "",
              }
            : {
                status: "NOT_SUBMITTED",
                aadharNumber: null,
                aadharFrontUrl: null,
                aadharBackUrl: null,
                panNumber: null,
                panCardUrl: null,
                passportPhotoUrl: null,
                selfieUrl: null,
                bankName: null,
                accountHolderName: null,
                accountNumber: null,
                ifscCode: null,
                bankProofUrl: null,
                rejectionReason: null,
                submittedAt: null,
                reviewedAt: null,
              },
        status,
      };
    });

    const metrics = {
      total: results.length,
      pending: results.filter((r) => r.status === "PENDING").length,
      approved: results.filter((r) => r.status === "APPROVED").length,
      rejected: results.filter((r) => r.status === "REJECTED").length,
      notSubmitted: results.filter((r) => r.status === "NOT_SUBMITTED").length,
    };

    if (statusFilter !== "ALL") {
      results = results.filter((r) => r.status === statusFilter);
    }

    if (departmentFilter !== "ALL") {
      results = results.filter((r) => r.department.toLowerCase() === departmentFilter.toLowerCase());
    }

    if (searchQuery) {
      results = results.filter((r) => {
        const k: any = r.kyc;
        return (
          r.name.toLowerCase().includes(searchQuery) ||
          r.email.toLowerCase().includes(searchQuery) ||
          r.employeeCode.toLowerCase().includes(searchQuery) ||
          (k._searchAadhar && k._searchAadhar.includes(searchQuery)) ||
          (k._searchPan && k._searchPan.toLowerCase().includes(searchQuery)) ||
          (k._searchAccount && k._searchAccount.includes(searchQuery))
        );
      });
    }

    const totalFiltered = results.length;
    const paginated = results.slice((page - 1) * limit, page * limit).map((item) => {
      const { _searchAadhar, _searchPan, _searchAccount, ...cleanKyc } = item.kyc as any;
      return { ...item, kyc: cleanKyc };
    });

    return NextResponse.json({
      success: true,
      data: paginated,
      departments: allDepartments,
      metrics,
      pagination: {
        page,
        limit,
        total: totalFiltered,
        totalPages: Math.max(1, Math.ceil(totalFiltered / limit)),
      },
    });
  } catch (error) {
    console.error("GET /api/admin/kyc error:", error);
    return NextResponse.json({ success: false, error: "Failed to fetch KYC records" }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  await ensureDbReady();
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  if (authRes.activeRole !== "OWNER") {
    return NextResponse.json(
      { success: false, error: "Forbidden: Only Owner can review KYC documents" },
      { status: 403 }
    );
  }

  try {
    const rawBody = await req.json().catch(() => null);
    const parsed = reviewKycSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid input" },
        { status: 400 }
      );
    }

    const { employeeId, action, rejectionReason } = parsed.data;

    const employee = await prisma.employee.findUnique({
      where: { id: employeeId },
      select: {
        id: true,
        userId: true,
        kyc: true,
      },
    });

    if (!employee) {
      return NextResponse.json({ success: false, error: "Employee not found" }, { status: 404 });
    }

    const decryptedExisting = employee.kyc
      ? {
          ...employee.kyc,
          aadharNumber: decryptPii(employee.kyc.aadharNumber),
          panNumber: decryptPii(employee.kyc.panNumber),
          accountNumber: decryptPii(employee.kyc.accountNumber),
        }
      : null;

    if (!hasSubmittedKycData(decryptedExisting)) {
      return NextResponse.json(
        {
          success: false,
          error:
            action === "APPROVE"
              ? "Cannot approve KYC: employee has not submitted any documents yet."
              : "Cannot reject KYC: employee has not submitted any documents yet.",
        },
        { status: 400 }
      );
    }

    const newStatus = action === "APPROVE" ? "APPROVED" : "REJECTED";

    const updatedKyc = await prisma.employeeKyc.upsert({
      where: { employeeId: employee.id },
      create: {
        employeeId: employee.id,
        status: newStatus,
        rejectionReason: action === "REJECT" ? rejectionReason || "Documents require resubmission." : null,
        reviewedAt: new Date(),
        reviewedById: authRes.id,
        isNotified: false,
      },
      update: {
        status: newStatus,
        rejectionReason: action === "REJECT" ? rejectionReason || "Documents require resubmission." : null,
        reviewedAt: new Date(),
        reviewedById: authRes.id,
        isNotified: false,
        updatedAt: new Date(),
      },
    });

    await logActivityEvent({
      eventType: action === "APPROVE" ? "KYC_APPROVED" : "KYC_REJECTED",
      actorId: authRes.id,
      entityType: "KYC",
      entityId: updatedKyc.id,
      metadata: { employeeId: employee.id, rejectionReason: rejectionReason || null },
    });

    if (employee.userId) {
      try {
        await createAndSendNotification({
          recipientId: employee.userId,
          title: action === "APPROVE" ? "KYC Documents Approved" : "KYC Verification Action Required",
          message:
            action === "APPROVE"
              ? "Admin has verified and approved all your identity and bank documents."
              : `Your KYC documents need revision: ${rejectionReason || "Please re-upload clear photos."}`,
          type: action === "APPROVE" ? "KYC_APPROVAL" : "KYC_REJECTION",
          urgency: "HIGH",
          linkUrl: "/kyc",
        });
      } catch (notifErr) {
        console.warn("KYC notification dispatch notice:", notifErr);
      }
    }

    return NextResponse.json({
      success: true,
      message: action === "APPROVE" ? "KYC Approved Successfully" : "KYC Rejected with remarks",
      data: {
        ...updatedKyc,
        aadharNumber: maskAadhaar(decryptPii(updatedKyc.aadharNumber)),
        panNumber: maskPan(decryptPii(updatedKyc.panNumber)),
        accountNumber: maskAccountNumber(decryptPii(updatedKyc.accountNumber)),
      },
    });
  } catch (error) {
    console.error("PATCH /api/admin/kyc error:", error);
    return NextResponse.json({ success: false, error: "Failed to update KYC status" }, { status: 500 });
  }
}
