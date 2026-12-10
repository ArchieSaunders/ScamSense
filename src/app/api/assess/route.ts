import { NextResponse } from "next/server";
import { getScenario } from "@/lib/scenarios";
import { assess, type TranscriptLine } from "@/lib/scoring";

export async function POST(req: Request) {
  const { scenarioId, transcript } = (await req.json()) as { scenarioId: string; transcript: TranscriptLine[] };
  const scenario = getScenario(scenarioId);
  if (!scenario) return NextResponse.json({ error: "Unknown scenario" }, { status: 400 });
  const result = await assess(scenario, transcript ?? []);
  return NextResponse.json(result);
}
