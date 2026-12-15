"use client";

import { useState } from "react";
import { toast } from "sonner";

import { formatClock } from "@/shared/lib/format";
import { Avatar, Icon } from "@/shared/ui";

import { streamPhotoUrl } from "../api/attendance-stream.api";
import { gateLabel } from "../lib/event-label";
import { playVipChime } from "../lib/vipSound";
import type { AttendanceStreamEvent } from "../types";

/** VIP toasts stay up longer than the default so they aren't missed. */
const VIP_TOAST_DURATION_MS = 15_000;

const DIRECTION = {
  in: {
    label: "IN",
    verb: "arrived",
    icon: "log-in",
    // Dashboard signature gradient (teal → blue), same as the brand buttons.
    background: "var(--gradient-brand)",
    ring: "var(--brand-teal-500)",
  },
  out: {
    label: "OUT",
    verb: "left",
    icon: "log-out",
    // Brand indigo (sidebar / primary buttons), deep → bright.
    background:
      "linear-gradient(135deg, var(--brand-indigo-800) 0%, var(--brand-indigo-500) 100%)",
    ring: "var(--brand-blue-500)",
  },
} as const;

/**
 * Pops the VIP card for one live gate event, in brand colours: the teal →
 * blue gradient for an entry, indigo for an exit, with a gold VIP ribbon. Uses the app-wide Toaster, which already
 * sits under the top bar on desktop and spans the screen width on mobile.
 * Plays the VIP chime too, unless muted from the top bar.
 */
export function notifyVipEvent(event: AttendanceStreamEvent) {
  playVipChime(event.event_type === "exit" ? "exit" : "entry");
  toast.custom(
    (id) => <VipEventToast event={event} onDismiss={() => toast.dismiss(id)} />,
    {
      duration: VIP_TOAST_DURATION_MS,
    },
  );
}

function VipEventToast({
  event,
  onDismiss,
}: {
  event: AttendanceStreamEvent;
  onDismiss: () => void;
}) {
  const direction = event.event_type === "exit" ? DIRECTION.out : DIRECTION.in;
  const name = event.employee_name || `Employee #${event.employee_id}`;
  const when = new Date(event.timestamp);
  const time = Number.isNaN(when.getTime()) ? "" : formatClock(when);

  return (
    <div
      role="status"
      aria-live="assertive"
      style={{
        position: "relative",
        width: "100%",
        boxSizing: "border-box",
        display: "flex",
        alignItems: "center",
        gap: 14,
        padding: "14px 44px 14px 14px",
        borderRadius: 16,
        background: direction.background,
        color: "#fff",
        fontFamily: "var(--font-sans)",
        // Brand-coloured ring plus an indigo-tinted drop shadow.
        boxShadow: `0 0 0 2px ${direction.ring}, 0 14px 34px -10px color-mix(in srgb, var(--brand-indigo-900) 60%, transparent)`,
      }}
    >
      <VipPhoto name={name} imagePath={event.image_path} />
      <div
        style={{
          flex: 1,
          minWidth: 0,
          display: "flex",
          flexDirection: "column",
          gap: 4,
        }}
      >
        <span
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            flexWrap: "wrap",
          }}
        >
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
              height: 22,
              padding: "0 8px",
              borderRadius: 999,
              background: "#fbbf24",
              color: "#451a03",
              fontSize: 11,
              fontWeight: 800,
              letterSpacing: "0.06em",
            }}
          >
            <Icon name="crown" size={12} strokeWidth={2.5} />
            VIP
          </span>
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
              height: 22,
              padding: "0 9px",
              borderRadius: 999,
              background: "rgba(255, 255, 255, 0.22)",
              fontSize: 12,
              fontWeight: 800,
              letterSpacing: "0.08em",
            }}
          >
            <Icon name={direction.icon} size={13} strokeWidth={2.5} />
            {direction.label}
          </span>
        </span>
        <span
          style={{
            fontSize: 15.5,
            fontWeight: 700,
            lineHeight: 1.25,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {name}
        </span>
        <span style={{ fontSize: 12.5, fontWeight: 500, opacity: 0.92 }}>
          {`VIP ${direction.verb} · ${gateLabel(event.location)}${time ? ` · ${time}` : ""}`}
        </span>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss VIP notification"
        style={{
          position: "absolute",
          top: 10,
          right: 10,
          width: 26,
          height: 26,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 0,
          border: 0,
          borderRadius: 8,
          background: "rgba(255, 255, 255, 0.18)",
          color: "#fff",
          cursor: "pointer",
        }}
      >
        <Icon name="x" size={14} strokeWidth={2.5} />
      </button>
    </div>
  );
}

function VipPhoto({
  name,
  imagePath,
}: {
  name: string;
  imagePath: string | null;
}) {
  const [failed, setFailed] = useState(false);
  const src = streamPhotoUrl(imagePath);
  const frame = {
    flex: "none",
    borderRadius: 13,
    boxShadow: "0 0 0 2px rgba(255, 255, 255, 0.85)",
    overflow: "hidden",
    lineHeight: 0,
  } as const;

  if (!src || failed) {
    return (
      <span style={frame}>
        <Avatar name={name} size={52} />
      </span>
    );
  }
  return (
    <span style={frame}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt=""
        width={52}
        height={52}
        onError={() => setFailed(true)}
        style={{ width: 52, height: 52, objectFit: "cover", display: "block" }}
      />
    </span>
  );
}
