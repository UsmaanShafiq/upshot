/**
 * Assembling a report.
 *
 * One function builds the props for every surface — the agency preview, the
 * read-only link and the PDF. If they ever diverge, somebody checks one thing
 * and sends another.
 */

import {
  buildRows,
  goalProgress,
  isDormant,
  resolveFormula,
  type MetricDefinition,
} from "@/domain/metrics";
import type { ChannelSlice, ReportViewProps } from "@/components/ReportView";
import {
  channelValuesFor,
  getAgencySettings,
  getClient,
  goalsFor,
  historyFor,
  metricsForClient,
  valuesFor,
} from "@/db/queries";
import type { Report } from "@/db/schema";

export async function assembleReport(report: Report): Promise<ReportViewProps | null> {
  const client = await getClient(report.clientId);
  if (!client) return null;

  const period = String(report.period);
  const comparedTo = String(report.comparedTo);

  const [agency, definitions, currentValues, previousValues, channelRows, targets, history] = await Promise.all([
    getAgencySettings(),
    metricsForClient(client.id),
    valuesFor(client.id, period),
    valuesFor(client.id, comparedTo),
    channelValuesFor(client.id, period),
    goalsFor(client.id, period),
    historyFor(client.id, "visitors"),
  ]);

  const currency = client.currencyCode;
  const rows = buildRows(definitions, previousValues, currentValues, currency);

  const channels: ChannelSlice[] = channelRows
    .map((row) => {
      const orders = row.values.orders ?? 0;
      const spend = row.values.spend ?? 0;
      return {
        label: row.channel,
        orders,
        spend,
        costPerOrder: orders === 0 ? 0 : spend / orders,
      };
    })
    .filter((c) => c.orders > 0 || c.spend > 0)
    .sort((a, b) => b.orders - a.orders);

  return {
    agency: { name: agency.name, accent: agency.accent, footerNote: agency.footerNote, logo: agency.logo },
    client: { name: client.name, trade: client.trade, currencyCode: currency },
    report: {
      period,
      periodLabel: report.periodLabel,
      comparedLabel: report.comparedLabel,
      summary: report.summary,
      observation: report.observation,
      action: report.action,
      byline: report.byline,
    },
    rows,
    goals: goalProgress(definitions, currentValues, targets, currency),
    channels,
    // The trend runs up to this report's month, never past it: an October
    // report reopened in December must not show November's figures.
    history: history.filter((p) => String(p.period) <= period).slice(-12),
    dormant: isDormant(currentValues),
  };
}

/** The figures handed to the drafter — this list and nothing else. */
export function draftableFigures(props: ReportViewProps) {
  return {
    trade: props.client.trade ?? "a small business",
    periodLabel: props.report.periodLabel,
    comparedLabel: props.report.comparedLabel,
    rows: props.rows,
    channelCosts: props.channels
      .filter((c) => c.costPerOrder > 0)
      .map((c) => ({
        label: c.label,
        costPerOrder: new Intl.NumberFormat("en-US", {
          style: "currency",
          currency: props.client.currencyCode,
        }).format(c.costPerOrder),
      })),
  };
}

/** Used when a client defines a derived metric we need outside a full assemble. */
export function derive(definition: MetricDefinition, values: Record<string, number>): number {
  return definition.formula ? resolveFormula(definition.formula, values) : (values[definition.key] ?? 0);
}
