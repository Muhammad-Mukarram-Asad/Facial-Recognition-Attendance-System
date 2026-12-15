import type { EmployeeQuery } from "@/features/employees/types";
import type { UserListQuery } from "@/features/users/types";

/**
 * Centralised query keys. Keeping them in one factory stops
 * invalidation from silently missing a cache entry.
 */
export const queryKeys = {
  dashboard: {
    analytics: (timestamp: string) => ["dashboard", "analytics", timestamp] as const,
  },
  attendance: {
    register: (
      timestamp: string,
      status?: string,
      isLate?: boolean,
      isEarlyDeparture?: boolean,
    ) =>
      ["attendance", "register", timestamp, status ?? null, Boolean(isLate), Boolean(isEarlyDeparture)] as const,
    activity: (employeeId: number, from: string | null, to: string | null) =>
      ["attendance", "activity", employeeId, from, to] as const,
  },
  liveAttendance: {
    today: () => ["live-attendance", "today"] as const,
    connection: () => ["live-attendance", "connection"] as const,
  },
  employees: {
    all: () => ["employees"] as const,
    list: (query: EmployeeQuery) => ["employees", "list", query] as const,
    directory: (includeDeleted = false) =>
      ["employees", "directory", { includeDeleted }] as const,
    detail: (id: string) => ["employees", "detail", id] as const,
    recent: () => ["employees", "recent"] as const,
  },
  auth: {
    me: () => ["auth", "me"] as const,
  },
  users: {
    all: () => ["users"] as const,
    list: (query: UserListQuery) => ["users", "list", query] as const,
  },
} as const;
