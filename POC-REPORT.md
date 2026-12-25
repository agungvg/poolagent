# PoolAgent — POC report

Date: 2026-12-25. Scope: local build only. Nothing registered, submitted,
pushed, deployed, or posted. No real funds, keys, or signatures used.

## 1. Feasibility verdict (the question that decides the track)

**Correction to the starting assumption:** Privacy Pools is **not** absent
from BNB Chain. Privacy Pools **v2 is live on BNB Chain mainnet**
(chainId 56) since 2026-09-01, served by 0xbow's production ASP and
relayer, with shielded payments, swaps (RelaySwaps), and a USDT yield
share (ppUSDT). A real private withdrawal on BNB is therefore feasible
**without** deploying our own pool/ASP/verifiers — the heavy path is
unnecessary.

Evidence:
- docs.privacypools.com/deployments/bnb — production deployment, contract
  directory, ASP at `https://api-v2.0xbow.io`, relayer `/v1/details`
  lists chain `bsc`, swaps supported.
- Live check 2026-12-25: `eth_getCode` for PoolVault
  `0x0Eb42804BF897662aF851370eaeAdcDBEC1b97ed`, Entrypoint
  `0xca1e072236D231130059eeA6Bfceb7F4e9a1F0C3`, ASPRegistry
  `0x259C0BEa1d783c202509BD3b2688d23b8AEf58B0` returns 141-byte proxy code
  via both `bsc-dataseed.binance.org` and `bsc-rpc.publicnode.com`.
- `@0xbow/privacy-pools-v2-sdk@1.1.0` exists on npm (checked 2026-12-25).
  Caveat from the docs: the SDK's default `DEPLOYMENTS` table carries
  Sepolia only — BNB addresses must be passed via `config.deployment`,
  `aspUrl` pointed at production, and relayer/processor addresses read
  from `/v1/details` at runtime. Note discovery on BNB needs an
  archive-capable RPC (`eth_getLogs` is not served by the public RPC).
- Guessed package names that do **not** exist (npm 404, 2026-12-25):
  `@0xbow-io/privacy-pools-core-sdk`, `@privacy-pools-v2/evm-sdk`,
  `@privacy-pools-v2/core-sdk`, `@0xbow-io/privacy-pools-core`.

**What this build is:** the agent layer (guardrails, MCP, CLI, UX) plus a
faithful local model of the Privacy Pools statement — real Poseidon
commitments, state + ASP Merkle trees, nullifiers, ragequit — with
simulated settlement and a witness-check instead of Groth16. It proves
the product logic and the exact integration seam; it does **not** prove
unlinkability, and it never claims to.

**Why not wire the real SDK in this build:** a real deposit/withdrawal
needs funded BNB, ASP screening of a real deposit (approval can take
hours–days), an archive RPC key, and Lyso's explicit tap for any
signature. Those are submission-phase steps, listed in the roadmap —
not blockers, and not faked here.

**BSC testnet (97):** no 0xbow testnet deployment on BSC is documented
(Sepolia is the v2 dev environment). A generated-wallet + faucet route
would still need captcha-gated faucet access and would prove nothing
about the production ASP. Verdict: skip testnet; go Sepolia for SDK
rehearsal, BNB mainnet (small, capped, Lyso-approved) for the real demo.

## 2. Criteria coverage (Privacy Pools track)

Track brief: *"Build private payments, swaps, or yield into an application
on BNB Chain. Ideas include wallets, payroll, merchant checkout,
remittances, treasury, and agent payments."* ($2,500; BNB blog
2026-12-15.) Submission needs 4 links: codebase, app website, X post,
video pitch — none published yet by design (local-only phase; web page
and video exist locally, §9); all four are mapped in §7.

| Criterion (inferred from brief) | Coverage | Evidence |
|---|---|---|
| Private payments at the core | Agent payment flow: deposit → ASP gate → private pay + change note | `npm run demo`, `src/pool.ts` |
| On BNB Chain | Targets live v2 deployment (56); addresses verified on-chain | `src/config.ts`, §1 |
| Uses Privacy Pools, not a generic mixer | ASP association-set semantics, label approval, ragequit, nullifiers | `src/note.ts`, `src/proof.ts` |
| Working product surface | MCP server (5 tools) + CLI + static web demo | `src/mcp.ts`, `web/index.html` |
| Safety for autonomous agents | Per-payment/daily caps, allowlist, solvency invariant | `src/guardrails.ts`, tests |
| Honesty about maturity | Harness labeled everywhere; mock verifier labeled | README table, `PROOF_KIND` |
| Swaps / yield | Not built. RelaySwaps + ppUSDT exist in production; roadmap item, not claimed | §7 |

## 3. Evidence table (commands actually run, 2026-12-25)

| Command | Output (abridged) |
|---|---|
| `npm install` | added 4 packages (poseidon-lite + TS toolchain) |
| `npm test` | 8/8 pass at first build; **10/10 after the improvement round** (§9) — Merkle tamper rejection, note binding, ASP gate, guardrail caps/allowlist, depositor-only ragequit, witness recipient-replay + value-inflation + double-spend rejection, tool surface, Hinkal delta, persistence restart, corrupt-store fail-closed |
| `forge test -vv` | 3/3 pass, solc 0.8.24 — deposit+ragequit, withdraw with mock proof + double-spend blocked, ASP-root operator-only + duplicate commitment |
| `npm run demo` | deposit 0.2 BNB → pay-before-approval rejected → ASP approve → pay 0.05, change 0.15 → status `solvent: true`, `proofKind: SIMULATED_MEMBERSHIP_WITNESS_NOT_GROTH16` |
| MCP stdio smoke (`initialize`, `tools/list`, `tools/call pool_status`) | protocol 2024-11-05, 5 tools listed, status returned |
| `npm view @0xbow/privacy-pools-v2-sdk version` | `1.1.0` |
| `npm view @hinkal/common version` | `0.4.2` |
| `eth_getCode` × 3 contracts × 2 BSC RPCs | 141-byte proxy code (publicnode dropped one connection, answered on retry path) |
| `tsc --noEmit` (via build) | clean, strict mode |

Not run / not claimed: any mainnet or testnet transaction, real Groth16
proving, ASP approval of a real deposit, relayer submission, swap, yield.

## 4. Threat model

| Adversary / risk | What they see or can do | Mitigation / honest limit |
|---|---|---|
| Chain observer | Deposit address+amount, withdrawal recipient+amount, timing. In production v2, in-pool transfers hide sender/recipient/amount; deposit/withdrawal edges stay public | Amount/timing correlation is the classic residual risk: use round amounts, dwell time, change notes. Harness gives **zero** unlinkability — witness contains secrets |
| ASP (0xbow) | Screens deposits, can delay/decline/revoke approval; sees deposit lineage it attests | Ragequit is permissionless — funds never trapped, only privacy is gated. Trust is explicit, not hidden |
| Relayer | Sees withdrawal request metadata (recipient, amount, timing, IP) | Recipient binding in the proof statement prevents redirection; metadata trust remains. Self-relay possible at privacy cost |
| Malicious recipient / replay | Re-submit a proof to another address or amount | Recipient+amount bound into the statement; nullifier single-spend (tested) |
| Compromised agent host | Note secrets = spending authority | Caps + allowlist bound the blast radius; secrets never leave the agent process; no keys in repo (secret-grep clean) |
| BN254 / Groth16 | L2Beat flags an Ethereum Foundation warning (Dec 2026) treating BN254 as insecure; v1 verifiers are immutable | Production risk inherited from the protocol, not introduced by PoolAgent. Cap agent float; ragequit path stays available. Verify v2 verifier/curve posture before funding |
| Entrypoint upgrade keys | 0xbow multisig can upgrade Entrypoint (v1 documented; check v2) | Keep agent balances small and short-lived; monitor deployment config |
| Mock verifier / harness misuse | Someone deploys `MockWithdrawalVerifier` or trusts the witness check as ZK | Labeled in code, README, demo UI, and tool descriptions. `PROOF_KIND` string travels with every payout |
| Metadata (MCP/CLI logs) | Tool args include recipients/amounts | Treat agent logs as sensitive; redact before sharing demos |

## 5. Comparison

| | PoolAgent on Privacy Pools v2 | Hinkal | Tornado-style mixer | Transparent agent wallet |
|---|---|---|---|---|
| Compliance story | ASP association set: only screened deposits exit privately; ragequit always open | Viewing keys / selective disclosure; no ASP | None — sanctioned design, no screening | Full transparency |
| Privacy (production) | Deposit↔withdrawal unlinkability; v2 in-pool transfers hide amount too | Shielded balances, private transfer/swap via relayer + proving enclave | Unlinkability, fixed denominations | None |
| BNB Chain today | Live v2 deployment + ASP + relayer; SDK default table Sepolia-only (config needed) | SDK supports BNB Chain; mainnet flows documented | No compliant deployment | Native |
| Trust added | 0xbow ASP + relayer + Entrypoint keys | Hinkal relayer + proving enclave | Contract only | RPC only |
| Agent fit | Caps/allowlist/MCP in this repo; note management is ours | SDK session from wallet signature; balances API | Manual notes | Trivial |
| This repo's state | Harness + agent layer; SDK swap is the production step | Adapter interface + delta (§6); no dep taken | Not built, not recommended | Baseline only |

## 6. Hinkal reuse assessment

Verified 2026-12-25: `@hinkal/common@0.4.2` on npm; docs list BNB Chain
among supported chains; `prepareEthersHinkal(signer, config)` from
`@hinkal/common/providers/prepareEthersHinkal`; private balances,
`deposit` (shield), `transfer` (private→private, relayer-run),
`withdraw` (unshield), `depositAndWithdraw` (public→public private
send), `swap`; read-only sessions from a nullifying/viewing key.

Delta to submit a Hinkal-track variant ($2,500, "private transaction flow
at the core; payments for AI agents" explicitly listed) — mapping in
`src/hinkal.ts` (`HINKAL_DELTA`, covered by a test):

- **Keep unchanged:** guardrails, MCP/CLI shell, web demo shell, pitch
  structure. The agent layer is backend-agnostic by design.
- **Swap backend (small):** `deposit` → shield; `private_pay` →
  `depositAndWithdraw(56, token, [amount], [recipient])` or `transfer`
  to a Hinkal private address; `ragequit` → `withdraw` to own address.
- **Delete:** Poseidon/Merkle harness, witness verifier, Solidity model —
  Hinkal's enclave/relayer does the cryptography. Less code, less
  originality to show judges.
- **Rewrite narrative (medium):** ASP/compliance section becomes
  viewing-key selective disclosure; threat model swaps ASP trust for
  enclave+relayer trust; fees (relayer %) enter the guardrail math.
- **New requirements:** ethers signer (real wallet + signature per
  session), funded BNB/USDT for a live demo, Hinkal access-token terms
  checked before submission.

Effort estimate: **1–2 days** for a working Hinkal variant reusing this
repo (half a day backend swap + tests, half a day narrative/docs/demo,
buffer for SDK session quirks), excluding funding/approval waits.
Strategic note: the same agent layer can credibly enter **both** tracks
(multi-track practically allowed) with two backends — Privacy Pools for
the compliance story, Hinkal for live shielded balances. Do not submit
the identical repo twice; each variant needs its own demo evidence.

## 7. Roadmap to submission (16 Jan 2027, 06:59 WIB)

1. **SDK rehearsal (Sepolia):** install `@0xbow/privacy-pools-v2-sdk`,
   run deposit → ASP (dev) → withdraw against the dev deployment;
   capture circuit-artifact versions so SDK/artifacts/verifiers match.
2. **BNB wiring:** pass production `config.deployment`, `aspUrl`, read
   relayer `/v1/details`; archive RPC for note discovery. Read-only
   first: ASP root, asset config via `Entrypoint.assets(asset)`.
3. **Funded micro-demo (Lyso tap required):** smallest viable BNB/USDT
   deposit, wait for ASP approval, private pay under caps, publish tx
   hashes as evidence. Ragequit drill on a second note.
4. **Swaps/yield stretch:** RelaySwaps private swap or ppUSDT yield
   dwell, only if step 3 is clean — track title includes them, core
   payments already satisfy the brief.
5. **Submission package:** public codebase link, hosted demo (static
   `web/` + live-status panel), X post, video pitch (`DEMO-SCRIPT.md`).
   Register on HackQuest, select Privacy Pools track.
6. **Optional Hinkal variant:** §6 delta, separate repo/demo.

## 8. Gaps

- No real Groth16 proving; circuit artifacts not downloaded (production
  proving belongs to the 0xbow SDK path, not a re-implementation).
- Note persistence is file-backed locally (`src/store.ts`, §9) but not
  encrypted at rest; production needs encrypted note storage + recovery
  phrase handling (0xbow app derives from a recovery phrase). The store
  contains note secrets — mode 0600, gitignored patterns, treat as a
  wallet file.
- No relayer client, no archive-RPC note discovery, no asset (USDT/FDUSD)
  handling — BNB-denominated model only.
- Web demo hashes are illustrative placeholders (labeled in UI copy as
  simulated); the CLI/MCP demo uses the real Poseidon code.
- ASP approval latency and relayer fees on BNB are UNCHECKED live —
  measure in roadmap step 3 before quoting numbers to judges.

## 9. Improvement round (2026-12-25, same day)

Local only, same boundaries: nothing pushed, deployed, posted, submitted,
or registered; no funds, keys, or mainnet transactions.

**Code gap closed — note persistence.** `src/store.ts` adds an opt-in
file-backed store (`new PoolAgent({ storePath })`, or `POOLAGENT_STORE`
env for CLI/MCP; default remains in-memory). State (notes, state/ASP tree
leaves, approved labels, spent nullifiers, totals, payouts, guardrail
daily spend, nonce, scope, depth) is written atomically (tmp + rename)
with mode `0600` after every state-changing operation. Loading fails
closed: schema checks, per-note Poseidon recomputation
(precommitment/commitment/nullifierHash), held-note leaf cross-check,
approved-labels == ASP-leaves check, and the solvency invariant
(held + paid == deposited) must all hold, or construction throws and the
file is left untouched. Scope/depth mismatch is refused. Honest limit:
the store contains note secrets in plaintext JSON — encryption at rest is
a production step (recovery-phrase derivation via the 0xbow SDK), not
faked here. `.gitignore` covers `.poolagent/` and `*.poolagent.json`.

Evidence run in this round:
- `npm test` — 10/10 pass, including restart persistence (deposit →
  approve → restart → pay → restart → double-spend blocked, ragequit of
  change note, daily spend intact, store mode `0600`) and corrupt-store
  fail-closed (tampered value, non-JSON, scope mismatch; file untouched).
- Cross-process CLI smoke with `POOLAGENT_STORE`: `deposit_note` in one
  process, `asp_check approve` + `private_pay` + `pool_status` in later
  processes — `solvent: true`, held 0.15 / paid 0.05, store `-rw-------`.
  (First smoke caught the CLI env wiring missing; fixed, re-run clean,
  CLI tool errors now print one line instead of a stack trace.)
- `forge test -vv` — 3/3 pass (unchanged contracts).
- `tsc --noEmit` — clean (strict).
- Secret grep over the repo (excluding `node_modules/`, `dist/`, `out/`,
  `cache/`): no private keys, mnemonics, API keys, or tokens. Demo
  addresses remain the `0x1111…` / `0x2222…` placeholders.

**Demo video.** `docs/demo.mp4` (gitignored): 1920×1080, 8 scenes,
English TTS (edge-tts `en-US-ChristopherNeural`, +12% rate), burned
captions, built from real captured output of `npm run demo` (deposit,
ASP-gate rejection, approval, private pay, solvency status), the CLI
tools list, `npm test` + `forge test` output, and the real web
screenshots. Long hashes are display-truncated with `…`. Exact duration
and frame verification are recorded in the round report; the file is
uploaded only at submission time (`SUBMISSION-DRAFT.md` link 4).

**Submission draft.** `SUBMISSION-DRAFT.md`: 4 link placeholders
(codebase / app website / X post / video), short description 256/300
chars, long description, X thread of 4 posts at 197/251/258/240 chars
(each ≤280; recount post 4 after real URLs replace placeholders), and
the Hinkal variant note (§6 delta).

**Professional polish.** README gained hero + desktop/mobile screenshots,
a judging-criteria table, threat-model summary, comparison table, and
roadmap (full versions stay in this report). Web page: fixed an honesty
bug — it previously claimed real Poseidon in-browser while using an
illustrative hash; it now labels itself an illustrative walkthrough with
browser SHA-256 placeholders and points at `npm run demo` for the real
code. Added evidence strip (10/10, 3/3, 5 tools, chain 56), guardrails,
comparison, and roadmap sections; meta/OG tags; focus-visible outlines;
aria-live demo log; mobile log wrapping fixed. Desktop (1280×900) and
mobile (412×915) screenshots re-captured after running the full flow and
viewed; no horizontal overflow, buttons stack full-width on mobile.
Anti-slop pass: editorial paper/ink design retained — no gradients,
glassmorphism, or generic card grids; copy grep clean for stock phrases
(delve/empower/seamless/etc.). The skill's `detect_slop.py` is not
present in the installed skill folder, so the check was manual.

**Remaining gaps (need owner tap and/or funds — not done here):**
public repo push, hosted demo deploy, X post, HackQuest registration and
submission, video upload, Sepolia SDK rehearsal (needs dev-deployment
access + circuit artifacts), archive RPC key for note discovery, and the
capped live BNB micro-payment (funded wallet, ASP approval wait, explicit
approval per signature). ASP latency/fees on BNB remain UNCHECKED live.
Swaps/yield remain roadmap-only.
