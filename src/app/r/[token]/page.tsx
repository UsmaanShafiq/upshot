/**
 * The read-only share link.
 *
 * No navigation, no editing, no account — the client opens the URL and sees the
 * report. Three controls sit on it, matching what the reference tools offer:
 * the link can be switched off (which kills the URL immediately and restores
 * the same one when switched back on), it can carry a passphrase, and printing
 * can be disallowed.
 */

import { cookies, headers } from "next/headers";
import { notFound } from "next/navigation";
import { ReportView } from "@/components/ReportView";
import { PrintButton } from "@/components/PrintButton";
import { Field, formCard, primaryButton } from "@/components/form";
import { getReportByShareToken, recordView } from "@/db/queries";
import { assembleReport } from "@/server/assemble";
import { hashPassphrase, looksLikeAPerson } from "@/server/share";
import { SESSION_COOKIE, verifySession } from "@/server/auth";

export const dynamic = "force-dynamic";

function cookieName(token: string) {
  return `share_${token.slice(0, 24)}`;
}

async function unlock(formData: FormData) {
  "use server";
  const token = String(formData.get("token") ?? "");
  const passphrase = String(formData.get("passphrase") ?? "");
  const report = await getReportByShareToken(token);
  if (!report?.sharePasswordHash) return;

  const hash = await hashPassphrase(passphrase);
  if (hash !== report.sharePasswordHash) return;

  const jar = await cookies();
  jar.set(cookieName(token), hash, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: `/r/${token}`,
    maxAge: 60 * 60 * 24 * 7,
  });
}

export default async function SharedReportPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const report = await getReportByShareToken(token);
  if (!report) notFound();

  if (report.sharePasswordHash) {
    const jar = await cookies();
    if (jar.get(cookieName(token))?.value !== report.sharePasswordHash) {
      return (
        <div style={{ display: "flex", minHeight: "100vh", alignItems: "center", justifyContent: "center", padding: 24 }}>
          <form action={unlock} style={{ ...formCard, width: "100%", maxWidth: 400, padding: "28px 32px", boxShadow: "var(--shadow)", borderColor: "transparent" }}>
            <h1 style={{ fontSize: 26 }}>This report is protected</h1>
            <p style={{ margin: "8px 0 20px", fontSize: 15, color: "var(--body)" }}>
              Enter the passphrase you were sent with the link.
            </p>
            <input type="hidden" name="token" value={token} />
            <Field name="passphrase" label="Passphrase" type="password" required />
            <button type="submit" style={{ ...primaryButton, width: "100%", marginTop: 16 }}>
              Open report
            </button>
          </form>
        </div>
      );
    }
  }

  const props = await assembleReport(report);
  if (!props) notFound();

  // Count the opening, unless it is a preview bot or the agency checking its
  // own link while signed in.
  const [jar, head] = await Promise.all([cookies(), headers()]);
  const agencyVisit = await verifySession(jar.get(SESSION_COOKIE)?.value, process.env.AUTH_PASSWORD);
  if (!agencyVisit && looksLikeAPerson(head.get("user-agent"))) {
    await recordView(report.id);
  }

  return <ReportView {...props} actions={report.shareAllowPdf ? <PrintButton style={primaryButton} /> : undefined} />;
}
