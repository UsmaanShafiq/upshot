import Link from "next/link";
import { notFound } from "next/navigation";
import { Shell } from "@/components/Shell";
import { Field, Select, formCard, ghostButton, primaryButton } from "@/components/form";
import { getClient, goalsFor, listAccounts, listReports, metricsForClient } from "@/db/queries";
import { addAccount, saveGoal, saveMetricWording, saveMonth, syncNow, updateClient } from "@/server/actions";

export const dynamic = "force-dynamic";

/** Four slots covers a client with several ad accounts without needing client-side JS. */
const CHANNEL_SLOTS = 4;

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const client = await getClient(id);
  if (!client) notFound();

  const [reports, definitions, accounts] = await Promise.all([
    listReports(id),
    metricsForClient(id),
    listAccounts(id),
  ]);
  const targets = await goalsFor(id, reports[0] ? String(reports[0].period) : new Date().toISOString().slice(0, 10));

  const update = updateClient.bind(null, id);
  const addMonth = saveMonth.bind(null, id);
  const setGoal = saveGoal.bind(null, id);
  const setWording = saveMetricWording.bind(null, id);
  const addAccountHere = addAccount.bind(null, id);
  const syncHere = syncNow.bind(null, id);

  return (
    <Shell active="/clients">
      <div style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "center", justifyContent: "space-between" }}>
        <div>
          <h1 style={{ fontSize: 32 }}>{client.name}</h1>
          <p style={{ margin: "6px 0 0", fontSize: 15, color: "var(--muted)" }}>
            {client.trade ?? "No trade set"} · {client.currencyCode}
          </p>
        </div>
        <Link href="/clients" style={{ fontSize: 15, fontWeight: 600, textDecoration: "none" }}>
          All clients
        </Link>
      </div>

      <section style={{ ...formCard, marginTop: 24 }}>
        <h2>Add a month</h2>
        <p style={{ margin: "8px 0 0", fontSize: 15, color: "var(--muted)" }}>
          Figures for one month. The month before it is compared automatically, so enter them oldest first.
        </p>
        <form action={addMonth} style={{ marginTop: 18 }}>
          <input type="hidden" name="channelCount" value={CHANNEL_SLOTS} />
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 16 }}>
            <Field name="period" label="Month" type="month" />
            <Field name="periodLabel" label="What the client reads" placeholder="October" />
            <Field name="visitors" label="Website visitors" type="number" defaultValue={0} />
          </div>

          {Array.from({ length: CHANNEL_SLOTS }).map((_, i) => (
            <div
              key={i}
              style={{ marginTop: 16, paddingTop: 16, borderTop: "1px solid var(--rule)", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 16 }}
            >
              <Field
                name={`channel_${i}_label`}
                label={i === 0 ? "Channel" : `Channel ${i + 1}`}
                defaultValue={i === 0 ? "Google Ads" : i === 1 ? "Facebook and Instagram" : ""}
                placeholder="Leave blank if unused"
              />
              <Field name={`channel_${i}_orders`} label="Orders from it" type="number" defaultValue={0} />
              <Field name={`channel_${i}_spend`} label="Spend on it" type="number" defaultValue={0} />
            </div>
          ))}

          <button type="submit" style={{ ...primaryButton, marginTop: 20 }}>
            Save month
          </button>
        </form>
      </section>

      <section style={{ marginTop: 28 }}>
        <h2>Reports</h2>
        {reports.length === 0 ? (
          <p style={{ ...formCard, marginTop: 14, color: "var(--muted)" }}>No months saved yet.</p>
        ) : (
          <div style={{ ...formCard, marginTop: 14, padding: "4px 24px" }}>
            {reports.map((report) => (
              <div
                key={report.id}
                style={{ display: "flex", flexWrap: "wrap", gap: 14, alignItems: "center", padding: "16px 0", borderBottom: "1px solid var(--rule)" }}
              >
                <div style={{ flex: "999 1 240px", minWidth: 0 }}>
                  <strong style={{ fontSize: 17 }}>
                    {report.periodLabel} vs {report.comparedLabel}
                  </strong>
                  <div style={{ fontSize: 14, color: "var(--faint)", marginTop: 3 }}>
                    {report.status === "approved" ? `Approved · ${report.byline ?? ""}` : "Draft"}
                    {report.shareEnabled ? " · link live" : ""}
                  </div>
                </div>
                <Link href={`/reports/${report.id}`} style={{ ...ghostButton, textDecoration: "none", display: "inline-block" }}>
                  Open
                </Link>
              </div>
            ))}
          </div>
        )}
      </section>

      <section style={{ ...formCard, marginTop: 28 }}>
        <h2>Data sources</h2>
        <p style={{ margin: "8px 0 0", fontSize: 15, color: "var(--muted)" }}>
          Connected accounts pull their own figures. Until the Google and Meta approvals land, every channel is entered by
          hand above — which works, and is what the reports are built on today.
        </p>

        {accounts.length > 0 && (
          <div style={{ marginTop: 16 }}>
            {accounts.map((account) => (
              <div
                key={account.id}
                style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", padding: "14px 0", borderBottom: "1px solid var(--rule)" }}
              >
                <div style={{ flex: "999 1 220px", minWidth: 0 }}>
                  <strong style={{ fontSize: 16 }}>{account.label}</strong>
                  <div style={{ fontSize: 14, color: "var(--faint)", marginTop: 3 }}>
                    {account.provider.replace(/_/g, " ")}
                    {account.externalId ? ` · ${account.externalId}` : ""}
                  </div>
                </div>
                <span
                  style={{
                    fontSize: 13,
                    fontWeight: 600,
                    borderRadius: 999,
                    padding: "6px 12px",
                    background: account.lastSyncError ? "var(--warn-bg)" : "var(--tint)",
                    color: account.lastSyncError ? "var(--ink-orange)" : "var(--ink-blue)",
                  }}
                  title={account.lastSyncError ?? undefined}
                >
                  {account.lastSyncError ? "Not connected yet" : account.lastSyncedAt ? "Synced" : "Never synced"}
                </span>
              </div>
            ))}
          </div>
        )}

        <form action={addAccountHere} style={{ marginTop: 18, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 16, alignItems: "end" }}>
          <Field name="label" label="Channel name" placeholder="Google Ads" />
          <Select
            name="provider"
            label="Where from"
            defaultValue="manual"
            options={[
              { value: "manual", label: "Typed in by hand" },
              { value: "google_ads", label: "Google Ads" },
              { value: "meta_ads", label: "Facebook and Instagram" },
              { value: "ga4", label: "Google Analytics 4" },
              { value: "search_console", label: "Search Console" },
            ]}
          />
          <Field name="externalId" label="Account id" placeholder="Optional" />
          <button type="submit" style={ghostButton}>
            Add source
          </button>
        </form>

        {accounts.some((a) => a.provider !== "manual") && (
          <form action={syncHere} style={{ marginTop: 16, display: "flex", gap: 12, alignItems: "end" }}>
            <div style={{ maxWidth: 200 }}>
              <Field name="period" label="Pull month" type="month" />
            </div>
            <button type="submit" style={ghostButton}>
              Pull figures now
            </button>
          </form>
        )}
      </section>

      <section style={{ ...formCard, marginTop: 28 }}>
        <h2>Monthly targets</h2>
        <p style={{ margin: "8px 0 0", fontSize: 15, color: "var(--muted)" }}>
          Shown on the report as progress. Leave at zero for no target.
        </p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 16, marginTop: 18 }}>
          {definitions.map((def) => (
            <form key={def.key} action={setGoal} style={{ display: "flex", gap: 10, alignItems: "flex-end" }}>
              <input type="hidden" name="metricKey" value={def.key} />
              <div style={{ flex: "1 1 auto" }}>
                <Field name="target" label={def.label} type="number" defaultValue={targets[def.key] ?? 0} />
              </div>
              <button type="submit" style={{ ...ghostButton, padding: "12px 16px" }}>
                Set
              </button>
            </form>
          ))}
        </div>
      </section>

      <section style={{ ...formCard, marginTop: 28 }}>
        <h2>What the numbers are called</h2>
        <p style={{ margin: "8px 0 0", fontSize: 15, color: "var(--muted)" }}>
          The client reads these words, not ours. A dentist books consultations, a plumber gets calls.
        </p>
        {definitions.map((def) => (
          <form
            key={def.key}
            action={setWording}
            style={{ marginTop: 18, paddingTop: 18, borderTop: "1px solid var(--rule)" }}
          >
            <input type="hidden" name="key" value={def.key} />
            <input type="hidden" name="unit" value={def.unit} />
            <input type="hidden" name="formula" value={def.formula ?? ""} />
            <input type="hidden" name="sortOrder" value={def.sortOrder ?? 0} />
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 16 }}>
              <Field name="label" label="Name" defaultValue={def.label} />
              <Field name="hint" label="The line underneath" defaultValue={def.hint} />
              <Select
                name="direction"
                label="Which way is good"
                defaultValue={def.direction}
                options={[
                  { value: "up", label: "Up is better" },
                  { value: "down", label: "Down is better" },
                  { value: "none", label: "Neither" },
                ]}
              />
            </div>
            <button type="submit" style={{ ...ghostButton, marginTop: 14 }}>
              Save wording
            </button>
          </form>
        ))}
      </section>

      <section style={{ ...formCard, marginTop: 28, marginBottom: 40 }}>
        <h2>Client details</h2>
        <form action={update} style={{ marginTop: 18 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 16 }}>
            <Field name="name" label="Business name" defaultValue={client.name} required />
            <Field name="trade" label="Trade and place" defaultValue={client.trade ?? ""} />
            <Field name="currencyCode" label="Currency" defaultValue={client.currencyCode} />
          </div>
          <button type="submit" style={{ ...ghostButton, marginTop: 16 }}>
            Save details
          </button>
        </form>
      </section>
    </Shell>
  );
}
