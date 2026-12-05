/**
 * "Is anything broken?"
 *
 * The report answers whether the money made money. This answers the other half
 * — and it is for the agency, not the client. The point is to notice a problem
 * before the client phones about it.
 *
 * Deliberately few rules, with thresholds that are easy to argue about and easy
 * to change. A detector that fires on every client every month gets ignored
 * within two weeks, which is worse than having none.
 *
 * No database or React imports, so it can be tested on its own.
 */

import type { GoalProgress, MetricRow } from "./metrics";

export type Severity = "watch" | "serious";

export interface Alert {
  severity: Severity;
  /** A sentence an account manager can read without decoding it. */
  message: string;
  metricKey?: string;
}

/** Below this, a move is noise. Above it, somebody should look. */
const WATCH_PCT = 15;
/** Above this, somebody should look today. */
const SERIOUS_PCT = 30;
/** A goal is only "badly missed" this far under. */
const GOAL_MISS_PCT = 75;

export interface AlertInput {
  rows: MetricRow[];
  goals?: GoalProgress[];
  /** Accounts whose last sync failed, by label. */
  brokenSources?: string[];
  /** True when the current period has no spend but the previous one did. */
  wentQuiet?: boolean;
}

export function detectAlerts(input: AlertInput): Alert[] {
  const alerts: Alert[] = [];

  // A channel that stopped reporting is the most urgent thing here: every
  // number below it is wrong, not merely worse.
  for (const source of input.brokenSources ?? []) {
    alerts.push({
      severity: "serious",
      message: `${source} is not connected, so its figures are missing from this month.`,
    });
  }

  if (input.wentQuiet) {
    alerts.push({
      severity: "serious",
      message: "Nothing was spent this month, but there was spend last month. Campaigns may be paused by accident.",
    });
  }

  // When nothing ran, every metric falls with it. Those falls are the paused
  // campaign restated, not separate problems, so the one cause is enough.
  for (const row of input.wentQuiet ? [] : input.rows) {
    if (row.verdict !== "bad") continue;
    const magnitude = Math.abs(row.changePct);
    if (magnitude < WATCH_PCT) continue;
    alerts.push({
      severity: magnitude >= SERIOUS_PCT ? "serious" : "watch",
      metricKey: row.def.key,
      message: `${row.def.label} moved the wrong way: ${row.previousText} to ${row.currentText}.`,
    });
  }

  for (const goal of input.goals ?? []) {
    if (goal.met || goal.percent >= GOAL_MISS_PCT) continue;
    alerts.push({
      severity: "watch",
      metricKey: goal.metricKey,
      message: `${goal.label} is at ${goal.actualText} against a target of ${goal.targetText}.`,
    });
  }

  // Serious first; an account manager reads the top two and stops.
  return alerts.sort((a, b) => Number(b.severity === "serious") - Number(a.severity === "serious"));
}

export function worstSeverity(alerts: Alert[]): Severity | null {
  if (alerts.some((a) => a.severity === "serious")) return "serious";
  if (alerts.length > 0) return "watch";
  return null;
}
