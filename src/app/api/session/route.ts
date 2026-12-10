import { NextResponse } from "next/server";
import { getScenario } from "@/lib/scenarios";

/**
 * Creates an Anam avatar session wired to the scenario's ElevenLabs agent.
 * ElevenLabs does STT + LLM + voice; Anam renders the face and streams it over WebRTC.
 *
 * Mode 1 (simplest): ANAM_PERSONA_ID = a persona saved in Anam Lab that is already
 *   linked to the ElevenLabs agent. Only ANAM_API_KEY + ANAM_PERSONA_ID are required.
 * Mode 2: build the session from ANAM_AVATAR_ID + ElevenLabs agent ID + signed URL.
 * Docs: https://anam.ai/docs/api-reference/sessions/create-session-token
 */
const ANAM_URL = "https://api.anam.ai/v1/auth/session-token";

async function anamToken(body: unknown) {
  const res = await fetch(ANAM_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.ANAM_API_KEY}` },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  return { ok: res.ok, status: res.status, text };
}

export async function POST(req: Request) {
  const { scenarioId, callBrief, mode } = (await req.json()) as { scenarioId: string; callBrief?: string; mode?: string };
  const scenario = getScenario(scenarioId);
  if (!scenario?.live) return NextResponse.json({ error: "Scenario not available" }, { status: 400 });

  // One agent can serve every scenario: the per-scenario ID wins, else the bank/default one.
  const agentId =
    process.env[scenario.agentEnvVar] || process.env.ELEVENLABS_AGENT_ID_BANK || process.env.ELEVENLABS_AGENT_ID;
  // ElevenLabs dynamic variables: the agent prompt must reference {{call_brief}} (and may use {{scenario}}, {{call_mode}}).
  const dynamicVariables = {
    call_brief: callBrief || `[SCAMSENSE CALL BRIEF]\nscenario: ${scenario.id}\nmode: scam\n[END BRIEF]`,
    scenario: scenario.id,
    call_mode: mode === "genuine" ? "genuine" : "scam",
  };
  const { ELEVENLABS_API_KEY, ANAM_API_KEY, ANAM_AVATAR_ID } = process.env;
  // Per-scenario persona (ANAM_PERSONA_ID_BANK) falls back to ANAM_PERSONA_ID.
  // ANAM_PERSONA_IDS = comma list of caller personas; one is picked at random per call.
  const pool = (process.env[`ANAM_PERSONA_IDS_${scenario.id.toUpperCase()}`] || process.env.ANAM_PERSONA_IDS || "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
  const personaId =
    (pool.length ? pool[Math.floor(Math.random() * pool.length)] : "") ||
    process.env[`ANAM_PERSONA_ID_${scenario.id.toUpperCase()}`] ||
    process.env.ANAM_PERSONA_ID;

  if (!ANAM_API_KEY) return NextResponse.json({ error: "Missing env var: ANAM_API_KEY" }, { status: 500 });

  // ---- Mode 1: saved Anam persona (already linked to ElevenLabs in Anam Lab) ----
  if (personaId) {
    const attempts: unknown[] = [];
    // If we know the agent ID, pass it explicitly (Anam mints the signed URL itself)...
    if (agentId && !pool.length)
      attempts.push({ personaConfig: { personaId }, environment: { elevenLabsAgentSettings: { agentId, dynamicVariables } } });
    // ...otherwise / if rejected, rely on the persona's own Lab configuration.
    attempts.push({ personaConfig: { personaId } });

    let last = { status: 0, text: "" };
    for (const body of attempts) {
      const r = await anamToken(body);
      if (r.ok)
        return NextResponse.json({
          sessionToken: JSON.parse(r.text).sessionToken,
          briefVia: (body as { environment?: unknown }).environment ? "dynamic_variables" : "none",
        });
      console.error("[session] Anam rejected", JSON.stringify(body), r.status, r.text);
      last = r;
    }
    return NextResponse.json({ error: `Anam: ${last.status} ${last.text}` }, { status: 502 });
  }

  // ---- Mode 2: avatar ID + ElevenLabs agent ----
  const missing = [
    !ELEVENLABS_API_KEY && "ELEVENLABS_API_KEY",
    !agentId && scenario.agentEnvVar,
    !ANAM_AVATAR_ID && "ANAM_AVATAR_ID (or set ANAM_PERSONA_ID)",
  ].filter(Boolean);
  if (missing.length) return NextResponse.json({ error: `Missing env vars: ${missing.join(", ")}` }, { status: 500 });

  const elRes = await fetch(
    `https://api.elevenlabs.io/v1/convai/conversation/get-signed-url?agent_id=${encodeURIComponent(agentId!)}`,
    { headers: { "xi-api-key": ELEVENLABS_API_KEY! }, cache: "no-store" },
  );
  if (!elRes.ok) return NextResponse.json({ error: `ElevenLabs: ${elRes.status} ${await elRes.text()}` }, { status: 502 });
  const { signed_url: signedUrl } = await elRes.json();

  const r = await anamToken({
    personaConfig: { avatarId: ANAM_AVATAR_ID, avatarModel: process.env.ANAM_AVATAR_MODEL || "cara-4.1-express" },
    environment: { elevenLabsAgentSettings: { signedUrl, agentId, dynamicVariables } },
  });
  if (!r.ok) return NextResponse.json({ error: `Anam: ${r.status} ${r.text}` }, { status: 502 });
  return NextResponse.json({ sessionToken: JSON.parse(r.text).sessionToken, briefVia: "dynamic_variables" });
}
