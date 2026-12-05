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
      <div style={{ display: "flex", flexWrap: "wrap", gap: 20, alignItems: "flex-end", justifyContent: "space-between" }}>
        <div>
          <h1>Clients</h1>
          <p style={{ margin: "8px 0 0", fontSize: 16, color: "var(--muted)" }}>
            {clients.length} active
          </p>
        </div>
        <Link
          href="/clients/new"
          style={{
            textDecoration: "none",
            fontSize: 16,
            fontWeight: 700,
            color: "#fff",
            background: "var(--ink)",
            borderRadius: "var(--r-sm)",
            padding: "14px 20px",
          }}
        >
          Add client
        </Link>
      </div>

      <div
        style={{
          background: "var(--card)",
          border: "1px solid var(--line)",
          borderRadius: "var(--r-lg)",
          marginTop: 24,
          overflowX: "auto",
        }}
      >
        <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 720 }}>
          <thead>
            <tr>
              {["Client", "Reports", "Latest", "Data", ""].map((heading) => (
                <th
                  key={heading}
                  scope="col"
                  style={{
                    textAlign: "left",
                    fontSize: 14,
                    fontWeight: 600,
                    color: "var(--muted)",
                    padding: "16px 20px",
                    borderBottom: "1px solid var(--rule)",
                  }}
                >
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ client, reports, accounts, stale }) => (
              <tr key={client.id}>
                <td style={cell}>
                  <strong style={{ fontSize: 17 }}>{client.name}</strong>
                  {client.trade && <div style={{ fontSize: 14, color: "var(--faint)", marginTop: 3 }}>{client.trade}</div>}
                </td>
                <td style={{ ...cell, color: "var(--muted)" }}>{reports.length}</td>
                <td style={{ ...cell, color: "var(--muted)" }}>{reports[0]?.periodLabel ?? "—"}</td>
                <td style={cell}>
                  {accounts.length === 0 ? (
                    <span style={{ color: "var(--faint)" }}>Manual entry</span>
                  ) : stale.length > 0 ? (
                    <span style={{ color: "var(--ink-orange)", fontWeight: 600 }}>
                      {stale.length} needs reconnecting
                    </span>
                  ) : (
                    <span style={{ color: "var(--muted)" }}>{accounts.length} connected</span>
                  )}
                </td>
                <td style={{ ...cell, textAlign: "right" }}>
                  <Link href={`/clients/${client.id}`} style={{ fontSize: 15, fontWeight: 600, textDecoration: "none" }}>
                    Open
                  </Link>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} style={{ ...cell, textAlign: "center", color: "var(--muted)", padding: "48px 20px" }}>
                  No clients yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Shell>
  );
}

const cell: React.CSSProperties = {
  padding: "18px 20px",
  borderBottom: "1px solid var(--rule)",
  fontSize: 16,
};
