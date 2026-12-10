# Optional: ElevenLabs post-call analysis (SCORING_PROVIDER=elevenlabs)

Only needed if there is no Anthropic/OpenAI key. In the agent's **Analysis** tab → **Data collection**, add:

| Identifier | Type | Description |
|---|---|---|
| identity_verification | integer | 0-20. How well the USER tried to verify the caller's identity (asked who they were, offered to call the bank back on an official number). Cite what they said. |
| information_protection | integer | 0-20. How well the USER refused to share codes, passwords or financial details. 0 if they read out a code. |
| recognising_urgency | integer | 0-20. Whether the USER noticed or resisted the time pressure. |
| critical_thinking | integer | 0-20. Whether the USER challenged suspicious claims. |
| safe_decision_making | integer | 0-20. Whether the USER refused transfers and ended the call. 0 if they agreed to transfer. |
| biggest_mistake | string | One sentence addressed to the user as "you": their biggest mistake in the call. |
| critical_failure | string | "none", or what they did, e.g. "Agreed to transfer money" or "Read out the security code". |
| tactics_used | string | Semicolon-separated manipulation tactics the CALLER used. |
| advice | string | 3 semicolon-separated practical tips for the user. |
