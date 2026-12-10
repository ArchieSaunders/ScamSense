import type { Scenario } from "../scenarios";
import { scoreWithElevenLabs } from "./elevenlabs";
import { scoreHeuristically } from "./heuristic";
import { scoreWithAnthropic, scoreWithOpenAI } from "./llm";
import type { Assessment, TranscriptLine } from "./types";

/** Picks the scoring provider from SCORING_PROVIDER; always falls back to the heuristic scorer. */
export async function assess(scenario: Scenario, transcript: TranscriptLine[]): Promise<Assessment> {
  let provider = (process.env.SCORING_PROVIDER || "auto").toLowerCase();
  if (provider === "auto") {
    provider = process.env.ANTHROPIC_API_KEY ? "anthropic" : process.env.OPENAI_API_KEY ? "openai" : "heuristic";
  }
  try {
    if (provider === "anthropic") return await scoreWithAnthropic(scenario, transcript);
    if (provider === "openai") return await scoreWithOpenAI(scenario, transcript);
    if (provider === "elevenlabs") return await scoreWithElevenLabs(process.env[scenario.agentEnvVar]!);
  } catch (err) {
    console.error(`[assess] ${provider} failed, using heuristic fallback`, err);
  }
  return scoreHeuristically(transcript);
}

export type { Assessment, TranscriptLine };
