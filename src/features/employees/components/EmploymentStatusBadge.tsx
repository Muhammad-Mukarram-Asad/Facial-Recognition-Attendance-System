import { orDash } from "@/shared/lib/format";
import { Badge } from "@/shared/ui";

import { displayStatusMeta, displayStatusOf } from "../lib/employmentStatus";

/**
 * Workforce status pill. Blacklisted employees with `is_active=false` read
 * "Blacklisted + Inactive"; an unknown slug is shown as written.
 */
export function EmploymentStatusBadge({
  status,
  isActive = true,
}: {
  status: string | null | undefined;
  isActive?: boolean;
}) {
  const display = displayStatusOf(status, isActive);
  if (!display) {
    return (
      <Badge tone="neutral" dot>
        {orDash(status ?? "")}
      </Badge>
    );
  }
  const { label, tone } = displayStatusMeta(display);
  return (
    <Badge tone={tone} dot>
      {label}
    </Badge>
  );
}
