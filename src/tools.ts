import { PoolAgent } from "./pool.js";

/** Single tool surface shared by the MCP server and the CLI. */
export interface ToolDef {
  name: string; description: string;
  inputSchema: { type: "object"; properties: Record<string, unknown>; required?: string[] };
  run: (agent: PoolAgent, args: Record<string, unknown>) => unknown;
}
const str = (a: Record<string, unknown>, k: string): string => {
  const v = a[k]; if (typeof v !== "string" || !v) throw new Error(`missing string arg: ${k}`); return v;
};
const wei = (a: Record<string, unknown>, k: string): bigint => BigInt(str(a, k));

export const TOOLS: ToolDef[] = [
  {
    name: "pool_status", description: "PoolAgent status: roots, solvency invariant, guardrails, honest mode label.",
    inputSchema: { type: "object", properties: {} },
    run: (agent) => agent.status(),
  },
  {
    name: "deposit_note", description: "Simulated deposit: create a Poseidon note commitment in the state tree. Returns commitment + label (ASP approves the label).",
    inputSchema: { type: "object", properties: { valueWei: { type: "string" }, depositor: { type: "string" } }, required: ["valueWei", "depositor"] },
    run: (agent, a) => agent.deposit(wei(a, "valueWei"), str(a, "depositor")),
  },
  {
    name: "asp_check", description: "Check whether a deposit label is in the (simulated) ASP association set; optionally approve it first with approve=true (local ASP simulation only).",
    inputSchema: { type: "object", properties: { label: { type: "string" }, approve: { type: "boolean" } }, required: ["label"] },
    run: (agent, a) => {
      const label = BigInt(str(a, "label"));
      if (a.approve === true && !agent.aspCheck(label).approved) agent.aspApprove(label);
      return agent.aspCheck(label);
    },
  },
  {
    name: "private_pay", description: "Pay a recipient from an ASP-approved note under guardrail caps/allowlist. Local harness: membership-witness verification, simulated settlement — NOT Groth16, NOT unlinkable.",
    inputSchema: { type: "object", properties: { commitment: { type: "string" }, recipient: { type: "string" }, amountWei: { type: "string" } }, required: ["commitment", "recipient", "amountWei"] },
    run: (agent, a) => agent.privatePay(str(a, "commitment"), str(a, "recipient"), wei(a, "amountWei")),
  },
  {
    name: "ragequit_quote", description: "Quote the public depositor-only exit for a note (no ASP approval needed, no privacy).",
    inputSchema: { type: "object", properties: { commitment: { type: "string" } }, required: ["commitment"] },
    run: (agent, a) => agent.ragequitQuote(str(a, "commitment")),
  },
];
export function runTool(agent: PoolAgent, name: string, args: Record<string, unknown>): unknown {
  const t = TOOLS.find((x) => x.name === name);
  if (!t) throw new Error(`unknown tool: ${name}`);
  return t.run(agent, args ?? {});
}
