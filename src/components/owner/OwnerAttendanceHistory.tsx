"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Clock,
  Trash2,
  Coffee,
  FileDown,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
} from "lucide-react";
import { CalendarDatePicker } from "@/components/ui/CalendarDatePicker";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { AttendanceAiAssistant } from "@/components/attendance/AttendanceAiAssistant";
import { useToast } from "@/components/ui/Toast";
import { apiUrl } from "@/lib/config";
import { getISTDateString, formatTimeIST } from "@/lib/attendance/dateUtils";

function getTodayISTDate(): string {
  return getISTDateString();
}

export function OwnerAttendanceHistory({
  inspectedEmployee = "ALL",
  onSelectEmployee,
}: {
  inspectedEmployee?: string;
  onSelectEmployee?: (employeeId: string) => void;
}) {
  const { showToast } = useToast();
  const [attendanceRecords, setAttendanceRecords] = useState<any[]>([]);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [department, setDepartment] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [limit] = useState(15);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);

  const [selectedBreaks, setSelectedBreaks] = useState<any[]>([]);
  const [isBreakSheetOpen, setIsBreakSheetOpen] = useState(false);
  const [selectedEmployeeName, setSelectedEmployeeName] = useState("");
  const [isAiOpen, setIsAiOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  useEffect(() => {
    const today = getTodayISTDate();
    setStartDate(today);
    setEndDate(today);
  }, []);

  useEffect(() => {
    setPage(1);
  }, [inspectedEmployee, startDate, endDate, department, statusFilter]);

  useEffect(() => {
    if (!startDate || !endDate) return;

    const controller = new AbortController();

    const fetchHistory = async () => {
      setLoading(true);
      try {
        const queryParams = new URLSearchParams();
        if (inspectedEmployee && inspectedEmployee !== "ALL") {
          queryParams.append("employeeId", inspectedEmployee);
        }
        if (startDate) queryParams.append("startDate", startDate);
        if (endDate) queryParams.append("endDate", endDate);
        if (department && department !== "ALL") queryParams.append("departmentId", department);
        if (statusFilter && statusFilter !== "ALL") queryParams.append("status", statusFilter);
        queryParams.append("page", page.toString());
        queryParams.append("limit", limit.toString());

        const res = await fetch(apiUrl(`/api/attendance?${queryParams.toString()}`), {
          signal: controller.signal,
        });
        const json = await res.json();

        if (json.success && Array.isArray(json.data)) {
          setAttendanceRecords(json.data);
          if (json.pagination) {
            setTotalPages(json.pagination.totalPages || 1);
            setTotalRecords(json.pagination.total || json.data.length);
          }
        }
      } catch (e: unknown) {
        if (e instanceof Error && e.name === "AbortError") return;
      } finally {
        setLoading(false);
      }
    };

    fetchHistory();

    return () => {
      controller.abort();
    };
  }, [inspectedEmployee, startDate, endDate, department, statusFilter, page, limit]);

  const executeDelete = async (id: string) => {
    try {
      const res = await fetch(apiUrl(`/api/attendance/history/${id}`), {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setAttendanceRecords((prev) => prev.filter((record) => record.id !== id));
        setTotalRecords((c) => Math.max(0, c - 1));
        showToast("Attendance record deleted.", "success");
      } else {
        showToast(data.error || "Failed to delete record.", "error");
      }
    } catch {
      showToast("Error deleting attendance record.", "error");
    }
  };

  const handleDownloadPdf = async () => {
    setDownloadingPdf(true);
    try {
      const params = new URLSearchParams();
      if (startDate) params.append("startDate", startDate);
      if (endDate) params.append("endDate", endDate);
      if (inspectedEmployee && inspectedEmployee !== "ALL") {
        params.append("employeeId", inspectedEmployee);
      }
      if (department && department !== "ALL") params.append("departmentId", department);

      const url = apiUrl(`/api/attendance/reports/pdf?${params.toString()}`);
      const res = await fetch(url);
      if (!res.ok) throw new Error("Failed to generate PDF");

      const blob = await res.blob();
      const downloadUrl = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = downloadUrl;
      a.download = `attendance-report-${startDate || "all"}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(downloadUrl);
    } catch {
      showToast("Error downloading attendance PDF report.", "error");
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-6 md:p-8 space-y-6">
      <ConfirmModal
        isOpen={Boolean(deleteTargetId)}
        onClose={() => setDeleteTargetId(null)}
        onConfirm={() => {
          if (deleteTargetId) void executeDelete(deleteTargetId);
        }}
        title="Delete Attendance Record"
        message="Permanently delete this attendance shift record? This action is recorded in the audit log."
        confirmText="Delete Record"
        isDestructive
      />

      {/* Top Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-4 gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <h3 className="font-bold text-lg text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
              <Clock className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              Workforce Attendance &amp; Audit History
            </h3>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800">
              {totalRecords} Total Shifts
            </span>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Real-time verified punch logs, work durations, and break timelines.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setIsAiOpen(true)}
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 text-white font-bold text-xs transition-all"
          >
            <span>Ask AI Assistant</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={downloadingPdf || loading}
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:border-blue-500 font-bold text-xs shadow-xs transition-all disabled:opacity-50"
          >
            <FileDown className="w-3.5 h-3.5 text-blue-500" />
            <span>{downloadingPdf ? "Exporting PDF..." : "Export PDF"}</span>
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-zinc-50/70 dark:bg-zinc-900 p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="text-zinc-500 font-medium">Dept:</span>
            <select
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl px-2.5 py-1.5 text-xs text-zinc-900 dark:text-zinc-100 font-semibold focus:outline-hidden"
            >
              <option value="ALL">All Departments</option>
              <option value="Engineering">Engineering</option>
              <option value="Sales">Sales</option>
              <option value="Design">Design</option>
              <option value="Quality Assurance">Quality Assurance</option>
              <option value="Management">Management</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-zinc-500 font-medium">Status:</span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl px-2.5 py-1.5 text-xs text-zinc-900 dark:text-zinc-100 font-semibold focus:outline-hidden"
            >
              <option value="ALL">All Statuses</option>
              <option value="PRESENT">Present</option>
              <option value="COMPLETED">Completed</option>
              <option value="LATE">Late Arrivals</option>
              <option value="EARLY_OUT">Early Out</option>
              <option value="HALF_DAY">Half Day</option>
              <option value="ON_LEAVE">On Leave</option>
              <option value="ABSENT">Absent</option>
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <CalendarDatePicker
            startDate={startDate}
            endDate={endDate}
            align="right"
            onDateChange={(start, end) => {
              setStartDate(start);
              setEndDate(end);
            }}
          />
        </div>
      </div>

      {/* Attendance Table */}
      <div className="overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-800">
        <table className="w-full text-left text-xs">
          <thead className="text-zinc-500 dark:text-zinc-400 uppercase font-mono tracking-wider bg-zinc-50 dark:bg-[#111113]">
            <tr>
              <th className="p-3 font-semibold">Employee</th>
              <th className="p-3 font-semibold">Department</th>
              <th className="p-3 font-semibold">Date</th>
              <th className="p-3 font-semibold">Punch In</th>
              <th className="p-3 font-semibold">Punch Out</th>
              <th className="p-3 font-semibold">Status</th>
              <th className="p-3 font-semibold">Work Hours</th>
              <th className="p-3 font-semibold text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {loading ? (
              <tr>
                <td colSpan={8} className="p-8 text-center text-zinc-500 font-medium">
                  Loading verified attendance records...
                </td>
              </tr>
            ) : attendanceRecords.length === 0 ? (
              <tr>
                <td colSpan={8} className="p-8 text-center text-zinc-500 dark:text-zinc-400 font-medium">
                  <div className="max-w-xs mx-auto space-y-2">
                    <AlertCircle className="w-8 h-8 text-zinc-400 mx-auto" />
                    <div>No attendance records found matching this criteria.</div>
                    <p className="text-[11px] text-zinc-400">
                      Try adjusting the date range or filters above.
                    </p>
                  </div>
                </td>
              </tr>
            ) : (
              attendanceRecords.map((record) => {
                const empName = record.employeeName || record.employee?.user?.name || "Unknown";
                const empCode = record.employeeCode || record.employee?.employeeIdCode || "";
                const dept = record.department || record.employee?.user?.department || "General";

                return (
                  <tr
                    key={record.id}
                    className="hover:bg-zinc-50 dark:hover:bg-zinc-800/30 transition-colors"
                  >
                    <td className="p-3 font-bold text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                      {onSelectEmployee && (record.employeeId || record.employee?.id) ? (
                        <button
                          type="button"
                          onClick={() => onSelectEmployee(record.employeeId || record.employee?.id)}
                          className="hover:text-blue-600 dark:hover:text-blue-400 hover:underline transition-colors inline-flex items-center gap-1.5 text-left"
                        >
                          <div className="w-6 h-6 rounded-md bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 text-white font-bold text-[10px] flex items-center justify-center shrink-0">
                            {(empName || "E").charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <div>{empName}</div>
                            {empCode && (
                              <div className="text-[10px] font-mono text-zinc-400">{empCode}</div>
                            )}
                          </div>
                        </button>
                      ) : (
                        <Link
                          href={`/employees/${record.employeeId || record.employee?.id || ""}`}
                          className="hover:text-blue-600 dark:hover:text-blue-400 hover:underline transition-colors inline-flex items-center gap-1.5"
                        >
                          <div className="w-6 h-6 rounded-md bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 text-white font-bold text-[10px] flex items-center justify-center shrink-0">
                            {(empName || "E").charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <div>{empName}</div>
                            {empCode && (
                              <div className="text-[10px] font-mono text-zinc-400">{empCode}</div>
                            )}
                          </div>
                        </Link>
                      )}
                    </td>
                    <td className="p-3 text-zinc-600 dark:text-zinc-300 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-[10px] font-medium text-zinc-600 dark:text-zinc-400">
                        {dept}
                      </span>
                    </td>
                    <td className="p-3 font-medium text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                      {record.date}
                    </td>
                    <td className="p-3 text-zinc-600 dark:text-zinc-300 font-mono">
                      {record.punchIn || "--:--"}
                    </td>
                    <td className="p-3 text-zinc-600 dark:text-zinc-300 font-mono">
                      {record.punchOut || "--:--"}
                    </td>
                    <td className="p-3">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                          record.status === "HALF_DAY" || record.isSecondHalf
                            ? "bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300"
                            : (record.status === "PRESENT" || record.status === "COMPLETED") && !record.isLate
                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400"
                            : record.status === "LATE" || record.isLate
                            ? "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400"
                            : "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                        }`}
                      >
                        {record.status === "HALF_DAY" || record.isSecondHalf
                          ? "2ND HALF"
                          : record.isLate && record.status === "PRESENT"
                          ? "LATE"
                          : record.status}
                      </span>
                    </td>
                    <td className="p-3 font-mono font-bold text-blue-600 dark:text-blue-400 whitespace-nowrap">
                      {record.workHours ||
                        `${Math.floor((record.totalMinutes || 0) / 60)}h ${(record.totalMinutes || 0) % 60}m`}
                    </td>
                    <td className="p-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedBreaks(record.breakEvents || []);
                            setSelectedEmployeeName(empName);
                            setIsBreakSheetOpen(true);
                          }}
                          className="p-1.5 text-zinc-500 hover:text-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-500/10 rounded transition-colors"
                          title="View Break Details"
                        >
                          <Coffee className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTargetId(record.id)}
                          className="p-1.5 text-red-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-500/10 rounded transition-colors"
                          title="Delete Record"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 text-xs text-zinc-500">
        <div>
          Showing page{" "}
          <span className="font-bold text-zinc-800 dark:text-zinc-200">{page}</span> of{" "}
          <span className="font-bold text-zinc-800 dark:text-zinc-200">{totalPages}</span> (
          {totalRecords} records)
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1 || loading}
            className="flex items-center gap-1 px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:border-blue-500 disabled:opacity-40 disabled:cursor-not-allowed transition-all font-medium"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            Previous
          </button>
          <button
            type="button"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages || loading}
            className="flex items-center gap-1 px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:border-blue-500 disabled:opacity-40 disabled:cursor-not-allowed transition-all font-medium"
          >
            Next
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Break Details Sheet */}
      <BottomSheet
        isOpen={isBreakSheetOpen}
        onClose={() => setIsBreakSheetOpen(false)}
        title="Break Details"
        subtitle={`Breaks for ${selectedEmployeeName}`}
      >
        <div className="space-y-3 mt-2 max-h-[60vh] overflow-y-auto">
          {selectedBreaks.length === 0 ? (
            <div className="p-4 text-center text-zinc-500 dark:text-zinc-400 text-xs">
              No breaks recorded for this day.
            </div>
          ) : (
            selectedBreaks.map((b) => {
              const fmt = (dateStr: string) =>
                dateStr ? `${formatTimeIST(dateStr)}` : "--";
              const duration = b.endedAt
                ? Math.round(
                    (new Date(b.endedAt).getTime() - new Date(b.startedAt).getTime()) / 60000
                  )
                : "Ongoing";
              return (
                <div
                  key={b.id}
                  className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-100 dark:border-zinc-800 text-xs flex justify-between items-center"
                >
                  <div className="space-y-1">
                    <div className="font-bold text-zinc-700 dark:text-zinc-300 capitalize">
                      {(b.statusType || "break").toLowerCase()}
                    </div>
                    <div className="text-zinc-500 dark:text-zinc-400 font-mono">
                      {fmt(b.startedAt)} - {fmt(b.endedAt)}
                    </div>
                  </div>
                  <div className="font-mono font-bold text-blue-600 dark:text-blue-400">
                    {duration} {typeof duration === "number" ? "mins" : ""}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </BottomSheet>

      <AttendanceAiAssistant isOpen={isAiOpen} onClose={() => setIsAiOpen(false)} />
    </div>
  );
}
