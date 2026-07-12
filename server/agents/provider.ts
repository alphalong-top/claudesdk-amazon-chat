import fs from "fs";
import path from "path";
import { ClaudeAgentSession } from "./claude-agent.js";
import { CodexAgentSession } from "./codex-agent.js";
import type { AgentProviderName, AgentRuntimeHealth, AgentSessionLike } from "./types.js";
import { getRuntimeConfig, type RuntimeConfig } from "../settings/runtime-config.js";
import { DEFAULT_CODEX_MODEL } from "../settings/defaults.js";

export function getAgentProviderName(): AgentProviderName {
  const raw = (process.env.AGENT_PROVIDER || "codex").toLowerCase();
  if (raw === "claude") return "claude";
  return "codex";
}

export function createAgentSession(runtimeConfig?: RuntimeConfig): AgentSessionLike {
  const provider = runtimeConfig?.provider || getAgentProviderName();
  if (provider === "claude") return new ClaudeAgentSession(runtimeConfig);
  return new CodexAgentSession(runtimeConfig);
}

export function getAgentRuntimeHealth(): AgentRuntimeHealth {
  let runtimeConfig: RuntimeConfig | null = null;
  try {
    runtimeConfig = getRuntimeConfig();
  } catch {
    runtimeConfig = null;
  }
  const provider = runtimeConfig?.provider || getAgentProviderName();
  const mcpPath = path.resolve(process.cwd(), ".mcp.json");
  const codexConfigPath = path.resolve(process.cwd(), ".codex", "config.toml");

  return {
    provider,
    model: runtimeConfig?.model || (provider === "claude"
      ? process.env.MODEL || "sonnet"
      : process.env.CODEX_MODEL || DEFAULT_CODEX_MODEL),
    hasProviderKey: !!runtimeConfig?.providerApiKey || (provider === "claude"
      ? !!process.env.ANTHROPIC_API_KEY
      : !!process.env.OPENAI_API_KEY || !!process.env.CODEX_API_KEY),
    hasSorftimeMcpKey: !!runtimeConfig?.sorftimeMcpKey || !!process.env.SORFTIME_MCP_KEY,
    hasMcpConfig: fs.existsSync(mcpPath),
    hasCodexConfig: fs.existsSync(codexConfigPath),
  };
}
