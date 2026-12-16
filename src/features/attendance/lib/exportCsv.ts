import Papa from "papaparse";

import type { AttendanceRecord, EmployeeCodes } from "../types";

/** attendance-full record fields, in API order. Exported as-is. */
const CSV_COLUMNS = [
  "employee_id",
  "name",
  "designation",
  "department",
  "check_in",
  "check_out",
  "hours",
  /** Daily status (present / absent / ...). */
  "status",
  /** Workforce status (active / inactive / vip / blacklisted). */
  "employee_status",
  "is_late",
  "is_early_departure",
  "image_path",
] as const satisfies readonly (keyof AttendanceRecord)[];

/**
 * Downloads attendance-full rows as a CSV file, with the employee and
 * attendance codes (split from attendance_id) added after employee_id. The UTF-8 BOM makes Excel
 * read non-ASCII names correctly when the file is opened there; Excel can
 * then save it as .xlsx. null becomes an empty cell.
 */
export function downloadAttendanceCsv(
  records: AttendanceRecord[],
  filename: string,
  codesFor: (record: AttendanceRecord) => EmployeeCodes,
) {
  // Codes go right after employee_id; the rest is attendance-full as-is.
  const [idColumn, ...restColumns] = CSV_COLUMNS;
  const csv = Papa.unparse(
    {
      fields: [idColumn, "employee_code", "attendance_code", ...restColumns],
      data: records.map((record) => {
        const codes = codesFor(record);
        return [
          record[idColumn],
          codes.employeeCode,
          codes.attendanceCode,
          ...restColumns.map((column) => record[column] ?? ""),
        ];
      }),
    },
    { newline: "\r\n" },
  );
  const blob = new Blob(["﻿", csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
