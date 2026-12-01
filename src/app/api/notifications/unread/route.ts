import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  try {
    const unreadNotifications = await prisma.notification.findMany({
      where: { recipientId: authRes.id, isRead: false },
      orderBy: { createdAt: "desc" },
      take: 30,
    });

    return NextResponse.json({ success: true, data: unreadNotifications });
  } catch (error) {
    console.error("GET /api/notifications/unread error:", error);
    return NextResponse.json({ success: false, error: "Failed to fetch unread notifications" }, { status: 500 });
  }
}
