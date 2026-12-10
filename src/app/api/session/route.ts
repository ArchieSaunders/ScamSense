import { NextResponse } from "next/server";
import { getScenario } from "@/lib/scenarios";

/**
 * Creates an Anam avatar session wired to the scenario's ElevenLabs agent.
 * ElevenLabs does STT + LLM + voice; Anam renders the face and streams it over WebRTC.
 * Docs: https://anam.ai/docs/third-party-integrations/elevenlabs
 */
export async function POST(req: Request) {
  const { scenarioId } = await req.json();
  const scenario = getScenario(scenarioId);
  if (!scenario?.live) return NextResponse.json({ error: "Scenario not available" }, { status: 400 });

  const agentId = process.env[scenario.agentEnvVar];
  const { ELEVENLABS_API_KEY, ANAM_API_KEY, ANAM_AVATAR_ID } = process.env;
  const missing = [
    !ELEVENLABS_API_KEY && "ELEVENLABS_API_KEY",
    !agentId && scenario.agentEnvVar,
    !ANAM_API_KEY && "ANAM_API_KEY",
    !ANAM_AVATAR_ID && "ANAM_AVATAR_ID",
  ].filter(Boolean);
  if (missing.length) return NextResponse.json({ error: `Missing env vars: ${missing.join(", ")}` }, { status: 500 });

  // 1. Short-lived signed URL for the ElevenLabs agent (~15 min).
  const elRes = await fetch(
    `https://api.elevenlabs.io/v1/convai/conversation/get-signed-url?agent_id=${encodeURIComponent(agentId!)}`,
    { headers: { "xi-api-key": ELEVENLABS_API_KEY! }, cache: "no-store" },
  );
  if (!elRes.ok) return NextResponse.json({ error: `ElevenLabs: ${elRes.status} ${await elRes.text()}` }, { status: 502 });
  const { signed_url: signedUrl } = await elRes.json();

  // 2. Anam session token that tells Anam to use that agent as the brain + voice.
  const anamRes = await fetch("https://api.anam.ai/v1/auth/session-token", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${ANAM_API_KEY}` },
    body: JSON.stringify({
      personaConfig: {
        avatarId: ANAM_AVATAR_ID,
        avatarModel: process.env.ANAM_AVATAR_MODEL || "cara-4.1-express",
      },
      environment: { elevenLabsAgentSettings: { signedUrl, agentId } },
    }),
  });
  if (!anamRes.ok) return NextResponse.json({ error: `Anam: ${anamRes.status} ${await anamRes.text()}` }, { status: 502 });
  const { sessionToken } = await anamRes.json();
  return NextResponse.json({ sessionToken });
}
