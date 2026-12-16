import { displayStatusOf } from "@/features/employees/lib/employmentStatus";
import { toEmployeeStatusSlug, type Employee, type EmployeeStatusSlug } from "@/features/employees/types";

export const DIRECTORY_STATUS_TABS = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
  { value: "blacklisted", label: "Blacklisted" },
  { value: "vip", label: "VIP" },
] as const;

export type DirectoryStatus = (typeof DIRECTORY_STATUS_TABS)[number]["value"];

export const DIRECTORY_SORT_OPTIONS = [
  { value: "name-asc", label: "Name (A–Z)" },
  { value: "name-desc", label: "Name (Z–A)" },
  { value: "code-asc", label: "Employee code (low to high)" },
  { value: "code-desc", label: "Employee code (high to low)" },
] as const;

export type DirectorySort = (typeof DIRECTORY_SORT_OPTIONS)[number]["value"];

/**
 * Department / designation names as select values; "" means all. Names,
 * not ids, because GET /employees/full only sends the names.
 */
export interface DirectoryFacets {
  department: string;
  designation: string;
}

export const EMPTY_DIRECTORY_FACETS: DirectoryFacets = { department: "", designation: "" };

const collator = new Intl.Collator(undefined, { sensitivity: "base", numeric: true });

export function statusOf(employee: Employee): EmployeeStatusSlug | null {
  return toEmployeeStatusSlug(employee.employmentStatus);
}

/**
 * Tabs follow the displayed status: is_active=false counts as Inactive, and
 * a blacklisted employee with is_active=false shows under both Blacklisted
 * and Inactive.
 */
function matchesStatusTab(employee: Employee, status: Exclude<DirectoryStatus, "all">): boolean {
  const display = displayStatusOf(employee.employmentStatus, employee.isActive);
  if (display === "blacklisted-inactive") return status === "blacklisted" || status === "inactive";
  return display === status;
}

const sameName = (a: string, b: string) => collator.compare(a.trim(), b.trim()) === 0;

/** `department` / `designation` are the row's resolved names. */
export function matchesDirectoryFilters(
  row: { employee: Employee; department: string; designation: string },
  status: DirectoryStatus,
  facets: DirectoryFacets,
): boolean {
  if (status !== "all" && !matchesStatusTab(row.employee, status)) return false;
  if (facets.department && !sameName(row.department, facets.department)) return false;
  if (facets.designation && !sameName(row.designation, facets.designation)) return false;
  return true;
}

export function sortEmployees(employees: Employee[], sort: DirectorySort): Employee[] {
  const byName = (a: Employee, b: Employee) => collator.compare(a.name, b.name);
  // Numeric collation: "E-9" sorts before "E-10".
  const byCode = (a: Employee, b: Employee) => collator.compare(a.employeeCode, b.employeeCode);
  const [primary, secondary] = sort.startsWith("name") ? [byName, byCode] : [byCode, byName];
  const direction = sort.endsWith("desc") ? -1 : 1;
  return [...employees].sort((a, b) => direction * (primary(a, b) || secondary(a, b)));
}

/**
 * Every catalog name plus any name only seen on the roster, A–Z and
 * de-duplicated ignoring case, as select options keyed by name.
 */
export function nameOptions(
  catalog: readonly { name: string }[],
  rosterNames: readonly string[],
) {
  const byKey = new Map<string, string>();
  for (const raw of [...catalog.map((item) => item.name), ...rosterNames]) {
    const name = raw?.trim();
    const key = name?.toLocaleLowerCase();
    if (name && !byKey.has(key)) byKey.set(key, name);
  }
  return [...byKey.values()]
    .sort(collator.compare)
    .map((name) => ({ value: name, label: name }));
}
