"use client";

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";
import { useSession } from "next-auth/react";
import { apiUrl } from "@/lib/config";

export interface ActivityItem {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  target: string;
  targetType: "LEAD" | "CLIENT" | "PROJECT" | "EMPLOYEE" | "INVOICE" | "TASK" | "HELP";
  details?: string;
}

export interface LeadEntity {
  id: string;
  leadNumber: string;
  clientName: string;
  contactPerson: string;
  email: string;
  phone: string;
  gstNo?: string;
  remarks?: string;
  stage: "NEW" | "CONTACTED" | "REQUIREMENTS" | "PROPOSAL" | "NEGOTIATION" | "WON" | "LOST";
  leadValue: number;
  expectedRevenue: number;
  projectScope: string;
  assignedSales: string;
  nextFollowupDate: string;
  leadPriority: "HOT" | "HIGH" | "MEDIUM" | "LOW";
  convertedClientId?: string | null;
  notes: Array<{ id: string; author: string; text: string; time: string }>;
  callHistory: Array<{ id: string; caller: string; notes: string; date: string; outcome: string }>;
  activityHistory: Array<{ id: string; time: string; text: string }>;
}

export interface ClientEntity {
  id: string;
  clientCode: string;
  companyName: string;
  contactPerson: string;
  email: string;
  phone: string;
  industry: string;
  totalBilling: number;
  paidBilling: number;
  pendingBilling: number;
  status: "ACTIVE" | "ONBOARDING" | "PAUSED";
  portalToken: string;
  activeProjects: string[];
  completedProjects: string[];
  invoices: Array<{
    id: string;
    invoiceNumber: string;
    grandTotal: number;
    status: string;
    dueDate: string;
  }>;
  notes: Array<{ id: string; author: string; text: string; time: string }>;
}

export interface EmployeeEntity {
  id: string;
  employeeId: string;
  name: string;
  email: string;
  role: "OWNER" | "SUB_ADMIN" | "SALES" | "EMPLOYEE" | "CLIENT";
  designation: string;
  department: string;
  phone: string;
  punchedIn: boolean;
  punchInTime?: string;
  todayWorkSeconds: number;
  currentProject: string;
  currentTask: string;
  assignedProjects: string[];
  todayTimeline: Array<{
    id: string;
    timeRange: string;
    activity: string;
    project: string;
    duration: string;
  }>;
  attendanceRecord: Array<{
    date: string;
    punchIn: string;
    punchOut: string;
    status: string;
    workHours: string;
  }>;
}

export interface ProjectEntity {
  id: string;
  projectCode: string;
  name: string;
  clientId: string;
  clientName: string;
  tmId: string;
  tmName: string;
  progress: number;
  currentStage: string;
  contractValue: number;
  paidValue: number;
  overdueValue: number;
  deadline: string;
  status: "IN_PROGRESS" | "ON_HOLD" | "COMPLETED";
  health: "ON_TRACK" | "AT_RISK" | "DELAYED";
  stagingUrl?: string | null;
  productionUrl?: string | null;
  portalToken?: string | null;
  scopeItems: string[];
  teamMembers: Array<{
    id: string;
    name: string;
    role: string;
    assignedDate: string;
    active: boolean;
  }>;
  removalHistory: Array<{
    id: string;
    name: string;
    role: string;
    removedDate: string;
    reason: string;
  }>;
  tasks: Array<{
    id: string;
    title: string;
    assignee: string;
    status: "TODO" | "IN_PROGRESS" | "DONE";
    priority: string;
    blockedReason?: string;
  }>;
  livingDocs: Array<{
    id: string;
    title: string;
    version: string;
    lastUpdated: string;
    author: string;
    content: string;
  }>;
  changeRequests: Array<{
    id: string;
    title: string;
    value: number;
    status: "APPROVED" | "PENDING";
    date: string;
  }>;
}

interface PrototypeStoreType {
  leads: LeadEntity[];
  clients: ClientEntity[];
  employees: EmployeeEntity[];
  projects: ProjectEntity[];
  activities: ActivityItem[];
  isLoading: boolean;
  refreshData: () => Promise<void>;
  getLeadById: (id: string) => LeadEntity | undefined;
  getClientById: (id: string) => ClientEntity | undefined;
  getEmployeeById: (id: string) => EmployeeEntity | undefined;
  getProjectById: (id: string) => ProjectEntity | undefined;
  addLead: (lead: Partial<LeadEntity>) => Promise<boolean>;
  updateLeadStage: (id: string, stage: LeadEntity["stage"]) => Promise<boolean>;
  convertLeadToClient: (leadId: string) => Promise<{
    success: boolean;
    error?: string;
    client?: { id: string; companyName: string };
    project?: { id: string; name: string };
  }>;
  addClient: (client: Partial<ClientEntity>) => Promise<boolean>;
  addLeadNote: (leadId: string, noteText: string) => Promise<boolean>;
  addLeadFollowup: (leadId: string, date: string, note: string) => Promise<boolean>;
  importClientsBatch: (
    imported: Array<{ companyName: string; contactPerson: string; email: string; phone: string }>
  ) => Promise<number>;
}

const PrototypeStoreContext = createContext<PrototypeStoreType | undefined>(undefined);

export function PrototypeStoreProvider({ children }: { children: React.ReactNode }) {
  const [leads, setLeads] = useState<LeadEntity[]>([]);
  const [clients, setClients] = useState<ClientEntity[]>([]);
  const [employees, setEmployees] = useState<EmployeeEntity[]>([]);
  const [projects, setProjects] = useState<ProjectEntity[]>([]);
  const [activities] = useState<ActivityItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const { data: session } = useSession();
  const lastFetchedRef = useRef<number>(0);

  const getLeadById = (id: string) => leads.find((l) => l.id === id || l.leadNumber === id);
  const getClientById = (id: string) => clients.find((c) => c.id === id || c.clientCode === id);
  const getEmployeeById = (id: string) =>
    employees.find((e) => e.id === id || e.employeeId === id);
  const getProjectById = (id: string) =>
    projects.find((p) => p.id === id || p.projectCode === id);

  const fetchAllData = useCallback(async () => {
    const role = session?.user?.role;
    const perms = (session?.user?.permissions as string[]) || [];
    if (!role || role === "CLIENT") return;

    setIsLoading(true);
    lastFetchedRef.current = Date.now();

    try {
      const canViewLeads =
        role === "OWNER" || role === "SALES" || (role === "SUB_ADMIN" && perms.includes("leads"));
      const canViewClients =
        role === "OWNER" ||
        role === "SALES" ||
        (role === "SUB_ADMIN" && perms.includes("clients"));
      const canViewEmployees =
        role === "OWNER" ||
        role === "SALES" ||
        role === "EMPLOYEE" ||
        role === "SUB_ADMIN";

      const [leadsRes, clientsRes, projectsRes, employeesRes] = await Promise.all([
        canViewLeads ? fetch(apiUrl("/api/leads?limit=100")).catch(() => null) : Promise.resolve(null),
        canViewClients ? fetch(apiUrl("/api/clients?limit=100")).catch(() => null) : Promise.resolve(null),
        fetch(apiUrl("/api/projects?limit=100")).catch(() => null),
        canViewEmployees ? fetch(apiUrl("/api/employees?limit=100")).catch(() => null) : Promise.resolve(null),
      ]);

      if (leadsRes && leadsRes.ok) {
        try {
          const d = await leadsRes.json();
          if (d.success && Array.isArray(d.data)) setLeads(d.data);
        } catch {}
      }
      if (clientsRes && clientsRes.ok) {
        try {
          const d = await clientsRes.json();
          if (d.success && Array.isArray(d.data)) setClients(d.data);
        } catch {}
      }
      if (projectsRes && projectsRes.ok) {
        try {
          const d = await projectsRes.json();
          if (d.success && Array.isArray(d.data)) setProjects(d.data);
        } catch {}
      }
      if (employeesRes && employeesRes.ok) {
        try {
          const d = await employeesRes.json();
          if (d.success && Array.isArray(d.data)) setEmployees(d.data);
        } catch {}
      }
    } catch {
      // ignore transient errors
    } finally {
      setIsLoading(false);
    }
  }, [session?.user?.role, session?.user?.permissions]);

  // Fetch once on session login, and softly refresh on tab focus (throttled to >= 60s)
  useEffect(() => {
    if (!session?.user?.id) return;
    fetchAllData();

    const onVisibility = () => {
      if (!document.hidden && Date.now() - lastFetchedRef.current > 60_000) {
        fetchAllData();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [session?.user?.id, fetchAllData]);

  const addLead = async (leadData: Partial<LeadEntity>): Promise<boolean> => {
    try {
      const r = await fetch(apiUrl("/api/leads"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(leadData),
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.success) {
        await fetchAllData();
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const updateLeadStage = async (id: string, stage: LeadEntity["stage"]): Promise<boolean> => {
    try {
      const r = await fetch(apiUrl(`/api/leads/${id}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stage }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.success) {
        await fetchAllData();
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const convertLeadToClient = async (leadId: string) => {
    try {
      const r = await fetch(apiUrl(`/api/leads/${leadId}/convert`), {
        method: "POST",
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.success) {
        await fetchAllData();
        return {
          success: true,
          client: d.data?.client,
          project: d.data?.project,
        };
      }
      return { success: false, error: d.error || "Failed to convert lead" };
    } catch {
      return { success: false, error: "Network error converting lead" };
    }
  };

  const addClient = async (clientData: Partial<ClientEntity>): Promise<boolean> => {
    try {
      const r = await fetch(apiUrl("/api/clients"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(clientData),
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.success) {
        await fetchAllData();
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const addLeadNote = async (leadId: string, noteText: string): Promise<boolean> => {
    try {
      const r = await fetch(apiUrl(`/api/leads/${leadId}/notes`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: noteText }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.success) {
        await fetchAllData();
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const addLeadFollowup = async (
    leadId: string,
    date: string,
    note: string
  ): Promise<boolean> => {
    try {
      const r = await fetch(apiUrl(`/api/leads/${leadId}/followups`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scheduledAt: date, notes: note }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.success) {
        await fetchAllData();
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const importClientsBatch = async (
    imported: Array<{ companyName: string; contactPerson: string; email: string; phone: string }>
  ): Promise<number> => {
    try {
      const r = await fetch(apiUrl("/api/clients/import"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clients: imported }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.success) {
        await fetchAllData();
        return d.importedCount ?? d.count ?? imported.length;
      }
      return 0;
    } catch {
      return 0;
    }
  };

  return (
    <PrototypeStoreContext.Provider
      value={{
        leads,
        clients,
        employees,
        projects,
        activities,
        isLoading,
        refreshData: fetchAllData,
        getLeadById,
        getClientById,
        getEmployeeById,
        getProjectById,
        addLead,
        updateLeadStage,
        convertLeadToClient,
        addClient,
        addLeadNote,
        addLeadFollowup,
        importClientsBatch,
      }}
    >
      {children}
    </PrototypeStoreContext.Provider>
  );
}

export function usePrototypeStore() {
  const context = useContext(PrototypeStoreContext);
  if (!context) {
    throw new Error("usePrototypeStore must be used within PrototypeStoreProvider");
  }
  return context;
}
