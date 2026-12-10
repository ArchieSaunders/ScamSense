"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { SCENARIOS, type ScenarioId } from "@/lib/scenarios";
import ScenarioBrief from "@/components/ScenarioBrief";
import { ScenarioCard } from "./ScenarioCard";

const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300";

export function ScenarioPicker() {
  const [selected, setSelected] = useState<ScenarioId | null>(null);
  const briefRef = useRef<HTMLDivElement>(null);
  const scenario = SCENARIOS.find((s) => s.id === selected && s.live);

  useEffect(() => {
    if (selected) briefRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [selected]);

  return (
    <>
      <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {SCENARIOS.map((s) => (
          <ScenarioCard key={s.id} scenario={s} selected={s.id === selected} onSelect={setSelected} />
        ))}
      </div>

      <div id="scenario-brief" ref={briefRef} className="scroll-mt-6" aria-live="polite">
        {scenario && (
          <div className="mt-10 rounded-2xl border border-sky-400/30 bg-slate-950/50 p-4 sm:p-6">
            <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-sky-300">Before you answer</p>
                <h3 className="mt-1 text-xl font-semibold text-white">Read your brief: {scenario.title}</h3>
                <p className="mt-1 text-sm text-slate-400">
                  These details are made up for this call. If you choose to share anything, use these, never your own.
                </p>
              </div>
              <Link
                href={`/call/${scenario.id}`}
                className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-sky-500 px-6 py-3 text-base font-semibold text-slate-950 shadow-lg shadow-sky-500/20 transition hover:bg-sky-400 ${focusRing}`}
              >
                Start call
                <span aria-hidden="true">→</span>
              </Link>
            </div>
            <ScenarioBrief key={scenario.id} scenario={scenario.id} variant="full" />
            <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <button
                type="button"
                onClick={() => setSelected(null)}
                className={`rounded-md text-sm text-slate-400 underline-offset-2 hover:text-slate-200 hover:underline ${focusRing}`}
              >
                Choose a different scenario
              </button>
              <Link
                href={`/call/${scenario.id}`}
                className={`inline-flex items-center justify-center gap-2 rounded-lg bg-sky-500 px-6 py-3 text-base font-semibold text-slate-950 transition hover:bg-sky-400 ${focusRing}`}
              >
                I&apos;m ready, start call
                <span aria-hidden="true">→</span>
              </Link>
            </div>
          </div>
        )}
      </div>

      {/* Mystery call */}
      <div className="mt-10 flex flex-col gap-5 rounded-2xl border border-indigo-400/30 bg-gradient-to-r from-indigo-500/15 via-slate-900/60 to-sky-500/10 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
        <div>
          <span className="inline-flex rounded-full border border-indigo-300/30 bg-indigo-300/10 px-2.5 py-0.5 text-xs font-medium text-indigo-200">
            Mystery call
          </span>
          <h3 className="mt-3 text-xl font-semibold text-white">Real bank or scammer?</h3>
          <p className="mt-1 max-w-xl text-sm leading-relaxed text-slate-400">
            Take a call and decide. Some callers really are from the bank, so listen for the warning signs before you give
            your verdict.
          </p>
        </div>
        <Link
          href="/call/bank?mystery=1"
          className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-indigo-300/40 bg-indigo-400/10 px-6 py-3 text-base font-semibold text-indigo-100 transition hover:bg-indigo-400/20 ${focusRing}`}
        >
          Take a mystery call
          <span aria-hidden="true">→</span>
        </Link>
      </div>
    </>
  );
}
