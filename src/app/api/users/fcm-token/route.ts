import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { z } from "zod";

const fcmTokenSchema = z.object({
  token: z.string().trim().min(20, "Invalid FCM token").max(512, "FCM token too long"),
});

const MAX_TOKENS_PER_USER = 10;

export async function POST(req: Request) {
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  try {
    const raw = await req.json().catch(() => null);
    const parsed = fcmTokenSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Valid token is required" },
        { status: 400 }
      );
    }

    const { token } = parsed.data;

    await prisma.userFcmToken.upsert({
      where: {
        userId_token: {
          userId: authRes.id,
          token,
        },
      },
      update: { updatedAt: new Date() },
      create: {
        userId: authRes.id,
        token,
      },
    });

    // Enforce bounded tokens per user (keep most recent MAX_TOKENS_PER_USER)
    const userTokens = await prisma.userFcmToken.findMany({
      where: { userId: authRes.id },
      orderBy: { updatedAt: "desc" },
      select: { id: true },
    });

    if (userTokens.length > MAX_TOKENS_PER_USER) {
      const toDelete = userTokens.slice(MAX_TOKENS_PER_USER).map((t) => t.id);
      await prisma.userFcmToken.deleteMany({ where: { id: { in: toDelete } } });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Failed to save FCM token:", error);
    return NextResponse.json({ success: false, error: "Failed to save FCM token" }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  try {
    const raw = await req.json().catch(() => null);
    const parsed = fcmTokenSchema.safeParse(raw);

    if (parsed.success) {
      await prisma.userFcmToken.deleteMany({
        where: { userId: authRes.id, token: parsed.data.token },
      });
    } else {
      // Allow clearing all tokens for the current user on sign-out
      await prisma.userFcmToken.deleteMany({
        where: { userId: authRes.id },
      });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Failed to remove FCM token:", error);
    return NextResponse.json({ success: false, error: "Failed to remove FCM token" }, { status: 500 });
  }
}
