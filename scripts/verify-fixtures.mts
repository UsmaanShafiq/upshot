/**
 * Phase one of verification: write the fixtures, and exercise the paths that
 * need database access.
 *
 * Must run with the dev server STOPPED, and it opens exactly one connection —
 * the application's own. PGlite is a single-process, single-instance database:
 * two instances on the same ./.pglite directory, even inside one process, will
 * deadlock, and two processes will corrupt it. That is a property of the
 * zero-setup fallback. With DATABASE_URL set against real Postgres none of it
 * applies, and this script can run alongside the server.
 *
 *   npx tsx scripts/verify-fixtures.mts   # server down
 *   npm run dev                           # then start it
 *   REPORT_ID=<printed above> npx tsx scripts/verify.mts
 */

import { sql } from "drizzle-orm";
import { db } from "../src/db/index";
import { syncClient } from "../src/connectors/index";
import { hashPassphrase } from "../src/server/share";

export const CLIENT = "22222222-2222-4222-8222-222222222222";

// One statement per call: a parameterised query cannot carry several.
for (const table of ["facts", "reports", "goals", "metric_defs", "ad_accounts"]) {
  await db.execute(sql.raw(`delete from ${table} where client_id = '${CLIENT}'`));
}
await db.execute(sql`delete from clients where id = ${CLIENT}`);

await db.execute(sql`
  insert into clients (id, name, trade, currency_code)
  values (${CLIENT}, 'Hillside Dental', 'Dental · Delray Beach', 'USD')
`);

await db.execute(sql`
  insert into ad_accounts (client_id, provider, external_id, label)
  values (${CLIENT}, 'google_ads', '472-889-1043', 'Google Ads'),
         (${CLIENT}, 'meta_ads', '118-442-9077', 'Facebook and Instagram')
`);

await db.execute(sql`
  insert into facts (client_id, period, channel, metric_key, value, source) values
    (${CLIENT},'2026-09-01',null,'visitors',8400,'manual'),
    (${CLIENT},'2026-09-01','Google Ads','orders',40,'manual'),
    (${CLIENT},'2026-09-01','Google Ads','spend',1200,'manual'),
    (${CLIENT},'2026-09-01','Facebook and Instagram','orders',24,'manual'),
    (${CLIENT},'2026-09-01','Facebook and Instagram','spend',840,'manual'),
    (${CLIENT},'2026-10-01',null,'visitors',8140,'manual'),
    (${CLIENT},'2026-10-01','Google Ads','orders',44,'manual'),
    (${CLIENT},'2026-10-01','Google Ads','spend',1100,'manual'),
    (${CLIENT},'2026-10-01','Facebook and Instagram','orders',20,'manual'),
    (${CLIENT},'2026-10-01','Facebook and Instagram','spend',718,'manual')
`);

await db.execute(sql`
  insert into reports (client_id, period, compared_to, period_label, compared_label, status, share_token, share_enabled)
  values (${CLIENT},'2026-10-01','2026-09-01','October','September','draft','verify-token-xyz',true)
`);

// A dentist books consultations. This must override the built-in default for
// this client and no other.
await db.execute(sql`
  insert into metric_defs (client_id, key, label, hint, direction, unit, sort_order)
  values (${CLIENT}, 'orders', 'Booked consultations', 'Higher is better', 'up', 'count', 20)
`);

await db.execute(sql`insert into goals (client_id, metric_key, target) values (${CLIENT},'orders',80)`);

// A second shared report, this one behind a passphrase, so the gate is covered.
const hash = await hashPassphrase("open-sesame");
await db.execute(sql`
  insert into reports (client_id, period, compared_to, period_label, compared_label, status,
                       share_token, share_enabled, share_password_hash, share_allow_pdf)
  values (${CLIENT},'2026-09-01','2026-08-01','September','August','draft',
          'verify-locked-abc', true, ${hash}, false)
`);

// October specifically — there are two reports for this client now.
const report = await db.execute<{ id: string }>(
  sql`select id from reports where client_id = ${CLIENT} and period = '2026-10-01'`,
);
const reportId = (report.rows ?? report)[0].id;
console.log("fixtures written");
console.log("REPORT_ID=" + reportId);

// The connector path, against providers that are not approved yet.
const outcomes = await syncClient(CLIENT, "2026-10-01");
console.log("SYNC=" + JSON.stringify(outcomes));

const errors = await db.execute<{ label: string; last_sync_error: string | null }>(
  sql`select label, last_sync_error from ad_accounts where client_id = ${CLIENT} order by label`,
);
console.log("ACCOUNT_ERRORS=" + JSON.stringify(errors.rows ?? errors));

const survived = await db.execute<{ n: string }>(
  sql`select count(*)::text as n from facts where client_id = ${CLIENT} and period = '2026-10-01'`,
);
console.log("FACTS_AFTER_SYNC=" + (survived.rows ?? survived)[0].n);

process.exit(0);
