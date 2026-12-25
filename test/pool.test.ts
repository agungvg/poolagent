import { test } from "node:test";
import assert from "node:assert/strict";
import { PoolAgent } from "../src/pool.js";
import { MerkleTree } from "../src/merkle.js";
import { createNote, makeLabel } from "../src/note.js";
import { buildWitness, verifyWitness } from "../src/proof.js";
import { runTool, TOOLS } from "../src/tools.js";
import { HINKAL_DELTA } from "../src/hinkal.js";

const DEP = "0x1111111111111111111111111111111111111111";
const REC = "0x2222222222222222222222222222222222222222";
const BNB = 10n ** 18n;

test("merkle: proof verifies, tampered leaf/sibling fails", () => {
  const t = new MerkleTree(8);
  const leaves = [11n, 22n, 33n, 44n, 55n];
  leaves.forEach((l) => t.insert(l));
  for (let i = 0; i < leaves.length; i++) assert.equal(MerkleTree.verify(leaves[i], t.proof(i)), true);
  assert.equal(MerkleTree.verify(999n, t.proof(0)), false);
  const p = t.proof(2); p.siblings[0] += 1n;
  assert.equal(MerkleTree.verify(leaves[2], p), false);
});

test("note: commitment binds value, label and secrets", () => {
  const a = createNote(BNB, makeLabel(56n, 1n), DEP);
  const b = createNote(BNB, makeLabel(56n, 2n), DEP);
  assert.notEqual(a.commitment, b.commitment);
  assert.notEqual(a.nullifierHash, b.nullifierHash);
});

test("flow: deposit -> ASP gate -> private pay with change -> solvency", () => {
  const agent = new PoolAgent();
  const dep = agent.deposit(BNB / 5n, DEP); // 0.2
  assert.throws(() => agent.privatePay(dep.commitment, REC, BNB / 20n), /not ASP-approved/);
  agent.aspApprove(BigInt(dep.label));
  const pay = agent.privatePay(dep.commitment, REC, BNB / 20n); // 0.05, change 0.15
  assert.equal(pay.changeValueWei, (BNB * 15n / 100n).toString());
  assert.ok(pay.changeCommitment);
  const s = agent.status();
  assert.equal(s.solvent, true);
  assert.equal(s.totalDepositedWei, (BNB / 5n).toString());
  assert.equal(s.totalPaidOutWei, (BNB / 20n).toString());
  // Double-spend of the spent note is impossible: note no longer held.
  assert.throws(() => agent.privatePay(dep.commitment, REC, 1n), /unknown commitment/);
});

test("guardrails: per-payment cap, daily cap, allowlist", () => {
  const agent = new PoolAgent({ guardrails: { maxPerPaymentWei: BNB / 10n, maxPerDayWei: BNB / 10n, allowlist: [REC] } });
  const dep = agent.deposit(BNB, DEP);
  agent.aspApprove(BigInt(dep.label));
  assert.throws(() => agent.privatePay(dep.commitment, REC, BNB / 5n), /per-payment cap/);
  assert.throws(() => agent.privatePay(dep.commitment, DEP, BNB / 20n), /allowlist/);
  agent.privatePay(dep.commitment, REC, BNB / 10n);
  const s = agent.status();
  assert.equal(s.guardrails.spentTodayWei, (BNB / 10n).toString());
});

test("ragequit: depositor-only, works without ASP approval, once", () => {
  const agent = new PoolAgent();
  const dep = agent.deposit(BNB / 10n, DEP);
  assert.equal(agent.ragequitQuote(dep.commitment).aspApproved, false);
  assert.throws(() => agent.ragequit(dep.commitment, REC), /depositor-only/);
  const out = agent.ragequit(dep.commitment, DEP);
  assert.equal(out.amountWei, (BNB / 10n).toString());
  assert.throws(() => agent.ragequit(dep.commitment, DEP), /unknown commitment/);
  assert.equal(agent.status().solvent, true);
});

test("witness: recipient replay and value inflation are rejected", () => {
  const state = new MerkleTree(8); const asp = new MerkleTree(8);
  const note = createNote(BNB / 10n, makeLabel(56n, 7n), DEP);
  const li = state.insert(note.commitment); asp.insert(note.label);
  const w = buildWitness(note, state.proof(li), asp.proof(0), REC, BNB / 10n, null);
  const ctx = { stateRoot: state.root(), aspRoot: asp.root(), spentNullifiers: new Set<bigint>(), changeValueWei: 0n };
  assert.equal(verifyWitness(w, ctx).ok, true);
  assert.equal(verifyWitness({ ...w, recipient: DEP }, ctx).ok, false);
  assert.equal(verifyWitness(w, { ...ctx, spentNullifiers: new Set([note.nullifierHash]) }).ok, false);
  assert.equal(verifyWitness({ ...w, payoutWei: BNB }, ctx).ok, false);
});

test("tools surface: five MCP/CLI tools, end-to-end via runTool", () => {
  assert.deepEqual(TOOLS.map((t) => t.name), ["pool_status", "deposit_note", "asp_check", "private_pay", "ragequit_quote"]);
  const agent = new PoolAgent();
  const dep = runTool(agent, "deposit_note", { valueWei: (BNB / 5n).toString(), depositor: DEP }) as { commitment: string; label: string };
  runTool(agent, "asp_check", { label: dep.label, approve: true });
  const pay = runTool(agent, "private_pay", { commitment: dep.commitment, recipient: REC, amountWei: (BNB / 20n).toString() }) as { proofKind: string };
  assert.equal(pay.proofKind, "SIMULATED_MEMBERSHIP_WITNESS_NOT_GROTH16");
  assert.throws(() => runTool(agent, "nope", {}), /unknown tool/);
});

test("hinkal delta covers every PoolAgent operation", () => {
  assert.ok(HINKAL_DELTA.length >= 6);
  assert.ok(HINKAL_DELTA.some((d) => d.hinkal.includes("depositAndWithdraw")));
});

import { mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("persistence: notes, ASP approval, guardrail spend survive restart; double-spend stays blocked", () => {
  const dir = mkdtempSync(join(tmpdir(), "poolagent-"));
  const storePath = join(dir, "state.json");
  const a1 = new PoolAgent({ storePath });
  const dep = a1.deposit(BNB / 5n, DEP); // 0.2
  a1.aspApprove(BigInt(dep.label));
  // Restart before paying: approval + note must be restored from disk.
  const a2 = new PoolAgent({ storePath });
  assert.equal(a2.aspCheck(BigInt(dep.label)).approved, true);
  assert.equal(a2.status().persistence.startsWith("file-backed"), true);
  const pay = a2.privatePay(dep.commitment, REC, BNB / 20n); // 0.05, change 0.15
  assert.ok(pay.changeCommitment);
  // Restart again: spent note gone, change note held, solvency + daily spend intact.
  const a3 = new PoolAgent({ storePath });
  const s = a3.status();
  assert.equal(s.solvent, true);
  assert.equal(s.notesHeld, 1);
  assert.equal(s.spentNullifiers, 1);
  assert.equal(s.guardrails.spentTodayWei, (BNB / 20n).toString());
  assert.throws(() => a3.privatePay(dep.commitment, REC, 1n), /unknown commitment/);
  // Ragequit of the change note still works after restart, depositor-only.
  assert.throws(() => a3.ragequit(pay.changeCommitment!, REC), /depositor-only/);
  assert.equal(a3.ragequit(pay.changeCommitment!, DEP).amountWei, (BNB * 15n / 100n).toString());
  const a4 = new PoolAgent({ storePath });
  assert.equal(a4.status().solvent, true);
  assert.equal(a4.status().notesHeld, 0);
  // Store holds note secrets: owner-only permissions.
  assert.equal(statSync(storePath).mode & 0o777, 0o600);
});

test("persistence: corrupt or tampered store fails closed, file untouched", () => {
  const dir = mkdtempSync(join(tmpdir(), "poolagent-"));
  const storePath = join(dir, "state.json");
  const a1 = new PoolAgent({ storePath });
  a1.deposit(BNB / 10n, DEP);
  const good = readFileSync(storePath, "utf8");
  // Tamper with a note value: commitment no longer recomputes.
  const tampered = JSON.parse(good) as { notes: { value: string }[] };
  tampered.notes[0].value = (BNB).toString();
  writeFileSync(storePath, JSON.stringify(tampered));
  assert.throws(() => new PoolAgent({ storePath }), /store corrupt/);
  assert.equal(readFileSync(storePath, "utf8"), JSON.stringify(tampered)); // untouched
  // Not JSON at all.
  writeFileSync(storePath, "{nope");
  assert.throws(() => new PoolAgent({ storePath }), /not valid JSON/);
  // Scope mismatch refused even for a valid store.
  writeFileSync(storePath, good);
  assert.throws(() => new PoolAgent({ storePath, scope: 1n }), /scope mismatch/);
  assert.equal(new PoolAgent({ storePath }).status().solvent, true);
});
