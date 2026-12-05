/**
 * The sync runner.
 *
 * Connectors return values; this writes them into `facts`. Nothing else in the
 * application knows which provider a number came from, which is the property
 * that lets a channel be added without touching the report, the schema or the
 * domain logic.
 *
 * A provider that cannot authenticate records the reason against the account
 * and moves on. One broken Meta token must not stop the Google figures landing
 * — a partial report that names its gap beats no report.
 */

import { and, eq, inArray, isNull, ne } from "drizzle-orm";
import { db } from "@/db";
import { adAccounts, facts } from "@/db/schema";
import { ga4 } from "./ga4";
import { googleAds } from "./google-ads";
import { metaAds } from "./meta";
import { NotAuthorised, type Connector } from "./types";

export const CONNECTORS: Connector[] = [googleAds, metaAds, ga4];

export function connectorFor(provider: string): Connector | undefined {
  return CONNECTORS.find((connector) => connector.provider === provider);
}

export interface SyncOutcome {
  accountId: string;
  label: string;
  written: number;
  error?: string;
}

export async function syncAccount(accountId: string, period: string): Promise<SyncOutcome> {
  const [account] = await db.select().from(adAccounts).where(eq(adAccounts.id, accountId)).limit(1);
  if (!account) return { accountId, label: "unknown", written: 0, error: "no such account" };

  const connector = connectorFor(account.provider);
  if (!connector) {
    return { accountId, label: account.label, written: 0, error: `no connector for ${account.provider}` };
  }

  try {
    const values = await connector.fetchMonth({ account, period });

    await db
      .delete(facts)
      .where(and(eq(facts.clientId, account.clientId), eq(facts.period, period), eq(facts.accountId, account.id)));

    if (connector.replacesManual?.length) {
      await db
        .delete(facts)
        .where(
          and(
            eq(facts.clientId, account.clientId),
            eq(facts.period, period),
            eq(facts.source, "manual"),
            inArray(facts.metricKey, connector.replacesManual),
          ),
        );
    }

    if (values.length > 0) {
      await db.insert(facts).values(
        values.map((value) => ({
          clientId: account.clientId,
          accountId: account.id,
          period,
          channel: connector.siteWide ? null : account.label,
          metricKey: value.metricKey,
          value: String(value.value),
          source: account.provider,
        })),
      );
    }

    await db
      .update(adAccounts)
      .set({ lastSyncedAt: new Date(), lastSyncError: null })
      .where(eq(adAccounts.id, account.id));

    return { accountId, label: account.label, written: values.length };
  } catch (error) {
    const message = error instanceof NotAuthorised ? error.message : String((error as Error).message ?? error);
    await db.update(adAccounts).set({ lastSyncError: message }).where(eq(adAccounts.id, account.id));
    return { accountId, label: account.label, written: 0, error: message };
  }
}

/** Every connected account on one client, for one month. Removed accounts are skipped. */
export async function syncClient(clientId: string, period: string): Promise<SyncOutcome[]> {
  const accounts = await db
    .select()
    .from(adAccounts)
    .where(and(eq(adAccounts.clientId, clientId), isNull(adAccounts.disabledAt), ne(adAccounts.provider, "manual")));
  const outcomes: SyncOutcome[] = [];
  for (const account of accounts) {
    outcomes.push(await syncAccount(account.id, period));
  }
  return outcomes;
}

/**
 * Every connected account on every client, for each period given. One account
 * failing is recorded against it and the rest carry on.
 */
export async function syncEverything(periods: string[]): Promise<SyncOutcome[]> {
  const accounts = await db
    .select()
    .from(adAccounts)
    .where(and(isNull(adAccounts.disabledAt), ne(adAccounts.provider, "manual")));
  const outcomes: SyncOutcome[] = [];
  for (const period of periods) {
    for (const account of accounts) {
      outcomes.push(await syncAccount(account.id, period));
    }
  }
  return outcomes;
}

export { NotAuthorised } from "./types";
