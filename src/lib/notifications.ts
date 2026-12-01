import { prisma } from "./prisma";
import { firebaseAdmin } from "./firebaseAdmin";
import { BASE_PATH, apiUrl } from "./config";

const FCM_BATCH_SIZE = 500;

/**
 * Format any date into Indian Standard Time (IST - UTC + 5:30).
 */
export function formatToIST(dateInput: Date | string | number = new Date()): string {
  try {
    const d = new Date(dateInput);
    if (isNaN(d.getTime())) return "";

    const istOffsetMs = (5 * 60 + 30) * 60 * 1000;
    const istTime = new Date(d.getTime() + istOffsetMs);

    let hours = istTime.getUTCHours();
    const minutes = istTime.getUTCMinutes();
    const ampm = hours >= 12 ? "PM" : "AM";
    hours = hours % 12 || 12;
    const minStr = minutes < 10 ? "0" + minutes : String(minutes);

    return `${hours}:${minStr} ${ampm}`;
  } catch {
    return new Date().toLocaleTimeString("en-US", {
      timeZone: "Asia/Kolkata",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
  }
}

async function sendMulticastChunked(
  tokens: string[],
  payload: {
    title: string;
    message: string;
    type: string;
    linkUrl: string;
    metadata?: Record<string, string>;
    tagPrefix: string;
  }
): Promise<void> {
  if (tokens.length === 0) return;
  const messaging = firebaseAdmin.messaging();
  if (!messaging) return;

  const uniqueTokens = Array.from(new Set(tokens.filter(Boolean)));
  const invalidTokens: string[] = [];
  const iconUrl = `${BASE_PATH}/ess-logo.png`;

  for (let i = 0; i < uniqueTokens.length; i += FCM_BATCH_SIZE) {
    const chunk = uniqueTokens.slice(i, i + FCM_BATCH_SIZE);
    try {
      const response = await messaging.sendEachForMulticast({
        tokens: chunk,
        notification: {
          title: payload.title,
          body: payload.message,
        },
        data: {
          title: payload.title,
          message: payload.message,
          type: payload.type,
          linkUrl: payload.linkUrl,
          icon: iconUrl,
          ...(payload.metadata || {}),
        },
        webpush: {
          headers: { Urgency: "high" },
          notification: {
            title: payload.title,
            body: payload.message,
            icon: iconUrl,
            badge: iconUrl,
            requireInteraction: true,
            tag: `${payload.tagPrefix}-${Date.now()}`,
          },
          fcmOptions: { link: payload.linkUrl },
        },
      });

      response.responses.forEach((res, idx) => {
        if (!res.success) {
          const code = res.error?.code || "";
          if (
            code === "messaging/registration-token-not-registered" ||
            code === "messaging/invalid-registration-token"
          ) {
            invalidTokens.push(chunk[idx]);
          }
        }
      });
    } catch (error) {
      console.error("FCM multicast batch send failed:", error);
    }
  }

  // Prune stale/unregistered tokens so DB & multicast stay healthy
  if (invalidTokens.length > 0) {
    await prisma.userFcmToken
      .deleteMany({ where: { token: { in: invalidTokens } } })
      .catch(() => {});
  }
}

export async function createAndSendNotification({
  recipientId,
  title,
  message,
  urgency = "MEDIUM",
  linkUrl,
  type = "GENERAL",
}: {
  recipientId: string;
  title: string;
  message: string;
  urgency?: string;
  linkUrl?: string;
  type?: string;
}) {
  const notification = await prisma.notification.create({
    data: {
      recipientId,
      title,
      message,
      urgency,
      linkUrl,
    },
  });

  const tokens = await prisma.userFcmToken.findMany({
    where: { userId: recipientId },
    select: { token: true },
  });

  const resolvedLink = linkUrl ? apiUrl(linkUrl) : apiUrl("/attendance");
  await sendMulticastChunked(
    tokens.map((t) => t.token),
    {
      title,
      message,
      type,
      linkUrl: resolvedLink,
      tagPrefix: "ess-user",
    }
  );

  return notification;
}

/**
 * Dispatch real-time notifications to eligible active Owners and permitted Sub-Admins.
 * FAIL-CLOSED for SUB_ADMIN: empty permissions `[]` receive NO admin alerts.
 */
export async function notifyAdmins({
  title,
  message,
  urgency = "MEDIUM",
  linkUrl = "/attendance",
  type = "ATTENDANCE",
  metadata = {},
}: {
  title: string;
  message: string;
  urgency?: string;
  linkUrl?: string;
  type?: string;
  metadata?: Record<string, unknown>;
}) {
  try {
    const allAdmins = await prisma.user.findMany({
      where: {
        isActive: true,
        OR: [{ activeRole: "OWNER" }, { activeRole: "SUB_ADMIN" }],
      },
      select: { id: true, activeRole: true, subAdminPermissions: true },
    });

    const upperType = (type || "").toUpperCase();

    const adminUsers = allAdmins.filter((admin) => {
      if (admin.activeRole === "OWNER") return true;
      if (admin.activeRole !== "SUB_ADMIN") return false;

      let perms: string[] = [];
      try {
        const parsed =
          typeof admin.subAdminPermissions === "string"
            ? JSON.parse(admin.subAdminPermissions)
            : admin.subAdminPermissions;
        if (Array.isArray(parsed)) perms = parsed;
      } catch {
        perms = [];
      }

      // FAIL-CLOSED: Sub-Admin with empty permissions receives zero admin broadcasts
      if (perms.length === 0) return false;

      if (upperType.includes("BREAK") || upperType.includes("PUNCH") || upperType === "ATTENDANCE") {
        return perms.includes("attendance") || perms.includes("attendance-requests");
      }
      if (upperType.includes("LEAVE")) {
        return perms.includes("leave-requests");
      }
      if (upperType.includes("LEAD")) {
        return perms.includes("leads");
      }
      if (upperType.includes("WEBSITE")) {
        return perms.includes("client-websites");
      }
      if (upperType.includes("PROJECT") || upperType.includes("UPDATE")) {
        return perms.includes("projects") || perms.includes("daily-updates");
      }
      if (upperType.includes("FINANCE") || upperType.includes("INVOICE")) {
        return perms.includes("finance");
      }
      if (upperType.includes("QUOTE")) {
        return perms.includes("quotes");
      }
      if (upperType.includes("KYC")) {
        return false; // KYC is strictly OWNER-only
      }
      return false;
    });

    if (adminUsers.length === 0) return;

    await prisma.notification.createMany({
      data: adminUsers.map((admin) => ({
        recipientId: admin.id,
        title,
        message,
        urgency,
        linkUrl,
      })),
    });

    const adminIds = adminUsers.map((a) => a.id);
    const tokens = await prisma.userFcmToken.findMany({
      where: { userId: { in: adminIds } },
      select: { token: true },
    });

    const stringifiedMetadata = Object.fromEntries(
      Object.entries(metadata).map(([k, v]) => [k, String(v)])
    );

    const resolvedLink = linkUrl ? apiUrl(linkUrl) : apiUrl("/attendance");

    await sendMulticastChunked(
      tokens.map((t) => t.token),
      {
        title,
        message,
        type,
        linkUrl: resolvedLink,
        metadata: stringifiedMetadata,
        tagPrefix: "ess-admin",
      }
    );
  } catch (error) {
    console.error("Failed to notify admins:", error);
  }
}
