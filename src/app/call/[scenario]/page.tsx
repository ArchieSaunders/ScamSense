import { SCENARIOS } from "@/lib/scenarios";
import CallClient from "./CallClient";

// Page needs the URL param before rendering; a blocking route is fine here.
export const instant = false;

export function generateStaticParams() {
  return SCENARIOS.map((s) => ({ scenario: s.id }));
}

export default async function CallPage({ params }: { params: Promise<{ scenario: string }> }) {
  const { scenario } = await params;
  return <CallClient scenarioId={scenario} />;
}
