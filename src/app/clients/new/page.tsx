import Link from "next/link";
import { Shell } from "@/components/Shell";
import { createClient } from "@/server/actions";
import { Field, formCard, primaryButton } from "@/components/form";

export default function NewClientPage() {
  return (
    <Shell active="/clients">
      <Link href="/clients" className="text-link" style={{ fontSize: 15, color: "var(--body)" }}>
        Clients
      </Link>
      <h1 style={{ marginTop: 8, fontSize: 44 }}>Add client</h1>
      <p style={{ margin: "8px 0 0", fontSize: 16, color: "var(--body)" }}>
        Next you add their first month of figures, and the report is ready to check.
      </p>
      <form action={createClient} style={{ ...formCard, padding: "28px 32px", marginTop: 32, maxWidth: 640, display: "flex", flexDirection: "column", gap: 20 }}>
        <Field name="name" label="Business name" required placeholder="Joe's Bakery" />
        <Field name="trade" label="Trade and place" placeholder="Bakery · Boca Raton" hint="Shown under the name, and given to Claude as context." />
        <Field name="currencyCode" label="Currency" defaultValue="USD" placeholder="USD, PKR, GBP" hint="The one their ad accounts bill in. Never converted." />
        <div>
          <button type="submit" style={primaryButton}>
            Create client
          </button>
        </div>
      </form>
    </Shell>
  );
}
