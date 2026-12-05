/**
 * Authentication, sized for what this is: an internal tool a handful of people
 * at one agency sign in to.
 *
 * One shared password from the environment, a signed cookie, and a middleware
 * check. No Auth.js, no OAuth client to register, no user table, no password
 * reset flow, no provider that changes its API. Written by someone who does not
 * write TypeScript daily and has to keep it alive alone.
 *
 * Web Crypto rather than node:crypto so the same code runs in middleware,
 * which Next executes on the edge runtime.
 *
 * When real per-person accounts are needed — because somebody leaves and the
 * shared password has to change — swap this for Google sign-in restricted to
 * the agency domain. The middleware boundary stays exactly where it is.
 */

const COOKIE = "upshot_session";
const TTL_DAYS = 30;

function secret(): string {
  const value = process.env.AUTH_PASSWORD;
  if (!value) throw new Error("AUTH_PASSWORD is not set.");
  return value;
}

async function sign(payload: string, key: string): Promise<string> {
  const encoder = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    encoder.encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", cryptoKey, encoder.encode(payload));
  return Array.from(new Uint8Array(signature))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** Constant-time compare, so a wrong cookie cannot be guessed a byte at a time. */
function equal(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i += 1) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}

export async function mintSession(password: string): Promise<string | null> {
  const expected = secret();
  if (!equal(password, expected)) return null;
  const expiry = String(Date.now() + TTL_DAYS * 24 * 60 * 60 * 1000);
  return `${expiry}.${await sign(expiry, expected)}`;
}

export async function verifySession(token: string | undefined, password: string | undefined): Promise<boolean> {
  if (!token || !password) return false;
  const [expiry, signature] = token.split(".");
  if (!expiry || !signature) return false;
  if (Number.parseInt(expiry, 10) < Date.now()) return false;
  return equal(signature, await sign(expiry, password));
}

export const SESSION_COOKIE = COOKIE;
export const SESSION_MAX_AGE = TTL_DAYS * 24 * 60 * 60;
