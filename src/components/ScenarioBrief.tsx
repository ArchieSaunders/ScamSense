"use client";

import { useEffect, useState } from "react";
import {
  SCENARIO_BRIEFS,
  getOrCreateIdentity,
  type FakeIdentity,
  type ScenarioKey,
} from "@/lib/fakeIdentity";

interface Props {
  scenario: ScenarioKey;
  /** "full" = pre-call brief; "panel" = compact collapsible panel during the call. */
  variant?: "full" | "panel";
  /** Start collapsed (panel variant only). */
  defaultOpen?: boolean;
  /** Called once the identity is ready, so the call page can keep it for scoring. */
  onIdentity?: (identity: FakeIdentity) => void;
  /** Generate a fresh identity instead of reusing the stored one (e.g. on "New call"). */
  fresh?: boolean;
  /** Replace the scenario title (e.g. "Mystery call", so the header doesn't give the answer away). */
  titleOverride?: string;
}

const ROWS: { key: keyof FakeIdentity; label: string; group: "you" | "bank" | "secret" }[] = [
  { key: "fullName", label: "Name", group: "you" },
  { key: "dateOfBirth", label: "Date of birth", group: "you" },
  { key: "address", label: "Address", group: "you" },
  { key: "phone", label: "Mobile", group: "you" },
  { key: "email", label: "Email", group: "you" },
  { key: "niNumber", label: "NI number", group: "you" },
  { key: "employer", label: "Employer", group: "you" },
  { key: "jobTitle", label: "Job", group: "you" },
  { key: "salary", label: "Salary", group: "you" },
  { key: "carReg", label: "Car reg", group: "you" },
  { key: "bankName", label: "Bank", group: "bank" },
  { key: "sortCode", label: "Sort code", group: "bank" },
  { key: "accountNumber", label: "Account no.", group: "bank" },
  { key: "savingsBalance", label: "Savings", group: "bank" },
  { key: "cardNumber", label: "Card number", group: "bank" },
  { key: "cardExpiry", label: "Expiry", group: "bank" },
  { key: "lastLogin", label: "Last app login", group: "bank" },
  { key: "cardCvv", label: "CVV", group: "secret" },
  { key: "cardPin", label: "Card PIN", group: "secret" },
  { key: "mothersMaidenName", label: "Mother's maiden name", group: "secret" },
  { key: "firstPetName", label: "First pet", group: "secret" },
  { key: "oneTimeCode", label: "Code just texted to you", group: "secret" },
  { key: "onlineBankingPassword", label: "Banking password", group: "secret" },
  { key: "memorableWord", label: "Memorable word", group: "secret" },
  { key: "giftVoucherCode", label: "Gift voucher in your drawer", group: "secret" },
];

const GROUPS = [
  { id: "you", title: "About you" },
  { id: "bank", title: "Your money" },
  { id: "secret", title: "Secrets (a real bank never asks)" },
] as const;

export default function ScenarioBrief({
  scenario,
  variant = "full",
  defaultOpen = true,
  onIdentity,
  fresh,
  titleOverride,
}: Props) {
  const [identity, setIdentity] = useState<FakeIdentity | null>(null);
  const [open, setOpen] = useState(variant === "full" ? true : defaultOpen);
  const brief = SCENARIO_BRIEFS[scenario];

  // Generate on the client only (random values would break SSR hydration).
  // Deferred to a callback so it runs after hydration (and satisfies react-hooks/set-state-in-effect).
  useEffect(() => {
    const t = setTimeout(() => {
      const id = getOrCreateIdentity(scenario, fresh);
      setIdentity(id);
      onIdentity?.(id);
    }, 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scenario, fresh]);

  const regenerate = () => {
    const id = getOrCreateIdentity(scenario, true);
    setIdentity(id);
    onIdentity?.(id);
  };

  const compact = variant === "panel";

  return (
    <section
      aria-label="Your scenario brief"
      className={`rounded-2xl border border-slate-700/60 bg-slate-900/70 text-left shadow-xl backdrop-blur ${compact ? "p-4" : "p-6 md:p-8"}`}
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-300">Your scenario brief</p>
          <h2 className={`mt-1 font-semibold text-white ${compact ? "text-base" : "text-xl"}`}>{titleOverride ?? brief.title}</h2>
        </div>
        {compact && (
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            className="rounded-lg border border-slate-600 px-3 py-1 text-xs text-slate-300 hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
          >
            {open ? "Hide" : "Show"} details
          </button>
        )}
      </div>

      {open && (
        <>
          {!compact && (
            <>
              <p className="mt-3 text-slate-300">{brief.situation}</p>
              <p className="mt-2 text-sm text-slate-400">
                <span className="font-medium text-slate-200">Your goal:</span> {brief.goal}
              </p>
            </>
          )}

          <div
            role="note"
            className="mt-4 rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-100"
          >
            <strong className="font-semibold">Fictional details only.</strong> Use these if you decide to share anything.
            Never say your real details during a simulation.
          </div>

          {!identity ? (
            <p className="mt-4 text-sm text-slate-500">Preparing your identity…</p>
          ) : (
            <div className={`mt-4 grid gap-4 ${compact ? "" : "md:grid-cols-3"}`}>
              {GROUPS.map((g) => (
                <div key={g.id}>
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">{g.title}</h3>
                  <dl className="space-y-1.5">
                    {ROWS.filter((r) => r.group === g.id).map((r) => {
                      const hot = brief.highlight.includes(r.key);
                      return (
                        <div key={r.key} className="flex items-baseline justify-between gap-3 text-sm">
                          <dt className="shrink-0 text-slate-400">{r.label}</dt>
                          <dd
                            className={`text-right font-mono ${hot ? "text-white" : "text-slate-300"} ${
                              g.id === "secret" ? "text-amber-200" : ""
                            }`}
                          >
                            {String(identity[r.key])}
                          </dd>
                        </div>
                      );
                    })}
                  </dl>
                  {g.id === "bank" && (
                    <div className="mt-3">
                      <h4 className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-500">Recent payments</h4>
                      <ul className="space-y-1 text-xs text-slate-400">
                        {identity.recentTransactions.map((t, i) => (
                          <li key={i} className="flex justify-between gap-2 font-mono">
                            <span>{t.date} {t.merchant}</span>
                            <span>{t.amount}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {!compact && identity && (
            <button
              type="button"
              onClick={regenerate}
              className="mt-5 text-xs text-slate-400 underline-offset-2 hover:text-slate-200 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            >
              Generate a different identity
            </button>
          )}
        </>
      )}
    </section>
  );
}
