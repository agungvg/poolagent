import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { hash1, hash2, hash3 } from "./hash.js";
import type { Note } from "./note.js";

/**
 * File-backed agent state (notes + trees + guardrail spend).
 *
 * SECURITY: the store contains note secrets (nullifier + secret), which
 * are spending authority for the notes they unlock. It is written
 * atomically (tmp file + rename) with mode 0600, and must be treated
 * like a wallet file: never commit it, never share it, back it up
 * encrypted. Encryption at rest is deliberately NOT faked here — the
 * production path derives notes from a recovery phrase via the 0xbow
 * SDK; until then the OS file permissions are the boundary, and the
 * default remains in-memory (no storePath = nothing touches disk).
 *
 * Loading fails closed: any schema, checksum-of-record, or commitment
 * recomputation mismatch throws and leaves the file untouched, rather
 * than silently starting from an empty (fund-losing) state.
 */
export const STORE_VERSION = 1 as const;

export interface SerializedNote {
  value: string; label: string; nullifier: string; secret: string;
  precommitment: string; commitment: string; nullifierHash: string;
  depositor?: string; leafIndex?: number;
}
export interface AgentState {
  version: typeof STORE_VERSION;
  scope: string;
  treeDepth: number;
  nonce: string;
  stateLeaves: string[];
  aspLeaves: string[];
  notes: SerializedNote[];
  approvedLabels: string[];
  spentNullifiers: string[];
  totalDepositedWei: string;
  totalPaidOutWei: string;
  payouts: { recipient: string; amountWei: string; nullifierHash: string; at: string }[];
  guardrailSpentByDay: Record<string, string>;
}

const DEC = /^(0|[1-9][0-9]*)$/;
function dec(v: unknown, field: string): bigint {
  if (typeof v !== "string" || !DEC.test(v)) throw new Error(`store corrupt: ${field} is not a decimal string`);
  return BigInt(v);
}
function decArray(v: unknown, field: string): bigint[] {
  if (!Array.isArray(v)) throw new Error(`store corrupt: ${field} is not an array`);
  return v.map((x, i) => dec(x, `${field}[${i}]`));
}

export function serializeNote(n: Note): SerializedNote {
  return {
    value: n.value.toString(), label: n.label.toString(),
    nullifier: n.nullifier.toString(), secret: n.secret.toString(),
    precommitment: n.precommitment.toString(), commitment: n.commitment.toString(),
    nullifierHash: n.nullifierHash.toString(),
    depositor: n.depositor, leafIndex: n.leafIndex,
  };
}

/** Deserialize + re-derive every hash; a tampered secret/commitment throws. */
export function deserializeNote(raw: unknown, i: number): Note {
  if (typeof raw !== "object" || raw === null) throw new Error(`store corrupt: notes[${i}] is not an object`);
  const r = raw as Record<string, unknown>;
  const note: Note = {
    value: dec(r.value, `notes[${i}].value`),
    label: dec(r.label, `notes[${i}].label`),
    nullifier: dec(r.nullifier, `notes[${i}].nullifier`),
    secret: dec(r.secret, `notes[${i}].secret`),
    precommitment: dec(r.precommitment, `notes[${i}].precommitment`),
    commitment: dec(r.commitment, `notes[${i}].commitment`),
    nullifierHash: dec(r.nullifierHash, `notes[${i}].nullifierHash`),
    depositor: typeof r.depositor === "string" ? r.depositor : undefined,
    leafIndex: typeof r.leafIndex === "number" && Number.isInteger(r.leafIndex) && r.leafIndex >= 0
      ? r.leafIndex : undefined,
  };
  if (note.value <= 0n) throw new Error(`store corrupt: notes[${i}] value <= 0`);
  if (hash2(note.nullifier, note.secret) !== note.precommitment)
    throw new Error(`store corrupt: notes[${i}] precommitment does not recompute`);
  if (hash3(note.value, note.label, note.precommitment) !== note.commitment)
    throw new Error(`store corrupt: notes[${i}] commitment does not recompute`);
  if (hash1(note.nullifier) !== note.nullifierHash)
    throw new Error(`store corrupt: notes[${i}] nullifierHash does not recompute`);
  return note;
}

export interface LoadedState {
  scope: bigint; treeDepth: number; nonce: bigint;
  stateLeaves: bigint[]; aspLeaves: bigint[]; notes: Note[];
  approvedLabels: bigint[]; spentNullifiers: bigint[];
  totalDepositedWei: bigint; totalPaidOutWei: bigint;
  payouts: { recipient: string; amountWei: bigint; nullifierHash: bigint; at: string }[];
  guardrailSpentByDay: Map<string, bigint>;
}

export function parseState(raw: unknown): LoadedState {
  if (typeof raw !== "object" || raw === null) throw new Error("store corrupt: not an object");
  const r = raw as Record<string, unknown>;
  if (r.version !== STORE_VERSION) throw new Error(`store corrupt: unsupported version ${String(r.version)}`);
  if (typeof r.treeDepth !== "number" || r.treeDepth < 1 || r.treeDepth > 32)
    throw new Error("store corrupt: treeDepth out of range");
  if (!Array.isArray(r.notes)) throw new Error("store corrupt: notes is not an array");
  if (!Array.isArray(r.payouts)) throw new Error("store corrupt: payouts is not an array");
  const spent: Record<string, unknown> =
    typeof r.guardrailSpentByDay === "object" && r.guardrailSpentByDay !== null
      ? (r.guardrailSpentByDay as Record<string, unknown>) : {};
  const guardrailSpentByDay = new Map<string, bigint>();
  for (const [day, v] of Object.entries(spent)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error(`store corrupt: bad guardrail day ${day}`);
    guardrailSpentByDay.set(day, dec(v, `guardrailSpentByDay.${day}`));
  }
  const payouts = r.payouts.map((p, i) => {
    if (typeof p !== "object" || p === null) throw new Error(`store corrupt: payouts[${i}]`);
    const q = p as Record<string, unknown>;
    if (typeof q.recipient !== "string" || typeof q.at !== "string")
      throw new Error(`store corrupt: payouts[${i}] fields`);
    return {
      recipient: q.recipient, at: q.at,
      amountWei: dec(q.amountWei, `payouts[${i}].amountWei`),
      nullifierHash: dec(q.nullifierHash, `payouts[${i}].nullifierHash`),
    };
  });
  const state: LoadedState = {
    scope: dec(r.scope, "scope"), treeDepth: r.treeDepth, nonce: dec(r.nonce, "nonce"),
    stateLeaves: decArray(r.stateLeaves, "stateLeaves"),
    aspLeaves: decArray(r.aspLeaves, "aspLeaves"),
    notes: r.notes.map((n, i) => deserializeNote(n, i)),
    approvedLabels: decArray(r.approvedLabels, "approvedLabels"),
    spentNullifiers: decArray(r.spentNullifiers, "spentNullifiers"),
    totalDepositedWei: dec(r.totalDepositedWei, "totalDepositedWei"),
    totalPaidOutWei: dec(r.totalPaidOutWei, "totalPaidOutWei"),
    payouts, guardrailSpentByDay,
  };
  // Cross-checks: held notes must sit in the state tree at their leaf
  // index, approved labels must be exactly the ASP leaves, and the
  // solvency invariant must hold. Any mismatch = fail closed.
  for (const n of state.notes) {
    if (n.leafIndex === undefined || state.stateLeaves[n.leafIndex] !== n.commitment)
      throw new Error("store corrupt: held note commitment not at its state-tree leaf");
    if (state.spentNullifiers.includes(n.nullifierHash))
      throw new Error("store corrupt: held note nullifier already spent");
  }
  const aspSet = new Set(state.aspLeaves.map(String));
  if (aspSet.size !== state.aspLeaves.length ||
      state.approvedLabels.length !== state.aspLeaves.length ||
      !state.approvedLabels.every((l) => aspSet.has(l.toString())))
    throw new Error("store corrupt: approved labels do not match ASP leaves");
  const held = state.notes.reduce((a, n) => a + n.value, 0n);
  if (held + state.totalPaidOutWei !== state.totalDepositedWei)
    throw new Error("store corrupt: solvency invariant violated (held + paid != deposited)");
  return state;
}

/** Returns null when no store exists yet; throws on a corrupt store. */
export function loadState(path: string): LoadedState | null {
  if (!existsSync(path)) return null;
  let parsed: unknown;
  try { parsed = JSON.parse(readFileSync(path, "utf8")); }
  catch { throw new Error(`store corrupt: ${path} is not valid JSON (file left untouched)`); }
  return parseState(parsed);
}

/** Atomic write: tmp file in the same directory, mode 0600, then rename. */
export function saveState(path: string, state: AgentState): void {
  mkdirSync(dirname(path) || ".", { recursive: true });
  const tmp = `${path}.tmp-${process.pid}`;
  writeFileSync(tmp, JSON.stringify(state, null, 2) + "\n", { mode: 0o600 });
  chmodSync(tmp, 0o600); // writeFileSync mode is masked by umask on some systems
  renameSync(tmp, path);
  chmodSync(path, 0o600);
}
