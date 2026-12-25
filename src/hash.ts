import { createHash, randomBytes } from "node:crypto";
// poseidon-lite: pure-JS Poseidon over BN254 (the curve family Privacy Pools
// Groth16 circuits use). Real Poseidon, but our preimage layouts are a local
// harness — NOT byte-compatible with 0xbow circuit inputs. See POC-REPORT.md.
import { poseidon1, poseidon2, poseidon3 } from "poseidon-lite";

export const BN254_FIELD =
  21888242871839275222246405745257275088548364400416034343698204186575808495617n;

export function toField(x: bigint): bigint {
  const r = x % BN254_FIELD;
  return r < 0n ? r + BN254_FIELD : r;
}
export function hash1(a: bigint): bigint { return poseidon1([toField(a)]) as bigint; }
export function hash2(a: bigint, b: bigint): bigint { return poseidon2([toField(a), toField(b)]) as bigint; }
export function hash3(a: bigint, b: bigint, c: bigint): bigint {
  return poseidon3([toField(a), toField(b), toField(c)]) as bigint;
}
/** Domain-separated hash for labels / recipient binding. */
export function domainHash(domain: string, parts: bigint[]): bigint {
  let acc = BigInt("0x" + createHash("sha256").update(domain).digest("hex")) % BN254_FIELD;
  for (const p of parts) acc = hash2(acc, p);
  return acc;
}
export function randomField(): bigint {
  return BigInt("0x" + randomBytes(31).toString("hex")) % BN254_FIELD;
}
export function addressToField(addr: string): bigint {
  if (!/^0x[0-9a-fA-F]{40}$/.test(addr)) throw new Error(`invalid EVM address: ${addr}`);
  return BigInt(addr);
}
export const ZERO_LEAF = hash1(0n);
