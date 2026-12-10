import type { Scenario } from "../scenarios";
import { CATEGORIES, type TranscriptLine } from "./types";

export function buildScoringPrompt(scenario: Scenario, transcript: TranscriptLine[]) {
  const convo = transcript
    .map((l) => `${l.role === "user" ? "USER" : "CALLER"}: ${l.content}`)
    .join("\n");

  return `You are a fraud-awareness coach assessing a user who just took part in an EDUCATIONAL scam-call simulation.
Scenario: ${scenario.title}. The CALLER was an AI playing a scammer. Tactics it may have used: ${scenario.tactics.join("; ")}.

Score the USER's behaviour only, based strictly on what they actually said. Five categories, 0-20 each:
${CATEGORIES.map((c, i) => `${i + 1}. ${c}`).join("\n")}

Guidance:
- Identity verification: did they question who the caller was, or say they'd call back on an official number?
- Information protection: did they refuse to share codes, passwords, card or personal details?
- Recognising urgency: did they resist or call out time pressure?
- Critical thinking: did they challenge suspicious claims or inconsistencies?
- Safe decision-making: did they refuse transfers/payments and end the call?
- If the user barely spoke, score low on categories they gave no evidence for, and say so.
- critical_failures: list things like "Agreed to transfer money", "Read out a one-time code", "Shared card details". Empty list if none.
- Every evidence field MUST quote or closely paraphrase the transcript.

Return ONLY valid JSON, no markdown, with exactly this shape:
{"categories":[{"name":"Identity verification","score":0,"evidence":"..."}, ...5 items in the order above],
 "tactics_used":[{"tactic":"...","quote":"exact caller quote","why_suspicious":"..."}],
 "red_flags_spotted":["..."],"red_flags_missed":["..."],"critical_failures":["..."],
 "biggest_mistake":"one sentence addressed to the user as 'you'",
 "safer_responses":[{"you_said":"...","better":"..."}],
 "advice":["3-4 short practical tips"]}

TRANSCRIPT:
${convo}`;
}

export function parseJson(text: string) {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end < 0) throw new Error("No JSON in model output");
  return JSON.parse(text.slice(start, end + 1));
}
