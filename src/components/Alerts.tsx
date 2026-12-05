import type { Alert } from "@/domain/alerts";

/**
 * Agency-facing only. These never appear on a client's report — a client
 * reading "campaigns may be paused by accident" on their own report is a phone
 * call you did not want.
 */
export function AlertList({ alerts, compact = false }: { alerts: Alert[]; compact?: boolean }) {
  if (alerts.length === 0) return null;

  return (
    <div className="no-print" style={{ display: "flex", flexDirection: "column", gap: compact ? 7 : 10 }}>
      {alerts.map((alert, i) => (
        <div
          key={`${alert.metricKey ?? "x"}-${i}`}
          style={{
            display: "flex",
            gap: 10,
            alignItems: "flex-start",
            fontSize: compact ? 14 : 15,
            lineHeight: 1.45,
            color: alert.severity === "serious" ? "var(--ink-orange)" : "var(--muted)",
          }}
        >
          <span
            aria-hidden="true"
            style={{
              width: 7,
              height: 7,
              borderRadius: 999,
              marginTop: compact ? 6 : 7,
              flex: "0 0 auto",
              background: alert.severity === "serious" ? "var(--orange)" : "var(--grey-bar)",
            }}
          />
          <span>{alert.message}</span>
        </div>
      ))}
    </div>
  );
}

export function AlertBadge({ alerts }: { alerts: Alert[] }) {
  if (alerts.length === 0) return null;
  const serious = alerts.filter((a) => a.severity === "serious").length;
  return (
    <span
      style={{
        fontSize: 13,
        fontWeight: 600,
        borderRadius: 999,
        padding: "6px 12px",
        whiteSpace: "nowrap",
        background: serious > 0 ? "var(--warn-bg)" : "#f0f2f5",
        color: serious > 0 ? "var(--ink-orange)" : "#4a5568",
      }}
    >
      {alerts.length} to look at
    </span>
  );
}
