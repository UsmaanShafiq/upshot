import Link from "next/link";

const NAV = [
  { href: "/", label: "Overview" },
  { href: "/clients", label: "Clients" },
  { href: "/settings", label: "Branding" },
];

export function Shell({ children, active }: { children: React.ReactNode; active?: string }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-start", minHeight: "100vh" }}>
      <nav
        className="no-print"
        style={{
          flex: "1 1 232px",
          minWidth: 0,
          padding: "28px 18px",
          background: "var(--card)",
          borderRight: "1px solid var(--line)",
          display: "flex",
          flexDirection: "column",
          gap: 26,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "0 10px" }}>
          <span style={{ width: 28, height: 28, borderRadius: 8, background: "var(--blue)", display: "block" }} />
          <strong style={{ fontSize: 18, fontWeight: 800, letterSpacing: "-0.02em" }}>upshot</strong>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          {NAV.map((item) => {
            const on = active === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                style={{
                  textDecoration: "none",
                  fontSize: 16,
                  fontWeight: on ? 600 : 500,
                  color: on ? "var(--ink-blue)" : "var(--body)",
                  background: on ? "var(--tint)" : "transparent",
                  borderRadius: "var(--r-sm)",
                  padding: "12px 14px",
                }}
              >
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>
      <main style={{ flex: "999 1 560px", minWidth: 0, padding: "36px 40px" }}>{children}</main>
    </div>
  );
}
