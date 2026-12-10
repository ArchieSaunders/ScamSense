import { ScenarioPicker } from "@/components/landing/ScenarioPicker";

const STEPS = [
  { title: "Pick a scenario", body: "Choose a realistic scam call, from a fake bank fraud team to a pushy investment advisor." },
  { title: "Take the call", body: "Talk to an AI caller that adapts, escalates and pushes back, just like a real scammer." },
  { title: "Get your score", body: "See which red flags you caught, which you missed, and what to say next time." },
];

const WARNING_SIGNS = [
  "Urgency and time pressure",
  "Impersonating trusted organisations",
  "Requests for codes or PINs",
  "Unusual payment methods",
  "Discouraging you from checking",
  "Unrealistic promises",
];

const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300";

export default function Home() {
  return (
    <div
      className="flex min-h-full flex-1 flex-col"
      style={{
        // Own background so the page doesn't show the body gradient tiling every viewport height.
        background:
          "radial-gradient(1200px 600px at 20% -10%, #1e3a8a33, transparent) no-repeat, radial-gradient(900px 500px at 110% 10%, #0891b222, transparent) no-repeat, #070b17",
      }}
    >
      <header className="border-b border-white/5">
        <nav aria-label="Main" className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-6 py-4">
          <a href="#top" className={`flex items-center gap-2 rounded-md text-base font-semibold tracking-tight text-white ${focusRing}`}>
            <span
              aria-hidden="true"
              className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-sky-400 to-indigo-500 text-sm font-bold text-slate-950"
            >
              S
            </span>
            ScamSense
          </a>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/30 bg-amber-300/10 px-3 py-1 text-xs font-medium text-amber-200">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-amber-300" />
            Educational simulation
          </span>
        </nav>
      </header>

      <main id="top" className="flex-1">
        {/* Hero */}
        <section className="mx-auto w-full max-w-6xl px-6 pb-16 pt-16 text-center md:pb-24 md:pt-24">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-sky-300">Scam-call training simulator</p>
          <h1 className="mx-auto mt-5 max-w-3xl text-4xl font-bold leading-[1.1] tracking-tight text-white sm:text-5xl md:text-6xl">
            ScamSense
          </h1>
          <p className="mx-auto mt-4 max-w-3xl text-2xl font-semibold leading-snug tracking-tight sm:text-3xl">
            <span className="text-slate-200">Don&apos;t learn about scams. </span>
            <span className="bg-gradient-to-r from-sky-300 to-indigo-300 bg-clip-text text-transparent">Experience them.</span>
          </p>
          <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-slate-400 sm:text-lg">
            Practise recognising scam calls in a safe, controlled environment with an AI caller, then get a personalised
            assessment of how you did.
          </p>
          <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <a
              href="#scenarios"
              className={`inline-flex items-center gap-2 rounded-lg bg-sky-500 px-6 py-3 text-base font-semibold text-slate-950 shadow-lg shadow-sky-500/20 transition hover:bg-sky-400 ${focusRing}`}
            >
              Start a simulation
              <span aria-hidden="true">↓</span>
            </a>
            <a
              href="#how-it-works"
              className={`inline-flex items-center rounded-lg border border-white/10 px-6 py-3 text-base font-medium text-slate-200 transition hover:bg-white/5 ${focusRing}`}
            >
              How it works
            </a>
          </div>
        </section>

        {/* How it works */}
        <section id="how-it-works" aria-labelledby="how-heading" className="scroll-mt-6 border-y border-white/5 bg-slate-950/40">
          <div className="mx-auto w-full max-w-6xl px-6 py-14">
            <h2 id="how-heading" className="text-sm font-semibold uppercase tracking-wider text-slate-400">
              How it works
            </h2>
            <ol className="mt-6 grid gap-4 md:grid-cols-3">
              {STEPS.map((step, i) => (
                <li key={step.title} className="flex gap-4 rounded-xl border border-white/10 bg-slate-900/60 p-5">
                  <span
                    aria-hidden="true"
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-sky-400/30 bg-sky-400/10 text-sm font-semibold text-sky-200"
                  >
                    {i + 1}
                  </span>
                  <div>
                    <h3 className="font-semibold text-white">{step.title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-slate-400">{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>

            <h2 className="mt-12 text-sm font-semibold uppercase tracking-wider text-slate-400">Warning signs you&apos;ll learn to spot</h2>
            <ul className="mt-4 flex flex-wrap gap-2">
              {WARNING_SIGNS.map((sign) => (
                <li
                  key={sign}
                  className="rounded-full border border-rose-300/20 bg-rose-400/5 px-3 py-1.5 text-sm text-rose-100/90"
                >
                  {sign}
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Scenario picker */}
        <section id="scenarios" aria-labelledby="scenarios-heading" className="mx-auto w-full max-w-6xl scroll-mt-6 px-6 py-16 md:py-20">
          <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
            <div>
              <h2 id="scenarios-heading" className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                Choose a scenario
              </h2>
              <p className="mt-2 text-slate-400">Each call lasts about three minutes. Use a quiet room and allow microphone access.</p>
            </div>
            <p className="text-sm text-amber-200/80">Never share real personal or banking details during a call.</p>
          </div>
          <ScenarioPicker />
        </section>
      </main>

      <footer className="border-t border-white/5 bg-slate-950/60">
        <div className="mx-auto w-full max-w-6xl px-6 py-8 text-sm leading-relaxed text-slate-400">
          <p className="font-medium text-slate-300">ScamSense is an educational simulation.</p>
          <p className="mt-2">
            All banks, firms, people, case numbers and account details are fictional. ScamSense is not affiliated with any
            bank, HMRC, or employer. Never share real personal or financial details during a simulation.
          </p>
          <p className="mt-2">
            If you think you&apos;ve been targeted by a real scam, hang up and contact your bank using the number on the back
            of your card.
          </p>
        </div>
      </footer>
    </div>
  );
}
