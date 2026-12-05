/**
 * Create the schema and, optionally, load a worked example.
 *
 *   npx tsx scripts/setup-db.ts          schema only
 *   npx tsx scripts/setup-db.ts --seed   schema plus one client with three months
 *
 * Runs against DATABASE_URL when set, otherwise the embedded PGlite database.
 */

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { Pool } from "pg";

const MIGRATIONS = join(process.cwd(), "drizzle");

type Runner = (sql: string) => Promise<unknown>;

async function run(exec: Runner) {
  const files = readdirSync(MIGRATIONS)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  for (const file of files) {
    const body = readFileSync(join(MIGRATIONS, file), "utf8");
    // drizzle-kit separates statements with this marker.
    const statements = body
      .split("--> statement-breakpoint")
      .map((s) => s.trim())
      .filter(Boolean);
    for (const statement of statements) {
      try {
        await exec(statement);
      } catch (error) {
        const message = String((error as Error).message ?? error);
        if (/already exists/i.test(message)) continue;
        throw error;
      }
    }
    console.log(`applied ${file}`);
  }
}

/**
 * Joe's Bakery: twelve months of visitors, four of ads, internally consistent
 * (channel totals reconcile). The October report carries sample words so the
 * design can be reviewed; they are what a person would type, not a draft.
 */
const SEED = `
insert into agency_settings (id, name, accent)
values (1, 'RTC Reports', '#009EFF')
on conflict (id) do nothing;

insert into clients (id, name, trade, currency_code)
values ('11111111-1111-4111-8111-111111111111', 'Joe''s Bakery', 'Bakery · Boca Raton', 'USD')
on conflict do nothing;

insert into facts (client_id, period, channel, metric_key, value, source) values
  ('11111111-1111-4111-8111-111111111111','2025-11-01',null,'visitors',7200,'manual'),
  ('11111111-1111-4111-8111-111111111111','2025-12-01',null,'visitors',7600,'manual'),
  ('11111111-1111-4111-8111-111111111111','2026-01-01',null,'visitors',6900,'manual'),
  ('11111111-1111-4111-8111-111111111111','2026-02-01',null,'visitors',7800,'manual'),
  ('11111111-1111-4111-8111-111111111111','2026-03-01',null,'visitors',8400,'manual'),
  ('11111111-1111-4111-8111-111111111111','2026-04-01',null,'visitors',8900,'manual'),
  ('11111111-1111-4111-8111-111111111111','2026-05-01',null,'visitors',9300,'manual'),
  ('11111111-1111-4111-8111-111111111111','2026-06-01',null,'visitors',9100,'manual'),
  ('11111111-1111-4111-8111-111111111111','2026-07-01',null,'visitors',9800,'manual'),
  ('11111111-1111-4111-8111-111111111111','2026-07-01','Google Ads','orders',95,'manual'),
  ('11111111-1111-4111-8111-111111111111','2026-07-01','Google Ads','spend',1360,'manual'),
  ('11111111-1111-4111-8111-111111111111','2026-08-01',null,'visitors',10200,'manual'),
  ('11111111-1111-4111-8111-111111111111','2026-08-01','Google Ads','orders',100,'manual'),
  ('11111111-1111-4111-8111-111111111111','2026-08-01','Google Ads','spend',1430,'manual'),
  ('11111111-1111-4111-8111-111111111111','2026-08-01','Facebook and Instagram','orders',42,'manual'),
  ('11111111-1111-4111-8111-111111111111','2026-08-01','Facebook and Instagram','spend',960,'manual'),
  ('11111111-1111-4111-8111-111111111111','2026-09-01',null,'visitors',10576,'manual'),
  ('11111111-1111-4111-8111-111111111111','2026-09-01','Google Ads','orders',110,'manual'),
  ('11111111-1111-4111-8111-111111111111','2026-09-01','Google Ads','spend',1520,'manual'),
  ('11111111-1111-4111-8111-111111111111','2026-09-01','Facebook and Instagram','orders',42,'manual'),
  ('11111111-1111-4111-8111-111111111111','2026-09-01','Facebook and Instagram','spend',917,'manual'),
  ('11111111-1111-4111-8111-111111111111','2026-10-01',null,'visitors',12480,'manual'),
  ('11111111-1111-4111-8111-111111111111','2026-10-01','Google Ads','orders',138,'manual'),
  ('11111111-1111-4111-8111-111111111111','2026-10-01','Google Ads','spend',1420,'manual'),
  ('11111111-1111-4111-8111-111111111111','2026-10-01','Facebook and Instagram','orders',48,'manual'),
  ('11111111-1111-4111-8111-111111111111','2026-10-01','Facebook and Instagram','spend',920,'manual')
on conflict do nothing;

insert into reports (client_id, period, compared_to, period_label, compared_label, status) values
  ('11111111-1111-4111-8111-111111111111','2026-08-01','2026-07-01','August','July','draft'),
  ('11111111-1111-4111-8111-111111111111','2026-09-01','2026-08-01','September','August','draft'),
  ('11111111-1111-4111-8111-111111111111','2026-10-01','2026-09-01','October','September','draft')
on conflict do nothing;

update reports set
  summary = 'October beat September on 3 of 4 numbers, and the 4th (spending) went down, which is also good. Each order got 22% cheaper.',
  observation = 'Google brought in 74% of orders on 61% of the spend.',
  action = 'Move $300 from Facebook to Google search.',
  byline = 'Written with AI, checked by Sara'
where client_id = '11111111-1111-4111-8111-111111111111' and period = '2026-10-01' and summary is null;

insert into goals (client_id, metric_key, target) values
  ('11111111-1111-4111-8111-111111111111','orders',175)
on conflict do nothing;
`;

async function main() {
  const seed = process.argv.includes("--seed");

  if (process.env.DATABASE_URL) {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    await run((sql) => pool.query(sql));
    if (seed) await pool.query(SEED);
    await pool.end();
    console.log(seed ? "schema created, example loaded (Postgres)" : "schema created (Postgres)");
    return;
  }

  const pglite = new PGlite(process.env.PGLITE_PATH ?? "./.pglite");
  await run((sql) => pglite.exec(sql));
  if (seed) await pglite.exec(SEED);
  await pglite.close();
  console.log(seed ? "schema created, example loaded (embedded)" : "schema created (embedded)");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
