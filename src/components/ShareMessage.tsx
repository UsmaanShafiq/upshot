"use client";

import { useState } from "react";

/**
 * The message the client actually receives. Clients are on WhatsApp, not
 * email, so this hands over ready text: the "In short" line and the link.
 * wa.me opens WhatsApp with the text filled in and lets you pick the chat;
 * no phone number is stored anywhere.
 */
export function ShareMessage({ message }: { message: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div
        style={{
          whiteSpace: "pre-wrap",
          fontSize: 14,
          lineHeight: 1.55,
          color: "var(--ink)",
          background: "var(--field)",
          border: "1px solid var(--line)",
          borderRadius: "var(--r-sm)",
          padding: "12px 14px",
          overflowWrap: "anywhere",
        }}
      >
        {message}
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(message)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-primary"
          style={{
            fontSize: 14,
            fontWeight: 600,
            color: "#fff",
            background: "var(--navy)",
            borderRadius: "var(--r-sm)",
            padding: "8px 14px",
            textDecoration: "none",
          }}
        >
          Open in WhatsApp
        </a>
        <button
          type="button"
          onClick={copy}
          style={{
            fontSize: 14,
            fontWeight: 600,
            color: "var(--ink)",
            background: "var(--card)",
            border: "1px solid var(--btn-line)",
            borderRadius: "var(--r-sm)",
            padding: "8px 14px",
            cursor: "pointer",
          }}
          aria-live="polite"
        >
          {copied ? "Copied" : "Copy message"}
        </button>
      </div>
    </div>
  );
}
