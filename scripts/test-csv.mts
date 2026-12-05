/**
 * The CSV reader against exports shaped like the real ones.
 * Run: npm run test:csv
 */
import assert from "node:assert/strict";
import { CsvProblem, readAdsCsv } from "../src/domain/csv";

const enc = (s: string) => new TextEncoder().encode(s);
function utf16(s: string) {
  const out = new Uint8Array(2 + s.length * 2);
  out[0] = 0xff; out[1] = 0xfe;
  for (let i = 0; i < s.length; i += 1) { out[2 + i * 2] = s.charCodeAt(i) & 0xff; out[3 + i * 2] = s.charCodeAt(i) >> 8; }
  return out;
}

// Google Ads: title, date range, header, campaigns, totals that must not double.
const google = `Campaign report
"October 1, 2026 - October 31, 2026"
Campaign,Campaign status,Currency code,Clicks,Impr.,Cost,Conversions,Cost / conv.
Bakery - Search,Enabled,USD,"1,204","18,330","1,120.40",48.50,23.10
"Cakes, custom",Enabled,USD,402,9120,330.00,15.5,21.29
Brand,Paused,USD,0,0,0.00,--,--
Total: Account,,,"1,606","27,450","1,450.40",64.00,22.66
Total: Campaigns,,,"1,606","27,450","1,450.40",64.00,22.66
`;
let r = readAdsCsv(enc("﻿" + google));
assert.equal(r.orders, 64); assert.equal(r.spend, 1450.4); assert.equal(r.rows, 3);
assert.equal(r.spendColumn, "Cost"); assert.equal(r.ordersColumn, "Conversions");
console.log("ok  Google Ads CSV: 64 orders, 1450.40 spend, totals skipped, rate column ignored");

const googleTabs = [
  "Campaign report", "October 1, 2026 - October 31, 2026",
  "Campaign\tCost\tConversions", "Bakery - Search\t1,120.40\t48.5", "Cakes\t330.00\t15.5", "Total: Account\t1,450.40\t64",
].join("\r\n");
r = readAdsCsv(utf16(googleTabs));
assert.equal(r.orders, 64); assert.equal(r.spend, 1450.4); assert.equal(r.rows, 2);
console.log("ok  Google Ads UTF-16 tab export: same figures");

// Meta: currency in header, Purchases preferred over mixed Results.
const meta = `Campaign name,Reporting starts,Reporting ends,Results,Result indicator,Purchases,Amount spent (USD),Cost per result
Retarget,2026-10-01,2026-10-31,21,actions:offsite_conversion.fb_pixel_purchase,21,410.25,19.54
Awareness,2026-10-01,2026-10-31,3900,reach,,279.75,0.07
`;
r = readAdsCsv(enc(meta));
assert.equal(r.orders, 21); assert.equal(r.spend, 690); assert.equal(r.currency, "USD");
console.log("ok  Meta CSV: Purchases used (21), not Results (3921); currency USD read");

assert.throws(() => readAdsCsv(enc("Name,Clicks\nA,3\n")), CsvProblem);
console.log("ok  a file without orders and cost columns is refused with a message");
