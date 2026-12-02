import { z } from "zod";
import { isSafeHttpUrl } from "./config";

export const safeUrlSchema = z
  .string()
  .trim()
  .max(2048, "URL is too long")
  .refine((val) => isSafeHttpUrl(val), "URL must start with http:// or https://")
  .optional()
  .nullable()
  .transform((v) => (v && v.trim() ? v.trim() : null));

const finiteNonNegativeNumber = z.preprocess((val) => {
  if (val === "" || val === null || val === undefined) return 0;
  const n = Number(val);
  return Number.isFinite(n) ? n : NaN;
}, z.number().finite("Amount must be a finite number").nonnegative("Amount cannot be negative").max(1_000_000_000_000));

const optionalFiniteNonNegativeNumber = z.preprocess((val) => {
  if (val === "" || val === null || val === undefined) return undefined;
  const n = Number(val);
  return Number.isFinite(n) ? n : NaN;
}, z.number().finite().nonnegative().max(1_000_000_000_000).optional());

export const optionalDateSchema = z
  .union([z.string().trim(), z.date(), z.null(), z.undefined()])
  .transform((val) => {
    if (!val) return null;
    const d = val instanceof Date ? val : new Date(val);
    return Number.isNaN(d.getTime()) ? "INVALID_DATE" : d;
  })
  .refine((val) => val !== "INVALID_DATE", "Invalid date format")
  .transform((val) => (val === "INVALID_DATE" ? null : val));

export const LEAD_STAGES = [
  "NEW",
  "CONTACTED",
  "REQUIREMENTS",
  "PROPOSAL",
  "NEGOTIATION",
  "WON",
  "LOST",
] as const;

export const LEAD_PRIORITIES = ["HOT", "HIGH", "MEDIUM", "LOW"] as const;

export const LEAD_SOURCES = [
  "WEBSITE",
  "WHATSAPP",
  "REFERRAL",
  "META_ADS",
  "GOOGLE_ADS",
  "LINKEDIN",
  "COLD_CALL",
  "OTHER",
] as const;

export const STAGE_WEIGHTS: Record<string, number> = {
  NEW: 0.1,
  CONTACTED: 0.2,
  REQUIREMENTS: 0.35,
  PROPOSAL: 0.55,
  NEGOTIATION: 0.75,
  WON: 1.0,
  LOST: 0,
};

const LEGACY_STAGE_MAP: Record<string, (typeof LEAD_STAGES)[number]> = {
  NEW: "NEW",
  NEW_LEAD: "NEW",
  CONTACTED: "CONTACTED",
  FOLLOWUP: "CONTACTED",
  FOLLOW_UP: "CONTACTED",
  REQUIREMENTS: "REQUIREMENTS",
  MEETING: "REQUIREMENTS",
  QUALIFIED: "REQUIREMENTS",
  DISCOVERY: "REQUIREMENTS",
  DEMO: "REQUIREMENTS",
  PROPOSAL: "PROPOSAL",
  PROPOSAL_SENT: "PROPOSAL",
  QUOTED: "PROPOSAL",
  NEGOTIATION: "NEGOTIATION",
  WON: "WON",
  CLOSED_WON: "WON",
  CONVERTED: "WON",
  LOST: "LOST",
  CLOSED_LOST: "LOST",
};

export function normalizeLeadStage(raw?: string | null): (typeof LEAD_STAGES)[number] {
  const key = String(raw || "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
  return LEGACY_STAGE_MAP[key] || "NEW";
}

export function getStageQueryValues(stage: string): string[] {
  const canonical = normalizeLeadStage(stage);
  return Object.entries(LEGACY_STAGE_MAP)
    .filter(([, target]) => target === canonical)
    .map(([raw]) => raw);
}

export const LOST_REASONS = [
  "Pricing / Budget",
  "Chose Competitor",
  "No Response",
  "Timing / Postponed",
  "Out of Scope",
  "Duplicate / Invalid",
  "Other",
] as const;

export const leadSchema = z.object({
  contactPerson: z.string().trim().min(2, "Contact person is required").max(120),
  clientName: z.string().trim().min(2, "Client / company name is required").max(160),
  phone: z
    .string()
    .trim()
    .refine((v) => v.replace(/\D/g, "").length >= 10 && v.replace(/\D/g, "").length <= 15, {
      message: "Phone number must contain 10 to 15 digits",
    }),
  whatsapp: z
    .string()
    .trim()
    .refine((v) => !v || (v.replace(/\D/g, "").length >= 10 && v.replace(/\D/g, "").length <= 15), {
      message: "WhatsApp number must contain 10 to 15 digits",
    })
    .optional()
    .nullable(),
  email: z
    .string()
    .trim()
    .email("Valid email address is required")
    .toLowerCase()
    .optional()
    .or(z.literal("")),
  source: z.enum(LEAD_SOURCES).default("WEBSITE"),
  projectScope: z.string().trim().min(2, "Interested service / scope is required").max(500),
  leadValue: finiteNonNegativeNumber.default(0),
  expectedRevenue: finiteNonNegativeNumber.default(0),
  leadPriority: z.enum(LEAD_PRIORITIES).default("MEDIUM"),
  stage: z.enum(LEAD_STAGES).default("NEW"),
  gstNo: z.string().trim().max(30).optional().nullable(),
  remarks: z.string().trim().max(2000).optional().nullable(),
  nextFollowupAt: optionalDateSchema.optional(),
  assignedSalespersonId: z.string().trim().optional().nullable(),
  allowDuplicate: z.boolean().optional(),
});

export const leadUpdateSchema = z.object({
  contactPerson: z.string().trim().min(2).max(120).optional(),
  clientName: z.string().trim().min(2).max(160).optional(),
  companyName: z.string().trim().min(2).max(160).optional(),
  phone: z
    .string()
    .trim()
    .refine((v) => v.replace(/\D/g, "").length >= 10 && v.replace(/\D/g, "").length <= 15, {
      message: "Phone number must contain 10 to 15 digits",
    })
    .optional(),
  mobile: z
    .string()
    .trim()
    .refine((v) => v.replace(/\D/g, "").length >= 10 && v.replace(/\D/g, "").length <= 15, {
      message: "Mobile number must contain 10 to 15 digits",
    })
    .optional(),
  whatsapp: z
    .string()
    .trim()
    .refine((v) => !v || (v.replace(/\D/g, "").length >= 10 && v.replace(/\D/g, "").length <= 15), {
      message: "WhatsApp number must contain 10 to 15 digits",
    })
    .optional()
    .nullable(),
  email: z.string().trim().email().toLowerCase().optional().or(z.literal("")),
  source: z.enum(LEAD_SOURCES).optional(),
  projectScope: z.string().trim().min(2).max(500).optional(),
  interestedService: z.string().trim().min(2).max(500).optional(),
  leadValue: optionalFiniteNonNegativeNumber,
  estimatedBudget: optionalFiniteNonNegativeNumber,
  expectedRevenue: optionalFiniteNonNegativeNumber,
  expectedValue: optionalFiniteNonNegativeNumber,
  leadPriority: z.enum(LEAD_PRIORITIES).optional(),
  priority: z.enum(LEAD_PRIORITIES).optional(),
  stage: z.enum(LEAD_STAGES).optional(),
  status: z.enum(LEAD_STAGES).optional(),
  gstNo: z.string().trim().max(30).optional().nullable(),
  remarks: z.string().trim().max(2000).optional().nullable(),
  lostReason: z.string().trim().max(500).optional().nullable(),
  nextFollowupAt: optionalDateSchema.optional(),
  assignedSalespersonId: z.string().trim().optional().nullable(),
});

export const leadImportRowSchema = z.object({
  clientName: z.string().trim().min(2, "Company name required").max(160),
  contactPerson: z.string().trim().min(2, "Contact person required").max(120),
  phone: z
    .string()
    .trim()
    .refine((v) => v.replace(/\D/g, "").length >= 10 && v.replace(/\D/g, "").length <= 15, {
      message: "Phone must have 10–15 digits",
    }),
  whatsapp: z.string().trim().max(20).optional().nullable(),
  email: z.string().trim().email("Invalid email").toLowerCase().optional().or(z.literal("")),
  source: z.enum(LEAD_SOURCES).default("OTHER"),
  projectScope: z.string().trim().min(2).max(500).default("General inquiry"),
  leadValue: finiteNonNegativeNumber.default(0),
  leadPriority: z.enum(LEAD_PRIORITIES).default("MEDIUM"),
  gstNo: z.string().trim().max(30).optional().nullable(),
  remarks: z.string().trim().max(2000).optional().nullable(),
});

export const leadImportPayloadSchema = z.object({
  leads: z.array(z.record(z.string(), z.unknown())).min(1, "At least one lead row is required").max(500, "Maximum 500 leads per import"),
  assignedSalespersonId: z.string().trim().optional().nullable(),
});

export const clientSchema = z.object({
  companyName: z.string().trim().min(2, "Company name is required").max(160),
  email: z.string().trim().email("Valid email is required").toLowerCase(),
  phone: z
    .string()
    .trim()
    .refine((v) => v.replace(/\D/g, "").length >= 10 && v.replace(/\D/g, "").length <= 15, {
      message: "Valid phone number (10–15 digits) is required",
    }),
  contactPerson: z.string().trim().min(2, "Contact person is required").max(120),
  billingAddress: z.string().trim().max(400).optional().nullable(),
  taxId: z.string().trim().max(40).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
  industry: z.string().trim().max(120).optional(),
  totalBilling: finiteNonNegativeNumber.default(0),
});

export const clientUpdateSchema = z.object({
  companyName: z.string().trim().min(2).max(160).optional(),
  email: z.string().trim().email().toLowerCase().optional(),
  phone: z
    .string()
    .trim()
    .refine((v) => v.replace(/\D/g, "").length >= 10 && v.replace(/\D/g, "").length <= 15, {
      message: "Phone must contain 10 to 15 digits",
    })
    .optional(),
  billingAddress: z.string().trim().max(400).optional().nullable(),
  taxId: z.string().trim().max(40).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
  totalBusiness: optionalFiniteNonNegativeNumber,
  outstandingBalance: optionalFiniteNonNegativeNumber,
});

export const clientWebsiteCreateSchema = z.object({
  clientName: z.string().trim().min(2, "Client name is required").max(160),
  mobileNumber: z
    .string()
    .trim()
    .transform((v) => v.replace(/\D/g, ""))
    .refine((v) => v.length === 10, "Mobile number must be exactly 10 digits"),
  dateOfDevelopment: optionalDateSchema.optional(),
  websiteLink: safeUrlSchema,
  websiteDetails: z.string().trim().max(2000).optional().nullable(),
  price: finiteNonNegativeNumber.default(0),
  serverDate: optionalDateSchema.optional(),
  serverPrice: finiteNonNegativeNumber.default(0),
  status: z.enum(["ACTIVE", "INACTIVE", "EXPIRED", "RENEWED"]).default("ACTIVE"),
});

export const clientWebsiteUpdateSchema = clientWebsiteCreateSchema.partial();

export const projectCreateSchema = z.object({
  name: z.string().trim().min(2, "Project name is required").max(200),
  clientId: z.string().trim().min(1).optional(),
  clientName: z.string().trim().min(2).max(160).optional(),
  clientEmail: z.string().trim().email().toLowerCase().optional(),
  clientPhone: z.string().trim().max(20).optional(),
  description: z.string().trim().max(3000).optional().nullable(),
  scopeText: z.string().trim().max(5000).optional().nullable(),
  contractValue: finiteNonNegativeNumber.default(0),
  status: z
    .enum(["DRAFT", "PLANNING", "IN_PROGRESS", "ON_HOLD", "COMPLETED", "CANCELLED"])
    .default("PLANNING"),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).default("MEDIUM"),
  startDate: optionalDateSchema.optional(),
  targetDeadline: optionalDateSchema.optional(),
  stagingUrl: safeUrlSchema,
  liveUrl: safeUrlSchema,
  designUrl: safeUrlSchema,
  assigneeId: z.string().trim().optional(),
});

export const projectUpdateSchema = z.object({
  name: z.string().trim().min(2).max(200).optional(),
  description: z.string().trim().max(3000).optional().nullable(),
  scopeText: z.string().trim().max(5000).optional().nullable(),
  status: z
    .enum(["DRAFT", "PLANNING", "IN_PROGRESS", "ON_HOLD", "COMPLETED", "CANCELLED"])
    .optional(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).optional(),
  progressPercentage: z.preprocess(
    (v) => (v === undefined ? undefined : Number(v)),
    z.number().finite().min(0).max(100).optional()
  ),
  contractValue: optionalFiniteNonNegativeNumber,
  targetDeadline: optionalDateSchema.optional(),
  stagingUrl: safeUrlSchema,
  liveUrl: safeUrlSchema,
  designUrl: safeUrlSchema,
});

export const taskCreateSchema = z.object({
  title: z.string().trim().min(2, "Task title is required").max(240),
  description: z.string().trim().max(3000).optional().nullable(),
  assignedToId: z.string().trim().optional().nullable(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).default("MEDIUM"),
  status: z
    .enum(["PLANNING", "TODO", "IN_PROGRESS", "REVIEW", "BLOCKED", "COMPLETED", "DONE", "ARCHIVED"])
    .default("PLANNING"),
  isMostImportant: z.boolean().default(false),
  deadline: optionalDateSchema.optional(),
  estimatedHours: finiteNonNegativeNumber.default(0),
});

export const taskUpdateSchema = taskCreateSchema.partial();

export const quoteItemSchema = z.object({
  id: z.string().optional(),
  description: z.string().trim().min(1, "Line item description required").max(300),
  qty: z.coerce.number().finite().positive("Quantity must be > 0").max(100_000),
  rate: z.coerce.number().finite().nonnegative("Rate cannot be negative").max(1_000_000_000),
});

export const quoteCreateSchema = z.object({
  leadId: z.string().trim().optional().nullable(),
  clientId: z.string().trim().optional().nullable(),
  clientName: z.string().trim().min(2, "Client name is required").max(160),
  title: z.string().trim().min(2, "Proposal title is required").max(200),
  taxRate: z.coerce.number().finite().min(0).max(100).default(18),
  items: z.array(quoteItemSchema).min(1, "At least one deliverable line item is required").max(100),
  validUntil: optionalDateSchema.optional(),
  notes: z.string().trim().max(2000).optional().nullable(),
});

export const quoteUpdateSchema = z.object({
  title: z.string().trim().min(2).max(200).optional(),
  clientName: z.string().trim().min(2).max(160).optional(),
  taxRate: z.coerce.number().finite().min(0).max(100).optional(),
  items: z.array(quoteItemSchema).min(1).max(100).optional(),
  status: z.enum(["DRAFT", "SENT", "ACCEPTED", "REJECTED", "EXPIRED"]).optional(),
  validUntil: optionalDateSchema.optional(),
  notes: z.string().trim().max(2000).optional().nullable(),
});

export const invoiceCreateSchema = z.object({
  projectId: z.string().trim().min(1, "Project is required"),
  title: z.string().trim().min(2, "Milestone/Invoice title is required").max(240),
  amount: z.coerce.number().finite().positive("Amount must be greater than 0").max(1_000_000_000),
  taxRate: z.coerce.number().finite().min(0).max(100).default(18),
  dueDate: optionalDateSchema.refine((v) => v !== null, "Valid due date is required"),
  notes: z.string().trim().max(1000).optional().nullable(),
});

export const invoiceUpdateSchema = z.object({
  status: z.enum(["UNPAID", "PAID", "OVERDUE", "CANCELLED"]),
});

export function parsePaginationParams(url: string, defaultLimit = 50, maxLimit = 100) {
  const { searchParams } = new URL(url);
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
  const limit = Math.min(maxLimit, Math.max(1, parseInt(searchParams.get("limit") || String(defaultLimit), 10) || defaultLimit));
  return { page, limit, skip: (page - 1) * limit, searchParams };
}
