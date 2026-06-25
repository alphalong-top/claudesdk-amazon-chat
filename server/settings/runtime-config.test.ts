import { strict as assert } from "node:assert";
import { test } from "node:test";
import { resolveRuntimeConfigFromSources } from "./runtime-config.js";

test("database settings win over environment fallback", () => {
  const config = resolveRuntimeConfigFromSources({
    dbSettings: {
      provider: "codex",
      model: "gpt-5.4",
      baseUrl: "https://db.example/v1",
      providerApiKey: "db-key",
      sorftimeMcpKey: "db-mcp-key",
    },
    env: {
      OPENAI_API_KEY: "env-key",
      CODEX_MODEL: "env-model",
      SORFTIME_MCP_KEY: "env-mcp-key",
    },
  });

  assert.equal(config.provider, "codex");
  assert.equal(config.model, "gpt-5.4");
  assert.equal(config.baseUrl, "https://db.example/v1");
  assert.equal(config.providerApiKey, "db-key");
  assert.equal(config.sorftimeMcpKey, "db-mcp-key");
});

test("environment is fallback when database settings are absent", () => {
  const config = resolveRuntimeConfigFromSources({
    dbSettings: {},
    env: {
      OPENAI_API_KEY: "env-key",
      CODEX_MODEL: "gpt-5.4",
      OPENAI_BASE_URL: "https://api.openai.com/v1",
      SORFTIME_MCP_KEY: "env-mcp-key",
    },
  });

  assert.equal(config.provider, "codex");
  assert.equal(config.providerApiKey, "env-key");
  assert.equal(config.model, "gpt-5.4");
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
      model: "gpt-5.4",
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
  assert.equal(config.model, "gpt-5.4");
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
  assert.equal(config.model, "gpt-5.4");
  assert.equal(config.baseUrl, undefined);
  assert.equal(config.providerApiKey, undefined);
  assert.equal(config.sorftimeMcpKey, undefined);
});
