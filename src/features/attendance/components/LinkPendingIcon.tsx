"use client";

import { useLinkStatus } from "next/link";

import { Icon } from "@/shared/ui";

/**
 * Must render inside a `<Link>`. Shows `icon` (or nothing), swapped for a
 * spinner from the moment the link is clicked until the activity route
 * takes over. Fixed box, so nothing shifts when it swaps.
 */
export function LinkPendingIcon({ icon, size = 16 }: { icon?: string; size?: number }) {
  const { pending } = useLinkStatus();
  if (!pending && !icon) return null;
  return (
    <span
      aria-hidden
      style={{
        width: size,
        height: size,
        flex: "none",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {pending ? (
        <span
          style={{
            width: size - 2,
            height: size - 2,
            borderRadius: "50%",
            border: "2px solid var(--border-default)",
            borderTopColor: "var(--brand-blue-500)",
            animation: "ftSpin 620ms linear infinite",
          }}
        />
      ) : (
        <Icon name={icon!} size={size} />
      )}
    </span>
  );
}
