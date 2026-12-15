import { apiClient, getValidated } from "@/shared/api/client";

import {
  attendanceRegisterSchema,
  employeeActivitySchema,
  type AttendanceRegister,
  type AttendanceStatus,
  type EmployeeActivity,
} from "../types";

/** Query for GET /api/v1/attendance/attendance-full. Omitted filters are not sent. */
export type AttendanceRegisterQuery = {
  timestamp: string;
  status?: AttendanceStatus;
  is_late?: boolean;
};

/** Query for GET /api/v1/attendance/activity/{employee_id}. Omitted filters are not sent. */
export type EmployeeActivityQuery = {
  timestamp_from?: string;
  timestamp_to?: string;
  event_type?: "entry" | "exit";
  location?: string;
};

export const attendanceApi = {
  /**
   * GET /api/v1/attendance/activity/{employee_id}
   * Every entry and exit for one employee from attendance_events, oldest
   * first. Strangers are not included. Unknown or deleted ids return 404.
   */
  activity: (employeeId: number, query: EmployeeActivityQuery = {}): Promise<EmployeeActivity> => {
    const params: Record<string, string> = {};
    for (const [key, value] of Object.entries(query)) {
      if (value) params[key] = value;
    }
    return getValidated(`/attendance/activity/${employeeId}`, employeeActivitySchema, { params }).then(
      (response) => response.data,
    );
  },

  /**
   * GET /api/v1/attendance/attendance-full
   * Status, lateness, and early departure combine with AND.
   * Omit status for every row. Send is_late / is_early_departure only when true.
   */
  register: (query: AttendanceRegisterQuery): Promise<AttendanceRegister> => {
    const params: Record<string, string | boolean> = { timestamp: query.timestamp };
    if (query.status) params.status = query.status;
    if (query.is_late) params.is_late = true;

    return getValidated("/attendance/attendance-full", attendanceRegisterSchema, { params }).then(
      (response) => response.data,
    );
  },

  /**
   * GET /api/v1/attendance/generate-dat — TIS machine export for the same
   * day as attendance-full. text/plain, one fixed-width line per check-in
   * (0001) or check-out (0002) of each present employee. Returns the lines,
   * without blanks; an empty array means nobody was present that day.
   */
  generateDat: async (timestamp: string): Promise<string[]> => {
    const { data } = await apiClient.get<string>("/attendance/generate-dat", {
      params: { timestamp },
      responseType: "text",
      headers: { Accept: "text/plain" },
    });
    return data
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
  },
};
