import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { enforceRateLimit, RATE_LIMIT_TIERS } from "@/lib/rateLimit";
import { logActivityEvent } from "@/lib/events";
import bcrypt from "bcryptjs";
import { z } from "zod";

const updateCredentialsSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("email"),
    currentPassword: z.string().min(1, "Current password is required"),
    newValue: z.string().trim().email("Please enter a valid email address").toLowerCase(),
  }),
  z.object({
    type: z.literal("password"),
    currentPassword: z.string().min(1, "Current password is required"),
    newValue: z
      .string()
      .min(10, "New password must be at least 10 characters")
      .max(128, "New password is too long")
      .refine((v) => /[A-Z]/.test(v) && /[a-z]/.test(v) && /\d/.test(v), {
        message: "Password must include uppercase, lowercase, and at least one number",
      }),
    confirmValue: z.string().min(1, "Please confirm your new password"),
  }),
]);

export async function PATCH(req: Request) {
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  const rateLimited = enforceRateLimit(req, RATE_LIMIT_TIERS.CREDENTIALS, authRes.id);
  if (rateLimited) return rateLimited;

  try {
    const rawBody = await req.json().catch(() => null);
    const parsed = updateCredentialsSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid input" },
        { status: 400 }
      );
    }

    const input = parsed.data;

    const dbUser = await prisma.user.findUnique({
      where: { id: authRes.id },
      select: { id: true, email: true, passwordHash: true, isActive: true },
    });

    if (!dbUser || !dbUser.isActive) {
      return NextResponse.json({ success: false, error: "User not found" }, { status: 404 });
    }

    if (!dbUser.passwordHash.startsWith("$2")) {
      return NextResponse.json(
        { success: false, error: "Account password requires administrator reset" },
        { status: 400 }
      );
    }

    const passwordValid = await bcrypt.compare(input.currentPassword, dbUser.passwordHash);
    if (!passwordValid) {
      return NextResponse.json(
        { success: false, error: "Current password is incorrect" },
        { status: 401 }
      );
    }

    if (input.type === "email") {
      const existing = await prisma.user.findUnique({
        where: { email: input.newValue },
        select: { id: true },
      });
      if (existing && existing.id !== authRes.id) {
        return NextResponse.json(
          { success: false, error: "Email is already in use by another account" },
          { status: 409 }
        );
      }

      await prisma.user.update({
        where: { id: authRes.id },
        data: {
          email: input.newValue,
          tokenVersion: { increment: 1 },
        },
      });

      await logActivityEvent({
        eventType: "USER_EMAIL_UPDATED",
        actorId: authRes.id,
        entityType: "USER",
        entityId: authRes.id,
        metadata: { oldEmail: dbUser.email, newEmail: input.newValue },
      });

      return NextResponse.json({
        success: true,
        message: "Email updated successfully. Please log in again with your new email.",
      });
    }

    if (input.newValue !== input.confirmValue) {
      return NextResponse.json(
        { success: false, error: "New passwords do not match" },
        { status: 400 }
      );
    }

    const newHash = await bcrypt.hash(input.newValue, 12);

    await prisma.user.update({
      where: { id: authRes.id },
      data: {
        passwordHash: newHash,
        tokenVersion: { increment: 1 },
      },
    });

    await logActivityEvent({
      eventType: "USER_PASSWORD_UPDATED",
      actorId: authRes.id,
      entityType: "USER",
      entityId: authRes.id,
    });

    return NextResponse.json({
      success: true,
      message: "Password updated successfully. All other sessions have been invalidated.",
    });
  } catch (error) {
    console.error("Update credentials error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update credentials" },
      { status: 500 }
    );
  }
}
