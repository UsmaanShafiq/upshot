import { Shell } from "@/components/Shell";
import { Field, TextArea, formCard, primaryButton } from "@/components/form";
import { getAgencySettings } from "@/db/queries";
import { saveSettings } from "@/server/actions";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const settings = await getAgencySettings();

  return (
    <Shell active="/settings">
      <div style={{ fontSize: 15, color: "var(--body)" }}>Settings</div>
      <h1 style={{ marginTop: 8 }}>Branding</h1>
      <p style={{ margin: "8px 0 0", fontSize: 16, color: "var(--body)" }}>
        Applied to every report and every shared link. Clients never see the word upshot.
      </p>

      <form action={saveSettings} style={{ ...formCard, marginTop: 32, maxWidth: 680, display: "flex", flexDirection: "column", gap: 24 }}>
        <input type="hidden" name="accent" value={settings.accent} />

        <div>
          <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 8 }}>Logo</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 20, alignItems: "center" }}>
            <div
              style={{
                width: 200,
                height: 80,
                borderRadius: "var(--r-sm)",
                border: "1px solid var(--line)",
                background: "var(--bg)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                padding: 12,
              }}
            >
              {settings.logo ? (
                // eslint-disable-next-line @next/next/no-img-element -- a data URL
                <img src={settings.logo} alt={settings.name} style={{ maxHeight: 48, maxWidth: "100%" }} />
              ) : (
                <span style={{ fontSize: 14, color: "var(--muted)" }}>No logo yet</span>
              )}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8, minWidth: 0 }}>
              <label htmlFor="f_logo" className="sr-only">
                Upload a logo
              </label>
              <input id="f_logo" name="logo" type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" style={{ fontSize: 14 }} />
              <span style={{ fontSize: 14, color: "var(--muted)" }}>PNG, JPG, WebP or SVG, up to 200 KB. A wide logo on a clear background works best.</span>
              {settings.logo && (
                <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 14 }}>
                  <input type="checkbox" name="removeLogo" style={{ accentColor: "var(--navy)" }} />
                  Remove the logo
                </label>
              )}
            </div>
          </div>
          <p style={{ margin: "12px 0 0", fontSize: 14, color: "var(--body)" }}>
            Shown at the top of every report, in place of the name.
          </p>
        </div>

        <Field name="name" label="Name on reports" defaultValue={settings.name} hint="Used in the footer, and when there is no logo." />

        <TextArea
          name="footerNote"
          label="Footer line"
          rows={2}
          defaultValue={settings.footerNote}
          hint="Optional. Shown bottom right of every report."
        />

        <div>
          <button type="submit" style={primaryButton}>
            Save branding
          </button>
        </div>
      </form>
    </Shell>
  );
}
