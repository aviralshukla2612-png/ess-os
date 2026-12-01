import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { parsePaginationParams } from "@/lib/validations";

export async function GET(req: Request) {
  const authRes = await requireRole(["OWNER"], "audit");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const { page, limit, skip, searchParams } = parsePaginationParams(req.url, 50, 100);
    const entityType = searchParams.get("entityType") || "ALL";
    const search = (searchParams.get("search") || "").trim();

    const where: any = {};
    if (entityType !== "ALL") {
      where.entityType = entityType;
    }
    if (search) {
      where.OR = [
        { eventType: { contains: search } },
        { entityType: { contains: search } },
        { entityId: { contains: search } },
        { metadataJson: { contains: search } },
        { actor: { name: { contains: search } } },
      ];
    }

    const [total, events] = await Promise.all([
      prisma.activityEvent.count({ where }),
      prisma.activityEvent.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          actor: { select: { id: true, name: true, email: true, activeRole: true } },
        },
      }),
    ]);

    const formatted = events.map((e) => {
      let metadata: Record<string, any> | null = null;
      if (e.metadataJson) {
        try {
          metadata = JSON.parse(e.metadataJson);
        } catch {
          metadata = { raw: e.metadataJson };
        }
      }
      return {
        id: e.id,
        eventType: e.eventType,
        entityType: e.entityType,
        entityId: e.entityId,
        projectId: e.projectId,
        clientId: e.clientId,
        actor: e.actor?.name || "System",
        actorEmail: e.actor?.email || "",
        actorRole: e.actor?.activeRole || "",
        details: e.metadataJson || "",
        metadata,
        createdAt: e.createdAt.toISOString(),
      };
    });

    return NextResponse.json({
      success: true,
      data: formatted,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (error) {
    console.error("GET /api/audit error:", error);
    return NextResponse.json({ success: false, error: "Failed to fetch audit events" }, { status: 500 });
  }
}
