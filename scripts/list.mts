/**
 * Print what is in the database, with ids — useful when you need a report URL
 * and have not got the app open.
 *
 *   npx tsx scripts/list.mts
 */

import { PGlite } from "@electric-sql/pglite";
import { Pool } from "pg";

type Row = Record<string, unknown>;

async function query(sql: string): Promise<Row[]> {
  if (process.env.DATABASE_URL) {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    const result = await pool.query(sql);
    await pool.end();
    return result.rows;
  }
  const pglite = new PGlite(process.env.PGLITE_PATH ?? "./.pglite");
  const result = await pglite.query<Row>(sql);
  await pglite.close();
  return result.rows;
}

const rows = await query(`
  select c.name as client, c.id as client_id, r.id as report_id,
         r.period_label, r.status, r.share_enabled
  from clients c
  left join reports r on r.client_id = c.id
  order by c.name, r.period desc
`);

for (const row of rows) {
  console.log(
    [
      String(row.client).padEnd(18),
      row.period_label ?? "(no reports)",
      row.status ?? "",
      row.share_enabled ? "link live" : "",
      row.report_id ? `/reports/${row.report_id}` : `/clients/${row.client_id}`,
    ].join("  "),
  );
}
