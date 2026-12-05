import { Shell } from "@/components/Shell";
import { Field, TextArea, formCard, primaryButton } from "@/components/form";
import { getAgencySettings } from "@/db/queries";
import { saveSettings } from "@/server/actions";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const settings = await getAgencySettings();

  return (
    <Shell active="/settings">
      <h1>Branding</h1>
      <p style={{ margin: "8px 0 0", fontSize: 16, color: "var(--muted)" }}>
        Applied to every report and every shared link. Clients never see the word unslop.
      </p>

      <form action={saveSettings} style={{ ...formCard, marginTop: 24, maxWidth: 680 }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 16 }}>
          <Field name="name" label="Name on reports" defaultValue={settings.name} />
          <Field
            name="accent"
            label="Accent colour"
            type="color"
            defaultValue={settings.accent}
            hint="Charts keep a colourblind-safe pair whatever you pick."
          />
        </div>
        <div style={{ marginTop: 16 }}>
          <TextArea
            name="footerNote"
            label="Footer line"
            rows={2}
            defaultValue={settings.footerNote}
            hint="Optional. Shown bottom right of every report."
          />
        </div>
        <button type="submit" style={{ ...primaryButton, marginTop: 20 }}>
          Save branding
        </button>
      </form>
    </Shell>
  );
}
