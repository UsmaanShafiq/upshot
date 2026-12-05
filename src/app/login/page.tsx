import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Field, formCard, primaryButton } from "@/components/form";
import { Mark } from "@/components/Shell";
import { SESSION_COOKIE, SESSION_MAX_AGE, mintSession } from "@/server/auth";

export const dynamic = "force-dynamic";

async function signIn(formData: FormData) {
  "use server";
  const password = String(formData.get("password") ?? "");
  const next = String(formData.get("next") ?? "/");
  const token = await mintSession(password);
  if (!token) redirect(`/login?error=1&next=${encodeURIComponent(next)}`);

  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
  // Only a path on this site: "//elsewhere.com" also starts with a slash.
  redirect(next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/");
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const { error, next } = await searchParams;

  return (
    <div style={{ display: "flex", minHeight: "100vh", alignItems: "center", justifyContent: "center", padding: 24 }}>
      <div style={{ width: "100%", maxWidth: 380 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 11, marginBottom: 28 }}>
          <Mark size={28} />
          <strong style={{ fontFamily: "var(--font-display)", fontSize: 22, fontWeight: 800, letterSpacing: "-0.02em" }}>upshot</strong>
        </div>

        <form action={signIn} style={{ ...formCard, padding: "28px 32px", boxShadow: "var(--shadow)", borderColor: "transparent" }}>
          <h1 style={{ fontSize: 28 }}>Sign in</h1>
          <p style={{ margin: "8px 0 20px", fontSize: 15, color: "var(--body)" }}>
            Internal tool. Client report links do not need this.
          </p>
          <input type="hidden" name="next" value={next ?? "/"} />
          <Field name="password" label="Password" type="password" required />
          {error && (
            <p style={{ margin: "12px 0 0", fontSize: 15, color: "var(--ink-orange)" }}>That password is not right.</p>
          )}
          <button type="submit" style={{ ...primaryButton, width: "100%", marginTop: 18 }}>
            Sign in
          </button>
        </form>
      </div>
    </div>
  );
}
