/**
 * Reading. Everything the UI needs, collapsed into the plain shapes
 * `src/domain/metrics.ts` works in — so the domain layer never imports Drizzle
 * and stays testable on its own.
 *
 * Postgres returns `numeric` as a string. Every value crossing this boundary
 * goes through `toNumber`, once, here.
 */

import { and, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { db } from "./index";
import { adAccounts, agencySettings, clients, facts, goals, metricDefs, reportViews, reports } from "./schema";
import { DEFAULT_METRICS, type MetricDefinition } from "@/domain/metrics";

function toNumber(value: unknown): number {
  if (typeof value === "number") return value;
  if (typeof value === "string") {
    const parsed = Number.parseFloat(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

export async function getAgencySettings() {
  const rows = await db.select().from(agencySettings).where(eq(agencySettings.id, 1)).limit(1);
  return (
    rows[0] ?? {
      id: 1,
      name: process.env.NEXT_PUBLIC_AGENCY_NAME ?? "RTC Reports",
      accent: "#0E9CF5",
      footerNote: null,
      logo: null,
      updatedAt: new Date(),
    }
  );
}

export async function listClients() {
  return db.select().from(clients).where(isNull(clients.archivedAt)).orderBy(clients.name);
}

export async function getClient(id: string) {
  const rows = await db.select().from(clients).where(eq(clients.id, id)).limit(1);
  return rows[0] ?? null;
}

export async function listAccounts(clientId: string) {
  return db
    .select()
    .from(adAccounts)
    .where(and(eq(adAccounts.clientId, clientId), isNull(adAccounts.disabledAt)))
    .orderBy(adAccounts.label);
}

/**
 * The built-in four, with any per-client override applied on top, plus that
 * client's own custom metrics. A client row always wins over the default.
 */
export async function metricsForClient(clientId: string): Promise<MetricDefinition[]> {
  const rows = await db
    .select()
    .from(metricDefs)
    .where(or(isNull(metricDefs.clientId), eq(metricDefs.clientId, clientId)));

  const byKey = new Map<string, MetricDefinition>();
  for (const def of DEFAULT_METRICS) byKey.set(def.key, def);

  // Global rows first, then client rows, so the client's wins.
  const ordered = [...rows].sort((a, b) => Number(a.clientId !== null) - Number(b.clientId !== null));
  for (const row of ordered) {
    if (row.hidden) {
      byKey.delete(row.key);
      continue;
    }
    byKey.set(row.key, {
      key: row.key,
      label: row.label,
      hint: row.hint,
      direction: row.direction,
      unit: row.unit,
      formula: row.formula,
      sortOrder: row.sortOrder,
    });
  }
  return [...byKey.values()].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
}

/** Client-level totals for one month: every account summed per metric. */
export async function valuesFor(clientId: string, period: string): Promise<Record<string, number>> {
  const rows = await db
    .select({
      metricKey: facts.metricKey,
      total: sql<string>`sum(${facts.value})`,
    })
    .from(facts)
    .where(and(eq(facts.clientId, clientId), eq(facts.period, period)))
    .groupBy(facts.metricKey);

  const out: Record<string, number> = {};
  for (const row of rows) out[row.metricKey] = toNumber(row.total);
  return out;
}

export interface ChannelValues {
  channel: string;
  values: Record<string, number>;
}

/** The same month broken down per channel, for the cost-per-channel comparison. */
export async function channelValuesFor(clientId: string, period: string): Promise<ChannelValues[]> {
  const rows = await db
    .select({
      channel: facts.channel,
      metricKey: facts.metricKey,
      total: sql<string>`sum(${facts.value})`,
    })
    .from(facts)
    .where(and(eq(facts.clientId, clientId), eq(facts.period, period)))
    .groupBy(facts.channel, facts.metricKey);

  const byChannel = new Map<string, Record<string, number>>();
  for (const row of rows) {
    const channel = row.channel ?? "Other";
    const bucket = byChannel.get(channel) ?? {};
    bucket[row.metricKey] = toNumber(row.total);
    byChannel.set(channel, bucket);
  }
  return [...byChannel.entries()].map(([channel, values]) => ({ channel, values }));
}

/** Monthly targets. A row with a null period applies to every month until replaced. */
export async function goalsFor(clientId: string, period: string): Promise<Record<string, number>> {
  const rows = await db
    .select()
    .from(goals)
    .where(and(eq(goals.clientId, clientId), or(isNull(goals.period), eq(goals.period, period))));

  const out: Record<string, number> = {};
  // Standing goals first, so a goal set for this specific month wins.
  for (const row of [...rows].sort((a, b) => Number(a.period !== null) - Number(b.period !== null))) {
    out[row.metricKey] = toNumber(row.target);
  }
  return out;
}

/** Every month that has data, oldest first — the trend chart's source. */
export async function historyFor(clientId: string, metricKey: string) {
  const rows = await db
    .select({
      period: facts.period,
      total: sql<string>`sum(${facts.value})`,
    })
    .from(facts)
    .where(and(eq(facts.clientId, clientId), eq(facts.metricKey, metricKey)))
    .groupBy(facts.period)
    .orderBy(facts.period);

  return rows.map((row) => ({ period: row.period, value: toNumber(row.total) }));
}

export async function listReports(clientId: string) {
  return db.select().from(reports).where(eq(reports.clientId, clientId)).orderBy(desc(reports.period));
}

export async function getReport(id: string) {
  const rows = await db.select().from(reports).where(eq(reports.id, id)).limit(1);
  return rows[0] ?? null;
}

/** For the read-only link. Only an enabled share resolves. */
export async function getReportByShareToken(token: string) {
  const rows = await db
    .select()
    .from(reports)
    .where(and(eq(reports.shareToken, token), eq(reports.shareEnabled, true)))
    .limit(1);
  return rows[0] ?? null;
}

/** The cross-client view: every client's most recent report in one query pair. */
export async function latestReportPerClient() {
  const all = await db.select().from(reports).orderBy(desc(reports.period));
  const seen = new Set<string>();
  const latest: typeof all = [];
  for (const report of all) {
    if (seen.has(report.clientId)) continue;
    seen.add(report.clientId);
    latest.push(report);
  }
  return latest;
}

export async function clientsByIds(ids: string[]) {
  if (ids.length === 0) return [];
  return db.select().from(clients).where(inArray(clients.id, ids));
}

/** Each share-link opening, newest first, collapsed to a count and the latest time. */
export async function viewsFor(reportIds: string[]) {
  const out = new Map<string, { count: number; last: Date }>();
  if (reportIds.length === 0) return out;
  const rows = await db
    .select({
      reportId: reportViews.reportId,
      count: sql<string>`count(*)`,
      last: sql<string>`max(${reportViews.viewedAt})`,
    })
    .from(reportViews)
    .where(inArray(reportViews.reportId, reportIds))
    .groupBy(reportViews.reportId);
  for (const row of rows) out.set(row.reportId, { count: Number(row.count), last: new Date(row.last) });
  return out;
}

export async function recordView(reportId: string) {
  await db.insert(reportViews).values({ reportId });
}
