/**
 * The connector interface.
 *
 * Every provider does one job: given an account and a month, return values in
 * the canonical metric keys. The sync runner writes them into `facts`. That is
 * the whole contract — no provider gets to invent a column, a table or a
 * metric name, which is what keeps channels pluggable.
 *
 * A provider that cannot authenticate yet still implements this interface and
 * throws `NotAuthorised`. The application treats that as "this channel has no
 * data this month" and renders the report with a gap named, rather than
 * failing — which is also what happens when a token expires in production.
 */

import type { AdAccount } from "@/db/schema";

/** The canonical keys. A provider maps its own vocabulary onto these. */
export type MetricKey = "visitors" | "orders" | "spend" | "impressions" | "clicks";

export interface MetricValue {
  metricKey: MetricKey;
  value: number;
}

export interface FetchContext {
  account: AdAccount;
  /** First day of the month, ISO date. */
  period: string;
}

export interface Connector {
  provider: AdAccount["provider"];
  /** Shown on the data sources screen. */
  label: string;
  /**
   * Figures about the whole site rather than one ad channel (GA4 visitors).
   * Stored without a channel, so they never appear as a slice in the
   * orders-by-channel split.
   */
  siteWide?: boolean;
  /**
   * Hand-typed metrics this provider supersedes once a pull succeeds, so a
   * typed visitor count and a GA4 one are never added together. A failed pull
   * replaces nothing: the typed figure stays.
   */
  replacesManual?: MetricKey[];
  /** False until the API approval for this provider has been granted. */
  isConfigured(): boolean;
  fetchMonth(context: FetchContext): Promise<MetricValue[]>;
}

export class NotAuthorised extends Error {
  constructor(provider: string, detail: string) {
    super(`${provider}: ${detail}`);
    this.name = "NotAuthorised";
  }
}

/** The last day of the month a period starts, as the APIs all want a range. */
export function monthRange(period: string): { since: string; until: string } {
  const start = new Date(`${period}T00:00:00Z`);
  const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0));
  return { since: period, until: end.toISOString().slice(0, 10) };
}
