# upshot — working notes for Claude

Read this before changing anything. It exists so a fresh session does not undo
decisions that were made deliberately.

## What this is

A 60-second executive check-in for a small business owner: **did my money make
money, and is anything broken?** One page a month, in plain English, so a client
does not have to decode charts.

Internal to RTC Digital Solutions. Five clients. There will never be a second
agency on it.

## Who maintains it, and what that forces

The RTC Digital Solutions owner, with Claude's help, alone. Nobody at RTC writes full-stack TypeScript
daily. Budget is $0–20/month.

So: no dependency that breaks on its own schedule, no service that needs a
custom Docker image, no abstraction that needs explaining twice. When a choice
is between clever and boring, pick boring. A heavier Next.js + Postgres +
Playwright + OAuth spec was written and deliberately withdrawn for this reason.

## Running and checking

```bash
npm install
npm run db:seed          # schema + a worked example
npm run dev

npm run verify:fixtures  # with the server STOPPED
npm run dev
REPORT_ID=<printed> npm run verify
```

39 checks, asserted against rendered HTML and a real Chrome-printed PDF — not
against the functions behind them. **Run them after any change to the domain
layer, the report, or the share routes.**

`npm run db:list` prints every client and report with its URL.

## Rules that must not be broken

These are the product, not preferences. Changing one needs a conversation.

1. **`facts` is the one shape for every number.** Manual entry, Google Ads and
   Meta all write the same columns. A new provider is a new writer into `facts`,
   never a new table or a new metric name.
2. **Derived metrics are never stored.** Cost per order is `spend ÷ orders`,
   computed at read time. Stored, it eventually disagrees with its own inputs
   and nobody can tell which is wrong.
3. **Claude gets computed figures and nothing else.** Metric names, both
   periods' values, percentage changes, direction. No raw rows, no account ids,
   no client data. It cannot then cite a number that is not on the report.
4. **Claude never writes the "what we are doing about it" line.** It cannot see
   that the ad copy was rewritten last week. A human types that one.
5. **Alerts are agency-only.** A client reading "campaigns may be paused by
   accident" on their own report is a phone call nobody wanted. Three checks
   enforce this.
6. **No currency conversion, ever.** Each client displays in its ad account's
   own currency. No cross-client totals.
7. **The report stays one page with four numbers.** Every competitor is a dense
   widget grid, and that is the thing clients glance at and ignore. Density on
   the agency side is fine; the client-facing report is not the place.

## Not being built, on purpose

Say so rather than helpfully adding them:

- Scheduled auto-sending. Reports are triggered by hand. (A nightly *figure
  pull* exists — `src/app/api/cron/sync/route.ts`, guarded by `CRON_SECRET` —
  but it only fetches numbers; nothing is approved or sent by it.)
- Client-facing OAuth onboarding. Accounts are connected by the RTC owner.
- Multi-user roles, permissions, a client login portal.
- Drill-down from a metric into campaigns or ad groups. The report is a verdict,
  not a dashboard — the moment a client can drill in, it becomes one.
- Multi-tenancy. `client_id` is on every row so an `agency_id` would be a
  migration rather than a rewrite, but do not add one speculatively.

## What is blocked, and by what

The Google Ads and Meta connectors are written against the real endpoints, with
the traps handled — Google reports cost in micros, and Meta returns every action
type in one array, so summing it wholesale claims a bakery took 4,000 orders.

Neither can run. Google Ads needs Basic access on the Cloud project (developer
tokens were sunset on 9 September 2026; access is now per project, applied for
in the Cloud Console with brand verification first). Meta needs app review for
`ads_read`, gated on business verification.

**Neither application has been submitted.** This is the critical path and it is
not a code problem. Do not build around it.

**Google Analytics (GA4) is not blocked.** It uses a service account
(`src/connectors/google-service-account.ts`), which needs no Google approval:
the key goes in `GOOGLE_SERVICE_ACCOUNT_JSON` and the account's email is added
as Viewer on each property. Setup in `docs/GA4.md`; `npm run test:ga4` runs it
against a fake Google. A successful pull replaces typed visitors; a failed one
replaces nothing. Search Console is left out on purpose: it is not one of the
four numbers.

## Design

The client report follows the approved **S8 "this month vs last month"** design.
Tokens live in `src/app/globals.css`; do not invent new colours.

- Logo colours: navy `#033479` only on the primary button and the idea
  headline; sky blue `#009EFF` for the current period; medium blue `#0068C6`
  for chart lines and small labels.
- **Google is always sky blue, Facebook / Instagram always soft orange
  `#F4B266`**, in every chart. Problems are orange, never red.
- Headings Almarai 800, body Inter. Numbers use tabular figures (`.num`).
- Every number shows what it is compared with and whether higher or lower is
  better.
- Cards: 20px radius; the two chart cards use the navy-tinted `--shadow`,
  which is dropped in print because Chrome turns shadows into images.
- UI passes follow the unslop skill by Damir Sokolovsky (@heydamir,
  https://github.com/heydamir/unslop, CC BY 4.0): no gradients, glows, emoji,
  uppercase tracked labels or exclamation marks. Where unslop and S8 disagree
  (S8 uses 800-weight Almarai headings), the approved S8 wins.

## Traps already hit

- **PGlite is single-process and single-instance.** A script writing to
  `./.pglite` while the dev server runs will not share state and can corrupt the
  directory — delete it and re-seed. Stop the server before running any script
  that writes. Irrelevant once `DATABASE_URL` points at real Postgres.
- **Chrome stamps the date and page URL into print margins** unless `@page`
  margin is zero. Without that fix a client's PDF carries `http://localhost`.
- **React splits adjacent expressions with `<!-- -->`**, so HTML assertions must
  strip those before matching.

## Layout

```
src/
  db/schema.ts       the data model, commented with why
  db/queries.ts      reads, collapsed into plain shapes
  domain/metrics.ts  the plain-language layer — no DB, no React, testable alone
  domain/alerts.ts   "is anything broken", agency-only
  domain/summary.ts  drafting, and the figures-only guardrail
  server/assemble.ts one function builds every surface's props
  server/actions.ts  writes
  connectors/        provider interface + Google Ads + Meta, awaiting approval
  components/        ReportView is the client-facing page
  app/               routes
docs/PLAN.md         scope, rules, open questions
docs/DECISIONS.md    what was decided and why, so it is not relitigated
```

## Open questions that matter

1. **Do the five clients have working conversion tracking?** If most do not,
   there is no "did my money make money" line and the report degrades to clicks
   and spend — the exact jargon clients ignore. Highest risk in the project.
2. **Baseline count of "how are the ads doing" messages.** The success metric.
   Unrecoverable once the first report goes out.
