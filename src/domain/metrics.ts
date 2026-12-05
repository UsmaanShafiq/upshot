/**
 * The plain-language layer.
 *
 * Every other reporting tool renders "Conversions: 186, +22%" and leaves the
 * client to work out whether that is good. This module is the part that decides
 * a rise in cost per order reads as *worse* and a rise in orders reads as
 * *better*, and says so in words a bakery owner uses.
 *
 * It is deliberately free of database and React imports so it can be tested on
 * its own and reused by the PDF renderer and the summary drafter.
 */

export type Direction = "up" | "down" | "none";
export type Unit = "count" | "money" | "ratio" | "percent";
export type Verdict = "good" | "bad" | "flat";

export interface MetricDefinition {
  key: string;
  label: string;
  hint: string;
  direction: Direction;
  unit: Unit;
  /** "spend/orders" — computed at read time, never stored. */
  formula?: string | null;
  sortOrder?: number;
}

export interface MetricRow {
  def: MetricDefinition;
  previous: number;
  current: number;
  previousText: string;
  currentText: string;
  changePct: number;
  /** "+22% better", "−4%" */
  deltaText: string;
  verdict: Verdict;
  /** 0–100, for the comparison bars. */
  previousWidth: number;
  currentWidth: number;
}

/**
 * The four a small business actually asks about. A client may rename any of
 * them, change which way is good, or add its own — a dentist books
 * consultations, a plumber gets calls.
 */
export const DEFAULT_METRICS: MetricDefinition[] = [
  { key: "visitors", label: "Website visitors", hint: "Higher is better", direction: "up", unit: "count", sortOrder: 10 },
  { key: "orders", label: "Orders from ads", hint: "Higher is better", direction: "up", unit: "count", sortOrder: 20 },
  { key: "cost_per_order", label: "Cost per order", hint: "Lower is better", direction: "down", unit: "money", formula: "spend/orders", sortOrder: 30 },
  { key: "spend", label: "Money spent on ads", hint: "Less is fine when orders go up", direction: "none", unit: "money", sortOrder: 40 },
];

/** Anything below this is noise, not a change worth a verdict. */
const FLAT_THRESHOLD_PCT = 0.5;

export function formatValue(value: number, unit: Unit, currency = "USD", locale = "en-US"): string {
  if (!Number.isFinite(value)) return "—";
  switch (unit) {
    case "money":
      return new Intl.NumberFormat(locale, {
        style: "currency",
        currency,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(value);
    case "percent":
      return `${round(value, 1)}%`;
    case "ratio":
      return round(value, 2).toLocaleString(locale);
    case "count":
    default:
      return Math.round(value).toLocaleString(locale);
  }
}

/** Whole money for large totals: $2,340 rather than $2,340.00. */
export function formatMoneyWhole(value: number, currency = "USD", locale = "en-US"): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
}

export function changePercent(previous: number, current: number): number {
  if (previous === 0) return current === 0 ? 0 : 100;
  return ((current - previous) / Math.abs(previous)) * 100;
}

/**
 * The whole point. A 22% fall in cost per order is good news; a 22% fall in
 * orders is bad news. Direction decides which, and the client never has to.
 */
export function verdictFor(direction: Direction, changePct: number): Verdict {
  if (Math.abs(changePct) < FLAT_THRESHOLD_PCT) return "flat";
  if (direction === "none") return "flat";
  if (direction === "up") return changePct > 0 ? "good" : "bad";
  return changePct < 0 ? "good" : "bad";
}

export function deltaText(changePct: number, verdict: Verdict): string {
  const magnitude = Math.abs(Math.round(changePct));
  if (magnitude === 0) return "no change";
  const sign = changePct > 0 ? "+" : "−";
  const base = `${sign}${magnitude}%`;
  if (verdict === "good") return `${base} better`;
  if (verdict === "bad") return `${base} worse`;
  return base;
}

/**
 * Resolve a derived metric. Only `a/b`, `a-b`, `a+b` and `a*b` over other
 * metric keys — deliberately not an expression language. If a report needs
 * arithmetic more complicated than this, it needs a conversation, not a parser.
 */
export function resolveFormula(formula: string, values: Record<string, number>): number {
  const match = formula.match(/^\s*([a-z0-9_]+)\s*([-+*/])\s*([a-z0-9_]+)\s*$/i);
  if (!match) return Number.NaN;
  const [, leftKey, operator, rightKey] = match;
  const left = values[leftKey];
  const right = values[rightKey];
  if (left === undefined || right === undefined) return Number.NaN;
  switch (operator) {
    case "/":
      return right === 0 ? 0 : left / right;
    case "*":
      return left * right;
    case "+":
      return left + right;
    case "-":
      return left - right;
    default:
      return Number.NaN;
  }
}

function valueFor(def: MetricDefinition, values: Record<string, number>): number {
  if (def.formula) return resolveFormula(def.formula, values);
  return values[def.key] ?? 0;
}

/**
 * Build the comparison rows a report renders.
 *
 * `previousValues` and `currentValues` are plain maps of metric key to number,
 * which is what a `facts` query collapses to. Keeping it that shape means this
 * works identically for hand-typed numbers and API-pulled ones.
 */
export function buildRows(
  definitions: MetricDefinition[],
  previousValues: Record<string, number>,
  currentValues: Record<string, number>,
  currency = "USD",
): MetricRow[] {
  return [...definitions]
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
    .map((def) => {
      const previous = valueFor(def, previousValues);
      const current = valueFor(def, currentValues);
      const pct = changePercent(previous, current);
      const verdict = verdictFor(def.direction, pct);
      const largest = Math.max(Math.abs(previous), Math.abs(current)) || 1;
      const format = (v: number) =>
        def.unit === "money" && Math.abs(v) >= 1000
          ? formatMoneyWhole(v, currency)
          : formatValue(v, def.unit, currency);
      return {
        def,
        previous,
        current,
        previousText: format(previous),
        currentText: format(current),
        changePct: pct,
        deltaText: deltaText(pct, verdict),
        verdict,
        previousWidth: Math.max(6, (Math.abs(previous) / largest) * 88),
        currentWidth: Math.max(6, (Math.abs(current) / largest) * 88),
      };
    });
}

/** A period with no spend gets a status card, never an AI narrative about zeros. */
export function isDormant(currentValues: Record<string, number>): boolean {
  return (currentValues.spend ?? 0) === 0;
}

export interface GoalProgress {
  metricKey: string;
  label: string;
  target: number;
  actual: number;
  /** Capped at 150 so a wild overshoot does not break the bar. */
  percent: number;
  met: boolean;
  targetText: string;
  actualText: string;
}

export function goalProgress(
  definitions: MetricDefinition[],
  currentValues: Record<string, number>,
  targets: Record<string, number>,
  currency = "USD",
): GoalProgress[] {
  return definitions
    .filter((def) => targets[def.key] !== undefined)
    .map((def) => {
      const target = targets[def.key];
      const actual = valueFor(def, currentValues);
      const ratio = target === 0 ? 0 : actual / target;
      // For a lower-is-better metric, being under target is the win.
      const met = def.direction === "down" ? actual <= target : actual >= target;
      return {
        metricKey: def.key,
        label: def.label,
        target,
        actual,
        percent: Math.min(150, Math.round(ratio * 100)),
        met,
        targetText: formatValue(target, def.unit, currency),
        actualText: formatValue(actual, def.unit, currency),
      };
    });
}

function round(value: number, places: number): number {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
}
