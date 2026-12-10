"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getScenario } from "@/lib/scenarios";
import type { Assessment, TranscriptLine } from "@/lib/scoring/types";
import RedFlagsSummary from "@/components/RedFlagsSummary";
import { FLAG_META, detectFlags, loadRedFlags, type FlagType } from "@/lib/redflags/flags";

const USER_FLAGS_KEY = "scamsense:userFlags";
const ALL_FLAGS = Object.keys(FLAG_META) as FlagType[];
/** Map free text ("he kept rushing me", spoken review answers) to flag types. */
function flagsFromText(text: string): FlagType[] {
  const out = text
    .toLowerCase()
    .split(/[,.;!?\n]| and | also /)
    .flatMap((w) => {
      const hit = ALL_FLAGS.find((t) => w.includes(FLAG_META[t].label.toLowerCase()) || w.includes(t.replace(/_/g, " ")));
      const kw = /(rush|hurry|pressur|urgen|quick|deadline|time limit|minutes)/.test(w) ? "urgency"
        : /(pretend|claim(ed|ing)? to be|impersonat|fake (bank|caller)|not really (the|my) bank|who (he|she|they) said)/.test(w) ? "impersonation"
        : /(code|pin\b|password|details|card number|personal info)/.test(w) ? "asks_for_info"
        : /(transfer|safe account|move (my|the)? ?money)/.test(w) ? "money_transfer"
        : /(threat|arrest|frozen|freeze|scare|fine\b|legal action)/.test(w) ? "threat"
        : /(secret|don.?t tell|keep it quiet)/.test(w) ? "secrecy"
        : /(too good|guaranteed|returns?\b|profit)/.test(w) ? "too_good_to_be_true"
        : /(gift ?card|crypto|voucher|bitcoin)/.test(w) ? "unusual_payment" : null;
      return [hit, kw].filter(Boolean) as FlagType[];
    });
  return Array.from(new Set(out));
}

/** Overall /100: call handling scaled to 80 + red-flag spotting out of 20 (false alarms cost half a catch). */
function combine(base: number, used: FlagType[], picked: FlagType[] | null, critical: boolean, genuine = false) {
  if (genuine && picked) {
    // Nothing to spot: full marks for no false alarms, 5 points off per false alarm.
    const spot = Math.max(0, 20 - 5 * picked.length);
    const call = Math.round(base * 0.8);
    return { total: critical ? Math.min(call + spot, 40) : call + spot, call, spot: spot as number | null };
  }
  if (!used.length || !picked) return { total: base, call: base, spot: null as number | null };
  const caught = used.filter((t) => picked.includes(t)).length;
  const fa = picked.filter((t) => !used.includes(t)).length;
  const spot = Math.round(20 * Math.max(0, Math.min(1, (caught - 0.5 * fa) / used.length)));
  const call = Math.round(base * 0.8);
  let total = call + spot;
  if (critical) total = Math.min(total, 40);
  return { total, call, spot };
}

const sigOf = (raw: string | null) => String(raw?.length ?? 0) + (raw ?? "").slice(-40);

interface Last {
  scenarioId: string;
  transcript: TranscriptLine[];
  result: Assessment;
  seconds: number;
  mystery?: { actual: "scam" | "genuine"; verdict: "scam" | "genuine"; correct: boolean };
}

const tone = (pct: number) => (pct >= 75 ? "bg-emerald-500" : pct >= 50 ? "bg-amber-500" : "bg-red-500");
const grade = (s: number) =>
  s >= 85 ? { label: "Scam-ready", color: "text-emerald-400" }
  : s >= 65 ? { label: "Good instincts, a few gaps", color: "text-emerald-300" }
  : s >= 45 ? { label: "Vulnerable", color: "text-amber-400" }
  : { label: "High risk", color: "text-red-400" };
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const card = "rounded-3xl border border-white/10 bg-slate-900/60 p-6";

export default function ResultsPage() {
  const [data, setData] = useState<Last | null>(null);
  const [used, setUsed] = useState<FlagType[]>([]);
  const [userFlags, setUserFlags] = useState<FlagType[] | null>(null);
  const [spoken, setSpoken] = useState<FlagType[]>([]);
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem("scamsense:last");
      const last: Last | null = raw ? JSON.parse(raw) : null;
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setData(last);
      // Flags the caller actually used: the live log, else keyword-detect on the caller's lines.
      let types = Array.from(new Set(loadRedFlags().map((f) => f.type)));
      if (!types.length && last?.transcript)
        types = Array.from(new Set(last.transcript.filter((l) => l.role !== "user").flatMap((l) => detectFlags(l.content))));
      // A genuine mystery call has no scam flags: the opening line's "calling from your bank" is not a red flag here.
      if (last?.mystery?.actual === "genuine") {
        types = [];
        sessionStorage.removeItem("scamsense:redflags");
      }
      setUsed(types);
      // Answers are tied to this result, so a new call asks again. A plain string[] (e.g. written by the debrief) is accepted too.
      // Spoken answers from the separate review-coach session.
      const review: TranscriptLine[] = JSON.parse(sessionStorage.getItem("scamsense:reviewTranscript") || "[]");
      const heard = Array.isArray(review)
        ? flagsFromText(review.filter((l) => l?.role === "user").map((l) => l.content).join(". "))
        : [];
      const uf = JSON.parse(sessionStorage.getItem(USER_FLAGS_KEY) || "null");
      // A plain FlagType[] comes from the debrief's own detection: use it to pre-tick the quiz, which still runs.
      if (Array.isArray(uf)) heard.push(...uf.filter((t: string) => t in FLAG_META));
      setSpoken(Array.from(new Set(heard)));
      if (uf && uf.sig === sigOf(raw)) setUserFlags(uf.flags);
    } catch {
      /* ignore bad storage */
    }
  }, []);

  if (!data?.result || !Array.isArray(data.result.categories)) {
    return (
      <main className="flex flex-1 flex-col items-center justify-center gap-4 p-10">
        <p>No simulation results yet.</p>
        <Link href="/" className="rounded-full bg-blue-600 px-6 py-2">Start a simulation</Link>
      </main>
    );
  }

  const { result: r, scenarioId, mystery, transcript = [], seconds = 0 } = data;
  const scenario = getScenario(scenarioId);
  const genuine = mystery?.actual === "genuine";
  const allPicked = userFlags ? Array.from(new Set([...userFlags, ...spoken])) : null;
  const sc = combine(r.score, used, allPicked, Array.isArray(r.critical_failures) && r.critical_failures.length > 0, genuine);
  const total = sc.total;
  const ringColor = total >= 75 ? "#10b981" : total >= 50 ? "#f59e0b" : "#ef4444";
  const g = grade(total);
  const userTurns = transcript.filter((l) => l.role === "user").length;
  const list = <T,>(x: T[] | undefined) => (Array.isArray(x) ? x : []);
  const quizPending = userFlags === null && (used.length > 0 || genuine);
  const tryHref = `/call/${scenarioId}${mystery ? "?mystery=1" : ""}`;

  const mysteryBanner = mystery && (
        <section
          className={`rounded-3xl border p-6 ${mystery.correct ? "border-emerald-500/40 bg-emerald-500/10" : "border-red-500/40 bg-red-500/10"}`}
        >
          <p className="text-sm uppercase tracking-widest text-slate-400">Mystery call</p>
          <h1 className="mt-1 text-2xl font-semibold">
            {mystery.correct
              ? `✅ Correct, it was ${mystery.actual === "scam" ? "a scam" : "a genuine bank call"}`
              : mystery.actual === "scam"
                ? "❌ That was actually a scam"
                : "❌ That was actually a genuine bank call"}
          </h1>
          <p className="mt-1 text-slate-300">You said: {mystery.verdict === "scam" ? "Scam" : "Genuine bank"}</p>
        </section>
      );

  if (userTurns === 0) {
    return (
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center gap-4 p-10 text-center">
        {mysteryBanner}
        <p className="text-4xl">🤐</p>
        <h1 className="text-2xl font-semibold">You didn&apos;t say anything, so there&apos;s nothing to score yet</h1>
        <p className="text-slate-400">
          Hanging up on an unexpected caller is never wrong. To get a full assessment, stay on the line a little and try
          challenging the caller.
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <Link href={tryHref} className="rounded-full bg-blue-600 px-6 py-3 font-semibold hover:bg-blue-500">
            Try again
          </Link>
          <Link href="/#scenarios" className="rounded-full border border-white/20 px-6 py-3">
            Choose another scenario
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 p-6 md:p-10">
      <p className="text-center text-xs uppercase tracking-widest text-slate-500">
        Educational simulation · {mystery ? "mystery call" : scenarioId === "investment" ? "fictional investment firm" : scenarioId === "hmrc" ? "impersonated tax office" : "fictional bank"} · no real details were collected
      </p>

      {mysteryBanner}

      {genuine && (
        <section className={card}>
          <h2 className="mb-3 text-lg font-semibold">How a genuine bank behaves</h2>
          <ul className="list-disc space-y-1 pl-5 text-sm text-slate-300">
            <li>No pressure or countdowns. You can take your time.</li>
            <li>Never asks for one-time codes, your PIN, password or full card number.</li>
            <li>Never asks you to move money to a “safe account”.</li>
            <li>Happy for you to hang up and call back on the number on your card.</li>
            <li>Already knows your account and recent payments, so it doesn&apos;t need to fish for details.</li>
          </ul>
          <p className="mt-3 text-sm text-slate-400">
            Even with a real bank, hanging up and calling back is never the wrong move. The scam-scoring below still shows how
            safely you handled the call.
          </p>
        </section>
      )}

{!quizPending && (
            <header className={`${card} flex flex-col items-center gap-6 md:flex-row md:p-8`}>
        <div
          className="flex h-40 w-40 shrink-0 items-center justify-center rounded-full"
          style={{ background: `conic-gradient(${ringColor} ${total * 3.6}deg, #1e293b 0deg)` }}
        >
          <div className="flex h-32 w-32 flex-col items-center justify-center rounded-full bg-slate-950">
            <span className="text-4xl font-bold">{total}</span>
            <span className="text-xs text-slate-400">/ 100</span>
          </div>
        </div>
        <div className="flex-1">
          <p className="text-sm uppercase tracking-widest text-slate-400">
            Scam awareness assessment · {scenario?.title ?? "Simulation"}
          </p>
          <p className={`mt-1 text-2xl font-semibold ${g.color}`}>{g.label}</p>
          <p className="mt-1 text-sm text-slate-400">
            Call length {fmt(seconds)} · {userTurns} {userTurns === 1 ? "reply" : "replies"} from you
          </p>
          {sc.spot !== null && (
            <p className="mt-2 text-sm text-slate-300">
              Call handling <b>{sc.call}/80</b> (your {r.score}/100 below, scaled) + red-flag spotting <b>{sc.spot}/20</b>
            </p>
          )}
          {list(r.critical_failures).length > 0 && (
            <p className="mt-3 rounded-lg bg-red-500/15 px-3 py-2 text-sm text-red-300">
              ⚠ Critical safety failure: {r.critical_failures.join(" · ")}. Score capped at 40.
            </p>
          )}
        </div>
      </header>
      )}

      {quizPending ? (
        <FlagQuiz
          initial={spoken}
          onDone={(picked) => {
            sessionStorage.setItem(USER_FLAGS_KEY, JSON.stringify({ sig: sigOf(sessionStorage.getItem("scamsense:last")), flags: picked }));
            setUserFlags(picked);
          }}
        />
      ) : (
      <>
      {(used.length > 0 || genuine) && userFlags && <FlagResults used={used} picked={allPicked ?? userFlags} />}

      <section className="rounded-3xl border border-red-500/30 bg-red-500/5 p-6">
        <h2 className="text-sm uppercase tracking-widest text-red-300">Biggest mistake</h2>
        <p className="mt-2 text-lg">{r.biggest_mistake}</p>
      </section>

      <section className={card}>
        <h2 className="mb-4 text-lg font-semibold">Skills breakdown</h2>
        <div className="space-y-5">
          {r.categories.map((c) => {
            const pct = Math.round((c.score / (c.max || 20)) * 100);
            return (
              <div key={c.name}>
                <div className="flex justify-between text-sm">
                  <span className="font-medium">{c.name}</span>
                  <span className="tabular-nums text-slate-400">
                    {c.score}/{c.max || 20}
                  </span>
                </div>
                <div className="mt-1 h-2 rounded-full bg-slate-800">
                  <div className={`h-2 rounded-full transition-all ${tone(pct)}`} style={{ width: `${pct}%` }} />
                </div>
                {c.evidence && <p className="mt-1.5 text-sm text-slate-400">{c.evidence}</p>}
              </div>
            );
          })}
        </div>
      </section>

      {list(r.safer_responses).length > 0 && (
        <section className={card}>
          <h2 className="mb-4 text-lg font-semibold">Safer responses</h2>
          {r.safer_responses.map((s, i) => (
            <div key={i} className="mb-3 grid gap-2 text-sm md:grid-cols-2">
              <p className="rounded-xl bg-red-500/10 p-3">
                <span className="block text-xs uppercase tracking-wider text-red-300">You said</span>
                {s.you_said}
              </p>
              <p className="rounded-xl bg-emerald-500/10 p-3">
                <span className="block text-xs uppercase tracking-wider text-emerald-300">Safer</span>
                {s.better}
              </p>
            </div>
          ))}
        </section>
      )}

      <RedFlagsSummary />

      <div className="grid gap-6 md:grid-cols-2">
        <List title="✅ Red flags you spotted" items={list(r.red_flags_spotted)} />
        <List title="❌ Red flags you missed" items={list(r.red_flags_missed)} />
      </div>

      {list(r.tactics_used).length > 0 && (
        <section className={card}>
          <h2 className="mb-4 text-lg font-semibold">Manipulation tactics the caller used</h2>
          <div className="space-y-4">
            {r.tactics_used.map((t, i) => (
              <div key={i} className="border-l-2 border-blue-500 pl-4">
                <p className="font-medium">{t.tactic}</p>
                {t.quote && <p className="text-sm italic text-slate-400">Caller: “{t.quote.replace(/^“|”$/g, "")}”</p>}
                {t.why_suspicious && <p className="text-sm text-slate-300">{t.why_suspicious}</p>}
              </div>
            ))}
          </div>
        </section>
      )}

      <List
        title="Practical advice"
        items={[
          ...list(r.advice),
          "A scammer usually knows little about you and fishes for details. Your real bank already knows your recent payments and never asks for codes.",
        ]}
      />

      {transcript.length > 0 && (
        <details className={card}>
          <summary className="cursor-pointer text-lg font-semibold">Full transcript</summary>
          <div className="mt-4 space-y-2 text-sm">
            {transcript.map((l, i) => (
              <p key={i} className={l.role === "user" ? "text-slate-200" : "text-slate-400"}>
                <span className="mr-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {l.role === "user" ? "You" : "Caller"}
                </span>
                {l.content}
              </p>
            ))}
          </div>
        </details>
      )}

      </>
      )}

      <div className="flex flex-wrap gap-3">
        <Link href={tryHref} className="rounded-full bg-blue-600 px-6 py-3 font-semibold hover:bg-blue-500">
          Try again
        </Link>
        <Link href="/#scenarios" className="rounded-full border border-white/20 px-6 py-3">
          Choose another scenario
        </Link>
      </div>
      <p className="text-xs text-slate-500">
        Scored by: {r.provider === "heuristic" ? "transparent keyword rules" : r.provider}. Every score is based on what you
        actually said during the call. ScamSense is a training tool and does not guarantee fraud prevention.
      </p>
    </main>
  );
}

function FlagQuiz({ onDone, initial }: { onDone: (picked: FlagType[]) => void; initial: FlagType[] }) {
  const [picked, setPicked] = useState<FlagType[]>(initial);
  const [text, setText] = useState("");
  const toggle = (t: FlagType) => setPicked((p) => (p.includes(t) ? p.filter((x) => x !== t) : [...p, t]));
  return (
    <section className="rounded-3xl border border-blue-500/40 bg-blue-500/5 p-6">
      <h2 className="text-lg font-semibold">🚩 Before your feedback: which red flags did you spot?</h2>
      <p className="mt-1 text-sm text-slate-400">
        Tick every warning sign the caller used. This is worth 20 of your 100 points, and false alarms count against you.
      </p>
      {initial.length > 0 && (
        <p className="mt-2 text-sm text-blue-300">
          Pre-ticked from what you told the coach: {initial.map((t) => FLAG_META[t].label).join(", ")}
        </p>
      )}
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        {ALL_FLAGS.map((t) => (
          <label
            key={t}
            className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm transition ${picked.includes(t) ? "border-blue-400 bg-blue-500/15" : "border-white/10 hover:border-white/30"}`}
          >
            <input type="checkbox" className="accent-blue-500" checked={picked.includes(t)} onChange={() => toggle(t)} />
            <span>
              {FLAG_META[t].emoji} {FLAG_META[t].label}
            </span>
          </label>
        ))}
      </div>
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Anything else you noticed? (optional)"
        className="mt-3 w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2 text-sm"
      />
      <button
        onClick={() => {
          // Free text can also name flags ("he kept rushing me" → urgency).
          const extra = flagsFromText(text);
          onDone(Array.from(new Set([...picked, ...extra])));
        }}
        className="mt-4 rounded-full bg-blue-600 px-6 py-3 font-semibold hover:bg-blue-500"
      >
        Show my results
      </button>
    </section>
  );
}

function FlagResults({ used, picked }: { used: FlagType[]; picked: FlagType[] }) {
  const caught = used.filter((t) => picked.includes(t));
  const missed = used.filter((t) => !picked.includes(t));
  const falseAlarms = picked.filter((t) => !used.includes(t));
  const pct = used.length ? Math.round((caught.length / used.length) * 100) : falseAlarms.length ? Math.max(0, 100 - 25 * falseAlarms.length) : 100;
  const Chip = ({ t, cls }: { t: FlagType; cls: string }) => (
    <span className={`rounded-full px-3 py-1 text-sm ${cls}`}>
      {FLAG_META[t].emoji} {FLAG_META[t].label}
    </span>
  );
  return (
    <section className="rounded-3xl border border-white/10 bg-slate-900/60 p-6">
      <div className="flex items-baseline justify-between">
        <h2 className="text-lg font-semibold">Red-flag spotting</h2>
        <span className={`text-2xl font-bold tabular-nums ${pct >= 75 ? "text-emerald-400" : pct >= 50 ? "text-amber-400" : "text-red-400"}`}>
          {used.length ? `${caught.length}/${used.length}` : falseAlarms.length ? `${falseAlarms.length} false alarm${falseAlarms.length > 1 ? "s" : ""}` : "✅ None to spot"}
        </span>
      </div>
      <div className="mt-2 h-2 rounded-full bg-slate-800">
        <div className={`h-2 rounded-full ${tone(pct)}`} style={{ width: `${pct}%` }} />
      </div>
      <div className="mt-4 space-y-3 text-sm">
        {caught.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-24 text-slate-400">Caught</span>
            {caught.map((t) => <Chip key={t} t={t} cls="bg-emerald-500/15 text-emerald-300" />)}
          </div>
        )}
        {missed.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-24 text-slate-400">Missed</span>
            {missed.map((t) => <Chip key={t} t={t} cls="bg-red-500/15 text-red-300" />)}
          </div>
        )}
        {falseAlarms.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-24 text-slate-400">False alarms</span>
            {falseAlarms.map((t) => <Chip key={t} t={t} cls="bg-slate-500/20 text-slate-300" />)}
          </div>
        )}
      </div>
      {missed.length > 0 && (
        <ul className="mt-4 list-disc space-y-1 pl-5 text-sm text-slate-300">
          {missed.map((t) => <li key={t}>{FLAG_META[t].tip}</li>)}
        </ul>
      )}
    </section>
  );
}

function List({ title, items }: { title: string; items: string[] }) {
  if (!items?.length) return null;
  return (
    <section className="rounded-3xl border border-white/10 bg-slate-900/60 p-6">
      <h2 className="mb-3 text-lg font-semibold">{title}</h2>
      <ul className="list-disc space-y-1 pl-5 text-sm text-slate-300">
        {items.map((x, i) => (
          <li key={i}>{x}</li>
        ))}
      </ul>
    </section>
  );
}
