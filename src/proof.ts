import { addressToField, domainHash, hash1 } from "./hash.js";
import { MerkleTree, type MerkleProof } from "./merkle.js";
import { recomputeCommitment, type Note } from "./note.js";

/**
 * HONEST LABEL: this is a membership-witness check, NOT a zero-knowledge
 * proof. The witness contains the note secrets, so whoever verifies it
 * learns which deposit is being spent. It exists to exercise the exact
 * statement the real Groth16 withdrawal circuit proves:
 *   "I know a note whose commitment is in the state tree, whose label is
 *    in the ASP association set, whose nullifier hash is X, and value is
 *    conserved across payout + change, bound to this recipient."
 * Production path: @0xbow/privacy-pools-v2-sdk + 0xbow circuit artifacts
 * (Groth16/BN254) against the live BNB deployment — see POC-REPORT.md.
 * Never claim ZK soundness or unlinkability for this harness.
 */
export const PROOF_KIND = "SIMULATED_MEMBERSHIP_WITNESS_NOT_GROTH16" as const;

export interface WithdrawalWitness {
  kind: typeof PROOF_KIND;
  note: Note;
  stateProof: MerkleProof;
  aspProof: MerkleProof;
  recipient: string;
  payoutWei: bigint;
  changeCommitment: bigint | null;
  recipientBinding: bigint;
}

export function recipientBinding(recipient: string, payoutWei: bigint, nullifierHash: bigint): bigint {
  return domainHash("poolagent/withdraw/v1", [addressToField(recipient), payoutWei, nullifierHash]);
}

export function buildWitness(
  note: Note, stateProof: MerkleProof, aspProof: MerkleProof,
  recipient: string, payoutWei: bigint, changeCommitment: bigint | null,
): WithdrawalWitness {
  return {
    kind: PROOF_KIND, note, stateProof, aspProof, recipient, payoutWei, changeCommitment,
    recipientBinding: recipientBinding(recipient, payoutWei, note.nullifierHash),
  };
}

export interface VerifyResult { ok: boolean; errors: string[]; }

export function verifyWitness(
  w: WithdrawalWitness,
  expected: { stateRoot: bigint; aspRoot: bigint; spentNullifiers: ReadonlySet<bigint>; changeValueWei: bigint },
): VerifyResult {
  const errors: string[] = [];
  if (w.kind !== PROOF_KIND) errors.push("unknown proof kind");
  if (recomputeCommitment(w.note) !== w.note.commitment) errors.push("commitment does not recompute from note secrets");
  if (hash1(w.note.nullifier) !== w.note.nullifierHash) errors.push("nullifier hash mismatch");
  if (w.stateProof.root !== expected.stateRoot) errors.push("state root mismatch (stale proof)");
  else if (!MerkleTree.verify(w.note.commitment, w.stateProof)) errors.push("commitment not in state tree");
  if (w.aspProof.root !== expected.aspRoot) errors.push("ASP root mismatch (stale or unapproved)");
  else if (!MerkleTree.verify(w.note.label, w.aspProof)) errors.push("label not in ASP association set");
  if (expected.spentNullifiers.has(w.note.nullifierHash)) errors.push("nullifier already spent (double-spend)");
  if (w.payoutWei <= 0n || w.payoutWei > w.note.value) errors.push("payout out of range");
  if (w.payoutWei + expected.changeValueWei !== w.note.value) errors.push("value not conserved: payout + change != note value");
  if ((expected.changeValueWei > 0n) !== (w.changeCommitment !== null)) errors.push("change commitment presence mismatch");
  if (w.recipientBinding !== recipientBinding(w.recipient, w.payoutWei, w.note.nullifierHash))
    errors.push("recipient binding mismatch (proof replayed to another recipient/amount)");
  return { ok: errors.length === 0, errors };
}
