import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, requireRole, hasSubAdminModule } from "@/lib/auth";
import { logActivityEvent } from "@/lib/events";
import { z } from "zod";

const PUBLIC_SAFE_SETTING_KEYS = new Set([
  "companyName",
  "timezone",
  "workStartTime",
  "workEndTime",
  "graceMinutes",
  "defaultCurrency",
]);

const singleSettingSchema = z.object({
  key: z.string().trim().min(1).max(80).regex(/^[a-zA-Z0-9_.-]+$/, "Invalid setting key"),
  value: z.union([z.string(), z.number(), z.boolean()]).transform((v) => String(v)),
});

const batchSettingsSchema = z.object({
  settings: z.record(
    z.string().trim().min(1).max(80).regex(/^[a-zA-Z0-9_.-]+$/),
    z.union([z.string(), z.number(), z.boolean()]).transform((v) => String(v))
  ),
});

export async function GET() {
  const authRes = await requireAuth();
  if (authRes instanceof NextResponse) return authRes;

  if (authRes.activeRole === "CLIENT") {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  try {
    const settings = await prisma.systemSetting.findMany();
    const isAdminSettings = hasSubAdminModule(authRes, "settings");

    const settingsMap = settings.reduce((acc, curr) => {
      if (isAdminSettings || PUBLIC_SAFE_SETTING_KEYS.has(curr.key)) {
        acc[curr.key] = curr.value;
      }
      return acc;
    }, {} as Record<string, string>);

    return NextResponse.json({ success: true, data: settingsMap });
  } catch (error) {
    console.error("GET /api/settings error:", error);
    return NextResponse.json({ success: false, error: "Failed to fetch settings" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const authRes = await requireRole(["OWNER"], "settings");
  if (authRes instanceof NextResponse) return authRes;

  try {
    const rawBody = await req.json().catch(() => null);

    // Support both single { key, value } and batch { settings: { k1: v1, ... } }
    const batchParsed = batchSettingsSchema.safeParse(rawBody);
    if (batchParsed.success) {
      const entries = Object.entries(batchParsed.data.settings);
      if (entries.length === 0 || entries.length > 50) {
        return NextResponse.json({ success: false, error: "Provide between 1 and 50 settings" }, { status: 400 });
      }

      await prisma.$transaction(
        entries.map(([key, value]) =>
          prisma.systemSetting.upsert({
            where: { key },
            update: { value },
            create: { key, value },
          })
        )
      );

      await logActivityEvent({
        eventType: "SYSTEM_SETTINGS_UPDATED",
        actorId: authRes.id,
        entityType: "SYSTEM_SETTING",
        entityId: "BATCH",
        metadata: { keys: entries.map(([k]) => k) },
      });

      return NextResponse.json({ success: true, updatedKeys: entries.map(([k]) => k) });
    }

    const singleParsed = singleSettingSchema.safeParse(rawBody);
    if (!singleParsed.success) {
      return NextResponse.json(
        { success: false, error: singleParsed.error.issues[0]?.message || "Invalid setting payload" },
        { status: 400 }
      );
    }

    const { key, value } = singleParsed.data;
    const setting = await prisma.systemSetting.upsert({
      where: { key },
      update: { value },
      create: { key, value },
    });

    await logActivityEvent({
      eventType: "SYSTEM_SETTING_UPDATED",
      actorId: authRes.id,
      entityType: "SYSTEM_SETTING",
      entityId: setting.id,
      metadata: { key },
    });

    return NextResponse.json({ success: true, data: setting });
  } catch (error) {
    console.error("POST /api/settings error:", error);
    return NextResponse.json({ success: false, error: "Failed to save settings" }, { status: 500 });
  }
}
