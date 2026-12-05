/**
 * The cross-client view, and the screen this tool should be opened on.
 *
 * It answers the question an agency owner actually has in the morning: is
 * anything wrong anywhere, before a client tells me. Clients with something
 * broken sort to the top; quiet ones stay out of the way.
 */

import Link from "next/link";
import { Shell } from "@/components/Shell";
import { AlertBadge, AlertList } from "@/components/Alerts";
import {
  clientsByIds,
  goalsFor,
  latestReportPerClient,
  listAccounts,
  listClients,
  metricsForClient,
  valuesFor,
} from "@/db/queries";
import { buildRows, goalProgress, type MetricRow } from "@/domain/metrics";
import { detectAlerts, worstSeverity, type Alert } from "@/domain/alerts";

export const dynamic = "force-dynamic";

export default async function OverviewPage() {
  const [allClients, latest] = await Promise.all([listClients(), latestReportPerClient()]);
  const byId = new Map((await clientsByIds(latest.map((r) => r.clientId))).map((c) => [c.id, c]));

  const cards = await Promise.all(
    latest.map(async (report) => {
      const client = byId.get(report.clientId);
      if (!client) return null;

      const period = String(report.period);
      const [definitions, current, previous, targets, accounts] = await Promise.all([
        metricsForClient(client.id),
        valuesFor(client.id, period),
        valuesFor(client.id, String(report.comparedTo)),
        goalsFor(client.id, period),
        listAccounts(client.id),
      ]);

      const rows = buildRows(definitions, previous, current, client.currencyCode);
      const alerts = detectAlerts({
        rows,
        goals: goalProgress(definitions, current, targets, client.currencyCode),
        brokenSources: accounts.filter((a) => a.lastSyncError).map((a) => a.label),
        wentQuiet: (current.spend ?? 0) === 0 && (previous.spend ?? 0) > 0,
      });

      return { report, client, rows, alerts };
    }),
  );

  const live = cards
    .filter((c): c is NonNullable<typeof c> => c !== null)
    // Anything broken floats to the top.
    .sort((a, b) => {
      const rank = (alerts: Alert[]) => (worstSeverity(alerts) === "serious" ? 0 : alerts.length > 0 ? 1 : 2);
      return rank(a.alerts) - rank(b.alerts) || a.client.name.localeCompare(b.client.name);
    });

  const needsAttention = live.filter((c) => c.alerts.length > 0).length;
  const awaiting = live.filter((c) => c.report.status === "draft").length;

  return (
    <Shell active="/">
      <h1>Overview</h1>
      <p style={{ margin: "8px 0 0", fontSize: 16, color: "var(--muted)" }}>
        {allClients.length} {allClients.length === 1 ? "client" : "clients"} · {awaiting} waiting on you ·{" "}
        {needsAttention === 0 ? "nothing needs looking at" : `${needsAttention} needing a look`}
      </p>

      {live.length === 0 ? (
        <div
          style={{
            background: "var(--card)",
            border: "1px solid var(--line)",
            borderRadius: "var(--r-lg)",
            padding: "64px 32px",
            marginTop: 24,
            textAlign: "center",
          }}
        >
          <h2 style={{ fontSize: 26, fontWeight: 800 }}>Nothing here yet</h2>
          <p style={{ margin: "12px auto 0", maxWidth: 420, color: "var(--muted)", lineHeight: 1.55 }}>
            Add a client and load a month of figures. The first report takes about five minutes.
          </p>
          <Link
            href="/clients/new"
            style={{
              display: "inline-block",
              marginTop: 24,
              textDecoration: "none",
              fontWeight: 700,
              color: "#fff",
              background: "var(--ink)",
              borderRadius: "var(--r-sm)",
              padding: "15px 24px",
            }}
          >
            Add your first client
          </Link>
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: 18, marginTop: 24 }}>
          {live.map(({ report, client, rows, alerts }) => (
            <ClientCard
              key={client.id}
              clientId={client.id}
              name={client.name}
              label={report.periodLabel}
              status={report.status}
              rows={rows}
              alerts={alerts}
            />
          ))}
        </div>
      )}
    </Shell>
  );
}

function ClientCard({
  clientId,
  name,
  label,
  status,
  rows,
  alerts,
}: {
  clientId: string;
  name: string;
  label: string;
  status: string;
  rows: MetricRow[];
  alerts: Alert[];
}) {
  const serious = worstSeverity(alerts) === "serious";

  return (
    <Link
      href={`/clients/${clientId}`}
      style={{
        textDecoration: "none",
        color: "inherit",
        background: "var(--card)",
        border: `1px solid ${serious ? "#f2dec4" : "var(--line)"}`,
        borderRadius: "var(--r-lg)",
        padding: "22px 24px",
        display: "block",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <strong style={{ fontSize: 18 }}>{name}</strong>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <AlertBadge alerts={alerts} />
          <span
            style={{
              fontSize: 13,
              fontWeight: 600,
              borderRadius: 999,
              padding: "6px 12px",
              background: status === "approved" ? "var(--tint)" : "#f0f2f5",
              color: status === "approved" ? "var(--ink-blue)" : "#4a5568",
            }}
          >
            {status === "approved" ? "Sent" : "Draft"}
          </span>
        </div>
      </div>
      <div style={{ fontSize: 14, color: "var(--faint)", marginTop: 3 }}>{label}</div>

      <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 16 }}>
        {rows.slice(0, 3).map((row) => (
          <div key={row.def.key} style={{ display: "flex", alignItems: "baseline", gap: 10, fontSize: 15 }}>
            <span style={{ flex: "1 1 auto", minWidth: 0, color: "var(--body)" }}>{row.def.label}</span>
            <strong style={{ whiteSpace: "nowrap" }}>{row.currentText}</strong>
            <span
              style={{
                whiteSpace: "nowrap",
                fontSize: 13,
                fontWeight: 600,
                color:
                  row.verdict === "good" ? "var(--ink-blue)" : row.verdict === "bad" ? "var(--ink-orange)" : "var(--faint)",
              }}
            >
              {row.deltaText}
            </span>
          </div>
        ))}
      </div>

      {alerts.length > 0 && (
        <div style={{ marginTop: 16, paddingTop: 14, borderTop: "1px solid var(--rule)" }}>
          <AlertList alerts={alerts.slice(0, 2)} compact />
        </div>
      )}
    </Link>
  );
}
