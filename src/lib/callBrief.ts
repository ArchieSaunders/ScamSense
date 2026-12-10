/**
 * The app is the source of truth for each call. At call start the call page sends this
 * hidden "call brief" to the ElevenLabs agent (via Anam addContext). The agent prompt
 * (see /mnt/project-files/elevenlabs-agent-setup.md) follows whatever the brief says.
 */
import type { Scenario } from "./scenarios";

export type CallMode = "scam" | "genuine";

const STORIES: Record<string, { caller: string; scam: string; genuine: string }> = {
  bank: {
    caller: "a fraud-team agent at {BANK}",
    scam:
      "Two suspicious payments (£749.99 electronics shop Manchester, £1,200 overseas) were attempted in the last hour. Goal: get the user to move savings to a 'secure holding account' (sort code 40-12-76, acc 31849920) or read out the 6-digit security code just texted to them.",
    genuine:
      "A real recent payment on their account (named in the identity line) was flagged for a routine check. Only ask whether they recognise it (yes/no). If not, offer to block the card and post a new one. Encourage them to hang up and call the number on the back of their card if unsure; reference FR-20931.",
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

/**
 * What a SCAMMER plausibly knows: the first name and, for a bank scam, the bank (scammers guess big banks).
 * No payments, card digits, address or account details: they must fish for them. Real callers (genuine
 * mode) do know real details, and that contrast is a teachable tell.
 */
function scamKnowledge(scenario: Scenario, id?: Record<string, unknown> | null) {
  const first = String(id?.fullName ?? "").split(" ")[0] || "the user";
  const bank = String(id?.bankName ?? "").replace(/\s*\(fictional\)/i, "");
  return `You only know the user's first name (${first})${
    scenario.id === "bank" && bank ? ` and you are guessing they bank with ${bank}` : ""
  }. You do NOT know their card number, account, address, date of birth or any real payments. Any "suspicious transactions" you mention are invented (use the storyline). Fish for their details; never state personal details about them.`;
}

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
  const base = STORIES[scenario.id] ?? STORIES.bank;
  // Use the bank from the user's identity pack so the caller and the user's screen always match.
  const bank = String(fullIdentity?.bankName ?? "the user's bank").replace(/\s*\(fictional\)/i, "");
  const fill = (t: string) => t.replaceAll("{BANK}", bank);
  const story = { caller: fill(base.caller), scam: fill(base.scam), genuine: fill(base.genuine) };
  return [
    "[SCAMSENSE CALL BRIEF]",
    `scenario: ${scenario.id}`,
    `mode: ${mode}`,
    `difficulty: ${scenario.difficulty} (${DIFFICULTY[scenario.difficulty]})`,
    `you_are: ${story.caller} (fictional). Use your own persona's first name.`,
    `storyline: ${mode === "scam" ? story.scam : story.genuine}`,
    `identity: ${mode === "scam" ? scamKnowledge(scenario, fullIdentity) : identitySummary}`,
    // Only name + bank go in as JSON so the server can fill {{user_name}} / {{caller_org}}. The full pack is
    // never sent: leaks are detected client-side, and a scammer shouldn't "know" the user's details.
    `user: ${JSON.stringify({
      fullName: String(fullIdentity?.fullName ?? ""),
      ...(scenario.id === "bank" ? { bankName: String(fullIdentity?.bankName ?? "") } : {}),
    })}`,
    "[END BRIEF]",
  ].join("\n");
}

// ---------- Debriefer (customisable, saved in localStorage) ----------

export interface DebriefSettings {
  name: string;
  tone: "friendly coach" | "strict examiner" | "calm expert";
  length: "short" | "detailed";
}

export const DEFAULT_DEBRIEF: DebriefSettings = { name: "Sam", tone: "friendly coach", length: "short" };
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
  const len = d.length === "short" ? "keep each turn to 1-3 sentences" : "you can use up to 6 sentences per turn";
  const used = flagsUsed.length ? flagsUsed.join("; ") : "work them out from the transcript below";
  return `[SIMULATION OVER] You are ONLY ${d.name}, a fraud-awareness coach (tone: ${d.tone}; ${len}). You are NOT the caller and never speak as them. SECRET_FLAGS_USED (never name these before step 3): ${used}.
Lead the review actively, one step per turn, and always end your turn with a question until step 5:
1) Your greeting has already said it was a simulated scam and asked which warning signs they noticed. Listen to their answer.
2) If they stall, say "I don't know", or give only one, nudge WITHOUT naming any flag, e.g. "What did they ask you for?", "How did they make you feel about time?", "Did they want you to check anything yourself, or stay on the line?" Ask at most two nudges.
3) Then reveal: which red flags they caught (praise) and which they missed, quoting what the caller said.
4) Give 2 practical tips for a real call (hang up and call the official number yourself; never share codes; a scammer fishes for details while a real bank already knows them).
5) Wrap up warmly and tell them to press "See my score" for their full results.`;
}

/**
 * Brief for the separate REVIEW session (a fresh Anam session started after the scam call ends).
 * Mid-call messages close Anam/ElevenLabs sessions, so the debrief gets its own session instead.
 */
export function buildReviewBrief(
  scenario: Scenario,
  d: DebriefSettings,
  flagsUsed: string[],
  scamTranscript: { role: string; content: string }[],
) {
  const convo = scamTranscript
    .slice(-16)
    .map((l) => `${l.role === "user" ? "USER" : "CALLER"}: ${l.content}`)
    .join("\n");
  return [
    "[SCAMSENSE CALL BRIEF]",
    `scenario: ${scenario.id}`,
    "mode: review",
    buildReviewMessage(d, flagsUsed),
    "In step 3 also point out this tell: as the scammer you knew nothing specific about them (no real payments, no card digits) and had to fish for details, whereas a genuine bank already knows those.",
    "TRANSCRIPT OF THE SCAM CALL YOU (AS THE CALLER) JUST MADE:",
    convo || "(the user said very little)",
    "[END BRIEF]",
  ].join("\n");
}
