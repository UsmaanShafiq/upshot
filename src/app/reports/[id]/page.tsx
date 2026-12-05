import Link from "next/link";
import { notFound } from "next/navigation";
import { ReportView } from "@/components/ReportView";
import { PrintButton } from "@/components/PrintButton";
import { Field, TextArea, formCard, ghostButton, primaryButton } from "@/components/form";
import { getReport, listAccounts, valuesFor } from "@/db/queries";
import { AlertList } from "@/components/Alerts";
import { detectAlerts } from "@/domain/alerts";
import { assembleReport } from "@/server/assemble";
import { draftWords, saveShareOptions, saveWords, toggleShare } from "@/server/actions";

export const dynamic = "force-dynamic";

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const report = await getReport(id);
  if (!report) notFound();

  const props = await assembleReport(report);
  if (!props) notFound();

  const accounts = await listAccounts(report.clientId);
  const previousSpend = await valuesFor(report.clientId, String(report.comparedTo));
  const alerts = detectAlerts({
    rows: props.rows,
    goals: props.goals,
    brokenSources: accounts.filter((a) => a.lastSyncError).map((a) => a.label),
    wentQuiet: props.dormant && (previousSpend.spend ?? 0) > 0,
  });

  const save = saveWords.bind(null, id);
  const draft = draftWords.bind(null, id);
  const share = toggleShare.bind(null, id, !report.shareEnabled);
  const shareOptions = saveShareOptions.bind(null, id);

  return (
    <div style={{ padding: "28px 32px 60px", maxWidth: 1200, margin: "0 auto" }}>
      <div className="no-print" style={{ display: "flex", flexWrap: "wrap", gap: 14, alignItems: "center", justifyContent: "space-between" }}>
        <Link href={`/clients/${report.clientId}`} style={{ ...ghostButton, textDecoration: "none", display: "inline-block" }}>
          ← {props.client.name}
        </Link>
        <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <form action={share}>
            <button type="submit" style={ghostButton}>
              {report.shareEnabled ? "Turn link off" : "Create share link"}
            </button>
          </form>
          <PrintButton style={primaryButton} />
        </div>
      </div>

      {report.shareEnabled && report.shareToken && (
        <section className="no-print" style={{ ...formCard, marginTop: 16 }}>
          <p style={{ margin: 0, fontSize: 15, color: "var(--muted)" }}>
            Live at <code style={{ color: "var(--ink)" }}>/r/{report.shareToken}</code> — opens with no account and no editing.
            Switching the link off kills the URL immediately; switching it back on restores the same one.
          </p>
          <form action={shareOptions} style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "flex-end", marginTop: 16 }}>
            <div style={{ flex: "1 1 220px" }}>
              <Field
                name="passphrase"
                label="Passphrase"
                type="password"
                hint={report.sharePasswordHash ? "Set. Type a new one to change it." : "Optional. Without one, anyone with the link can open it."}
              />
            </div>
            <label style={{ display: "flex", gap: 9, alignItems: "center", fontSize: 15, paddingBottom: 12 }}>
              <input type="checkbox" name="allowPdf" defaultChecked={report.shareAllowPdf} />
              Let them save a PDF
            </label>
            {report.sharePasswordHash && (
              <label style={{ display: "flex", gap: 9, alignItems: "center", fontSize: 15, paddingBottom: 12 }}>
                <input type="checkbox" name="clearPassphrase" />
                Remove passphrase
              </label>
            )}
            <button type="submit" style={{ ...ghostButton, marginBottom: 2 }}>
              Save link options
            </button>
          </form>
        </section>
      )}

      {alerts.length > 0 && (
        <section className="no-print" style={{ ...formCard, marginTop: 18, borderColor: "#f2dec4" }}>
          <h2>Worth a look before you send</h2>
          <p style={{ margin: "8px 0 14px", fontSize: 15, color: "var(--muted)" }}>
            For you, not the client. None of this appears on their report.
          </p>
          <AlertList alerts={alerts} />
        </section>
      )}

      <section className="no-print" style={{ ...formCard, marginTop: 18 }}>
        <h2>The words</h2>
        <p style={{ margin: "8px 0 16px", fontSize: 15, color: "var(--muted)" }}>
          Claude drafts from the figures on this report and nothing else, so no number in the text can be invented. You edit
          it, you sign it.
        </p>

        {props.dormant ? (
          <p style={{ fontSize: 15, color: "var(--ink-orange)" }}>
            Nothing was spent this month, so there is nothing to draft. The report says so instead.
          </p>
        ) : (
          <form action={draft} style={{ marginBottom: 18 }}>
            <button type="submit" style={ghostButton}>
              Draft with Claude
            </button>
          </form>
        )}

        <form action={save} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <TextArea name="summary" label="The “In short” line" defaultValue={report.summary} rows={3} />
          <TextArea name="observation" label="What the figures show" defaultValue={report.observation} rows={2} />
          <TextArea
            name="action"
            label="What we are doing about it"
            defaultValue={report.action}
            rows={2}
            hint="Yours to write. Claude never fills this in — it cannot see what you have already changed."
          />
          <Field name="byline" label="Signed by" defaultValue={report.byline ?? "Written with AI, checked by "} />
          <label style={{ display: "flex", gap: 10, alignItems: "center", fontSize: 16 }}>
            <input type="checkbox" name="approved" defaultChecked={report.status === "approved"} />
            Approved — ready to send
          </label>
          <div>
            <button type="submit" style={primaryButton}>
              Save
            </button>
          </div>
        </form>
      </section>

      <div style={{ marginTop: 24 }}>
        <ReportView {...props} />
      </div>
    </div>
  );
}
