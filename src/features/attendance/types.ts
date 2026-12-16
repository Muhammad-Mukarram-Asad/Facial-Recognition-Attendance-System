import { z } from "zod";

/** GET /api/v1/attendance/attendance-full — one calendar day. */
export const attendanceRegisterSchema = z.object({
  success: z.boolean(),
  message: z.string(),
  data: z.object({
    attendance_date: z.string(),
    timestamp: z.string(),
    total: z.number(),
    records: z.array(
      z.object({
        employee_id: z.number(),
        /** HR AttendanceID from the employee master, "<Att. code>-<Emp code>" (e.g. "00010056-A-00056"); see codesFromAttendanceId. */
        attendance_id: z.string().nullable().optional(),
        name: z.string(),
        designation: z.string().nullable(),
        department: z.string().nullable(),
        check_in: z.string().nullable(),
        check_out: z.string().nullable(),
        hours: z.number().nullable(),
        /** Daily roll-up: present | absent. */
        status: z.string(),
        /** Workforce HR slug: active | inactive | blacklisted | vip. */
        employee_status: z.string().nullable().optional(),
        is_late: z.boolean(),
        is_early_departure: z.boolean(),
        image_path: z
          .string()
          .nullable()
          .optional()
          .transform((value) => (value && value.length > 0 ? value : null)),
      }),
    ),
  }),
});

export type AttendanceRegister = z.infer<typeof attendanceRegisterSchema>["data"];
export type AttendanceRecord = AttendanceRegister["records"][number];

/** Employee and attendance codes for a register row; "" when unknown. */
export interface EmployeeCodes {
  employeeCode: string;
  attendanceCode: string;
}

export const NO_CODES: EmployeeCodes = { employeeCode: "", attendanceCode: "" };

/**
 * Splits a record's attendance_id ("<attendance code>-<employee code>") at
 * the first "-". Without a "-" the whole value is the attendance code.
 */
export function codesFromAttendanceId(attendanceId: string | null | undefined): EmployeeCodes {
  const value = attendanceId?.trim();
  if (!value) return NO_CODES;
  const dash = value.indexOf("-");
  if (dash < 0) return { attendanceCode: value, employeeCode: "" };
  return {
    attendanceCode: value.slice(0, dash).trim(),
    employeeCode: value.slice(dash + 1).trim(),
  };
}

/**
 * Calendar day the user picked, with the current UTC clock and a +05:00 offset.
 * The API adds those five hours, so 14:27 UTC is read as 19:27 in Asia/Karachi.
 */
export function toRegisterTimestamp(date: Date, now = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(now.getUTCHours()).padStart(2, "0");
  const minutes = String(now.getUTCMinutes()).padStart(2, "0");
  const seconds = String(now.getUTCSeconds()).padStart(2, "0");
  return `${year}-${month}-${day}T${hours}:${minutes}:${seconds}+05:00`;
}

export function startOfToday(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

/** Daily status — the only values the register's `status` query accepts. */
export const AttendanceStatus = z.enum(["present", "absent"]);
export type AttendanceStatus = z.infer<typeof AttendanceStatus>;

/** GET /api/v1/attendance/activity/{employee_id} — raw gate events, oldest first. */
export const employeeActivitySchema = z.object({
  success: z.boolean(),
  message: z.string(),
  data: z.object({
    employee_id: z.number(),
    employee_name: z.string(),
    attendance_id: z.string().nullable().optional(),
    /** Workforce employment_status at read time. */
    employee_status: z
      .string()
      .nullable()
      .optional()
      .transform((value) => value?.trim().toLowerCase() || null),
    /** MinIO key of the enrollment photo, e.g. employees/A-00056/photo.jpg. */
    photo_path: z
      .string()
      .nullable()
      .optional()
      .transform((value) => value?.trim() || null),
    timestamp_from: z.string().nullable().optional(),
    timestamp_to: z.string().nullable().optional(),
    total: z.number(),
    events: z.array(
      z.object({
        id: z.number(),
        timestamp: z.string(),
        /** entry | exit */
        event_type: z.string(),
        /** Gate slug, e.g. gate_01. */
        location: z.string(),
        camera_id: z.string().nullable().optional(),
        confidence: z.number().nullable().optional(),
        image_path: z
          .string()
          .nullable()
          .optional()
          .transform((value) => (value && value.length > 0 ? value : null)),
      }),
    ),
  }),
});

export type EmployeeActivity = z.infer<typeof employeeActivitySchema>["data"];
export type EmployeeActivityEvent = EmployeeActivity["events"][number];

/** yyyy-mm-dd of a local calendar day. */
export function toDayParam(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Parses yyyy-mm-dd into a local calendar day; null when malformed or in the future. */
export function fromDayParam(value: string | null | undefined): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value?.trim() ?? "");
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (date.getMonth() !== Number(match[2]) - 1 || date > new Date()) return null;
  return date;
}

/** The whole Asia/Karachi calendar day, as inclusive activity bounds. */
export function toActivityRange(date: Date): { timestamp_from: string; timestamp_to: string } {
  const day = toDayParam(date);
  return {
    timestamp_from: `${day}T00:00:00+05:00`,
    timestamp_to: `${day}T23:59:59+05:00`,
  };
}
