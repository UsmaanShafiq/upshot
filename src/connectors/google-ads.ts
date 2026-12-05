/**
 * Google Ads.
 *
 * Status: written, not yet runnable. Needs Basic access on the Google Cloud
 * project. Developer tokens were sunset on 9 September 2026 — access level is
 * now per Cloud project, applied for on the Google Ads API Overview page in the
 * Cloud Console, with brand verification as a prerequisite. See docs/PLAN.md.
 *
 * Nothing here needs rewriting when that lands: fill in the environment
 * variables and `isConfigured()` starts returning true.
 */

import { NotAuthorised, monthRange, type Connector, type MetricValue } from "./types";

const API_VERSION = "v21";

/** Marketing data lives behind GAQL, which is SQL-shaped but not SQL. */
function query(since: string, until: string): string {
  return `
    SELECT metrics.conversions, metrics.cost_micros, metrics.impressions, metrics.clicks
    FROM customer
    WHERE segments.date BETWEEN '${since}' AND '${until}'
  `.trim();
}

export const googleAds: Connector = {
  provider: "google_ads",
  label: "Google Ads",

  isConfigured() {
    return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
  },

  async fetchMonth({ account, period }): Promise<MetricValue[]> {
    if (!this.isConfigured()) {
      throw new NotAuthorised("google_ads", "Basic access has not been granted yet");
    }
    if (!account.externalId) {
      throw new NotAuthorised("google_ads", "no customer id on this account");
    }

    const accessToken = await accessTokenFor(account.id);
    const { since, until } = monthRange(period);

    const response = await fetch(
      `https://googleads.googleapis.com/${API_VERSION}/customers/${account.externalId}/googleAds:search`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "login-customer-id": process.env.GOOGLE_ADS_LOGIN_CUSTOMER_ID ?? "",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ query: query(since, until) }),
      },
    );

    if (!response.ok) {
      throw new NotAuthorised("google_ads", `${response.status} ${await response.text()}`);
    }

    const payload = (await response.json()) as {
      results?: { metrics?: { conversions?: number; costMicros?: string; impressions?: string; clicks?: string } }[];
    };

    const totals = { orders: 0, spend: 0, impressions: 0, clicks: 0 };
    for (const row of payload.results ?? []) {
      totals.orders += Number(row.metrics?.conversions ?? 0);
      // Google reports cost in micros. Six zeros is a classic source of
      // reports that are a million times wrong.
      totals.spend += Number(row.metrics?.costMicros ?? 0) / 1_000_000;
      totals.impressions += Number(row.metrics?.impressions ?? 0);
      totals.clicks += Number(row.metrics?.clicks ?? 0);
    }

    return [
      { metricKey: "orders", value: totals.orders },
      { metricKey: "spend", value: totals.spend },
      { metricKey: "impressions", value: totals.impressions },
      { metricKey: "clicks", value: totals.clicks },
    ];
  },
};

/**
 * Exchanging the stored refresh token for an access token.
 *
 * Deliberately unimplemented: it decrypts a client's credentials, and writing
 * it before there is a token to decrypt means writing it untested. It lands in
 * the same commit as the first successful authorisation.
 */
async function accessTokenFor(accountId: string): Promise<string> {
  throw new NotAuthorised("google_ads", `no stored credentials for account ${accountId}`);
}
