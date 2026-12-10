import type { Scenario } from "../scenarios";
import { scoreWithElevenLabs } from "./elevenlabs";
import { scoreHeuristically } from "./heuristic";
import { scoreWithAnthropic, scoreWithOpenAI } from "./llm";
import { CATEGORIES, finalise, type Assessment, type TranscriptLine } from "./types";

/** Picks the scoring provider from SCORING_PROVIDER; always falls back to the heuristic scorer. */
export async function assess(
  scenario: Scenario,
  transcript: TranscriptLine[],
  opts: { seconds?: number; identity?: Record<string, unknown> } = {},
): Promise<Assessment> {
  const clean = (Array.isArray(transcript) ? transcript : [])
    .filter((l) => l && typeof l.content === "string" && l.content.trim())
    .map((l) => ({ role: l.role === "user" ? "user" : "persona", content: l.content.trim() }) as TranscriptLine);
  const fallback = scoreHeuristically(clean, opts);

  // Nothing said by the user: an LLM can't add anything, and the heuristic handles it well.
  if (!clean.some((l) => l.role === "user")) return fallback;

  let provider = (process.env.SCORING_PROVIDER || "auto").toLowerCase();
  if (provider === "auto") {
    provider = process.env.ANTHROPIC_API_KEY ? "anthropic" : process.env.OPENAI_API_KEY ? "openai" : "heuristic";
  }
  try {
    let r: Assessment | null = null;
    if (provider === "anthropic") r = await scoreWithAnthropic(scenario, clean);
    else if (provider === "openai") r = await scoreWithOpenAI(scenario, clean);
    else if (provider === "elevenlabs") r = await scoreWithElevenLabs(process.env[scenario.agentEnvVar]!);
    if (r) return mergeWithFallback(r, fallback);
  } catch (err) {
    console.error(`[assess] ${provider} failed, using heuristic fallback`, err);
  }
  return fallback;
}

/** Fill any gaps in an LLM result from the heuristic one, so the results page is never half-empty. */
function mergeWithFallback(r: Assessment, h: Assessment): Assessment {
  const arr = <T,>(x: T[] | undefined, y: T[]) => (Array.isArray(x) && x.length ? x : y);
  const cats = CATEGORIES.map((name, i) => {
    const c = r.categories?.find((x) => x?.name?.toLowerCase() === name.toLowerCase()) ?? r.categories?.[i];
    const n = Number(c?.score);
    return c && Number.isFinite(n) ? { name, score: n, max: 20 as const, evidence: c.evidence || h.categories[i].evidence } : h.categories[i];
  });
  // Hard safety failures spotted by keywords always count, even if the model missed them.
  const critical = Array.from(new Set([...(r.critical_failures ?? []), ...h.critical_failures]));
  return finalise({
    categories: cats,
    tactics_used: arr(r.tactics_used, h.tactics_used),
    red_flags_spotted: arr(r.red_flags_spotted, h.red_flags_spotted),
    red_flags_missed: arr(r.red_flags_missed, h.red_flags_missed),
    critical_failures: critical,
    biggest_mistake: r.biggest_mistake || h.biggest_mistake,
    safer_responses: arr(r.safer_responses, h.safer_responses),
    advice: arr(r.advice, h.advice),
    provider: r.provider,
  });
}

export type { Assessment, TranscriptLine };
