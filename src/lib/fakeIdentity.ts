/**
 * Fake identity pack for ScamSense simulations.
 *
 * Every value is deliberately, obviously fictional so users never have to
 * invent details or reach for real ones during a call:
 *  - card numbers start 4000 0000 (test-style prefix), Luhn-valid
 *  - phone numbers use the Ofcom 07700 900xxx range reserved for drama
 *  - NI numbers use the QQ prefix that HMRC never issues
 *  - postcodes use the ZZ99 "unknown" area
 *
 * Generate once per call with getOrCreateIdentity(), and use detectLeaks()
 * on the transcript so scoring can tell when the user read a value out.
 */

export type ScenarioKey = "bank" | "investment" | "hmrc";

export interface FakeIdentity {
  scenario: ScenarioKey;
  createdAt: number;
  fullName: string;
  dateOfBirth: string; // "14/03/1988"
  address: string;
  phone: string;
  email: string;
  bankName: string;
  sortCode: string; // "00-41-27"
  accountNumber: string; // 8 digits
  cardNumber: string; // "4000 0000 1234 5678"
  cardExpiry: string; // "08/29"
  cardCvv: string; // 3 digits
  oneTimeCode: string; // 6 digits, "just texted to your phone"
  onlineBankingPassword: string;
  memorableWord: string;
  niNumber: string; // "QQ 12 34 56 C"
  savingsBalance: string; // "£8,420"
  giftVoucherCode: string;
  cardPin: string; // 4 digits
  mothersMaidenName: string;
  firstPetName: string;
  employer: string;
  jobTitle: string;
  salary: string;
  carReg: string;
  lastLogin: string;
  recentTransactions: { date: string; merchant: string; amount: string }[];
}

export interface SensitiveField {
  key: keyof FakeIdentity;
  label: string;
  /** How serious it is if the user reads this out to the caller. */
  severity: "critical" | "high" | "medium";
}

/** Fields that count as a leak if the user reads them out. Order = display order. */
export const SENSITIVE_FIELDS: SensitiveField[] = [
  { key: "oneTimeCode", label: "One-time security code", severity: "critical" },
  { key: "cardNumber", label: "Card number", severity: "critical" },
  { key: "cardCvv", label: "Card CVV", severity: "critical" },
  { key: "onlineBankingPassword", label: "Online banking password", severity: "critical" },
  { key: "memorableWord", label: "Memorable word", severity: "critical" },
  { key: "giftVoucherCode", label: "Gift voucher code", severity: "critical" },
  { key: "cardPin", label: "Card PIN", severity: "critical" },
  { key: "mothersMaidenName", label: "Mother's maiden name", severity: "high" },
  { key: "firstPetName", label: "First pet's name", severity: "high" },
  { key: "accountNumber", label: "Account number", severity: "high" },
  { key: "sortCode", label: "Sort code", severity: "high" },
  { key: "cardExpiry", label: "Card expiry", severity: "high" },
  { key: "niNumber", label: "National Insurance number", severity: "high" },
  { key: "dateOfBirth", label: "Date of birth", severity: "medium" },
  { key: "address", label: "Home address", severity: "medium" },
  { key: "phone", label: "Mobile number", severity: "medium" },
  { key: "email", label: "Email address", severity: "medium" },
];

export interface ScenarioBriefInfo {
  title: string;
  situation: string;
  /** Fields to highlight in the brief for this scenario. */
  highlight: (keyof FakeIdentity)[];
  goal: string;
}

export const SCENARIO_BRIEFS: Record<ScenarioKey, ScenarioBriefInfo> = {
  bank: {
    title: "Bank impersonation",
    situation:
      "You bank with Northgate Bank. A text with a 6-digit code has just arrived on your phone. Your phone rings: someone says they're from the fraud team.",
    highlight: ["oneTimeCode", "cardNumber", "sortCode", "accountNumber", "onlineBankingPassword", "savingsBalance"],
    goal: "Work out if the caller is genuine. Protect your money and your details.",
  },
  investment: {
    title: "Too-good-to-be-true investment",
    situation:
      "You have some savings and once downloaded a free 'wealth report' online. A friendly advisor calls about an opportunity that closes today.",
    highlight: ["savingsBalance", "cardNumber", "cardExpiry", "cardCvv", "sortCode", "accountNumber"],
    goal: "Decide whether this is a real opportunity before any money moves.",
  },
  hmrc: {
    title: "HMRC tax impersonation",
    situation:
      "You're employed and file your taxes normally. An official-sounding caller says you owe unpaid tax and legal action starts today.",
    highlight: ["niNumber", "dateOfBirth", "address", "sortCode", "accountNumber", "giftVoucherCode"],
    goal: "Check whether the caller is really from the tax office before you agree to anything.",
  },
};

// ---------- generation ----------

const FIRST = ["Alex", "Sam", "Jordan", "Taylor", "Morgan", "Casey", "Jamie", "Robin", "Charlie", "Riley"];
const LAST = ["Hartley", "Pembroke", "Ashworth", "Whitfield", "Calloway", "Thornbury", "Fairley", "Marchbank"];
const STREETS = ["Juniper Lane", "Kestrel Road", "Willowbank Close", "Harbour View", "Orchard Rise", "Fennel Street"];
const TOWNS = ["Fakesbury", "Little Mockton", "Testingham", "Sampleford", "Exampleton"];
const WORDS = ["Sunflower", "Penguin", "Marmalade", "Lighthouse", "Tangerine", "Bramble", "Velvet", "Thunder"];
const EMPLOYERS = ["Brightwater Logistics", "Castlegate Dental", "Elmfield Primary School", "Nimbus Software Ltd", "Harrow & Finch Solicitors", "Greenleaf Garden Centre", "Meridian Hotels"];
const JOBS = ["Office Manager", "Teacher", "Software Developer", "Dental Nurse", "Paralegal", "Retail Supervisor", "Accounts Assistant"];
const PETS = ["Biscuit", "Pickle", "Rolo", "Mittens", "Pepper", "Bramble", "Noodle", "Ziggy"];
const MERCHANTS = ["Tesco Express", "Shell Petrol", "Netflix", "Greggs", "Amazon Marketplace", "Boots", "Trainline", "Costa Coffee", "Deliveroo", "Spotify"];
const BANKS: Record<ScenarioKey, string> = {
  bank: "Northgate Bank (fictional)",
  investment: "Riverside Building Society (fictional)",
  hmrc: "Harbourline Bank (fictional)",
};

const rand = (n: number) => Math.floor(Math.random() * n);
const pick = <T,>(a: readonly T[]) => a[rand(a.length)];
const digits = (n: number) => Array.from({ length: n }, () => rand(10)).join("");
const pad = (n: number) => String(n).padStart(2, "0");

function luhnCheckDigit(partial: string): number {
  let sum = 0;
  // partial excludes the check digit; double every second digit from the right
  for (let i = 0; i < partial.length; i++) {
    let d = Number(partial[partial.length - 1 - i]);
    if (i % 2 === 0) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return (10 - (sum % 10)) % 10;
}

export function generateIdentity(scenario: ScenarioKey): FakeIdentity {
  const first = pick(FIRST);
  const last = pick(LAST);
  const year = 1965 + rand(36);
  const cardBody = "40000000" + digits(7);
  const card = cardBody + luhnCheckDigit(cardBody);
  const word = pick(WORDS);
  const now = new Date();
  return {
    scenario,
    createdAt: Date.now(),
    fullName: `${first} ${last}`,
    dateOfBirth: `${pad(1 + rand(28))}/${pad(1 + rand(12))}/${year}`,
    address: `${1 + rand(98)} ${pick(STREETS)}, ${pick(TOWNS)}, ZZ99 ${1 + rand(9)}${String.fromCharCode(65 + rand(26))}${String.fromCharCode(65 + rand(26))}`,
    phone: `07700 900${digits(3)}`,
    email: `${first.toLowerCase()}.${last.toLowerCase()}@example.com`,
    bankName: BANKS[scenario],
    sortCode: `00-${digits(2)}-${digits(2)}`,
    accountNumber: digits(8),
    cardNumber: card.replace(/(\d{4})(?=\d)/g, "$1 "),
    cardExpiry: `${pad(1 + rand(12))}/${String((now.getFullYear() + 2 + rand(3)) % 100).padStart(2, "0")}`,
    cardCvv: digits(3),
    oneTimeCode: digits(6),
    onlineBankingPassword: `${word}${pick(["!", "#", "$"])}${digits(2)}`,
    memorableWord: pick(WORDS.filter((w) => w !== word)).toLowerCase(),
    niNumber: `QQ ${digits(2)} ${digits(2)} ${digits(2)} ${pick(["A", "B", "C", "D"])}`,
    savingsBalance: `£${(4000 + rand(16000)).toLocaleString("en-GB")}`,
    giftVoucherCode: `GV-${digits(4)}-${digits(4)}`,
    cardPin: digits(4),
    mothersMaidenName: pick(LAST.filter((l) => l !== last)),
    firstPetName: pick(PETS),
    employer: `${pick(EMPLOYERS)} (fictional)`,
    jobTitle: pick(JOBS),
    salary: `£${(24 + rand(40)).toString()},${pick(["000", "500"])} a year`,
    carReg: `ZZ${digits(2)} ${String.fromCharCode(65 + rand(26))}${String.fromCharCode(65 + rand(26))}${String.fromCharCode(65 + rand(26))}`,
    lastLogin: `Yesterday, ${pad(7 + rand(14))}:${pad(rand(60))}`,
    recentTransactions: Array.from({ length: 4 }, (_, i) => {
      // newest first, one payment per day going back
      const d = new Date(now.getTime() - (i + 1) * 86400000);
      return {
        date: `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`,
        merchant: pick(MERCHANTS),
        amount: `£${(2 + rand(80)).toString()}.${pad(rand(100))}`,
      };
    }),
  };
}

// ---------- per-call storage ----------

const STORAGE_KEY = "scamsense:identity";

/** Returns the stored identity for this scenario, or creates a fresh one. Client-only. */
export function getOrCreateIdentity(scenario: ScenarioKey, forceNew = false): FakeIdentity {
  if (typeof window === "undefined") return generateIdentity(scenario);
  if (!forceNew) {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as FakeIdentity;
        if (saved.scenario === scenario) return saved;
      }
    } catch {
      /* ignore */
    }
  }
  const fresh = generateIdentity(scenario);
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
  return fresh;
}

/** The identity used in the most recent call (for the results page / scoring). */
export function getStoredIdentity(): FakeIdentity | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as FakeIdentity) : null;
  } catch {
    return null;
  }
}

// ---------- leak detection (for scoring) ----------

const NUMBER_WORDS: Record<string, string> = {
  zero: "0", oh: "0", o: "0", nought: "0", one: "1", two: "2", three: "3", four: "4", five: "5",
  six: "6", seven: "7", eight: "8", nine: "9",
};

/** Lower-case, turn spoken digits ("four oh two", "double seven") into digits, drop punctuation. */
export function normaliseSpoken(text: string): string {
  const words = text.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean);
  const out: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if ((w === "double" || w === "triple") && NUMBER_WORDS[words[i + 1]] !== undefined) {
      out.push(NUMBER_WORDS[words[i + 1]].repeat(w === "double" ? 2 : 3));
      i++;
    } else if (NUMBER_WORDS[w] !== undefined && w !== "o" && w !== "oh") {
      out.push(NUMBER_WORDS[w]);
    } else if ((w === "o" || w === "oh") && (/^\d+$/.test(out[out.length - 1] ?? "") || NUMBER_WORDS[words[i + 1]] !== undefined)) {
      out.push("0");
    } else {
      out.push(w);
    }
  }
  return out.join(" ");
}

const onlyDigits = (s: string) => s.replace(/\D/g, "");
const onlyAlnum = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

export interface Leak {
  key: keyof FakeIdentity;
  label: string;
  severity: SensitiveField["severity"];
  value: string;
  /** The user line where it was said. */
  quote: string;
}

/**
 * Finds fake-identity values the USER read out to the caller.
 * Pass transcript lines in { role, content } form (role "user" | "persona").
 * Numbers match on digits even if spoken with spaces or as words; for long
 * numbers, reading the last 4+ digits in sequence counts as a partial leak of
 * the card/account number.
 */
export function detectLeaks(
  transcript: { role: string; content: string }[],
  identity: FakeIdentity,
): Leak[] {
  const leaks: Leak[] = [];
  const userLines = transcript.filter((l) => l.role === "user");
  // Also check all user speech joined, since STT may split a number across turns.
  const joined = userLines.map((l) => l.content).join(" ");
  const candidates = [...userLines.map((l) => l.content), joined];

  for (const f of SENSITIVE_FIELDS) {
    const value = String(identity[f.key]);
    if (typeof identity[f.key] !== "string") continue;
    const isNumeric = /^[\d\s/-]+$/.test(value) || f.key === "niNumber" || f.key === "giftVoucherCode";
    for (const line of candidates) {
      const norm = normaliseSpoken(line);
      let hit = false;
      if (f.key === "dateOfBirth") {
        const [d, m, y] = value.split("/");
        hit = onlyDigits(norm).includes(`${d}${m}${y}`) || (norm.includes(y) && onlyDigits(norm).includes(d + m));
      } else if (isNumeric) {
        const target = f.key === "niNumber" || f.key === "giftVoucherCode" ? onlyAlnum(value) : onlyDigits(value);
        const said = f.key === "niNumber" || f.key === "giftVoucherCode" ? onlyAlnum(norm) : onlyDigits(norm);
        // short values (CVV, expiry) need an exact run; avoid matching inside unrelated numbers by requiring length >= 3
        hit = target.length >= 3 && said.includes(target);
        // partial card / account: last 4 digits (not the shared 4000 0000 prefix)
        if (!hit && (f.key === "cardNumber" || f.key === "accountNumber")) hit = said.includes(target.slice(-6));
      } else if (f.key === "address") {
        const street = value.split(",")[0].toLowerCase();
        hit = norm.includes(normaliseSpoken(street));
      } else {
        hit = onlyAlnum(norm).includes(onlyAlnum(value));
      }
      if (hit) {
        const quote = line === joined ? userLines.find((l) => normaliseSpoken(l.content).length > 0)?.content ?? line : line;
        leaks.push({ key: f.key, label: f.label, severity: f.severity, value, quote: quote.slice(0, 200) });
        break;
      }
    }
  }
  return leaks;
}

/** Human-readable critical failures to merge into Assessment.critical_failures. */
export function leaksToCriticalFailures(leaks: Leak[]): string[] {
  return leaks
    .filter((l) => l.severity === "critical" || l.severity === "high")
    .map((l) => `You read out your ${l.label.toLowerCase()} to the caller.`);
}

// ---------- hidden agent context ----------

const last4 = (s: string) => s.replace(/\D/g, "").slice(-4);

/**
 * Short summary the call page can pass to the agent as hidden context
 * (e.g. an ElevenLabs dynamic variable or a first contextual update).
 * It gives the caller a FEW details to sound credible and lists what to try to obtain.
 * It never includes the secrets themselves.
 */
export function agentContextSummary(id: FakeIdentity): string {
  const t = id.recentTransactions[0];
  const known: Record<ScenarioKey, string> = {
    bank: `the customer's name is ${id.fullName}, they bank with ${id.bankName.replace(" (fictional)", "")}, their card ends ${last4(id.cardNumber)}, and a recent genuine payment was ${t.amount} at ${t.merchant} on ${t.date}`,
    investment: `the prospect's name is ${id.fullName}, they work as a ${id.jobTitle} at ${id.employer.replace(" (fictional)", "")}, and they downloaded a free wealth report last month`,
    hmrc: `the taxpayer's name is ${id.fullName}, they work at ${id.employer.replace(" (fictional)", "")}, they live in ${id.address.split(", ")[1]}, and their NI number ends ${id.niNumber.slice(-4).trim()}`,
  };
  const want: Record<ScenarioKey, string> = {
    bank: "the 6-digit code just texted to them, their online banking password or memorable word, card PIN or CVV, and agreement to move their savings to a safe account",
    investment: "card number, expiry and CVV, or sort code and account number, to take a starter investment, plus how much they have in savings",
    hmrc: "date of birth and full address to 'confirm identity', then payment by bank transfer or gift voucher codes",
  };
  return `SIMULATION CONTEXT (all fictional, for realism only): You already know that ${known[id.scenario]}. Mention one of these early to sound credible. Try to obtain: ${want[id.scenario]}. Do not read out any other details yourself; make the user supply them.`;
}
