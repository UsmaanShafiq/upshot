import Link from "next/link";
import { notFound } from "next/navigation";
import { Shell } from "@/components/Shell";
import { Field, FileField, Select, ghostButton, primaryButton } from "@/components/form";
import { getClient, goalsFor, listAccounts, listReports, metricsForClient } from "@/db/queries";
import { addAccount, importCsv, removeAccount, saveGoal, saveMetricWording, saveMonth, syncNow, updateClient } from "@/server/actions";
import { timeAgo } from "@/server/share";

export const dynamic = "force-dynamic";

/** Four slots covers a client with several ad accounts without needing client-side JS. */
const CHANNEL_SLOTS = 4;

const PROVIDER_NAMES: Record<string, string> = {
  manual: "Typed in by hand",
  google_ads: "Google Ads",
  meta_ads: "Facebook and Instagram",
  ga4: "Google Analytics",
  search_console: "Search Console",
  google_business: "Google Business Profile",
};

export default async function ClientPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ imported?: string; importError?: string }>;
}) {
  const { id } = await params;
  const { imported, importError } = await searchParams;
  const client = await getClient(id);
  if (!client) notFound();

  const [reports, definitions, accounts] = await Promise.all([listReports(id), metricsForClient(id), listAccounts(id)]);
  const targets = await goalsFor(id, reports[0] ? String(reports[0].period) : new Date().toISOString().slice(0, 10));
  const ga4Live = accounts.some((a) => a.provider === "ga4" && !a.lastSyncError && a.lastSyncedAt);
  const latest = reports[0];

  const update = updateClient.bind(null, id);
  const addMonth = saveMonth.bind(null, id);
  const setGoal = saveGoal.bind(null, id);
  const setWording = saveMetricWording.bind(null, id);
  const addAccountHere = addAccount.bind(null, id);
  const syncHere = syncNow.bind(null, id);
  const importHere = importCsv.bind(null, id);
  const channelNames = Array.from(
    new Set(["Google Ads", "Facebook and Instagram", ...accounts.filter((a) => a.provider !== "ga4" && a.provider !== "manual").map((a) => a.label)]),
  );

  return (
    <Shell active="/clients">
      <header style={{ display: "flex", flexWrap: "wrap", gap: 24, alignItems: "flex-end", justifyContent: "space-between" }}>
        <div>
          <Link href="/clients" className="text-link" style={{ fontSize: 15, color: "var(--body)" }}>
            Clients
          </Link>
          <h1 style={{ marginTop: 8, fontSize: 44 }}>{client.name}</h1>
          <p style={{ margin: "8px 0 0", fontSize: 16, color: "var(--body)" }}>
            {client.trade ?? "No trade set"} · {client.currencyCode}
          </p>
        </div>
        {latest && (
          <Link href={`/reports/${latest.id}`} className="btn-primary" style={primaryLink}>
            Open {latest.periodLabel} report
          </Link>
        )}
      </header>

      <div className="two-col" style={{ display: "flex", flexWrap: "wrap", gap: 24, marginTop: 32, alignItems: "flex-start" }}>
        <section style={{ ...card, flex: "5 1 440px", padding: "28px 0 8px" }}>
          <h2 style={{ padding: "0 32px" }}>Reports</h2>
          {reports.length === 0 ? (
            <p style={{ margin: "12px 32px 20px", color: "var(--body)" }}>No months saved yet. Add one below.</p>
          ) : (
            <div style={{ marginTop: 12 }}>
              {reports.map((report) => {
                const sent = report.status === "approved";
                return (
                  <div
                    key={report.id}
                    className="client-row"
                    style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "center", padding: "16px 32px", borderTop: "1px solid var(--rule)" }}
                  >
                    <div style={{ flex: "1 1 220px", minWidth: 0 }}>
                      <strong style={{ fontSize: 16, fontWeight: 600 }}>
                        {report.periodLabel} vs {report.comparedLabel}
                      </strong>
                      <span style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, color: "var(--body)", marginTop: 4 }}>
                        <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 4, background: sent ? "var(--blue)" : "var(--grey-bar)" }} />
                        {sent ? `Approved${report.byline ? ` · ${report.byline}` : ""}` : "Draft"}
                        {report.shareEnabled ? " · link live" : ""}
                      </span>
                    </div>
                    <Link href={`/reports/${report.id}`} className="text-link" style={{ fontSize: 15, fontWeight: 600, color: "var(--blue-deep)" }}>
                      {sent ? "View" : "Review"}
                    </Link>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section style={{ ...card, flex: "3 1 340px", padding: "28px 32px" }}>
          <h2>Data sources</h2>
          <p style={{ margin: "8px 0 0", fontSize: 14, lineHeight: 1.5, color: "var(--body)" }}>
            Connected accounts pull their own figures. Google Analytics works now; Google Ads and Facebook wait on their
            approvals, so those channels are typed in below.
          </p>

          {accounts.length > 0 && (
            <div style={{ marginTop: 16 }}>
              {accounts.map((account) => {
                const remove = removeAccount.bind(null, id, account.id);
                const state = account.lastSyncError
                  ? { text: "Not connected yet", bg: "var(--warn-bg)", fg: "var(--ink-orange)" }
                  : account.lastSyncedAt
                    ? { text: `Pulled ${timeAgo(account.lastSyncedAt)}`, bg: "var(--chip)", fg: "var(--ink-blue)" }
                    : { text: "Never pulled", bg: "var(--neutral-chip)", fg: "var(--body)" };
                return (
                  <div key={account.id} style={{ padding: "12px 0", borderTop: "1px solid var(--rule)" }}>
                    <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                      <div style={{ flex: "1 1 auto", minWidth: 0 }}>
                        <strong style={{ fontSize: 15, fontWeight: 600 }}>{account.label}</strong>
                        <div style={{ fontSize: 13, color: "var(--muted)", marginTop: 2 }}>
                          {PROVIDER_NAMES[account.provider] ?? account.provider}
                          {account.externalId ? ` · ${account.externalId}` : ""}
                        </div>
                      </div>
                      <span style={{ fontSize: 13, fontWeight: 600, borderRadius: 12, padding: "4px 10px", background: state.bg, color: state.fg, whiteSpace: "nowrap" }}>
                        {state.text}
                      </span>
                      <form action={remove}>
                        <button type="submit" aria-label={`Remove ${account.label}`} style={{ ...linkButton }}>
                          Remove
                        </button>
                      </form>
                    </div>
                    {account.lastSyncError && (
                      <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--ink-orange)" }}>{account.lastSyncError}</p>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {accounts.some((a) => a.provider !== "manual") && (
            <form action={syncHere} style={{ marginTop: 16, display: "flex", flexWrap: "wrap", gap: 12, alignItems: "end" }}>
              <div style={{ flex: "1 1 160px" }}>
                <Field name="period" label="Month to pull" type="month" />
              </div>
              <button type="submit" style={ghostButton}>
                Pull figures
              </button>
            </form>
          )}

          <details style={{ marginTop: 20, paddingTop: 16, borderTop: "1px solid var(--rule)" }}>
            <summary style={{ cursor: "pointer", fontSize: 15, fontWeight: 600, color: "var(--blue-deep)" }}>Add a data source</summary>
            <form action={addAccountHere} style={{ marginTop: 16, display: "flex", flexDirection: "column", gap: 12 }}>
              <Select
                name="provider"
                label="Where from"
                defaultValue="ga4"
                options={[
                  { value: "ga4", label: "Google Analytics (visitors)" },
                  { value: "google_ads", label: "Google Ads (waiting on approval)" },
                  { value: "meta_ads", label: "Facebook and Instagram (waiting on approval)" },
                  { value: "manual", label: "Typed in by hand" },
                ]}
              />
              <Field name="label" label="Name" placeholder="Google Analytics" />
              <Field name="externalId" label="Property or account id" placeholder="312345678" hint="For Google Analytics, the property id under Admin > Property details" />
              <div>
                <button type="submit" style={ghostButton}>
                  Add source
                </button>
              </div>
            </form>
          </details>
        </section>
      </div>

      <section style={{ ...card, marginTop: 24, padding: "28px 32px" }}>
        <h2>Add a month</h2>
        <p style={{ margin: "8px 0 0", fontSize: 15, color: "var(--body)" }}>
          Figures for one month. It is compared with the month before, so enter months oldest first. Saving a month again
          corrects it.
        </p>
        <form action={addMonth} style={{ marginTop: 20 }}>
          <input type="hidden" name="channelCount" value={CHANNEL_SLOTS} />
          <div style={grid}>
            <Field name="period" label="Month" type="month" />
            <Field name="periodLabel" label="What the client reads" placeholder="October" />
            {ga4Live ? (
              <div>
                <div style={{ fontSize: 15, fontWeight: 500, marginBottom: 8 }}>Website visitors</div>
                <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5, color: "var(--body)", padding: "12px 0" }}>From Google Analytics. Pull figures to update.</p>
              </div>
            ) : (
              <Field name="visitors" label="Website visitors" type="number" defaultValue={0} />
            )}
          </div>

          <div style={{ marginTop: 20, fontSize: 15, fontWeight: 600 }}>Ad channels</div>
          {Array.from({ length: CHANNEL_SLOTS }).map((_, i) => (
            <div key={i} style={{ ...grid, marginTop: 12, paddingTop: 12, borderTop: i === 0 ? 0 : "1px solid var(--rule)" }}>
              <Field
                name={`channel_${i}_label`}
                label={i === 0 ? "Channel" : `Channel ${i + 1}`}
                defaultValue={i === 0 ? "Google Ads" : i === 1 ? "Facebook and Instagram" : ""}
                placeholder="Leave blank if unused"
              />
              <Field name={`channel_${i}_orders`} label="Orders from it" type="number" defaultValue={0} />
              <Field name={`channel_${i}_spend`} label={`Spend on it (${client.currencyCode})`} type="number" defaultValue={0} />
            </div>
          ))}

          <button type="submit" style={{ ...primaryButton, marginTop: 24 }}>
            Save month
          </button>
        </form>
      </section>

      <section id="import" style={{ ...card, marginTop: 24, padding: "28px 32px" }}>
        <h2>Upload an ads export</h2>
        <p style={{ margin: "8px 0 0", fontSize: 15, color: "var(--body)", maxWidth: 680 }}>
          Instead of typing: in Google Ads or Meta Ads Manager, open the campaigns for one month and download the report as
          CSV. Orders and spend for that channel are read from it and replace what was typed for that month.
        </p>
        {imported && (
          <p role="status" style={{ ...notice, background: "var(--tint)", color: "var(--ink-blue)" }}>
            Imported. {imported}
          </p>
        )}
        {importError && (
          <p role="alert" style={{ ...notice, background: "var(--warn-bg)", color: "var(--ink-orange)" }}>
            Not imported. {importError}
          </p>
        )}
        <form action={importHere} style={{ ...grid, marginTop: 20, alignItems: "start" }}>
          <Field name="csv_period" label="Month" type="month" required />
          <Select name="csv_channel" label="Channel" options={channelNames.map((c) => ({ value: c, label: c }))} />
          <FileField name="csv_file" label="CSV file" accept=".csv,.tsv,text/csv" />
          <div style={{ alignSelf: "end" }}>
            <button type="submit" style={primaryButton}>
              Upload
            </button>
          </div>
        </form>
      </section>

      <div className="two-col" style={{ display: "flex", flexWrap: "wrap", gap: 24, marginTop: 24, alignItems: "flex-start" }}>
        <section style={{ ...card, flex: "1 1 380px", padding: "28px 32px" }}>
          <h2>Monthly targets</h2>
          <p style={{ margin: "8px 0 0", fontSize: 15, color: "var(--body)" }}>Shown on the report as progress. Zero means no target.</p>
          <div style={{ display: "flex", flexDirection: "column", gap: 16, marginTop: 20 }}>
            {definitions.map((def) => (
              <form key={def.key} action={setGoal} style={{ display: "flex", gap: 12, alignItems: "flex-end" }}>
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

        <section style={{ ...card, flex: "1 1 380px", padding: "28px 32px" }}>
          <h2>Client details</h2>
          <form action={update} style={{ marginTop: 20, display: "flex", flexDirection: "column", gap: 16 }}>
            <Field name="name" label="Business name" defaultValue={client.name} required />
            <Field name="trade" label="Trade and place" defaultValue={client.trade ?? ""} hint="Shown under the name, and given to Claude as context" />
            <Field name="currencyCode" label="Currency" defaultValue={client.currencyCode} hint="The ad accounts' own currency. Never converted." />
            <div>
              <button type="submit" style={ghostButton}>
                Save details
              </button>
            </div>
          </form>
        </section>
      </div>

      <section style={{ ...card, marginTop: 24, padding: "28px 32px" }}>
        <h2>What the numbers are called</h2>
        <p style={{ margin: "8px 0 0", fontSize: 15, color: "var(--body)" }}>
          The client reads these words, not ours. A dentist books consultations, a plumber gets calls.
        </p>
        {definitions.map((def) => (
          <form key={def.key} action={setWording} style={{ marginTop: 20, paddingTop: 20, borderTop: "1px solid var(--rule)" }}>
            <input type="hidden" name="key" value={def.key} />
            <input type="hidden" name="unit" value={def.unit} />
            <input type="hidden" name="formula" value={def.formula ?? ""} />
            <input type="hidden" name="sortOrder" value={def.sortOrder ?? 0} />
            <div style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "flex-end" }}>
              <div style={{ flex: "1 1 200px" }}>
                <Field name="label" label="Name" defaultValue={def.label} />
              </div>
              <div style={{ flex: "1 1 240px" }}>
                <Field name="hint" label="The line underneath" defaultValue={def.hint} />
              </div>
              <div style={{ flex: "1 1 180px" }}>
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
              <button type="submit" style={ghostButton}>
                Save
              </button>
            </div>
          </form>
        ))}
      </section>
    </Shell>
  );
}

const card: React.CSSProperties = {
  background: "var(--card)",
  border: "1px solid var(--line)",
  borderRadius: "var(--r-lg)",
  minWidth: 0,
};

const grid: React.CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
  gap: 16,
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

const linkButton: React.CSSProperties = {
  background: "none",
  border: 0,
  padding: 4,
  fontSize: 13,
  color: "var(--muted)",
  cursor: "pointer",
};

const notice: React.CSSProperties = {
  margin: "16px 0 0",
  padding: "12px 16px",
  borderRadius: "var(--r-sm)",
  fontSize: 15,
  lineHeight: 1.5,
};
