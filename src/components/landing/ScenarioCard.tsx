import Link from "next/link";
import type { Scenario } from "@/lib/scenarios";

const DIFFICULTY_STYLES: Record<Scenario["difficulty"], string> = {
  Beginner: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
  Intermediate: "border-amber-400/30 bg-amber-400/10 text-amber-300",
  Advanced: "border-rose-400/30 bg-rose-400/10 text-rose-300",
};

interface Props {
  scenario: Scenario;
  selected?: boolean;
  onSelect?: (id: Scenario["id"]) => void;
}

export function ScenarioCard({ scenario: s, selected = false, onSelect }: Props) {
  const titleId = `scenario-${s.id}-title`;

  return (
    <article
      aria-labelledby={titleId}
      className={`relative flex h-full flex-col rounded-2xl border p-6 transition ${
        selected
          ? "border-sky-400/70 bg-gradient-to-b from-slate-800 to-slate-900 shadow-lg shadow-sky-500/10 ring-1 ring-sky-400/40"
          : s.live
          ? "border-white/10 bg-gradient-to-b from-slate-800/80 to-slate-900/80 shadow-lg shadow-black/30 hover:border-sky-400/40"
          : "border-white/5 bg-slate-900/40"
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <span
          className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${DIFFICULTY_STYLES[s.difficulty]}`}
        >
          {s.difficulty}
        </span>
        {s.live ? (
          <span className="flex items-center gap-1.5 text-xs font-medium text-emerald-300">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
            Available
          </span>
        ) : (
          <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-xs font-medium text-slate-300">
            Coming soon
          </span>
        )}
      </div>

      <h3 id={titleId} className={`mt-4 text-xl font-semibold ${s.live ? "text-white" : "text-slate-300"}`}>
        {s.title}
      </h3>
      <p className="mt-1 text-sm text-sky-200/80">{s.caller}</p>
      <p className="mt-3 text-sm leading-relaxed text-slate-400">{s.blurb}</p>

      <div className="mt-5">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Tactics used</p>
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {s.tactics.map((t) => (
            <li key={t} className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 text-xs text-slate-300">
              {t}
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-auto pt-6">
        {s.live && onSelect ? (
          <button
            type="button"
            onClick={() => onSelect(s.id)}
            aria-pressed={selected}
            aria-controls="scenario-brief"
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-sky-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-sky-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
          >
            {selected ? "Selected" : "Choose scenario"}
            <span aria-hidden="true">{selected ? "✓" : "→"}</span>
          </button>
        ) : s.live ? (
          <Link
            href={`/call/${s.id}`}
            aria-label={`Start call: ${s.title}`}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-sky-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-sky-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
          >
            Start call
            <span aria-hidden="true">→</span>
          </Link>
        ) : (
          <span
            aria-disabled="true"
            className="inline-flex w-full cursor-not-allowed items-center justify-center rounded-lg border border-white/10 px-4 py-2.5 text-sm font-medium text-slate-500"
          >
            Coming soon
          </span>
        )}
      </div>
    </article>
  );
}
