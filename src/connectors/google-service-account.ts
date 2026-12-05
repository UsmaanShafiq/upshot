/**
 * Google access with a service account, not OAuth.
 *
 * For an internal tool this is the simplest door Google offers: no consent
 * screen, no app verification, no refresh tokens to encrypt. Create one
 * service account, give its email "Viewer" on each client's GA4 property, and
 * put its JSON key in GOOGLE_SERVICE_ACCOUNT_JSON. See docs/GA4.md.
 *
 * Node's own crypto signs the token request, so there is no dependency.
 */

import { createSign } from "node:crypto";
import { NotAuthorised } from "./types";

interface ServiceAccountKey {
  client_email: string;
  private_key: string;
  token_uri?: string;
}

/** The key as pasted (JSON) or base64-encoded, which survives env files better. */
export function serviceAccountKey(): ServiceAccountKey | null {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim();
  if (!raw) return null;
  try {
    const text = raw.startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8");
    const key = JSON.parse(text) as ServiceAccountKey;
    return key.client_email && key.private_key ? key : null;
  } catch {
    return null;
  }
}

const base64url = (input: string | Buffer) => Buffer.from(input).toString("base64url");

/** The signed JWT that Google swaps for an access token. Exported for the test. */
export function signedAssertion(key: ServiceAccountKey, scope: string, now = Math.floor(Date.now() / 1000)): string {
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = base64url(
    JSON.stringify({
      iss: key.client_email,
      scope,
      aud: key.token_uri ?? "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    }),
  );
  const signer = createSign("RSA-SHA256");
  signer.update(`${header}.${claims}`);
  return `${header}.${claims}.${signer.sign(key.private_key).toString("base64url")}`;
}

const cache = new Map<string, { token: string; expires: number }>();

export async function serviceAccountToken(provider: string, scope: string): Promise<string> {
  const key = serviceAccountKey();
  if (!key) throw new NotAuthorised(provider, "GOOGLE_SERVICE_ACCOUNT_JSON is missing or not a valid key");

  const cached = cache.get(scope);
  if (cached && cached.expires > Date.now() + 60_000) return cached.token;

  const response = await fetch(key.token_uri ?? "https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: signedAssertion(key, scope),
    }),
  });
  if (!response.ok) {
    throw new NotAuthorised(provider, `Google refused the service account (${response.status})`);
  }
  const body = (await response.json()) as { access_token: string; expires_in: number };
  cache.set(scope, { token: body.access_token, expires: Date.now() + body.expires_in * 1000 });
  return body.access_token;
}
