import type { EmployeeList } from "../types";

/**
 * Browser copy of the GET /employees/full roster, so the directory and the
 * attendance screens paint instantly on a reload while the request runs in
 * the background. Tied to the signed-in user and wiped on sign-out.
 *
 * Bump ROSTER_CACHE_VERSION whenever the Employee shape changes (e.g. the
 * backend trims /full, or adds photo_path), so old copies are ignored instead of misread.
 */
const ROSTER_CACHE_KEY = "ft-employee-roster";
const ROSTER_CACHE_VERSION = 3;
/** Older copies are dropped rather than shown. */
const ROSTER_CACHE_MAX_AGE_MS = 12 * 60 * 60_000;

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
    const raw = window.localStorage.getItem(ROSTER_CACHE_KEY);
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
  if (!saved || saved.userId !== userId) return undefined;
  if (Date.now() - saved.savedAt > ROSTER_CACHE_MAX_AGE_MS) {
    clearRosterCache();
    return undefined;
  }
  return { data: saved.data, savedAt: saved.savedAt };
}

export function writeRosterCache(userId: number, data: EmployeeList): void {
  if (typeof window === "undefined") return;
  const saved: SavedRoster = { v: ROSTER_CACHE_VERSION, userId, savedAt: Date.now(), data };
  try {
    window.localStorage.setItem(ROSTER_CACHE_KEY, JSON.stringify(saved));
  } catch {
    // Storage full or blocked: drop the stale copy and carry on uncached.
    clearRosterCache();
  }
}

export function clearRosterCache(): void {
  if (typeof window === "undefined") return;
  memo = null;
  try {
    window.localStorage.removeItem(ROSTER_CACHE_KEY);
  } catch {
    // Storage blocked; nothing to clear.
  }
}
