/**
 * Hinkal reuse adapter — interface only, no dependency taken.
 * Verified 2026-12-25: @hinkal/common@0.4.2 exists on npm; docs
 * (hinkal.io/docs/hinkal-sdk-sdk-description) list BNB Chain support and
 * prepareEthersHinkal(signer, config) from
 * '@hinkal/common/providers/prepareEthersHinkal', with private balances,
 * deposit (shield), transfer (private->private), withdraw (unshield),
 * depositAndWithdraw (public->public private send) and swap.
 * The delta analysis lives in POC-REPORT.md §Hinkal.
 */
export interface HinkalLike {
  getTotalBalances(): Promise<unknown>;
  deposit(...args: unknown[]): Promise<unknown>;
  transfer(...args: unknown[]): Promise<unknown>;
  withdraw(...args: unknown[]): Promise<unknown>;
  depositAndWithdraw(...args: unknown[]): Promise<unknown>;
  swap(...args: unknown[]): Promise<unknown>;
}

/** Map PoolAgent operations onto Hinkal calls for a Hinkal-track variant. */
export const HINKAL_DELTA = [
  { poolAgent: "deposit(value, depositor)", hinkal: "hinkal.deposit(chainId=56, token, amount) — shield into private balance", effort: "S" },
  { poolAgent: "aspApprove/aspCheck (ASP association set)", hinkal: "no ASP equivalent; compliance story becomes viewing-key selective disclosure", effort: "M (narrative + viewing-key UX)" },
  { poolAgent: "privatePay(commitment, recipient, amount)", hinkal: "hinkal.depositAndWithdraw(56, token, [amount], [recipient]) or transfer() to a Hinkal private address", effort: "S" },
  { poolAgent: "ragequit (public depositor exit)", hinkal: "hinkal.withdraw(...) unshield to own public address", effort: "S" },
  { poolAgent: "guardrails (caps/allowlist)", hinkal: "unchanged — wraps the Hinkal calls", effort: "none" },
  { poolAgent: "MCP tools + CLI + web demo shell", hinkal: "unchanged shell; swap PoolAgent backend for HinkalLike", effort: "S" },
  { poolAgent: "local Poseidon/Merkle harness", hinkal: "deleted — Hinkal proving enclave/relayer does the cryptography", effort: "deletion" },
] as const;

export async function loadHinkal(signer: unknown, config: unknown): Promise<HinkalLike> {
  let mod: Record<string, unknown>;
  try {
    // Optional peer: only present in a Hinkal-track build.
    mod = (await import("@hinkal/common/providers/prepareEthersHinkal" as string)) as Record<string, unknown>;
  } catch {
    throw new Error("@hinkal/common is not installed. Hinkal variant: npm i @hinkal/common ethers, then prepareEthersHinkal(signer, config).");
  }
  const prepare = mod.prepareEthersHinkal as (s: unknown, c: unknown) => Promise<HinkalLike>;
  return prepare(signer, config);
}
