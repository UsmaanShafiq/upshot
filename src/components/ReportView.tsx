/**
 * The client-facing report. A pure presentational component so the same markup
 * serves the agency preview, the read-only share link and the PDF renderer —
 * one template, no drift between what you check and what the client receives.
 *
 * Server-rendered with inline SVG: no client JavaScript, which is what lets
 * Chrome print it to a real PDF with selectable text.
 */

import type { GoalProgress, MetricRow } from "@/domain/metrics";
import { formatMoneyWhole, formatValue } from "@/domain/metrics";

export interface ChannelSlice {
  label: string;
  orders: number;
  spend: number;
  costPerOrder: number;
}

export interface ReportViewProps {
  agency: { name: string; accent: string; footerNote?: string | null };
  client: { name: string; trade?: string | null; currencyCode: string };
  report: {
    periodLabel: string;
    comparedLabel: string;
    summary?: string | null;
    observation?: string | null;
    action?: string | null;
    byline?: string | null;
  };
  rows: MetricRow[];
  goals: GoalProgress[];
  channels: ChannelSlice[];
  history: { period: string; value: number }[];
  dormant: boolean;
}

const CHANNEL_COLOURS = ["var(--blue)", "var(--orange)", "var(--blue-deep)", "var(--ink-orange)"];

export function ReportView(props: ReportViewProps) {
  const { agency, client, report, rows, goals, channels, history, dormant } = props;
  const currency = client.currencyCode;
  const totalOrders = channels.reduce((sum, c) => sum + c.orders, 0);

  return (
    <div className="report" style={{ maxWidth: 1120, margin: "0 auto", padding: "36px 34px", display: "flex", flexDirection: "column", gap: 24 }}>
      <header style={{ display: "flex", flexWrap: "wrap", gap: 24, alignItems: "flex-end", justifyContent: "space-between" }}>
        <div>
          <div style={{ fontSize: 15, fontWeight: 500, color: "var(--muted)" }}>
            {agency.name} · {client.name}
          </div>
          <h1 style={{ marginTop: 10, fontSize: 50 }}>
            {report.periodLabel} vs {report.comparedLabel}
          </h1>
        </div>
        <div style={{ display: "flex", gap: 22, alignItems: "center" }}>
          <Legend swatch="var(--grey-bar)" label={report.comparedLabel} />
          <Legend swatch={agency.accent} label={report.periodLabel} />
        </div>
      </header>

      {dormant ? (
        <div style={{ background: "#f0f2f5", borderRadius: 18, padding: "24px 28px", fontSize: 20, lineHeight: 1.5 }}>
          <strong>{formatMoneyWhole(0, currency)} spent this month — campaigns paused.</strong> Nothing ran, so there is
          nothing to report on.
        </div>
      ) : report.summary ? (
        <div style={{ background: "var(--tint)", borderRadius: 18, padding: "24px 28px", fontSize: 20, lineHeight: 1.5 }}>
          <strong>In short: </strong>
          {report.summary}
        </div>
      ) : null}

      <section className="card" style={cardStyle({ padding: "6px 28px" })}>
        {rows.map((row) => (
          <MetricRowView key={row.def.key} row={row} accent={agency.accent} />
        ))}
      </section>

      {goals.length > 0 && (
        <section className="card" style={cardStyle()}>
          <h2>How that sits against the target</h2>
          <div style={{ display: "flex", flexDirection: "column", gap: 18, marginTop: 18 }}>
            {goals.map((goal) => (
              <div key={goal.metricKey}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 16 }}>
                  <span style={{ color: "var(--body)" }}>{goal.label}</span>
                  <span style={{ fontWeight: 700 }}>
                    {goal.actualText} of {goal.targetText}
                  </span>
                </div>
                <div style={{ height: 12, borderRadius: 999, background: "var(--rule)", marginTop: 9, overflow: "hidden" }}>
                  <div
                    style={{
                      height: "100%",
                      width: `${Math.min(100, goal.percent)}%`,
                      borderRadius: 999,
                      background: goal.met ? agency.accent : "var(--orange)",
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <div style={{ display: "flex", flexWrap: "wrap", gap: 22 }}>
        {history.length >= 2 && (
          <section className="card" style={cardStyle({ flex: "999 1 420px", minWidth: 0 })}>
            <h2>Every month so far</h2>
            <TrendChart points={history} accent={agency.accent} />
          </section>
        )}

        {totalOrders > 0 && (
          <section className="card" style={cardStyle({ flex: "1 1 300px", minWidth: 0 })}>
            <h2>Orders by channel</h2>
            <Donut channels={channels} total={totalOrders} />
            <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 16 }}>
              {channels.map((channel, i) => (
                <div key={channel.label} style={{ display: "flex", alignItems: "center", gap: 9 }}>
                  <span
                    style={{
                      width: 11,
                      height: 11,
                      borderRadius: 999,
                      background: CHANNEL_COLOURS[i % CHANNEL_COLOURS.length],
                      flex: "0 0 auto",
                    }}
                  />
                  <span style={{ flex: "1 1 auto", minWidth: 0, fontSize: 15, color: "var(--body)" }}>{channel.label}</span>
                  <strong style={{ whiteSpace: "nowrap", fontSize: 15 }}>
                    {Math.round(channel.orders).toLocaleString()} · {Math.round((channel.orders / totalOrders) * 100)}%
                  </strong>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 22 }}>
        {channels.some((c) => c.costPerOrder > 0) && (
          <section className="card" style={cardStyle({ flex: "1 1 380px", minWidth: 0 })}>
            <h2>What each channel costs</h2>
            <ChannelCosts channels={channels} currency={currency} />
          </section>
        )}

        {(report.action || report.observation) && (
          <section
            style={{
              flex: "1 1 380px",
              minWidth: 0,
              background: "var(--tint)",
              borderRadius: "var(--r-lg)",
              padding: "28px 30px",
              display: "flex",
              flexDirection: "column",
              gap: 12,
            }}
          >
            <div style={{ fontSize: 14, fontWeight: 700, color: "var(--ink-blue)" }}>
              {report.action ? "What we are doing next" : "What the figures show"}
            </div>
            <h2 style={{ fontSize: 28, lineHeight: 1.22, fontWeight: 800, letterSpacing: "-0.025em" }}>
              {report.action || report.observation}
            </h2>
            {report.action && report.observation && (
              <p style={{ margin: "2px 0 0", fontSize: 16, lineHeight: 1.55, color: "var(--body)" }}>{report.observation}</p>
            )}
            {report.byline && <p style={{ margin: 0, fontSize: 15, color: "var(--muted)" }}>{report.byline}</p>}
          </section>
        )}
      </div>

      <footer style={{ display: "flex", flexWrap: "wrap", gap: 16, justifyContent: "space-between", fontSize: 15, color: "var(--faint)" }}>
        <span>
          {agency.name} for {client.name}
        </span>
        <span>{agency.footerNote ?? report.periodLabel}</span>
      </footer>
    </div>
  );
}

function cardStyle(extra: React.CSSProperties = {}): React.CSSProperties {
  return {
    background: "var(--card)",
    border: "1px solid var(--line)",
    borderRadius: "var(--r-lg)",
    padding: "24px 28px",
    ...extra,
  };
}

function Legend({ swatch, label }: { swatch: string; label: string }) {
  return (
    <span style={{ display: "flex", alignItems: "center", gap: 9, fontSize: 15, fontWeight: 500, color: "var(--body)" }}>
      <span style={{ width: 13, height: 13, borderRadius: 4, background: swatch, display: "block" }} />
      {label}
    </span>
  );
}

function MetricRowView({ row, accent }: { row: MetricRow; accent: string }) {
  const pill =
    row.verdict === "good"
      ? { background: "var(--tint)", color: "var(--ink-blue)" }
      : row.verdict === "bad"
        ? { background: "var(--warn-bg)", color: "var(--ink-orange)" }
        : { background: "#f0f2f5", color: "#4a5568" };

  return (
    <div
      className="metric-row"
      style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 18, padding: "22px 0", borderBottom: "1px solid var(--rule)" }}
    >
      <div style={{ flex: "0 1 220px", minWidth: 0 }}>
        <strong style={{ fontSize: 18 }}>{row.def.label}</strong>
        <span style={{ display: "block", fontSize: 14, color: "var(--muted)", marginTop: 3 }}>{row.def.hint}</span>
      </div>
      <div style={{ flex: "999 1 240px", minWidth: 0, display: "flex", flexDirection: "column", gap: 8 }}>
        <span style={{ height: 14, borderRadius: 4, background: "var(--grey-bar)", width: `${row.previousWidth}%`, display: "block" }} />
        <span style={{ height: 14, borderRadius: 4, background: accent, width: `${row.currentWidth}%`, display: "block" }} />
      </div>
      <div style={{ flex: "0 0 108px", textAlign: "right" }}>
        <span style={{ display: "block", fontSize: 18, fontWeight: 500, color: "var(--muted)" }}>{row.previousText}</span>
        <strong style={{ display: "block", fontSize: 19, marginTop: 3 }}>{row.currentText}</strong>
      </div>
      <span style={{ ...pill, display: "inline-block", fontSize: 14, fontWeight: 600, borderRadius: 999, padding: "7px 14px" }}>
        {row.deltaText}
      </span>
    </div>
  );
}

function TrendChart({ points, accent }: { points: { period: string; value: number }[]; accent: string }) {
  const width = 920;
  const height = 230;
  const pad = 28;
  const max = Math.max(...points.map((p) => p.value), 1);
  const slot = (width - pad * 2) / points.length;
  const barWidth = Math.min(56, slot - 10);

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      style={{ width: "100%", height: "auto", display: "block", marginTop: 14 }}
      role="img"
      aria-label={`Monthly figures: ${points.map((p) => `${monthLabel(p.period)} ${Math.round(p.value)}`).join(", ")}`}
    >
      {points.map((point, i) => {
        const x = pad + i * slot + (slot - barWidth) / 2;
        const barHeight = Math.max(3, (point.value / max) * (height - 70));
        const isLast = i === points.length - 1;
        return (
          <g key={point.period}>
            <rect x={x} y={height - 44 - barHeight} width={barWidth} height={barHeight} rx={4} fill={isLast ? accent : "#c9e3fa"}>
              <title>{`${monthLabel(point.period)}: ${Math.round(point.value).toLocaleString()}`}</title>
            </rect>
            <text
              x={x + barWidth / 2}
              y={height - 22}
              textAnchor="middle"
              fontSize={14}
              fontFamily="Inter, system-ui, sans-serif"
              fontWeight={isLast ? 700 : 400}
              fill={isLast ? "var(--ink)" : "var(--faint)"}
            >
              {monthLabel(point.period)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function Donut({ channels, total }: { channels: ChannelSlice[]; total: number }) {
  const radius = 70;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div style={{ display: "flex", justifyContent: "center", padding: "14px 0 6px" }}>
      <svg
        viewBox="0 0 200 200"
        style={{ width: 178, height: 178 }}
        role="img"
        aria-label={`Orders by channel: ${channels.map((c) => `${c.label} ${Math.round(c.orders)}`).join(", ")}`}
      >
        {channels.map((channel, i) => {
          const length = (channel.orders / total) * circumference;
          const node = (
            <circle
              key={channel.label}
              cx={100}
              cy={100}
              r={radius}
              fill="none"
              stroke={CHANNEL_COLOURS[i % CHANNEL_COLOURS.length]}
              strokeWidth={26}
              strokeDasharray={`${Math.max(0, length - 2)} ${circumference - Math.max(0, length - 2)}`}
              strokeDashoffset={-offset}
              transform="rotate(-90 100 100)"
            />
          );
          offset += length;
          return node;
        })}
        <text x={100} y={97} textAnchor="middle" fontSize={38} fontWeight={800} fill="var(--ink)" fontFamily="Inter, system-ui, sans-serif">
          {Math.round(total).toLocaleString()}
        </text>
        <text x={100} y={120} textAnchor="middle" fontSize={15} fill="var(--muted)" fontFamily="Inter, system-ui, sans-serif">
          orders
        </text>
      </svg>
    </div>
  );
}

function ChannelCosts({ channels, currency }: { channels: ChannelSlice[]; currency: string }) {
  const priced = channels.filter((c) => c.costPerOrder > 0);
  const max = Math.max(...priced.map((c) => c.costPerOrder), 1);
  const cheapest = priced.reduce((a, b) => (a.costPerOrder <= b.costPerOrder ? a : b), priced[0]);
  const dearest = priced.reduce((a, b) => (a.costPerOrder >= b.costPerOrder ? a : b), priced[0]);
  const ratio = cheapest && dearest && cheapest.costPerOrder > 0 ? dearest.costPerOrder / cheapest.costPerOrder : 0;

  return (
    <>
      {priced.map((channel, i) => (
        <div key={channel.label} style={{ marginTop: 18 }}>
          <div style={{ fontSize: 14, color: "var(--body)", marginBottom: 9 }}>Cost per order: {channel.label}</div>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <span
              style={{
                height: 14,
                borderRadius: 4,
                background: CHANNEL_COLOURS[i % CHANNEL_COLOURS.length],
                width: `${Math.max(8, (channel.costPerOrder / max) * 70)}%`,
                flex: "0 0 auto",
                display: "block",
              }}
            />
            <strong style={{ marginLeft: "auto", fontSize: 19, whiteSpace: "nowrap" }}>
              {formatValue(channel.costPerOrder, "money", currency)}
            </strong>
          </div>
        </div>
      ))}
      {priced.length > 1 && ratio > 1.05 && (
        <p style={{ marginTop: 18, fontSize: 15, color: "var(--muted)" }}>
          {dearest.label} orders cost {Math.round(ratio * 10) / 10}× as much.
        </p>
      )}
    </>
  );
}

function monthLabel(period: string): string {
  const date = new Date(`${period}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return period;
  return date.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" });
}
