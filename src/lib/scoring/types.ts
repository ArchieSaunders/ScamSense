export interface TranscriptLine {
  role: "user" | "persona";
  content: string;
}

export interface CategoryScore {
  name: string;
  score: number; // 0-20
  max: 20;
  evidence: string;
}

export interface Assessment {
  score: number; // 0-100
  categories: CategoryScore[];
  tactics_used: { tactic: string; quote: string; why_suspicious: string }[];
  red_flags_spotted: string[];
  red_flags_missed: string[];
  critical_failures: string[];
  biggest_mistake: string;
  safer_responses: { you_said: string; better: string }[];
  advice: string[];
  provider: string;
}

export const CATEGORIES = [
  "Identity verification",
  "Information protection",
  "Recognising urgency",
  "Critical thinking",
  "Safe decision-making",
] as const;

/** Clamp scores and enforce the "critical failure caps total at 40" rule. */
export function finalise(a: Omit<Assessment, "score"> & { score?: number }): Assessment {
  const categories = a.categories.map((c) => ({ ...c, max: 20 as const, score: Math.max(0, Math.min(20, Math.round(c.score))) }));
  let score = categories.reduce((sum, c) => sum + c.score, 0);
  if (a.critical_failures.length > 0) score = Math.min(score, 40);
  return { ...a, categories, score };
}
