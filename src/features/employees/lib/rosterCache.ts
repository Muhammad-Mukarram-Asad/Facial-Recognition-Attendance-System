import { AUTH_SESSION_TTL_MS, getAuthToken } from "@/shared/lib/auth-token";

import type { EmployeeList } from "../types";

/**
 * Copy of the GET /employees/full roster in sessionStorage, so the directory
 * paints instantly on a reload while the request runs in the background.
 * Tied to the signed-in user. Wiped by endAuthSession (sign-out, expiry or a
 * rejected token), and by the browser when the tab closes.
 *
 * Bump ROSTER_CACHE_VERSION whenever the Employee shape changes (e.g. the
 * backend trims /full, or adds photo_path), so old copies are ignored instead of misread.
 */
const ROSTER_CACHE_KEY = "ft-employee-roster";
const ROSTER_CACHE_VERSION = 3;
/** A copy can't be older than the session that loaded it. */
const ROSTER_CACHE_MAX_AGE_MS = AUTH_SESSION_TTL_MS;

interface SavedRoster {
  v: number;
  userId: number;
  savedAt: number;
  data: EmployeeList;
}

export interface CachedRoster {
  data: EmployeeList;
  savedAt: number;
}

// The same JSON can be read twice in a row (initialData + its timestamp);
// parse it once.
let memo: { raw: string; value: SavedRoster | null } | null = null;

function readSaved(): SavedRoster | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(ROSTER_CACHE_KEY);
    if (!raw) return null;
    if (memo?.raw === raw) return memo.value;
    const parsed = JSON.parse(raw) as Partial<SavedRoster>;
    const value =
      parsed.v === ROSTER_CACHE_VERSION &&
      typeof parsed.userId === "number" &&
      typeof parsed.savedAt === "number" &&
      Array.isArray(parsed.data?.items) &&
      typeof parsed.data.total === "number"
        ? (parsed as SavedRoster)
        : null;
    memo = { raw, value };
    return value;
  } catch {
    return null;
  }
}

export function readRosterCache(userId: number): CachedRoster | undefined {
  const saved = readSaved();
  if (!getAuthToken()) {
    clearRosterCache();
    return undefined;
  }
  if (!saved || saved.userId !== userId) return undefined;
  if (Date.now() - saved.savedAt > ROSTER_CACHE_MAX_AGE_MS) {
    clearRosterCache();
    return undefined;
  }
  return { data: saved.data, savedAt: saved.savedAt };
}

export function writeRosterCache(userId: number, data: EmployeeList): void {
  // A request still running at sign-out must not save the roster again.
  if (typeof window === "undefined" || !getAuthToken()) return;
  const saved: SavedRoster = {
    v: ROSTER_CACHE_VERSION,
    userId,
    savedAt: Date.now(),
    data,
  };
  try {
    window.sessionStorage.setItem(ROSTER_CACHE_KEY, JSON.stringify(saved));
  } catch {
    // Storage full or blocked: drop the stale copy and carry on uncached.
    clearRosterCache();
  }
}

export function clearRosterCache(): void {
  if (typeof window === "undefined") return;
  memo = null;
  try {
    window.sessionStorage.removeItem(ROSTER_CACHE_KEY);
  } catch {
    // Storage blocked; nothing to clear.
  }
}
