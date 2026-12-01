import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { z } from "zod";

const markReadSchema = z.object({
  all: z.boolean().optional(),
  notificationIds: z.array(z.string().trim().min(1)).max(200).optional(),
});

export async function POST(req: Request) {
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  try {
    const rawBody = await req.json().catch(() => ({}));
    const parsed = markReadSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json({ success: false, error: "Invalid request payload" }, { status: 400 });
    }

    const { all, notificationIds } = parsed.data;

    if (all || !notificationIds || notificationIds.length === 0) {
      await prisma.notification.updateMany({
        where: { recipientId: authRes.id, isRead: false },
        data: { isRead: true },
      });
    } else {
      await prisma.notification.updateMany({
        where: {
          recipientId: authRes.id,
          id: { in: notificationIds },
        },
        data: { isRead: true },
      });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("POST /api/notifications/mark-read error:", error);
    return NextResponse.json({ success: false, error: "Failed to mark notifications read" }, { status: 500 });
  }
}
