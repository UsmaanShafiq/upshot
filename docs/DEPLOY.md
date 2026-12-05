# Putting upshot online (Vercel + Neon)

About 15 minutes, all in the browser. Vercel runs the app; Neon is the
database, added from inside Vercel so the connection is set up for you.

## 1. Create the project

1. Go to https://vercel.com and sign up **with GitHub**.
2. **Add New > Project**, and import the `upshot` repository. If it is not
   listed, let Vercel's GitHub app see it.
3. Open **Environment Variables** before deploying and add:
   - `AUTH_PASSWORD`: the password your team will sign in with. Long and
     unique. Without it the app refuses to open.
   - `ANTHROPIC_API_KEY`: optional, for the "Draft with Claude" button.
   - `GOOGLE_SERVICE_ACCOUNT_JSON`: optional, for GA4 (docs/GA4.md).
   - `CRON_SECRET`: any long random string. Turns on the nightly figure pull
     (03:00 UTC, set in `vercel.json`); Vercel sends it automatically. Without
     it the pull does nothing.
4. Press **Deploy**. This first deploy **stops with "DATABASE_URL is not
   set"**. That is expected: the database comes next.

## 2. Add the database

1. In the project: **Storage > Create Database > Neon (Serverless Postgres)**.
   The free plan is enough.
2. Connect it to the project for all environments. Vercel adds
   `DATABASE_URL` by itself.
3. **Deployments >** the latest one **> Redeploy**. Each deploy creates or
   updates the tables before building, so there is nothing to run by hand.

## 3. Open it

1. Open the address Vercel shows (`something.vercel.app`) and sign in.
2. **Branding**: upload the logo.
3. **Clients > Add client**, then add their months.

The database starts empty: no sample clients.

## Nightly figure pull

Every night Vercel calls `/api/cron/sync`, which pulls last month and this
month from every connected account (GA4 today; Google Ads and Meta once they
are approved). It only refreshes numbers: reports are still approved and sent
by hand. Results show under each client's **Data sources**, with any error.
Vercel's **Cron Jobs** tab shows each run.

## Optional: your own address

Settings > Domains > add `reports.rtcdigitalsolutions.com`, then add the DNS
record Vercel shows at your domain provider. Share links then use it.

## Cost

- Neon free plan: $0.
- Vercel's free Hobby plan is for personal, non-commercial use. An agency
  tool counts as commercial, so plan on **Vercel Pro, $20/month**, which is
  inside this project's budget. Check both pricing pages for current terms.
- Claude drafting: a few cents a month at five clients.
