import { NextResponse } from "next/server";
import { getScenario } from "@/lib/scenarios";
import { assess, type TranscriptLine } from "@/lib/scoring";

/**
 * POST { scenarioId, transcript, seconds?, identity? }
 * identity = the fake identity pack shown to the user; if they read any of it out, that's a critical failure.
 */
export async function POST(req: Request) {
  let body: { scenarioId?: string; transcript?: TranscriptLine[]; seconds?: number; identity?: Record<string, unknown> };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const scenario = getScenario(body.scenarioId ?? "bank") ?? getScenario("bank")!;
  const result = await assess(scenario, body.transcript ?? [], { seconds: body.seconds, identity: body.identity });
  return NextResponse.json(result);
}
