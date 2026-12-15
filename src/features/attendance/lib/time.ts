export const ATTENDANCE_TIME_ZONE = "Asia/Karachi";

/** A UTC instant on the Asia/Karachi 12-hour clock: "09:12 am". "—" when absent or invalid. */
export function formatRecordTime(value: string | null, withSeconds = false): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: ATTENDANCE_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    second: withSeconds ? "2-digit" : undefined,
    hour12: true,
  }).formatToParts(date);
  const pick = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value;
  const hour = (pick("hour") ?? "00").padStart(2, "0");
  const minute = pick("minute") ?? "00";
  const second = withSeconds ? `:${pick("second") ?? "00"}` : "";
  const period = (pick("dayPeriod") ?? "").toLowerCase();
  return `${hour}:${minute}${second} ${period}`;
}

/** 125 minutes → "2h 05m"; under an hour → "42m". */
export function formatDuration(ms: number): string {
  const totalMinutes = Math.max(0, Math.floor(ms / 60_000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes}m`;
  return `${hours}h ${String(minutes).padStart(2, "0")}m`;
}
