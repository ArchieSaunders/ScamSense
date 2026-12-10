import { SCENARIOS } from "@/lib/scenarios";
import CallClient from "./CallClient";

// Page needs the URL param before rendering; a blocking route is fine here.
export const instant = false;

export function generateStaticParams() {
  return SCENARIOS.map((s) => ({ scenario: s.id }));
}

export default async function CallPage({
  params,
  searchParams,
}: {
  params: Promise<{ scenario: string }>;
  searchParams: Promise<{ mystery?: string }>;
}) {
  const { scenario } = await params;
  const { mystery } = await searchParams;
  // /call/bank?mystery=1 → app secretly picks a genuine or scam call; user gives a verdict at the end.
  return <CallClient scenarioId={scenario} mystery={mystery === "1"} />;
}
