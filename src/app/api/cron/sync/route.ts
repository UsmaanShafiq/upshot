/**
 * Nightly figure pull.
 *
 * Vercel Cron calls this once a night (vercel.json) with
 * `Authorization: Bearer $CRON_SECRET`. It pulls last month and this month
 * for every connected account, so a report's figures are fresh when someone
 * opens it, and last month keeps settling as late conversions arrive.
 *
 * It only fetches numbers. Nothing is approved or sent: a report still goes
 * out only after a person checks it (docs/PLAN.md, Sign-off).
 */

import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { syncEverything } from "@/connectors";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorised(header: string | null): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || !header) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(header);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export async function GET(request: Request) {
  if (!process.env.CRON_SECRET) {
    return NextResponse.json({ error: "CRON_SECRET is not set" }, { status: 503 });
  }
  if (!authorised(request.headers.get("authorization"))) {
    return NextResponse.json({ error: "not allowed" }, { status: 401 });
  }

  const now = new Date();
  const thisMonth = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}-01`;
  const last = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)).toISOString().slice(0, 10);

  const outcomes = await syncEverything([last, thisMonth]);
  return NextResponse.json({
    periods: [last, thisMonth],
    accounts: outcomes.length,
    failed: outcomes.filter((o) => o.error).map((o) => ({ label: o.label, error: o.error })),
  });
}
