/**
 * Share-link passphrases.
 *
 * Hashed, not stored in the clear: a share passphrase is the kind of thing
 * people reuse, and a leaked database should not hand them over. SHA-256 is
 * sufficient here — this gates a marketing report behind an already
 * unguessable URL, not an account.
 *
 * Web Crypto so the same function works in a server action and in middleware.
 */

export async function hashPassphrase(passphrase: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(passphrase));
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}
