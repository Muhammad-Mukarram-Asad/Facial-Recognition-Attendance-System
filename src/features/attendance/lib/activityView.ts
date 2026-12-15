import type { EmployeeActivityEvent } from "../types";

export type ActivityTypeFilter = "all" | "entry" | "exit";

export const ACTIVITY_TYPE_FILTERS = [
  { value: "all", label: "All" },
  { value: "entry", label: "In" },
  { value: "exit", label: "Out" },
] as const;

export function isEntry(event: EmployeeActivityEvent): boolean {
  return event.event_type.trim().toLowerCase() === "entry";
}

export function isExit(event: EmployeeActivityEvent): boolean {
  return event.event_type.trim().toLowerCase() === "exit";
}

export function sortChronologically(events: EmployeeActivityEvent[]): EmployeeActivityEvent[] {
  return [...events].sort(
    (a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp) || a.id - b.id,
  );
}

/** Distinct gate slugs, A–Z. */
export function gateOptions(events: EmployeeActivityEvent[]): string[] {
  return [...new Set(events.map((event) => event.location.trim()).filter(Boolean))].sort();
}

export function filterActivity(
  events: EmployeeActivityEvent[],
  type: ActivityTypeFilter,
  gate: string,
): EmployeeActivityEvent[] {
  return events.filter((event) => {
    if (type === "entry" && !isEntry(event)) return false;
    if (type === "exit" && !isExit(event)) return false;
    if (gate && event.location.trim() !== gate) return false;
    return true;
  });
}

export interface ActivitySummary {
  entries: number;
  exits: number;
  firstIn: string | null;
  lastOut: string | null;
  /** Sum of every entry → following exit span, in ms. */
  insideMs: number;
  /** Last event was an entry with no exit after it. */
  stillInside: boolean;
}

/**
 * Walks the day oldest first. An entry opens a stay; the next exit closes
 * it. A repeated entry while already inside, or an exit with no open stay,
 * does not change the total.
 */
export function summarizeActivity(events: EmployeeActivityEvent[]): ActivitySummary {
  const ordered = sortChronologically(events);
  let entries = 0;
  let exits = 0;
  let firstIn: string | null = null;
  let lastOut: string | null = null;
  let insideMs = 0;
  let openedAt: number | null = null;

  for (const event of ordered) {
    const time = Date.parse(event.timestamp);
    if (isEntry(event)) {
      entries += 1;
      firstIn ??= event.timestamp;
      if (openedAt == null && !Number.isNaN(time)) openedAt = time;
    } else if (isExit(event)) {
      exits += 1;
      lastOut = event.timestamp;
      if (openedAt != null && !Number.isNaN(time)) {
        insideMs += Math.max(0, time - openedAt);
        openedAt = null;
      }
    }
  }

  const last = ordered.at(-1);
  return {
    entries,
    exits,
    firstIn,
    lastOut,
    insideMs,
    stillInside: last != null && isEntry(last),
  };
}
