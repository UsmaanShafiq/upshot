import Link from "next/link";

const NAV = [
  { href: "/", label: "Overview" },
  { href: "/clients", label: "Clients" },
  { href: "/settings", label: "Branding" },
];

/**
 * The agency-side frame. Quiet on purpose: the colour on these screens belongs
 * to the figures, not to the navigation.
 */
export function Shell({ children, active }: { children: React.ReactNode; active?: string }) {
  return (
    <div className="shell" style={{ display: "flex", alignItems: "stretch", minHeight: "100vh" }}>
      <nav
        className="no-print shell-nav"
        style={{
          flex: "0 0 240px",
          padding: "24px 16px",
          background: "var(--card)",
          borderRight: "1px solid var(--line)",
          display: "flex",
          flexDirection: "column",
          gap: 32,
        }}
      >
        <Link href="/" style={{ display: "flex", alignItems: "center", gap: 10, padding: "0 12px", textDecoration: "none" }}>
          <Mark />
          <span style={{ fontFamily: "var(--font-display)", fontSize: 20, fontWeight: 800, letterSpacing: "-0.02em", color: "var(--ink)" }}>
            upshot
          </span>
        </Link>
        <div className="shell-links" style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          {NAV.map((item) => {
            const on = active === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={on ? "page" : undefined}
                className="nav-link"
                style={{
                  textDecoration: "none",
                  fontSize: 15,
                  fontWeight: on ? 600 : 500,
                  color: on ? "var(--ink-blue)" : "var(--body)",
                  background: on ? "var(--tint)" : "transparent",
                  borderRadius: 8,
                  height: 36,
                  padding: "0 12px",
                  display: "flex",
                  alignItems: "center",
                }}
              >
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>
      <main style={{ flex: "1 1 auto", minWidth: 0, padding: "40px 40px 64px" }}>
        <div style={{ maxWidth: 1240, margin: "0 auto" }}>{children}</div>
      </main>
    </div>
  );
}

/** Two bars, last month and this month: the comparison the whole tool is about. */
export function Mark({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <rect x={3} y={10} width={7} height={11} rx={2} fill="var(--grey-bar)" />
      <rect x={14} y={3} width={7} height={18} rx={2} fill="var(--blue)" />
    </svg>
  );
}
