# Contributing

- `npm install && npm test && forge test` must stay green.
- Honesty rules are load-bearing: never label the witness check as ZK,
  never label simulated settlement as on-chain, never deploy the mock
  verifier as a real one. PRs that blur these labels will be rejected.
- No secrets, keys, or funded addresses in code, tests, or docs.
- New guardrail or tool behavior needs a test in `test/`.
