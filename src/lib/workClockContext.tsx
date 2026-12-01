"use client";

import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from "react";
import { useToast } from "@/components/ui/Toast";
import { useSession } from "next-auth/react";
import { apiUrl } from "@/lib/config";

export type ClockState = "NOT_PUNCHED_IN" | "WORKING" | "ON_BREAK" | "DAY_COMPLETE";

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
  markPunchOutPending: () => void;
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

export function WorkClockProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<ClockState>("NOT_PUNCHED_IN");
  const [workSeconds, setWorkSeconds] = useState<number>(0);
  const [breakSeconds, setBreakSeconds] = useState<number>(0);
  const [breakType, setBreakType] = useState<string>("Lunch");
  const [breakReason, setBreakReason] = useState<string>("");
  const [punchInTime, setPunchInTime] = useState<string | null>(null);
  const [punchInRaw, setPunchInRaw] = useState<string | null>(null);
  const [punchOutTime, setPunchOutTime] = useState<string | null>(null);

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

  // Poll attendance status every 20s (pausing when tab is hidden)
  const syncStatusFromServer = useCallback(async () => {
    if (!employeeId) return;
    if (typeof document !== "undefined" && document.hidden) return;
    if (Date.now() - lastActionTimeRef.current < 8000) return;

    try {
      const res = await fetch(
        apiUrl(`/api/attendance/status?employeeId=${encodeURIComponent(employeeId)}&t=${Date.now()}`),
        { cache: "no-store" }
      );
      if (!res.ok) return;
      const json = await res.json();
      if (!json.success || !json.data) return;

      const dbStatus = json.data.punchOutRequestStatus;
      const generalStatus = json.data.status as ClockState;

      if (lastPunchOutStatusRef.current === "PENDING" && dbStatus === "APPROVED") {
        showToast("Your early punch-out request was approved.", "success");
        setStatus("DAY_COMPLETE");
        if (json.data.punchOut) {
          const serverTime = new Date(json.data.punchOut).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          });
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
      } else if (lastPunchOutStatusRef.current === "PENDING" && dbStatus === "REJECTED") {
        showToast(
          "Your punch-out request was rejected by admin. Please continue your shift.",
          "error"
        );
        setStatus("WORKING");
        setPunchOutTime(null);
      } else {
        if (typeof json.data.workSeconds === "number") {
          setWorkSeconds((prev) =>
            Math.abs(prev - json.data.workSeconds) > 10 ? json.data.workSeconds : prev
          );
        }
        if (typeof json.data.breakSeconds === "number") {
          setBreakSeconds((prev) =>
            Math.abs(prev - json.data.breakSeconds) > 10 ? json.data.breakSeconds : prev
          );
        }
        if (typeof json.data.usedLunchSeconds === "number") {
          setUsedLunchSeconds((prev) =>
            Math.abs(prev - json.data.usedLunchSeconds) > 10 ? json.data.usedLunchSeconds : prev
          );
        }
        if (typeof json.data.usedTeaSeconds === "number") {
          setUsedTeaSeconds((prev) =>
            Math.abs(prev - json.data.usedTeaSeconds) > 10 ? json.data.usedTeaSeconds : prev
          );
        }
        if (typeof json.data.usedCallSeconds === "number") {
          setUsedCallSeconds((prev) =>
            Math.abs(prev - json.data.usedCallSeconds) > 10 ? json.data.usedCallSeconds : prev
          );
        }

        if (json.data.punchIn) {
          setPunchInRaw(json.data.punchIn);
          const correctTime = new Date(json.data.punchIn).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          });
          setPunchInTime(correctTime);
          setTimeline((prev) => {
            if (prev.length === 0 && Array.isArray(json.data.todayEvents) && json.data.todayEvents.length > 0) {
              const rebuilt: TimelineEvent[] = [
                {
                  id: "evt-punch-in",
                  time: correctTime,
                  type: "PUNCH_IN",
                  title: "Punch In",
                  subtitle: "Approved Device • Location Verified",
                },
              ];
              json.data.todayEvents.forEach((ev: any, idx: number) => {
                const evTime = new Date(ev.startedAt).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                });
                if (ev.statusType === "WORKING" && idx > 0) {
                  rebuilt.push({
                    id: `${ev.id}-resume`,
                    time: evTime,
                    type: "WORK",
                    title: "Resumed Work",
                    subtitle: "Break ended",
                  });
                } else if (ev.statusType !== "WORKING") {
                  const breakLabel = ev.notes?.includes("Lunch")
                    ? "Lunch"
                    : ev.notes?.includes("Tea")
                    ? "Tea"
                    : ev.notes?.includes("Call")
                    ? "Client Call"
                    : ev.statusType;
                  rebuilt.push({
                    id: ev.id,
                    time: evTime,
                    type: ev.statusType === "CLIENT_CALL" ? "CALL" : "BREAK",
                    title: `${breakLabel} Break`,
                    subtitle: `Started at ${evTime}`,
                  });
                }
              });
              if (json.data.punchOut) {
                const outTime = new Date(json.data.punchOut).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                });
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
          } else if (
            generalStatus === "DAY_COMPLETE" &&
            json.data.punchOut &&
            !punchOutTimeRef.current
          ) {
            const serverTime = new Date(json.data.punchOut).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            });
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

    syncStatusFromServer();
    const intervalId = setInterval(syncStatusFromServer, 20_000);
    const onVisibility = () => {
      if (!document.hidden) syncStatusFromServer();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      clearInterval(intervalId);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [isLoaded, employeeId, syncStatusFromServer]);

  // Load from localStorage on mount (with calendar date guard)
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

  // Persist to localStorage (debounced naturally via state changes)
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
    currentProject,
    currentTask,
    usedLunchSeconds,
    usedTeaSeconds,
    usedCallSeconds,
    timeline,
  ]);

  // Clean 1s ticker with zero nested state-updater side effects (React StrictMode safe)
  useEffect(() => {
    if (status !== "WORKING" && status !== "ON_BREAK") return;

    const interval = setInterval(() => {
      if (status === "WORKING") {
        setWorkSeconds((prev) => prev + 1);
      } else if (status === "ON_BREAK") {
        setBreakSeconds((prev) => prev + 1);
        if (breakType === "Lunch") setUsedLunchSeconds((l) => l + 1);
        else if (breakType === "Tea") setUsedTeaSeconds((t) => t + 1);
        else if (breakType === "Client Call") setUsedCallSeconds((c) => c + 1);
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
    const formatted = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    setPunchInTime(formatted);
    setPunchInRaw(now.toISOString());
    setWorkSeconds(0);
    setBreakSeconds(0);
    setUsedLunchSeconds(0);
    setUsedTeaSeconds(0);
    setUsedCallSeconds(0);
    setStatus("WORKING");

    setTimeline([
      {
        id: `evt-${Date.now()}`,
        time: formatted,
        type: "PUNCH_IN",
        title: "Punch In",
        subtitle: "Approved Device • Location Verified",
      },
    ]);
  };

  const startBreak = async (type: string, reason?: string) => {
    if (!employeeId) {
      showToast("No employee profile linked to your account.", "error");
      return;
    }

    const prevStatus = statusRef.current;
    const prevBreakType = breakType;
    const prevBreakReason = breakReason;
    const eventId = `evt-${Date.now()}`;
    const now = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

    lastActionTimeRef.current = Date.now();
    setBreakType(type);
    setBreakReason(reason || "");
    setStatus("ON_BREAK");
    setTimeline((prev) => [
      ...prev,
      {
        id: eventId,
        time: now,
        type: type === "Client Call" ? "CALL" : "BREAK",
        title: `${type} Break`,
        subtitle: reason ? `Reason: ${reason}` : `Started at ${now}`,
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
      showToast(`${type} break started.`, "info");
    } catch (e: unknown) {
      // Roll back optimistic state on server failure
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
    const now = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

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
    const now = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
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

  const REQUIRED_WORK_SECONDS =
    parseInt(process.env.NEXT_PUBLIC_REQUIRED_WORK_HOURS || "8", 10) * 3600;
  const totalAllowanceSeconds = lunchAllowanceSeconds + teaAllowanceSeconds;
  const allowedBreakSeconds = Math.min(breakSeconds, totalAllowanceSeconds);
  const excessBreakSeconds = Math.max(0, breakSeconds - totalAllowanceSeconds);
  const creditedWorkSeconds = workSeconds + allowedBreakSeconds;
  const remainingWorkSeconds = Math.max(0, REQUIRED_WORK_SECONDS - creditedWorkSeconds);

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
      startDate.getTime() + (REQUIRED_WORK_SECONDS + excessBreakSeconds) * 1000
    );
    return targetDate.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  };

  const targetPunchOutTime = getTargetPunchOutTime();

  // Pure check — callers invoke confirmPunchOutAnyway() explicitly to avoid double POST
  const punchOut = () => {
    if (creditedWorkSeconds >= REQUIRED_WORK_SECONDS) {
      return { success: true, requiresConfirmation: false, remainingSeconds: 0 };
    }
    const remainingSeconds = REQUIRED_WORK_SECONDS - creditedWorkSeconds;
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
        const serverPunchOutTime = new Date(json.data.punchOut).toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        });

        setPunchOutTime(serverPunchOutTime);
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
  const markPunchOutPending = () => {
    lastPunchOutStatusRef.current = "PENDING";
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
        toggleGeofenceError,
        toggleDeviceError,
        formatHMS,
        formatHM,
        requiredWorkSeconds: REQUIRED_WORK_SECONDS,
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
