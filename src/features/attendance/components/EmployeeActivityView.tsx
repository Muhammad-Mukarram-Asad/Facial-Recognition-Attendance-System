"use client";

import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState } from "react";

import { streamPhotoUrl } from "@/features/dashboard/api/attendance-stream.api";
import { DateRangeFilter } from "@/features/dashboard/components/DateRangeFilter";
import {
  EmployeePhotoModal,
  type EmployeePhotoPreview,
} from "@/features/dashboard/components/EmployeePhotoModal";
import { gateLabel } from "@/features/dashboard/lib/event-label";
import { employeePhotoUrl } from "@/features/employees/api/employees.api";
import { EmploymentStatusBadge } from "@/features/employees/components/EmploymentStatusBadge";
import { useAllEmployees } from "@/features/employees/hooks/useEmployees";
import { ROUTES } from "@/shared/config/routes";
import { formatDate } from "@/shared/lib/format";
import {
  Avatar,
  Button,
  Card,
  EmptyState,
  FilterSelect,
  Icon,
  ListToolbar,
  SegmentedControl,
  SkeletonRows,
} from "@/shared/ui";

import { isNotFound, useEmployeeActivity } from "../hooks/useAttendance";
import {
  ACTIVITY_TYPE_FILTERS,
  filterActivity,
  gateOptions,
  isEntry,
  sortChronologically,
  summarizeActivity,
  type ActivityTypeFilter,
} from "../lib/activityView";
import { formatDuration, formatRecordTime } from "../lib/time";
import {
  fromDayParam,
  startOfToday,
  toActivityRange,
  toDayParam,
  type EmployeeActivityEvent,
} from "../types";

/**
 * Every entry and exit one employee made on a day, from
 * GET /attendance/activity/{employee_id} — not only first in / last out.
 */
export function EmployeeActivityView({
  employeeId,
  initialDay,
}: {
  employeeId: string;
  initialDay?: string;
}) {
  const router = useRouter();
  const id = Number(employeeId);
  const validId = Number.isInteger(id) && id > 0;
  const [date, setDate] = useState(() => fromDayParam(initialDay) ?? startOfToday());
  const [type, setType] = useState<ActivityTypeFilter>("all");
  const [gate, setGate] = useState("");
  const [preview, setPreview] = useState<EmployeePhotoPreview | null>(null);
  const closePreview = useCallback(() => setPreview(null), []);

  const range = useMemo(() => toActivityRange(date), [date]);
  const activity = useEmployeeActivity(validId ? id : 0, range);
  const roster = useAllEmployees();
  const employee = useMemo(
    () => roster.data?.items.find((item) => Number(item.id) === id) ?? null,
    [roster.data, id],
  );

  const events = useMemo(
    () => sortChronologically(activity.data?.events ?? []),
    [activity.data],
  );
  const gates = useMemo(() => gateOptions(events), [events]);
  const visible = useMemo(() => filterActivity(events, type, gate), [events, type, gate]);
  const summary = useMemo(() => summarizeActivity(events), [events]);
  const filtersActive = type !== "all" || Boolean(gate);

  const changeDate = (next: Date) => {
    setDate(next);
    setGate("");
    // Keep the day in the URL so a refresh or a shared link opens the same log.
    router.replace(ROUTES.activityFor(id, toDayParam(next)), { scroll: false });
  };

  const name = activity.data?.employee_name || employee?.name || `Employee #${employeeId}`;

  if (!validId || (activity.isError && isNotFound(activity.error))) {
    return (
      <Card padding={0}>
        <EmptyState
          message="That employee could not be found"
          icon="user-round-x"
          hint="They may have been removed from the roster."
        />
        <div style={{ display: "flex", justifyContent: "center", paddingBottom: 24 }}>
          <Button size="sm" icon="arrow-left" onClick={() => router.push(ROUTES.attendance)}>
            Back to attendance
          </Button>
        </div>
      </Card>
    );
  }

  const openPhoto = (event: EmployeeActivityEvent) => {
    if (!event.image_path) return;
    setPreview({
      name,
      imagePath: event.image_path,
      headline: isEntry(event) ? "In" : "Out",
      context: gateLabel(event.location),
      whenLabel: `${formatDate(date)} · ${formatRecordTime(event.timestamp, true)}`,
      tone: isEntry(event) ? "success" : "warning",
    });
  };

  const loading = activity.isPending || activity.isPlaceholderData;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <Card padding="16px 18px" style={{ gap: 14 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <ProfilePhoto name={name} photoPath={employee?.photoPath ?? null} />
          <div style={{ flex: "1 1 200px", minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
            <h2
              style={{
                margin: 0,
                fontSize: 19,
                fontWeight: 700,
                letterSpacing: "-0.02em",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {name}
            </h2>
            <span style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--text-faint)" }}>
                ID {id}
                {activity.data?.attendance_id ? ` · ${activity.data.attendance_id}` : ""}
              </span>
              {activity.data?.employee_status || employee ? (
                <EmploymentStatusBadge
                  status={activity.data?.employee_status ?? employee?.employmentStatus}
                  isActive={employee?.isActive ?? true}
                />
              ) : null}
            </span>
          </div>
          <DateRangeFilter date={date} onChange={changeDate} />
        </div>
        <ListToolbar
          tabs={
            <SegmentedControl
              size="sm"
              ariaLabel="Filter by entry or exit"
              options={[...ACTIVITY_TYPE_FILTERS]}
              value={type}
              onChange={(value) => setType(value as ActivityTypeFilter)}
            />
          }
          onClear={
            filtersActive
              ? () => {
                  setType("all");
                  setGate("");
                }
              : undefined
          }
        >
          <FilterSelect
            icon="door-open"
            label="Gate"
            allLabel="All gates"
            options={gates.map((slug) => ({ value: slug, label: gateLabel(slug) }))}
            value={gate}
            onChange={setGate}
          />
        </ListToolbar>
      </Card>

      {activity.isError ? (
        <Card padding="28px" style={{ alignItems: "center", gap: 12 }}>
          <span style={{ fontSize: 14.5, fontWeight: 600, color: "var(--text-body)" }}>
            Could not load this employee&apos;s activity.
          </span>
          <Button size="sm" icon="refresh-cw" onClick={() => activity.refetch()}>
            Retry
          </Button>
        </Card>
      ) : loading ? (
        <Card padding={18}>
          <SkeletonRows rows={6} height={52} />
        </Card>
      ) : (
        <>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
              gap: 12,
            }}
          >
            <SummaryTile icon="log-in" label="First in" value={formatRecordTime(summary.firstIn)} />
            <SummaryTile icon="log-out" label="Last out" value={formatRecordTime(summary.lastOut)} />
            <SummaryTile icon="arrow-left-right" label="Ins / outs" value={`${summary.entries} / ${summary.exits}`} />
            <SummaryTile
              icon="timer"
              label="Time inside"
              value={events.length ? formatDuration(summary.insideMs) : "—"}
              note={summary.stillInside ? "Last event was an entry" : undefined}
            />
          </div>

          {visible.length === 0 ? (
            <Card padding={0}>
              <EmptyState
                message={
                  events.length === 0
                    ? `No gate activity on ${formatDate(date)}`
                    : "No events match these filters"
                }
                icon={events.length === 0 ? "calendar-x" : "search-x"}
              />
            </Card>
          ) : (
            <Card padding={0} style={{ overflow: "hidden" }}>
              <div
                style={{
                  padding: "12px 18px",
                  borderBottom: "1px solid var(--border-subtle)",
                  fontSize: 12.5,
                  fontWeight: 600,
                  color: "var(--text-faint)",
                }}
              >
                {visible.length === events.length
                  ? `${events.length} event${events.length === 1 ? "" : "s"} · oldest first`
                  : `${visible.length} of ${events.length} events · oldest first`}
              </div>
              <ol style={{ listStyle: "none", margin: 0, padding: 0 }}>
                {visible.map((event, index) => (
                  <ActivityRow
                    key={event.id}
                    event={event}
                    name={name}
                    last={index === visible.length - 1}
                    onOpen={() => openPhoto(event)}
                  />
                ))}
              </ol>
            </Card>
          )}
        </>
      )}
      {preview ? <EmployeePhotoModal preview={preview} onClose={closePreview} /> : null}
    </div>
  );
}

function ActivityRow({
  event,
  name,
  last,
  onOpen,
}: {
  event: EmployeeActivityEvent;
  name: string;
  last: boolean;
  onOpen: () => void;
}) {
  const entry = isEntry(event);
  const color = entry ? "var(--success)" : "var(--warning)";
  const confidence =
    event.confidence == null ? null : `${Math.round(event.confidence * 100)}% match`;

  return (
    <li
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: "12px 18px",
        borderBottom: last ? undefined : "1px solid var(--border-subtle)",
      }}
    >
      <span
        aria-hidden
        style={{
          width: 36,
          height: 36,
          flex: "none",
          borderRadius: 11,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          color,
          background: entry ? "var(--success-bg)" : "var(--warning-bg)",
        }}
      >
        <Icon name={entry ? "log-in" : "log-out"} size={17} />
      </span>
      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
        <span style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
          <span style={{ fontFamily: "var(--font-mono)", fontSize: 14, fontWeight: 700, color: "var(--text-strong)" }}>
            {formatRecordTime(event.timestamp, true)}
          </span>
          <span style={{ fontSize: 12.5, fontWeight: 700, color }}>{entry ? "IN" : "OUT"}</span>
        </span>
        <span
          style={{
            fontSize: 12.5,
            color: "var(--text-muted)",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {[gateLabel(event.location), event.camera_id, confidence].filter(Boolean).join(" · ")}
        </span>
      </div>
      <CapturePhoto name={name} imagePath={event.image_path} onOpen={onOpen} />
    </li>
  );
}

function SummaryTile({
  icon,
  label,
  value,
  note,
}: {
  icon: string;
  label: string;
  value: string;
  note?: string;
}) {
  return (
    <Card padding="14px 16px" style={{ gap: 6 }}>
      <span style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12, fontWeight: 600, color: "var(--text-faint)" }}>
        <Icon name={icon} size={14} />
        {label}
      </span>
      <span style={{ fontFamily: "var(--font-mono)", fontSize: 18, fontWeight: 700, color: "var(--text-strong)" }}>
        {value}
      </span>
      {note ? <span style={{ fontSize: 11.5, color: "var(--text-muted)" }}>{note}</span> : null}
    </Card>
  );
}

/** Enrollment photo from the roster; initials when there is none or it fails to load. */
function ProfilePhoto({ name, photoPath }: { name: string; photoPath: string | null }) {
  const [failedPath, setFailedPath] = useState<string | null>(null);
  const src = employeePhotoUrl(photoPath);
  if (!src || failedPath === photoPath) return <Avatar name={name} size={48} />;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      width={48}
      height={48}
      onError={() => setFailedPath(photoPath)}
      style={{ width: 48, height: 48, flex: "none", borderRadius: 13, objectFit: "cover", display: "block" }}
    />
  );
}

/** Gate capture for one event; opens full size. Nothing when the event has no capture. */
function CapturePhoto({
  name,
  imagePath,
  onOpen,
}: {
  name: string;
  imagePath: string | null;
  onOpen: () => void;
}) {
  const [failedPath, setFailedPath] = useState<string | null>(null);
  const src = streamPhotoUrl(imagePath);
  if (!src || failedPath === imagePath) return null;
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`View gate capture of ${name}`}
      style={{
        padding: 0,
        border: 0,
        background: "transparent",
        borderRadius: 10,
        cursor: "zoom-in",
        lineHeight: 0,
        flex: "none",
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt=""
        width={44}
        height={44}
        loading="lazy"
        onError={() => setFailedPath(imagePath)}
        style={{ width: 44, height: 44, borderRadius: 10, objectFit: "cover", display: "block" }}
      />
    </button>
  );
}
