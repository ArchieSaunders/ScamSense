import Link from "next/link";
import { SCENARIOS } from "@/lib/scenarios";

const diffColor = { Beginner: "text-emerald-300", Intermediate: "text-amber-300", Advanced: "text-red-300" };

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-6xl px-6">
      <nav className="flex items-center justify-between py-6">
        <span className="text-lg font-semibold tracking-tight">🛡️ ScamSense</span>
        <span className="text-xs text-slate-500">Educational simulation · Not affiliated with any bank or government body</span>
      </nav>

      <section className="py-20 text-center md:py-28">
        <p className="text-sm uppercase tracking-[0.3em] text-blue-300">AI scam-call simulator</p>
        <h1 className="mx-auto mt-4 max-w-3xl text-5xl font-bold leading-tight md:text-6xl">
          Don&apos;t learn about scams.{" "}
          <span className="bg-gradient-to-r from-blue-400 to-cyan-300 bg-clip-text text-transparent">Experience them.</span>
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-lg text-slate-400">
          Take a live video call with an AI scammer that adapts to everything you say. Then get a personalised
          assessment of the red flags you caught, the ones you missed, and what to say next time.
        </p>
        <Link href="#scenarios" className="mt-10 inline-block rounded-full bg-blue-600 px-8 py-4 text-lg font-semibold hover:bg-blue-500">
          Start a simulation
        </Link>
        <div className="mx-auto mt-16 grid max-w-3xl gap-6 text-left md:grid-cols-3">
          {[
            ["🎭", "Realistic", "Lifelike AI video caller with a natural voice"],
            ["🧠", "Adaptive", "Pushes back, escalates and reacts to your doubts"],
            ["📊", "Explainable", "Every score is backed by what you actually said"],
          ].map(([icon, t, d]) => (
            <div key={t} className="rounded-2xl border border-white/10 bg-white/5 p-5">
              <div className="text-2xl">{icon}</div>
              <p className="mt-2 font-semibold">{t}</p>
              <p className="text-sm text-slate-400">{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="scenarios" className="pb-24">
        <h2 className="text-2xl font-semibold">Choose a scenario</h2>
        <p className="mt-1 text-slate-400">All callers, companies and data are fictional. Never share real details.</p>
        <div className="mt-6 grid gap-6 md:grid-cols-3">
          {SCENARIOS.map((s) => {
            const card = (
              <div
                className={`flex h-full flex-col rounded-3xl border p-6 transition ${
                  s.live ? "border-blue-500/40 bg-slate-900/70 hover:border-blue-400 hover:bg-slate-900" : "border-white/10 bg-slate-900/40 opacity-60"
                }`}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className={diffColor[s.difficulty]}>{s.difficulty}</span>
                  {!s.live && <span className="rounded-full bg-white/10 px-2 py-0.5">Coming soon</span>}
                </div>
                <h3 className="mt-3 text-xl font-semibold">{s.title}</h3>
                <p className="mt-2 flex-1 text-sm text-slate-400">{s.blurb}</p>
                {s.live && <span className="mt-6 font-semibold text-blue-300">Take the call →</span>}
              </div>
            );
            return s.live ? <Link key={s.id} href={`/call/${s.id}`}>{card}</Link> : <div key={s.id}>{card}</div>;
          })}
        </div>
      </section>
    </main>
  );
}
