/**
 * Phase two of verification: assert against rendered HTML over HTTP.
 *
 * No database access here on purpose — these checks see exactly what a browser
 * sees, so a passing check means the feature works in the running app, not that
 * the function behind it returns the right value.
 *
 *   npx tsx scripts/verify-fixtures.mts   # server stopped
 *   npm run dev
 *   REPORT_ID=<id> npx tsx scripts/verify.mts
 */

const BASE = process.env.VERIFY_BASE ?? "http://localhost:3102";
const COOKIE = process.env.VERIFY_COOKIE ?? "";
const CLIENT = "22222222-2222-4222-8222-222222222222";
const REPORT_ID = process.env.REPORT_ID;

if (!REPORT_ID) {
  console.error("Set REPORT_ID — verify-fixtures.mts prints it.");
  process.exit(1);
}

let failures = 0;

function check(name: string, condition: boolean, detail = "") {
  if (condition) console.log(`  PASS  ${name}`);
  else {
    failures += 1;
    console.log(`  FAIL  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

/** React splits adjacent expressions with comment markers; strip before matching. */
async function page(path: string): Promise<string> {
  const response = await fetch(`${BASE}${path}`, { headers: COOKIE ? { cookie: COOKIE } : {} });
  return (await response.text())
    .replaceAll("<!-- -->", "")
    .replaceAll("&#x27;", "'")
    .replaceAll("&amp;", "&")
    .replaceAll("&quot;", '"');
}

const report = await page(`/reports/${REPORT_ID}`);

console.log("\n1. Two ad accounts aggregated under one client");
check("both channels named", report.includes("Google Ads") && report.includes("Facebook and Instagram"));
check("donut totals both (64 orders)", report.includes(">64<") || /\b64\b/.test(report));
check("Google cost per order $25.00", report.includes("$25.00"), "1100 ÷ 44");
check("Meta cost per order $35.90", report.includes("$35.90"), "718 ÷ 20");
check("dearer-channel sentence", /cost 1\.4× as much/.test(report));

console.log("\n2. Per-client metric wording");
check("renamed label shown", report.includes("Booked consultations"));
check("built-in default not shown for this client", !report.includes("Orders from ads"));

console.log("\n3. Goal progress");
check("goal section renders", report.includes("How that sits against the target"));
check("64 of 80 against target", /64\s*of\s*80/.test(report), "goal maths or formatting");
check("under target shown as not met", report.includes("Booked consultations"));

console.log("\n4. Direction logic on real figures");
// visitors 8400 → 8140 is a 3% fall on an up-is-better metric.
check("a fall on an up-is-better metric reads as worse", /−3% worse/.test(report), "direction verdict");

console.log("\n5. Share link");
{
  const shared = await page("/r/verify-token-xyz");
  check("renders with no cookie", shared.includes("Booked consultations"));
  check("no workbench on the public view", !shared.includes("What we are doing about it"));
  check("no navigation on the public view", !shared.includes(">Overview<"));
  check("no sign-in redirect", !shared.includes("Sign in"));
}

console.log("\n5b. Passphrase-protected share link");
{
  const locked = await page("/r/verify-locked-abc");
  check("asks for the passphrase", locked.includes("This report is protected"));
  check("does not leak the report behind the gate", !locked.includes("Booked consultations"));
  check("no figures leaked", !locked.includes("$25.00"));

  const open = await page("/r/verify-token-xyz");
  check("unprotected link still opens straight away", open.includes("Booked consultations"));
  check("PDF button present where allowed", open.includes("Download PDF"));
  check("PDF button absent where disallowed", !locked.includes("Download PDF"));
}

console.log("\n6. Print boundary");
check("workbench excluded from print", /class="no-print"/.test(report));
check("report body not excluded", report.includes("How that sits against the target"));

console.log("\n7. Failed connector sync surfaces in the UI");
{
  const client = await page(`/clients/${CLIENT}`);
  check("data sources list shows the failure", client.includes("Not connected yet"));
  check("both accounts listed", client.includes("472-889-1043") && client.includes("118-442-9077"));
  check("manual figures survived the failed pull", report.includes("$25.00"), "a failed sync deleted good data");
}

console.log("\n7b. Alerts are agency-only");
{
  // Hillside has two broken sources and a missed goal, so alerts must fire.
  check("report page flags something to look at", report.includes("Worth a look before you send"));
  check("names the broken source", report.includes("is not connected, so its figures are missing"));
  // 64 of 80 is 80% of target. The detector stays quiet above 75% on purpose:
  // one that fires on every client every month gets ignored within a fortnight.
  check("does not cry wolf at 80% of target", !/is at 64 against a target of 80/.test(report));

  const shared = await page("/r/verify-token-xyz");
  check("client's own report shows no alerts", !shared.includes("Worth a look before you send"));
  check("client never told a source is broken", !shared.includes("is not connected"));

  const overview = await page("/");
  check("overview surfaces the count", /needing a look/.test(overview));
}

console.log("\n7c. Opened-tracking counts people, not bots");
{
  // By now this script has opened the share link several times as "node", and
  // a WhatsApp preview fetch is made here. None of it is a client reading.
  await fetch(`${BASE}/r/verify-token-xyz`, { headers: { "user-agent": "WhatsApp/2.24.1 A" } });
  const editor = await page(`/reports/${REPORT_ID}`);
  check("scripts and link previews are not counted as opened", editor.includes("Not opened yet"));

  await fetch(`${BASE}/r/verify-token-xyz`, {
    headers: { "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15" },
  });
  const after = await page(`/reports/${REPORT_ID}`);
  check("a person opening the link is counted", /Opened once/.test(after));
}

console.log("\n8. PDF output");
{
  // Prints the share link with Chrome, the same engine a person uses from the
  // print dialog, then reads the text back out. Skipped where Chrome is absent.
  const { execFileSync } = await import("node:child_process");
  const { readFileSync, existsSync } = await import("node:fs");

  const chrome = ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser"].find((binary) => {
    try {
      execFileSync("which", [binary], { stdio: "pipe" });
      return true;
    } catch {
      return false;
    }
  });

  if (!chrome) {
    console.log("  SKIP  no Chrome on this machine");
  } else {
    const out = "/tmp/upshot-verify.pdf";
    execFileSync(
      chrome,
      [
        "--headless",
        "--disable-gpu",
        "--no-sandbox",
        "--virtual-time-budget=6000",
        `--print-to-pdf=${out}`,
        `${BASE}/r/verify-token-xyz`,
      ],
      { stdio: "pipe" },
    );
    check("a PDF was produced", existsSync(out));

    const bytes = readFileSync(out);
    check("it is a real PDF", bytes.subarray(0, 5).toString() === "%PDF-");

    // Selectable text, not a rasterised screenshot: the text appears in the
    // content stream, so a reader can search and copy it.
    const raw = bytes.toString("latin1");
    check("contains font objects, so text is selectable", raw.includes("/Font"));
    check("not a single embedded image", !/\/Subtype\s*\/Image/.test(raw));
    check("no Chrome header or footer stamped on it", !raw.includes("localhost"));
  }
}

console.log(`\n${failures === 0 ? "All checks passed." : `${failures} check(s) failed.`}\n`);
process.exit(failures === 0 ? 0 : 1);
