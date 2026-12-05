# upshot

Client marketing reports in plain English. Internal tool for RTC Digital Solutions.

A 60-second executive check-in for a small business owner: **did my money make money, and is anything broken?** Not a dashboard — one page a month they can read without decoding charts.

See [`docs/PLAN.md`](docs/PLAN.md) for scope, rules and open questions.

## Stack

Next.js 15 (App Router) · TypeScript · Postgres · Drizzle · server-rendered SVG charts · Anthropic API for drafting.

No client-side JavaScript in the report, which is what lets Chrome print it to a real PDF with selectable text.

## Running it

```bash
npm install
npm run db:seed    # schema + one worked example
npm run dev        # http://localhost:3000
```

No database to provision. With `DATABASE_URL` unset the app runs on PGlite —
real Postgres compiled to WebAssembly, stored in `./.pglite`. Same schema, same
SQL, same queries; the fallback is not a mock.

**One constraint worth knowing:** PGlite is single-process and single-instance.
Running a script against `./.pglite` while the dev server is up will not share
state, and can corrupt the directory — delete `.pglite` and re-seed if that
happens. Stop the server before running any script that writes. None of this
applies once `DATABASE_URL` points at real Postgres.

For production, set `DATABASE_URL` to any managed Postgres and the identical
commands run against it. Neon's free tier is enough for twenty clients.

```bash
cp .env.example .env.local   # DATABASE_URL, ANTHROPIC_API_KEY, AUTH_PASSWORD
npm run db:setup
```

`npm run db:list` prints every client and report with its URL.

To put it online, follow [`docs/DEPLOY.md`](docs/DEPLOY.md): Vercel with a Neon
database. Migrations run before every Vercel build (`vercel-build`), and the app
refuses to open on Vercel without `AUTH_PASSWORD`.

## Verifying it works

```bash
npm run verify:fixtures      # server stopped — writes fixtures, exercises connectors
npm run dev                  # then start it
REPORT_ID=<printed above> npm run verify
```

Thirty-nine checks against rendered HTML, not against the functions behind it:
two ad accounts aggregating under one client with correct per-channel cost per
order, per-client metric wording overriding the default without leaking to other
clients, goal progress, direction verdicts, the share link with and without a
passphrase, the print boundary, and a connector sync against unapproved
providers — including that a failed pull does not delete good manual data.

## Sharing a report

Three controls, matching what the reference tools offer: the link can be
switched off (which kills the URL immediately and restores the same one when
switched back on), it can carry a passphrase, and printing can be disallowed.
Without a passphrase anyone holding the URL can open it while it stays active,
which is fine for a report mailed to one client and less fine for one forwarded
on.

## Signing in

Set `AUTH_PASSWORD` and everything is behind one shared password with a signed,
30-day cookie — no user table, no reset flow, no provider that changes its API.
Leave it unset and the gate is open, so a fresh clone runs without setup.

Shared report links (`/r/<token>`) deliberately bypass the gate: a client opens
one with no account. They are protected by an unguessable token and a
per-report switch instead.

## How it is laid out

```
src/
  db/
    schema.ts      the data model, commented with why
    queries.ts     reads, collapsed into plain shapes
  domain/
    metrics.ts     the plain-language layer — no DB, no React, testable alone
    summary.ts     drafting, and the figures-only guardrail
  server/
    assemble.ts    one function builds every surface's props
    actions.ts     writes
  components/
    ReportView.tsx the client-facing report
  app/             routes
```

### The two decisions worth knowing

**`facts` is the one shape for every number.** A hand-typed figure, a Google Ads pull and a Meta pull all land in the same table with the same columns. A new provider is a new writer into `facts`, not a new schema — which is what makes the connectors drop in later without a rewrite.

**Derived metrics are never stored.** Cost per order is `spend ÷ orders`, computed at read time. Storing it means one day it disagrees with its own inputs and nobody can tell which is wrong.

### The plain-language layer

`metric_defs` is the product. Every other reporting tool renders *Conversions: 186, +22%* and leaves the client to work out whether that is good. A row here says it is called **Orders from ads**, that higher is better, and that it is a count — so the report can print **+22% better** instead of a number the reader has to interpret.

Direction is per client: a rise in cost per order reads as worse, a rise in orders reads as better, and the client never has to know which.

### What Claude is and isn't given

The drafter receives computed figures only — metric names, both periods' values, percentage changes, direction. No raw rows, no account identifiers, no client data. It therefore cannot cite a number that is not on the report.

It never writes the "what we are doing about it" line. It cannot see that the ad copy was rewritten last week, so any fix it proposed would be invention. A human types that one.

## Connectors

`src/connectors/` holds the provider interface and the Google Ads and Meta
adapters. Both are written — the real endpoints, the real query shapes, and the
traps that matter: Google reports cost in micros, and Meta returns every action
type in one array, so summing it wholesale is how a report claims a bakery took
4,000 orders in a month.

Neither can run yet. Google Ads needs Basic access on the Cloud project; Meta
needs app review for `ads_read`. Each one's `isConfigured()` returns false until
its environment variables are filled in, and `syncAccount` records the reason
against the account rather than failing the whole run — one broken token must
not stop the other channel's figures landing.

Nothing needs rewriting when the approvals arrive.

## PDF

The browser's own print-to-PDF, not a headless browser. The report is
server-rendered HTML with no client JavaScript, so Chrome produces selectable
text and real page breaks; the print stylesheet hides the workbench and
navigation so only the client-facing page prints. Playwright would mean a custom
Docker image or a paid rendering service for an identical result.

## Not being built, on purpose

Scheduled auto-sending, client-facing OAuth onboarding, multi-user roles, a client login portal, drill-down from a metric into campaigns, currency conversion. See `docs/PLAN.md` for why each.
