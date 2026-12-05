import { Shell } from "@/components/Shell";
import { createClient } from "@/server/actions";
import { Field, formCard, primaryButton } from "@/components/form";

export default function NewClientPage() {
  return (
    <Shell active="/clients">
      <h1>Add client</h1>
      <p style={{ margin: "8px 0 0", fontSize: 16, color: "var(--muted)" }}>
        Currency is the one their ad accounts bill in. It is never converted.
      </p>
      <form action={createClient} style={{ ...formCard, marginTop: 24, maxWidth: 680 }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 16 }}>
          <Field name="name" label="Business name" required />
          <Field name="trade" label="Trade and place" placeholder="Bakery · Boca Raton" />
          <Field name="currencyCode" label="Currency" defaultValue="USD" placeholder="USD, PKR, GBP" />
        </div>
        <button type="submit" style={{ ...primaryButton, marginTop: 20 }}>
          Create client
        </button>
      </form>
    </Shell>
  );
}
