"use client";

import React, { useState, useEffect } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { useWorkClock } from "@/lib/workClockContext";
import { useSession } from "next-auth/react";
import { useToast } from "@/components/ui/Toast";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { OwnerBreakDashboard } from "@/components/owner/OwnerBreakDashboard";
import { OwnerAttendanceHistory } from "@/components/owner/OwnerAttendanceHistory";
import { OwnerHolidayManager } from "@/components/owner/OwnerHolidayManager";
import { EmployeeInspectorDrawer } from "@/components/owner/EmployeeInspectorDrawer";
import { CalendarDatePicker } from "@/components/ui/CalendarDatePicker";
import { AttendanceAiAssistant } from "@/components/attendance/AttendanceAiAssistant";
import { apiUrl } from "@/lib/config";
import {
  formatTimeIST,
  formatDateIST,
  getISTDateString,
  getISTDateParts,
} from "@/lib/attendance/dateUtils";
import {
  Clock,
  Play,
  Coffee,
  Power,
  MapPin,
  Laptop,
  CheckCircle2,
  Sliders,
  Zap,
  ShieldCheck,
  Phone,
  ChevronDown,
  Check,
  Users,
  Hourglass,
} from "lucide-react";

const CustomStaffDropdown = ({ employees, value, onChange }: any) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const selectedEmp = value === "ALL" ? null : employees.find((e: any) => e.id === value);

  return (
    <div className="relative" ref={dropdownRef}>
      <button 
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-3 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-700/80 rounded-xl px-3.5 py-2.5 hover:border-blue-500/50 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-all shadow-sm group min-w-[200px]"
      >
        <div className="flex items-center gap-2.5 flex-1">
          {selectedEmp ? (
            <div className="w-7 h-7 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 text-white font-bold text-xs flex items-center justify-center">
              {(selectedEmp.name || "E").charAt(0).toUpperCase()}
            </div>
          ) : (
            <div className="w-7 h-7 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
          )}
          <div className="text-left flex-1">
            <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
              {selectedEmp ? selectedEmp.name : "All Employees"}
            </div>
            <div className="text-[10px] font-medium text-zinc-500">
              {selectedEmp ? selectedEmp.designation : "Entire Team"}
            </div>
          </div>
        </div>
        <ChevronDown className={`w-4 h-4 text-zinc-400 transition-transform duration-300 ${isOpen ? "rotate-180 text-blue-500" : ""}`} />
      </button>

      {isOpen && (
        <div className="absolute right-0 top-full mt-2 w-64 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-lg z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-200 origin-top-right">
          <div className="max-h-[320px] overflow-y-auto p-2 space-y-0.5 scrollbar-thin scrollbar-thumb-zinc-200 dark:scrollbar-thumb-zinc-800">
            <button
              onClick={() => { onChange("ALL"); setIsOpen(false); }}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left transition-all ${
                value === "ALL" ? "bg-blue-50/80 dark:bg-blue-500/10" : "hover:bg-zinc-50 dark:hover:bg-zinc-800/60"
              }`}
            >
              <div className="flex items-center gap-3">
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${value === "ALL" ? "bg-blue-100 dark:bg-blue-500/20 text-blue-600 dark:text-blue-400" : "bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400"}`}>
                  <Users className="w-4 h-4" />
                </div>
                <div>
                  <div className={`text-xs font-bold ${value === "ALL" ? "text-blue-600 dark:text-blue-400" : "text-zinc-900 dark:text-zinc-100"}`}>
                    All Employees
                  </div>
                  <div className="text-[10px] text-zinc-500">View entire team</div>
                </div>
              </div>
              {value === "ALL" && <Check className="w-4 h-4 text-blue-600 dark:text-blue-400" />}
            </button>
            
            <div className="h-px bg-zinc-100 dark:bg-zinc-800/60 my-2 mx-3" />

            {employees.map((emp: any) => (
              <button
                key={emp.id}
                onClick={() => { onChange(emp.id); setIsOpen(false); }}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left transition-all ${
                  value === emp.id ? "bg-blue-50/80 dark:bg-blue-500/10" : "hover:bg-zinc-50 dark:hover:bg-zinc-800/60"
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center font-semibold text-xs ${
                    value === emp.id 
                      ? "bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 text-white" 
                      : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300"
                  }`}>
                    {(emp.name || "E").charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <div className={`text-xs font-bold ${value === emp.id ? "text-blue-600 dark:text-blue-400" : "text-zinc-900 dark:text-zinc-100"}`}>
                      {emp.name}
                    </div>
                    <div className="text-[10px] text-zinc-500">{emp.designation}</div>
                  </div>
                </div>
                {value === emp.id && <Check className="w-4 h-4 text-blue-600 dark:text-blue-400" />}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default function AttendanceWorkClockPage() {
  const { data: session } = useSession();
  const role = session?.user?.role;
  const userPerms = (session?.user?.permissions as string[]) || [];
  const hasTeamAttendance = role === "OWNER" || (role === "SUB_ADMIN" && userPerms.includes("attendance"));

  const [activeTab, setActiveTab] = useState<"team" | "personal">(() => {
    if (typeof window !== "undefined") {
      const p = new URLSearchParams(window.location.search).get("view");
      if (p === "personal") return "personal";
      if (p === "team" && hasTeamAttendance) return "team";
    }
    return hasTeamAttendance ? "team" : "personal";
  });

  useEffect(() => {
    if (typeof window !== "undefined") {
      const p = new URLSearchParams(window.location.search).get("view");
      if (p === "personal") setActiveTab("personal");
      else if (p === "team" && hasTeamAttendance) setActiveTab("team");
    }
  }, [hasTeamAttendance]);
  const { showToast } = useToast();
  const {
    status,
    workSeconds,
    breakSeconds,
    breakType,
    punchInTime,
    punchOutTime,
    punchOutReason: pendingPunchOutReason,
    punchOutRequestedAt,
    requiredWorkSeconds,
    currentProject,
    currentTask,
    usedLunchSeconds,
    usedTeaSeconds,
    usedCallSeconds,
    lunchAllowanceSeconds,
    teaAllowanceSeconds,
    callAllowanceSeconds,
    simulatedGeofenceError,
    simulatedDeviceError,
    timeline,
    punchIn,
    startBreak,
    resumeWork,
    changeWork,
    punchOut,
    confirmPunchOutAnyway,
    markPunchOutPending,
    cancelPunchOutRequest,
    toggleGeofenceError,
    toggleDeviceError,
    formatHMS,
    formatHM,
    remainingWorkSeconds,
    creditedWorkSeconds,
    targetPunchOutTime,
  } = useWorkClock();

  // Bottom sheets
  const [isAiAssistantOpen, setIsAiAssistantOpen] = useState(false);
  const [isBreakSheetOpen, setIsBreakSheetOpen] = useState(false);
  const [isChangeWorkOpen, setIsChangeWorkOpen] = useState(false);
  const [isPunchOutConfirmOpen, setIsPunchOutConfirmOpen] = useState(false);
  const [isPunchingIn, setIsPunchingIn] = useState(false);
  const isPunchingInRef = React.useRef(false);
  const [timerMode, setTimerMode] = useState<"countdown" | "elapsed">("countdown");

  // Form states for change work
  const [selectedProject, setSelectedProject] = useState(currentProject);
  const [selectedTask, setSelectedTask] = useState(currentTask);
  const [punchOutReason, setPunchOutReason] = useState("");
  const [isSubmittingEarlyOut, setIsSubmittingEarlyOut] = useState(false);

  // Form states for break
  const [selectedBreakType, setSelectedBreakType] = useState("Lunch");
  const [customBreakReason, setCustomBreakReason] = useState("");

  // Owner inspection mode state
  const [inspectedEmployee, setInspectedEmployee] = useState("ALL");
  const [drawerEmployeeId, setDrawerEmployeeId] = useState<string | null>(null);
  const [employees, setEmployees] = useState<any[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<any[]>([]);

  const fetchEmployees = async () => {
    try {
      const res = await fetch(apiUrl("/api/employees"));
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        setEmployees(json.data);
      }
    } catch (e) {
      console.error("Failed to fetch employees", e);
    }
  };

  useEffect(() => {
    if (hasTeamAttendance) {
      fetchEmployees();
    }
  }, [hasTeamAttendance]);

  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  useEffect(() => {
    const todayKey = getISTDateString();
    const parts = getISTDateParts();
    const startKey = parts
      ? `${parts.year}-${String(parts.month).padStart(2, "0")}-01`
      : todayKey;
    setStartDate(startKey);
    setEndDate(todayKey);
  }, []);

  const fetchAttendanceLogs = async () => {
    try {
      let url = apiUrl(`/api/attendance/history?employeeId=${encodeURIComponent(session?.user?.employeeId || "")}`);

      if (startDate && endDate) {
        url += `&startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`;
      }

      const res = await fetch(url);
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        setAttendanceRecords(json.data);
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    if (session?.user?.employeeId) {
      fetchAttendanceLogs();
    }
  }, [startDate, endDate, session?.user?.employeeId]);

  const REQUIRED_WORK_SECONDS = requiredWorkSeconds || 8 * 3600;
  const [isCancellingEarlyOut, setIsCancellingEarlyOut] = useState(false);
  const progressPercent = Math.min(100, Math.round((creditedWorkSeconds / REQUIRED_WORK_SECONDS) * 100));
  const estimatedFinishTime = remainingWorkSeconds === 0
    ? "Completed!"
    : (targetPunchOutTime || "--:--");

function getDistanceInMeters(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371e3; // metres
  const p1 = lat1 * Math.PI/180;
  const p2 = lat2 * Math.PI/180;
  const dp = (lat2-lat1) * Math.PI/180;
  const dl = (lon2-lon1) * Math.PI/180;

  const a = Math.sin(dp/2) * Math.sin(dp/2) +
            Math.cos(p1) * Math.cos(p2) *
            Math.sin(dl/2) * Math.sin(dl/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));

  return R * c;
}

  const handlePunchInClick = async () => {
    // Prevent multiple simultaneous punch-in requests
    if (isPunchingInRef.current) return;
    isPunchingInRef.current = true;
    setIsPunchingIn(true);

    // Client-side device check
    const isMobile = /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    if (isMobile) {
      showToast("Punch In unavailable: You must punch in from a laptop or desktop computer.", "error");
      isPunchingInRef.current = false;
      setIsPunchingIn(false);
      return;
    }

    if (simulatedDeviceError) {
      showToast("Punch In unavailable: Morning Punch In must be initiated from your registered office laptop.", "error");
      isPunchingInRef.current = false;
      setIsPunchingIn(false);
      return;
    }

    if (!navigator.geolocation) {
      showToast("Geolocation is not supported by your browser.", "error");
      isPunchingInRef.current = false;
      setIsPunchingIn(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        // IMPORTANT: Replace these with your actual office coordinates!
        const OFFICE_LAT = parseFloat(process.env.NEXT_PUBLIC_OFFICE_LAT || "23.0225"); 
        const OFFICE_LNG = parseFloat(process.env.NEXT_PUBLIC_OFFICE_LNG || "72.5714"); 
        
        const distance = getDistanceInMeters(
          position.coords.latitude, 
          position.coords.longitude, 
          OFFICE_LAT, 
          OFFICE_LNG
        );

        if (distance > 50000) { // Increased to 50km to prevent blocking during testing
          showToast(`Punch In unavailable: You are outside the allowed region.`, "error");
          isPunchingInRef.current = false;
          setIsPunchingIn(false);
          return;
        }

        try {
          const res = await fetch(apiUrl("/api/attendance/punch-in"), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ employeeId: session?.user?.employeeId }),
          });

          let data: any = null;
          const contentType = res.headers.get("content-type");
          if (contentType && contentType.includes("application/json")) {
            data = await res.json();
          } else {
            const rawText = await res.text();
            console.error("Punch In non-JSON response:", res.status, rawText);
            data = { error: `Server error (${res.status}): ${res.statusText || rawText.substring(0, 100)}` };
          }
          
          if (!res.ok || !data?.success) {
            showToast(data?.error || `Failed to punch in (Status: ${res.status})`, "error");
            return;
          }
          
          punchIn();
          showToast(
            `✓ Punched In at ${formatTimeIST(data?.data?.rawPunchIn || new Date())} IST${
              data?.data?.isSecondHalf ? " (2nd Half)" : ""
            }`,
            "success"
          );
        } catch (e: any) {
          console.error("Punch in error:", e);
          showToast(e?.message ? `Punch In error: ${e.message}` : "Network error while punching in.", "error");
        } finally {
          isPunchingInRef.current = false;
          setIsPunchingIn(false);
        }
      },
      (error) => {
        showToast("Location access denied. Please allow location access to punch in.", "error");
        isPunchingInRef.current = false;
        setIsPunchingIn(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const handleConfirmBreak = async () => {
    setIsBreakSheetOpen(false);
    await startBreak(selectedBreakType, customBreakReason);
    setCustomBreakReason("");
  };

  const handleChangeWorkSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    changeWork(selectedProject, selectedTask);
    setIsChangeWorkOpen(false);
    showToast(`✓ Work updated: ${selectedProject} → ${selectedTask}`, "success");
  };

  const handlePunchOutClick = async () => {
    const res = punchOut();
    if (res.requiresConfirmation) {
      setIsPunchOutConfirmOpen(true);
    } else {
      // Normal punch out path (8 hours completed)
      confirmPunchOutAnyway();
    }
  };

  const handleConfirmPunchOutAnyway = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isSubmittingEarlyOut) return;
    if (!punchOutReason.trim()) {
      showToast("Please provide a reason for leaving early.", "error");
      return;
    }

    try {
      setIsSubmittingEarlyOut(true);
      const response = await fetch(apiUrl("/api/attendance/punch-out-request"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ employeeId: session?.user?.employeeId, reason: punchOutReason }),
      });
      const data = await response.json();

      if (data.success) {
        markPunchOutPending(punchOutReason.trim(), data.data?.punchOutRequestedAt);
        setIsPunchOutConfirmOpen(false);
        setPunchOutReason("");
        showToast("Early punch-out request submitted. Your work clock is paused awaiting approval.", "info");
      } else {
        showToast(data.error || "Failed to submit request", "error");
      }
    } catch (e) {
      showToast("Error submitting request", "error");
    } finally {
      setIsSubmittingEarlyOut(false);
    }
  };

  const renderTabToggle = () => {
    if (!hasTeamAttendance) return null;
    return (
      <div className="flex items-center gap-1.5 p-1 bg-zinc-100 dark:bg-zinc-800/80 rounded-lg w-fit border border-zinc-200 dark:border-zinc-700/80 shadow-xs mb-6">
        <button
          type="button"
          onClick={() => setActiveTab("team")}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${
            activeTab === "team"
              ? "bg-white dark:bg-zinc-900 text-blue-600 dark:text-blue-400 shadow-xs"
              : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>Team Attendance</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("personal")}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${
            activeTab === "personal"
              ? "bg-white dark:bg-zinc-900 text-blue-600 dark:text-blue-400 shadow-xs"
              : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
          }`}
        >
          <Clock className="w-3.5 h-3.5" />
          <span>My Work Sessions & Clock</span>
        </button>
      </div>
    );
  };

  // Team Attendance View
  if (hasTeamAttendance && activeTab === "team") {
    return (
      <div className="space-y-8 pb-12">
        {renderTabToggle()}
        <PageHeader
          title="Team Attendance & Activity"
          description="Live overview of team breaks and session statuses."
          badge={role === "OWNER" ? "OWNER VIEW" : "SUB-ADMIN VIEW"}
          icon={<Clock className="w-6 h-6 text-blue-600 dark:text-blue-400" />}
          actions={
            <div className="flex items-center gap-3 flex-wrap">
              <button
                type="button"
                onClick={() => setIsAiAssistantOpen(true)}
                className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 text-white font-bold text-xs transition-all cursor-pointer"
              >
                <span>Attendance AI</span>
              </button>
              <span className="text-xs font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">Inspect Staff:</span>
              <CustomStaffDropdown 
                employees={employees} 
                value={inspectedEmployee} 
                onChange={setInspectedEmployee} 
              />
              {inspectedEmployee !== "ALL" && (
                <button
                  type="button"
                  onClick={() => setDrawerEmployeeId(inspectedEmployee)}
                  className="px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs transition-colors"
                >
                  Quick Inspect
                </button>
              )}
            </div>
          }
        />
        <OwnerHolidayManager />
        <OwnerBreakDashboard
          inspectedEmployee={inspectedEmployee}
          onSelectEmployee={(empId) => setDrawerEmployeeId(empId)}
        />
        <OwnerAttendanceHistory
          inspectedEmployee={inspectedEmployee}
          onSelectEmployee={(empId) => setDrawerEmployeeId(empId)}
        />
        <AttendanceAiAssistant
          isOpen={isAiAssistantOpen}
          onClose={() => setIsAiAssistantOpen(false)}
        />
        <EmployeeInspectorDrawer
          employeeId={drawerEmployeeId}
          onClose={() => setDrawerEmployeeId(null)}
          viewerRole={role}
          viewerPermissions={userPerms}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-16 w-full">
      {renderTabToggle()}
      {/* Module Header */}
      <PageHeader
        title="ESS Work Clock"
        description="Employee day timeline, live stopwatch, work focus tracking, and break allowances."
        badge="WORK MODULE"
        icon={<Clock className="w-7 h-7 text-blue-600 dark:text-blue-400" />}
        actions={
          hasTeamAttendance ? (
            <button
              onClick={() => setIsAiAssistantOpen(true)}
              className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 text-white font-bold text-xs transition-all cursor-pointer"
            >
              <span>Attendance AI</span>
            </button>
          ) : undefined
        }
      />

        {/* STATE 1: NOT PUNCHED IN */}
      {status === "NOT_PUNCHED_IN" && (
        <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-8 space-y-6 text-center">
          <div className="w-20 h-20 mx-auto bg-blue-50 dark:bg-blue-500/10 rounded-full flex items-center justify-center">
            <Clock className="w-10 h-10 text-blue-600 dark:text-blue-400" />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">Ready to start your day?</h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-sm mx-auto leading-relaxed">
              Ensure you are connected to the office network or approved VPN. Location services must be enabled.
            </p>
          </div>

          <div className="p-5 rounded-lg bg-zinc-50/80 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 max-w-md mx-auto text-left space-y-3 text-xs">
            <div className="font-bold text-zinc-900 dark:text-zinc-200 mb-1 flex items-center gap-2">
              <Zap className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              Punch-In Eligibility Audit
            </div>

            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-2">
              <div className="flex items-center gap-2">
                <MapPin className={`w-4 h-4 ${simulatedGeofenceError ? "text-rose-500" : "text-emerald-500"}`} />
                <span className="font-semibold text-zinc-700 dark:text-zinc-300">Office Geofence</span>
              </div>
              {simulatedGeofenceError ? (
                <span className="text-[11px] font-bold text-rose-600 dark:text-rose-400">Outside Office Radius</span>
              ) : (
                <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">Verified on Punch-In</span>
              )}
            </div>

            <div className="flex items-center justify-between pt-1">
              <div className="flex items-center gap-2">
                <Laptop className={`w-4 h-4 ${simulatedDeviceError ? "text-rose-500" : "text-emerald-500"}`} />
                <span className="font-semibold text-zinc-700 dark:text-zinc-300">Registered Office Laptop</span>
              </div>
              {simulatedDeviceError ? (
                <span className="text-[11px] font-bold text-rose-600 dark:text-rose-400">Unrecognized Device</span>
              ) : (
                <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">✓ Verified Device</span>
              )}
            </div>
          </div>

          <button
            onClick={handlePunchInClick}
            disabled={isPunchingIn}
            className={`w-full max-w-sm mx-auto py-4 rounded-xl text-white font-semibold text-sm shadow-sm transition-all flex items-center justify-center gap-2 ${
              isPunchingIn ? "bg-blue-400 cursor-not-allowed" : "bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900"
            }`}
          >
            <Play className="w-4 h-4 fill-white" />
            <span>{isPunchingIn ? "Punching In..." : "Punch In to Work Clock"}</span>
          </button>
        </div>
      )}

      {/* STATE 3B: EARLY PUNCH-OUT PENDING APPROVAL (CLOCK PAUSED) */}
      {status === "PUNCH_OUT_PENDING" && (
        <div className="bg-white dark:bg-[#111113] rounded-xl border border-amber-300/80 dark:border-amber-600/40 p-8 space-y-6 text-center">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30 text-xs font-semibold">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
            <span>EARLY PUNCH-OUT PENDING APPROVAL • CLOCK PAUSED</span>
          </div>

          <div className="space-y-2">
            <div className="text-6xl sm:text-7xl font-semibold font-mono tabular-nums tracking-tight text-zinc-900 dark:text-zinc-100">
              {formatHMS(workSeconds)}
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
              Your shift timer was paused{" "}
              {punchOutRequestedAt
                ? `at ${formatTimeIST(punchOutRequestedAt)} IST`
                : "when your request was submitted"}
              . Once reviewed by your manager, your shift will either close automatically or resume.
            </p>
            {pendingPunchOutReason && (
              <div className="max-w-md mx-auto mt-2 px-4 py-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-700 dark:text-zinc-300">
                <span className="font-semibold">Submitted Reason:</span> {pendingPunchOutReason}
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={isCancellingEarlyOut}
            onClick={async () => {
              setIsCancellingEarlyOut(true);
              await cancelPunchOutRequest();
              setIsCancellingEarlyOut(false);
            }}
            className="w-full max-w-sm mx-auto py-3.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 disabled:opacity-50 text-white dark:text-zinc-900 font-semibold text-xs shadow-sm transition-all flex items-center justify-center gap-2"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>{isCancellingEarlyOut ? "Cancelling Request..." : "Cancel Request & Resume Shift"}</span>
          </button>
        </div>
      )}

      {/* STATE 4: DAY COMPLETE */}
      {status === "DAY_COMPLETE" && (
        <div className="bg-white dark:bg-[#111113] rounded-xl border border-emerald-200/80 dark:border-emerald-800/80 p-8 space-y-6 text-center">
          <div className="w-20 h-20 mx-auto bg-emerald-50 dark:bg-emerald-500/10 rounded-full flex items-center justify-center">
            <Clock className="w-10 h-10 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">Shift Completed</h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-sm mx-auto leading-relaxed">
              You have successfully punched out for today. Great work!
            </p>
          </div>
        </div>
      )}

      {/* STATE 2: WORKING (STOPWATCH / COUNTDOWN) */}
      {status === "WORKING" && (
        <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-8 space-y-6 text-center">
          {/* Status & View Mode Switcher */}
          <div className="flex flex-col items-center gap-3">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20 text-xs font-bold shadow-xs">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              <span>WORK CLOCK • Active Session</span>
            </div>

            {/* Segmented Mode Switcher */}
            <div className="inline-flex items-center p-1 rounded-lg bg-zinc-100/90 dark:bg-zinc-800/90 border border-zinc-200 dark:border-zinc-700/80 shadow-xs">
              <button
                type="button"
                onClick={() => setTimerMode("countdown")}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                  timerMode === "countdown"
                    ? "bg-white dark:bg-zinc-900 text-amber-600 dark:text-amber-400 shadow-sm"
                    : "text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
                }`}
              >
                <Hourglass className="w-3.5 h-3.5" />
                <span>Time Left (Countdown)</span>
              </button>
              <button
                type="button"
                onClick={() => setTimerMode("elapsed")}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                  timerMode === "elapsed"
                    ? "bg-white dark:bg-zinc-900 text-emerald-600 dark:text-emerald-400 shadow-sm"
                    : "text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Total Worked (Elapsed)</span>
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-6xl sm:text-7xl font-semibold font-mono tracking-tight text-zinc-900 dark:text-zinc-100 pt-1">
              {timerMode === "countdown" ? formatHMS(remainingWorkSeconds) : formatHMS(workSeconds)}
            </div>

            <div className="text-xs font-semibold font-mono">
              {timerMode === "countdown" ? (
                remainingWorkSeconds > 0 ? (
                  <span className="text-amber-600 dark:text-amber-400 inline-flex items-center gap-1.5">
                    <Hourglass className="w-3.5 h-3.5 text-amber-500" />
                    Time left to complete {Math.floor(REQUIRED_WORK_SECONDS / 3600)}-hour daily shift
                  </span>
                ) : (
                  <span className="text-emerald-600 dark:text-emerald-400 font-bold inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                    Shift Goal Completed! {workSeconds > REQUIRED_WORK_SECONDS ? `(+${formatHMS(workSeconds - REQUIRED_WORK_SECONDS)} Overtime)` : ""}
                  </span>
                )
              ) : (
                <span className="text-zinc-500 dark:text-zinc-400">
                  Total active work duration today
                </span>
              )}
            </div>

            <div className="text-[11px] text-zinc-400 dark:text-zinc-500 font-mono">
              Punched In at {punchInTime || "09:00 AM"} • Required: {Math.floor(REQUIRED_WORK_SECONDS / 3600)}h 00m
            </div>
          </div>

          {/* Quick Metrics at a Glance */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-xl mx-auto pt-1">
            {/* Time Left */}
            <div
              onClick={() => setTimerMode("countdown")}
              className={`p-3.5 rounded-lg border transition-all text-center cursor-pointer ${
                timerMode === "countdown"
                  ? "bg-amber-500/10 border-amber-300 dark:border-amber-500/30 ring-2 ring-amber-500/20 shadow-xs"
                  : "bg-zinc-50/70 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-900/60"
              }`}
            >
              <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 flex items-center justify-center gap-1">
                <Hourglass className="w-3 h-3 text-amber-500" />
                Time Remaining
              </div>
              <div className="font-mono font-semibold text-base sm:text-lg text-zinc-900 dark:text-zinc-100 mt-1">
                {formatHMS(remainingWorkSeconds)}
              </div>
              <div className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400 mt-0.5">
                {remainingWorkSeconds === 0 ? "Goal Met! " : "to finish 8h"}
              </div>
            </div>

            {/* Time Worked */}
            <div
              onClick={() => setTimerMode("elapsed")}
              className={`p-3.5 rounded-lg border transition-all text-center cursor-pointer ${
                timerMode === "elapsed"
                  ? "bg-emerald-500/10 border-emerald-300 dark:border-emerald-500/30 ring-2 ring-emerald-500/20 shadow-xs"
                  : "bg-zinc-50/70 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-900/60"
              }`}
            >
              <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 flex items-center justify-center gap-1">
                <Clock className="w-3 h-3 text-emerald-500" />
                Total Worked
              </div>
              <div className="font-mono font-semibold text-base sm:text-lg text-zinc-900 dark:text-zinc-100 mt-1">
                {formatHMS(creditedWorkSeconds)}
              </div>
              <div className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400 mt-0.5">
                {progressPercent}% of target
              </div>
            </div>

            {/* Target End Time */}
            <div className="p-3.5 rounded-lg bg-zinc-50/70 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-center">
              <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 flex items-center justify-center gap-1">
                <CheckCircle2 className="w-3 h-3 text-blue-500" />
                Est. Day End
              </div>
              <div className="font-mono font-semibold text-base sm:text-lg text-blue-600 dark:text-blue-400 mt-1">
                {estimatedFinishTime}
              </div>
              <div className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400 mt-0.5">
                Target punch-out
              </div>
            </div>
          </div>

          {/* Progress Bars */}
          <div className="space-y-4 text-xs text-left max-w-lg mx-auto">
            {/* Work Goal Bar */}
            <div className="space-y-2">
              <div className="flex justify-between font-bold">
                <span className="text-zinc-600 dark:text-zinc-400">{Math.floor(REQUIRED_WORK_SECONDS / 3600)}-Hour Work Goal</span>
                <span className="font-mono text-blue-600 dark:text-blue-400">
                  {formatHM(creditedWorkSeconds)} / {formatHM(REQUIRED_WORK_SECONDS)} ({progressPercent}%) • {remainingWorkSeconds > 0 ? `${formatHM(remainingWorkSeconds)} left` : "Done! "}
                </span>
              </div>
              <div className="w-full h-3 bg-zinc-100 dark:bg-zinc-950 rounded-full overflow-hidden border border-zinc-200 dark:border-zinc-800">
                <div
                  className="h-full bg-zinc-900 dark:bg-zinc-100 rounded-full transition-all duration-300"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>
            
            {/* Break Allowance Bar */}
            <div className="space-y-2">
              <div className="flex justify-between font-bold">
                <span className="text-zinc-600 dark:text-zinc-400">Break Allowance</span>
                <span className="font-mono text-zinc-600 dark:text-zinc-400">
                  {formatHM(breakSeconds)} / {formatHM(lunchAllowanceSeconds + teaAllowanceSeconds)} ({Math.min(100, Math.round((breakSeconds / (lunchAllowanceSeconds + teaAllowanceSeconds || 1)) * 100))}%)
                </span>
              </div>
              <div className="w-full h-3 bg-zinc-100 dark:bg-zinc-950 rounded-full overflow-hidden border border-zinc-200 dark:border-zinc-800">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${breakSeconds > (lunchAllowanceSeconds + teaAllowanceSeconds) ? 'bg-rose-500' : 'bg-amber-500'}`}
                  style={{ width: `${Math.min(100, (breakSeconds / (lunchAllowanceSeconds + teaAllowanceSeconds || 1)) * 100)}%` }}
                />
              </div>
            </div>

            {/* Client Call / Meeting Bar */}
            <div className="space-y-2">
              <div className="flex justify-between font-bold">
                <span className="text-zinc-600 dark:text-zinc-400">Client Calls / Meetings Today</span>
                <span className="font-mono text-blue-600 dark:text-blue-400">
                  {formatHM(usedCallSeconds)}
                </span>
              </div>
              <div className="w-full h-3 bg-zinc-100 dark:bg-zinc-950 rounded-full overflow-hidden border border-zinc-200 dark:border-zinc-800">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${usedCallSeconds > callAllowanceSeconds ? 'bg-rose-500' : 'bg-blue-500'}`}
                  style={{ width: `${Math.min(100, (usedCallSeconds / (callAllowanceSeconds || 1)) * 100)}%` }}
                />
              </div>
            </div>
          </div>

          {/* Action CTAs */}
          <div className="flex items-center justify-center gap-4 max-w-md mx-auto pt-2">
            <button
              onClick={() => setIsBreakSheetOpen(true)}
              className="flex-1 py-3.5 rounded-xl bg-zinc-600 hover:bg-zinc-500 text-white font-semibold text-xs shadow-sm transition-all flex items-center justify-center gap-2"
            >
              <Coffee className="w-4 h-4" />
              <span>Take Break</span>
            </button>

            <button
              onClick={handlePunchOutClick}
              className="flex-1 py-3.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-semibold text-xs shadow-sm transition-all flex items-center justify-center gap-2"
            >
              <Power className="w-4 h-4" />
              <span>Punch Out</span>
            </button>
          </div>
        </div>
      )}

      {/* STATE 3: ON BREAK */}
      {status === "ON_BREAK" && (
        <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-8 space-y-6 text-center">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-zinc-50 dark:bg-zinc-500/10 text-zinc-700 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-500/20 text-xs font-bold">
              <span className="w-2.5 h-2.5 rounded-full bg-zinc-500" />
              <span>ON BREAK • {breakType}</span>
            </div>

            <div className="text-6xl sm:text-7xl font-semibold font-mono tracking-tight text-zinc-900 dark:text-zinc-100 pt-2">
              {formatHMS(breakSeconds)}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 text-xs font-mono text-zinc-500 dark:text-zinc-400 pt-1">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200/60 dark:border-amber-500/20 text-amber-700 dark:text-amber-400 font-bold">
                <Hourglass className="w-3.5 h-3.5" />
                Shift Left: {formatHMS(remainingWorkSeconds)}
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/60 dark:border-emerald-500/20 text-emerald-700 dark:text-emerald-400 font-bold">
                <Clock className="w-3.5 h-3.5" />
                Worked: {formatHMS(creditedWorkSeconds)}
              </span>
            </div>
          </div>

          <button
            onClick={resumeWork}
            className="w-full max-w-sm mx-auto py-4 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 font-semibold text-sm shadow-sm transition-all flex items-center justify-center gap-2"
          >
            <Play className="w-4 h-4 fill-white" />
            <span>Resume Work Session</span>
          </button>
        </div>
      )}

      {/* TIMELINE LOG */}
      <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-6 md:p-8 space-y-6">
        <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-4">
          <div className="space-y-1">
            <h3 className="font-bold text-lg text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
              Today's Work Timeline
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">Chronological work execution and break log.</p>
          </div>
          <span className="text-xs font-mono font-bold px-3 py-1 rounded-full bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-500/20">
            TODAY
          </span>
        </div>

        <div className="space-y-4 text-xs">
          {timeline.map((item) => (
            <div
              key={item.id}
              className="p-4 rounded-lg bg-zinc-50/80 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-start justify-between gap-3 shadow-xs"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-blue-600 dark:text-blue-400">{item.time}</span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                    {item.type}
                  </span>
                </div>
                <div className="font-bold text-zinc-900 dark:text-zinc-100 text-sm">{item.title}</div>
                {item.subtitle && <div className="text-xs text-zinc-500 dark:text-zinc-400">{item.subtitle}</div>}
              </div>

              {item.duration && (
                <span className="font-mono text-xs font-bold px-3 py-1 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 shrink-0">
                  {item.duration}
                </span>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* ATTENDANCE HISTORY */}
      <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-6 md:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-4 gap-4">
          <div className="space-y-1">
            <h3 className="font-bold text-lg text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
              <Clock className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              Attendance History
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">View past punch records and total work hours.</p>
          </div>
          
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
            <CalendarDatePicker
              startDate={startDate}
              endDate={endDate}
              onDateChange={(start, end) => {
                setStartDate(start);
                setEndDate(end);
              }}
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-zinc-500 dark:text-zinc-400 uppercase font-mono tracking-wider bg-zinc-50 dark:bg-[#111113]">
              <tr>
                <th className="p-3 font-semibold rounded-l-xl">Date</th>
                <th className="p-3 font-semibold">Punch In</th>
                <th className="p-3 font-semibold">Punch Out</th>
                <th className="p-3 font-semibold">Status</th>
                <th className="p-3 font-semibold">Break Time</th>
                <th className="p-3 font-semibold rounded-r-xl">Total Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {attendanceRecords.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-zinc-500 dark:text-zinc-400 font-medium">
                    No attendance records found for this period.
                  </td>
                </tr>
              ) : (
                attendanceRecords.map((record) => {
                  const formatTime = (rawOrFormatted: string | null | undefined) => {
                    if (!rawOrFormatted) return "--";
                    return formatTimeIST(rawOrFormatted);
                  };
                  const formatDate = (dateVal: string) => {
                    if (!dateVal) return "--";
                    return formatDateIST(dateVal, { weekday: "short", month: "short", day: "numeric" });
                  };
                  const formatMins = (mins: number) => {
                    if (!mins) return "--";
                    const h = Math.floor(mins / 60);
                    const m = mins % 60;
                    return `${h}h ${m}m`;
                  };
                  return (
                    <tr key={record.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/30 transition-colors">
                      <td className="p-3 font-medium text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                        {formatDate(record.rawDate || record.date)}
                      </td>
                      <td className="p-3 text-zinc-600 dark:text-zinc-300 font-mono">
                        {formatTime(record.rawPunchIn || record.punchIn)}
                      </td>
                      <td className="p-3 text-zinc-600 dark:text-zinc-300 font-mono">
                        {formatTime(record.rawPunchOut || record.punchOut)}
                      </td>
                      <td className="p-3">
                        <span className={`px-2 py-1 rounded-md text-[10px] font-bold ${
                          record.status === "PRESENT" || record.status === "COMPLETED"
                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400"
                            : record.status === "LATE"
                            ? "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400"
                            : record.status === "HALF_DAY"
                            ? "bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300"
                            : "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                        }`}>
                          {record.status === "HALF_DAY" ? "2ND HALF (HALF DAY)" : record.status || "UNKNOWN"}
                        </span>
                      </td>
                      <td className="p-3 font-mono font-medium text-zinc-600 dark:text-zinc-400">
                        {formatMins(record.breakMinutes || 0)}
                      </td>
                      <td className="p-3 font-mono font-bold text-blue-600 dark:text-blue-400">
                        {formatMins(record.totalMinutes)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Take Break Sheet */}
      <BottomSheet
        isOpen={isBreakSheetOpen}
        onClose={() => setIsBreakSheetOpen(false)}
        title="Take a Break"
        subtitle="Log your break time. Your work session timer will pause."
      >
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <button
              onClick={() => setSelectedBreakType("Lunch")}
              className={`p-3 rounded-xl border flex flex-col items-center justify-center gap-2 transition-all ${
                selectedBreakType === "Lunch"
                  ? "bg-blue-50 border-blue-200 text-blue-700 dark:bg-blue-500/20 dark:border-blue-500/40 dark:text-blue-300"
                  : "bg-zinc-50 border-zinc-200 text-zinc-600 hover:bg-zinc-100 dark:bg-zinc-800 dark:border-zinc-700 dark:text-zinc-400"
              }`}
            >
              <Coffee className="w-5 h-5" />
              <span className="text-xs font-bold">Lunch Break</span>
            </button>
            <button
              onClick={() => setSelectedBreakType("Tea")}
              className={`p-3 rounded-xl border flex flex-col items-center justify-center gap-2 transition-all ${
                selectedBreakType === "Tea"
                  ? "bg-blue-50 border-blue-200 text-blue-700 dark:bg-blue-500/20 dark:border-blue-500/40 dark:text-blue-300"
                  : "bg-zinc-50 border-zinc-200 text-zinc-600 hover:bg-zinc-100 dark:bg-zinc-800 dark:border-zinc-700 dark:text-zinc-400"
              }`}
            >
              <Coffee className="w-5 h-5" />
              <span className="text-xs font-bold">Tea Break</span>
            </button>
            <button
              onClick={() => setSelectedBreakType("Client Call")}
              className={`p-3 rounded-xl border flex flex-col items-center justify-center gap-2 transition-all ${
                selectedBreakType === "Client Call"
                  ? "bg-blue-50 border-blue-200 text-blue-700 dark:bg-blue-500/20 dark:border-blue-500/40 dark:text-blue-300"
                  : "bg-zinc-50 border-zinc-200 text-zinc-600 hover:bg-zinc-100 dark:bg-zinc-800 dark:border-zinc-700 dark:text-zinc-400"
              }`}
            >
              <Phone className="w-5 h-5" />
              <span className="text-xs font-bold text-center">Client Call</span>
            </button>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Additional Notes (Optional)
            </label>
            <input
              type="text"
              value={customBreakReason}
              onChange={(e) => setCustomBreakReason(e.target.value)}
              placeholder="e.g. Grabbing coffee"
              className="w-full p-3 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-500"
            />
          </div>

          <button
            onClick={handleConfirmBreak}
            className="w-full py-3 rounded-xl bg-zinc-600 hover:bg-zinc-700 text-white font-bold text-xs shadow-xs"
          >
            Start Break
          </button>
        </div>
      </BottomSheet>

      {/* Early Punch Out Reason Sheet */}
      <BottomSheet
        isOpen={isPunchOutConfirmOpen}
        onClose={() => setIsPunchOutConfirmOpen(false)}
        title="Early Punch Out Request"
        subtitle={`You are leaving before completing ${Math.floor(REQUIRED_WORK_SECONDS / 3600)} hours. Please provide a reason for admin approval.`}
      >
        <form onSubmit={handleConfirmPunchOutAnyway} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Reason for leaving early
            </label>
            <input
              type="text"
              required
              value={punchOutReason}
              onChange={(e) => setPunchOutReason(e.target.value)}
              placeholder="e.g. Doctor's appointment, family emergency"
              className="w-full p-3 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-500"
            />
          </div>
          <button
            type="submit"
            disabled={isSubmittingEarlyOut}
            className="w-full py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs disabled:opacity-50"
          >
            <Power className="w-4 h-4" />
            <span>{isSubmittingEarlyOut ? "Submitting..." : "Submit Punch Out Request"}</span>
          </button>
        </form>
      </BottomSheet>

      {hasTeamAttendance && (
        <AttendanceAiAssistant
          isOpen={isAiAssistantOpen}
          onClose={() => setIsAiAssistantOpen(false)}
        />
      )}
    </div>
  );
}
