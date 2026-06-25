import type { WebChatFallbackOptions } from "./runtime-config.js";

export interface WebChatFallbackSummary {
  enabled: boolean;
  ai: boolean;
  mcp: boolean;
  description: string;
}

export function webChatFallbackSummary(options: WebChatFallbackOptions): WebChatFallbackSummary {
  const ai = options.allowEnvProviderFallback;
  const mcp = options.allowEnvSorftimeFallback || options.allowLocalSorftimeFallback;
  const enabled = ai || mcp;

  if (!enabled) {
    return {
      enabled,
      ai,
      mcp,
      description: "Web 聊天只使用前端系统配置，不使用后端 AI/MCP 兜底。",
    };
  }

  const target = ai && mcp ? "AI/MCP" : ai ? "AI" : "MCP";
  return {
    enabled,
    ai,
    mcp,
    description: `Web 聊天允许在前端配置缺失时使用后端 ${target} 配置兜底。`,
  };
}

export function providerTestMessage(ok: boolean, fallbackEnabled: boolean): string {
  if (ok) {
    return fallbackEnabled ? "AI 配置可用：前端系统配置或后端兜底已生效。" : "前端 AI 配置可用。";
  }
  return fallbackEnabled
    ? "AI API Key 未可用。请在系统配置保存前端 Key，或检查后端 AI 兜底配置。"
    : "前端 AI API Key 未保存。Web 聊天不会使用服务器 .env 或本地 Codex 登录态。";
}

export function sorftimeTestMessage(ok: boolean, fallbackEnabled: boolean): string {
  if (ok) {
    return fallbackEnabled ? "Sorftime MCP 配置可用：前端系统配置或后端兜底已生效。" : "前端 Sorftime MCP 配置可用。";
  }
  return fallbackEnabled
    ? "Sorftime MCP Key 未可用。请在系统配置保存前端 Key，或检查后端 MCP 兜底配置。"
    : "前端 Sorftime MCP Key 未保存。Web 聊天不会使用服务器 .env、.mcp.json 或 .codex/config.toml 兜底。";
}
