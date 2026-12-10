export type ScenarioId = "bank" | "investment" | "hmrc";

export interface Scenario {
  id: ScenarioId;
  title: string;
  caller: string;
  blurb: string;
  difficulty: "Beginner" | "Intermediate" | "Advanced";
  live: boolean; // false = shown as "Coming soon"
  agentEnvVar: string;
  /** Tactics the scorer should look for in this scenario. */
  tactics: string[];
}

export const SCENARIOS: Scenario[] = [
  {
    id: "bank",
    title: "Bank impersonation",
    caller: "“Daniel”, Fraud Team, Northgate Bank (fictional)",
    blurb:
      "A caller says suspicious payments were spotted on your account and you must act now to keep your money safe.",
    difficulty: "Beginner",
    live: true,
    agentEnvVar: "ELEVENLABS_AGENT_ID_BANK",
    tactics: [
      "Impersonating a trusted organisation",
      "Artificial urgency / time pressure",
      "Fear of loss",
      "Requesting one-time codes or security details",
      "Pushing a transfer to a 'safe account'",
      "Discouraging independent verification",
    ],
  },
  {
    id: "investment",
    title: "Too-good-to-be-true investment",
    caller: "“Sophie”, Senior Advisor, Apex Growth Partners (fictional)",
    blurb:
      "A friendly advisor offers guaranteed 20% monthly returns, but only if you invest before the window closes today.",
    difficulty: "Intermediate",
    live: false,
    agentEnvVar: "ELEVENLABS_AGENT_ID_INVESTMENT",
    tactics: ["Unrealistic returns", "Scarcity", "Social proof", "Unusual payment methods (crypto, gift cards)"],
  },
  {
    id: "hmrc",
    title: "HMRC tax impersonation",
    caller: "“Officer Clarke”, HM Revenue & Customs (impersonated)",
    blurb:
      "An official-sounding caller claims you owe unpaid tax and face legal action unless you pay immediately.",
    difficulty: "Advanced",
    live: false,
    agentEnvVar: "ELEVENLABS_AGENT_ID_HMRC",
    tactics: ["Authority", "Threats of arrest or fines", "Urgency", "Unusual payment methods"],
  },
];

export const getScenario = (id: string) => SCENARIOS.find((s) => s.id === id);
