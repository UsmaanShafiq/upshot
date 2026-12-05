# Decisions

Why things are the way they are. Each of these was argued once; this file exists
so it does not have to be argued again. Reopen any of them deliberately — just
not by accident.

---

## Internal tool, not a product

**Decided 5 December 2026.**

One agency, five clients, no second tenant ever. This removed multi-tenancy,
billing, plan limits, self-serve onboarding and the whole of what was going to
be a Phase 9.

`client_id` still sits on every row, so adding an `agency_id` later would be a
migration rather than a rewrite. That is one line of discipline costing nothing
today — not an invitation to build it now.

---

## The heavy architecture was withdrawn

**Decided 5 December 2026.**

The first spec was Next.js + Postgres + Drizzle + Playwright + OAuth refresh +
nightly cron. It was written before three facts were known: maintained by one
person who does not write TypeScript daily, $20/month ceiling, and no scheduled
sending in scope.

With no cron, no client portal and no multi-user access, almost none of it was
needed. What survived: Next.js, Postgres, Drizzle. What went: Playwright, the
scheduler, the OAuth onboarding flow.

---

## PGlite as the zero-setup fallback

**Decided 6 December 2026.**

With `DATABASE_URL` unset the app runs on PGlite — real Postgres compiled to
WebAssembly. Same schema, same SQL, same queries, so the fallback is not a mock
and a fresh clone runs without provisioning anything.

Cost: PGlite is single-process. Two processes on `./.pglite` corrupt it. That is
documented in CLAUDE.md and disappears with real Postgres.

---

## PDF by browser print, not Playwright

**Decided 6 December 2026.**

The original spec called for Playwright rendering server-side. On this budget,
maintained alone, that means a custom Docker image or a paid rendering service.

The report is server-rendered HTML with no client JavaScript, so Chrome's own
print-to-PDF produces the identical artifact: selectable text, real page breaks,
sharp at any zoom. Verified — the test suite prints with headless Chrome and
asserts the PDF contains font objects and no embedded image.

Cost: one extra click for whoever exports. Nothing to maintain.

---

## One shared password, not Auth.js

**Decided 6 December 2026.**

A handful of people at one agency. One password from the environment, a signed
cookie, a middleware check. No user table, no reset flow, no OAuth client to
register, no provider that changes its API.

When somebody leaves and the shared password must change, swap it for Google
sign-in restricted to the agency domain. The middleware boundary stays where it
is.

Share links deliberately bypass the gate: a client opens one with no account.
They are protected by an unguessable token, an active switch and an optional
passphrase instead.

---

## The AI never proposes fixes

**Decided 5 December 2026.**

The original design had Claude write an "Idea for next month". It cannot know
what has already been changed — that the ad copy was rewritten, that the client
was shut for a fortnight — so any recommendation would be invention, which is
exactly what the figures-only guardrail exists to prevent.

Split in two: Claude describes what the figures show; a human types what is
being done about it. The byline says a human checked it, and that has to be
true.

---

## Alerts are never shown to clients

**Decided 6 December 2026.**

"Is anything broken?" is half the product's stated purpose, but the answer is
for the agency. A client reading "campaigns may be paused by accident" on their
own report generates the call the report was meant to prevent.

Thresholds are deliberately dull — 15% watch, 30% serious, goals only flagged
below 75% of target. A detector that fires on every client every month is
ignored within a fortnight, which is worse than none.

---

## The reference tools' structure, not their screens

**Decided 6 December 2026.**

AgencyAnalytics, Oviond and Whatagraph converged on the same information
architecture, and copying that was sensible: clients at the top level, a
per-client hub, goals against targets, white-label branding, a share panel with
an active switch and a passphrase, a cross-client view.

Their visual design was not copied. All three are dense widget grids, which is
the thing clients glance at and ignore — the opposite of this product's premise.
Recolouring another company's layout would also not make it ours.

---

## Manual entry is the starting point, not a stopgap

**Decided 5 December 2026.**

API approvals take weeks and had not been submitted. A v1 that waits for them
proves nothing. Typing ten numbers takes about five minutes per client and
answers the only question that matters first: does a client read this report and
react to it.

If the answer is no, the connectors would have been months spent on a format
nobody wanted.
