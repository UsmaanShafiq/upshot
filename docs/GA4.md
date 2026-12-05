# Connecting Google Analytics (GA4)

Website visitors can come from GA4 instead of being typed. This needs no
Google approval or app review: it uses a service account, which is a robot
Google user that only reads.

## Once, for the agency (about 10 minutes)

1. Open https://console.cloud.google.com and pick or create a project.
2. APIs & Services > Library: enable **Google Analytics Data API**.
3. IAM & Admin > Service Accounts > **Create service account**. Any name, such
   as `upshot-reader`. No roles are needed. Copy its email
   (`upshot-reader@your-project.iam.gserviceaccount.com`).
4. Open it > Keys > Add key > **JSON**. A file downloads.
5. Put the file's contents in `GOOGLE_SERVICE_ACCOUNT_JSON` in `.env.local`
   (or the hosting dashboard). Pasting the JSON works; base64 of it
   (`base64 -w0 key.json`) survives env files better. Never commit the file.

## For each client

1. In the client's GA4: Admin > Property access management > add the service
   account email as **Viewer**.
2. Copy the **Property ID** (Admin > Property details; a number like
   `312345678`, not the `G-` measurement id).
3. In upshot, on the client page, add a data source: Google Analytics, with
   that property id.
4. Press **Pull figures**. Visitors for the month arrive and replace any typed
   visitor count. If the pull fails, the typed figure stays and the reason is
   shown next to the source.

Search Console is not connected on purpose: the report shows four numbers, and
search clicks are not one of them.
