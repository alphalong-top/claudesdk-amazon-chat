import { strict as assert } from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import {
  readSorftimeMcpKeyFromLocalConfig,
  resolveRuntimeConfigFromSources,
  resolveWebChatFallbackOptions,
} from "./runtime-config.js";

test("database settings win over environment fallback", () => {
  const config = resolveRuntimeConfigFromSources({
    dbSettings: {
      provider: "codex",
      model: "gpt-5.6-terra",
      reasoningEffort: "high",
      baseUrl: "https://db.example/v1",
      providerApiKey: "db-key",
      sorftimeMcpKey: "db-mcp-key",
    },
    env: {
      OPENAI_API_KEY: "env-key",
      CODEX_MODEL: "gpt-5.6-sol",
      CODEX_REASONING_EFFORT: "low",
      SORFTIME_MCP_KEY: "env-mcp-key",
    },
  });

  assert.equal(config.provider, "codex");
  assert.equal(config.model, "gpt-5.6-terra");
  assert.equal(config.reasoningEffort, "high");
  assert.equal(config.baseUrl, "https://db.example/v1");
  assert.equal(config.providerApiKey, "db-key");
  assert.equal(config.sorftimeMcpKey, "db-mcp-key");
});

test("environment is fallback when database settings are absent", () => {
  const config = resolveRuntimeConfigFromSources({
    dbSettings: {},
    env: {
      OPENAI_API_KEY: "env-key",
      CODEX_MODEL: "gpt-5.6-sol",
      CODEX_REASONING_EFFORT: "medium",
      OPENAI_BASE_URL: "https://api.openai.com/v1",
      SORFTIME_MCP_KEY: "env-mcp-key",
    },
  });

  assert.equal(config.provider, "codex");
  assert.equal(config.providerApiKey, "env-key");
  assert.equal(config.model, "gpt-5.6-sol");
  assert.equal(config.reasoningEffort, "medium");
  assert.equal(config.sorftimeMcpKey, "env-mcp-key");
});

test("claude environment fallback uses anthropic variables", () => {
  const config = resolveRuntimeConfigFromSources({
    dbSettings: {},
    env: {
      AGENT_PROVIDER: "claude",
      ANTHROPIC_API_KEY: "anthropic-key",
      ANTHROPIC_BASE_URL: "https://anthropic.example",
      MODEL: "claude-model",
    },
  });

  assert.equal(config.provider, "claude");
  assert.equal(config.providerApiKey, "anthropic-key");
  assert.equal(config.model, "claude-model");
  assert.equal(config.baseUrl, "https://anthropic.example");
});

test("web runtime refuses environment provider key fallback", () => {
  const config = resolveRuntimeConfigFromSources({
    dbSettings: {
      provider: "codex",
      model: "gpt-5.6-terra",
      reasoningEffort: "high",
      sorftimeMcpKey: "db-mcp-key",
    },
    env: {
      OPENAI_API_KEY: "server-env-key",
      CODEX_MODEL: "env-model",
      SORFTIME_MCP_KEY: "env-mcp-key",
    },
    allowEnvProviderFallback: false,
    allowEnvSorftimeFallback: false,
  });

  assert.equal(config.provider, "codex");
  assert.equal(config.model, "gpt-5.6-terra");
  assert.equal(config.reasoningEffort, "high");
  assert.equal(config.providerApiKey, undefined);
  assert.equal(config.sorftimeMcpKey, "db-mcp-key");
});

test("web runtime ignores environment provider, model, and Sorftime MCP fallback", () => {
  const config = resolveRuntimeConfigFromSources({
    dbSettings: {},
    env: {
      AGENT_PROVIDER: "claude",
      MODEL: "server-claude-model",
      CODEX_MODEL: "server-codex-model",
      ANTHROPIC_API_KEY: "server-anthropic-key",
      OPENAI_BASE_URL: "https://server.example/v1",
      SORFTIME_MCP_KEY: "env-mcp-key",
    },
    allowEnvProviderFallback: false,
    allowEnvSorftimeFallback: false,
  });

  assert.equal(config.provider, "codex");
  assert.equal(config.model, "gpt-5.6-terra");
  assert.equal(config.reasoningEffort, "xhigh");
  assert.equal(config.baseUrl, undefined);
  assert.equal(config.providerApiKey, undefined);
  assert.equal(config.sorftimeMcpKey, undefined);
});

test("web runtime fallback flags are off by default", () => {
  assert.deepEqual(resolveWebChatFallbackOptions({}), {
    allowEnvProviderFallback: false,
    allowEnvSorftimeFallback: false,
    allowLocalSorftimeFallback: false,
  });
});

test("web runtime fallback can be enabled broadly or per backend resource", () => {
  assert.deepEqual(resolveWebChatFallbackOptions({ WEB_CHAT_ALLOW_SERVER_CONFIG_FALLBACK: "true" }), {
    allowEnvProviderFallback: true,
    allowEnvSorftimeFallback: true,
    allowLocalSorftimeFallback: true,
  });

  assert.deepEqual(resolveWebChatFallbackOptions({
    WEB_CHAT_ALLOW_SERVER_AI_FALLBACK: "1",
    WEB_CHAT_ALLOW_SERVER_MCP_FALLBACK: "yes",
  }), {
    allowEnvProviderFallback: true,
    allowEnvSorftimeFallback: true,
    allowLocalSorftimeFallback: true,
  });
});

test("server fallback reads Sorftime MCP key from local MCP config files", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "amazonchat-runtime-"));
  fs.mkdirSync(path.join(root, ".codex"), { recursive: true });
  fs.writeFileSync(
    path.join(root, ".codex", "config.toml"),
    '[mcp_servers.sorftime]\nurl = "https://mcp.sorftime.com?key=codex-local-key"\n',
  );

  assert.equal(readSorftimeMcpKeyFromLocalConfig(root), "codex-local-key");

  fs.writeFileSync(
    path.join(root, ".mcp.json"),
    JSON.stringify({ mcpServers: { sorftime: { url: "https://mcp.sorftime.com?key=mcp-json-key" } } }),
  );

  assert.equal(readSorftimeMcpKeyFromLocalConfig(root), "mcp-json-key");
});

test("web runtime uses server fallback when explicitly enabled", () => {
  const config = resolveRuntimeConfigFromSources({
    dbSettings: {},
    env: {
      OPENAI_API_KEY: "server-env-key",
      CODEX_MODEL: "gpt-5.6-luna",
      CODEX_REASONING_EFFORT: "low",
      SORFTIME_MCP_KEY: "env-mcp-key",
    },
    localSorftimeMcpKey: "local-mcp-key",
    allowEnvProviderFallback: true,
    allowEnvSorftimeFallback: true,
    allowLocalSorftimeFallback: true,
  });

  assert.equal(config.providerApiKey, "server-env-key");
  assert.equal(config.model, "gpt-5.6-luna");
  assert.equal(config.reasoningEffort, "low");
  assert.equal(config.sorftimeMcpKey, "env-mcp-key");
});

test("unsupported legacy Codex settings fall back to Terra and xhigh", () => {
  const config = resolveRuntimeConfigFromSources({
    dbSettings: {
      provider: "codex",
      model: "gpt-5.5",
    },
    env: {},
  });

  assert.equal(config.model, "gpt-5.6-terra");
  assert.equal(config.reasoningEffort, "xhigh");
});

test("web runtime can use local Sorftime MCP config when server fallback is enabled", () => {
  const config = resolveRuntimeConfigFromSources({
    dbSettings: {},
    env: {},
    localSorftimeMcpKey: "local-mcp-key",
    allowEnvProviderFallback: false,
    allowEnvSorftimeFallback: false,
    allowLocalSorftimeFallback: true,
  });

  assert.equal(config.providerApiKey, undefined);
  assert.equal(config.sorftimeMcpKey, "local-mcp-key");
});
