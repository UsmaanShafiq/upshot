/**
 * The client-facing report: the approved S8 "this month vs last month" design.
 *
 * A pure presentational component so the same markup serves the agency
 * preview, the read-only share link and the PDF: one template, no drift
 * between what you check and what the client receives.
 *
 * Server-rendered with inline SVG: no client JavaScript, which is what lets
 * Chrome print it to a real PDF with selectable text.
 *
 * Colour rule: Google is always sky blue and Facebook / Instagram always soft
 * orange, in every chart, so a client recognises a channel without a legend.
 */

import type { ReactNode } from "react";
import type { GoalProgress, MetricRow } from "@/domain/metrics";
import { formatMoneyWhole, formatValue } from "@/domain/metrics";

export interface ChannelSlice {
  label: string;
  orders: number;
  spend: number;
  costPerOrder: number;
}

export interface ReportViewProps {
  agency: { name: string; accent: string; footerNote?: string | null; logo?: string | null };
  client: { name: string; trade?: string | null; currencyCode: string };
  report: {
    period?: string;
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
  /** Rendered in the header, hidden in print. Used for the PDF button. */
  actions?: ReactNode;
}

const DISPLAY = "var(--font-display)";

export function channelColour(label: string, index: number): string {
  const name = label.toLowerCase();
  if (name.includes("google")) return "var(--blue)";
  if (name.includes("facebook") || name.includes("instagram") || name.includes("meta")) return "var(--orange)";
  return ["var(--blue-deep)", "var(--grey-bar)", "var(--navy)"][index % 3];
}

export function ReportView(props: ReportViewProps) {
  const { agency, client, report, rows, goals, channels, history, dormant, actions } = props;
  const currency = client.currencyCode;
  const totalOrders = channels.reduce((sum, c) => sum + c.orders, 0);
  const nextMonth = report.period ? shiftMonth(report.period, 1) : null;

  return (
    <div
      className="report"
      style={{ maxWidth: 1180, margin: "0 auto", padding: "40px 32px", display: "flex", flexDirection: "column", gap: 32 }}
    >
      <header style={{ display: "flex", flexWrap: "wrap", gap: 24, alignItems: "flex-end", justifyContent: "space-between" }}>
        <div>
          {agency.logo ? (
            <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 15, color: "var(--body)" }}>
              {/* eslint-disable-next-line @next/next/no-img-element -- a data URL; next/image adds nothing here */}
              <img src={agency.logo} alt={agency.name} style={{ height: 32, width: "auto", maxWidth: 200, display: "block" }} />
              <span>for {client.name}</span>
            </div>
          ) : (
            <div style={{ fontSize: 15, color: "var(--body)" }}>
              {agency.name} · {client.name}
            </div>
          )}
          <h1 style={{ marginTop: 8, fontSize: 52, lineHeight: 1.05 }}>
            {report.periodLabel} vs {report.comparedLabel}
          </h1>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 24, alignItems: "center" }}>
          <Legend swatch="var(--grey-bar)" label={report.comparedLabel} />
          <Legend swatch="var(--blue)" label={report.periodLabel} />
          {actions && <div className="no-print">{actions}</div>}
        </div>
      </header>

      {dormant ? (
        <div style={{ background: "var(--neutral-chip)", borderRadius: "var(--r-lg)", padding: "28px 28px", fontSize: 20, lineHeight: 1.6 }}>
          <strong>{formatMoneyWhole(0, currency)} spent this month, campaigns paused.</strong> Nothing ran, so there is
          nothing to report on.
        </div>
      ) : report.summary ? (
        <div style={{ background: "var(--tint)", borderRadius: "var(--r-lg)", padding: "28px 28px", fontSize: 20, lineHeight: 1.6, color: "var(--ink)" }}>
          <strong>In short: </strong>
          {report.summary}
        </div>
      ) : null}

      <section className="card" style={cardStyle({ padding: "8px 32px" })}>
        {rows.map((row, i) => (
          <MetricRowView key={row.def.key} row={row} last={i === rows.length - 1} />
        ))}
      </section>

      {goals.length > 0 && (
        <section className="card" style={cardStyle()}>
          <h2>How that sits against the target</h2>
          <div style={{ display: "flex", flexDirection: "column", gap: 20, marginTop: 20 }}>
            {goals.map((goal) => (
              <div key={goal.metricKey}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 16 }}>
                  <span style={{ color: "var(--body)" }}>{goal.label}</span>
                  <span className="num" style={{ fontWeight: 600 }}>
                    {goal.actualText} of {goal.targetText}
                  </span>
                </div>
                <div style={{ height: 12, borderRadius: 6, background: "var(--rule)", marginTop: 8, overflow: "hidden" }}>
                  <div
                    style={{
                      height: "100%",
                      width: `${Math.min(100, goal.percent)}%`,
                      borderRadius: 6,
                      background: goal.met ? "var(--blue)" : "var(--orange)",
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {(history.length >= 2 || totalOrders > 0) && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 24 }}>
          {history.length >= 2 && (
            <section className="card" style={raisedStyle({ flex: "5 1 480px", minWidth: 0, display: "flex", flexDirection: "column" })}>
              <TrendChart points={history} />
            </section>
          )}

          {totalOrders > 0 && (
            <section className="card" style={raisedStyle({ flex: "3 1 340px", minWidth: 0, display: "flex", flexDirection: "column" })}>
              <h2>Orders by channel</h2>
              <Donut channels={channels} total={totalOrders} />
              <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: "auto" }}>
                {channels.map((channel, i) => (
                  <div key={channel.label} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <span
                      style={{ width: 12, height: 12, borderRadius: 4, background: channelColour(channel.label, i), flex: "0 0 auto" }}
                    />
                    <span style={{ flex: "1 1 auto", minWidth: 0, fontSize: 16, color: "var(--body)" }}>{channel.label}</span>
                    <strong className="num" style={{ whiteSpace: "nowrap", fontSize: 16, fontWeight: 600 }}>
                      {Math.round(channel.orders).toLocaleString()} · {Math.round((channel.orders / totalOrders) * 100)}%
                    </strong>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {(channels.some((c) => c.costPerOrder > 0) || report.action || report.observation) && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 24 }}>
          {channels.some((c) => c.costPerOrder > 0) && (
            <section className="card" style={cardStyle({ flex: "1 1 400px", minWidth: 0 })}>
              <h2>{costTitle(channels, report.periodLabel)}</h2>
              <ChannelCosts channels={channels} currency={currency} />
            </section>
          )}

          {(report.action || report.observation) && (
            <section
              style={{
                flex: "1 1 400px",
                minWidth: 0,
                background: "var(--tint)",
                borderRadius: "var(--r-lg)",
                padding: "32px 32px",
                display: "flex",
                flexDirection: "column",
                justifyContent: "center",
                gap: 12,
              }}
            >
              <div style={{ fontSize: 15, fontWeight: 600, color: "var(--blue-deep)" }}>
                {report.action ? (nextMonth ? `Idea for ${nextMonth}` : "What we are doing next") : "What the figures show"}
              </div>
              <h2 style={{ fontSize: 32, lineHeight: 1.25, color: "var(--navy)" }}>{report.action || report.observation}</h2>
              {report.action && report.observation && (
                <p style={{ margin: 0, fontSize: 16, lineHeight: 1.6, color: "var(--body)" }}>{report.observation}</p>
              )}
              {report.byline && <p style={{ margin: "4px 0 0", fontSize: 15, color: "var(--muted)" }}>{report.byline}</p>}
            </section>
          )}
        </div>
      )}

      <footer style={{ display: "flex", flexWrap: "wrap", gap: 16, justifyContent: "space-between", fontSize: 15, color: "var(--body)" }}>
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
    padding: "28px 32px",
    ...extra,
  };
}

/** The two chart cards float on a soft navy-tinted shadow instead of a border. */
function raisedStyle(extra: React.CSSProperties = {}): React.CSSProperties {
  return cardStyle({ border: "1px solid transparent", boxShadow: "var(--shadow)", ...extra });
}

function Legend({ swatch, label }: { swatch: string; label: string }) {
  return (
    <span style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 16, color: "var(--body)" }}>
      <span style={{ width: 16, height: 16, borderRadius: 4, background: swatch, display: "block" }} />
      {label}
    </span>
  );
}

function MetricRowView({ row, last }: { row: MetricRow; last: boolean }) {
  const pill =
    row.verdict === "good"
      ? { background: "var(--chip)", color: "var(--ink-blue)" }
      : row.verdict === "bad"
        ? { background: "var(--warn-bg)", color: "var(--ink-orange)" }
        : { background: "var(--neutral-chip)", color: "var(--body)" };

  return (
    <div
      className="metric-row"
      style={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        columnGap: 24,
        rowGap: 12,
        padding: "28px 0",
        borderBottom: last ? 0 : "1px solid var(--rule)",
      }}
    >
      <div style={{ flex: "1 1 220px", minWidth: 0 }}>
        <strong style={{ fontSize: 19, fontWeight: 600, color: "var(--ink)" }}>{row.def.label}</strong>
        <span style={{ display: "block", fontSize: 15, color: "var(--body)", marginTop: 4 }}>{row.def.hint}</span>
      </div>
      <div style={{ flex: "1 1 200px", minWidth: 0, display: "flex", flexDirection: "column", gap: 12 }}>
        <span style={{ height: 16, borderRadius: 4, background: "var(--grey-bar)", width: `${row.previousWidth}%`, display: "block" }} />
        <span style={{ height: 16, borderRadius: 4, background: "var(--blue)", width: `${row.currentWidth}%`, display: "block" }} />
      </div>
      <div className="num metric-values" style={{ flex: "0 0 96px", textAlign: "right" }}>
        <span style={{ display: "block", fontSize: 19, color: "var(--body)" }}>{row.previousText}</span>
        <strong style={{ display: "block", fontSize: 20, fontWeight: 700, color: "var(--ink)", marginTop: 4 }}>{row.currentText}</strong>
      </div>
      <div className="metric-chip" style={{ flex: "0 0 150px" }}>
        <span
          className="num"
          style={{ ...pill, display: "inline-block", fontSize: 18, fontWeight: 600, borderRadius: 20, padding: "8px 18px" }}
        >
          {row.deltaText}
        </span>
      </div>
    </div>
  );
}

/** Soft area chart, the current month's jump shaded in a lighter sky blue. */
function TrendChart({ points }: { points: { period: string; value: number }[] }) {
  const width = 640;
  const height = 280;
  const left = 40;
  const right = 8;
  const top = 12;
  const bottom = 40;
  const plotW = width - left - right;
  const plotH = height - top - bottom;

  const values = points.map((p) => p.value);
  const { lo, hi, ticks } = niceScale(Math.min(...values), Math.max(...values));
  const x = (i: number) => left + (i / (points.length - 1)) * plotW;
  const y = (v: number) => top + plotH - ((v - lo) / (hi - lo)) * plotH;
  const base = top + plotH;

  const line = points.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");
  const area = `${line} L${x(points.length - 1).toFixed(1)},${base} L${x(0).toFixed(1)},${base} Z`;
  const n = points.length;
  const last = points[n - 1];
  const prev = points[n - 2];
  const jump = `M${x(n - 2)},${y(prev.value)} L${x(n - 1)},${y(last.value)} L${x(n - 1)},${base} L${x(n - 2)},${base} Z`;
  const isHighest = last.value >= Math.max(...values);
  const diff = Math.round(last.value - prev.value);
  const step = n > 8 ? 2 : 1;

  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, justifyContent: "space-between", alignItems: "baseline" }}>
        <h2>Visitors, last {n} months</h2>
        <span style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 15, color: "var(--body)" }}>
          <span style={{ width: 8, height: 8, borderRadius: 4, background: "var(--blue)", display: "block" }} />
          <span className="num">
            {monthLabel(last.period)}: {Math.round(last.value).toLocaleString()}
            {isHighest ? " (highest)" : ""}
          </span>
        </span>
      </div>
      <div className="chart-scroll">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{ width: "100%", height: "auto", display: "block", marginTop: 16 }}
        role="img"
        aria-label={`Visitors by month: ${points.map((p) => `${monthLabel(p.period)} ${Math.round(p.value)}`).join(", ")}`}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={left} x2={width - right} y1={y(t)} y2={y(t)} stroke="var(--rule)" strokeWidth={1} />
            <text x={left - 12} y={y(t) + 5} textAnchor="end" fontSize={14} fill="var(--muted)" fontFamily="Inter, sans-serif">
              {shortNumber(t)}
            </text>
          </g>
        ))}
        <path d={area} fill="var(--tint)" />
        <path d={jump} fill="var(--area-hi)" />
        <path d={line} fill="none" stroke="var(--blue-deep)" strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
        {points.map((p, i) => {
          const isLast = i === n - 1;
          if (!isLast && (n - 1 - i) % step !== 0) return null;
          return (
            <text
              key={p.period}
              x={x(i)}
              y={height - 12}
              textAnchor={isLast ? "end" : i === 0 ? "start" : "middle"}
              fontSize={14}
              fontWeight={isLast ? 700 : 400}
              fill={isLast ? "var(--blue-deep)" : "var(--muted)"}
              fontFamily="Inter, sans-serif"
            >
              {monthLabel(p.period)}
            </text>
          );
        })}
      </svg>
      </div>
      <p className="num" style={{ margin: "auto 0 0", paddingTop: 16, fontSize: 16, color: "var(--body)" }}>
        The light blue part is this month&apos;s {diff >= 0 ? "jump" : "drop"}: {Math.abs(diff).toLocaleString()}{" "}
        {diff >= 0 ? "more" : "fewer"} visitors than {monthName(prev.period)}.
      </p>
    </>
  );
}

function Donut({ channels, total }: { channels: ChannelSlice[]; total: number }) {
  const radius = 72;
  const circumference = 2 * Math.PI * radius;
  const gap = channels.filter((c) => c.orders > 0).length > 1 ? 3 : 0;
  let offset = 0;

  return (
    <div style={{ display: "flex", justifyContent: "center", padding: "24px 0" }}>
      <svg
        viewBox="0 0 200 200"
        style={{ width: 216, height: 216 }}
        role="img"
        aria-label={`Orders by channel: ${channels.map((c) => `${c.label} ${Math.round(c.orders)}`).join(", ")}`}
      >
        {channels.map((channel, i) => {
          const length = (channel.orders / total) * circumference;
          const drawn = Math.max(0, length - gap);
          const node = (
            <circle
              key={channel.label}
              cx={100}
              cy={100}
              r={radius}
              fill="none"
              stroke={channelColour(channel.label, i)}
              strokeWidth={30}
              strokeDasharray={`${drawn} ${circumference - drawn}`}
              strokeDashoffset={-offset}
              transform="rotate(-90 100 100)"
            />
          );
          offset += length;
          return node;
        })}
        <text x={100} y={104} textAnchor="middle" fontSize={40} fontWeight={800} fill="var(--ink)" fontFamily="Almarai, Inter, sans-serif">
          {Math.round(total).toLocaleString()}
        </text>
        <text x={100} y={128} textAnchor="middle" fontSize={15} fill="var(--body)" fontFamily="Inter, sans-serif">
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
  const flagDearest = priced.length > 1 && ratio > 1.05;

  return (
    <>
      {priced.map((channel) => {
        const costly = flagDearest && channel === dearest;
        return (
          <div key={channel.label} style={{ marginTop: 20 }}>
            <div style={{ fontSize: 17, color: "var(--body)", marginBottom: 8 }}>Cost per order: {channel.label}</div>
            <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
              <div style={{ flex: "1 1 auto", minWidth: 0 }}>
                <span
                  style={{
                    height: 16,
                    borderRadius: 4,
                    background: channelColour(channel.label, channels.indexOf(channel)),
                    width: `${Math.max(8, (channel.costPerOrder / max) * 100)}%`,
                    display: "block",
                  }}
                />
              </div>
              <strong
                className="num"
                style={{ flex: "0 0 auto", fontSize: 19, fontWeight: 700, whiteSpace: "nowrap", color: costly ? "var(--ink-orange)" : "var(--ink)" }}
              >
                {formatValue(channel.costPerOrder, "money", currency)}
              </strong>
            </div>
          </div>
        );
      })}
      {flagDearest && (
        <p style={{ margin: "20px 0 0", fontSize: 16, color: "var(--body)" }}>
          {dearest.label} orders cost {Math.round(ratio * 10) / 10}× as much.
        </p>
      )}
    </>
  );
}

/** "Google vs Facebook, October" when two channels compete, else a plain title. */
function costTitle(channels: ChannelSlice[], periodLabel: string): string {
  const priced = channels.filter((c) => c.costPerOrder > 0);
  if (priced.length !== 2) return `What each channel costs, ${periodLabel}`;
  const short = (label: string) => label.split(/\s+/)[0];
  return `${short(priced[0].label)} vs ${short(priced[1].label)}, ${periodLabel}`;
}

/** Round axis bounds and 3–5 evenly spaced ticks, e.g. 7k · 9k · 11k · 13k. */
function niceScale(min: number, max: number) {
  if (min === max) {
    min = min * 0.9;
    max = max * 1.1 || 1;
  }
  const raw = (max - min) / 3;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => s >= raw) ?? raw;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let t = lo; t <= hi + step / 2; t += step) ticks.push(t);
  return { lo, hi, ticks };
}

function shortNumber(n: number): string {
  if (Math.abs(n) >= 1000) return `${Math.round((n / 1000) * 10) / 10}k`;
  return String(Math.round(n));
}

function monthLabel(period: string): string {
  const date = new Date(`${String(period).slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return String(period);
  return date.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" });
}

function monthName(period: string): string {
  const date = new Date(`${String(period).slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return String(period);
  return date.toLocaleDateString("en-US", { month: "long", timeZone: "UTC" });
}

function shiftMonth(period: string, by: number): string | null {
  const date = new Date(`${String(period).slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return null;
  date.setUTCMonth(date.getUTCMonth() + by);
  return date.toLocaleDateString("en-US", { month: "long", timeZone: "UTC" });
}
