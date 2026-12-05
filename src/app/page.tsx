/**
 * The cross-client view, and the screen this tool should be opened on.
 *
 * It answers the question an agency owner actually has in the morning: is
 * anything wrong anywhere, before a client tells me, and which reports are
 * waiting on me. Problems come first; healthy clients stay quiet in the table.
 *
 * No cross-client totals: every client is in its own currency (see PLAN.md).
 */

import Link from "next/link";
import { Shell } from "@/components/Shell";
import {
  clientsByIds,
  goalsFor,
  latestReportPerClient,
  listAccounts,
  listClients,
  metricsForClient,
  valuesFor,
  viewsFor,
} from "@/db/queries";
import { timeAgo } from "@/server/share";
import { buildRows, goalProgress, isDormant, type MetricRow } from "@/domain/metrics";
import { detectAlerts, worstSeverity, type Alert } from "@/domain/alerts";

export const dynamic = "force-dynamic";

export default async function OverviewPage() {
  const [allClients, latest] = await Promise.all([listClients(), latestReportPerClient()]);
  const byId = new Map((await clientsByIds(latest.map((r) => r.clientId))).map((c) => [c.id, c]));

  const loaded = await Promise.all(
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
      const broken = accounts.filter((a) => a.lastSyncError).map((a) => a.label);
      const dormant = isDormant(current);
      const alerts = detectAlerts({
        rows,
        goals: goalProgress(definitions, current, targets, client.currencyCode),
        brokenSources: broken,
        wentQuiet: (current.spend ?? 0) === 0 && (previous.spend ?? 0) > 0,
      });

      return { report, client, rows, alerts, broken, dormant };
    }),
  );

  const rank = (alerts: Alert[]) => (worstSeverity(alerts) === "serious" ? 0 : alerts.length > 0 ? 1 : 2);
  const live = loaded
    .filter((c): c is NonNullable<typeof c> => c !== null)
    .sort((a, b) => rank(a.alerts) - rank(b.alerts) || a.client.name.localeCompare(b.client.name));

  const views = await viewsFor(live.map((c) => c.report.id));
  const needsLook = live.filter((c) => c.alerts.length > 0);
  const drafts = live.filter((c) => c.report.status === "draft");
  const sent = live.filter((c) => c.report.status === "approved");
  const brokenCount = live.reduce((sum, c) => sum + c.broken.length, 0);
  const period = mostCommon(live.map((c) => c.report.periodLabel));

  return (
    <Shell active="/">
      <header style={{ display: "flex", flexWrap: "wrap", gap: 24, alignItems: "flex-end", justifyContent: "space-between" }}>
        <div>
          <div style={{ fontSize: 15, color: "var(--body)" }}>Overview</div>
          <h1 style={{ marginTop: 8, fontSize: 44 }}>{period ? `${period} reports` : "Your clients"}</h1>
          <p className="num" style={{ margin: "8px 0 0", fontSize: 16, color: "var(--body)" }}>
            {allClients.length} {allClients.length === 1 ? "client" : "clients"} · {drafts.length} waiting on you ·{" "}
            {needsLook.length === 0 ? "nothing needs looking at" : `${needsLook.length} needing a look`}
          </p>
        </div>
        <Link href="/clients/new" className="btn-primary" style={primaryLink}>
          Add client
        </Link>
      </header>

      {live.length === 0 ? (
        <EmptyState />
      ) : (
        <>
          <section className="stat-row" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 16, marginTop: 32 }}>
            <Stat label="Ready to review" value={drafts.length} note="Drafts waiting for your check" />
            <Stat label="Needs a look" value={needsLook.length} note="Clients with something off" warn={needsLook.length > 0} />
            <Stat label="Sent" value={sent.length} note={`of ${live.length} reports this month`} />
            <Stat
              label="Broken connections"
              value={brokenCount}
              note={brokenCount === 0 ? "All accounts reporting" : "Figures are missing until fixed"}
              warn={brokenCount > 0}
            />
          </section>

          {needsLook.length > 0 && (
            <section style={{ ...card, marginTop: 24, padding: "28px 32px 12px" }}>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 12, justifyContent: "space-between", alignItems: "baseline" }}>
                <h2>Look at these before you send</h2>
                <span style={{ fontSize: 15, color: "var(--body)" }}>Only you see this, never the client</span>
              </div>
              <div style={{ marginTop: 12 }}>
                {needsLook.map(({ client, report, alerts }, i) => (
                  <div
                    key={client.id}
                    className="attention-row"
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      alignItems: "flex-start",
                      gap: 16,
                      padding: "20px 0",
                      borderTop: i === 0 ? 0 : "1px solid var(--rule)",
                    }}
                  >
                    <div style={{ flex: "0 0 220px", minWidth: 0 }}>
                      <strong style={{ fontSize: 17, fontWeight: 600 }}>{client.name}</strong>
                      <span style={{ display: "block", fontSize: 14, color: "var(--muted)", marginTop: 4 }}>{client.trade}</span>
                    </div>
                    <ul style={{ flex: "1 1 320px", minWidth: 0, margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 8 }}>
                      {alerts.slice(0, 3).map((alert, j) => (
                        <li key={j} style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: 15, lineHeight: 1.5 }}>
                          <span
                            aria-hidden="true"
                            style={{
                              width: 8,
                              height: 8,
                              borderRadius: 4,
                              marginTop: 7,
                              flex: "0 0 auto",
                              background: alert.severity === "serious" ? "var(--orange)" : "var(--grey-bar)",
                            }}
                          />
                          <span style={{ color: alert.severity === "serious" ? "var(--ink-orange)" : "var(--body)" }}>{alert.message}</span>
                        </li>
                      ))}
                    </ul>
                    <Link href={`/reports/${report.id}`} className="text-link" style={{ fontSize: 15, fontWeight: 600, color: "var(--blue-deep)", whiteSpace: "nowrap", paddingTop: 2 }}>
                      Open report
                    </Link>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section style={{ ...card, marginTop: 24, padding: "28px 0 8px" }}>
            <div style={{ padding: "0 32px", display: "flex", flexWrap: "wrap", gap: 12, justifyContent: "space-between", alignItems: "baseline" }}>
              <h2>All clients</h2>
              <span style={{ display: "flex", gap: 16, fontSize: 14, color: "var(--body)" }}>
                <Key swatch="var(--grey-bar)" label="Last month" />
                <Key swatch="var(--blue)" label="This month" />
              </span>
            </div>
            <div className="table-scroll" style={{ overflowX: "auto", marginTop: 16, position: "relative" }}>
              <table style={{ width: "100%", minWidth: 900, borderCollapse: "collapse", fontSize: 15 }}>
                <thead>
                  <tr style={{ color: "var(--muted)", textAlign: "left" }}>
                    <Th style={{ paddingLeft: 32, minWidth: 240 }}>Client</Th>
                    <Th>Orders</Th>
                    <Th>Cost per order</Th>
                    <Th>Report</Th>
                    <Th style={{ paddingRight: 32 }}>
                      <span className="sr-only">Open</span>
                    </Th>
                  </tr>
                </thead>
                <tbody>
                  {live.map(({ client, report, rows, alerts, dormant }) => (
                    <tr key={client.id} className="client-row" style={{ borderTop: "1px solid var(--rule)" }}>
                      <Td style={{ paddingLeft: 32 }}>
                        <Link href={`/clients/${client.id}`} style={{ color: "var(--ink)", textDecoration: "none", fontWeight: 600, fontSize: 16 }}>
                          {client.name}
                        </Link>
                        <span style={{ display: "block", fontSize: 14, color: "var(--muted)", marginTop: 4 }}>
                          {client.trade} · {client.currencyCode}
                        </span>
                      </Td>
                      <Td>{dormant ? <Paused /> : <Figure row={rows.find((r) => r.def.key === "orders")} bars />}</Td>
                      <Td>{dormant ? <Paused /> : <Figure row={rows.find((r) => r.def.key === "cost_per_order")} />}</Td>
                      <Td>
                        <Status status={report.status} alerts={alerts} view={views.get(report.id)} />
                      </Td>
                      <Td style={{ paddingRight: 32, textAlign: "right" }}>
                        <Link href={`/reports/${report.id}`} className="text-link" style={{ fontSize: 15, fontWeight: 600, color: "var(--blue-deep)", whiteSpace: "nowrap" }}>
                          {report.status === "approved" ? "View" : "Review"}
                        </Link>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </Shell>
  );
}

const card: React.CSSProperties = {
  background: "var(--card)",
  border: "1px solid var(--line)",
  borderRadius: "var(--r-lg)",
};

const primaryLink: React.CSSProperties = {
  textDecoration: "none",
  fontSize: 16,
  fontWeight: 600,
  color: "#fff",
  background: "var(--navy)",
  borderRadius: "var(--r-sm)",
  padding: "12px 20px",
  display: "inline-block",
};

function Stat({ label, value, note, warn = false }: { label: string; value: number; note: string; warn?: boolean }) {
  return (
    <div style={{ ...card, padding: "20px 24px" }}>
      <div style={{ fontSize: 15, color: "var(--body)" }}>{label}</div>
      <div
        className="num"
        style={{
          fontFamily: "var(--font-display)",
          fontSize: 40,
          fontWeight: 800,
          lineHeight: 1,
          marginTop: 12,
          color: warn ? "var(--ink-orange)" : "var(--ink)",
        }}
      >
        {value}
      </div>
      <div style={{ fontSize: 14, color: "var(--muted)", marginTop: 8 }}>{note}</div>
    </div>
  );
}

function Th({ children, style }: { children?: React.ReactNode; style?: React.CSSProperties }) {
  return <th style={{ fontSize: 14, fontWeight: 500, padding: "8px 16px 12px", ...style }}>{children}</th>;
}

function Td({ children, style }: { children?: React.ReactNode; style?: React.CSSProperties }) {
  return <td style={{ padding: "20px 16px", verticalAlign: "middle", ...style }}>{children}</td>;
}

function Key({ swatch, label }: { swatch: string; label: string }) {
  return (
    <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <span style={{ width: 12, height: 12, borderRadius: 3, background: swatch, display: "block" }} />
      {label}
    </span>
  );
}

/** A figure with its verdict chip, and optionally the S8 last-vs-this bar pair. */
function Figure({ row, bars = false }: { row?: MetricRow; bars?: boolean }) {
  if (!row) return <span style={{ color: "var(--muted)" }}>No figures</span>;
  const chip =
    row.verdict === "good"
      ? { background: "var(--chip)", color: "var(--ink-blue)" }
      : row.verdict === "bad"
        ? { background: "var(--warn-bg)", color: "var(--ink-orange)" }
        : { background: "var(--neutral-chip)", color: "var(--body)" };

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
      {bars && (
        <div style={{ width: 88, display: "flex", flexDirection: "column", gap: 4 }} aria-hidden="true">
          <span style={{ height: 6, borderRadius: 3, background: "var(--grey-bar)", width: `${row.previousWidth}%`, display: "block" }} />
          <span style={{ height: 6, borderRadius: 3, background: "var(--blue)", width: `${row.currentWidth}%`, display: "block" }} />
        </div>
      )}
      <div className="num" style={{ minWidth: 64 }}>
        <strong style={{ fontSize: 17, fontWeight: 700 }}>{row.currentText}</strong>
        <span style={{ display: "block", fontSize: 13, color: "var(--muted)", marginTop: 2 }}>was {row.previousText}</span>
      </div>
      <span className="num" style={{ ...chip, fontSize: 14, fontWeight: 600, borderRadius: 14, padding: "4px 12px", whiteSpace: "nowrap" }}>
        {row.deltaText}
      </span>
    </div>
  );
}

function Paused() {
  return <span style={{ fontSize: 15, color: "var(--muted)" }}>No ads ran</span>;
}

function Status({ status, alerts, view }: { status: string; alerts: Alert[]; view?: { count: number; last: Date } }) {
  const sent = status === "approved";
  const serious = worstSeverity(alerts) === "serious";
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4, whiteSpace: "nowrap" }}>
      <span style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 15, color: "var(--ink)" }}>
        <span
          aria-hidden="true"
          style={{ width: 8, height: 8, borderRadius: 4, background: sent ? "var(--blue)" : "var(--grey-bar)", display: "block" }}
        />
        {sent ? "Sent" : "Ready to review"}
      </span>
      {sent && (
        <span style={{ fontSize: 13, color: "var(--muted)", paddingLeft: 16 }}>
          {view ? `Opened ${timeAgo(view.last)}` : "Not opened yet"}
        </span>
      )}
      {alerts.length > 0 && (
        <span style={{ fontSize: 13, color: serious ? "var(--ink-orange)" : "var(--muted)", paddingLeft: 16 }}>
          {alerts.length} {alerts.length === 1 ? "thing" : "things"} to look at
        </span>
      )}
    </div>
  );
}

function EmptyState() {
  return (
    <div style={{ ...card, padding: "64px 32px", marginTop: 32, textAlign: "center" }}>
      <h2 style={{ fontSize: 26 }}>Nothing here yet</h2>
      <p style={{ margin: "12px auto 0", maxWidth: 420, color: "var(--body)", lineHeight: 1.6 }}>
        Add a client and load a month of figures. The first report takes about five minutes.
      </p>
      <Link href="/clients/new" style={{ ...primaryLink, marginTop: 24 }}>
        Add your first client
      </Link>
    </div>
  );
}

function mostCommon(values: string[]): string | null {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  let best: string | null = null;
  let max = 0;
  for (const [v, n] of counts) if (n > max) [best, max] = [v, n];
  return best;
}
