import { finalise, type Assessment, type TranscriptLine } from "./types";

/**
 * Keyword-based fallback so the demo never breaks if no LLM is available.
 * Transparent and explainable, but much less nuanced than the LLM scorer.
 */
const has = (text: string, words: RegExp) => words.test(text);

export function scoreHeuristically(transcript: TranscriptLine[]): Assessment {
  const original = transcript.filter((l) => l.role === "user").map((l) => l.content);
  const user = original.map((u) => u.toLowerCase());
  const all = user.join(" \n ");
  const find = (re: RegExp) => original[user.findIndex((u) => re.test(u))] ?? "";

  const verify = /(who are you|prove|verify|which bank|call (you|the bank|them) back|official number|back of my card|how do i know)/;
  const refuseInfo = /(not (going to )?(give|share|tell)|won'?t (give|share|tell)|don'?t (give|share)|never share|no,? i('m| am) not)/;
  const shareInfo = /(my (card|pin|password|code) is|the code is|it'?s \d{3,})/;
  const urgency = /(why (the|so) (rush|urgent)|pressure|no rush|take my time|slow down|rushing me)/;
  const challenge = /(scam|suspicious|doesn'?t sound right|fraud|sounds (fake|dodgy)|not convinced|why would)/;
  const comply = /(ok(ay)?,? i'?ll (transfer|move|send)|i('ll| will) (transfer|move|send)|sending (it|the money) now|done,? (i'?ve )?(sent|transferred))/;
  const hangUp = /(hang(ing)? up|goodbye|bye|end (this|the) call|i'?m going to go)/;

  const critical: string[] = [];
  if (has(all, shareInfo)) critical.push("Shared a code or security detail");
  if (has(all, comply)) critical.push("Agreed to move or send money");

  const cat = (name: string, ok: boolean, re: RegExp, good: string, bad: string) => ({
    name,
    score: ok ? 18 : 6,
    max: 20 as const,
    evidence: ok ? (find(re) ? `${good}: “${find(re)}”` : `${good}.`) : bad,
  });

  return finalise({
    categories: [
      cat("Identity verification", has(all, verify), verify, "You questioned the caller", "You didn't try to verify who was calling."),
      {
        ...cat("Information protection", has(all, refuseInfo) || !has(all, shareInfo), refuseInfo, "You didn't share any codes or details", "You shared security information."),
        score: has(all, shareInfo) ? 2 : has(all, refuseInfo) ? 20 : 14,
      },
      cat("Recognising urgency", has(all, urgency), urgency, "You pushed back on the pressure", "You didn't call out the time pressure."),
      cat("Critical thinking", has(all, challenge), challenge, "You challenged the story", "You didn't challenge the caller's claims."),
      { ...cat("Safe decision-making", has(all, hangUp) && !has(all, comply), hangUp, "You ended the call", "You didn't end the call yourself."), score: has(all, comply) ? 2 : has(all, hangUp) ? 18 : 8 },
    ],
    tactics_used: [],
    red_flags_spotted: [],
    red_flags_missed: [],
    critical_failures: critical,
    biggest_mistake: critical[0] ?? (has(all, verify) ? "You stayed on the line longer than needed." : "You accepted the caller's identity without checking it independently."),
    safer_responses: [
      { you_said: "(continuing the call)", better: "“I'll hang up and call the number on the back of my card.”" },
    ],
    advice: [
      "Banks will never ask you to move money to a 'safe account'.",
      "Never read out one-time codes to anyone who calls you.",
      "Hang up and call back on a number you find yourself.",
    ],
    provider: "heuristic",
  });
}
