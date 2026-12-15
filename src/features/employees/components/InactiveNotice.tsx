import { Icon } from "@/shared/ui";

/** Shown on the record of an employee who is inactive but not blacklisted. */
export function InactiveNotice() {
  return (
    <div
      role="note"
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: "14px 16px",
        borderRadius: 16,
        background: "var(--surface-sunken)",
        border: "1px solid var(--border-default)",
      }}
    >
      <span
        aria-hidden
        style={{
          width: 34,
          height: 34,
          flex: "none",
          borderRadius: 11,
          background: "var(--surface-card)",
          color: "var(--text-muted)",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Icon name="user-x" size={17} />
      </span>
      <span style={{ fontSize: 13.5, fontWeight: 700, color: "var(--text-muted)" }}>
        This employee is inactive
      </span>
    </div>
  );
}
