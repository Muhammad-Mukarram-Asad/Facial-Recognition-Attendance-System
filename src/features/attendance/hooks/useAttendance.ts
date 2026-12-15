"use client";

import { useQuery } from "@tanstack/react-query";
import { isAxiosError } from "axios";

import { queryKeys } from "@/shared/api/query-keys";

import {
  attendanceApi,
  type AttendanceRegisterQuery,
  type EmployeeActivityQuery,
} from "../api/attendance.api";

export function useAttendanceRegister(query: AttendanceRegisterQuery) {
  return useQuery({
    queryKey: queryKeys.attendance.register(
      query.timestamp,
      query.status,
      query.is_late,
    ),
    queryFn: () => attendanceApi.register(query),
    placeholderData: (previous) => previous,
  });
}

/**
 * Full gate activity for one employee in a time range. Entry / exit and gate
 * filters are applied in the browser so switching them is instant.
 * A 404 (unknown or deleted employee) is not retried.
 */
export function useEmployeeActivity(employeeId: number, range: EmployeeActivityQuery) {
  return useQuery({
    queryKey: queryKeys.attendance.activity(
      employeeId,
      range.timestamp_from ?? null,
      range.timestamp_to ?? null,
    ),
    queryFn: () =>
      attendanceApi.activity(employeeId, {
        timestamp_from: range.timestamp_from,
        timestamp_to: range.timestamp_to,
      }),
    enabled: Number.isInteger(employeeId) && employeeId > 0,
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[2] === employeeId ? previous : undefined,
    retry: (failureCount, error) => !isNotFound(error) && failureCount < 2,
  });
}

export function isNotFound(error: unknown): boolean {
  return isAxiosError(error) && error.response?.status === 404;
}
