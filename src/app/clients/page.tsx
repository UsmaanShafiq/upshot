import Link from "next/link";
import { Shell } from "@/components/Shell";
import { listAccounts, listClients, listReports } from "@/db/queries";

export const dynamic = "force-dynamic";

export default async function ClientsPage() {
  const clients = await listClients();
  const rows = await Promise.all(
    clients.map(async (client) => {
      const [reports, accounts] = await Promise.all([listReports(client.id), listAccounts(client.id)]);
      const stale = accounts.filter((a) => a.lastSyncError !== null);
      return { client, reports, accounts, stale };
    }),
  );

  return (
    <Shell active="/clients">
      <header style={{ display: "flex", flexWrap: "wrap", gap: 24, alignItems: "flex-end", justifyContent: "space-between" }}>
        <div>
          <h1 style={{ fontSize: 44 }}>Clients</h1>
          <p className="num" style={{ margin: "8px 0 0", fontSize: 16, color: "var(--body)" }}>
            {clients.length} active
          </p>
        </div>
        <Link href="/clients/new" className="btn-primary" style={primaryLink}>
          Add client
        </Link>
      </header>

      <section style={{ background: "var(--card)", border: "1px solid var(--line)", borderRadius: "var(--r-lg)", marginTop: 32, padding: "8px 0" }}>
        <div className="table-scroll" style={{ overflowX: "auto", position: "relative" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 760 }}>
            <thead>
              <tr style={{ textAlign: "left", color: "var(--muted)" }}>
                <th scope="col" style={{ ...th, paddingLeft: 32 }}>Client</th>
                <th scope="col" style={th}>Latest report</th>
                <th scope="col" style={th}>Data sources</th>
                <th scope="col" style={{ ...th, textAlign: "right" }}>Reports</th>
                <th scope="col" style={{ ...th, paddingRight: 32 }}>
                  <span className="sr-only">Open</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ client, reports, accounts, stale }) => {
                const latest = reports[0];
                const sent = latest?.status === "approved";
                return (
                  <tr key={client.id} className="client-row" style={{ borderTop: "1px solid var(--rule)" }}>
                    <td style={{ ...cell, paddingLeft: 32 }}>
                      <Link href={`/clients/${client.id}`} style={{ color: "var(--ink)", textDecoration: "none", fontWeight: 600, fontSize: 16 }}>
                        {client.name}
                      </Link>
                      <span style={{ display: "block", fontSize: 14, color: "var(--muted)", marginTop: 4 }}>
                        {client.trade ?? "No trade set"} · {client.currencyCode}
                      </span>
                    </td>
                    <td style={cell}>
                      {latest ? (
                        <span style={{ display: "flex", alignItems: "center", gap: 8, whiteSpace: "nowrap" }}>
                          <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 4, background: sent ? "var(--blue)" : "var(--grey-bar)" }} />
                          {latest.periodLabel} · {sent ? "Sent" : "Draft"}
                        </span>
                      ) : (
                        <span style={{ color: "var(--muted)" }}>None yet</span>
                      )}
                    </td>
                    <td style={cell}>
                      {accounts.length === 0 ? (
                        <span style={{ color: "var(--muted)" }}>Typed in by hand</span>
                      ) : stale.length > 0 ? (
                        <span style={{ color: "var(--ink-orange)" }}>{stale.length} needs reconnecting</span>
                      ) : (
                        <span style={{ color: "var(--body)" }}>{accounts.length} connected</span>
                      )}
                    </td>
                    <td className="num" style={{ ...cell, textAlign: "right", color: "var(--body)" }}>
                      {reports.length}
                    </td>
                    <td style={{ ...cell, paddingRight: 32, textAlign: "right" }}>
                      <Link href={`/clients/${client.id}`} className="text-link" style={{ fontSize: 15, fontWeight: 600, color: "var(--blue-deep)" }}>
                        Open
                      </Link>
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={5} style={{ ...cell, textAlign: "center", color: "var(--body)", padding: "48px 32px" }}>
                    No clients yet. Add the first one and its first month takes about five minutes.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </Shell>
  );
}

const th: React.CSSProperties = { fontSize: 14, fontWeight: 500, padding: "16px 16px 12px" };
const cell: React.CSSProperties = { padding: "20px 16px", fontSize: 15, verticalAlign: "middle" };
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
