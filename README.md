# PoolAgent — private agent payments on BNB Chain

<img src="web/logo.svg" alt="PoolAgent logo" width="72" height="72">

An AI agent that pays people without publishing its whole payment graph.
PoolAgent wraps **Privacy Pools** (0xbow) with the controls an autonomous
agent actually needs: per-payment and daily caps, a recipient allowlist,
an MCP tool surface, and a ragequit exit that never traps funds.

Built for the **BNB Privacy Hackathon** (15 Dec 2026 – 15 Jan 2027),
**Privacy Pools track — Private Payments, Swaps, and Yield ($2,500)**.
Agent payments are an explicitly listed idea for the track.

![PoolAgent web demo — desktop](web/screenshots/hero-desktop.png)

| Desktop | Mobile |
|---|---|
| ![Web demo, desktop, full page](web/screenshots/demo-desktop.png) | ![Web demo, mobile](web/screenshots/hero-mobile.png) |

The web page is an illustrative walkthrough (browser SHA-256 placeholders,
labeled in the UI). The real Poseidon code runs in the CLI/MCP demo below.
Demo video: `docs/demo.mp4` (local file, gitignored — see `DEMO-SCRIPT.md`).

## One-command demo

```bash
npm install
npm run demo     # deposit -> ASP gate rejects early pay -> approve -> private pay -> status
npm test         # 10 TypeScript tests
forge test       # 3 Foundry tests (contracts/)
```

No keys, no funds, no network needed for the demo. Everything it prints is
real output from the code in this repo.

## Honest status — read this first

| Piece | Status |
|---|---|
| Privacy Pools v2 on BNB Chain (chainId 56) | **Live since 2026-09-01.** Entrypoint `0xca1e072236D231130059eeA6Bfceb7F4e9a1F0C3`, PoolVault `0x0Eb42804BF897662aF851370eaeAdcDBEC1b97ed`, ASPRegistry `0x259C0BEa1d783c202509BD3b2688d23b8AEf58B0`. Verified 2026-12-25: `eth_getCode` returns proxy code on two independent BSC RPCs; addresses per docs.privacypools.com/deployments/bnb |
| ASP + relayer | Operated by 0xbow (`https://api-v2.0xbow.io`); approval gates private exit, ragequit does not need it |
| Official SDK | `@0xbow/privacy-pools-v2-sdk@1.1.0` exists on npm (checked 2026-12-25). Note: its default deployment table ships Sepolia only — BNB addresses must be passed as config |
| This repo's cryptography | **Real Poseidon** commitments (BN254, `poseidon-lite`), real Merkle trees (state + ASP association set), real nullifier/value-conservation checks |
| This repo's proof | **Harness, not ZK.** A membership-witness check of exactly the statement the Groth16 withdrawal circuit proves. The witness contains note secrets, so it gives **no unlinkability**. Labeled `SIMULATED_MEMBERSHIP_WITNESS_NOT_GROTH16` everywhere it surfaces |
| Settlement in demo/tests | Simulated in-process. No funds move, nothing is deployed |
| Solidity | Local model (`PrivacyPoolAgent.sol`) with verifier interface + explicitly-labeled mock verifier. Not the 0xbow production contracts |
| Note persistence | File-backed store (`src/store.ts`): atomic write, mode `0600`, fail-closed on corruption/tampering, solvency re-checked on load. Contains note secrets — treat like a wallet file. Encryption at rest is a production step (recovery-phrase derivation in the 0xbow SDK), not faked here. Default stays in-memory |

Production path: swap the harness backend for `@0xbow/privacy-pools-v2-sdk`
pointed at the live BNB deployment + production ASP/relayer. The agent
layer (guardrails, MCP, CLI, UX) does not change. See `POC-REPORT.md`
for the roadmap, threat model, and Hinkal comparison.

## Architecture

```mermaid
flowchart LR
  subgraph Agent["PoolAgent (this repo)"]
    G[Guardrails<br/>caps + allowlist]
    N[Note store<br/>secrets never leave]
    MCP[MCP server / CLI<br/>5 tools]
    MCP --> G --> N
  end
  subgraph Harness["Local harness (today)"]
    ST[State Merkle tree]
    AT[ASP association-set tree]
    W[Witness verifier<br/>NOT Groth16]
  end
  subgraph Prod["Privacy Pools v2 on BNB Chain (production target)"]
    EP[Entrypoint<br/>0xca1e…F0C3]
    PV[PoolVault]
    ASP[0xbow ASP<br/>api-v2.0xbow.io]
    REL[Relayer]
  end
  N --> ST
  N --> AT
  ST --> W
  AT --> W
  N -. "SDK swap, same agent layer" .-> EP
  EP --> PV
  ASP --> EP
  REL --> PV
```

## Flow

1. **Deposit** — agent creates a note: `commitment = Poseidon(value, label, Poseidon(nullifier, secret))`. Deposit address and amount are public (as in Privacy Pools); the label is what the ASP approves.
2. **ASP approval** — label enters the association set; root published on-chain in production, simulated locally.
3. **Private pay** — guardrails check first, then the witness statement is verified: state membership + ASP membership + fresh nullifier + value conservation (payout + change = note) + recipient binding. Change note keeps the remainder shielded.
4. **Ragequit** — depositor-only public exit, no ASP approval, no privacy, funds never trapped.

## MCP tools / CLI

`pool_status` · `deposit_note` · `asp_check` · `private_pay` · `ragequit_quote`

```bash
npm run mcp                                   # stdio MCP server
node dist/src/cli.js tools                    # list tools
node dist/src/cli.js pool_status '{}'
POOLAGENT_STORE=./.poolagent/state.json node dist/src/cli.js pool_status '{}'  # file-backed state
```

## Repo map

```
src/          hash (Poseidon) · merkle · note · proof (harness) · pool · guardrails · store (persistence) · tools · mcp · cli · config · hinkal
contracts/    PrivacyPoolAgent.sol + MockWithdrawalVerifier (local model only)
test/         10 node:test cases        test-foundry/  3 Foundry cases
web/          static demo page + logo (mobile-first, no build step); vercel.json serves web/
POC-REPORT.md evidence table · threat model · comparison · roadmap · Hinkal delta
PITCH.md      DEMO-SCRIPT.md      SUBMISSION-DRAFT.md (4 links, descriptions, X thread)
```

## Evidence (2026-12-25, this machine)

| Command | Result |
|---|---|
| `npm test` | 10/10 pass (Merkle, note binding, ASP gate, guardrails, ragequit, witness replay/inflation rejection, tools, Hinkal delta, persistence restart + corrupt-store fail-closed) |
| `forge test -vv` | 3/3 pass (deposit+ragequit, mock-proof withdraw + double-spend block, operator-only ASP root) |
| `npm run demo` | deposit 0.2 → early pay rejected → ASP approve → pay 0.05, change 0.15 → `solvent: true` |
| MCP stdio smoke | `initialize`, `tools/list` (5 tools), `tools/call pool_status` all answer |
| `npm view @0xbow/privacy-pools-v2-sdk version` | `1.1.0` |
| `npm view @hinkal/common version` | `0.4.2` |
| `eth_getCode` PoolVault/Entrypoint/ASPRegistry on BSC | 141-byte proxy code via bsc-dataseed + publicnode |

Full detail, caveats, and what is **not** proven: `POC-REPORT.md`.

## Judging criteria — where each one is answered

| Track criterion | Answer in this repo | Evidence |
|---|---|---|
| Private payments at the core | Deposit → ASP gate → private pay + shielded change; ragequit exit | `npm run demo`, `src/pool.ts` |
| On BNB Chain | Targets the live Privacy Pools v2 deployment (chainId 56), addresses verified on-chain 2026-12-25 | `src/config.ts`, `POC-REPORT.md` §1 |
| Privacy Pools, not a generic mixer | ASP association-set semantics: labels approved, only screened deposits exit privately | `src/note.ts`, `src/proof.ts`, demo step 3 rejection |
| Working product surface | MCP server (5 tools) + CLI + web walkthrough + file-backed note store | `src/mcp.ts`, `web/index.html`, `src/store.ts` |
| Safety for autonomous agents | Per-payment cap, daily cap (persisted), recipient allowlist, solvency invariant | `src/guardrails.ts`, tests |
| Honest maturity | Simulated proof labeled `SIMULATED_MEMBERSHIP_WITNESS_NOT_GROTH16` in code, UI, demo output, and tool descriptions | `src/proof.ts` |
| Swaps / yield | Not built, not claimed. RelaySwaps + ppUSDT exist in production; roadmap R4 | `POC-REPORT.md` §7 |

## Threat model (summary)

Full table in `POC-REPORT.md` §4. The short version: a chain observer sees
deposit/withdrawal edges (amount/timing correlation is the residual risk —
round amounts, dwell time, change notes); the ASP can delay or decline
approval but can never trap funds (ragequit is permissionless); the relayer
sees withdrawal metadata but cannot redirect a recipient-bound proof; a
compromised agent host exposes note secrets, so caps + allowlist bound the
blast radius and the store file is `0600`. The local harness gives **zero**
unlinkability — the witness contains secrets — and says so everywhere.

## Comparison

| | PoolAgent / Privacy Pools v2 | Hinkal | Mixer | Transparent agent wallet |
|---|---|---|---|---|
| Compliance | ASP association set + ragequit | Viewing keys / selective disclosure | None | Full transparency |
| Privacy (production) | Deposit↔withdrawal unlinkability; in-pool amounts hidden | Shielded balances via relayer + enclave | Unlinkability, fixed amounts | None |
| BNB Chain today | v2 live + ASP + relayer (SDK config needed) | SDK supports BNB Chain | No compliant deployment | Native |
| Agent controls | Caps, allowlist, MCP — in this repo, tested | Session from wallet signature | Manual notes | None by default |

Hinkal variant delta (same agent layer, different backend): `POC-REPORT.md` §6
and `SUBMISSION-DRAFT.md`.

## Roadmap

1. **Sepolia rehearsal** — official SDK end-to-end on the 0xbow dev deployment, circuit artifacts pinned.
2. **BNB wiring** — production `config.deployment`, ASP/relayer endpoints read at runtime, archive RPC for note discovery.
3. **Capped live micro-payment** — smallest viable deposit, ASP approval, private pay under caps, tx hashes published; ragequit drill. Requires funded wallet + explicit owner approval per signature.
4. **Swaps / yield stretch** — RelaySwaps or ppUSDT, only after step 3 is clean.
5. **Submission package** — public repo, hosted demo, X post, video pitch (`SUBMISSION-DRAFT.md`).

## License

MIT — see `LICENSE`.
