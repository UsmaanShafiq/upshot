/**
 * Google Analytics 4: website visitors.
 *
 * Runnable today: it needs no API approval, only a service account with
 * Viewer access on the property (docs/GA4.md). The account's external id is
 * the GA4 property id, the number under Admin > Property details.
 *
 * "Website visitors" is GA4's totalUsers for the whole month, asked for in one
 * range. Adding up daily users would count a returning visitor once per day.
 */

import { serviceAccountKey, serviceAccountToken } from "./google-service-account";
import { NotAuthorised, monthRange, type Connector, type MetricValue } from "./types";

const SCOPE = "https://www.googleapis.com/auth/analytics.readonly";

export const ga4: Connector = {
  provider: "ga4",
  label: "Google Analytics",
  siteWide: true,
  replacesManual: ["visitors"],

  isConfigured() {
    return serviceAccountKey() !== null;
  },

  async fetchMonth({ account, period }): Promise<MetricValue[]> {
    if (!this.isConfigured()) {
      throw new NotAuthorised("ga4", "the service account key has not been added yet");
    }
    const property = (account.externalId ?? "").replace(/^properties\//, "").trim();
    if (!/^\d+$/.test(property)) {
      throw new NotAuthorised("ga4", "the property id should be a number, like 312345678");
    }

    const token = await serviceAccountToken("ga4", SCOPE);
    const { since, until } = monthRange(period);
    const response = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${property}:runReport`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ dateRanges: [{ startDate: since, endDate: until }], metrics: [{ name: "totalUsers" }] }),
    });

    if (response.status === 403) {
      throw new NotAuthorised("ga4", "the service account has no access to this property yet");
    }
    if (!response.ok) {
      throw new NotAuthorised("ga4", `${response.status} ${(await response.text()).slice(0, 200)}`);
    }

    const payload = (await response.json()) as { rows?: { metricValues?: { value?: string }[] }[] };
    const users = Number(payload.rows?.[0]?.metricValues?.[0]?.value ?? 0);
    return [{ metricKey: "visitors", value: users }];
  },
};
