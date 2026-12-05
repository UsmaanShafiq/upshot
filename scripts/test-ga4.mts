/**
 * The GA4 connector against a fake Google: a throwaway RSA key, a mocked
 * token endpoint that verifies the signed JWT, and a mocked Data API.
 * No network, no real credentials.  npm run test:ga4
 */
import { generateKeyPairSync, createVerify } from "node:crypto";
const { ga4 } = await import("../src/connectors/ga4.ts");
const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
process.env.GOOGLE_SERVICE_ACCOUNT_JSON = Buffer.from(JSON.stringify({
  client_email: "upshot@test.iam.gserviceaccount.com",
  private_key: privateKey.export({ type: "pkcs8", format: "pem" }),
})).toString("base64");
const calls: any[] = [];
let mode = "ok";
globalThis.fetch = (async (url: string, init: any) => {
  calls.push({ url, init });
  if (url.includes("oauth2")) {
    const assertion = new URLSearchParams(init.body).get("assertion")!;
    const [h, c, sig] = assertion.split(".");
    const ok = createVerify("RSA-SHA256").update(`${h}.${c}`).verify(publicKey, Buffer.from(sig, "base64url"));
    const claims = JSON.parse(Buffer.from(c, "base64url").toString());
    console.log("JWT signature valid:", ok, "| scope:", claims.scope, "| exp-iat:", claims.exp - claims.iat);
    return new Response(JSON.stringify({ access_token: "tok", expires_in: 3600 }));
  }
  if (mode === "denied") return new Response("no", { status: 403 });
  console.log("GA4 request:", url, init.body);
  return new Response(JSON.stringify({ rows: [{ metricValues: [{ value: "12480" }] }] }));
}) as any;
const account = { id: "a", externalId: "properties/312345678" } as any;
console.log("result:", JSON.stringify(await ga4.fetchMonth({ account, period: "2026-10-01" })));
mode = "denied";
try { await ga4.fetchMonth({ account, period: "2026-10-01" }); } catch (e: any) { console.log("403 ->", e.message); }
try { await ga4.fetchMonth({ account: { id: "b", externalId: "G-ABC123" } as any, period: "2026-10-01" }); } catch (e: any) { console.log("bad id ->", e.message); }
console.log("token requests:", calls.filter((c) => c.url.includes("oauth2")).length, "(cached after first)");
