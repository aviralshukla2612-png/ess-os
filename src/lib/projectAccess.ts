import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { CurrentUserSession, hasSubAdminModule } from "@/lib/auth";

export async function resolveProjectAccess(
  projectIdOrNumber: string,
  authRes: CurrentUserSession,
  requireManage = false
) {
  if (authRes.activeRole === "CLIENT") {
    return { error: NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 }) };
  }

  const project = await prisma.project.findFirst({
    where: { OR: [{ id: projectIdOrNumber }, { projectNumber: projectIdOrNumber }] },
    include: {
      client: { select: { id: true, companyName: true, createdById: true, email: true, billingAddress: true, taxId: true } },
      memberships: {
        where: { isActive: true },
        select: {
          employeeId: true,
          roleInProject: true,
          employee: { select: { userId: true } },
        },
      },
    },
  });

  if (!project) {
    return { error: NextResponse.json({ success: false, error: "Project not found" }, { status: 404 }) };
  }

  const isAdmin =
    authRes.activeRole === "OWNER" ||
    hasSubAdminModule(authRes, "projects") ||
    hasSubAdminModule(authRes, "overview");
  const isFinanceAdmin = hasSubAdminModule(authRes, "finance");
  const isOwnSales =
    authRes.activeRole === "SALES" &&
    (project.client?.createdById === authRes.id || project.createdById === authRes.id);

  const isAssigned = project.memberships.some(
    (m) => m.employeeId === authRes.employeeId || m.employee?.userId === authRes.id
  );
  const isAssignedTM = project.memberships.some(
    (m) =>
      (m.employeeId === authRes.employeeId || m.employee?.userId === authRes.id) &&
      (m.roleInProject === "TM" || m.roleInProject === "Tech Lead")
  );

  if (requireManage) {
    if (!isAdmin && !isAssignedTM) {
      return {
        error: NextResponse.json(
          { success: false, error: "Forbidden: Only Project Admin or assigned Tech Lead can manage governance items" },
          { status: 403 }
        ),
      };
    }
  } else if (!isAdmin && !isFinanceAdmin && !isOwnSales && !isAssigned) {
    return {
      error: NextResponse.json(
        { success: false, error: "Forbidden: You do not have access to this project" },
        { status: 403 }
      ),
    };
  }

  return {
    project,
    isAdmin,
    isFinanceAdmin,
    isAssignedTM,
    canManage: isAdmin || isAssignedTM,
  };
}
