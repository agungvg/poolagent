import { domainHash, hash1, hash2, hash3, randomField } from "./hash.js";

/**
 * Note model mirroring Privacy Pools v1 semantics (value / label /
 * precommitment), re-implemented locally:
 *   precommitment = Poseidon(nullifier, secret)
 *   commitment    = Poseidon(value, label, precommitment)
 *   nullifierHash = Poseidon(nullifier)
 *   label         = H(scope, nonce)  — the ASP approves labels, not notes.
 * Layouts are harness-local; not wire-compatible with 0xbow circuits.
 */
export interface Note {
  value: bigint;          // wei-denominated amount
  label: bigint;
  nullifier: bigint;      // secret — never leaves the agent
  secret: bigint;         // secret — never leaves the agent
  precommitment: bigint;
  commitment: bigint;
  nullifierHash: bigint;
  depositor?: string;     // public deposit address (ragequit identity)
  leafIndex?: number;
}

export function makeLabel(scope: bigint, nonce: bigint): bigint {
  return domainHash("poolagent/label/v1", [scope, nonce]);
}
export function createNote(value: bigint, label: bigint, depositor?: string): Note {
  if (value <= 0n) throw new Error("note value must be > 0");
  const nullifier = randomField();
  const secret = randomField();
  const precommitment = hash2(nullifier, secret);
  return {
    value, label, nullifier, secret, precommitment,
    commitment: hash3(value, label, precommitment),
    nullifierHash: hash1(nullifier),
    depositor,
  };
}
/** Change note keeps the same label lineage (as in Privacy Pools withdrawals). */
export function changeNote(value: bigint, label: bigint): Note { return createNote(value, label); }
export function recomputeCommitment(n: Pick<Note, "value" | "label" | "nullifier" | "secret">): bigint {
  return hash3(n.value, n.label, hash2(n.nullifier, n.secret));
}
