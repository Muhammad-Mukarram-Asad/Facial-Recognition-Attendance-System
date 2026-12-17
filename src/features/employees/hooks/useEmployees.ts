"use client";

import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useCallback } from "react";

import { queryKeys } from "@/shared/api/query-keys";
import { useAppSelector } from "@/shared/store/hooks";

import { employeesApi } from "../api/employees.api";
import { readRosterCache, writeRosterCache } from "../lib/rosterCache";
import type {
  EmployeeQuery,
  EmployeeStatusSlug,
  EmployeeWritePayload,
} from "../types";

export function useEmployees(query: EmployeeQuery = {}) {
  return useQuery({
    queryKey: queryKeys.employees.list(query),
    queryFn: () => employeesApi.list(query),
  });
}

/** A roster fetched this recently is reused as-is (e.g. right after a hover prefetch). */
const DIRECTORY_FRESH_MS = 30_000;

/**
 * Shared by useAllEmployees and the sidebar prefetch so both read and fill
 * the same cache entry. The active roster (not includeDeleted) is also kept
 * in sessionStorage per user: it is shown at once on a reload while
 * GET /employees/full refreshes it in the background.
 */
function employeeDirectoryQuery(
  includeDeleted: boolean,
  userId: number | undefined,
) {
  const persist = !includeDeleted && userId != null;
  return queryOptions({
    queryKey: queryKeys.employees.directory(includeDeleted),
    queryFn: async () => {
      const list = await employeesApi.listAll(includeDeleted);
      if (persist) writeRosterCache(userId, list);
      return list;
    },
    initialData: persist ? () => readRosterCache(userId)?.data : undefined,
    initialDataUpdatedAt: persist
      ? () => readRosterCache(userId)?.savedAt
      : undefined,
    staleTime: DIRECTORY_FRESH_MS,
    gcTime: 30 * 60_000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}

/**
 * Full roster for the employees screen. Search, filters, sorting, and
 * paging run on a copy of `items` and never refetch. Opening a screen
 * shows the cached list at once and reloads it in the background unless
 * it was fetched in the last 30 seconds. Create, update, status changes,
 * and delete invalidate this cache.
 */
export function useAllEmployees(includeDeleted = false) {
  const userId = useAppSelector((state) => state.auth.user?.id);
  return useQuery(employeeDirectoryQuery(includeDeleted, userId));
}

/**
 * Starts loading the roster before its screen opens (sidebar hover, focus,
 * or touch). Does nothing while the cached copy is still fresh.
 */
export function usePrefetchEmployeeDirectory() {
  const queryClient = useQueryClient();
  const userId = useAppSelector((state) => state.auth.user?.id);
  return useCallback(() => {
    void queryClient.query(employeeDirectoryQuery(false, userId));
  }, [queryClient, userId]);
}

export function useRecentEmployees(limit = 5) {
  return useQuery({
    queryKey: queryKeys.employees.recent(),
    queryFn: () => employeesApi.list({ limit }),
  });
}

export function useEmployeeDetail(id: string) {
  return useQuery({
    queryKey: queryKeys.employees.detail(id),
    queryFn: () => employeesApi.detail(id),
    enabled: Boolean(id),
  });
}

export function useCreateEmployee() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      input,
      photo,
    }: {
      input: EmployeeWritePayload;
      photo: File;
    }) => employeesApi.create(input, photo),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.employees.all() });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}

export function useUpdateEmployee() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: number; input: EmployeeWritePayload }) =>
      employeesApi.update(id, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.employees.all() });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}

export function useSetEmployeeStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      status,
      blacklistReason,
    }: {
      id: string;
      status: EmployeeStatusSlug;
      blacklistReason?: string;
    }) => employeesApi.setStatus(id, status, blacklistReason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.employees.all() });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}

/**
 * DELETE /api/v1/employees/{id} is a soft delete (is_active=false,
 * deleted_at=now). Every employee cache is refreshed except the deleted
 * record's own detail — refetching it would fail while its page is still
 * open and flash "not found" before the screen navigates away.
 */
export function useDeleteEmployee() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: employeesApi.remove,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.employees.all() });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}
