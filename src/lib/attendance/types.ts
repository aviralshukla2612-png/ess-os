import { z } from "zod";
import { isValidCalendarDateString } from "./dateUtils";

const calendarDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date format (expected YYYY-MM-DD)")
  .refine(isValidCalendarDateString, "Invalid calendar date");

export const ATTENDANCE_STATUS_VALUES = [
  "PRESENT",
  "ABSENT",
  "ON_LEAVE",
  "LATE",
  "HALF_DAY",
  "EARLY_OUT",
  "PENDING",
  "COMPLETED",
] as const;

export const ALLOWED_BREAK_TYPES = [
  "BREAK",
  "LUNCH",
  "Lunch",
  "TEA",
  "Tea",
  "TEA_BREAK",
  "CLIENT_CALL",
  "Client Call",
  "MEETING",
  "Meeting",
  "PERSONAL",
] as const;

export function normalizeBreakType(raw?: string | null): string {
  if (!raw) return "BREAK";
  const key = raw.trim().toLowerCase();
  if (key === "lunch") return "LUNCH";
  if (key === "tea" || key === "tea_break" || key === "tea break") return "TEA";
  if (key === "client call" || key === "client_call" || key === "call") return "CLIENT_CALL";
  if (key === "meeting") return "MEETING";
  if (key === "personal") return "PERSONAL";
  if ((ALLOWED_BREAK_TYPES as readonly string[]).includes(raw.trim())) return raw.trim().toUpperCase();
  return "BREAK";
}

export function formatBreakLabel(statusType?: string | null, notes?: string | null): string {
  const combined = `${statusType || ""} ${notes || ""}`.toLowerCase();
  if (statusType === "LUNCH" || combined.includes("lunch")) return "Lunch";
  if (statusType === "TEA" || statusType === "TEA_BREAK" || combined.includes("tea")) return "Tea";
  if (statusType === "CLIENT_CALL" || combined.includes("client call") || combined.includes("client_call")) return "Client Call";
  if (statusType === "MEETING" || combined.includes("meeting")) return "Meeting";
  return "Break";
}

/**
 * Attendance Query Validation Schema
 */
export const AttendanceQuerySchema = z
  .object({
    date: calendarDateSchema.optional(),
    startDate: calendarDateSchema.optional(),
    endDate: calendarDateSchema.optional(),
    employeeId: z.string().trim().max(100).optional(),
    departmentId: z.string().trim().max(100).optional(),
    status: z.enum(ATTENDANCE_STATUS_VALUES).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    sortBy: z.enum(["date", "punchIn", "punchOut", "totalMinutes"]).default("date"),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
  })
  .refine(
    (data) => {
      if (data.startDate && data.endDate) {
        return data.startDate <= data.endDate;
      }
      return true;
    },
    {
      message: "startDate must be before or equal to endDate",
      path: ["startDate"],
    }
  );

export type AttendanceQuery = z.infer<typeof AttendanceQuerySchema>;

/**
 * Monthly Report Query Schema
 */
export const MonthlyQuerySchema = z.object({
  month: z.coerce.number().int().min(1).max(12),
  year: z.coerce.number().int().min(2000).max(2100),
  employeeId: z.string().trim().max(100).optional(),
  departmentId: z.string().trim().max(100).optional(),
  status: z.enum([...ATTENDANCE_STATUS_VALUES, "ALL"]).default("ALL"),
});

export type MonthlyQuery = z.infer<typeof MonthlyQuerySchema>;

/**
 * Check-in Request Schema (dateOffsetDays removed — server time is sole authority)
 */
export const CheckInSchema = z.object({
  notes: z.string().trim().max(500).optional(),
});

export type CheckInInput = z.infer<typeof CheckInSchema>;

/**
 * Check-out Request Schema
 */
export const CheckOutSchema = z.object({
  reason: z.string().trim().max(500).optional(),
  notes: z.string().trim().max(500).optional(),
});

export type CheckOutInput = z.infer<typeof CheckOutSchema>;

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  pagination?: PaginationMeta;
  error?: string;
  details?: unknown;
}
