/** Agent payment guardrails: per-payment cap, daily cap, recipient allowlist. */
export interface GuardrailConfig {
  maxPerPaymentWei: bigint;
  maxPerDayWei: bigint;
  allowlist: string[]; // empty = allow any (explicit opt-in, logged in status)
}
export class Guardrails {
  private spentByDay = new Map<string, bigint>();
  constructor(private cfg: GuardrailConfig) {
    if (cfg.maxPerPaymentWei <= 0n || cfg.maxPerDayWei < cfg.maxPerPaymentWei)
      throw new Error("invalid caps: need 0 < perPayment <= perDay");
  }
  check(recipient: string, amountWei: bigint, now = new Date()): void {
    if (amountWei <= 0n) throw new Error("amount must be > 0");
    if (amountWei > this.cfg.maxPerPaymentWei)
      throw new Error(`amount ${amountWei} exceeds per-payment cap ${this.cfg.maxPerPaymentWei}`);
    if (this.cfg.allowlist.length > 0 &&
        !this.cfg.allowlist.some((a) => a.toLowerCase() === recipient.toLowerCase()))
      throw new Error(`recipient ${recipient} not in allowlist`);
    const day = now.toISOString().slice(0, 10);
    const spent = this.spentByDay.get(day) ?? 0n;
    if (spent + amountWei > this.cfg.maxPerDayWei)
      throw new Error(`daily cap exceeded: spent ${spent} + ${amountWei} > ${this.cfg.maxPerDayWei}`);
  }
  record(amountWei: bigint, now = new Date()): void {
    const day = now.toISOString().slice(0, 10);
    this.spentByDay.set(day, (this.spentByDay.get(day) ?? 0n) + amountWei);
  }
  spentToday(now = new Date()): bigint {
    return this.spentByDay.get(now.toISOString().slice(0, 10)) ?? 0n;
  }
  /** Daily spend ledger, for persistence (see store.ts). */
  exportSpent(): Map<string, bigint> { return new Map(this.spentByDay); }
  restoreSpent(spent: Map<string, bigint>): void { this.spentByDay = new Map(spent); }
  describe() {
    return {
      maxPerPaymentWei: this.cfg.maxPerPaymentWei.toString(),
      maxPerDayWei: this.cfg.maxPerDayWei.toString(),
      allowlistSize: this.cfg.allowlist.length,
      allowlistEnforced: this.cfg.allowlist.length > 0,
      spentTodayWei: this.spentToday().toString(),
    };
  }
}
