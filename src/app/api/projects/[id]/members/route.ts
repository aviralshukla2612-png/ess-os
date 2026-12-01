import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { createAndSendNotification } from "@/lib/notifications";
import { logActivityEvent } from "@/lib/events";
import { z } from "zod";

const memberItemSchema = z.object({
  employeeId: z.string().trim().min(1),
  roleInProject: z.string().trim().min(1).max(80).default("Member"),
  compensationAmount: z.coerce.number().finite().nonnegative().max(100_000_000).optional(),
});

const SAFE_USER_SELECT = {
  id: true,
  name: true,
  email: true,
  designation: true,
  department: true,
  avatarUrl: true,
  activeRole: true,
} as const;

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authRes = await requireRole(["OWNER"], "projects");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const { id: projectId } = await context.params;
    const body = await req.json().catch(() => null);
    if (!body) {
      return NextResponse.json({ success: false, error: "Invalid request body" }, { status: 400 });
    }

    const project = await prisma.project.findFirst({
      where: { OR: [{ id: projectId }, { projectNumber: projectId }] },
      select: { id: true, name: true },
    });
    if (!project) {
      return NextResponse.json({ success: false, error: "Project not found" }, { status: 404 });
    }

    const rawList: any[] = [];
    if (Array.isArray(body.employeeIds)) {
      for (const item of body.employeeIds.slice(0, 50)) {
        if (typeof item === "string") {
          rawList.push({ employeeId: item, roleInProject: body.roleInProject || "Member" });
        } else if (item && typeof item === "object") {
          rawList.push({
            employeeId: item.employeeId,
            roleInProject: item.roleInProject || body.roleInProject || "Member",
            compensationAmount: item.compensationAmount,
          });
        }
      }
    } else if (body.employeeId) {
      rawList.push({
        employeeId: body.employeeId,
        roleInProject: body.roleInProject || "Member",
        compensationAmount: body.compensationAmount,
      });
    }

    const parsedList = z.array(memberItemSchema).min(1).max(50).safeParse(rawList);
    if (!parsedList.success) {
      return NextResponse.json(
        { success: false, error: parsedList.error.issues[0]?.message || "No valid employeeId provided" },
        { status: 400 }
      );
    }

    const assignedMembers: any[] = [];

    for (const item of parsedList.data) {
      const emp = await prisma.employee.findFirst({
        where: {
          OR: [
            { id: item.employeeId },
            { userId: item.employeeId },
            { employeeIdCode: item.employeeId },
          ],
        },
        select: { id: true, userId: true },
      });

      if (!emp) {
        return NextResponse.json(
          { success: false, error: `Employee '${item.employeeId}' not found` },
          { status: 404 }
        );
      }

      const existingMembership = await prisma.projectMembership.findFirst({
        where: { projectId: project.id, employeeId: emp.id },
      });

      const membership = existingMembership
        ? await prisma.projectMembership.update({
            where: { id: existingMembership.id },
            data: {
              isActive: true,
              roleInProject: item.roleInProject || existingMembership.roleInProject,
              compensationAmount:
                item.compensationAmount !== undefined
                  ? item.compensationAmount
                  : existingMembership.compensationAmount,
              removedAt: null,
              removedById: null,
              removalReason: null,
              assignedById: authRes.id,
            },
            include: {
              employee: { select: { id: true, userId: true, employeeIdCode: true, user: { select: SAFE_USER_SELECT } } },
            },
          })
        : await prisma.projectMembership.create({
            data: {
              projectId: project.id,
              employeeId: emp.id,
              roleInProject: item.roleInProject,
              compensationAmount: item.compensationAmount,
              isActive: true,
              assignedById: authRes.id,
            },
            include: {
              employee: { select: { id: true, userId: true, employeeIdCode: true, user: { select: SAFE_USER_SELECT } } },
            },
          });

      assignedMembers.push(membership);
    }

    await Promise.allSettled(
      assignedMembers
        .filter((m) => m.employee?.userId && m.employee.userId !== authRes.id)
        .map((m) =>
          createAndSendNotification({
            recipientId: m.employee.userId,
            title: `Added to Team: ${project.name}`,
            message: `You have been assigned to project "${project.name}" as ${m.roleInProject}.`,
            type: "PROJECT_ASSIGNMENT",
            urgency: "HIGH",
            linkUrl: `/projects/${project.id}`,
          })
        )
    );

    await logActivityEvent({
      eventType: "PROJECT_MEMBERS_ASSIGNED",
      actorId: authRes.id,
      entityType: "PROJECT",
      entityId: project.id,
      projectId: project.id,
      metadata: { count: assignedMembers.length },
    });

    return NextResponse.json({
      success: true,
      message: `Successfully assigned ${assignedMembers.length} team member(s)`,
      data: assignedMembers,
    });
  } catch (error) {
    console.error("POST /api/projects/[id]/members error:", error);
    return NextResponse.json({ success: false, error: "Failed to assign project members" }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authRes = await requireRole(["OWNER"], "projects");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const { id: projectId } = await context.params;
    const { searchParams } = new URL(req.url);
    const membershipId = searchParams.get("membershipId")?.trim();
    const employeeId = searchParams.get("employeeId")?.trim();
    const reason = (searchParams.get("reason") || "Reassigned to another project").trim().slice(0, 300);

    if (!membershipId && !employeeId) {
      return NextResponse.json({ success: false, error: "membershipId or employeeId is required" }, { status: 400 });
    }

    const whereClause: any = { projectId };
    if (membershipId) whereClause.id = membershipId;
    if (employeeId) whereClause.employeeId = employeeId;

    const existing = await prisma.projectMembership.findFirst({
      where: whereClause,
      include: { employee: { select: { user: { select: { name: true } } } } },
    });

    if (!existing) {
      return NextResponse.json({ success: false, error: "Project membership not found" }, { status: 404 });
    }

    const updated = await prisma.projectMembership.update({
      where: { id: existing.id },
      data: {
        isActive: false,
        removedAt: new Date(),
        removedById: authRes.id,
        removalReason: reason,
      },
    });

    await logActivityEvent({
      eventType: "PROJECT_MEMBER_REMOVED",
      actorId: authRes.id,
      entityType: "PROJECT",
      entityId: projectId,
      projectId,
      metadata: { employeeId: existing.employeeId, reason },
    });

    return NextResponse.json({
      success: true,
      message: `Deactivated team member ${existing.employee?.user?.name || "employee"}`,
      data: updated,
    });
  } catch (error) {
    console.error("DELETE /api/projects/[id]/members error:", error);
    return NextResponse.json({ success: false, error: "Failed to deactivate team member" }, { status: 500 });
  }
}
