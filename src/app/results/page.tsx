"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getScenario } from "@/lib/scenarios";
import RedFlagsSummary from "@/components/RedFlagsSummary";
import type { Assessment, TranscriptLine } from "@/lib/scoring/types";

interface Last {
  scenarioId: string;
  transcript: TranscriptLine[];
  result: Assessment;
  seconds: number;
}

const tone = (pct: number) => (pct >= 75 ? "bg-emerald-500" : pct >= 50 ? "bg-amber-500" : "bg-red-500");

export default function ResultsPage() {
  const [data, setData] = useState<Last | null>(null);
  useEffect(() => {
    const raw = sessionStorage.getItem("scamsense:last");
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (raw) setData(JSON.parse(raw));
  }, []);

  if (!data) {
    return (
      <main className="flex flex-1 flex-col items-center justify-center gap-4 p-10">
        <p>No simulation results yet.</p>
        <Link href="/" className="rounded-full bg-blue-600 px-6 py-2">Start a simulation</Link>
      </main>
    );
  }

  const { result: r, scenarioId } = data;
  const scenario = getScenario(scenarioId);
  const ringColor = r.score >= 75 ? "#10b981" : r.score >= 50 ? "#f59e0b" : "#ef4444";

  return (
    <main className="mx-auto w-full max-w-5xl space-y-8 p-6 md:p-10">
      <header className="flex flex-col items-center gap-6 rounded-3xl border border-white/10 bg-slate-900/60 p-8 md:flex-row">
        <div
          className="flex h-40 w-40 shrink-0 items-center justify-center rounded-full"
          style={{ background: `conic-gradient(${ringColor} ${r.score * 3.6}deg, #1e293b 0deg)` }}
        >
          <div className="flex h-32 w-32 flex-col items-center justify-center rounded-full bg-slate-950">
            <span className="text-4xl font-bold">{r.score}</span>
            <span className="text-xs text-slate-400">/ 100</span>
          </div>
        </div>
        <div>
          <p className="text-sm uppercase tracking-widest text-slate-400">Scam awareness assessment · {scenario?.title}</p>
          <h1 className="mt-2 text-2xl font-semibold">Biggest mistake</h1>
          <p className="mt-1 text-lg text-slate-300">{r.biggest_mistake}</p>
          {r.critical_failures.length > 0 && (
            <p className="mt-3 rounded-lg bg-red-500/15 px-3 py-2 text-sm text-red-300">
              ⚠ Critical: {r.critical_failures.join(" · ")} (score capped at 40)
            </p>
          )}
        </div>
      </header>

      <section className="rounded-3xl border border-white/10 bg-slate-900/60 p-6">
        <h2 className="mb-4 text-lg font-semibold">Skills breakdown</h2>
        <div className="space-y-4">
          {r.categories.map((c) => {
            const pct = Math.round((c.score / c.max) * 100);
            return (
              <div key={c.name}>
                <div className="flex justify-between text-sm">
                  <span>{c.name}</span>
                  <span className="text-slate-400">{pct}%</span>
                </div>
                <div className="mt-1 h-2 rounded-full bg-slate-800">
                  <div className={`h-2 rounded-full ${tone(pct)}`} style={{ width: `${pct}%` }} />
                </div>
                <p className="mt-1 text-xs text-slate-400">{c.evidence}</p>
              </div>
            );
          })}
        </div>
      </section>

      <RedFlagsSummary />

      <div className="grid gap-6 md:grid-cols-2">
        <List title="✅ Red flags you spotted" items={r.red_flags_spotted} />
        <List title="❌ Red flags you missed" items={r.red_flags_missed} />
      </div>

      {r.tactics_used.length > 0 && (
        <section className="rounded-3xl border border-white/10 bg-slate-900/60 p-6">
          <h2 className="mb-4 text-lg font-semibold">Manipulation tactics the caller used</h2>
          <div className="space-y-4">
            {r.tactics_used.map((t, i) => (
              <div key={i} className="border-l-2 border-blue-500 pl-4">
                <p className="font-medium">{t.tactic}</p>
                {t.quote && <p className="text-sm italic text-slate-400">“{t.quote}”</p>}
                {t.why_suspicious && <p className="text-sm text-slate-300">{t.why_suspicious}</p>}
              </div>
            ))}
          </div>
        </section>
      )}

      {r.safer_responses.length > 0 && (
        <section className="rounded-3xl border border-white/10 bg-slate-900/60 p-6">
          <h2 className="mb-4 text-lg font-semibold">Safer responses</h2>
          {r.safer_responses.map((s, i) => (
            <div key={i} className="mb-3 grid gap-2 text-sm md:grid-cols-2">
              <p className="rounded-xl bg-red-500/10 p-3">You said: {s.you_said}</p>
              <p className="rounded-xl bg-emerald-500/10 p-3">Try: {s.better}</p>
            </div>
          ))}
        </section>
      )}

      <List title="Practical advice" items={r.advice} />

      <div className="flex flex-wrap gap-3">
        <Link href={`/call/${scenarioId}`} className="rounded-full bg-blue-600 px-6 py-3 font-semibold hover:bg-blue-500">Try again</Link>
        <Link href="/#scenarios" className="rounded-full border border-white/20 px-6 py-3">Choose another scenario</Link>
      </div>
      <p className="text-xs text-slate-500">
        Scored by: {r.provider}. Scores are based on what you said during the call. ScamSense is a training tool and does not guarantee fraud prevention.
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
        {items.map((x, i) => <li key={i}>{x}</li>)}
      </ul>
    </section>
  );
}
