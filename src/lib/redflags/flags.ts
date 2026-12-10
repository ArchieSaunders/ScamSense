/**
 * Live red flags shown as badges during a call.
 * Source 1: ElevenLabs client tool `flag_red_flag` (forwarded by Anam).
 * Source 2: keyword fallback on the caller's lines, so badges still show if the tool never fires.
 */
export type FlagType =
  | "urgency"
  | "impersonation"
  | "asks_for_info"
  | "money_transfer"
  | "threat"
  | "secrecy"
  | "too_good_to_be_true"
  | "unusual_payment";

export interface RedFlag {
  type: FlagType;
  label: string;
  emoji: string;
  quote?: string;
  source: "agent" | "transcript";
  at: number; // seconds since call start (or epoch ms if unknown)
}

export const FLAG_META: Record<FlagType, { label: string; emoji: string; tip: string }> = {
  urgency: { label: "Urgency", emoji: "⏱️", tip: "Pressure to act right now is a classic scam tactic." },
  impersonation: { label: "Impersonation", emoji: "🎭", tip: "Anyone can claim to be your bank, HMRC or the police." },
  asks_for_info: { label: "Asks for info", emoji: "🔑", tip: "Real organisations never ask for PINs, passwords or one-time codes." },
  money_transfer: { label: "Move your money", emoji: "💸", tip: "No bank will ever ask you to move money to a 'safe account'." },
  threat: { label: "Threats", emoji: "⚠️", tip: "Threats of arrest, fines or frozen accounts are designed to scare you." },
  secrecy: { label: "Secrecy", emoji: "🤫", tip: "Being told not to tell anyone is a major warning sign." },
  too_good_to_be_true: { label: "Too good to be true", emoji: "🎁", tip: "Guaranteed high returns don't exist." },
  unusual_payment: { label: "Unusual payment", emoji: "🎟️", tip: "Gift cards, crypto or vouchers are never a legitimate way to pay." },
};

const ALIASES: Record<string, FlagType> = {
  urgency: "urgency", urgent: "urgency", pressure: "urgency", time_pressure: "urgency",
  impersonation: "impersonation", authority: "impersonation", identity: "impersonation",
  asks_for_info: "asks_for_info", info: "asks_for_info", personal_info: "asks_for_info", credentials: "asks_for_info", otp: "asks_for_info", code: "asks_for_info",
  money_transfer: "money_transfer", transfer: "money_transfer", safe_account: "money_transfer", payment: "money_transfer",
  threat: "threat", threats: "threat", fear: "threat",
  secrecy: "secrecy", secret: "secrecy", isolation: "secrecy",
  too_good_to_be_true: "too_good_to_be_true", returns: "too_good_to_be_true", greed: "too_good_to_be_true",
  unusual_payment: "unusual_payment", gift_cards: "unusual_payment", crypto: "unusual_payment",
};

/** Map whatever the agent sends (e.g. "Asks for info", "URGENCY") to a known flag type. */
export function normaliseFlagType(raw: unknown): FlagType | null {
  if (typeof raw !== "string") return null;
  const k = raw.trim().toLowerCase().replace(/[^a-z]+/g, "_").replace(/^_|_$/g, "");
  return ALIASES[k] ?? null;
}

const PATTERNS: [FlagType, RegExp][] = [
  ["urgency", /\b(right now|immediately|urgent(ly)?|straight away|as soon as possible|asap|within (the next )?\d+ (minutes|hours)|before it'?s too late|no time|quickly|today|now|before \d{1,2}(:\d{2})?\s?(am|pm)|by end of (the )?day)\b|\bescalat/i],
  ["impersonation", /\b(calling from|this is .{0,30}(bank|hmrc|police|fraud (team|department))|fraud (team|department)|security team|hmrc|hm revenue|revenue (and|&) customs|tax office)\b/i],
  ["asks_for_info", /\b(pin|password|one[- ]time (code|passcode)|security code|verification code|card number|sort code|account number|date of birth|cvv|long card number|the code (we|i) (just )?sent)\b/i],
  ["money_transfer", /\b(safe account|transfer (your|the) (money|funds)|move (your|the) (money|funds)|secure account)\b/i],
  ["threat", /\b(arrest(ed)?|warrant|prosecut|court|frozen|freeze your|legal action|fine of|penalt)/i],
  ["secrecy", /\b(don'?t tell|do not tell|keep this (between us|confidential|quiet)|tell no one|not discuss)\b/i],
  ["too_good_to_be_true", /\b(guaranteed (return|profit)|double your|risk[- ]free|\d{2,3}% (return|profit))/i],
  ["unusual_payment", /\b(gift cards?|itunes|steam cards?|bitcoin|crypto(currency)?|vouchers?)\b/i],
];

/** Keyword fallback: which flags does a caller line raise? */
export function detectFlags(text: string): FlagType[] {
  return PATTERNS.filter(([, re]) => re.test(text)).map(([t]) => t);
}

export function makeFlag(type: FlagType, source: RedFlag["source"], at: number, quote?: string): RedFlag {
  const m = FLAG_META[type];
  return { type, label: m.label, emoji: m.emoji, source, at, quote: quote?.slice(0, 160) };
}

/** sessionStorage key the results page can read (array of RedFlag). */
export const RED_FLAGS_STORAGE_KEY = "scamsense:redflags";

export function loadRedFlags(): RedFlag[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(sessionStorage.getItem(RED_FLAGS_STORAGE_KEY) || "[]");
  } catch {
    return [];
  }
}
