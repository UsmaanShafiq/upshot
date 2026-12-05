/**
 * The read-only share link.
 *
 * No navigation, no editing, no account — the client opens the URL and sees the
 * report. Three controls sit on it, matching what the reference tools offer:
 * the link can be switched off (which kills the URL immediately and restores
 * the same one when switched back on), it can carry a passphrase, and printing
 * can be disallowed.
 */

import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { ReportView } from "@/components/ReportView";
import { PrintButton } from "@/components/PrintButton";
import { Field, formCard, primaryButton } from "@/components/form";
import { getReportByShareToken } from "@/db/queries";
import { assembleReport } from "@/server/assemble";
import { hashPassphrase } from "@/server/share";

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
          <form action={unlock} style={{ ...formCard, width: "100%", maxWidth: 360 }}>
            <h1 style={{ fontSize: 24 }}>This report is protected</h1>
            <p style={{ margin: "8px 0 18px", fontSize: 15, color: "var(--muted)" }}>
              Enter the passphrase you were sent.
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

  return (
    <>
      {report.shareAllowPdf && (
        <div className="no-print" style={{ display: "flex", justifyContent: "flex-end", padding: "20px 34px 0", maxWidth: 1120, margin: "0 auto" }}>
          <PrintButton style={primaryButton} />
        </div>
      )}
      <ReportView {...props} />
    </>
  );
}
