import { LEAD_STAGES, LEAD_SOURCES, LOST_REASONS, STAGE_WEIGHTS } from "./validations";

export { LEAD_STAGES, LEAD_SOURCES, LOST_REASONS, STAGE_WEIGHTS };

export interface SalesRepOption {
  id: string;
  name: string;
  designation?: string | null;
  activeRole?: string;
}

export interface StageMeta {
  id: (typeof LEAD_STAGES)[number];
  label: string;
  shortLabel: string;
  weightPct: number;
  badgeClass: string;
  barClass: string;
  dotClass: string;
}

export const STAGE_META: Record<string, StageMeta> = {
  NEW: {
    id: "NEW",
    label: "New Prospects",
    shortLabel: "New",
    weightPct: 10,
    badgeClass: "bg-zinc-100 text-zinc-700 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700",
    barClass: "bg-zinc-500 dark:bg-zinc-400",
    dotClass: "bg-zinc-500",
  },
  CONTACTED: {
    id: "CONTACTED",
    label: "Contacted",
    shortLabel: "Contacted",
    weightPct: 20,
    badgeClass: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800",
    barClass: "bg-sky-600 dark:bg-sky-500",
    dotClass: "bg-sky-500",
  },
  REQUIREMENTS: {
    id: "REQUIREMENTS",
    label: "Requirements",
    shortLabel: "Discovery",
    weightPct: 35,
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800",
    barClass: "bg-blue-600 dark:bg-blue-500",
    dotClass: "bg-blue-600",
  },
  PROPOSAL: {
    id: "PROPOSAL",
    label: "Proposal Sent",
    shortLabel: "Proposal",
    weightPct: 55,
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800",
    barClass: "bg-amber-500 dark:bg-amber-500",
    dotClass: "bg-amber-500",
  },
  NEGOTIATION: {
    id: "NEGOTIATION",
    label: "Negotiation",
    shortLabel: "Negotiation",
    weightPct: 75,
    badgeClass: "bg-orange-50 text-orange-800 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800",
    barClass: "bg-orange-500 dark:bg-orange-400",
    dotClass: "bg-orange-500",
  },
  WON: {
    id: "WON",
    label: "Won / Closing",
    shortLabel: "Won",
    weightPct: 100,
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800",
    barClass: "bg-emerald-600 dark:bg-emerald-500",
    dotClass: "bg-emerald-500",
  },
  LOST: {
    id: "LOST",
    label: "Deal Lost",
    shortLabel: "Lost",
    weightPct: 0,
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800",
    barClass: "bg-rose-500 dark:bg-rose-500",
    dotClass: "bg-rose-500",
  },
};

export const STAGE_LIST: StageMeta[] = LEAD_STAGES.map((id) => STAGE_META[id]);

export const SOURCE_LABELS: Record<string, string> = {
  WEBSITE: "Website",
  WHATSAPP: "WhatsApp",
  REFERRAL: "Referral",
  META_ADS: "Meta Ads",
  GOOGLE_ADS: "Google Ads",
  LINKEDIN: "LinkedIn",
  COLD_CALL: "Cold Call",
  DIRECT: "Direct",
  OTHER: "Other",
};

export const FOLLOWUP_OUTCOMES = [
  "Connected — Interested",
  "Proposal Requested",
  "Meeting / Demo Scheduled",
  "Callback Requested",
  "No Answer / Voicemail",
  "Not Interested",
] as const;

export const COMM_TYPES = [
  { id: "CALL", label: "Phone Call" },
  { id: "WHATSAPP", label: "WhatsApp" },
  { id: "MEETING", label: "Meeting" },
  { id: "DEMO", label: "Product Demo" },
  { id: "EMAIL", label: "Email" },
] as const;

export function formatINR(value: number | string | null | undefined): string {
  const num = Number(value || 0);
  if (!Number.isFinite(num)) return "₹0";
  return `₹${Math.round(num).toLocaleString("en-IN")}`;
}

export function formatCompactINR(value: number | string | null | undefined): string {
  const num = Number(value || 0);
  if (!Number.isFinite(num)) return "₹0";
  const abs = Math.abs(num);
  const sign = num < 0 ? "-" : "";
  if (abs >= 10_000_000) return `${sign}₹${(abs / 10_000_000).toFixed(2).replace(/\.00$/, "")}Cr`;
  if (abs >= 100_000) return `${sign}₹${(abs / 100_000).toFixed(2).replace(/\.00$/, "")}L`;
  if (abs >= 1_000) return `${sign}₹${(abs / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return `${sign}₹${Math.round(abs).toLocaleString("en-IN")}`;
}

export function getPriorityBadgeClass(priority?: string): string {
  switch ((priority || "").toUpperCase()) {
    case "HOT":
      return "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800";
    case "HIGH":
      return "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800";
    case "MEDIUM":
      return "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800";
    default:
      return "bg-zinc-100 text-zinc-600 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-400 dark:border-zinc-700";
  }
}

export function buildWhatsAppUrl(phone?: string | null, text?: string): string | null {
  if (!phone) return null;
  let digits = phone.replace(/\D/g, "");
  if (digits.length < 10) return null;
  if (digits.length === 10) digits = `91${digits}`;
  else if (digits.length === 11 && digits.startsWith("0")) digits = `91${digits.slice(1)}`;
  const query = text ? `?text=${encodeURIComponent(text)}` : "";
  return `https://wa.me/${digits}${query}`;
}

export function getWhatsAppTemplates(ctx: {
  contactPerson: string;
  clientName: string;
  projectScope?: string;
}) {
  const firstName = (ctx.contactPerson || "there").trim().split(/\s+/)[0];
  const scope = ctx.projectScope?.trim() || "your project";
  return [
    {
      id: "intro",
      label: "Intro & Discovery",
      text: `Hi ${firstName}, this is from Emperor Smart Solutions regarding ${scope} for ${ctx.clientName}. Would you have 10 minutes today for a quick discovery call?`,
    },
    {
      id: "proposal",
      label: "Proposal Shared",
      text: `Hi ${firstName}, we have shared the tailored proposal for ${ctx.clientName} (${scope}). Please let me know if you have any questions or would like to walk through the deliverables together.`,
    },
    {
      id: "followup",
      label: "Gentle Follow-up",
      text: `Hi ${firstName}, checking in regarding ${scope} for ${ctx.clientName}. Let us know a convenient time to take the next step.`,
    },
  ];
}

export function getDefaultNextFollowupLocal(daysAhead = 1): string {
  const d = new Date(Date.now() + daysAhead * 86_400_000);
  d.setHours(11, 0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
