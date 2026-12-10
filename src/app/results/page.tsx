"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getScenario } from "@/lib/scenarios";
import type { Assessment, TranscriptLine } from "@/lib/scoring/types";
import RedFlagsSummary from "@/components/RedFlagsSummary";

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
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem("scamsense:last");
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (raw) setData(JSON.parse(raw));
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
  const ringColor = r.score >= 75 ? "#10b981" : r.score >= 50 ? "#f59e0b" : "#ef4444";
  const g = grade(r.score);
  const userTurns = transcript.filter((l) => l.role === "user").length;
  const list = <T,>(x: T[] | undefined) => (Array.isArray(x) ? x : []);

  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 p-6 md:p-10">
      <p className="text-center text-xs uppercase tracking-widest text-slate-500">
        Educational simulation · {mystery ? "mystery call" : scenarioId === "investment" ? "fictional investment firm" : scenarioId === "hmrc" ? "impersonated tax office" : "fictional bank"} · no real details were collected
      </p>

      {mystery && (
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
      )}

      {genuine && (
        <section className={card}>
          <h2 className="mb-3 text-lg font-semibold">How a genuine bank behaves</h2>
          <ul className="list-disc space-y-1 pl-5 text-sm text-slate-300">
            <li>No pressure or countdowns. You can take your time.</li>
            <li>Never asks for one-time codes, your PIN, password or full card number.</li>
            <li>Never asks you to move money to a “safe account”.</li>
            <li>Happy for you to hang up and call back on the number on your card.</li>
          </ul>
          <p className="mt-3 text-sm text-slate-400">
            Even with a real bank, hanging up and calling back is never the wrong move. The scam-scoring below still shows how
            safely you handled the call.
          </p>
        </section>
      )}

      <header className={`${card} flex flex-col items-center gap-6 md:flex-row md:p-8`}>
        <div
          className="flex h-40 w-40 shrink-0 items-center justify-center rounded-full"
          style={{ background: `conic-gradient(${ringColor} ${r.score * 3.6}deg, #1e293b 0deg)` }}
        >
          <div className="flex h-32 w-32 flex-col items-center justify-center rounded-full bg-slate-950">
            <span className="text-4xl font-bold">{r.score}</span>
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
          {list(r.critical_failures).length > 0 && (
            <p className="mt-3 rounded-lg bg-red-500/15 px-3 py-2 text-sm text-red-300">
              ⚠ Critical safety failure: {r.critical_failures.join(" · ")}. Score capped at 40.
            </p>
          )}
        </div>
      </header>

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

      <List title="Practical advice" items={list(r.advice)} />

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

      <div className="flex flex-wrap gap-3">
        <Link href={`/call/${scenarioId}`} className="rounded-full bg-blue-600 px-6 py-3 font-semibold hover:bg-blue-500">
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
