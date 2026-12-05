/**
 * The data model.
 *
 * Two rules shape everything here:
 *
 * 1. `facts` is the one canonical shape for every number, whatever produced it.
 *    A manual entry, a Google Ads pull and a Meta pull all land in the same
 *    table with the same columns. That is what makes channels pluggable: a new
 *    provider is a new writer into `facts`, not a new schema.
 *
 * 2. Derived metrics are never stored. Cost per order is spend ÷ orders,
 *    computed at read time. Storing it means one day it disagrees with its own
 *    inputs, and nobody can tell which is wrong.
 *
 * `client_id` sits on every row that has one. Adding an `agency_id` later is
 * then a migration rather than a rewrite — one line of discipline, no cost today.
 */

import {
  pgTable,
  text,
  uuid,
  date,
  timestamp,
  numeric,
  integer,
  boolean,
  unique,
  index,
  pgEnum,
} from "drizzle-orm/pg-core";

/** Which way a rise in this metric reads to a client. */
export const directionEnum = pgEnum("direction", ["up", "down", "none"]);

/** How a value is formatted for a human. */
export const unitEnum = pgEnum("unit", ["count", "money", "ratio", "percent"]);

/** Where a number came from. `manual` is a human typing it in, and stays supported forever. */
export const providerEnum = pgEnum("provider", [
  "manual",
  "google_ads",
  "ga4",
  "search_console",
  "google_business",
  "meta_ads",
]);

export const reportStatusEnum = pgEnum("report_status", ["draft", "approved"]);

/** One row. The agency's own branding, applied to every report. */
export const agencySettings = pgTable("agency_settings", {
  id: integer("id").primaryKey().default(1),
  name: text("name").notNull().default("RTC Reports"),
  accent: text("accent").notNull().default("#0E9CF5"),
  footerNote: text("footer_note"),
  /**
   * The agency logo as a data URL. Small (capped at 200 KB on upload) and kept
   * in the row so the report, the share link and the PDF need no file storage.
   */
  logo: text("logo"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const clients = pgTable("clients", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  trade: text("trade"),
  /** ISO 4217. Held per client and never converted — see docs/PLAN.md. */
  currencyCode: text("currency_code").notNull().default("USD"),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * One connected account. A client may have several per provider — three Google
 * Ads accounts for three locations is ordinary. Totals aggregate at client
 * level, with a per-account breakdown underneath.
 */
export const adAccounts = pgTable(
  "ad_accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    provider: providerEnum("provider").notNull(),
    /** The provider's own id. Null for a manual channel. */
    externalId: text("external_id"),
    /** What this channel is called on the report: "Google Ads", "Facebook and Instagram". */
    label: text("label").notNull(),
    currencyCode: text("currency_code"),
    lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
    lastSyncError: text("last_sync_error"),
    disabledAt: timestamp("disabled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("ad_accounts_client_idx").on(t.clientId)],
);

/**
 * Encrypted OAuth refresh tokens. The only reason this application needs a
 * server at all. Never stored in plain text, never returned to the browser.
 */
export const oauthTokens = pgTable(
  "oauth_tokens",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => adAccounts.id, { onDelete: "cascade" }),
    provider: providerEnum("provider").notNull(),
    encryptedRefreshToken: text("encrypted_refresh_token").notNull(),
    scopes: text("scopes"),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("oauth_tokens_account_uq").on(t.accountId)],
);

/**
 * What a number is called, and which way is good.
 *
 * This table is the product. Every reference tool shows "Conversions" and lets
 * the client work out what that means. A row here says it is called "Orders
 * from ads", that higher is better, and that it is a count.
 *
 * `clientId` null means a default that applies to every client until one
 * overrides it.
 */
export const metricDefs = pgTable(
  "metric_defs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clientId: uuid("client_id").references(() => clients.id, { onDelete: "cascade" }),
    /** Stable machine key: visitors, orders, spend, cost_per_order. */
    key: text("key").notNull(),
    /** What the client reads. */
    label: text("label").notNull(),
    /** The line underneath: "Higher is better". */
    hint: text("hint").notNull(),
    direction: directionEnum("direction").notNull().default("up"),
    unit: unitEnum("unit").notNull().default("count"),
    /**
     * Set for derived metrics, as a simple a/b expression over other keys —
     * "spend/orders". Computed at read time. Never written to `facts`.
     */
    formula: text("formula"),
    sortOrder: integer("sort_order").notNull().default(0),
    hidden: boolean("hidden").notNull().default(false),
  },
  (t) => [unique("metric_defs_client_key_uq").on(t.clientId, t.key)],
);

/**
 * Every number, from every source, in one shape.
 *
 * One row is: for this client, in this month, on this channel, this metric was
 * this value. `accountId` is null for a client-level total entered by hand.
 */
export const facts = pgTable(
  "facts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    accountId: uuid("account_id").references(() => adAccounts.id, { onDelete: "cascade" }),
    /** First day of the month this value covers. */
    period: date("period").notNull(),
    /** Denormalised channel label, so a deleted account does not orphan history. */
    channel: text("channel"),
    metricKey: text("metric_key").notNull(),
    value: numeric("value", { precision: 18, scale: 4 }).notNull(),
    source: providerEnum("source").notNull().default("manual"),
    recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("facts_unique").on(t.clientId, t.period, t.accountId, t.metricKey),
    index("facts_client_period_idx").on(t.clientId, t.period),
  ],
);

/** A monthly target for one metric. Progress is shown on the report. */
export const goals = pgTable(
  "goals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    metricKey: text("metric_key").notNull(),
    /** Null means it applies to every month until replaced. */
    period: date("period"),
    target: numeric("target", { precision: 18, scale: 4 }).notNull(),
  },
  (t) => [unique("goals_unique").on(t.clientId, t.metricKey, t.period)],
);

/**
 * A report is the written layer over two periods of facts. The numbers live in
 * `facts` and are read fresh, so correcting a figure corrects every report that
 * shows it.
 */
export const reports = pgTable(
  "reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    period: date("period").notNull(),
    comparedTo: date("compared_to").notNull(),
    /** What the client reads: "October", "September". */
    periodLabel: text("period_label").notNull(),
    comparedLabel: text("compared_label").notNull(),
    /** The "In short" verdict. Drafted by Claude from computed figures, edited by a human. */
    summary: text("summary"),
    /** What the figures show. Drafted by Claude. Describes only. */
    observation: text("observation"),
    /** What we are doing about it. Typed by a human — Claude cannot see this. */
    action: text("action"),
    byline: text("byline"),
    status: reportStatusEnum("status").notNull().default("draft"),
    /** Unguessable path segment for the read-only view. */
    shareToken: text("share_token"),
    shareEnabled: boolean("share_enabled").notNull().default(false),
    /**
     * Optional passphrase on the share link, stored as a SHA-256 hash.
     * Without one, anyone holding the URL can open the report for as long as
     * the link stays active — fine for a report mailed to one client, not fine
     * for one forwarded on.
     */
    sharePasswordHash: text("share_password_hash"),
    /** Whether the person opening the link may print it to PDF. */
    shareAllowPdf: boolean("share_allow_pdf").notNull().default(true),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("reports_client_period_uq").on(t.clientId, t.period),
    unique("reports_share_token_uq").on(t.shareToken),
  ],
);

/**
 * One row each time a client opens a share link. Only the time: no IP, no
 * device, nothing that identifies the reader. Link-preview bots (WhatsApp
 * fetches the page to draw its preview) and the agency's own signed-in
 * visits are not recorded, or every report would look read.
 */
export const reportViews = pgTable(
  "report_views",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reportId: uuid("report_id")
      .notNull()
      .references(() => reports.id, { onDelete: "cascade" }),
    viewedAt: timestamp("viewed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("report_views_report_idx").on(t.reportId)],
);

export type Client = typeof clients.$inferSelect;
export type AdAccount = typeof adAccounts.$inferSelect;
export type MetricDef = typeof metricDefs.$inferSelect;
export type Fact = typeof facts.$inferSelect;
export type Goal = typeof goals.$inferSelect;
export type Report = typeof reports.$inferSelect;
export type AgencySettings = typeof agencySettings.$inferSelect;
