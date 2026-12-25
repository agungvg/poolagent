# Demo script (video pitch, 2:21 rendered)

**Rendered:** `docs/demo.mp4` — 140.6s, 1920×1080, English TTS
(en-US-ChristopherNeural), burned captions, real captured output
(`npm run demo`, `npm test`, `forge test`, CLI tools list) and real web
screenshots. Gitignored local file; upload at submission time
(`SUBMISSION-DRAFT.md` link 4). The five beats below summarize the
8-scene render; beat timings are approximate, not per-scene cuts.

1. **Hook (0:00–0:15)** — "An agent with a transparent wallet publishes
   its whole payment graph. PoolAgent pays privately on BNB Chain, with
   compliance built in." Show logo + web demo header.
2. **The gate (0:15–0:45)** — Terminal: `npm run demo`. Narrate the
   deposit, then the rejected pay-before-ASP-approval: "Only screened
   deposits exit privately — that's what separates Privacy Pools from a
   mixer. And ragequit means funds are never trapped."
3. **The payment (0:45–1:15)** — ASP approval, private pay 0.05 BNB,
   change note 0.15 stays shielded, `solvent: true`. Point at the honest
   label: "Demo settlement is simulated; the proof kind says so in the
   output. Production uses 0xbow's Groth16 SDK on the live BNB pool."
4. **Agent surface (1:15–1:40)** — MCP `tools/list`: five tools an LLM
   can call, all behind caps and an allowlist. "The agent can pay, but
   it cannot overspend, and it cannot pay strangers."
5. **Close (1:40–2:00)** — Web demo on phone viewport, roadmap: Sepolia
   rehearsal, capped live BNB payment, tx hashes published. "Private
   agent payments, compliant by design, on BNB Chain."

Recording notes: terminal font ≥16px, no real keys/addresses on screen,
demo addresses are the 0x1111…/0x2222… placeholders, PNG screenshots only.
