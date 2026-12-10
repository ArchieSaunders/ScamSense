import { CATEGORIES, finalise, type Assessment } from "./types";

/**
 * Reads ElevenLabs' own post-call analysis. Requires these Data Collection fields
 * in the agent's Analysis tab (see agent/analysis-fields.md):
 *   identity_verification, information_protection, recognising_urgency,
 *   critical_thinking, safe_decision_making  (integer 0-20)
 *   biggest_mistake, critical_failure, tactics_used, advice  (string)
 */
const KEYS = ["identity_verification", "information_protection", "recognising_urgency", "critical_thinking", "safe_decision_making"];
const BASE = "https://api.elevenlabs.io/v1/convai/conversations";

export async function scoreWithElevenLabs(agentId: string): Promise<Assessment> {
  const headers = { "xi-api-key": process.env.ELEVENLABS_API_KEY! };
  const list = await fetch(`${BASE}?agent_id=${encodeURIComponent(agentId)}&page_size=1`, { headers, cache: "no-store" });
  if (!list.ok) throw new Error(`ElevenLabs list ${list.status}`);
  const id = (await list.json()).conversations?.[0]?.conversation_id;
  if (!id) throw new Error("No ElevenLabs conversation found");

  // Analysis runs after the call ends; poll for up to ~40s.
  for (let i = 0; i < 20; i++) {
    const res = await fetch(`${BASE}/${id}`, { headers, cache: "no-store" });
    const convo = await res.json();
    const d = convo.analysis?.data_collection_results;
    if (convo.status === "done" && d) {
      const v = (k: string) => d[k]?.value;
      const rationale = (k: string) => d[k]?.rationale ?? "";
      const critical = String(v("critical_failure") ?? "").trim();
      return finalise({
        categories: KEYS.map((k, idx) => ({ name: CATEGORIES[idx], score: Number(v(k) ?? 0), max: 20, evidence: rationale(k) })),
        tactics_used: String(v("tactics_used") ?? "")
          .split(/\n|;/).filter(Boolean)
          .map((t) => ({ tactic: t.trim(), quote: "", why_suspicious: "" })),
        red_flags_spotted: [],
        red_flags_missed: [],
        critical_failures: critical && !/^none$/i.test(critical) ? [critical] : [],
        biggest_mistake: String(v("biggest_mistake") ?? ""),
        safer_responses: [],
        advice: String(v("advice") ?? "").split(/\n|;/).map((s) => s.trim()).filter(Boolean),
        provider: "elevenlabs",
      });
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error("ElevenLabs analysis not ready in time");
}
