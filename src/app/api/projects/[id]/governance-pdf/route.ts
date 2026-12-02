import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { resolveProjectAccess } from "@/lib/projectAccess";
import { generateGovernanceDossierPdf } from "@/lib/pdf/governancePdf";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  const { id } = await context.params;
  const access = await resolveProjectAccess(id, authRes, false);
  if ("error" in access) return access.error;

  try {
    const [fullProject, companySetting] = await Promise.all([
      prisma.project.findUnique({
        where: { id: access.project.id },
        include: {
          client: true,
          documents: { orderBy: { updatedAt: "desc" } },
          stages: { orderBy: { orderIndex: "asc" } },
          changeRequests: { orderBy: { createdAt: "desc" } },
          approvals: { orderBy: { createdAt: "desc" } },
          paymentMilestones: { orderBy: { dueDate: "asc" } },
        },
      }),
      prisma.systemSetting.findUnique({ where: { key: "companyName" } }),
    ]);

    if (!fullProject) {
      return NextResponse.json({ success: false, error: "Project not found" }, { status: 404 });
    }

    const pdfBuffer = await generateGovernanceDossierPdf({
      companyName: companySetting?.value || "Emperor Smart Solutions",
      project: fullProject,
      client: fullProject.client,
      documents: fullProject.documents,
      stages: fullProject.stages,
      changeRequests: fullProject.changeRequests,
      approvals: fullProject.approvals,
      milestones: fullProject.paymentMilestones,
    });

    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${fullProject.projectNumber}-Governance-Dossier.pdf"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("GET /api/projects/[id]/governance-pdf error:", error);
    return NextResponse.json({ success: false, error: "Failed to generate governance dossier PDF" }, { status: 500 });
  }
}
