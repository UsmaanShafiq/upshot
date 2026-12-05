import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Field, formCard, primaryButton } from "@/components/form";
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
  redirect(next.startsWith("/") ? next : "/");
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
          <span style={{ width: 32, height: 32, borderRadius: 9, background: "var(--blue)", display: "block" }} />
          <strong style={{ fontSize: 20, fontWeight: 800, letterSpacing: "-0.02em" }}>unslop</strong>
        </div>

        <form action={signIn} style={formCard}>
          <h1 style={{ fontSize: 28 }}>Sign in</h1>
          <p style={{ margin: "8px 0 20px", fontSize: 15, color: "var(--muted)" }}>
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
