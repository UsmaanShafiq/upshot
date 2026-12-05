import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { PGlite } from "@electric-sql/pglite";
import { Pool } from "pg";
import * as schema from "./schema";

/**
 * Two drivers, one interface.
 *
 * With DATABASE_URL set, this is ordinary Postgres. Without it, the app falls
 * back to PGlite — real Postgres compiled to WebAssembly, stored in ./.pglite —
 * so `npm run dev` works on a fresh clone with no database to provision and no
 * signup. The schema, the queries and the SQL are identical either way, which
 * is the point: the fallback is not a mock.
 *
 * Production always sets DATABASE_URL.
 */

type Database = ReturnType<typeof drizzlePg<typeof schema>> | ReturnType<typeof drizzlePglite<typeof schema>>;

declare global {
  // eslint-disable-next-line no-var
  var __upshotDb: Database | undefined;
  // eslint-disable-next-line no-var
  var __upshotPool: Pool | undefined;
  // eslint-disable-next-line no-var
  var __upshotPglite: PGlite | undefined;
}

export const usingEmbeddedDatabase = !process.env.DATABASE_URL;

function connect(): Database {
  if (global.__upshotDb) return global.__upshotDb;

  if (process.env.DATABASE_URL) {
    // Reused across hot reloads, or every save leaks a pool.
    global.__upshotPool ??= new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
    global.__upshotDb = drizzlePg(global.__upshotPool, { schema });
  } else {
    global.__upshotPglite ??= new PGlite(process.env.PGLITE_PATH ?? "./.pglite");
    global.__upshotDb = drizzlePglite(global.__upshotPglite, { schema });
  }
  return global.__upshotDb;
}

/**
 * Lazy on purpose: importing this module must not open a connection or throw,
 * or `next build` fails on any machine without a database — which is every CI
 * machine and most first clones.
 */
export const db = new Proxy({} as Database, {
  get(_target, property, receiver) {
    return Reflect.get(connect() as object, property, receiver);
  },
});

export { schema };
