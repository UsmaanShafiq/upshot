# upshot

**Status:** v1 built and verified · 6 December 2026 · not yet used on a real client
**Owner:** RTC Digital Solutions
**Maintainer in 6 months:** the RTC owner, with Claude. Nobody at RTC writes full-stack TypeScript daily. Every decision below is weighted for that.

---

## What this is

A 60-second executive check-in for a small business owner: **did my money make money, and is anything broken?**

Not a dashboard. Not a 12-page magazine. One page a month, in plain English, so a client doesn't have to decode charts or message us asking how the ads are doing.

Agency decks fail because they're full of CTR, ROAS and impressions — numbers the client doesn't care about. Clients glance at them. This replaces the glance with a read.

## Who it's for

Internal to RTC. Five paying clients running ads, day one. No other agency will ever use this; there is no multi-tenancy anywhere in the design.

## How we'll know it worked

The honest signal is WhatsApp. Today clients message asking how ads are doing, because the deck didn't tell them. If that stops, the report is working.

- **Baseline:** count the "how are the ads doing" messages received in a normal month. *(to be filled in)*
- **Target:** fewer of them, and at least one client replying to a report rather than asking about it.
- **Review date:** six weeks after the first report goes out. If nothing changed, stop and reconsider rather than building more.

---

## v1 scope

Numbers are typed in by hand. This is deliberate: API approvals take weeks and haven't been submitted, so a three-week v1 cannot include auto-fetch. Manual entry costs about five minutes a client and proves the format, which is the only question that matters first.

- Client records, each with its own currency
- Monthly figures entered by hand: visitors, orders, ad spend, for two comparison periods
- Per-channel split for the current period
- Derived metrics computed, never stored: cost per order
- Direction-aware verdicts: a rise reads as "better" or "worse" depending on the metric
- AI-drafted summary and an idea line, from computed figures only
- Human edit, byline, approve
- Trend chart that fills in as months accumulate
- PDF export
- Read-only link per report

## Not in v1

Named refusals, not nice-to-haves.

1. **No auto-sending.** Reports are approved and sent by hand. The one scheduled job is a nightly figure pull (`/api/cron/sync`, `vercel.json`): it refreshes numbers from connected accounts for last month and this month, and never approves, drafts or sends anything.
2. **No client-facing OAuth onboarding.** Accounts are connected by the RTC owner, or figures are dropped in manually.
3. **No multi-user roles, permissions, or client login portal.** Reports leave as a PDF or a read-only link.
4. No drill-down from a metric into campaigns or ad groups. The report is a verdict, not a dashboard — the moment a client can drill in, it becomes one.
5. No currency conversion. Ever.

---

## Rules

**Sign-off.** The report holds in draft until the RTC owner reviews and sends. Late is acceptable; unreviewed is not. Sending an unchecked AI summary under a human byline destroys the trust the byline exists to create. A monthly summary arriving on the 5th instead of the 3rd costs nothing.

**Zero spend.** No AI narrative. A plain status card: "$0 spent this month — campaigns paused." Never let a model write insight about zeros.

**Multiple ad accounts per client.** Several account IDs map to one `client_id`. Totals aggregate at client level, with a per-account breakdown table underneath.

**Mixed currencies.** Every client stores and displays in its ad account's native currency, held as `currency_code` on the client. No conversion, no cross-client totals.

**Bad months.** Sent, not hidden. The AI states plainly what underperformed. It does **not** propose fixes — it cannot see what we're already doing about it. The "what we're doing next" line is typed by a human.

**What the AI is given.** Computed figures only: metric names, both periods' values, percentage changes, direction. No raw rows, no account identifiers, no client personal data. It cannot invent a number it was never given.

**Partial access.** A report renders with whatever data exists and names what's missing. It does not refuse to build.

---

## Data model

One canonical shape, so channels stay pluggable.

**client** — `id`, `name`, `trade`, `currency_code`, metric label overrides

**metric definition** — `key`, client-facing `label`, `hint` ("Higher is better"), `direction` (`up` | `down` | `none`), `unit`, `formula` for derived metrics

**fact** — `client_id`, `period`, `channel`, `account_id`, `metric_key`, `value`

**report** — `client_id`, two period labels, a sort key, figures, channel split, summary, idea, byline, approved

Derived metrics are computed at read time, never stored. Cost per order is `spend ÷ orders`, always.

`client_id` sits on every row. An `agency_id` could be added later as a migration rather than a rewrite — one line of discipline, no cost today.

---

## Architecture

Next.js 15 (App Router), TypeScript, Postgres via Drizzle, server-rendered SVG
charts, Anthropic for drafting. PDF by browser print. One shared password for
auth. See `docs/DECISIONS.md` for why each, including what was withdrawn from
the original heavier spec and why.

With `DATABASE_URL` unset the app runs on an embedded Postgres, so it starts on
a fresh clone with nothing to provision.

**Budget:** $0–20/month, all of it API usage.

## What is built

Cross-client overview with anomaly alerts · client hub with month entry across
four channel slots · any number of ad accounts per client, aggregated with a
per-channel breakdown · per-client metric wording and direction · monthly goals
with progress · white-label branding · the report · AI drafting with the
figures-only guardrail · share links with an active switch, optional passphrase
and a PDF toggle · "opened" tracking on share links (time only, preview bots
and the agency's own visits ignored) · a ready WhatsApp message with the link ·
agency logo on reports · compare with last month or the same month last year ·
Google Analytics visitors via a service account · PDF export · password auth · Google Ads and Meta connectors
awaiting approval.

39 end-to-end checks, run against rendered HTML and a real Chrome-printed PDF.

---

## Open questions

1. **Do the five clients have working conversion tracking?** Checkable tonight. If most don't, there is no "did my money make money" line, the report degrades to clicks and spend, and the premise needs rethinking. Highest risk in the project.
2. **Baseline WhatsApp count** — needed before the first report, or the success metric is unmeasurable.
3. **Access gaps.** Three Google accounts and four Meta accounts across five clients. Which client is short, and when is that conversation happening?

---

## Next actions

Nothing on this list is code. That is the point: the build is ahead of
everything else, and the remaining work is yours.

**This week**

- [ ] Check conversion tracking on all five clients — open question 1, and the
      one that could invalidate the premise
- [ ] Write down this month's "how are the ads doing" message count, before the
      first report goes out and the baseline is gone
- [ ] Load one real client's real figures and send the report

**Running in the background, because the queues are weeks long**

- [ ] Confirm registered entity name, set up `privacy@`
- [ ] Publish privacy, terms and data-deletion pages; fix the dead footer links
      on rtcdigitalsolutions.com
- [ ] Check whether client Meta accounts are partner-shared into RTC's Business
      Manager — may remove the need for app review entirely
- [ ] Submit Meta business verification, then Google Ads Basic access

**Review this plan when the first real report has been sent and a client has
reacted.** Whether to build anything further depends entirely on how they react.
