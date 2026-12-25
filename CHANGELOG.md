# Changelog

## 0.1.0 — 2026-12-25
- Local PoolAgent harness: Poseidon notes, state + ASP Merkle trees,
  witness-check proof (labeled, not Groth16), guardrails, ragequit.
- MCP server (5 tools) + CLI + one-command demo.
- `PrivacyPoolAgent.sol` local model + mock verifier, Foundry tests.
- Static web demo + logo.
- POC report: live BNB deployment verification, threat model,
  comparison, Hinkal delta, roadmap.

## Unreleased — improvement round (2026-12-25)
- File-backed note persistence (`src/store.ts`): atomic 0600 store,
  fail-closed load with commitment recomputation + solvency cross-check,
  opt-in via `POOLAGENT_STORE` for CLI/MCP. 2 new tests (10 TS total).
- Demo video `docs/demo.mp4` (gitignored): 1080p, English TTS, burned
  captions, real demo/test/forge output and web screenshots.
- `SUBMISSION-DRAFT.md`: 4 link placeholders, short/long descriptions,
  X thread draft, Hinkal variant note.
- Web honesty fix: page now labels itself an illustrative walkthrough
  (browser SHA-256 placeholders); real Poseidon is in the CLI/MCP code.
  Added evidence strip, guardrails, comparison, roadmap sections.
- README: screenshots, criteria table, threat-model summary, comparison,
  roadmap.
