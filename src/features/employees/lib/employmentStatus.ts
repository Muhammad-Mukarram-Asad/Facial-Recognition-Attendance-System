import type { Tone } from "@/shared/types";

import { toEmployeeStatusSlug, type EmployeeStatusSlug } from "../types";

/**
 * What the UI shows for an employee's status. `blacklisted-inactive` is a
 * blacklisted employee whose `is_active` is also false.
 */
export type EmploymentDisplayStatus = EmployeeStatusSlug | "blacklisted-inactive";

const DISPLAY: Record<EmploymentDisplayStatus, { label: string; tone: Tone }> = {
  active: { label: "Active", tone: "success" },
  inactive: { label: "Inactive", tone: "neutral" },
  blacklisted: { label: "Blacklisted", tone: "high" },
  "blacklisted-inactive": { label: "Blacklisted + Inactive", tone: "high" },
  vip: { label: "VIP", tone: "brand" },
};

/**
 * `is_active=false` wins over active / VIP: the employee is shown as
 * inactive. Blacklisted keeps its own label, combined with inactive.
 */
export function displayStatusOf(
  employmentStatus: string | null | undefined,
  isActive = true,
): EmploymentDisplayStatus | null {
  const slug = toEmployeeStatusSlug(employmentStatus);
  if (slug === "blacklisted") return isActive ? "blacklisted" : "blacklisted-inactive";
  if (!isActive) return "inactive";
  return slug;
}

/** Inactive and not blacklisted. */
export function isInactiveOnly(employmentStatus: string | null | undefined, isActive: boolean): boolean {
  return displayStatusOf(employmentStatus, isActive) === "inactive";
}

/**
 * How a roster row is painted: inactive or blacklisted rows are greyed out,
 * an employee who is both gets a red row.
 */
export type EmployeeRowTone = "normal" | "muted" | "danger";

export function rowToneOf(employmentStatus: string | null | undefined, isActive: boolean): EmployeeRowTone {
  const display = displayStatusOf(employmentStatus, isActive);
  if (display === "blacklisted-inactive") return "danger";
  if (display === "blacklisted" || display === "inactive") return "muted";
  return "normal";
}

export function isBlacklistedInactive(employmentStatus: string | null | undefined, isActive: boolean): boolean {
  return displayStatusOf(employmentStatus, isActive) === "blacklisted-inactive";
}

export function displayStatusMeta(status: EmploymentDisplayStatus): { label: string; tone: Tone } {
  return DISPLAY[status];
}
