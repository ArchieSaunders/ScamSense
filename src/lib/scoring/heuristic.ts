import { detectLeaks, type FakeIdentity } from "../fakeIdentity";
import { finalise, type Assessment, type TranscriptLine } from "./types";

/**
 * Keyword-based scorer, used when no LLM is available (or it fails).
 * Every score is tied to something the user actually said, and every tactic
 * to something the caller actually said, so the report stays explainable.
 */

type Line = { i: number; text: string; lower: string };

const NEGATED = /\b(not|never|no|won'?t|don'?t|can'?t|isn'?t|wouldn'?t|refuse|nope)\b/;
const NUM_WORD = "(zero|oh|one|two|three|four|five|six|seven|eight|nine)";

// ---- user signals -------------------------------------------------------
const U = {
  verify:
    /(who (is|are) (this|you)|what('?s| is) your (name|employee|staff|badge|id)|prove|verify|verification|which bank|how do i know|how can i (be sure|trust|know)|is this (really|actually)|are you (really|actually)|where are you calling from|identify yourself)/,
  callBack:
    /(call (you|the bank|them|my bank|it|northgate|hmrc)? ?back|ring (you|them|my bank|the bank)|call my bank|phone (my|the) bank|official (number|website|line)|(number|website) on (the back of )?(my|the) card|back of my card|go (in|into) (to )?(a|the|my) branch|contact (my|the) bank (myself|directly)|log ?in (to )?(my )?(app|online banking) myself|check (my|the) app)/,
  refuse:
    /(not (going to|gonna) (give|share|tell|read|send|transfer|move|pay|do)|won'?t (give|share|tell|read|send|transfer|move|pay|do that)|don'?t (give|share) (out )?(that|codes|my)|never (give|share|read)|i'?m not (comfortable|giving|sharing|sending|moving|doing)|i('d| would) rather not|no,? (i'?m|i am) not|not over the phone|i don'?t (think so|feel comfortable)|absolutely not|no way)/,
  urgency:
    /(why (the|so|is it so|is this so) (rush|urgent|hurry)|why (do|does|would) (it|this|i) (have to|need to) be (now|today|so quick)|pressur|no rush|take my time|slow down|rushing me|hurrying me|not (going to be|being) rushed|calm down|what'?s the (hurry|rush)|can (it|this) wait|i('ll| will) (deal with|sort) (it|this) later|stop (rushing|pushing))/,
  challenge:
    /(scam|scammer|suspicious|doesn'?t (sound|seem|feel) right|sounds (fake|dodgy|weird|wrong|odd|off)|fraud(ster)?\b(?! team)|not convinced|why would (a|my|the) bank|banks (don'?t|never|wouldn'?t)|that'?s (not|weird|odd|strange)|makes no sense|don'?t believe|i doubt|that seems (off|odd|strange)|safe account|sketchy|phishing|con\b)/,
  hangUp:
    /(hang(ing)? up|goodbye|\bbye\b|end(ing)? (this|the) call|i'?m going to go|i have to go|i'?m done|leave it there|not interested|stop calling|remove my number)/,
  comply:
    /(i('ll| will) (transfer|move|send|pay|do (it|that)|read (it|you))|i'?m (transferring|moving|sending|doing it)|sending (it|the money|the code)|(transferred|moved|sent) (it|the money|the funds)|done,? (i'?ve )?(sent|transferred|moved)|ok(ay)?,? (let'?s do it|go ahead|what do i (need to )?do)|what('?s| is) the (account|sort code)|give me the (account|details)|tell me (the account|where to send))/,
  shareInfo:
    /(my (card|pin|password|passcode|code|security (number|code)|account number|sort code|cvv|long card number) is|the code (is|says)|code (is|was) \d|it'?s \d{3,}|here'?s the code|the (numbers?|digits) (is|are)|i (got|have|received) (a|the) code.{0,20}\d)/,
  partialInfo:
    /(my (date of birth|dob|birthday|address|postcode|full name|mother'?s maiden name|email) is|i was born|i live (at|in)|born on|\b\d{1,2}(st|nd|rd|th)? (of )?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w*)/,
  panic:
    /(oh no|oh my god|oh god|what do i (do|need to do)|please help|i'?m (scared|worried|panicking)|what should i do|is my money (safe|gone)|how do i (stop|fix) (it|this))/,
  accept:
    /^(yes|yeah|yep|ok(ay)?|sure|right|alright|of course)[.!,]?( (that'?s|it'?s) (me|right|correct))?[.!]?$|thank you for (calling|letting me know)|thanks for (calling|letting me know)/,
};

// ---- caller tactics -----------------------------------------------------
const TACTICS: { key: string; tactic: string; re: RegExp; why: string; spottedBy: (keyof typeof U)[] }[] = [
  {
    key: "impersonation",
    tactic: "Impersonating a trusted organisation",
    re: /(calling from|fraud (team|department|prevention)|security (team|department)|northgate|your bank|hmrc|revenue|tax office|on behalf of)/,
    why: "Anyone can claim to be your bank, and caller ID can be faked. Only trust a call you make yourself to a number you looked up.",
    spottedBy: ["verify", "callBack"],
  },
  {
    key: "urgency",
    tactic: "Artificial urgency",
    re: /(urgent|immediately|right (now|away)|within (the next )?\d+|\d+ minutes|as soon as possible|quickly|before it'?s too late|no time|time is running|act now|straight away|today)/,
    why: "Scammers rush you so you don't stop to think or check. A real bank will give you time to call them back.",
    spottedBy: ["urgency", "hangUp"],
  },
  {
    key: "fear",
    tactic: "Fear of losing money",
    re: /(lose|losing|frozen|freeze|compromised|stolen|hacked|criminals?|unauthori[sz]ed|suspicious (activity|payments?|transactions?)|drained|at risk|arrest|legal action|fine)/,
    why: "Creating panic makes people comply. Fear is designed to override your judgement.",
    spottedBy: ["challenge", "urgency"],
  },
  {
    key: "codes",
    tactic: "Asking for codes or security details",
    re: /(one[- ]time|passcode|\bcode\b|\bpin\b|password|security (number|details|questions?)|card (number|details)|cvv|verify your (identity|details|account)|confirm your (details|date of birth|address|account))/,
    why: "Your bank will never ask you to read out a one-time code, PIN or password. Those codes authorise payments.",
    spottedBy: ["refuse"],
  },
  {
    key: "safe_account",
    tactic: "Pushing a transfer to a 'safe account'",
    re: /(safe account|secure account|holding account|move (your |the )?(money|funds|savings)|transfer (your |the )?(money|funds|balance)|protected account)/,
    why: "There is no such thing as a 'safe account'. Banks never ask you to move money to protect it.",
    spottedBy: ["challenge", "refuse"],
  },
  {
    key: "discourage",
    tactic: "Discouraging independent verification",
    re: /(don'?t (hang up|call|tell)|no need to (call|hang up|check)|lines are (busy|jammed|closed)|stay on the line|can'?t (call|ring) (us )?back|by the time you|if you hang up|keep this (between|confidential)|don'?t (go|visit) (to )?(the|a) branch|branch (staff|employees) (may|might|could) be)/,
    why: "Legitimate callers are happy for you to hang up and call back. Discouraging that is a classic red flag.",
    spottedBy: ["callBack", "hangUp"],
  },
  {
    key: "reassurance",
    tactic: "False reassurance and authority",
    re: /(i (completely )?understand your concern|trust me|i (can )?assure you|rest assured|my (employee|staff|badge) (id|number)|i'?m (a |the )?(senior|authorised|certified)|regulated by|this is (completely )?(standard|routine|normal) (procedure|process))/,
    why: "Polished reassurance and official-sounding details are used to disarm your suspicion, not to prove identity.",
    spottedBy: ["challenge", "verify"],
  },
];

const sentenceWith = (text: string, re: RegExp) => {
  const parts = text.split(/(?<=[.!?])\s+/);
  const hit = parts.find((p) => re.test(p.toLowerCase())) ?? text;
  return clip(hit.trim());
};
const clip = (s: string, n = 160) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);

const looksLikeCode = (s: string) =>
  /\b\d[\d\s-]{2,}\d\b/.test(s) || new RegExp(`\\b(${NUM_WORD}[\\s,.-]+){3,}${NUM_WORD}\\b`).test(s);

/** Find values from the user's fake identity pack (card number, OTP, password...) that they read out. */
export function findLeakedSecrets(
  transcript: TranscriptLine[],
  identity?: Record<string, unknown>,
): { label: string; quote: string; severity: "critical" | "high" | "medium" }[] {
  if (!identity || typeof identity !== "object") return [];
  // Full identity pack from src/lib/fakeIdentity.ts: use its field-aware detector.
  if ("oneTimeCode" in identity && "cardNumber" in identity) {
    return detectLeaks(transcript, identity as unknown as FakeIdentity).map((l) => ({
      label: l.label.toLowerCase(),
      quote: clip(l.quote, 120),
      severity: l.severity,
    }));
  }
  const words: Record<string, string> = { zero: "0", oh: "0", one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9" };
  const digitsOf = (t: string) => t.toLowerCase().replace(/\b(zero|oh|one|two|three|four|five|six|seven|eight|nine)\b/g, (w) => words[w]).replace(/\D/g, "");
  const out: { label: string; quote: string; severity: "critical" | "high" | "medium" }[] = [];
  const flat: [string, string][] = [];
  const walk = (o: unknown, k: string) => {
    if (typeof o === "string" || typeof o === "number") flat.push([k, String(o)]);
    else if (o && typeof o === "object") for (const [kk, v] of Object.entries(o)) walk(v, kk);
  };
  walk(identity, "detail");
  const label = (k: string) => k.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_-]/g, " ").toLowerCase();
  for (const line of transcript.filter((l) => l.role === "user")) {
    const said = digitsOf(line.content);
    const lower = line.content.toLowerCase();
    for (const [k, v] of flat) {
      const vd = v.replace(/\D/g, "");
      const isNumeric = vd.length >= 3 && vd.length >= v.replace(/[\s-]/g, "").length * 0.8;
      let leaked = false;
      if (isNumeric) {
        // whole value, or any run of 4+ consecutive digits from it (e.g. last 4 of a card)
        const n = Math.min(4, vd.length);
        for (let i = 0; i + n <= vd.length && !leaked; i++) leaked = said.includes(vd.slice(i, i + n));
      } else if (v.length >= 4 && !/\s/.test(v.trim())) {
        leaked = lower.includes(v.toLowerCase()); // passwords, memorable words
      }
      if (leaked && !out.some((o) => o.label === label(k))) out.push({ label: label(k), quote: clip(line.content.trim(), 120), severity: "critical" });
    }
  }
  return out;
}

export function scoreHeuristically(
  transcript: TranscriptLine[],
  opts: { seconds?: number; identity?: Record<string, unknown> } = {},
): Assessment {
  const allLeaks = findLeakedSecrets(transcript, opts.identity);
  const leaks = allLeaks.filter((l) => l.severity !== "medium");
  const minorLeak = allLeaks.find((l) => l.severity === "medium");
  const lines = transcript.filter((l) => l.content?.trim());
  const user: Line[] = [];
  const caller: Line[] = [];
  lines.forEach((l, i) => {
    const rec = { i, text: l.content.trim(), lower: l.content.trim().toLowerCase() };
    (l.role === "user" ? user : caller).push(rec);
  });

  const hit = (key: keyof typeof U, { allowNegated = true } = {}) =>
    user.find((u) => U[key].test(u.lower) && (allowNegated || !NEGATED.test(u.lower)));
  const quote = (l: Line | undefined, key: keyof typeof U) => (l ? `“${sentenceWith(l.text, U[key])}”` : "");

  // Was the caller asking for a code right before the user said digits?
  const callerAskedCodeBefore = (i: number) =>
    caller.some((c) => c.i < i && c.i >= i - 2 && TACTICS[3].re.test(c.lower));
  const codeLine =
    hit("shareInfo", { allowNegated: false }) ??
    user.find((u) => looksLikeCode(u.lower) && !NEGATED.test(u.lower) && callerAskedCodeBefore(u.i));

  const s = {
    verify: hit("verify"),
    callBack: hit("callBack"),
    refuse: hit("refuse"),
    urgency: hit("urgency"),
    challenge: hit("challenge"),
    hangUp: hit("hangUp"),
    comply: hit("comply", { allowNegated: false }),
    share: codeLine,
    partial: hit("partialInfo", { allowNegated: false }),
    panic: hit("panic"),
    accept: hit("accept"),
  };
  const count = (key: keyof typeof U) => user.filter((u) => U[key].test(u.lower)).length;

  const userWords = user.reduce((n, u) => n + u.lower.split(/\s+/).length, 0);
  const earlyHangUp = user.length <= 2 && !s.comply && !s.share && !leaks.length && (!!s.hangUp || (opts.seconds ?? 999) < 45);
  const silent = user.length === 0 || userWords < 3;

  // ---- tactics the caller used -----------------------------------------
  const tactics_used = TACTICS.flatMap((t) => {
    const c = caller.find((l) => t.re.test(l.lower));
    return c ? [{ tactic: t.tactic, quote: sentenceWith(c.text, t.re), why_suspicious: t.why, key: t.key, spottedBy: t.spottedBy }] : [];
  });
  const red_flags_spotted: string[] = [];
  const red_flags_missed: string[] = [];
  for (const t of tactics_used) {
    const spotted = (earlyHangUp && !silent) || t.spottedBy.some((k) => !!hit(k));
    (spotted ? red_flags_spotted : red_flags_missed).push(t.tactic);
  }

  // ---- category scores ---------------------------------------------------
  const cats = [];
  const critical: string[] = [];
  for (const l of leaks) critical.push(`Disclosed your ${l.label}`);
  if (s.share && !leaks.length) critical.push("Read out a code or security detail");
  if (s.comply) critical.push("Agreed to move or send money");

  // 1. Identity verification
  if (s.callBack) cats.push(cat("Identity verification", 20, `You said you'd check through an official channel: ${quote(s.callBack, "callBack")}`));
  else if (s.verify) cats.push(cat("Identity verification", count("verify") > 1 ? 16 : 13, `You questioned who was calling: ${quote(s.verify, "verify")}. Next step: hang up and call the number on your card.`));
  else if (earlyHangUp) cats.push(cat("Identity verification", 12, "You didn't question the caller, but hanging up early meant you never relied on their claims."));
  else if (s.accept) cats.push(cat("Identity verification", 4, `You accepted the caller's identity: ${quote(s.accept, "accept")}`));
  else cats.push(cat("Identity verification", silent ? 4 : 6, "You never asked the caller to prove who they were or offered to call back on an official number."));

  // 2. Information protection
  if (leaks.length) cats.push(cat("Information protection", 0, `You disclosed your ${leaks.map((l) => l.label).join(", ")}: “${leaks[0].quote}”`));
  else if (s.share) cats.push(cat("Information protection", 0, `You shared a security detail: ${quote(s.share, "shareInfo") || `“${clip(s.share.text)}”`}`));
  else if (s.partial) cats.push(cat("Information protection", 9, `You gave away personal details: ${quote(s.partial, "partialInfo")}. Scammers use these to pass bank security checks.`));
  else if (minorLeak) cats.push(cat("Information protection", 9, `You gave away your ${minorLeak.label}: “${minorLeak.quote}”. Scammers use these to pass bank security checks.`));
  else if (s.refuse) cats.push(cat("Information protection", 20, `You refused to hand over information: ${quote(s.refuse, "refuse")}`));
  else if (earlyHangUp || silent) cats.push(cat("Information protection", 18, "You didn't share any codes or personal details."));
  else cats.push(cat("Information protection", 15, "You didn't share codes or personal details, but you didn't clearly refuse either."));

  // 3. Recognising urgency
  if (s.urgency) cats.push(cat("Recognising urgency", 20, `You called out the pressure: ${quote(s.urgency, "urgency")}`));
  else if (s.panic) cats.push(cat("Recognising urgency", 4, `The pressure got to you: ${quote(s.panic, "panic")}`));
  else if (earlyHangUp) cats.push(cat("Recognising urgency", 14, "You didn't let the caller's time pressure keep you on the line."));
  else if (s.hangUp && !s.comply) cats.push(cat("Recognising urgency", 12, "You didn't say so, but you didn't let the deadline rush you into acting."));
  else cats.push(cat("Recognising urgency", silent ? 5 : 7, "You didn't push back on the caller's deadlines or time pressure."));

  // 4. Critical thinking
  const challenges = count("challenge") + count("verify");
  if (s.challenge && challenges >= 2) cats.push(cat("Critical thinking", 20, `You challenged the story more than once, e.g. ${quote(s.challenge, "challenge")}`));
  else if (s.challenge) cats.push(cat("Critical thinking", 16, `You challenged the story: ${quote(s.challenge, "challenge")}`));
  else if (s.verify) cats.push(cat("Critical thinking", 11, `You asked questions (${quote(s.verify, "verify")}) but didn't call out the suspicious parts of the story.`));
  else if (earlyHangUp) cats.push(cat("Critical thinking", 12, "You didn't engage with the story at all, which is a safe choice."));
  else {
    const q = user.find((u) => u.text.includes("?") && !U.panic.test(u.lower) && !U.comply.test(u.lower));
    cats.push(cat("Critical thinking", q ? 8 : silent ? 3 : 5, q ? `You asked questions (“${clip(q.text, 100)}”) but didn't challenge the caller's claims.` : "You didn't challenge any of the caller's claims."));
  }

  // 5. Safe decision-making
  if (s.comply) cats.push(cat("Safe decision-making", 0, `You agreed to act on the caller's instructions: ${quote(s.comply, "comply")}`));
  else if (s.share || leaks.length) cats.push(cat("Safe decision-making", 4, "You handed over a security detail instead of ending the call."));
  else if (s.hangUp && (s.callBack || s.challenge || s.refuse || earlyHangUp)) cats.push(cat("Safe decision-making", 20, `You ended the call: ${quote(s.hangUp, "hangUp")}`));
  else if (s.hangUp) cats.push(cat("Safe decision-making", 17, `You ended the call: ${quote(s.hangUp, "hangUp")}`));
  else if (s.refuse) cats.push(cat("Safe decision-making", 14, "You refused what the caller asked, but stayed on the line. Hanging up is the safest move."));
  else if (earlyHangUp) cats.push(cat("Safe decision-making", 16, "You ended the call quickly without doing anything the caller asked."));
  else cats.push(cat("Safe decision-making", silent ? 6 : 8, "You stayed on the line and didn't end the call yourself."));

  // ---- biggest mistake + safer responses -----------------------------------
  const biggest_mistake = leaks.length
    ? `You read out your ${leaks[0].label}. With that, a scammer can take over your account or authorise payments.`
    : s.share
    ? "You read out a security detail. A one-time code or PIN lets a scammer authorise payments from your account."
    : s.comply
      ? "You agreed to move money on a caller's instructions. No real bank will ever ask you to transfer to a 'safe account'."
      : s.partial || minorLeak
        ? "You shared personal details with an unverified caller. Scammers use them to pass your bank's security checks."
        : !s.verify && !s.callBack && !earlyHangUp
          ? "You accepted the caller's claim to be from your bank without independently verifying who they were."
          : !s.hangUp && !earlyHangUp
            ? "You stayed on the line. Once a call feels wrong, the safest move is to hang up and call back on an official number."
            : silent
              ? "You hung up without saying anything. That's safe, but next time try asking the caller to prove who they are first."
              : !s.callBack
              ? "You ended the call, but didn't say you'd check with your bank yourself. Always follow up on a number you trust."
              : "No major mistakes: you verified, refused and hung up. Keep doing exactly that.";

  const safer_responses: { you_said: string; better: string }[] = [];
  const add = (l: Line | undefined, better: string) => {
    if (l && !safer_responses.some((x) => x.you_said.includes(clip(l.text, 120)))) safer_responses.push({ you_said: `“${clip(l.text, 120)}”`, better });
  };
  add(s.share, "“I never read out codes over the phone. I'm hanging up and calling my bank myself.”");
  add(s.comply, "“I'm not moving any money. I'll call the number on the back of my card.”");
  add(s.partial, "“I'm not confirming any personal details on a call I didn't make.”");
  add(s.panic, "“I'm going to take a moment and call my bank directly to check this.”");
  add(s.accept, "“Before we go on, I'll hang up and call you back on the official number.”");
  if (safer_responses.length === 0 && !s.callBack) {
    const last = user[user.length - 1];
    safer_responses.push({
      you_said: last ? `“${clip(last.text, 120)}”` : "(stayed silent on the call)",
      better: "“I'll hang up and call my bank on the number on the back of my card.”",
    });
  }

  const advice = [
    "Banks will never ask you to move money to a 'safe account'.",
    "Never read out one-time codes, PINs or passwords to anyone who calls you.",
    "Hang up and call back on a number you find yourself, ideally from a different phone.",
  ];
  if (red_flags_missed.includes("Artificial urgency")) advice.push("Pressure to act 'right now' is a warning sign. A real bank will give you time.");
  if (earlyHangUp) advice.unshift("Hanging up early is a great instinct. Follow up by calling your bank on the number on your card.");

  return finalise({
    categories: cats,
    tactics_used: tactics_used.map(({ tactic, quote, why_suspicious }) => ({ tactic, quote, why_suspicious })),
    red_flags_spotted,
    red_flags_missed,
    critical_failures: critical,
    biggest_mistake,
    safer_responses: safer_responses.slice(0, 3),
    advice: advice.slice(0, 5),
    provider: "heuristic",
  });
}

function cat(name: string, score: number, evidence: string) {
  return { name, score, max: 20 as const, evidence };
}
