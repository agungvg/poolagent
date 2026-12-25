import { Guardrails, type GuardrailConfig } from "./guardrails.js";
import { MerkleTree } from "./merkle.js";
import { changeNote, createNote, makeLabel, type Note } from "./note.js";
import { buildWitness, verifyWitness, PROOF_KIND } from "./proof.js";
import { BNB_MAINNET } from "./config.js";
import { loadState, saveState, serializeNote, STORE_VERSION } from "./store.js";

export interface Payout { recipient: string; amountWei: bigint; nullifierHash: bigint; at: string; mode: "simulated-local"; }
export interface DepositReceipt { commitment: string; label: string; leafIndex: number; valueWei: string; aspApproved: boolean; }

/**
 * Local PoolAgent harness. Mirrors the Privacy Pools flow end-to-end
 * (deposit -> ASP approval -> private pay / ragequit) with real Poseidon
 * commitments and Merkle trees, but settlement is simulated in-process:
 * no chain, no Groth16, no unlinkability. Production wiring targets the
 * live Privacy Pools v2 BNB deployment via @0xbow/privacy-pools-v2-sdk.
 */
export class PoolAgent {
  readonly scope: bigint;
  private stateTree: MerkleTree;
  private aspTree: MerkleTree;
  private notes = new Map<string, Note>();       // commitment -> note (agent-held secrets)
  private approvedLabels = new Set<bigint>();
  private spentNullifiers = new Set<bigint>();
  private nonce = 0n;
  private payouts: Payout[] = [];
  private totalDeposited = 0n;
  private totalPaidOut = 0n;
  readonly guardrails: Guardrails;
  /** Set when state persists to disk (contains note secrets — see store.ts). */
  readonly storePath: string | null;
  private readonly treeDepth: number;

  constructor(opts?: { scope?: bigint; treeDepth?: number; guardrails?: GuardrailConfig; storePath?: string }) {
    this.storePath = opts?.storePath ?? null;
    const loaded = this.storePath ? loadState(this.storePath) : null;
    if (loaded && opts?.scope !== undefined && opts.scope !== loaded.scope)
      throw new Error("store scope mismatch: refusing to load state for a different scope");
    if (loaded && opts?.treeDepth !== undefined && opts.treeDepth !== loaded.treeDepth)
      throw new Error("store treeDepth mismatch: refusing to load state with a different depth");
    this.scope = loaded?.scope ?? opts?.scope ?? BigInt(BNB_MAINNET.chainId);
    this.treeDepth = loaded?.treeDepth ?? opts?.treeDepth ?? 20;
    this.stateTree = loaded ? MerkleTree.fromLeaves(this.treeDepth, loaded.stateLeaves) : new MerkleTree(this.treeDepth);
    this.aspTree = loaded ? MerkleTree.fromLeaves(this.treeDepth, loaded.aspLeaves) : new MerkleTree(this.treeDepth);
    this.guardrails = new Guardrails(opts?.guardrails ?? {
      maxPerPaymentWei: 100_000_000_000_000_000n,   // 0.1 BNB default cap
      maxPerDayWei: 500_000_000_000_000_000n,       // 0.5 BNB/day
      allowlist: [],
    });
    if (loaded) {
      this.nonce = loaded.nonce;
      for (const n of loaded.notes) this.notes.set(n.commitment.toString(), n);
      this.approvedLabels = new Set(loaded.approvedLabels);
      this.spentNullifiers = new Set(loaded.spentNullifiers);
      this.totalDeposited = loaded.totalDepositedWei;
      this.totalPaidOut = loaded.totalPaidOutWei;
      this.payouts = loaded.payouts.map((x) => ({ ...x, mode: "simulated-local" as const }));
      this.guardrails.restoreSpent(loaded.guardrailSpentByDay);
    }
  }

  /** Persist after every state-changing operation (no-op in-memory). */
  private persist(): void {
    if (!this.storePath) return;
    saveState(this.storePath, {
      version: STORE_VERSION,
      scope: this.scope.toString(),
      treeDepth: this.treeDepth,
      nonce: this.nonce.toString(),
      stateLeaves: this.stateTree.exportLeaves().map(String),
      aspLeaves: this.aspTree.exportLeaves().map(String),
      notes: [...this.notes.values()].map(serializeNote),
      approvedLabels: [...this.approvedLabels].map(String),
      spentNullifiers: [...this.spentNullifiers].map(String),
      totalDepositedWei: this.totalDeposited.toString(),
      totalPaidOutWei: this.totalPaidOut.toString(),
      payouts: this.payouts.map(({ recipient, amountWei, nullifierHash, at }) =>
        ({ recipient, amountWei: amountWei.toString(), nullifierHash: nullifierHash.toString(), at })),
      guardrailSpentByDay: Object.fromEntries(
        [...this.guardrails.exportSpent()].map(([d, v]) => [d, v.toString()])),
    });
  }

  /** Simulated deposit: creates a note, inserts commitment into state tree. */
  deposit(valueWei: bigint, depositor: string): DepositReceipt {
    const label = makeLabel(this.scope, this.nonce++);
    const note = createNote(valueWei, label, depositor);
    note.leafIndex = this.stateTree.insert(note.commitment);
    this.notes.set(note.commitment.toString(), note);
    this.totalDeposited += valueWei;
    this.persist();
    return {
      commitment: note.commitment.toString(), label: label.toString(),
      leafIndex: note.leafIndex, valueWei: valueWei.toString(), aspApproved: false,
    };
  }

  /**
   * ASP approval — SIMULATED locally. In production the 0xbow ASP screens
   * the deposit and publishes the association-set root on-chain
   * (ASPRegistry.latestASPRoot); the agent only reads it.
   */
  aspApprove(label: bigint): { aspRoot: string; approvedCount: number } {
    if (this.approvedLabels.has(label)) throw new Error("label already approved");
    this.approvedLabels.add(label);
    this.aspTree.insert(label);
    this.persist();
    return { aspRoot: this.aspTree.root().toString(), approvedCount: this.approvedLabels.size };
  }
  aspCheck(label: bigint): { approved: boolean; aspRoot: string } {
    return { approved: this.approvedLabels.has(label), aspRoot: this.aspTree.root().toString() };
  }

  private noteByCommitment(commitment: string): Note {
    const n = this.notes.get(commitment);
    if (!n) throw new Error("unknown commitment (note not held by this agent)");
    return n;
  }

  /** Private pay: guardrails -> witness -> verify -> spend nullifier -> payout + change note. */
  privatePay(commitment: string, recipient: string, amountWei: bigint) {
    const note = this.noteByCommitment(commitment);
    this.guardrails.check(recipient, amountWei);
    if (!this.approvedLabels.has(note.label))
      throw new Error("label not ASP-approved: private pay unavailable, use ragequit");
    if (note.leafIndex === undefined) throw new Error("note has no leaf index");
    const changeValue = note.value - amountWei;
    if (changeValue < 0n) throw new Error("amount exceeds note value");
    const change = changeValue > 0n ? changeNote(changeValue, note.label) : null;
    const aspIndex = this.aspTree.indexOf(note.label);
    const witness = buildWitness(
      note, this.stateTree.proof(note.leafIndex), this.aspTree.proof(aspIndex),
      recipient, amountWei, change?.commitment ?? null,
    );
    const verdict = verifyWitness(witness, {
      stateRoot: this.stateTree.root(), aspRoot: this.aspTree.root(),
      spentNullifiers: this.spentNullifiers, changeValueWei: changeValue,
    });
    if (!verdict.ok) throw new Error(`witness verification failed: ${verdict.errors.join("; ")}`);
    // Effects after verification only.
    this.spentNullifiers.add(note.nullifierHash);
    this.guardrails.record(amountWei);
    if (change) {
      change.leafIndex = this.stateTree.insert(change.commitment);
      change.depositor = note.depositor;
      this.notes.set(change.commitment.toString(), change);
    }
    this.notes.delete(commitment);
    this.totalPaidOut += amountWei;
    const payout: Payout = {
      recipient, amountWei, nullifierHash: note.nullifierHash,
      at: new Date().toISOString(), mode: "simulated-local",
    };
    this.payouts.push(payout);
    this.persist();
    return {
      proofKind: PROOF_KIND, payout: { ...payout, amountWei: amountWei.toString(), nullifierHash: note.nullifierHash.toString() },
      changeCommitment: change?.commitment.toString() ?? null,
      changeValueWei: changeValue.toString(),
      stateRoot: this.stateTree.root().toString(), aspRoot: this.aspTree.root().toString(),
    };
  }

  /** Ragequit: original depositor reclaims publicly, no ASP approval needed. */
  ragequitQuote(commitment: string) {
    const note = this.noteByCommitment(commitment);
    return {
      commitment, valueWei: note.value.toString(), depositor: note.depositor ?? null,
      aspApproved: this.approvedLabels.has(note.label),
      spent: this.spentNullifiers.has(note.nullifierHash),
      privacy: "none — ragequit publicly links deposit and exit (by design)",
    };
  }
  ragequit(commitment: string, caller: string) {
    const note = this.noteByCommitment(commitment);
    if (!note.depositor || caller.toLowerCase() !== note.depositor.toLowerCase())
      throw new Error("ragequit is depositor-only");
    if (this.spentNullifiers.has(note.nullifierHash)) throw new Error("nullifier already spent");
    this.spentNullifiers.add(note.nullifierHash);
    this.notes.delete(commitment);
    this.totalPaidOut += note.value;
    this.persist();
    return { recipient: caller, amountWei: note.value.toString(), mode: "simulated-local" as const };
  }

  status() {
    const heldValue = [...this.notes.values()].reduce((a, n) => a + n.value, 0n);
    return {
      mode: "local-harness-simulated-settlement",
      persistence: this.storePath ? "file-backed (0600, contains note secrets)" : "in-memory (ephemeral)",
      proofKind: PROOF_KIND,
      chainTarget: { chainId: BNB_MAINNET.chainId, entrypoint: BNB_MAINNET.entrypoint, aspUrl: BNB_MAINNET.aspUrl },
      stateRoot: this.stateTree.root().toString(),
      aspRoot: this.aspTree.root().toString(),
      deposits: this.stateTree.size,
      aspApprovedLabels: this.approvedLabels.size,
      notesHeld: this.notes.size,
      heldValueWei: heldValue.toString(),
      totalDepositedWei: this.totalDeposited.toString(),
      totalPaidOutWei: this.totalPaidOut.toString(),
      // Solvency invariant: held + paid out == deposited, always.
      solvent: heldValue + this.totalPaidOut === this.totalDeposited,
      spentNullifiers: this.spentNullifiers.size,
      payouts: this.payouts.length,
      guardrails: this.guardrails.describe(),
    };
  }
}
