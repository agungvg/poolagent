#!/usr/bin/env node
/** Minimal MCP server over stdio (JSON-RPC 2.0, newline-delimited). */
import { createInterface } from "node:readline";
import { PoolAgent } from "./pool.js";
import { TOOLS, runTool } from "./tools.js";

process.stdout.on("error", () => process.exit(0)); // client closed the pipe
// Opt-in persistence via POOLAGENT_STORE (contains note secrets, 0600).
const agent = new PoolAgent({ storePath: process.env.POOLAGENT_STORE || undefined });
const send = (obj: unknown) => process.stdout.write(JSON.stringify(obj) + "\n");

const rl = createInterface({ input: process.stdin });
rl.on("line", (line) => {
  if (!line.trim()) return;
  let msg: { id?: number | string; method?: string; params?: Record<string, unknown> };
  try { msg = JSON.parse(line); } catch { return; }
  const { id, method, params } = msg;
  try {
    if (method === "initialize") {
      send({ jsonrpc: "2.0", id, result: {
        protocolVersion: "2024-11-05", capabilities: { tools: {} },
        serverInfo: { name: "poolagent", version: "0.1.0" },
      }});
    } else if (method === "tools/list") {
      send({ jsonrpc: "2.0", id, result: { tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) } });
    } else if (method === "tools/call") {
      const name = String(params?.name ?? "");
      const args = (params?.arguments ?? {}) as Record<string, unknown>;
      const result = runTool(agent, name, args);
      send({ jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] } });
    } else if (method === "ping") {
      send({ jsonrpc: "2.0", id, result: {} });
    } else if (id !== undefined) {
      send({ jsonrpc: "2.0", id, error: { code: -32601, message: `method not found: ${method}` } });
    }
  } catch (e) {
    send({ jsonrpc: "2.0", id, result: { isError: true, content: [{ type: "text", text: e instanceof Error ? e.message : String(e) }] } });
  }
});
