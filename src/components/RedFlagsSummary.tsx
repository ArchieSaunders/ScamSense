"use client";

import { useEffect, useState } from "react";
import { FLAG_META, loadRedFlags, type RedFlag } from "@/lib/redflags/flags";

const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

/** Results-page timeline of the red flags raised live during the call. */
export default function RedFlagsSummary() {
  const [flags, setFlags] = useState<RedFlag[]>([]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFlags(loadRedFlags().sort((a, b) => a.at - b.at));
  }, []);
  if (!flags.length) return null;
  return (
    <section className="rounded-3xl border border-red-500/30 bg-red-950/30 p-6">
      <h2 className="mb-4 text-lg font-semibold">🚩 Red flags raised during your call</h2>
      <ol className="space-y-3">
        {flags.map((f) => (
          <li key={f.type} className="flex gap-3">
            <span className="w-12 shrink-0 font-mono text-xs text-slate-400">{mmss(f.at)}</span>
            <div>
              <p className="font-medium">
                {f.emoji} {f.label}
              </p>
              {f.quote && <p className="text-sm italic text-slate-400">“{f.quote}”</p>}
              <p className="text-sm text-slate-300">{FLAG_META[f.type]?.tip}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
