"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { toast } from "sonner";

import { DateRangeFilter } from "@/features/dashboard/components/DateRangeFilter";
import {
  EmployeePhotoModal,
  type EmployeePhotoPreview,
} from "@/features/dashboard/components/EmployeePhotoModal";
import { streamPhotoUrl } from "@/features/dashboard/api/attendance-stream.api";
import { useDepartments } from "@/features/departments/hooks/useDepartments";
import { useDesignations } from "@/features/designations/hooks/useDesignations";
import { ROUTES } from "@/shared/config/routes";
import { formatDate, orDash } from "@/shared/lib/format";
import { useIsDesktop } from "@/shared/hooks/useMediaQuery";
import { Avatar, Badge, Button, Card, Checkbox, EmptyState, Icon, SkeletonRows } from "@/shared/ui";
import type { Tone } from "@/shared/types";

import { attendanceApi, type AttendanceRegisterQuery } from "../api/attendance.api";
import { useAttendanceRegister } from "../hooks/useAttendance";
import { downloadAttendanceCsv } from "../lib/exportCsv";
import { downloadAsDatFile } from "../lib/exportDat";
import { formatRecordTime } from "../lib/time";
import {
  DEFAULT_SORT,
  EMPTY_FACETS,
  facetOptions,
  matchesFacets,
  sortRecords,
  type RegisterFacets,
  type RegisterSort,
} from "../lib/registerView";
import { AttendanceToolbar } from "./AttendanceToolbar";
import { LinkPendingIcon } from "./LinkPendingIcon";
import {
  AttendanceStatus,
  codesFromAttendanceId,
  startOfToday,
  toDayParam,
  toRegisterTimestamp,
  type AttendanceRecord,
  type EmployeeCodes,
  type AttendanceRegister,
} from "../types";

const PAGE_SIZE = 100;
const PAGE_WINDOW = 5;

/**
 * Status chips on the attendance register. Present and absent are the daily
 * `status` the API filters on. Inactive, VIP and blacklisted can come back
 * in `status` or in the workforce `employee_status`; the API can't filter
 * them, so they're applied to the full day's rows here.
 */
const FILTER_STATUSES = ["present", "absent", "inactive", "vip", "blacklisted"] as const;
type RecordStatus = (typeof FILTER_STATUSES)[number];

const STATUS_META: Record<RecordStatus, { label: string; tone: Tone }> = {
  present: { label: "Present", tone: "success" },
  absent: { label: "Absent", tone: "high" },
  inactive: { label: "Inactive", tone: "neutral" },
  vip: { label: "VIP", tone: "brand" },
  blacklisted: { label: "Blacklisted", tone: "high" },
};

const STATUS_FILTERS = [
  { value: "all" as const, label: "All" },
  ...FILTER_STATUSES.map((value) => ({ value, label: STATUS_META[value].label })),
];

type StatusFilter = (typeof STATUS_FILTERS)[number]["value"];

/** Present and absent go out as `status`. Every other chip fetches every row. */
function filterToQuery(timestamp: string, filter: StatusFilter): AttendanceRegisterQuery {
  if (filter === "present" || filter === "absent") {
    return { timestamp, status: filter satisfies AttendanceStatus };
  }
  return { timestamp };
}

/** Rows whose photo preview is painted as a warning. */
const FLAGGED_STATUSES = new Set<string>(["absent", "inactive", "blacklisted"]);

function normalizeStatus(value: string | null | undefined): string {
  return value?.trim().toLowerCase() ?? "";
}

/** Inactive / VIP / blacklisted chips match the row's `status` or its `employee_status`. */
function matchesStatusFilter(record: AttendanceRecord, filter: StatusFilter): boolean {
  if (filter === "all" || filter === "present" || filter === "absent") return true;
  return normalizeStatus(record.status) === filter || normalizeStatus(record.employee_status) === filter;
}

const GRID =
  "28px minmax(180px,1.5fr) 72px 96px 96px minmax(120px,1fr) minmax(120px,1fr) 88px 88px 64px 104px 120px 72px 110px 36px";
const TABLE_MIN_WIDTH = 1520;

/** Badge styles: every filter status, plus "active" which employee_status can be. */
const BADGE_META: Record<string, { label: string; tone: Tone }> = {
  ...STATUS_META,
  active: { label: "Active", tone: "success" },
};

function statusMeta(status: string): { label: string; tone: Tone } | null {
  const slug = normalizeStatus(status);
  return Object.hasOwn(BADGE_META, slug) ? BADGE_META[slug] : null;
}

function statusTone(status: string): Tone {
  const slug = normalizeStatus(status);
  if (slug === "late") return "warning";
  return statusMeta(slug)?.tone ?? "neutral";
}

/** One status pill, shown as the response sends it; "—" when empty. */
function StatusBadge({ value }: { value: string | null | undefined }) {
  const status = normalizeStatus(value);
  if (!status) return <Cell>—</Cell>;
  // The span takes the grid cell's width, so the pill stays as wide as its text.
  return (
    <span>
      <Badge tone={statusTone(status)} dot>
        {statusLabel(status)}
      </Badge>
    </span>
  );
}

/** Known statuses get their label; anything else is shown as sent. */
function statusLabel(status: string): string {
  return statusMeta(status)?.label ?? status.replace(/_/g, " ");
}

/** attendance-2026-04-21.dat (or .csv) for the picked calendar day. */
function exportFilename(date: Date, extension: "dat" | "csv"): string {
  return `attendance-${toDayParam(date)}.${extension}`;
}

function yesNo(value: boolean): string {
  return value ? "Yes" : "No";
}

function copyRegister(data: AttendanceRegister): AttendanceRegister {
  return {
    ...data,
    records: data.records.map((record) => ({ ...record })),
  };
}

export function AttendanceView() {
  const isDesktop = useIsDesktop();
  const [date, setDate] = useState(startOfToday);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [facets, setFacets] = useState<RegisterFacets>(EMPTY_FACETS);
  const [sort, setSort] = useState<RegisterSort>(DEFAULT_SORT);
  const [page, setPage] = useState(1);
  const [windowStart, setWindowStart] = useState(1);
  const [preview, setPreview] = useState<EmployeePhotoPreview | null>(null);
  const [exporting, setExporting] = useState(false);
  /** Checked employee ids. Cleared when the day or the fetched status changes. */
  const [selected, setSelected] = useState<ReadonlySet<number>>(() => new Set());
  const closePreview = useCallback(() => setPreview(null), []);
  const { items: departmentCatalog } = useDepartments();
  const { items: designationCatalog } = useDesignations();
  const timestamp = useMemo(() => toRegisterTimestamp(date), [date]);
  const register = useAttendanceRegister(filterToQuery(timestamp, statusFilter));

  // Date, status, search, filters and sort each restart the list at page 1.
  const listKey = `${timestamp}|${statusFilter}|${search}|${facets.department}|${facets.designation}|${sort}`;
  const [settledListKey, setSettledListKey] = useState(listKey);
  const listChanged = listKey !== settledListKey;
  if (listChanged) {
    setSettledListKey(listKey);
    setPage(1);
    setWindowStart(1);
  }

  // A different day or status fetches different rows, so the checks no longer apply.
  const selectionKey = `${timestamp}|${statusFilter}`;
  const [settledSelectionKey, setSettledSelectionKey] = useState(selectionKey);
  if (selectionKey !== settledSelectionKey) {
    setSettledSelectionKey(selectionKey);
    setSelected(new Set());
  }

  const snapshot = useMemo(
    () => (register.data ? copyRegister(register.data) : null),
    [register.data],
  );
  const records = useMemo(() => snapshot?.records ?? [], [snapshot]);
  /** Codes come from each record's attendance_id, so no roster request is needed. */
  const codesFor = useCallback(
    (record: AttendanceRecord) => codesFromAttendanceId(record.attendance_id),
    [],
  );
  const imageFor = useCallback((record: AttendanceRecord) => record.image_path ?? null, []);
  const openPhoto = useCallback(
    (record: AttendanceRecord) => {
      const imagePath = record.image_path ?? null;
      if (!imagePath) return;
      const checkIn = formatRecordTime(record.check_in);
      const dayLabel = formatDate(date);
      const flagged =
        FLAGGED_STATUSES.has(normalizeStatus(record.status)) ||
        FLAGGED_STATUSES.has(normalizeStatus(record.employee_status)) ||
        record.is_late ||
        record.is_early_departure;
      setPreview({
        name: record.name,
        imagePath,
        headline: statusLabel(record.status),
        context: record.department?.trim() || "",
        whenLabel: checkIn === "—" ? dayLabel : `${dayLabel} · ${checkIn}`,
        tone: flagged ? "warning" : "success",
      });
    },
    [date],
  );
  /** Every department and designation, not only the ones on this day's rows. */
  const departmentOptions = useMemo(
    () => facetOptions(departmentCatalog, records, (record) => record.department),
    [departmentCatalog, records],
  );
  const designationOptions = useMemo(
    () => facetOptions(designationCatalog, records, (record) => record.designation),
    [designationCatalog, records],
  );
  const facetsActive = Boolean(facets.department || facets.designation);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const matching = records.filter((record) => {
      if (!matchesStatusFilter(record, statusFilter)) return false;
      if (!matchesFacets(record, facets)) return false;
      if (!query) return true;
      const codes = codesFor(record);
      return [
        record.name,
        String(record.employee_id),
        codes.employeeCode,
        codes.attendanceCode,
        record.designation,
        record.department,
        record.status,
        record.employee_status,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(query);
    });
    return sortRecords(matching, sort);
  }, [records, search, statusFilter, facets, sort, codesFor]);

  /** Checked rows that are on the fetched day, in the list's sort order. */
  const selectedRecords = useMemo(
    () => sortRecords(records.filter((record) => selected.has(record.employee_id)), sort),
    [records, selected, sort],
  );
  const filteredIds = useMemo(() => filtered.map((record) => record.employee_id), [filtered]);
  const checkedInView = filteredIds.filter((id) => selected.has(id)).length;
  const allInViewChecked = filteredIds.length > 0 && checkedInView === filteredIds.length;

  const toggleOne = useCallback((employeeId: number) => {
    setSelected((previous) => {
      const next = new Set(previous);
      if (next.has(employeeId)) next.delete(employeeId);
      else next.add(employeeId);
      return next;
    });
  }, []);

  /** Header checkbox: every row matching the current search and filters, on all pages. */
  const toggleAllInView = () => {
    setSelected((previous) => {
      const next = new Set(previous);
      if (allInViewChecked) for (const id of filteredIds) next.delete(id);
      else for (const id of filteredIds) next.add(id);
      return next;
    });
  };

  /** attendance-full rows as they are: the checked rows, or every row in view when none are checked. */
  const exportCsv = () => {
    const rows = selectedRecords.length > 0 ? selectedRecords : filtered;
    if (rows.length === 0) {
      toast.error("No attendance rows to export.");
      return;
    }
    downloadAttendanceCsv(rows, exportFilename(date, "csv"), codesFor);
  };

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(listChanged ? 1 : page, pageCount);
  const currentWindowStart = listChanged || windowStart > pageCount ? 1 : windowStart;
  if (!listChanged && (currentPage !== page || currentWindowStart !== windowStart)) {
    setPage(currentPage);
    setWindowStart(currentWindowStart);
  }
  const pageRecords = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const rangeStart = pageRecords.length > 0 ? (currentPage - 1) * PAGE_SIZE + 1 : 0;
  const rangeEnd = pageRecords.length > 0 ? rangeStart + pageRecords.length - 1 : 0;

  /** TIS .dat export of the picked day (present employees only). */
  const exportRecords = useCallback(async () => {
    setExporting(true);
    try {
      const lines = await attendanceApi.generateDat(timestamp);
      if (lines.length === 0) {
        toast.error("No present attendance to export for this day.");
        return;
      }
      downloadAsDatFile(lines, exportFilename(date, "dat"));
    } catch {
      toast.error("Could not export attendance records.");
    } finally {
      setExporting(false);
    }
  }, [date, timestamp]);

  const selectPage = (next: number) => {
    const clicked = Math.min(Math.max(1, next), pageCount);
    const windowEnd = Math.min(pageCount, currentWindowStart + PAGE_WINDOW - 1);
    let start = currentWindowStart;
    // The last visible number becomes the start of the next window: 1–5, then 5–9, then 9–13.
    if (clicked === windowEnd && clicked < pageCount) start = clicked;
    else if (clicked < currentWindowStart) start = Math.max(1, clicked - PAGE_WINDOW + 1);
    else if (clicked > windowEnd) start = clicked;
    setWindowStart(start);
    setPage(clicked);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <Card padding="16px 18px" style={{ gap: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <DateRangeFilter date={date} onChange={setDate} />
          <label
            style={{
              flex: "1 1 240px",
              minWidth: 0,
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: "10px 14px",
              borderRadius: "var(--radius-pill)",
              border: "1px solid var(--border-default)",
              background: "var(--surface-card)",
            }}
          >
            <Icon name="search" size={17} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search name, ID, code, designation, department, or status"
              aria-label="Search attendance records"
              style={{
                flex: 1,
                minWidth: 0,
                border: "none",
                outline: "none",
                background: "transparent",
                fontSize: 14,
                color: "var(--text-strong)",
              }}
            />
          </label>
          <span style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text-faint)" }}>
            {snapshot ? `${filtered.length} of ${snapshot.total}` : "—"}
          </span>
          <Button
            variant="secondary"
            size="sm"
            icon="download"
            loading={exporting}
            onClick={() => void exportRecords()}
          >
            Export DAT
          </Button>
          <Button
            variant="secondary"
            size="sm"
            icon="file-spreadsheet"
            disabled={!register.data || register.isPlaceholderData}
            title={
              selectedRecords.length > 0
                ? `Export the ${selectedRecords.length} checked employees as CSV`
                : "Export every row in view as CSV"
            }
            onClick={exportCsv}
          >
            {selectedRecords.length > 0 ? `Export CSV (${selectedRecords.length})` : "Export CSV"}
          </Button>
        </div>
        {selectedRecords.length > 0 ? (
          <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 12.5, color: "var(--text-muted)" }}>
            <span style={{ fontWeight: 600, color: "var(--text-brand)" }}>
              {selectedRecords.length} selected
            </span>
            <button
              type="button"
              onClick={() => setSelected(new Set())}
              style={{
                padding: 0,
                border: 0,
                background: "transparent",
                fontSize: 12.5,
                fontWeight: 600,
                color: "var(--text-muted)",
                textDecoration: "underline",
                cursor: "pointer",
              }}
            >
              Clear selection
            </button>
          </div>
        ) : null}
        <AttendanceToolbar
          statusOptions={[...STATUS_FILTERS]}
          status={statusFilter}
          onStatusChange={setStatusFilter}
          departments={departmentOptions}
          designations={designationOptions}
          facets={facets}
          onFacetsChange={setFacets}
          sort={sort}
          onSortChange={setSort}
          onClear={() => setFacets(EMPTY_FACETS)}
        />
      </Card>

      {register.isError ? (
        <Card padding="28px" style={{ alignItems: "center", gap: 12 }}>
          <span style={{ fontSize: 14.5, fontWeight: 600, color: "var(--text-body)" }}>
            Could not load attendance records.
          </span>
          <Button size="sm" icon="refresh-cw" onClick={() => register.refetch()}>
            Retry
          </Button>
        </Card>
      ) : register.isPending || !register.data || register.isPlaceholderData ? (
        <Card padding={18}>
          <SkeletonRows rows={8} height={44} />
        </Card>
      ) : filtered.length === 0 ? (
        <Card padding={0}>
          <EmptyState
            message={
              records.length === 0
                ? "No attendance rows for this day"
                : search.trim()
                  ? "No records match that search"
                  : facetsActive
                    ? "No records match these filters"
                    : "No records match that status"
            }
            icon="search-x"
          />
        </Card>
      ) : (
        <>
          {isDesktop ? (
            <RecordTable
              records={pageRecords}
              day={toDayParam(date)}
              imageFor={imageFor}
              codesFor={codesFor}
              onOpen={openPhoto}
              selected={selected}
              onToggle={toggleOne}
              allChecked={allInViewChecked}
              someChecked={checkedInView > 0 && !allInViewChecked}
              onToggleAll={toggleAllInView}
            />
          ) : (
            <RecordCards
              records={pageRecords}
              day={toDayParam(date)}
              imageFor={imageFor}
              codesFor={codesFor}
              onOpen={openPhoto}
              selected={selected}
              onToggle={toggleOne}
              allChecked={allInViewChecked}
              someChecked={checkedInView > 0 && !allInViewChecked}
              onToggleAll={toggleAllInView}
              total={filteredIds.length}
            />
          )}
          <RecordPagination
            page={currentPage}
            pageCount={pageCount}
            windowStart={currentWindowStart}
            rangeStart={rangeStart}
            rangeEnd={rangeEnd}
            total={filtered.length}
            onSelect={selectPage}
          />
        </>
      )}
      {preview ? <EmployeePhotoModal preview={preview} onClose={closePreview} /> : null}
    </div>
  );
}

function RecordPagination({
  page,
  pageCount,
  windowStart,
  rangeStart,
  rangeEnd,
  total,
  onSelect,
}: {
  page: number;
  pageCount: number;
  windowStart: number;
  rangeStart: number;
  rangeEnd: number;
  total: number;
  onSelect: (page: number) => void;
}) {
  const windowEnd = Math.min(pageCount, windowStart + PAGE_WINDOW - 1);
  const pages: number[] = [];
  for (let number = windowStart; number <= windowEnd; number += 1) pages.push(number);

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 8,
      }}
    >
      <span style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
        Showing {rangeStart.toLocaleString()}–{rangeEnd.toLocaleString()} of {total.toLocaleString()}
      </span>
      <nav aria-label="Attendance record pages" style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <Button variant="ghost" size="sm" icon="chevron-left" disabled={page <= 1} onClick={() => onSelect(page - 1)}>
          Prev
        </Button>
        {pages.map((number) => (
          <button
            key={number}
            type="button"
            onClick={() => onSelect(number)}
            aria-current={number === page ? "page" : undefined}
            style={{
              padding: "5px 12px",
              border: "none",
              borderRadius: "var(--radius-pill)",
              cursor: "pointer",
              fontSize: 12.5,
              fontWeight: number === page ? 700 : 500,
              background: number === page ? "var(--interactive-primary)" : "transparent",
              color: number === page ? "#fff" : "var(--text-muted)",
            }}
          >
            {number}
          </button>
        ))}
        <Button
          variant="ghost"
          size="sm"
          icon="chevron-right"
          iconPosition="end"
          disabled={page >= pageCount}
          onClick={() => onSelect(page + 1)}
        >
          Next
        </Button>
      </nav>
    </div>
  );
}

interface SelectionProps {
  selected: ReadonlySet<number>;
  onToggle: (employeeId: number) => void;
  allChecked: boolean;
  someChecked: boolean;
  onToggleAll: () => void;
}

function RecordTable({
  records,
  day,
  imageFor,
  codesFor,
  onOpen,
  selected,
  onToggle,
  allChecked,
  someChecked,
  onToggleAll,
}: {
  records: AttendanceRecord[];
  day: string;
  imageFor: (record: AttendanceRecord) => string | null;
  codesFor: (record: AttendanceRecord) => EmployeeCodes;
  onOpen: (record: AttendanceRecord) => void;
} & SelectionProps) {
  return (
    <Card padding={0} style={{ overflow: "hidden" }}>
      <div style={{ overflowX: "auto" }}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: GRID,
            gap: 12,
            padding: "12px 18px",
            borderBottom: "1px solid var(--border-subtle)",
            fontSize: 11,
            fontWeight: 700,
            letterSpacing: "0.06em",
            textTransform: "uppercase",
            color: "var(--text-faint)",
            minWidth: TABLE_MIN_WIDTH,
          }}
        >
          <IndeterminateCheckbox
            checked={allChecked}
            indeterminate={someChecked}
            onChange={onToggleAll}
            aria-label="Select every employee in this list"
          />
          <span>Employee</span>
          <span>ID</span>
          <span>Emp code</span>
          <span>Att code</span>
          <span>Designation</span>
          <span>Department</span>
          <span>Check in</span>
          <span>Check out</span>
          <span>Hours</span>
          <span>Status</span>
          <span>Emp status</span>
          <span>Late</span>
          <span>Early departure</span>
          <span aria-hidden />
        </div>
        {records.map((record, index) => (
          <div
            key={`${record.employee_id}-${index}`}
            style={{
              display: "grid",
              gridTemplateColumns: GRID,
              gap: 12,
              alignItems: "center",
              padding: "12px 18px",
              borderBottom: "1px solid var(--border-subtle)",
              minWidth: TABLE_MIN_WIDTH,
              background: selected.has(record.employee_id)
                ? "color-mix(in srgb, var(--interactive-primary) 6%, transparent)"
                : undefined,
            }}
          >
            <Checkbox
              checked={selected.has(record.employee_id)}
              onChange={() => onToggle(record.employee_id)}
              aria-label={`Select ${record.name}`}
            />
            <span style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
              <RecordPhoto
                name={record.name}
                imagePath={imageFor(record)}
                size={40}
                onOpen={() => onOpen(record)}
              />
              <Link
                href={ROUTES.activityFor(record.employee_id, day)}
                prefetch={false}
                title={`View ${record.name}'s in/out history`}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  minWidth: 0,
                  fontSize: 14,
                  fontWeight: 600,
                  color: "var(--text-strong)",
                  textDecoration: "none",
                }}
              >
                <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {record.name}
                </span>
                <LinkPendingIcon size={14} />
              </Link>
            </span>
            <Cell mono>{record.employee_id}</Cell>
            <Cell mono>{orDash(codesFor(record).employeeCode)}</Cell>
            <Cell mono>{orDash(codesFor(record).attendanceCode)}</Cell>
            <Cell>{orDash(record.designation)}</Cell>
            <Cell>{orDash(record.department)}</Cell>
            <Cell mono>{formatRecordTime(record.check_in)}</Cell>
            <Cell mono>{formatRecordTime(record.check_out)}</Cell>
            <Cell mono>{record.hours == null ? "—" : String(record.hours)}</Cell>
            <StatusBadge value={record.status} />
            <StatusBadge value={record.employee_status} />
            <Cell>{yesNo(record.is_late)}</Cell>
            <Cell>{yesNo(record.is_early_departure)}</Cell>
            <ActivityLink employeeId={record.employee_id} name={record.name} day={day} />
          </div>
        ))}
      </div>
    </Card>
  );
}

function RecordCards({
  records,
  day,
  imageFor,
  codesFor,
  onOpen,
  selected,
  onToggle,
  allChecked,
  someChecked,
  onToggleAll,
  total,
}: {
  records: AttendanceRecord[];
  day: string;
  imageFor: (record: AttendanceRecord) => string | null;
  codesFor: (record: AttendanceRecord) => EmployeeCodes;
  onOpen: (record: AttendanceRecord) => void;
  total: number;
} & SelectionProps) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <label
        style={{
          display: "flex",
          alignItems: "center",
          gap: 9,
          padding: "0 4px",
          fontSize: 13,
          fontWeight: 600,
          color: "var(--text-muted)",
          cursor: "pointer",
        }}
      >
        <IndeterminateCheckbox checked={allChecked} indeterminate={someChecked} onChange={onToggleAll} />
        Select all {total.toLocaleString()}
      </label>
      {records.map((record, index) => (
        <Card
          key={`${record.employee_id}-${index}`}
          padding="14px 16px"
          style={{
            gap: 10,
            boxShadow: selected.has(record.employee_id) ? "inset 0 0 0 2px var(--interactive-primary)" : undefined,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <Checkbox
              checked={selected.has(record.employee_id)}
              onChange={() => onToggle(record.employee_id)}
              aria-label={`Select ${record.name}`}
            />
            <RecordPhoto
              name={record.name}
              imagePath={imageFor(record)}
              size={44}
              onOpen={() => onOpen(record)}
            />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 14.5, fontWeight: 700, color: "var(--text-strong)" }}>{record.name}</div>
              <div style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--text-faint)" }}>
                {record.employee_id}
              </div>
            </div>
            <StatusBadge value={record.status} />
          </div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, fontSize: 13 }}>
            <span style={{ color: "var(--text-faint)" }}>Employee status</span>
            <StatusBadge value={record.employee_status} />
          </div>
          <Field label="Employee code" value={orDash(codesFor(record).employeeCode)} />
          <Field label="Attendance code" value={orDash(codesFor(record).attendanceCode)} />
          <Field label="Designation" value={orDash(record.designation)} />
          <Field label="Department" value={orDash(record.department)} />
          <Field label="Check in" value={formatRecordTime(record.check_in)} />
          <Field label="Check out" value={formatRecordTime(record.check_out)} />
          <Field label="Hours" value={record.hours == null ? "—" : String(record.hours)} />
          <Field label="Late" value={yesNo(record.is_late)} />
          <Field label="Early departure" value={yesNo(record.is_early_departure)} />
          <Link
            href={ROUTES.activityFor(record.employee_id, day)}
            prefetch={false}
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 7,
              height: 34,
              borderRadius: "var(--radius-pill)",
              border: "1px solid var(--border-default)",
              fontSize: 13,
              fontWeight: 600,
              color: "var(--text-strong)",
              textDecoration: "none",
            }}
          >
            <LinkPendingIcon icon="history" size={15} />
            View in/out history
          </Link>
        </Card>
      ))}
    </div>
  );
}

function RecordPhoto({
  name,
  imagePath,
  size,
  onOpen,
}: {
  name: string;
  imagePath: string | null;
  size: number;
  onOpen: () => void;
}) {
  const [failedPath, setFailedPath] = useState<string | null>(null);
  const src = streamPhotoUrl(imagePath);
  const failed = imagePath != null && failedPath === imagePath;

  if (!src || failed) return <Avatar name={name} size={size} />;

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`View photo of ${name}`}
      style={{
        padding: 0,
        border: 0,
        background: "transparent",
        borderRadius: 11,
        cursor: "zoom-in",
        display: "block",
        lineHeight: 0,
        flex: "none",
      }}
    >
      <img
        src={src}
        alt=""
        width={size}
        height={size}
        onError={() => setFailedPath(imagePath)}
        style={{ width: size, height: size, borderRadius: 11, objectFit: "cover", display: "block" }}
      />
    </button>
  );
}

/** Header "select all" box; shows a dash when only some rows are checked. */
function IndeterminateCheckbox({
  indeterminate,
  ...rest
}: { indeterminate: boolean } & Omit<ComponentProps<typeof Checkbox>, "children">) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate;
  }, [indeterminate]);
  return <Checkbox ref={ref} {...rest} />;
}

function ActivityLink({ employeeId, name, day }: { employeeId: number; name: string; day: string }) {
  return (
    <Link
      href={ROUTES.activityFor(employeeId, day)}
      prefetch={false}
      aria-label={`View ${name}'s in/out history`}
      title="In/out history"
      style={{
        width: 32,
        height: 32,
        borderRadius: 10,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        color: "var(--text-muted)",
        border: "1px solid var(--border-subtle)",
      }}
    >
      <LinkPendingIcon icon="history" size={16} />
    </Link>
  );
}

function Cell({ children, mono = false }: { children: ReactNode; mono?: boolean }) {
  return (
    <span
      style={{
        fontFamily: mono ? "var(--font-mono)" : undefined,
        fontSize: 13,
        color: "var(--text-body)",
        whiteSpace: "nowrap",
        overflow: "hidden",
        textOverflow: "ellipsis",
      }}
    >
      {children}
    </span>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 13 }}>
      <span style={{ color: "var(--text-faint)" }}>{label}</span>
      <span style={{ color: "var(--text-body)", textAlign: "right" }}>{value}</span>
    </div>
  );
}
