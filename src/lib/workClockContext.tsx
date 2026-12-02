"use client";

import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from "react";
import { useToast } from "@/components/ui/Toast";
import { useSession } from "next-auth/react";
import { apiUrl } from "@/lib/config";

export type ClockState =
  | "NOT_PUNCHED_IN"
  | "WORKING"
  | "ON_BREAK"
  | "PUNCH_OUT_PENDING"
  | "DAY_COMPLETE";

export interface TimelineEvent {
  id: string;
  time: string;
  type: "PUNCH_IN" | "WORK" | "BREAK" | "CALL" | "PUNCH_OUT";
  title: string;
  subtitle?: string;
  duration?: string;
  isCurrent?: boolean;
}

interface WorkClockContextType {
  status: ClockState;
  workSeconds: number;
  breakSeconds: number;
  breakType: string;
  breakReason: string;
  punchInTime: string | null;
  punchOutTime: string | null;
  punchOutRequestStatus: string | null;
  punchOutRequestedAt: string | null;
  punchOutReason: string | null;
  punchOutRejectionReason: string | null;
  currentProject: string;
  currentTask: string;
  usedLunchSeconds: number;
  usedTeaSeconds: number;
  usedCallSeconds: number;
  lunchAllowanceSeconds: number;
  teaAllowanceSeconds: number;
  callAllowanceSeconds: number;
  locationVerified: boolean;
  deviceVerified: boolean;
  simulatedGeofenceError: boolean;
  simulatedDeviceError: boolean;
  timeline: TimelineEvent[];
  punchIn: () => void;
  startBreak: (type: string, reason?: string) => Promise<void>;
  resumeWork: () => Promise<void>;
  changeWork: (project: string, task: string) => void;
  punchOut: () => { success: boolean; requiresConfirmation: boolean; remainingSeconds: number };
  confirmPunchOutAnyway: () => Promise<void>;
  markPunchOutPending: (reason?: string, requestedAt?: string) => void;
  cancelPunchOutRequest: () => Promise<boolean>;
  toggleGeofenceError: () => void;
  toggleDeviceError: () => void;
  formatHMS: (sec: number) => string;
  formatHM: (sec: number) => string;
  requiredWorkSeconds: number;
  remainingWorkSeconds: number;
  creditedWorkSeconds: number;
  targetPunchOutTime: string;
  punchInRaw: string | null;
}

const WorkClockContext = createContext<WorkClockContextType | undefined>(undefined);

function safeFormatTime(value: string | Date | null | undefined): string {
  if (!value) return "--:--";
  if (typeof value === "string" && /^\d{1,2}:\d{2}\s*(AM|PM)$/i.test(value.trim())) {
    return value.trim();
  }
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return typeof value === "string" ? value : "--:--";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function WorkClockProvider({ children }: { children: React.ReactNode }) {
  const defaultRequiredSeconds =
    parseInt(process.env.NEXT_PUBLIC_REQUIRED_WORK_HOURS || "8", 10) * 3600;

  const [status, setStatus] = useState<ClockState>("NOT_PUNCHED_IN");
  const [workSeconds, setWorkSeconds] = useState<number>(0);
  const [breakSeconds, setBreakSeconds] = useState<number>(0);
  const [breakType, setBreakType] = useState<string>("Lunch");
  const [breakReason, setBreakReason] = useState<string>("");
  const [punchInTime, setPunchInTime] = useState<string | null>(null);
  const [punchInRaw, setPunchInRaw] = useState<string | null>(null);
  const [punchOutTime, setPunchOutTime] = useState<string | null>(null);
  const [punchOutRequestStatus, setPunchOutRequestStatus] = useState<string | null>(null);
  const [punchOutRequestedAt, setPunchOutRequestedAt] = useState<string | null>(null);
  const [punchOutReason, setPunchOutReason] = useState<string | null>(null);
  const [punchOutRejectionReason, setPunchOutRejectionReason] = useState<string | null>(null);
  const [requiredWorkSeconds, setRequiredWorkSeconds] = useState<number>(defaultRequiredSeconds);

  const [currentProject, setCurrentProject] = useState<string>("General Workspace");
  const [currentTask, setCurrentTask] = useState<string>("Focusing on active tasks");

  const [usedLunchSeconds, setUsedLunchSeconds] = useState<number>(0);
  const [usedTeaSeconds, setUsedTeaSeconds] = useState<number>(0);
  const [usedCallSeconds, setUsedCallSeconds] = useState<number>(0);
  const lunchAllowanceSeconds = 45 * 60;
  const teaAllowanceSeconds = 10 * 60;
  const callAllowanceSeconds = 120 * 60;

  const [locationVerified] = useState<boolean>(true);
  const [deviceVerified] = useState<boolean>(true);
  const [simulatedGeofenceError, setSimulatedGeofenceError] = useState<boolean>(false);
  const [simulatedDeviceError, setSimulatedDeviceError] = useState<boolean>(false);

  const [timeline, setTimeline] = useState<TimelineEvent[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);

  const lastPunchOutStatusRef = useRef<string | null>(null);
  const statusRef = useRef<ClockState>(status);
  const punchOutTimeRef = useRef<string | null>(punchOutTime);
  const lastActionTimeRef = useRef<number>(0);
  const isPunchingOutRef = useRef<boolean>(false);

  const { showToast } = useToast();
  const { data: session } = useSession();
  const employeeId = session?.user?.employeeId;

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    punchOutTimeRef.current = punchOutTime;
  }, [punchOutTime]);

  const syncStatusFromServer = useCallback(async (force = false) => {
    if (!employeeId) return;
    if (!force && typeof document !== "undefined" && document.hidden) return;
    if (!force && Date.now() - lastActionTimeRef.current < 8000) return;

    try {
      const res = await fetch(
        apiUrl(`/api/attendance/status?employeeId=${encodeURIComponent(employeeId)}&t=${Date.now()}`),
        { cache: "no-store" }
      );
      if (!res.ok) return;
      const json = await res.json();
      if (!json.success || !json.data) return;

      const d = json.data;
      const dbStatus: string | null = d.punchOutRequestStatus || null;
      const generalStatus = d.status as ClockState;

      if (typeof d.requiredWorkSeconds === "number" && d.requiredWorkSeconds >= 3600) {
        setRequiredWorkSeconds(d.requiredWorkSeconds);
      }

      setPunchOutRequestStatus(dbStatus);
      setPunchOutRequestedAt(d.punchOutRequestedAt || null);
      setPunchOutReason(d.punchOutReason || null);
      setPunchOutRejectionReason(d.punchOutRejectionReason || null);

      if (d.activeBreakType) {
        setBreakType(d.activeBreakType);
      }

      // Always synchronize server work/break counters (exact on frozen/completed states, drift-guarded while ticking)
      const isFrozenState = generalStatus === "PUNCH_OUT_PENDING" || generalStatus === "DAY_COMPLETE";
      if (typeof d.workSeconds === "number") {
        setWorkSeconds((prev) => (isFrozenState || Math.abs(prev - d.workSeconds) > 10 ? d.workSeconds : prev));
      }
      if (typeof d.breakSeconds === "number") {
        setBreakSeconds((prev) => (isFrozenState || Math.abs(prev - d.breakSeconds) > 10 ? d.breakSeconds : prev));
      }
      if (typeof d.usedLunchSeconds === "number") {
        setUsedLunchSeconds((prev) =>
          isFrozenState || Math.abs(prev - d.usedLunchSeconds) > 10 ? d.usedLunchSeconds : prev
        );
      }
      if (typeof d.usedTeaSeconds === "number") {
        setUsedTeaSeconds((prev) =>
          isFrozenState || Math.abs(prev - d.usedTeaSeconds) > 10 ? d.usedTeaSeconds : prev
        );
      }
      if (typeof d.usedCallSeconds === "number") {
        setUsedCallSeconds((prev) =>
          isFrozenState || Math.abs(prev - d.usedCallSeconds) > 10 ? d.usedCallSeconds : prev
        );
      }

      // Handle explicit early punch-out resolution transitions
      if (lastPunchOutStatusRef.current === "PENDING" && dbStatus === "APPROVED") {
        showToast("Your early punch-out request was approved and your shift is closed.", "success");
        setStatus("DAY_COMPLETE");
        if (d.punchOut) {
          const serverTime = safeFormatTime(d.punchOut);
          setPunchOutTime(serverTime);
          setTimeline((prev) => [
            ...prev,
            {
              id: `evt-${Date.now()}`,
              time: serverTime,
              type: "PUNCH_OUT",
              title: "Early Punch-Out Approved",
              subtitle: `Shift closed at ${serverTime}`,
            },
          ]);
        }
      } else if (lastPunchOutStatusRef.current === "PENDING" && dbStatus === "REJECTED") {
        const msg = d.punchOutRejectionReason
          ? `Early punch-out declined: "${d.punchOutRejectionReason}". Your shift clock has resumed.`
          : "Your early punch-out request was declined. Your shift clock has resumed.";
        showToast(msg, "error");
        setStatus(generalStatus || "WORKING");
        setPunchOutTime(null);
      } else {
        if (d.punchIn) {
          setPunchInRaw(d.punchIn);
          const correctTime = safeFormatTime(d.punchIn);
          setPunchInTime(correctTime);
          setTimeline((prev) => {
            if (prev.length === 0 && Array.isArray(d.todayEvents) && d.todayEvents.length > 0) {
              const rebuilt: TimelineEvent[] = [
                {
                  id: "evt-punch-in",
                  time: correctTime,
                  type: "PUNCH_IN",
                  title: "Punch In",
                  subtitle: "Shift started",
                },
              ];
              d.todayEvents.forEach((ev: any, idx: number) => {
                const evTime = safeFormatTime(ev.startedAt);
                if (ev.statusType === "WORKING" && idx > 0) {
                  rebuilt.push({
                    id: `${ev.id}-resume`,
                    time: evTime,
                    type: "WORK",
                    title: "Resumed Work",
                    subtitle: ev.notes || "Break ended",
                  });
                } else if (ev.statusType !== "WORKING") {
                  const breakLabel =
                    ev.statusType === "LUNCH" || ev.notes?.toLowerCase().includes("lunch")
                      ? "Lunch"
                      : ev.statusType === "TEA" || ev.notes?.toLowerCase().includes("tea")
                      ? "Tea"
                      : ev.statusType === "CLIENT_CALL" || ev.notes?.toLowerCase().includes("call")
                      ? "Client Call"
                      : ev.statusType === "MEETING" || ev.notes?.toLowerCase().includes("meeting")
                      ? "Meeting"
                      : "Break";
                  rebuilt.push({
                    id: ev.id,
                    time: evTime,
                    type: ev.statusType === "CLIENT_CALL" || ev.statusType === "MEETING" ? "CALL" : "BREAK",
                    title: `${breakLabel}`,
                    subtitle: `Started at ${evTime}`,
                  });
                }
              });
              if (generalStatus === "PUNCH_OUT_PENDING" && d.punchOutRequestedAt) {
                const reqTime = safeFormatTime(d.punchOutRequestedAt);
                rebuilt.push({
                  id: "evt-early-req",
                  time: reqTime,
                  type: "PUNCH_OUT",
                  title: "Early Punch-Out Pending",
                  subtitle: d.punchOutReason ? `Reason: ${d.punchOutReason}` : `Paused at ${reqTime}`,
                });
              }
              if (d.punchOut) {
                const outTime = safeFormatTime(d.punchOut);
                rebuilt.push({
                  id: "evt-punch-out",
                  time: outTime,
                  type: "PUNCH_OUT",
                  title: "Punch Out",
                  subtitle: `Day Complete at ${outTime}`,
                });
              }
              return rebuilt;
            }
            return prev.map((evt) =>
              evt.type === "PUNCH_IN" ? { ...evt, time: correctTime } : evt
            );
          });
        }

        if (generalStatus && generalStatus !== statusRef.current) {
          setStatus(generalStatus);
          if (generalStatus === "NOT_PUNCHED_IN") {
            setWorkSeconds(0);
            setBreakSeconds(0);
            setTimeline([]);
          } else if (generalStatus === "DAY_COMPLETE" && d.punchOut && !punchOutTimeRef.current) {
            const serverTime = safeFormatTime(d.punchOut);
            setPunchOutTime(serverTime);
            setTimeline((prev) => [
              ...prev,
              {
                id: `evt-${Date.now()}`,
                time: serverTime,
                type: "PUNCH_OUT",
                title: "Punch Out",
                subtitle: `Day Complete at ${serverTime}`,
              },
            ]);
          }
        }
      }

      lastPunchOutStatusRef.current = dbStatus;
    } catch {
      // Ignore transient offline drop
    }
  }, [employeeId, showToast]);

  useEffect(() => {
    if (!isLoaded || !employeeId) return;

    syncStatusFromServer(true);
    const intervalId = setInterval(() => syncStatusFromServer(false), 20_000);
    const onVisibility = () => {
      if (!document.hidden) syncStatusFromServer(false);
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      clearInterval(intervalId);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [isLoaded, employeeId, syncStatusFromServer]);

  // Load persisted clock snapshot on mount
  useEffect(() => {
    if (!employeeId) return;
    try {
      const saved = localStorage.getItem(`ess_work_clock_state_v2_${employeeId}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        const today = new Date().toDateString();
        if (!parsed.savedDate || parsed.savedDate !== today) {
          localStorage.removeItem(`ess_work_clock_state_v2_${employeeId}`);
          setStatus("NOT_PUNCHED_IN");
          setWorkSeconds(0);
          setBreakSeconds(0);
          setTimeline([]);
          setIsLoaded(true);
          return;
        }
        if (parsed.status) setStatus(parsed.status);
        if (typeof parsed.workSeconds === "number") setWorkSeconds(parsed.workSeconds);
        if (typeof parsed.breakSeconds === "number") setBreakSeconds(parsed.breakSeconds);
        if (parsed.breakType) setBreakType(parsed.breakType);
        if (parsed.breakReason) setBreakReason(parsed.breakReason);
        if (parsed.punchInTime) setPunchInTime(parsed.punchInTime);
        if (parsed.punchInRaw) setPunchInRaw(parsed.punchInRaw);
        if (parsed.punchOutTime) setPunchOutTime(parsed.punchOutTime);
        if (parsed.punchOutRequestStatus) {
          setPunchOutRequestStatus(parsed.punchOutRequestStatus);
          lastPunchOutStatusRef.current = parsed.punchOutRequestStatus;
        }
        if (parsed.punchOutRequestedAt) setPunchOutRequestedAt(parsed.punchOutRequestedAt);
        if (parsed.punchOutReason) setPunchOutReason(parsed.punchOutReason);
        if (parsed.currentProject) setCurrentProject(parsed.currentProject);
        if (parsed.currentTask) setCurrentTask(parsed.currentTask);
        if (typeof parsed.usedLunchSeconds === "number") setUsedLunchSeconds(parsed.usedLunchSeconds);
        if (typeof parsed.usedTeaSeconds === "number") setUsedTeaSeconds(parsed.usedTeaSeconds);
        if (typeof parsed.usedCallSeconds === "number") setUsedCallSeconds(parsed.usedCallSeconds);
        if (Array.isArray(parsed.timeline)) setTimeline(parsed.timeline);
      } else {
        setStatus("NOT_PUNCHED_IN");
      }
    } catch {
      setStatus("NOT_PUNCHED_IN");
    }
    setIsLoaded(true);
  }, [employeeId]);

  useEffect(() => {
    if (!isLoaded || !employeeId) return;
    try {
      localStorage.setItem(
        `ess_work_clock_state_v2_${employeeId}`,
        JSON.stringify({
          status,
          workSeconds,
          breakSeconds,
          breakType,
          breakReason,
          punchInTime,
          punchInRaw,
          punchOutTime,
          punchOutRequestStatus,
          punchOutRequestedAt,
          punchOutReason,
          currentProject,
          currentTask,
          usedLunchSeconds,
          usedTeaSeconds,
          usedCallSeconds,
          timeline,
          savedDate: new Date().toDateString(),
        })
      );
    } catch {
      // ignore storage quota errors
    }
  }, [
    isLoaded,
    employeeId,
    status,
    workSeconds,
    breakSeconds,
    breakType,
    breakReason,
    punchInTime,
    punchInRaw,
    punchOutTime,
    punchOutRequestStatus,
    punchOutRequestedAt,
    punchOutReason,
    currentProject,
    currentTask,
    usedLunchSeconds,
    usedTeaSeconds,
    usedCallSeconds,
    timeline,
  ]);

  // 1-second live ticker — runs ONLY when actively WORKING or ON_BREAK (strictly paused on PUNCH_OUT_PENDING & DAY_COMPLETE)
  useEffect(() => {
    if (status !== "WORKING" && status !== "ON_BREAK") return;

    const interval = setInterval(() => {
      if (status === "WORKING") {
        setWorkSeconds((prev) => prev + 1);
      } else if (status === "ON_BREAK") {
        const isCallOrMeeting = breakType === "Client Call" || breakType === "Meeting";
        if (isCallOrMeeting) {
          setUsedCallSeconds((c) => c + 1);
        } else {
          setBreakSeconds((prev) => prev + 1);
          if (breakType === "Lunch") setUsedLunchSeconds((l) => l + 1);
          else if (breakType === "Tea") setUsedTeaSeconds((t) => t + 1);
        }
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [status, breakType]);

  const formatHMS = (sec: number) => {
    const safe = Math.max(0, Math.floor(sec));
    const hrs = Math.floor(safe / 3600).toString().padStart(2, "0");
    const mins = Math.floor((safe % 3600) / 60).toString().padStart(2, "0");
    const s = (safe % 60).toString().padStart(2, "0");
    return `${hrs}:${mins}:${s}`;
  };

  const formatHM = (sec: number) => {
    const safe = Math.max(0, Math.floor(sec));
    const hrs = Math.floor(safe / 3600);
    const mins = Math.floor((safe % 3600) / 60);
    if (hrs === 0) return `${mins}m`;
    return `${hrs}h ${mins}m`;
  };

  const punchIn = () => {
    lastActionTimeRef.current = Date.now();
    const now = new Date();
    const formatted = safeFormatTime(now);
    setPunchInTime(formatted);
    setPunchInRaw(now.toISOString());
    setWorkSeconds(0);
    setBreakSeconds(0);
    setUsedLunchSeconds(0);
    setUsedTeaSeconds(0);
    setUsedCallSeconds(0);
    setPunchOutRequestStatus(null);
    setPunchOutRequestedAt(null);
    setPunchOutReason(null);
    setPunchOutRejectionReason(null);
    lastPunchOutStatusRef.current = null;
    setStatus("WORKING");

    setTimeline([
      {
        id: `evt-${Date.now()}`,
        time: formatted,
        type: "PUNCH_IN",
        title: "Punch In",
        subtitle: "Shift started",
      },
    ]);
  };

  const startBreak = async (type: string, reason?: string) => {
    if (!employeeId) {
      showToast("No employee profile linked to your account.", "error");
      return;
    }
    if (statusRef.current === "PUNCH_OUT_PENDING") {
      showToast("Cancel your pending early punch-out request before taking a break.", "error");
      return;
    }

    const prevStatus = statusRef.current;
    const prevBreakType = breakType;
    const prevBreakReason = breakReason;
    const eventId = `evt-${Date.now()}`;
    const now = safeFormatTime(new Date());

    lastActionTimeRef.current = Date.now();
    setBreakType(type);
    setBreakReason(reason || "");
    setStatus("ON_BREAK");
    setTimeline((prev) => [
      ...prev,
      {
        id: eventId,
        time: now,
        type: type === "Client Call" || type === "Meeting" ? "CALL" : "BREAK",
        title: type === "Client Call" || type === "Meeting" ? type : `${type} Break`,
        subtitle: reason ? `Note: ${reason}` : `Started at ${now}`,
      },
    ]);

    try {
      const res = await fetch(apiUrl("/api/attendance/breaks"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employeeId,
          action: "START",
          statusType: type,
          notes: reason,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to start break");
      }
      showToast(`${type} started.`, "info");
    } catch (e: unknown) {
      setStatus(prevStatus);
      setBreakType(prevBreakType);
      setBreakReason(prevBreakReason);
      setTimeline((prev) => prev.filter((evt) => evt.id !== eventId));
      showToast(e instanceof Error ? e.message : "Failed to start break.", "error");
    }
  };

  const resumeWork = async () => {
    if (!employeeId) {
      showToast("No employee profile linked to your account.", "error");
      return;
    }

    const prevStatus = statusRef.current;
    const eventId = `evt-${Date.now()}`;
    const now = safeFormatTime(new Date());

    lastActionTimeRef.current = Date.now();
    setStatus("WORKING");
    setTimeline((prev) => [
      ...prev,
      {
        id: eventId,
        time: now,
        type: "WORK",
        title: "Resumed Work",
        subtitle: "Break ended",
      },
    ]);

    try {
      const res = await fetch(apiUrl("/api/attendance/breaks"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employeeId,
          action: "END",
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to resume work");
      }
      showToast("Resumed active work session.", "success");
    } catch (e: unknown) {
      setStatus(prevStatus);
      setTimeline((prev) => prev.filter((evt) => evt.id !== eventId));
      showToast(e instanceof Error ? e.message : "Failed to resume work.", "error");
    }
  };

  const changeWork = (proj: string, task: string) => {
    setCurrentProject(proj);
    setCurrentTask(task);
    const now = safeFormatTime(new Date());
    setTimeline((prev) => [
      ...prev,
      {
        id: `evt-${Date.now()}`,
        time: now,
        type: "WORK",
        title: proj,
        subtitle: task,
      },
    ]);
  };

  const totalAllowanceSeconds = lunchAllowanceSeconds + teaAllowanceSeconds;
  const allowedBreakSeconds = Math.min(breakSeconds, totalAllowanceSeconds);
  const excessBreakSeconds = Math.max(0, breakSeconds - totalAllowanceSeconds);
  const creditedWorkSeconds = workSeconds + usedCallSeconds + allowedBreakSeconds;
  const remainingWorkSeconds = Math.max(0, requiredWorkSeconds - creditedWorkSeconds);

  const getTargetPunchOutTime = (): string => {
    if (!punchInTime && !punchInRaw) return "--:--";

    let startDate: Date | null = null;
    if (punchInRaw) {
      const parsed = new Date(punchInRaw);
      if (!Number.isNaN(parsed.getTime())) startDate = parsed;
    }

    if (!startDate && punchInTime) {
      const match = punchInTime.match(/(\d+):(\d+)(?::\d+)?\s*(AM|PM)?/i);
      if (match) {
        let hours = parseInt(match[1], 10);
        const minutes = parseInt(match[2], 10);
        const meridian = match[3]?.toUpperCase();
        if (meridian === "PM" && hours < 12) hours += 12;
        if (meridian === "AM" && hours === 12) hours = 0;
        const d = new Date();
        d.setHours(hours, minutes, 0, 0);
        startDate = d;
      }
    }

    if (!startDate) return "--:--";

    const targetDate = new Date(
      startDate.getTime() + (requiredWorkSeconds + excessBreakSeconds) * 1000
    );
    return safeFormatTime(targetDate);
  };

  const targetPunchOutTime = getTargetPunchOutTime();

  const punchOut = () => {
    if (creditedWorkSeconds >= requiredWorkSeconds) {
      return { success: true, requiresConfirmation: false, remainingSeconds: 0 };
    }
    const remainingSeconds = requiredWorkSeconds - creditedWorkSeconds;
    return { success: false, requiresConfirmation: true, remainingSeconds };
  };

  const confirmPunchOutAnyway = async () => {
    if (isPunchingOutRef.current) return;
    isPunchingOutRef.current = true;
    try {
      const res = await fetch(apiUrl("/api/attendance/punch-out"), { method: "POST" });
      const json = await res.json().catch(() => ({}));

      if (res.ok && json.success) {
        lastActionTimeRef.current = Date.now();
        const serverPunchOutTime = safeFormatTime(json.data?.rawPunchOut || json.data?.punchOut || new Date());

        setPunchOutTime(serverPunchOutTime);
        setPunchOutRequestStatus(null);
        setStatus("DAY_COMPLETE");

        setTimeline((prev) => [
          ...prev,
          {
            id: `evt-${Date.now()}`,
            time: serverPunchOutTime,
            type: "PUNCH_OUT",
            title: "Punch Out",
            subtitle: `Day Complete at ${serverPunchOutTime}`,
          },
        ]);

        showToast("Successfully punched out for the day.", "success");
      } else {
        showToast("Failed to punch out: " + (json.error || "Unknown error"), "error");
      }
    } catch {
      showToast("Network error while punching out. Please try again.", "error");
    } finally {
      isPunchingOutRef.current = false;
    }
  };

  const toggleGeofenceError = () => setSimulatedGeofenceError((prev) => !prev);
  const toggleDeviceError = () => setSimulatedDeviceError((prev) => !prev);

  const markPunchOutPending = (reason?: string, requestedAt?: string) => {
    const reqIso = requestedAt || new Date().toISOString();
    const reqTime = safeFormatTime(reqIso);
    lastActionTimeRef.current = Date.now();
    lastPunchOutStatusRef.current = "PENDING";
    setPunchOutRequestStatus("PENDING");
    setPunchOutRequestedAt(reqIso);
    setPunchOutReason(reason || null);
    setPunchOutRejectionReason(null);
    setStatus("PUNCH_OUT_PENDING");
    setTimeline((prev) => [
      ...prev,
      {
        id: `evt-${Date.now()}`,
        time: reqTime,
        type: "PUNCH_OUT",
        title: "Early Punch-Out Pending",
        subtitle: reason ? `Clock paused • Reason: ${reason}` : `Clock paused at ${reqTime}`,
      },
    ]);
  };

  const cancelPunchOutRequest = async (): Promise<boolean> => {
    try {
      const res = await fetch(apiUrl("/api/attendance/punch-out-request"), {
        method: "DELETE",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        showToast(json.error || "Could not cancel request.", "error");
        return false;
      }
      lastActionTimeRef.current = Date.now();
      lastPunchOutStatusRef.current = null;
      setPunchOutRequestStatus(null);
      setPunchOutRequestedAt(null);
      setPunchOutReason(null);
      setStatus("WORKING");
      const nowStr = safeFormatTime(new Date());
      setTimeline((prev) => [
        ...prev,
        {
          id: `evt-${Date.now()}`,
          time: nowStr,
          type: "WORK",
          title: "Early Punch-Out Cancelled",
          subtitle: "Shift resumed",
        },
      ]);
      showToast("Early punch-out request cancelled. Your work clock has resumed.", "success");
      return true;
    } catch {
      showToast("Network error while cancelling request.", "error");
      return false;
    }
  };

  return (
    <WorkClockContext.Provider
      value={{
        status,
        workSeconds,
        breakSeconds,
        breakType,
        breakReason,
        punchInTime,
        punchInRaw,
        punchOutTime,
        punchOutRequestStatus,
        punchOutRequestedAt,
        punchOutReason,
        punchOutRejectionReason,
        currentProject,
        currentTask,
        usedLunchSeconds,
        usedTeaSeconds,
        usedCallSeconds,
        lunchAllowanceSeconds,
        teaAllowanceSeconds,
        callAllowanceSeconds,
        locationVerified,
        deviceVerified,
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
        requiredWorkSeconds,
        remainingWorkSeconds,
        creditedWorkSeconds,
        targetPunchOutTime,
      }}
    >
      {children}
    </WorkClockContext.Provider>
  );
}

export function useWorkClock() {
  const context = useContext(WorkClockContext);
  if (!context) {
    throw new Error("useWorkClock must be used within a WorkClockProvider");
  }
  return context;
}
