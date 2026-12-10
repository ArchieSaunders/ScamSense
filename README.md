# ScamSense

> Don't learn about scams. Experience them.

An educational scam-call simulator: a live **Anam** video avatar, powered by an **ElevenLabs Agent** (speech-to-text, LLM, voice), plays a scam caller. When you hang up you get an explainable score out of 100.

## Run it (Mac)

```bash
npm install
cp .env.local.example .env.local   # fill in keys
npm run dev                        # http://localhost:6969
```

Use Chrome and a headset (so the agent doesn't hear itself).

## Environment variables (`.env.local`)

| Variable | Required | What |
|---|---|---|
| `ANAM_API_KEY` | yes | Anam Lab → API keys |
| `ANAM_PERSONA_ID` | yes* | Saved Anam persona linked to the ElevenLabs agent (*or `ANAM_PERSONA_IDS=id1,id2` for a random caller per call) |
| `ELEVENLABS_AGENT_ID_BANK` | yes | ElevenLabs agent ID (used for all scenarios unless `_INVESTMENT` / `_HMRC` are set); needed to pass the call brief as dynamic variables |
| `ELEVENLABS_API_KEY` | recommended | Lets the server mint a signed URL for the agent |
| `ANTHROPIC_API_KEY` / `OPENAI_API_KEY` | optional | LLM scoring; without one, the transparent keyword scorer is used |
| `SCORING_PROVIDER` | optional | `auto` (default), `anthropic`, `openai`, `elevenlabs`, `heuristic` |

Agent prompt + settings: [agent/elevenlabs-agent-setup.md](agent/elevenlabs-agent-setup.md) (the prompt must contain `{{call_brief}}`).

## Setup checklist

0. **Already have an Anam persona linked to ElevenLabs?** Just set `ANAM_API_KEY` + `ANAM_PERSONA_ID` (and ideally `ELEVENLABS_AGENT_ID_BANK`). Skip steps 1–2.
1. **ElevenLabs agent:** follow [agent/bank-scammer-prompt.md](agent/bank-scammer-prompt.md). Set user input audio to **PCM 16000 Hz**. Put the agent ID in `ELEVENLABS_AGENT_ID_BANK`.
2. **Anam:** create an API key and pick a **Cara 4.1 Express** avatar in the Anam Lab. Set `ANAM_API_KEY` and `ANAM_AVATAR_ID`.
3. **Scoring:** set `ANTHROPIC_API_KEY` or `OPENAI_API_KEY` (auto-detected). With no key, a keyword-based scorer is used so the demo never breaks. To use ElevenLabs' own post-call analysis instead, set `SCORING_PROVIDER=elevenlabs` and add the fields in [agent/analysis-fields.md](agent/analysis-fields.md).

## How it works

```
/ (landing + scenario picker) → /call/bank → /results
POST /api/session  ElevenLabs signed URL → Anam session token (keys stay server-side)
POST /api/assess   transcript → scoring provider → JSON (src/lib/scoring)
```

- `src/lib/scenarios.ts`: scenarios (set `live: true` once an agent exists for Investment/HMRC).
- `src/lib/scoring/`: `prompt.ts` (rubric), `llm.ts` (Anthropic/OpenAI), `elevenlabs.ts`, `heuristic.ts` (fallback), `index.ts` (picks provider).
- Scoring: 5 categories × 20 points, each with evidence from the transcript; any critical failure caps the total at 40.

## Fallback if the avatar won't connect

Swap the call page to `@elevenlabs/react` (`useConversation` + `startSession({ signedUrl })`). Same agent, voice only.

All companies, people and data are fictional. Not affiliated with any bank, HMRC, or employer.
