# PoolAgent — pitch

**One line:** AI agents are getting wallets. PoolAgent lets an agent pay
people on BNB Chain without publishing its entire payment graph — using
Privacy Pools, the compliant privacy protocol already live on BNB Chain.

**Problem.** An agent with a transparent wallet leaks everything: who it
pays, how much, how often, which other agents it works with. Competitors
and counterparties can read its strategy off-chain for free. But a plain
mixer is not an answer either — no screening, no compliance story, real
legal risk for anyone touching it.

**Solution.** PoolAgent deposits into Privacy Pools v2 (live on BNB Chain
since Sep 2026), waits for the Association Set Provider to approve the
deposit label, then pays recipients privately — under hard agent
guardrails: per-payment cap, daily cap, recipient allowlist. Change stays
shielded. If approval never comes, ragequit returns funds publicly.
Privacy with an exit and an audit story.

**Why now.** Privacy Pools v2 brought shielded payments, swaps, and
yield to BNB Chain with a production ASP and relayer. The missing piece
is the agent layer: caps, allowlists, MCP tools an LLM can call safely.
That is exactly what this repo builds and tests.

**Honest maturity.** The agent layer, Poseidon note model, Merkle trees,
guardrails, MCP/CLI, file-backed note store, and Solidity model are real
and tested (10 TS + 3 Foundry tests, one-command demo). Settlement in the demo is simulated and
the proof is a labeled witness check — production proving comes from the
official `@0xbow/privacy-pools-v2-sdk` against the live deployment. We
would rather show judges the seam than fake the cryptography.

**Ask.** Privacy Pools track, BNB Privacy Hackathon. Next: Sepolia SDK
rehearsal, then a capped live BNB micro-payment with published tx hashes
before the 16 Jan 2027 deadline.
