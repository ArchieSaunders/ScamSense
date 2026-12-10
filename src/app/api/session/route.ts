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
const CALLER_ORG: Record<string, string> = {
  bank: "your bank's fraud team",
  investment: "Apex Growth Partners",
  hmrc: "HM Revenue and Customs",
};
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
  const { scenarioId, callBrief, mode, callerOrg, openingLine } = (await req.json()) as {
    scenarioId: string;
    callBrief?: string;
    mode?: string; // "scam" | "genuine" | "review" (review = fresh session straight into the debrief)
    callerOrg?: string; // overrides {{caller_org}} in the first message (used for the review session)
    openingLine?: string; // full {{opening_line}} (the agent's First message should be just "{{opening_line}}")
  };
  const scenario = getScenario(scenarioId);
  if (!scenario?.live) return NextResponse.json({ error: "Scenario not available" }, { status: 400 });

  // One agent can serve every scenario: the per-scenario ID wins, else the bank/default one.
  const agentId =
    process.env[scenario.agentEnvVar] || process.env.ELEVENLABS_AGENT_ID_BANK || process.env.ELEVENLABS_AGENT_ID;
  // ElevenLabs dynamic variables: the agent prompt must reference {{call_brief}} (and may use {{scenario}}, {{call_mode}}).
  // The user's own (fictional) bank from the identity pack, so the bank caller matches the card on screen.
  const bankName = callBrief?.match(/"bankName":"([^"]+)"/)?.[1]?.replace(/\s*\(fictional\)/, "");
  const dynamicVariables = {
    call_brief: callBrief || `[SCAMSENSE CALL BRIEF]\nscenario: ${scenario.id}\nmode: scam\n[END BRIEF]`,
    scenario: scenario.id,
    call_mode: mode === "genuine" || mode === "review" ? mode : "scam",
    // For the agent's First message, e.g. "Hello, is that {{user_name}}? I'm calling from {{caller_org}}."
    // The opening line then proves at once that the variables reached ElevenLabs.
    user_name: (callBrief?.match(/"fullName":"([^"]+)"/)?.[1] || "").split(" ")[0] || "there",
    caller_org:
      callerOrg ||
      (scenario.id === "bank" && bankName ? `the fraud team at ${bankName}` : CALLER_ORG[scenario.id] || "your bank"),
    opening_line: "",
  };
  // Agent First message = "{{opening_line}}": callers get the usual opener, the review session a coach opener.
  dynamicVariables.opening_line =
    openingLine || `Hello, is that ${dynamicVariables.user_name}? I'm calling from ${dynamicVariables.caller_org}.`;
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

  // Signed URL for the ElevenLabs agent (Anam's documented path: signedUrl + agentId + dynamicVariables).
  // Without it Anam may fall back to the persona's own Lab link and silently drop dynamicVariables.
  async function signedUrlFor(id: string) {
    if (!ELEVENLABS_API_KEY) return undefined;
    const r = await fetch(
      `https://api.elevenlabs.io/v1/convai/conversation/get-signed-url?agent_id=${encodeURIComponent(id)}`,
      { headers: { "xi-api-key": ELEVENLABS_API_KEY }, cache: "no-store" },
    );
    if (!r.ok) {
      console.error("[session] ElevenLabs signed URL failed", r.status, await r.text());
      return undefined;
    }
    return (await r.json()).signed_url as string;
  }
  const debug = { scenario: scenario.id, agentIdTail: agentId?.slice(-6), personaIdTail: personaId?.slice(-6) };

  // ---- Mode 1: saved Anam persona (already linked to ElevenLabs in Anam Lab) ----
  if (personaId) {
    const attempts: unknown[] = [];
    // Always pass the agent explicitly (even with a persona pool): the voice and prompt then come from ONE agent,
    // so a persona only chooses the face. Include the signed URL when we have an ElevenLabs key.
    if (agentId) {
      const signedUrl = await signedUrlFor(agentId);
      (debug as Record<string, unknown>).signedUrl = !!signedUrl;
      attempts.push({
        personaConfig: { personaId },
        environment: { elevenLabsAgentSettings: { ...(signedUrl ? { signedUrl } : {}), agentId, dynamicVariables } },
      });
    }
    // Last resort: the persona's own Lab configuration (brief then only reaches the agent via addContext).
    attempts.push({ personaConfig: { personaId } });

    let last = { status: 0, text: "" };
    for (const body of attempts) {
      const r = await anamToken(body);
      if (r.ok) {
        const briefVia = (body as { environment?: unknown }).environment ? "dynamic_variables" : "none";
        console.log("[session]", JSON.stringify({ ...debug, briefVia }));
        return NextResponse.json({ sessionToken: JSON.parse(r.text).sessionToken, briefVia, debug });
      }
      console.error("[session] Anam rejected", JSON.stringify(body).slice(0, 300), r.status, r.text);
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
