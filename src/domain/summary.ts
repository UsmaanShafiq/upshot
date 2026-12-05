/**
 * Drafting the written part of a report.
 *
 * The guardrail is the design, not a precaution: the model is handed computed
 * figures and nothing else. No raw rows, no account identifiers, no client
 * personal data, no history it was not given. It therefore cannot cite a number
 * that does not appear on the report.
 *
 * It also never writes the "what we are doing about it" line. It cannot see
 * that the ad copy was rewritten last week or that the client's shop was shut,
 * so any fix it proposed would be invention. That line is typed by a human.
 */

import Anthropic from "@anthropic-ai/sdk";
import type { MetricRow } from "./metrics";

export interface DraftInput {
  /** "a bakery in Boca Raton" — trade only, never the client's name. */
  trade: string;
  periodLabel: string;
  comparedLabel: string;
  rows: MetricRow[];
  /** Optional per-channel cost comparison, already computed. */
  channelCosts?: { label: string; costPerOrder: string }[];
}

export interface Draft {
  summary: string;
  observation: string;
}

const SEPARATOR = "---";

export function buildPrompt(input: DraftInput): string {
  const figures = input.rows
    .map((r) => `- ${r.def.label}: ${r.previousText} to ${r.currentText} (${r.deltaText}; ${r.def.hint.toLowerCase()})`)
    .join("\n");

  const channels = input.channelCosts?.length
    ? `\nCost per order by channel:\n${input.channelCosts.map((c) => `- ${c.label}: ${c.costPerOrder}`).join("\n")}\n`
    : "";

  return [
    "You write the summary on a monthly marketing report for a small business owner who is not a marketer.",
    "",
    `Business type: ${input.trade || "a small business"}`,
    `Comparing ${input.periodLabel} with ${input.comparedLabel}`,
    "",
    "The figures, and nothing else you may use:",
    figures,
    channels,
    `Write exactly two parts separated by a line containing only ${SEPARATOR}`,
    "",
    "PART ONE: two or three sentences saying whether the month was good or bad and why.",
    "Plain words only. Say orders, not conversions. Say visitors, not sessions. Lead with the verdict.",
    "No greeting, no sign-off, no marketing language.",
    "",
    "PART TWO: one sentence naming the single most important thing these figures show — the metric",
    "that moved most, or the channel costing the most per order. Describe only.",
    "Do NOT suggest what to do about it and do NOT propose a fix: you cannot see what has already",
    "been changed, so any recommendation would be a guess.",
    "",
    "Use no number that is not in the list above. Do not invent causes you cannot see in the figures.",
  ].join("\n");
}

export function parseDraft(text: string): Draft {
  const [first = "", second = ""] = text.split(new RegExp(`\\n?${SEPARATOR}\\n?`));
  return { summary: first.trim(), observation: second.trim() };
}

export async function draftReport(input: DraftInput): Promise<Draft> {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error("ANTHROPIC_API_KEY is not set.");
  }
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  const message = await client.messages.create({
    model: "claude-sonnet-5-5",
    max_tokens: 600,
    messages: [{ role: "user", content: buildPrompt(input) }],
  });
  const text = message.content
    .filter((block): block is Anthropic.TextBlock => block.type === "text")
    .map((block) => block.text)
    .join("");
  return parseDraft(text);
}
