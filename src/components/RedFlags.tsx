"use client";

import { AnamEvent } from "@anam-ai/js-sdk";
import type { AnamClient } from "@anam-ai/js-sdk";
import { useEffect, useRef, useState } from "react";
import type { TranscriptLine } from "@/lib/scoring/types";
import {
  FLAG_META,
  RED_FLAGS_STORAGE_KEY,
  detectFlags,
  makeFlag,
  normaliseFlagType,
  type FlagType,
  type RedFlag,
} from "@/lib/redflags/flags";

/** Name of the ElevenLabs client tool. Must match the dashboard exactly. */
export const RED_FLAG_TOOL = "flag_red_flag";

interface Props {
  client: AnamClient | null;
  /** Live transcript, used for the keyword fallback. Optional. */
  transcript?: TranscriptLine[];
  /** Seconds since the call started, stamped on each flag. */
  seconds?: number;
  /** Called whenever the list changes (e.g. to include in the assess payload). */
  onChange?: (flags: RedFlag[]) => void;
  className?: string;
}

/**
 * Live red-flag badges. Drop it inside the avatar <section> (it positions itself absolutely),
 * or pass className to place it elsewhere. Each flag type shows once; the newest pulses.
 * Also writes the flags to sessionStorage["scamsense:redflags"] for the results page.
 */
export default function RedFlags({ client, transcript, seconds = 0, onChange, className }: Props) {
  const [flags, setFlags] = useState<RedFlag[]>([]);
  const [fresh, setFresh] = useState<FlagType | null>(null);
  const secondsRef = useRef(seconds);
  const scannedRef = useRef(0);
  const onChangeRef = useRef(onChange);

  useEffect(() => {
    secondsRef.current = seconds;
    onChangeRef.current = onChange;
  });

  function add(type: FlagType, source: RedFlag["source"], quote?: string) {
    setFlags((prev) => {
      const existing = prev.find((f) => f.type === type);
      // Agent flags win over keyword flags (they carry a better quote).
      if (existing && !(existing.source === "transcript" && source === "agent")) return prev;
      const next = [...prev.filter((f) => f.type !== type), makeFlag(type, source, secondsRef.current, quote)];
      return next;
    });
    setFresh(type);
  }

  // New call: reset.
  useEffect(() => {
    if (!client) return;
    sessionStorage.removeItem(RED_FLAGS_STORAGE_KEY);
    scannedRef.current = 0;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFlags([]);
  }, [client]);

  // Source 1: ElevenLabs client tool via Anam.
  useEffect(() => {
    if (!client) return;
    const handle = (args: Record<string, unknown> | undefined) => {
      const type = normaliseFlagType(args?.flag_type ?? args?.type ?? args?.flag);
      if (type) add(type, "agent", typeof args?.quote === "string" ? args.quote : undefined);
      return type;
    };
    const unregister = client.registerToolCallHandler(RED_FLAG_TOOL, {
      onStart: async (p) => {
        const type = handle(p.arguments);
        return type ? `ok: ${type} shown` : "ignored: unknown flag_type";
      },
    });
    return unregister;
  }, [client]);

  // Debug aid: log every tool call so Archi can see the exact name the agent uses.
  useEffect(() => {
    if (!client) return;
    const log = (p: { toolName: string; toolType: string; arguments: Record<string, unknown> }) =>
      console.info("[RedFlags] tool call:", p.toolName, p.toolType, p.arguments);
    client.addListener(AnamEvent.TOOL_CALL_STARTED, log);
    return () => client.removeListener(AnamEvent.TOOL_CALL_STARTED, log);
  }, [client]);

  // Source 2: keyword fallback on new caller lines.
  useEffect(() => {
    if (!transcript) return;
    // The latest line may still be growing, so rescan it each time but only advance past finished lines.
    const start = Math.max(0, scannedRef.current);
    for (let i = start; i < transcript.length; i++) {
      const l = transcript[i];
      if (l.role !== "persona") continue;
      for (const t of detectFlags(l.content)) add(t, "transcript", l.content);
    }
    scannedRef.current = Math.max(0, transcript.length - 1);
  }, [transcript]);

  // Persist + notify.
  useEffect(() => {
    if (flags.length) sessionStorage.setItem(RED_FLAGS_STORAGE_KEY, JSON.stringify(flags));
    onChangeRef.current?.(flags);
  }, [flags]);

  useEffect(() => {
    if (!fresh) return;
    const t = setTimeout(() => setFresh(null), 2500);
    return () => clearTimeout(t);
  }, [fresh]);

  if (!flags.length) return null;

  return (
    <div
      className={className ?? "pointer-events-none absolute left-4 top-14 z-10 flex max-w-[60%] flex-col items-start gap-2"}
      aria-live="polite"
    >
      {flags.map((f) => (
        <div
          key={f.type}
          title={FLAG_META[f.type].tip}
          className={`pointer-events-auto flex items-center gap-2 rounded-full border border-red-400/40 bg-red-600/85 px-3 py-1 text-sm font-semibold text-white shadow-lg backdrop-blur transition-all ${
            fresh === f.type ? "scale-110 animate-pulse ring-2 ring-red-300" : ""
          }`}
        >
          <span>🚩</span>
          <span>{f.label}</span>
          <span aria-hidden>{f.emoji}</span>
        </div>
      ))}
      {fresh && (
        <p className="max-w-xs rounded-lg bg-black/60 px-3 py-1 text-xs text-red-100">{FLAG_META[fresh].tip}</p>
      )}
    </div>
  );
}
