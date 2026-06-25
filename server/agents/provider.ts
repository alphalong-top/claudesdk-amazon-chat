import fs from "fs";
import path from "path";
import { ClaudeAgentSession } from "./claude-agent.js";
import { CodexAgentSession } from "./codex-agent.js";
import type { AgentProviderName, AgentRuntimeHealth, AgentSessionLike } from "./types.js";

export function getAgentProviderName(): AgentProviderName {
  const raw = (process.env.AGENT_PROVIDER || "codex").toLowerCase();
  if (raw === "claude") return "claude";
  return "codex";
}

export function createAgentSession(): AgentSessionLike {
  const provider = getAgentProviderName();
  if (provider === "claude") return new ClaudeAgentSession();
  return new CodexAgentSession();
}

export function getAgentRuntimeHealth(): AgentRuntimeHealth {
  const provider = getAgentProviderName();
  const mcpPath = path.resolve(process.cwd(), ".mcp.json");
  const codexConfigPath = path.resolve(process.cwd(), ".codex", "config.toml");

  return {
    provider,
    model: provider === "claude"
      ? process.env.MODEL || "sonnet"
      : process.env.CODEX_MODEL || "gpt-5.4",
    hasProviderKey: provider === "claude"
      ? !!process.env.ANTHROPIC_API_KEY
      : !!process.env.OPENAI_API_KEY,
    hasSorftimeMcpKey: !!process.env.SORFTIME_MCP_KEY,
    hasMcpConfig: fs.existsSync(mcpPath),
    hasCodexConfig: fs.existsSync(codexConfigPath),
  };
}
