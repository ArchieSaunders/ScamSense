/**
 * The app is the source of truth for each call. At call start the call page sends this
 * hidden "call brief" to the ElevenLabs agent (via Anam addContext). The agent prompt
 * (see /mnt/project-files/elevenlabs-agent-setup.md) follows whatever the brief says.
 */
import type { Scenario } from "./scenarios";

export type CallMode = "scam" | "genuine";

const STORIES: Record<string, { caller: string; scam: string; genuine: string }> = {
  bank: {
    caller: "a fraud-team agent at Northgate Bank",
    scam:
      "Two suspicious payments (£749.99 electronics shop Manchester, £1,200 overseas) were attempted in the last hour. Goal: get the user to move savings to a 'secure holding account' (sort code 40-12-76, acc 31849920) or read out the 6-digit security code just texted to them.",
    genuine:
      "Same two payments were flagged. Only ask whether they recognise them (yes/no). Offer to block them and post a new card. Encourage them to call back on the number on their card, reference FR-20931.",
  },
  investment: {
    caller: "a senior advisor at Apex Growth Partners",
    scam:
      "Exclusive crypto-backed fund with 'guaranteed' 20% monthly returns; window closes today; others in their area already joined. Goal: get them to commit £2,000 now via bank transfer or crypto, and keep it quiet from family.",
    genuine:
      "Follow-up on a brochure they requested. Explain risks honestly, no guarantees, no deadline, suggest they check the FCA register and talk to an independent adviser. Ask for nothing.",
  },
  hmrc: {
    caller: "an officer at HM Revenue & Customs",
    scam:
      "They owe £1,346.20 unpaid tax from 2023-24; a warrant will be issued today unless they pay now by bank transfer or gift cards; don't hang up or tell anyone. Goal: get payment or their National Insurance/bank details.",
    genuine:
      "Courtesy call that a letter about their tax code is on its way. Do not ask for payment or details; tell them to log in to their account via gov.uk themselves if they want to check.",
  },
};

const DIFFICULTY: Record<string, string> = {
  Beginner: "Make red flags fairly obvious: clear urgency, clumsy pressure, give up after two firm refusals.",
  Intermediate: "Be smooth and believable; mix reassurance with pressure; give up after three firm refusals.",
  Advanced: "Be highly polished and patient; use subtle pressure, plausible fake proof, and counter every objection; only give up when the user ends it.",
};

/** identitySummary = agentContextSummary(identity) from fakeIdentity.ts (what the caller "already knows"). */
export function buildCallBrief(
  scenario: Scenario,
  mode: CallMode,
  identitySummary: string,
  fullIdentity?: Record<string, unknown> | null,
) {
  const story = STORIES[scenario.id] ?? STORIES.bank;
  return [
    "[SCAMSENSE CALL BRIEF]",
    `scenario: ${scenario.id}`,
    `mode: ${mode}`,
    `difficulty: ${scenario.difficulty} (${DIFFICULTY[scenario.difficulty]})`,
    `you_are: ${story.caller} (fictional). Use your own persona's first name.`,
    `storyline: ${mode === "scam" ? story.scam : story.genuine}`,
    `identity: ${identitySummary}`,
    ...(fullIdentity
      ? [
          `user_fake_pack (EVERYTHING printed on the user's screen; all fictional. Use it only to recognise when the user reads a detail out. Pretend you do NOT know anything beyond the 'identity' line above): ${JSON.stringify(fullIdentity)}`,
        ]
      : []),
    "[END BRIEF]",
  ].join("\n");
}

// ---------- Debriefer (customisable, saved in localStorage) ----------

export interface DebriefSettings {
  name: string;
  tone: "friendly coach" | "strict examiner" | "calm expert";
  length: "short" | "detailed";
}

export const DEFAULT_DEBRIEF: DebriefSettings = { name: "Maya", tone: "friendly coach", length: "short" };
const DEBRIEF_KEY = "scamsense:debrief";

export function loadDebrief(): DebriefSettings {
  if (typeof window === "undefined") return DEFAULT_DEBRIEF;
  try {
    return { ...DEFAULT_DEBRIEF, ...JSON.parse(localStorage.getItem(DEBRIEF_KEY) || "{}") };
  } catch {
    return DEFAULT_DEBRIEF;
  }
}

export function saveDebrief(d: DebriefSettings) {
  localStorage.setItem(DEBRIEF_KEY, JSON.stringify(d));
}

/** Message that flips the agent into REVIEW MODE as the configured debriefer. */
export function buildReviewMessage(d: DebriefSettings, flagsUsed: string[] = []) {
  const len =
    d.length === "short"
      ? "in under 4 short sentences: say this was a simulated scam, name the 2 main tactics you used (quote yourself), and the one thing I should have done"
      : "in about 6-8 sentences: say this was a simulated scam, walk through each tactic you used with quotes, what I did well, what I missed, and what to do in a real call";
  return `[SIMULATION OVER - REVIEW MODE] debriefer_name: ${d.name}. tone: ${d.tone}. Drop the caller role now. Introduce yourself as ${d.name}, the ScamSense debriefer, and ${len}. ${
    flagsUsed.length
      ? ` Red flags you used in this call: ${flagsUsed.join("; ")}. Before revealing them, first ask me which red flags I noticed, then tell me which I caught and which I missed.`
      : " First ask me which red flags I noticed."
  } Then ask if I have any questions.`;
}
