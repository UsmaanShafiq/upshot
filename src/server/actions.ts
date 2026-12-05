"use server";

import { randomBytes } from "node:crypto";
import { and, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { adAccounts, agencySettings, clients, facts, goals, metricDefs, reports } from "@/db/schema";
import { syncClient } from "@/connectors";
import { getReport } from "@/db/queries";
import { assembleReport, draftableFigures } from "./assemble";
import { draftReport } from "@/domain/summary";
import { CsvProblem, readAdsCsv, type CsvFigures } from "@/domain/csv";
import { hashPassphrase } from "./share";

function text(form: FormData, key: string): string {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function number(form: FormData, key: string): number {
  const parsed = Number.parseFloat(text(form, key).replace(/[^0-9.\-]/g, ""));
  return Number.isFinite(parsed) ? parsed : 0;
}

/** "2026-10" from a month input, stored as the first of that month. */
function periodFrom(form: FormData, key: string): string {
  const raw = text(form, key);
  if (/^\d{4}-\d{2}$/.test(raw)) return `${raw}-01`;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth()).padStart(2, "0")}-01`;
}

function monthBefore(period: string): string {
  const date = new Date(`${period}T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() - 1);
  return date.toISOString().slice(0, 10);
}

function yearBefore(period: string): string {
  const date = new Date(`${period}T00:00:00Z`);
  date.setUTCFullYear(date.getUTCFullYear() - 1);
  return date.toISOString().slice(0, 10);
}

function monthName(period: string): string {
  return new Date(`${period}T00:00:00Z`).toLocaleDateString("en-US", { month: "long", timeZone: "UTC" });
}

function monthAndYear(period: string): string {
  return new Date(`${period}T00:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
}

export type Comparison = "month" | "year";

/** What a report compares against, and what the client reads in the title. */
function comparisonFor(period: string, mode: Comparison) {
  if (mode === "year") {
    const comparedTo = yearBefore(period);
    // "October vs October" would be unreadable, so a year-on-year report names both years.
    return { comparedTo, periodLabel: monthAndYear(period), comparedLabel: monthAndYear(comparedTo) };
  }
  const comparedTo = monthBefore(period);
  return { comparedTo, periodLabel: monthName(period), comparedLabel: monthName(comparedTo) };
}

/** A report compares with last month unless someone chose the same month last year. */
function comparisonOf(report: { period: string; comparedTo: string }): Comparison {
  return String(report.comparedTo) === yearBefore(String(report.period)) ? "year" : "month";
}

/**
 * Switch a report between "vs last month" and "vs the same month last year".
 * Seasonal businesses (a bakery in December) read the second far more fairly.
 * The words are left alone: they were written about the other comparison, and
 * the editor says so.
 */
export async function setComparison(reportId: string, mode: Comparison) {
  const report = await getReport(reportId);
  if (!report) return;
  await db.update(reports).set(comparisonFor(String(report.period), mode)).where(eq(reports.id, reportId));
  revalidatePath(`/reports/${reportId}`);
  revalidatePath("/");
}

export async function createClient(form: FormData) {
  const name = text(form, "name");
  if (!name) return;
  const [row] = await db
    .insert(clients)
    .values({
      name,
      trade: text(form, "trade") || null,
      currencyCode: text(form, "currencyCode") || "USD",
    })
    .returning();
  revalidatePath("/clients");
  redirect(`/clients/${row.id}`);
}

export async function updateClient(clientId: string, form: FormData) {
  await db
    .update(clients)
    .set({
      name: text(form, "name"),
      trade: text(form, "trade") || null,
      currencyCode: text(form, "currencyCode") || "USD",
    })
    .where(eq(clients.id, clientId));
  revalidatePath(`/clients/${clientId}`);
}

/**
 * Write one month of figures.
 *
 * Facts for the period are replaced wholesale rather than merged: a correction
 * should leave no trace of the wrong number, and a month is small enough that
 * rewriting it costs nothing.
 */
export async function saveMonth(clientId: string, form: FormData) {
  const period = periodFrom(form, "period");

  const channelCount = Number.parseInt(text(form, "channelCount") || "0", 10);
  const rows: { channel: string | null; metricKey: string; value: number }[] = [];

  // Client-level metrics that are not per-channel. When GA4 is connected and
  // working, visitors come from there and a typed figure would double them.
  const visitors = number(form, "visitors");
  const ga4Live = await db
    .select({ id: adAccounts.id })
    .from(adAccounts)
    .where(
      and(
        eq(adAccounts.clientId, clientId),
        eq(adAccounts.provider, "ga4"),
        isNull(adAccounts.disabledAt),
        isNull(adAccounts.lastSyncError),
        isNotNull(adAccounts.lastSyncedAt),
      ),
    )
    .limit(1);
  if (visitors && ga4Live.length === 0) rows.push({ channel: null, metricKey: "visitors", value: visitors });

  for (let i = 0; i < channelCount; i += 1) {
    const label = text(form, `channel_${i}_label`);
    if (!label) continue;
    const orders = number(form, `channel_${i}_orders`);
    const spend = number(form, `channel_${i}_spend`);
    if (orders) rows.push({ channel: label, metricKey: "orders", value: orders });
    if (spend) rows.push({ channel: label, metricKey: "spend", value: spend });
  }

  // Only hand-typed figures are replaced. Numbers a connector pulled stay: the
  // form does not show them, so saving it must not erase them.
  await db
    .delete(facts)
    .where(and(eq(facts.clientId, clientId), eq(facts.period, period), eq(facts.source, "manual")));
  if (rows.length > 0) {
    await db.insert(facts).values(
      rows.map((row) => ({
        clientId,
        period,
        channel: row.channel,
        metricKey: row.metricKey,
        value: String(row.value),
        source: "manual" as const,
      })),
    );
  }

  await ensureReport(clientId, period, text(form, "periodLabel"), text(form, "comparedLabel"));

  revalidatePath(`/clients/${clientId}`);
  revalidatePath("/");
}

/**
 * The report for a client's month, created if it is not there yet. A report
 * keeps the comparison it was given: saving figures again must not quietly
 * switch a year-on-year report back to last month.
 */
async function ensureReport(clientId: string, period: string, periodLabel = "", comparedLabel = "") {
  const existing = await db
    .select()
    .from(reports)
    .where(and(eq(reports.clientId, clientId), eq(reports.period, period)))
    .limit(1);

  const mode = existing.length === 0 ? "month" : comparisonOf(existing[0]);
  const comparison = comparisonFor(period, mode);
  const labels = {
    comparedTo: comparison.comparedTo,
    periodLabel: periodLabel || (existing[0]?.periodLabel ?? comparison.periodLabel),
    comparedLabel: comparedLabel || (existing[0]?.comparedLabel ?? comparison.comparedLabel),
  };

  if (existing.length === 0) {
    await db.insert(reports).values({ clientId, period, ...labels });
  } else {
    await db.update(reports).set(labels).where(eq(reports.id, existing[0].id));
  }
}

/**
 * One channel's month from a Google Ads or Meta CSV export. Replaces only the
 * hand-entered orders and spend for that channel and month; visitors and the
 * other channels are left alone.
 */
export async function importCsv(clientId: string, form: FormData) {
  const period = periodFrom(form, "csv_period");
  const channel = text(form, "csv_channel");
  const file = form.get("csv_file");
  const back = (message: string, ok = false) =>
    redirect(`/clients/${clientId}?${ok ? "imported" : "importError"}=${encodeURIComponent(message)}#import`);

  if (!channel) back("Choose which channel the file is for.");
  if (!(file instanceof File) || file.size === 0) back("Choose a CSV file.");
  const upload = file as File;
  if (upload.size > 2_000_000) back("That file is over 2 MB. Export the campaign report only.");

  const [client] = await db.select().from(clients).where(eq(clients.id, clientId)).limit(1);
  if (!client) back("Client not found.");

  let figures: CsvFigures;
  try {
    figures = readAdsCsv(new Uint8Array(await upload.arrayBuffer()));
  } catch (error) {
    if (error instanceof CsvProblem) back(error.message);
    throw error;
  }
  // No currency conversion, ever: a file in another currency is refused.
  if (figures!.currency && figures!.currency !== client.currencyCode) {
    back(`This file is in ${figures!.currency}, but ${client.name} reports in ${client.currencyCode}. Export it in ${client.currencyCode}.`);
  }

  const { orders, spend, rows } = figures!;
  await db
    .delete(facts)
    .where(
      and(
        eq(facts.clientId, clientId),
        eq(facts.period, period),
        eq(facts.channel, channel),
        eq(facts.source, "manual"),
        inArray(facts.metricKey, ["orders", "spend"]),
      ),
    );
  await db.insert(facts).values(
    [
      { metricKey: "orders", value: orders },
      { metricKey: "spend", value: spend },
    ].map((f) => ({ clientId, period, channel, metricKey: f.metricKey, value: String(f.value), source: "manual" as const })),
  );
  await ensureReport(clientId, period);

  revalidatePath(`/clients/${clientId}`);
  revalidatePath("/");
  back(
    `${channel}, ${monthAndYear(period)}: ${orders} orders, ${client.currencyCode} ${spend.toFixed(2)} spend, from ${rows} campaign row${rows === 1 ? "" : "s"}.`,
    true,
  );
}

export async function saveWords(reportId: string, form: FormData) {
  const approved = text(form, "approved") === "on";
  await db
    .update(reports)
    .set({
      summary: text(form, "summary") || null,
      observation: text(form, "observation") || null,
      action: text(form, "action") || null,
      byline: text(form, "byline") || null,
      status: approved ? "approved" : "draft",
      approvedAt: approved ? new Date() : null,
    })
    .where(eq(reports.id, reportId));
  revalidatePath(`/reports/${reportId}`);
  revalidatePath("/");
}

/**
 * Ask Claude for the two drafted lines. It receives the computed figures and
 * nothing else, and it is never asked for the action line.
 */
export async function draftWords(reportId: string) {
  const report = await getReport(reportId);
  if (!report) return;
  const props = await assembleReport(report);
  if (!props || props.dormant) return;

  const draft = await draftReport(draftableFigures(props));
  await db
    .update(reports)
    .set({ summary: draft.summary || null, observation: draft.observation || null })
    .where(eq(reports.id, reportId));
  revalidatePath(`/reports/${reportId}`);
}

export async function toggleShare(reportId: string, enable: boolean) {
  const report = await getReport(reportId);
  if (!report) return;
  const token = report.shareToken ?? randomBytes(16).toString("base64url");
  await db
    .update(reports)
    .set({ shareToken: token, shareEnabled: enable })
    .where(eq(reports.id, reportId));
  revalidatePath(`/reports/${reportId}`);
}

export async function saveGoal(clientId: string, form: FormData) {
  const metricKey = text(form, "metricKey");
  const target = number(form, "target");
  if (!metricKey) return;
  await db.delete(goals).where(and(eq(goals.clientId, clientId), eq(goals.metricKey, metricKey)));
  if (target > 0) {
    await db.insert(goals).values({ clientId, metricKey, target: String(target) });
  }
  revalidatePath(`/clients/${clientId}`);
}

/** Per-client wording. A row here overrides the built-in default for this client only. */
export async function saveMetricWording(clientId: string, form: FormData) {
  const key = text(form, "key");
  if (!key) return;
  const values = {
    clientId,
    key,
    label: text(form, "label"),
    hint: text(form, "hint"),
    direction: (text(form, "direction") || "up") as "up" | "down" | "none",
    unit: (text(form, "unit") || "count") as "count" | "money" | "ratio" | "percent",
    formula: text(form, "formula") || null,
    sortOrder: Number.parseInt(text(form, "sortOrder") || "0", 10),
  };
  await db
    .insert(metricDefs)
    .values(values)
    .onConflictDoUpdate({ target: [metricDefs.clientId, metricDefs.key], set: values });
  revalidatePath(`/clients/${clientId}`);
}

/**
 * The three controls on a share link: active, passphrase, printable.
 * An empty passphrase clears it rather than setting an empty one.
 */
export async function saveShareOptions(reportId: string, form: FormData) {
  const passphrase = text(form, "passphrase");
  const clear = text(form, "clearPassphrase") === "on";
  const current = await getReport(reportId);
  if (!current) return;

  await db
    .update(reports)
    .set({
      shareAllowPdf: text(form, "allowPdf") === "on",
      sharePasswordHash: clear ? null : passphrase ? await hashPassphrase(passphrase) : current.sharePasswordHash,
    })
    .where(eq(reports.id, reportId));
  revalidatePath(`/reports/${reportId}`);
}

export async function addAccount(clientId: string, form: FormData) {
  const label = text(form, "label");
  if (!label) return;
  await db.insert(adAccounts).values({
    clientId,
    provider: (text(form, "provider") || "manual") as
      | "manual"
      | "google_ads"
      | "ga4"
      | "search_console"
      | "google_business"
      | "meta_ads",
    externalId: text(form, "externalId") || null,
    label,
  });
  revalidatePath(`/clients/${clientId}`);
}

export async function removeAccount(clientId: string, accountId: string) {
  await db.update(adAccounts).set({ disabledAt: new Date() }).where(eq(adAccounts.id, accountId));
  revalidatePath(`/clients/${clientId}`);
}

/**
 * Pull this month's figures from every connected account.
 *
 * Returns nothing: the outcome of each account is recorded against the account
 * row and shown on the data sources list, because a sync that half-worked is
 * the normal case and needs to be visible after the page reloads.
 */
export async function syncNow(clientId: string, form: FormData) {
  const period = periodFrom(form, "period");
  await syncClient(clientId, period);
  revalidatePath(`/clients/${clientId}`);
}

const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp", "image/svg+xml"];
const LOGO_MAX_BYTES = 200 * 1024;

/**
 * The logo is stored as a data URL in the settings row: no file storage to
 * run, and the PDF picks it up like any other part of the page. SVG is safe
 * here because it is only ever shown through <img>, where scripts never run.
 */
async function logoFrom(form: FormData): Promise<string | null | undefined> {
  if (text(form, "removeLogo") === "on") return null;
  const file = form.get("logo");
  if (!(file instanceof File) || file.size === 0) return undefined; // keep the current one
  if (!LOGO_TYPES.includes(file.type) || file.size > LOGO_MAX_BYTES) return undefined;
  const bytes = Buffer.from(await file.arrayBuffer()).toString("base64");
  return `data:${file.type};base64,${bytes}`;
}

export async function saveSettings(form: FormData) {
  const logo = await logoFrom(form);
  const values = {
    id: 1,
    name: text(form, "name") || "upshot",
    accent: text(form, "accent") || "#009EFF",
    footerNote: text(form, "footerNote") || null,
    ...(logo === undefined ? {} : { logo }),
    updatedAt: new Date(),
  };
  await db.insert(agencySettings).values(values).onConflictDoUpdate({ target: agencySettings.id, set: values });
  revalidatePath("/settings");
  revalidatePath("/");
}
