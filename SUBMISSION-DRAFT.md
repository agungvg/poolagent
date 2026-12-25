# PoolAgent — submission draft (BNB Privacy Hackathon, Privacy Pools track)

Status: **codebase + app website published 2026-12-25 (owner-approved);
nothing registered, submitted, or posted — X post and video still TODO.**
Track: Privacy Pools — Private Payments, Swaps, and Yield ($2,500).
Deadline per POC-REPORT: 16 Jan 2027, 06:59 WIB. Remaining placeholders are
filled at submission time, after the owner's explicit approval for each
external step (post, register, video upload, any signature/funding).

## The 4 required links

| # | Link | Placeholder | What fills it |
|---|---|---|---|
| 1 | Codebase | https://github.com/agungvg/poolagent | Public repo, pushed 2026-12-25, remote tree verified 39 files. Contains no `docs/demo.mp4`, `.poolagent/`, or store file — all gitignored |
| 2 | App website | https://poolagent.vercel.app | Hosted `web/` static page, Vercel production (personal agungvg), deployed 2026-12-25, live 200 verified. Page labels itself an illustrative walkthrough |
| 3 | X post | `TODO_X_POST_URL` | URL of the thread below after posting (owner tap). Post only after links 1–2 exist so the thread can point at them |
| 4 | Video pitch | `TODO_VIDEO_URL` | Upload of `docs/demo.mp4` (2–3 min, 1080p, English TTS + burned captions; gitignored local file) to the platform the form accepts |

## Short description (≤300 characters)

> PoolAgent lets an AI agent pay people on BNB Chain without publishing its payment graph. Privacy Pools ASP compliance, per-payment/daily caps, recipient allowlist, MCP tools, ragequit exit. Tested agent layer; production proving via the official 0xbow SDK.

Character count: 256/300 (recounted 2026-12-25 re-audit) — recount before
pasting if edited.

## Long description

AI agents are getting wallets, and a transparent wallet publishes everything:
who the agent pays, how much, how often, and which counterparties it works
with. Competitors can read its strategy off-chain for free. A plain mixer is
not the answer either — no screening, no compliance story, real legal risk.

PoolAgent is the agent layer for Privacy Pools v2, which is live on BNB
Chain (chainId 56) since September 2026 with a production Association Set
Provider (ASP) and relayer operated by 0xbow. The agent deposits into the
pool and receives a note — a Poseidon commitment over value, label, and
secrets. The ASP screens the deposit and approves its label; only approved
labels can exit privately, which is what separates Privacy Pools from a
mixer. The agent then pays recipients privately under hard guardrails it
cannot talk its way past: a per-payment cap (default 0.10 BNB), a daily cap
(default 0.50 BNB/day, persisted across restarts), and an optional recipient
allowlist. A change note keeps the remainder shielded. If approval never
comes, ragequit returns funds publicly — privacy is gated, funds never are.

What is built and tested today: real Poseidon commitments (BN254), state and
ASP Merkle trees, nullifier and value-conservation checks, guardrails, a
file-backed note store (atomic write, mode 0600, fail-closed on corruption,
solvency re-checked on load), an MCP server with five tools
(`pool_status`, `deposit_note`, `asp_check`, `private_pay`,
`ragequit_quote`), a CLI with a one-command demo, a Solidity model, and a
web walkthrough. Evidence: 10/10 TypeScript tests, 3/3 Foundry tests, demo
runs deposit → ASP gate rejects early pay → approval → private pay 0.05 BNB
with 0.15 change → `solvent: true`.

Honest maturity, stated up front: demo settlement is simulated and the local
proof is a membership-witness check of exactly the statement the Groth16
withdrawal circuit proves — labeled
`SIMULATED_MEMBERSHIP_WITNESS_NOT_GROTH16` in code, UI, and demo output. It
claims no unlinkability. Production proving comes from the official
`@0xbow/privacy-pools-v2-sdk` against the live BNB deployment; the agent
layer does not change when the backend swaps. We would rather show judges
the seam than fake the cryptography.

Roadmap before the deadline: Sepolia SDK rehearsal, BNB production wiring
(deployment config, ASP/relayer endpoints read at runtime, archive RPC for
note discovery), then a capped live micro-payment with published tx hashes
and a ragequit drill. Swaps (RelaySwaps) and yield (ppUSDT) are stretch
items after payments are proven live — not claimed today.

## X post / thread draft (each ≤280 characters)

Post 1 (hook):

> AI agents are getting wallets. A transparent wallet publishes the agent's whole payment graph — who it pays, how much, how often.
>
> PoolAgent pays privately on BNB Chain, with compliance built in. 🧵

Post 2 (mechanism):

> Built on Privacy Pools v2, live on BNB Chain: deposit → the ASP screens and approves the deposit label → private pay. Only screened deposits exit privately. That's what separates Privacy Pools from a mixer — and ragequit means funds are never trapped.

Post 3 (agent controls + evidence):

> The agent layer is the product: per-payment cap, daily cap, recipient allowlist, 5 MCP tools an LLM can call safely.
>
> 10/10 TS tests, 3/3 Foundry tests, one-command demo: deposit → ASP gate rejects early pay → approval → pay 0.05, change 0.15, solvent: true.

Post 4 (honesty + links):

> Honest status: demo settlement is simulated and the local proof is a labeled witness check, not Groth16. Production proving uses the official @0xbow SDK on the live BNB pool.
>
> Code: https://github.com/agungvg/poolagent
> Demo: https://poolagent.vercel.app
> Video: TODO_VIDEO_URL

Character counts: 197 / 251 / 258 / 275 raw for post 4 with real code/demo
links and `TODO_VIDEO_URL` still in place (recounted 2026-12-25 after publish;
X counts each URL as 23 chars, so post 4 is ~257 X-weighted). Recount post 4
once the real video URL replaces the placeholder, before posting.

## Hinkal variant note

The same agent layer can enter the Hinkal track ($2,500, "private
transaction flow at the core; payments for AI agents" explicitly listed)
with a backend swap — full delta in `POC-REPORT.md` §6 and `src/hinkal.ts`:
guardrails/MCP/CLI/web stay unchanged; `deposit` → shield,
`private_pay` → `depositAndWithdraw` or private `transfer`, `ragequit` →
`withdraw`; the Poseidon/Merkle harness is deleted because Hinkal's
relayer/enclave does the cryptography; the narrative shifts from ASP
compliance to viewing-key selective disclosure. Estimate 1–2 days excluding
funding/access waits. Do not submit the identical repo to both tracks — each
variant needs its own demo evidence, and the Hinkal variant needs a real
signer session plus funded BNB/USDT for a live demo.
