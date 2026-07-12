import express from "express";
import { getJsonSetting, getSecretPreview, setJsonSetting, setSecret, deleteSecret } from "../db/repositories/settings.js";
import {
  DEFAULT_CODEX_MODEL,
  DEFAULT_CODEX_REASONING_EFFORT,
  PROVIDER_DEFAULTS,
  PROVIDER_DEFAULT_MAP,
  isCodexModel,
  isCodexReasoningEffort,
  type ProviderName,
} from "../settings/defaults.js";
import { getRuntimeConfigForWebChat, resolveWebChatFallbackOptions } from "../settings/runtime-config.js";
import { providerTestMessage, sorftimeTestMessage, webChatFallbackSummary } from "../settings/settings-summary.js";

export const settingsRouter = express.Router();

settingsRouter.get("/", (_req, res) => {
  const provider = getJsonSetting("provider", {});
  const sorftime = getJsonSetting("sorftime", {});
  const runtimeConfig = getRuntimeConfigForWebChat();

  res.json({
    defaults: { providers: PROVIDER_DEFAULTS },
    provider: {
      ...provider,
      provider: runtimeConfig.provider,
      model: runtimeConfig.model,
      reasoningEffort: runtimeConfig.reasoningEffort,
    },
    sorftime,
    runtime: {
      webChatFallback: webChatFallbackSummary(resolveWebChatFallbackOptions(process.env)),
    },
    secrets: {
      providerApiKey: getSecretPreview("provider_api_key"),
      sorftimeMcpKey: getSecretPreview("sorftime_mcp_key"),
    },
  });
});

settingsRouter.put("/provider", (req, res) => {
  const { provider = "codex", model, reasoningEffort, baseUrl, apiKey, enabled } = req.body || {};
  if (!(["codex", "claude"] as string[]).includes(provider)) {
    res.status(400).json({ error: "Unsupported provider" });
    return;
  }

  const providerName = provider as ProviderName;
  if (providerName === "codex" && model !== undefined && !isCodexModel(model)) {
    res.status(400).json({ error: "Unsupported Codex model" });
    return;
  }
  if (providerName === "codex" && reasoningEffort !== undefined && !isCodexReasoningEffort(reasoningEffort)) {
    res.status(400).json({ error: "Unsupported Codex reasoning effort" });
    return;
  }
  if (providerName === "claude" && reasoningEffort !== undefined) {
    res.status(400).json({ error: "Reasoning effort is only supported by Codex" });
    return;
  }

  const resolvedModel = providerName === "codex"
    ? (model || DEFAULT_CODEX_MODEL)
    : (typeof model === "string" && model.trim() ? model.trim() : PROVIDER_DEFAULT_MAP.claude.recommendedModels[0]);
  setJsonSetting("provider", {
    provider: providerName,
    model: resolvedModel,
    reasoningEffort: providerName === "codex" ? (reasoningEffort || DEFAULT_CODEX_REASONING_EFFORT) : undefined,
    baseUrl,
    enabled: enabled !== false,
  });
  if (apiKey) setSecret("provider_api_key", String(apiKey));

  res.json({ ok: true, secret: getSecretPreview("provider_api_key") });
});

settingsRouter.put("/sorftime", (req, res) => {
  const { mcpKey, mcpUrl, enabled } = req.body || {};
  setJsonSetting("sorftime", { mcpUrl, enabled: enabled !== false });
  if (mcpKey) setSecret("sorftime_mcp_key", String(mcpKey));

  res.json({ ok: true, secret: getSecretPreview("sorftime_mcp_key") });
});

settingsRouter.post("/provider/test", (_req, res) => {
  const config = getRuntimeConfigForWebChat();
  const fallback = webChatFallbackSummary(resolveWebChatFallbackOptions(process.env));
  const ok = !!config.providerApiKey && !!config.model;
  res.json({
    ok,
    provider: config.provider,
    model: config.model,
    reasoningEffort: config.reasoningEffort,
    baseUrl: config.baseUrl,
    message: providerTestMessage(ok, fallback.ai),
  });
});

settingsRouter.post("/sorftime/test", (_req, res) => {
  const config = getRuntimeConfigForWebChat();
  const fallback = webChatFallbackSummary(resolveWebChatFallbackOptions(process.env));
  const ok = !!config.sorftimeMcpKey;
  res.json({
    ok,
    message: sorftimeTestMessage(ok, fallback.mcp),
  });
});

settingsRouter.delete("/secrets/:key", (req, res) => {
  if (!["provider_api_key", "sorftime_mcp_key"].includes(req.params.key)) {
    return res.status(400).json({ error: "Unsupported secret key" });
  }

  deleteSecret(req.params.key);
  res.json({ ok: true });
});
