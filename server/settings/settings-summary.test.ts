import { strict as assert } from "node:assert";
import { test } from "node:test";
import { providerTestMessage, sorftimeTestMessage, webChatFallbackSummary } from "./settings-summary.js";

test("webChatFallbackSummary exposes disabled fallback state", () => {
  assert.deepEqual(webChatFallbackSummary({
    allowEnvProviderFallback: false,
    allowEnvSorftimeFallback: false,
    allowLocalSorftimeFallback: false,
  }), {
    enabled: false,
    ai: false,
    mcp: false,
    description: "Web 聊天只使用前端系统配置，不使用后端 AI/MCP 兜底。",
  });
});

test("webChatFallbackSummary exposes enabled fallback state", () => {
  assert.deepEqual(webChatFallbackSummary({
    allowEnvProviderFallback: true,
    allowEnvSorftimeFallback: true,
    allowLocalSorftimeFallback: true,
  }), {
    enabled: true,
    ai: true,
    mcp: true,
    description: "Web 聊天允许在前端配置缺失时使用后端 AI/MCP 配置兜底。",
  });
});

test("test messages mention backend fallback when enabled", () => {
  assert.equal(providerTestMessage(true, true), "AI 配置可用：前端系统配置或后端兜底已生效。");
  assert.equal(providerTestMessage(false, true), "AI API Key 未可用。请在系统配置保存前端 Key，或检查后端 AI 兜底配置。");
  assert.equal(sorftimeTestMessage(true, true), "Sorftime MCP 配置可用：前端系统配置或后端兜底已生效。");
  assert.equal(sorftimeTestMessage(false, false), "前端 Sorftime MCP Key 未保存。Web 聊天不会使用服务器 .env、.mcp.json 或 .codex/config.toml 兜底。");
});
