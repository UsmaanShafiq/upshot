/**
 * Facebook and Instagram.
 *
 * Status: written, not yet runnable. App review for `ads_read` is required when
 * reading ad accounts owned by other businesses — which is every agency case —
 * and business verification gates it. Worth checking first whether the client
 * accounts are already partner-shared into RTC's Business Manager, which may
 * remove the need entirely. See docs/PLAN.md.
 */

import { NotAuthorised, monthRange, type Connector, type MetricValue } from "./types";

const API_VERSION = "v21.0";

export const metaAds: Connector = {
  provider: "meta_ads",
  label: "Facebook and Instagram",

  isConfigured() {
    return Boolean(process.env.META_APP_ID && process.env.META_APP_SECRET);
  },

  async fetchMonth({ account, period }): Promise<MetricValue[]> {
    if (!this.isConfigured()) {
      throw new NotAuthorised("meta_ads", "app review for ads_read has not been granted yet");
    }
    if (!account.externalId) {
      throw new NotAuthorised("meta_ads", "no ad account id on this account");
    }

    const accessToken = await accessTokenFor(account.id);
    const { since, until } = monthRange(period);

    const url = new URL(`https://graph.facebook.com/${API_VERSION}/act_${account.externalId}/insights`);
    url.searchParams.set("fields", "spend,actions,impressions,clicks");
    url.searchParams.set("time_range", JSON.stringify({ since, until }));
    url.searchParams.set("level", "account");
    url.searchParams.set("access_token", accessToken);

    const response = await fetch(url);
    if (!response.ok) {
      throw new NotAuthorised("meta_ads", `${response.status} ${await response.text()}`);
    }

    const payload = (await response.json()) as {
      data?: { spend?: string; impressions?: string; clicks?: string; actions?: { action_type: string; value: string }[] }[];
    };
    const row = payload.data?.[0];
    if (!row) return [];

    /**
     * Meta reports every action type in one array — link clicks, page likes,
     * video views, purchases. Only the purchase-shaped ones are orders. Summing
     * the array wholesale is how a report ends up claiming a bakery took 4,000
     * orders in a month.
     */
    const ORDER_ACTIONS = new Set([
      "purchase",
      "omni_purchase",
      "offsite_conversion.fb_pixel_purchase",
      "onsite_web_purchase",
    ]);
    const orders = (row.actions ?? [])
      .filter((action) => ORDER_ACTIONS.has(action.action_type))
      .reduce((sum, action) => sum + Number(action.value ?? 0), 0);

    return [
      { metricKey: "orders", value: orders },
      { metricKey: "spend", value: Number(row.spend ?? 0) },
      { metricKey: "impressions", value: Number(row.impressions ?? 0) },
      { metricKey: "clicks", value: Number(row.clicks ?? 0) },
    ];
  },
};

async function accessTokenFor(accountId: string): Promise<string> {
  throw new NotAuthorised("meta_ads", `no stored credentials for account ${accountId}`);
}
