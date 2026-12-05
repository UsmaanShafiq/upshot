/**
 * Reads the CSV a person downloads from Google Ads or Meta Ads Manager and
 * returns one month's orders and spend for one channel.
 *
 * This is the bridge until the API connectors are approved: export the
 * campaign report for the month, upload it, done. No DB, no React.
 *
 * What the exports actually look like:
 * - Google Ads puts a title line and a date-range line above the header, and
 *   "Total: ..." rows at the bottom that repeat the sum. Older exports are
 *   UTF-16 with tabs.
 * - Meta's header names the currency: "Amount spent (USD)". Its "Results"
 *   column mixes whatever each campaign optimises for, so a "Purchases"
 *   column is preferred when the export has one.
 */

export type CsvFigures = {
  orders: number;
  spend: number;
  rows: number;
  ordersColumn: string;
  spendColumn: string;
  /** Currency named in the spend header, e.g. "USD", when there is one. */
  currency: string | null;
};

export class CsvProblem extends Error {}

/** Most specific first: a real purchase count beats a mixed "Results". */
const ORDER_COLUMNS = ["purchases", "conversions", "orders", "leads", "results"];
const SPEND_COLUMNS = ["cost", "amount spent", "spend"];

function decode(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes.subarray(2));
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes.subarray(2));
  const text = new TextDecoder("utf-8").decode(bytes);
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

/** RFC 4180: quoted fields, doubled quotes, newlines inside quotes. */
function parse(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === delimiter) {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.map((r) => r.map((f) => f.trim())).filter((r) => r.some((f) => f !== ""));
}

function normal(header: string): string {
  return header.toLowerCase().replace(/\(.*?\)/g, "").replace(/\s+/g, " ").trim();
}

/** "Cost / conv.", "Cost per result", "Avg. cost" are rates, not totals. */
function isRate(header: string): boolean {
  return /\/|\bper\b|avg|rate|value|%/.test(header.toLowerCase());
}

function findColumn(headers: string[], names: string[]): number {
  for (const name of names) {
    const i = headers.findIndex((h) => normal(h) === name && !isRate(h));
    if (i >= 0) return i;
  }
  return -1;
}

function amount(raw: string | undefined): number {
  if (!raw || raw === "--" || raw === "-") return 0;
  const n = Number.parseFloat(raw.replace(/[^0-9.\-]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

export function readAdsCsv(bytes: Uint8Array): CsvFigures {
  const text = decode(bytes);
  const firstLines = text.split(/\r?\n/, 10).join("\n");
  const delimiter = (firstLines.match(/\t/g)?.length ?? 0) > (firstLines.match(/,/g)?.length ?? 0) ? "\t" : ",";
  const table = parse(text, delimiter);

  const headerAt = table.slice(0, 15).findIndex(
    (r) => findColumn(r, ORDER_COLUMNS) >= 0 && findColumn(r, SPEND_COLUMNS) >= 0,
  );
  if (headerAt < 0) {
    throw new CsvProblem(
      "Could not find an orders column (Conversions, Purchases or Results) and a cost column (Cost or Amount spent) in this file.",
    );
  }

  const headers = table[headerAt];
  const ordersAt = findColumn(headers, ORDER_COLUMNS);
  const spendAt = findColumn(headers, SPEND_COLUMNS);
  const currency = headers[spendAt].match(/\(([A-Z]{3})\)/)?.[1] ?? null;

  let orders = 0;
  let spend = 0;
  let rows = 0;
  for (const row of table.slice(headerAt + 1)) {
    if (row.some((cell) => /^total\b/i.test(cell))) continue;
    if (row.length < Math.max(ordersAt, spendAt) + 1) continue;
    orders += amount(row[ordersAt]);
    spend += amount(row[spendAt]);
    rows += 1;
  }
  if (rows === 0) throw new CsvProblem("The file has a header but no campaign rows.");

  return {
    // Google's data-driven attribution gives fractional conversions; a client reads whole orders.
    orders: Math.round(orders),
    spend: Math.round(spend * 100) / 100,
    rows,
    ordersColumn: headers[ordersAt],
    spendColumn: headers[spendAt],
    currency,
  };
}
