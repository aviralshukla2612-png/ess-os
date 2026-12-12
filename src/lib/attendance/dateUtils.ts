/**
 * Timezone and Date Utilities for ESS OS Attendance
 * Standardized strictly on Asia/Kolkata (IST: UTC+5:30)
 */

export const IST_TIMEZONE = "Asia/Kolkata";
export const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;
export const STANDARD_SHIFT_START_HOUR = 10;
export const STANDARD_SHIFT_START_MINUTE = 10; // Default 10:00 AM + 10m grace (10:10 AM IST cutoff)
export const SECOND_HALF_CUTOFF_HOUR = 14; // 2:00 PM IST cutoff for automatic 2nd-half (HALF_DAY)
export const SECOND_HALF_CUTOFF_MINUTE = 0;
export const ALLOWED_BREAK_MINUTES = 55;

export function parseTimeHHMM(value: string | undefined | null, fallbackH: number, fallbackM: number): { hour: number; minute: number } {
  if (!value) return { hour: fallbackH, minute: fallbackM };
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return { hour: fallbackH, minute: fallbackM };
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return { hour: fallbackH, minute: fallbackM };
  return { hour: h, minute: m };
}

/**
 * Computes UTC Date corresponding to a specific HH:MM in IST on the calendar day of `referenceDate`.
 */
export function getISTDateTimeAt(referenceDate: Date, hour: number, minute: number): Date {
  const dateKey = getISTDateString(referenceDate);
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day, hour, minute, 0, 0) - IST_OFFSET_MS);
}

/**
 * Work-related pauses (Client Calls / Meetings) do not count against the 55-minute Lunch+Tea cap.
 */
export function isNonPenaltyBreak(statusType?: string | null, notes?: string | null): boolean {
  const combined = `${statusType || ""} ${notes || ""}`.toLowerCase();
  return (
    statusType === "CLIENT_CALL" ||
    statusType === "MEETING" ||
    combined.includes("client call") ||
    combined.includes("client_call") ||
    combined.includes("meeting")
  );
}

/**
 * Validates that a YYYY-MM-DD string represents a real calendar date (rejects 2026-02-31, etc.).
 */
export function isValidCalendarDateString(dateStr: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

/**
 * Returns YYYY-MM-DD formatted string in IST using deterministic UTC+5:30 arithmetic.
 */
export function getISTDateString(d: Date = new Date()): string {
  const ist = new Date(d.getTime() + IST_OFFSET_MS);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, "0");
  const day = String(ist.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/**
 * Returns current IST year and 1-indexed month.
 */
export function getCurrentISTYearMonth(now: Date = new Date()): { year: number; month: number } {
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  return {
    year: ist.getUTCFullYear(),
    month: ist.getUTCMonth() + 1,
  };
}

/**
 * Given a date string (YYYY-MM-DD or full ISO timestamp) or Date object,
 * returns UTC Date objects for 00:00:00.000 IST and 23:59:59.999 IST.
 */
export function getISTDayRange(input?: string | Date): { startOfDay: Date; endOfDay: Date; dateKey: string } {
  let dateStr: string;
  if (!input) {
    dateStr = getISTDateString(new Date());
  } else if (typeof input === "string") {
    const trimmed = input.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      if (!isValidCalendarDateString(trimmed)) {
        throw new Error(`Invalid calendar date: ${trimmed}`);
      }
      dateStr = trimmed;
    } else {
      // Full ISO timestamp — convert to IST calendar date rather than string-splitting UTC date
      const parsed = new Date(trimmed);
      if (Number.isNaN(parsed.getTime())) {
        throw new Error(`Invalid date value: ${trimmed}`);
      }
      dateStr = getISTDateString(parsed);
    }
  } else {
    if (Number.isNaN(input.getTime())) {
      throw new Error("Invalid Date instance");
    }
    dateStr = getISTDateString(input);
  }

  const [year, month, day] = dateStr.split("-").map(Number);
  const startOfDay = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0) - IST_OFFSET_MS);
  const endOfDay = new Date(Date.UTC(year, month - 1, day, 23, 59, 59, 999) - IST_OFFSET_MS);

  return { startOfDay, endOfDay, dateKey: dateStr };
}

/**
 * Returns UTC range for an entire month in IST (month is 1-indexed: 1 = Jan .. 12 = Dec).
 */
export function getISTMonthRange(
  year: number,
  month: number
): { startOfMonth: Date; endOfMonth: Date; totalDays: number } {
  const totalDays = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const startOfMonth = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0) - IST_OFFSET_MS);
  const endOfMonth = new Date(Date.UTC(year, month - 1, totalDays, 23, 59, 59, 999) - IST_OFFSET_MS);

  return { startOfMonth, endOfMonth, totalDays };
}

/**
 * Extract IST calendar/clock components deterministically (UTC+5:30).
 */
export function getISTDateParts(d: Date | string | null | undefined = new Date()): {
  year: number;
  month: number;
  day: number;
  hours: number;
  minutes: number;
  seconds: number;
} | null {
  if (!d) return null;
  const parsed = new Date(d);
  if (Number.isNaN(parsed.getTime())) return null;
  const ist = new Date(parsed.getTime() + IST_OFFSET_MS);
  return {
    year: ist.getUTCFullYear(),
    month: ist.getUTCMonth() + 1,
    day: ist.getUTCDate(),
    hours: ist.getUTCHours(),
    minutes: ist.getUTCMinutes(),
    seconds: ist.getUTCSeconds(),
  };
}

/**
 * Format a Date object or timestamp string to "hh:mm AM/PM" string in IST.
 */
export function formatTimeIST(d: Date | string | null | undefined): string {
  if (!d) return "--:--";
  if (typeof d === "string" && /^\d{1,2}:\d{2}\s*(AM|PM)$/i.test(d.trim())) {
    return d.trim();
  }
  const parts = getISTDateParts(d);
  if (!parts) return typeof d === "string" ? d : "--:--";
  const ampm = parts.hours >= 12 ? "PM" : "AM";
  const hours12 = parts.hours % 12 || 12;
  return `${String(hours12).padStart(2, "0")}:${String(parts.minutes).padStart(2, "0")} ${ampm}`;
}

/**
 * Format a Date object or ISO string strictly in Asia/Kolkata (IST).
 */
export function formatDateIST(
  d: Date | string | null | undefined,
  options: Intl.DateTimeFormatOptions = { day: "2-digit", month: "short", year: "numeric" }
): string {
  if (!d) return "—";
  const parsed = new Date(d);
  if (Number.isNaN(parsed.getTime())) return typeof d === "string" ? d : "—";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: IST_TIMEZONE,
    ...options,
  }).format(parsed);
}

/**
 * Format date + time together strictly in IST (avoids ICU 24:xx midnight quirks).
 */
export function formatDateTimeIST(d: Date | string | null | undefined, includeYear = false): string {
  if (!d) return "—";
  const parsed = new Date(d);
  if (Number.isNaN(parsed.getTime())) return typeof d === "string" ? d : "—";
  const datePart = formatDateIST(parsed, includeYear
    ? { day: "2-digit", month: "short", year: "numeric" }
    : { day: "2-digit", month: "short" });
  return `${datePart}, ${formatTimeIST(parsed)}`;
}

/**
 * Deterministic late arrival check in IST (avoids ICU 24:xx midnight formatting bugs).
 */
export function isLateArrival(
  punchIn: Date | string,
  cutoffHour = STANDARD_SHIFT_START_HOUR,
  cutoffMinute = STANDARD_SHIFT_START_MINUTE
): boolean {
  const parts = getISTDateParts(punchIn);
  if (!parts) return false;
  if (parts.hours > cutoffHour) return true;
  if (parts.hours === cutoffHour && parts.minutes > cutoffMinute) return true;
  return false;
}

/**
 * Deterministic 2nd-half (HALF_DAY) arrival check in IST:
 * Punch-ins after 2:00 PM IST (14:01+) automatically count as 2nd Half.
 */
export function isSecondHalfArrival(
  punchIn: Date | string,
  cutoffHour = SECOND_HALF_CUTOFF_HOUR,
  cutoffMinute = SECOND_HALF_CUTOFF_MINUTE
): boolean {
  const parts = getISTDateParts(punchIn);
  if (!parts) return false;
  if (parts.hours > cutoffHour) return true;
  if (parts.hours === cutoffHour && parts.minutes > cutoffMinute) return true;
  return false;
}

/**
 * Canonical worked-minutes calculation used across check-out, early approval, auto-close, and listings.
 * Merges overlapping break intervals clamped strictly inside [punchIn, punchOut],
 * and applies the standard 55-minute company break allowance.
 */
export function calculateNetWorkAndBreakMinutes(
  punchIn: Date,
  punchOut: Date,
  breakEvents: Array<{ startedAt: Date; endedAt: Date | null; statusType?: string | null; notes?: string | null }>
): { elapsedMinutes: number; breakMinutes: number; netWorkMinutes: number } {
  const startMs = new Date(punchIn).getTime();
  const endMs = Math.max(startMs, new Date(punchOut).getTime());
  const elapsedMinutes = Math.max(0, Math.floor((endMs - startMs) / 60_000));

  // Clamp and merge overlapping penalty break intervals inside [startMs, endMs]
  // Work-related Client Calls & Meetings are excluded from the 55-minute Lunch+Tea deduction.
  const intervals = breakEvents
    .filter((b) => !isNonPenaltyBreak(b.statusType, b.notes))
    .map((b) => {
      const bStart = Math.max(startMs, new Date(b.startedAt).getTime());
      const rawEnd = b.endedAt ? new Date(b.endedAt).getTime() : endMs;
      const bEnd = Math.min(endMs, rawEnd);
      return bEnd > bStart ? ([bStart, bEnd] as [number, number]) : null;
    })
    .filter((pair): pair is [number, number] => pair !== null)
    .sort((a, b) => a[0] - b[0]);

  const merged: Array<[number, number]> = [];
  for (const [s, e] of intervals) {
    if (merged.length === 0 || s > merged[merged.length - 1][1]) {
      merged.push([s, e]);
    } else {
      merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], e);
    }
  }

  const totalBreakMs = merged.reduce((sum, [s, e]) => sum + (e - s), 0);
  const breakMinutes = Math.max(0, Math.floor(totalBreakMs / 60_000));
  const excessBreakMinutes = Math.max(0, breakMinutes - ALLOWED_BREAK_MINUTES);
  const netWorkMinutes = Math.max(0, elapsedMinutes - excessBreakMinutes);

  return { elapsedMinutes, breakMinutes, netWorkMinutes };
}
