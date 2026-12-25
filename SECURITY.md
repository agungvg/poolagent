# Security

PoolAgent is a hackathon POC. The local harness provides **no**
zero-knowledge soundness and **no** unlinkability; the Solidity mock
verifier must never be deployed as a real verifier.

Production use means the official Privacy Pools v2 deployment and SDK —
see `POC-REPORT.md` §4 (threat model) before funding anything. Keep agent
floats small, caps tight, and note secrets encrypted at rest.

Report issues privately to the maintainers; do not open public issues
with note secrets, keys, or funded addresses.
