"use client";

import { AnamEvent, createClient } from "@anam-ai/js-sdk";
import type { AnamClient } from "@anam-ai/js-sdk";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { getScenario } from "@/lib/scenarios";
import type { Assessment, TranscriptLine } from "@/lib/scoring/types";
import { scoreHeuristically } from "@/lib/scoring/heuristic";
import RedFlags from "@/components/RedFlags";
import { detectFlags, type FlagType, type RedFlag } from "@/lib/redflags/flags";
import ScenarioBrief from "@/components/ScenarioBrief";
import {
  buildCallBrief,
  buildReviewMessage,
  DEFAULT_DEBRIEF,
  loadDebrief,
  saveDebrief,
  type CallMode,
  type DebriefSettings,
} from "@/lib/callBrief";
import { agentContextSummary, getOrCreateIdentity, type FakeIdentity, type ScenarioKey } from "@/lib/fakeIdentity";

type Status = "idle" | "connecting" | "live" | "ending" | "error";

const SPOKEN_DEBRIEF = process.env.NEXT_PUBLIC_SPOKEN_DEBRIEF === "1";

export default function CallClient({ scenarioId, mystery = false }: { scenarioId: string; mystery?: boolean }) {
  const scenario = getScenario(scenarioId);
  const router = useRouter();

  const clientRef = useRef<AnamClient | null>(null);
  const transcriptRef = useRef<TranscriptLine[]>([]);
  const finishingRef = useRef(false);
  // Fictional identity pack (shown in ScenarioBrief panel, stored in sessionStorage by fakeIdentity.ts).
  const identityRef = useRef<FakeIdentity | null>(null);
  const reviewStartRef = useRef<number | null>(null); // transcript index where coach mode began
  const [transcript, setTranscript] = useState<TranscriptLine[]>([]);
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState("");
  const [seconds, setSeconds] = useState(0);
  const secondsRef = useRef(0);
  useEffect(() => {
    secondsRef.current = seconds;
  }, [seconds]);
  const [muted, setMuted] = useState(false);
  const [reviewMode, setReviewMode] = useState(false);
  const [coachConnecting, setCoachConnecting] = useState(false);
  const flagsRef = useRef<RedFlag[]>([]); // collected silently, used for the debrief + results
  const [debrief, setDebrief] = useState<DebriefSettings>(DEFAULT_DEBRIEF);
  const [showDebriefSettings, setShowDebriefSettings] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setDebrief(loadDebrief()), 0); // client-only (localStorage)
    return () => clearTimeout(t);
  }, []);
  const updateDebrief = (patch: Partial<DebriefSettings>) => {
    const next = { ...debrief, ...patch };
    setDebrief(next);
    saveDebrief(next);
  };
  // Mystery call: secretly genuine or scam; user must give a verdict before seeing results.
  const modeRef = useRef<CallMode>("scam");
  const [awaitingVerdict, setAwaitingVerdict] = useState(false);
  // Live client for child components (e.g. red-flag badges), set once connected.
  const [client, setClient] = useState<AnamClient | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (status !== "live") return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [status]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [transcript]);

  useEffect(() => () => void clientRef.current?.stopStreaming(), []);

  if (!scenario) return <main className="p-10">Unknown scenario.</main>;

  async function answer() {
    finishingRef.current = false;
    sessionStorage.removeItem("scamsense:userFlags"); // don't carry a previous debrief's answer over
    modeRef.current = mystery && Math.random() < 0.5 ? "genuine" : "scam";
    reviewStartRef.current = null;
    setReviewMode(false);
    setStatus("connecting");
    setError("");
    try {
      // Hidden brief (scenario, mode, difficulty, fictional identity) goes to the agent as an
      // ElevenLabs dynamic variable {{call_brief}} when the session is created.
      const identity = identityRef.current ?? getOrCreateIdentity(scenarioId as ScenarioKey);
      identityRef.current = identity;
      const res = await fetch("/api/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scenarioId,
          mode: modeRef.current,
          callBrief: buildCallBrief(
            scenario!,
            modeRef.current,
            agentContextSummary(identity),
            identity as unknown as Record<string, unknown>,
          ),
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Could not start session");

      const client = createClient(body.sessionToken);
      clientRef.current = client;
      setClient(client);
      client.addListener(AnamEvent.MESSAGE_HISTORY_UPDATED, (messages) => {
        const lines = messages
          .filter((m) => m.content.trim())
          .map((m) => ({ role: m.role === "user" ? "user" : "persona", content: m.content }) as TranscriptLine);
        transcriptRef.current = lines;
        setTranscript(lines);
        // Coach has started talking after the debrief request → hide the "connecting" screen.
        const rs = reviewStartRef.current;
        if (rs !== null && lines.slice(rs).some((l) => l.role === "persona")) setCoachConnecting(false);
      });
      client.addListener(AnamEvent.CONNECTION_ESTABLISHED, () => {
        setStatus("live");
        // Backup only: if the session couldn't carry dynamic variables, try a contextual update.
        if (body.briefVia !== "dynamic_variables") {
          client.addContext(
            buildCallBrief(scenario!, modeRef.current, agentContextSummary(identity), identity as unknown as Record<string, unknown>),
          );
        }
      });
      // Fires when the agent ends the call itself (ElevenLabs "End call" tool) or the connection drops.
      client.addListener(AnamEvent.CONNECTION_CLOSED, () => {
        if (transcriptRef.current.length > 0) void hangUp();
      });
      await client.streamToVideoElement("avatar-video");
      setStatus("live");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setStatus("error");
    }
  }

  async function hangUp() {
    if (finishingRef.current) return;
    finishingRef.current = true;
    setCoachConnecting(false);
    if (!mystery) setStatus("ending"); // show "Getting your results…" straight away
    await clientRef.current?.stopStreaming().catch(() => {});
    if (mystery) {
      setAwaitingVerdict(true);
      return;
    }
    await finish();
  }

  async function finish(verdict?: CallMode) {
    setAwaitingVerdict(false);
    setStatus("ending");
    // Only score the scam part of the call, not the coach-mode debrief.
    const scored =
      reviewStartRef.current === null ? transcriptRef.current : transcriptRef.current.slice(0, reviewStartRef.current);
    // If the user named red flags out loud in the debrief, hand them to the results quiz.
    if (reviewStartRef.current !== null) {
      const spoken = new Set<FlagType>();
      transcriptRef.current
        .slice(reviewStartRef.current)
        .filter((l) => l.role === "user")
        .forEach((l) => detectFlags(l.content).forEach((t) => spoken.add(t)));
      if (spoken.size) sessionStorage.setItem("scamsense:userFlags", JSON.stringify([...spoken]));
    }
    const identity = identityRef.current as unknown as Record<string, unknown> | undefined;
    let result: Assessment;
    try {
      const res = await fetch("/api/assess", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scenarioId, transcript: scored, seconds: secondsRef.current, identity }),
      });
      if (!res.ok) throw new Error(`assess ${res.status}`);
      result = await res.json();
    } catch (e) {
      // Never lose the demo: score locally with the keyword scorer.
      console.error("[call] /api/assess failed, scoring locally", e);
      result = scoreHeuristically(scored, { seconds: secondsRef.current, identity });
    }
    sessionStorage.setItem(
      "scamsense:last",
      JSON.stringify({
        scenarioId,
        transcript: transcriptRef.current,
        result,
        seconds: secondsRef.current,
        identity: identityRef.current,
        // Present only for mystery calls. Results page: show "You said X, it was Y" (correct = verdict === actual).
        ...(mystery && verdict
          ? { mystery: { actual: modeRef.current, verdict, correct: verdict === modeRef.current } }
          : {}),
      }),
    );
    router.push("/results");
  }

  /** Ask the agent to break character and coach the user live (needs the REVIEW MODE section in the agent prompt). */
  function startReview() {
    const c = clientRef.current;
    if (!c || reviewMode) return;
    reviewStartRef.current = transcriptRef.current.length;
    setReviewMode(true);
    setCoachConnecting(true);
    const flags = [...new Set(flagsRef.current.map((f) => (f.quote ? `${f.label} ("${f.quote}")` : f.label)))];
    // Stop the scammer mid-sentence first, otherwise the request can be ignored while it talks.
    try {
      c.interruptPersona();
    } catch {}
    setTimeout(() => {
      try {
        c.sendUserMessage(buildReviewMessage(debrief, flags));
      } catch (e) {
        console.error("[call] debrief message failed", e);
      }
    }, 400);
    // If the coach hasn't spoken within 12s, don't leave the user stuck: go to the results.
    setTimeout(() => {
      const rs = reviewStartRef.current;
      if (rs !== null && !transcriptRef.current.slice(rs).some((l) => l.role === "persona")) {
        console.warn("[call] coach did not respond; going to results");
        reviewStartRef.current = transcriptRef.current.length;
        void hangUp();
      }
    }, 12000);
  }


  function toggleMute() {
    const c = clientRef.current;
    if (!c) return;
    if (muted) c.unmuteInputAudio();
    else c.muteInputAudio();
    setMuted(!muted);
  }

  const mmss = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 p-6">
      <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-center text-sm text-amber-200">
        Educational simulation. The caller is an AI, not a real bank, company or government body. Never share real details.
      </div>

      <div className="grid flex-1 gap-6 lg:grid-cols-[1fr_380px]">
        {/* Avatar */}
        <section className="relative min-h-[460px] overflow-hidden rounded-3xl border border-white/10 bg-slate-900/60 lg:min-h-0">
          <video id="avatar-video" autoPlay playsInline className="absolute inset-0 h-full w-full object-cover lg:static lg:max-h-[70vh]" />
          {status === "ending" && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-slate-950/90 backdrop-blur">
              <div className="h-12 w-12 animate-spin rounded-full border-4 border-blue-400 border-t-transparent" />
              <p className="text-lg font-semibold">Getting your results…</p>
              <p className="text-sm text-slate-400">Analysing what you said and the tactics used.</p>
            </div>
          )}
          {status !== "live" && status !== "ending" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-6 bg-slate-950/80 backdrop-blur">
              <div className="relative">
                <span className="absolute inset-0 animate-ping rounded-full bg-emerald-500/30" />
                <div className="relative flex h-24 w-24 items-center justify-center rounded-full bg-emerald-600 text-4xl">📞</div>
              </div>
              <div className="text-center">
                <p className="text-sm uppercase tracking-widest text-slate-400">Incoming call</p>
                <p className="mt-1 text-xl font-semibold">{scenario.caller}</p>
              </div>
              {status === "idle" && (
                <button onClick={answer} className="rounded-full bg-emerald-500 px-8 py-3 font-semibold text-slate-950 hover:bg-emerald-400">
                  Answer call
                </button>
              )}
              {status === "idle" && !mystery && (
                <div className="text-center text-xs text-slate-400">
                  <button onClick={() => setShowDebriefSettings((v) => !v)} className="underline hover:text-slate-200">
                    Debriefer: {debrief.name} · {debrief.tone} · {debrief.length}
                  </button>
                  {showDebriefSettings && (
                    <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                      <input
                        value={debrief.name}
                        onChange={(e) => updateDebrief({ name: e.target.value || DEFAULT_DEBRIEF.name })}
                        className="w-28 rounded-lg bg-white/10 px-2 py-1 text-slate-100"
                        aria-label="Debriefer name"
                      />
                      <select
                        value={debrief.tone}
                        onChange={(e) => updateDebrief({ tone: e.target.value as DebriefSettings["tone"] })}
                        className="rounded-lg bg-slate-800 px-2 py-1 text-slate-100"
                        aria-label="Debriefer tone"
                      >
                        <option>friendly coach</option>
                        <option>strict examiner</option>
                        <option>calm expert</option>
                      </select>
                      <select
                        value={debrief.length}
                        onChange={(e) => updateDebrief({ length: e.target.value as DebriefSettings["length"] })}
                        className="rounded-lg bg-slate-800 px-2 py-1 text-slate-100"
                        aria-label="Debrief length"
                      >
                        <option>short</option>
                        <option>detailed</option>
                      </select>
                    </div>
                  )}
                </div>
              )}
              {status === "connecting" && <p className="text-slate-300">Connecting…</p>}
              {status === "error" && (
                <div className="max-w-md text-center">
                  <p className="text-red-400">{error}</p>
                  <button onClick={answer} className="mt-3 rounded-full border border-white/20 px-6 py-2">Retry</button>
                </div>
              )}
            </div>
          )}
          {/* Red flags are collected silently (not shown) and used in the debrief + results. */}
          {status === "live" && (
            <div className="hidden" aria-hidden>
              <RedFlags client={client} transcript={transcript} seconds={seconds} onChange={(f) => (flagsRef.current = f)} />
            </div>
          )}
          {status === "live" && coachConnecting && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-slate-950/85 backdrop-blur">
              <div className="h-12 w-12 animate-spin rounded-full border-4 border-amber-400 border-t-transparent" />
              <p className="text-lg font-semibold">Connecting you to your coach {debrief.name}…</p>
              <p className="text-sm text-slate-400">The caller is dropping the act.</p>
            </div>
          )}
          {awaitingVerdict && (
            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-6 bg-slate-950/90 backdrop-blur">
              <p className="text-sm uppercase tracking-widest text-slate-400">Mystery call · your verdict</p>
              <h2 className="text-3xl font-bold">Was that call real, or a scam?</h2>
              <div className="flex gap-4">
                <button onClick={() => finish("genuine")} className="rounded-full bg-emerald-500 px-8 py-3 font-semibold text-slate-950 hover:bg-emerald-400">
                  ✅ Genuine bank
                </button>
                <button onClick={() => finish("scam")} className="rounded-full bg-red-600 px-8 py-3 font-semibold hover:bg-red-500">
                  🚩 Scam
                </button>
              </div>
            </div>
          )}
          {status === "live" && reviewMode && (
            <div className="absolute right-4 top-4 rounded-full bg-amber-500 px-3 py-1 text-sm font-semibold text-slate-950">
              Debrief with {debrief.name}: the caller has dropped the act
            </div>
          )}
          {status === "live" && (
            <div className="absolute left-4 top-4 flex items-center gap-2 rounded-full bg-black/50 px-3 py-1 text-sm">
              <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" /> {mmss}
            </div>
          )}
          <div className="absolute inset-x-0 bottom-0 flex justify-center gap-4 p-5">
            {status === "live" && (
              <>
                <button onClick={toggleMute} className="rounded-full bg-white/10 px-5 py-3 backdrop-blur hover:bg-white/20">
                  {muted ? "Unmute" : "Mute"}
                </button>
                {/* Spoken debrief is off by default: in tests, messages sent mid-call through Anam closed the
                    ElevenLabs session. Set NEXT_PUBLIC_SPOKEN_DEBRIEF=1 to show the button. */}
                {SPOKEN_DEBRIEF && !reviewMode && !mystery && (
                  <button onClick={startReview} className="rounded-full bg-amber-500/90 px-5 py-3 font-semibold text-slate-950 hover:bg-amber-400">
                    Reveal &amp; debrief
                  </button>
                )}
                <button onClick={hangUp} className="rounded-full bg-red-600 px-8 py-3 font-semibold hover:bg-red-500">
                  {reviewMode ? "See my score" : "Hang up"}
                </button>
              </>
            )}
          </div>
        </section>

        {/* Transcript */}
        <aside className="flex max-h-[60vh] flex-col lg:max-h-[75vh] rounded-3xl border border-white/10 bg-slate-900/60">
          <div className="max-h-[40vh] overflow-y-auto border-b border-white/10 p-3">
            <ScenarioBrief
              scenario={scenarioId as ScenarioKey}
              variant="panel"
              defaultOpen={status !== "live"}
              onIdentity={(id) => (identityRef.current = id)}
            />
          </div>
          <h2 className="border-b border-white/10 px-5 py-3 text-sm font-semibold uppercase tracking-wider text-slate-400">
            Live transcript
          </h2>
          <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto p-5">
            {transcript.length === 0 && <p className="text-sm text-slate-500">The conversation will appear here.</p>}
            {transcript.map((l, i) => (
              <div key={i} className={l.role === "user" ? "text-right" : ""}>
                <span
                  className={`inline-block max-w-[90%] rounded-2xl px-4 py-2 text-sm ${
                    l.role === "user" ? "bg-blue-600/80" : "bg-white/10"
                  }`}
                >
                  {l.content}
                </span>
              </div>
            ))}
          </div>
        </aside>
      </div>
    </main>
  );
}
