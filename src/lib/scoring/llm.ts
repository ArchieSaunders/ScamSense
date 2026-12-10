import type { Scenario } from "../scenarios";
import { buildScoringPrompt, parseJson } from "./prompt";
import { finalise, type Assessment, type TranscriptLine } from "./types";

export async function scoreWithAnthropic(scenario: Scenario, transcript: TranscriptLine[]): Promise<Assessment> {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    signal: AbortSignal.timeout(20000), // fall back to the keyword scorer rather than hang the demo
    headers: {
      "content-type": "application/json",
      "x-api-key": process.env.ANTHROPIC_API_KEY!,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || "claude-haiku-5-5",
      max_tokens: 2000,
      messages: [{ role: "user", content: buildScoringPrompt(scenario, transcript) }],
    }),
  });
  if (!res.ok) throw new Error(`Anthropic ${res.status}: ${await res.text()}`);
  const data = await res.json();
  const text = data.content?.map((b: { text?: string }) => b.text ?? "").join("") ?? "";
  return finalise({ ...parseJson(text), provider: "anthropic" });
}

export async function scoreWithOpenAI(scenario: Scenario, transcript: TranscriptLine[]): Promise<Assessment> {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    signal: AbortSignal.timeout(20000), // fall back to the keyword scorer rather than hang the demo
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL || "gpt-4o-mini",
      response_format: { type: "json_object" },
      messages: [{ role: "user", content: buildScoringPrompt(scenario, transcript) }],
    }),
  });
  if (!res.ok) throw new Error(`OpenAI ${res.status}: ${await res.text()}`);
  const data = await res.json();
  return finalise({ ...parseJson(data.choices[0].message.content), provider: "openai" });
}
