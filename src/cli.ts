#!/usr/bin/env node
import { PoolAgent } from "./pool.js";
import { TOOLS, runTool } from "./tools.js";

const DEMO_DEPOSITOR = "0x1111111111111111111111111111111111111111";
const DEMO_RECIPIENT = "0x2222222222222222222222222222222222222222";

function demo(): void {
  const agent = new PoolAgent();
  const dep = agent.deposit(200_000_000_000_000_000n, DEMO_DEPOSITOR); // 0.2 BNB simulated
  console.log("1. deposit (simulated)      ", JSON.stringify(dep));
  console.log("2. asp_check before approval", JSON.stringify(agent.aspCheck(BigInt(dep.label))));
  try { agent.privatePay(dep.commitment, DEMO_RECIPIENT, 50_000_000_000_000_000n); }
  catch (e) { console.log("3. pay before ASP approval correctly rejected:", (e as Error).message); }
  console.log("4. asp approve (simulated)  ", JSON.stringify(agent.aspApprove(BigInt(dep.label))));
  const pay = agent.privatePay(dep.commitment, DEMO_RECIPIENT, 50_000_000_000_000_000n); // 0.05 BNB
  console.log("5. private_pay 0.05 BNB     ", JSON.stringify(pay, null, 2));
  if (pay.changeCommitment) console.log("6. ragequit quote (change)  ", JSON.stringify(agent.ragequitQuote(pay.changeCommitment)));
  console.log("7. status                   ", JSON.stringify(agent.status(), null, 2));
}

const [cmd, ...rest] = process.argv.slice(2);
if (!cmd || cmd === "demo") demo();
else if (cmd === "tools") console.log(TOOLS.map((t) => `${t.name} — ${t.description}`).join("\n"));
else if (TOOLS.some((t) => t.name === cmd)) {
  const args = rest[0] ? (JSON.parse(rest[0]) as Record<string, unknown>) : {};
  // Opt-in persistence: POOLAGENT_STORE=/path/state.json (contains note
  // secrets, written 0600). Unset = ephemeral in-memory agent.
  try {
    const agent = new PoolAgent({ storePath: process.env.POOLAGENT_STORE || undefined });
    console.log(JSON.stringify(runTool(agent, cmd, args), null, 2));
  } catch (e) {
    console.error(`error: ${e instanceof Error ? e.message : String(e)}`);
    process.exit(1);
  }
} else {
  console.error(`unknown command: ${cmd}\nusage: poolagent [demo|tools|<tool> '<json-args>']  (env POOLAGENT_STORE=path for file-backed state)`);
  process.exit(1);
}
