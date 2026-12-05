/**
 * The report editor.
 *
 * Left: everything the agency does before sending (what to check, the words,
 * approval, the link). Right: exactly what the client will see, rendered by
 * the same component as the share link and the PDF, so there is no drift.
 *
 * Deliberately not a drag-and-drop canvas: the report is one page with four
 * numbers (CLAUDE.md, rule 7). What changes month to month is the words.
 */

import Link from "next/link";
import { notFound } from "next/navigation";
import { ReportView } from "@/components/ReportView";
import { PrintButton } from "@/components/PrintButton";
import { Field, TextArea, ghostButton, primaryButton } from "@/components/form";
import { getReport, listAccounts, valuesFor, viewsFor } from "@/db/queries";
import { headers } from "next/headers";
import { ShareMessage } from "@/components/ShareMessage";
import { timeAgo } from "@/server/share";
import { AlertList } from "@/components/Alerts";
import { detectAlerts } from "@/domain/alerts";
import { assembleReport } from "@/server/assemble";
import { draftWords, saveShareOptions, saveWords, setComparison, toggleShare } from "@/server/actions";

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
  const approved = report.status === "approved";

  const period = String(report.period);
  const lastYear = new Date(`${period}T00:00:00Z`);
  lastYear.setUTCFullYear(lastYear.getUTCFullYear() - 1);
  const comparesYear = String(report.comparedTo) === lastYear.toISOString().slice(0, 10);
  const compareMonth = setComparison.bind(null, id, "month");
  const compareYear = setComparison.bind(null, id, "year");
  const comparedHasFigures = Object.keys(previousSpend).length > 0;

  const views = (await viewsFor([report.id])).get(report.id);
  const head = await headers();
  const origin = `${head.get("x-forwarded-proto") ?? "http"}://${head.get("x-forwarded-host") ?? head.get("host")}`;
  const shareUrl = report.shareToken ? `${origin}/r/${report.shareToken}` : null;
  const message = shareUrl
    ? [`${props.client.name}, your ${report.periodLabel} report is ready.`, report.summary ? `In short: ${report.summary}` : null, shareUrl]
        .filter(Boolean)
        .join("\n\n")
    : "";

  return (
    <div style={{ minHeight: "100vh" }}>
      <header
        className="no-print editor-bar"
        style={{
          position: "sticky",
          top: 0,
          zIndex: 10,
          background: "var(--card)",
          borderBottom: "1px solid var(--line)",
          padding: "12px 32px",
          display: "flex",
          flexWrap: "wrap",
          gap: 16,
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "8px 16px", minWidth: 0, flexWrap: "wrap" }}>
          <Link href={`/clients/${report.clientId}`} className="text-link" style={{ fontSize: 15, color: "var(--body)", whiteSpace: "nowrap" }}>
            ← {props.client.name}
          </Link>
          <span aria-hidden="true" style={{ width: 1, height: 20, background: "var(--line)" }} />
          <strong style={{ fontFamily: "var(--font-display)", fontSize: 18, fontWeight: 800, letterSpacing: "-0.02em", whiteSpace: "nowrap" }}>
            {report.periodLabel} report
          </strong>
          <StatusPill approved={approved} />
        </div>
        <PrintButton style={primaryButton} />
      </header>

      <div className="editor-grid" style={{ display: "flex", alignItems: "flex-start", gap: 24, padding: "24px 32px 64px", maxWidth: 1600, margin: "0 auto" }}>
        <aside
          className="no-print editor-panel"
          style={{ flex: "0 0 420px", minWidth: 0, display: "flex", flexDirection: "column", gap: 16, position: "sticky", top: 88 }}
        >
          <section style={panel}>
            <h2 style={{ fontSize: 18 }}>Compare with</h2>
            <div role="group" aria-label="Compare with" style={{ display: "flex", gap: 4, marginTop: 12, padding: 4, borderRadius: 12, background: "var(--field)", border: "1px solid var(--line)" }}>
              <form action={compareMonth} style={{ flex: 1 }}>
                <button type="submit" aria-pressed={!comparesYear} style={segment(!comparesYear)}>
                  Last month
                </button>
              </form>
              <form action={compareYear} style={{ flex: 1 }}>
                <button type="submit" aria-pressed={comparesYear} style={segment(comparesYear)}>
                  Same month last year
                </button>
              </form>
            </div>
            <p style={{ margin: "12px 0 0", fontSize: 14, lineHeight: 1.5, color: comparedHasFigures ? "var(--body)" : "var(--ink-orange)" }}>
              {comparedHasFigures
                ? comparesYear
                  ? "Fairer for seasonal months. If you switched, check the words below still match."
                  : "The usual comparison."
                : `No figures for ${report.comparedLabel} yet, so there is nothing to compare with. Add them on the client page.`}
            </p>
          </section>

          {alerts.length > 0 && (
            <section style={{ ...panel, background: "#fffaf3", borderColor: "#f2dec4" }}>
              <h2 style={{ fontSize: 18 }}>Worth a look before you send</h2>
              <p style={{ margin: "4px 0 16px", fontSize: 14, color: "var(--body)" }}>
                For you, not the client. None of this appears on their report.
              </p>
              <AlertList alerts={alerts} />
            </section>
          )}

          <section style={panel}>
            <div style={{ display: "flex", gap: 12, justifyContent: "space-between", alignItems: "baseline" }}>
              <h2 style={{ fontSize: 18 }}>The words</h2>
              {!props.dormant && (
                <form action={draft}>
                  <button type="submit" style={{ ...ghostButton, fontSize: 14, padding: "8px 12px" }}>
                    Draft with Claude
                  </button>
                </form>
              )}
            </div>
            <p style={{ margin: "4px 0 20px", fontSize: 14, lineHeight: 1.5, color: "var(--body)" }}>
              Claude drafts from the figures on this report and nothing else, so no number in the text can be invented. You edit
              it, you sign it.
            </p>

            {props.dormant && (
              <p style={{ margin: "0 0 20px", fontSize: 14, lineHeight: 1.5, color: "var(--ink-orange)" }}>
                Nothing was spent this month, so there is nothing to draft. The report says so instead.
              </p>
            )}

            <form action={save} style={{ display: "flex", flexDirection: "column", gap: 20 }}>
              <TextArea
                name="summary"
                label="The “In short” line"
                hint="The blue banner under the title. One or two sentences."
                defaultValue={report.summary}
                rows={4}
              />
              <TextArea
                name="observation"
                label="What the figures show"
                hint="Small print in the idea card."
                defaultValue={report.observation}
                rows={2}
              />
              <TextArea
                name="action"
                label="What we are doing about it"
                defaultValue={report.action}
                rows={2}
                hint="The big line in the idea card. Yours to write: Claude never fills this in, it cannot see what you have already changed."
              />
              <Field name="byline" label="Signed by" defaultValue={report.byline ?? "Written with AI, checked by "} />

              <label
                style={{
                  display: "flex",
                  gap: 12,
                  alignItems: "flex-start",
                  padding: "16px",
                  borderRadius: "var(--r-sm)",
                  background: "var(--field)",
                  border: "1px solid var(--line)",
                  cursor: "pointer",
                }}
              >
                <input type="checkbox" name="approved" defaultChecked={approved} style={{ width: 18, height: 18, marginTop: 1, accentColor: "var(--navy)" }} />
                <span>
                  <span style={{ display: "block", fontSize: 15, fontWeight: 600 }}>Approved, ready to send</span>
                  <span style={{ display: "block", fontSize: 14, color: "var(--body)", marginTop: 4 }}>
                    I checked the numbers and the words.
                  </span>
                </span>
              </label>

              <button type="submit" style={{ ...primaryButton, width: "100%" }}>
                Save
              </button>
            </form>
          </section>

          <section style={panel}>
            <div style={{ display: "flex", gap: 12, justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <h2 style={{ fontSize: 18 }}>Share link</h2>
                <p style={{ margin: "4px 0 0", fontSize: 14, color: "var(--body)" }}>
                  {report.shareEnabled ? "On. Opens with no account and no editing." : "Off. Nobody can open this report."}
                </p>
              </div>
              <form action={share}>
                <button type="submit" style={{ ...ghostButton, fontSize: 14, padding: "8px 12px", whiteSpace: "nowrap" }}>
                  {report.shareEnabled ? "Turn link off" : "Create share link"}
                </button>
              </form>
            </div>

            {report.shareEnabled && report.shareToken && (
              <>
                <div
                  style={{
                    marginTop: 16,
                    padding: "10px 12px",
                    borderRadius: "var(--r-sm)",
                    background: "var(--field)",
                    border: "1px solid var(--line)",
                    fontSize: 14,
                    overflowWrap: "anywhere",
                  }}
                >
                  <code style={{ color: "var(--ink)" }}>/r/{report.shareToken}</code>
                </div>
                <p style={{ margin: "8px 0 0", fontSize: 13, color: "var(--muted)" }}>
                  Turning the link off kills it at once; turning it back on restores the same one.
                </p>

                <p className="num" style={{ display: "flex", alignItems: "center", gap: 8, margin: "16px 0 0", fontSize: 15, color: "var(--ink)" }}>
                  <span
                    aria-hidden="true"
                    style={{ width: 8, height: 8, borderRadius: 4, background: views ? "var(--blue)" : "var(--grey-bar)", flex: "0 0 auto" }}
                  />
                  {views
                    ? `Opened ${views.count === 1 ? "once" : `${views.count} times`}, last ${timeAgo(views.last)}`
                    : "Not opened yet"}
                </p>

                <div style={{ marginTop: 20, paddingTop: 20, borderTop: "1px solid var(--rule)" }}>
                  <h3 style={{ margin: "0 0 4px", fontSize: 15, fontWeight: 600 }}>Message for the client</h3>
                  {approved ? (
                    <>
                      <p style={{ margin: "0 0 12px", fontSize: 14, color: "var(--body)" }}>Send it on WhatsApp, or copy it anywhere.</p>
                      <ShareMessage message={message} />
                    </>
                  ) : (
                    <p style={{ margin: 0, fontSize: 14, color: "var(--body)" }}>
                      Approve the report first. Nothing goes to a client unchecked.
                    </p>
                  )}
                </div>
                <form
                  action={shareOptions}
                  style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 20, paddingTop: 20, borderTop: "1px solid var(--rule)" }}
                >
                  <Field
                    name="passphrase"
                    label="Passphrase"
                    type="password"
                    hint={report.sharePasswordHash ? "Set. Type a new one to change it." : "Optional. Without one, anyone with the link can open it."}
                  />
                  <label style={{ display: "flex", gap: 10, alignItems: "center", fontSize: 15 }}>
                    <input type="checkbox" name="allowPdf" defaultChecked={report.shareAllowPdf} style={{ accentColor: "var(--navy)" }} />
                    Let them save a PDF
                  </label>
                  {report.sharePasswordHash && (
                    <label style={{ display: "flex", gap: 10, alignItems: "center", fontSize: 15 }}>
                      <input type="checkbox" name="clearPassphrase" style={{ accentColor: "var(--navy)" }} />
                      Remove passphrase
                    </label>
                  )}
                  <div>
                    <button type="submit" style={{ ...ghostButton, fontSize: 14, padding: "8px 12px" }}>
                      Save link options
                    </button>
                  </div>
                </form>
              </>
            )}
          </section>
        </aside>

        <main style={{ flex: "1 1 auto", minWidth: 0 }}>
          <div className="no-print" style={{ fontSize: 14, color: "var(--body)", margin: "0 0 8px 4px" }}>
            What {props.client.name} will see
          </div>
          <div className="preview-frame" style={{ background: "var(--bg)", border: "1px solid var(--line)", borderRadius: "var(--r-lg)" }}>
            <ReportView {...props} />
          </div>
        </main>
      </div>
    </div>
  );
}

const panel: React.CSSProperties = {
  background: "var(--card)",
  border: "1px solid var(--line)",
  borderRadius: "var(--r-lg)",
  padding: "20px 24px 24px",
};

function segment(on: boolean): React.CSSProperties {
  return {
    width: "100%",
    fontSize: 14,
    fontWeight: on ? 600 : 500,
    color: on ? "var(--ink)" : "var(--body)",
    background: on ? "var(--card)" : "transparent",
    border: on ? "1px solid var(--line)" : "1px solid transparent",
    boxShadow: on ? "0 1px 2px rgba(3, 52, 121, 0.06)" : "none",
    borderRadius: 8,
    padding: "8px 8px",
    cursor: "pointer",
  };
}

function StatusPill({ approved }: { approved: boolean }) {
  return (
    <span
      style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        fontSize: 14,
        color: approved ? "var(--ink-blue)" : "var(--body)",
        background: approved ? "var(--chip)" : "var(--neutral-chip)",
        borderRadius: 14,
        padding: "4px 12px",
        whiteSpace: "nowrap",
      }}
    >
      <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 4, background: approved ? "var(--blue)" : "var(--muted)" }} />
      {approved ? "Approved" : "Draft, not sent"}
    </span>
  );
}
