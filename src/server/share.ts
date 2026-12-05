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

/**
 * Link previews and scripts, not people. WhatsApp, Slack and the rest fetch a
 * shared URL to draw its preview card, which would mark every report as read
 * the moment it is sent.
 */
const NOT_A_PERSON =
  /bot|crawl|spider|preview|facebookexternalhit|whatsapp|telegram|slack|discord|skype|linkedin|headlesschrome|curl|wget|python|^node$|undici/i;

export function looksLikeAPerson(userAgent: string | null): boolean {
  return Boolean(userAgent) && !NOT_A_PERSON.test(userAgent ?? "");
}

/** "just now", "3 hours ago", "2 days ago": no time zone to get wrong. */
export function timeAgo(date: Date, now = new Date()): string {
  const minutes = Math.round((now.getTime() - date.getTime()) / 60000);
  if (minutes < 2) return "just now";
  if (minutes < 60) return `${minutes} minutes ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return hours === 1 ? "an hour ago" : `${hours} hours ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return days === 1 ? "yesterday" : `${days} days ago`;
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}
