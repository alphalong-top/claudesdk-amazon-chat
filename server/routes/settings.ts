import express from "express";
import { getJsonSetting, getSecretPreview, setJsonSetting, setSecret, deleteSecret } from "../db/repositories/settings.js";
import { PROVIDER_DEFAULTS } from "../settings/defaults.js";
import { getRuntimeConfigForWebChat, resolveWebChatFallbackOptions } from "../settings/runtime-config.js";
import { providerTestMessage, sorftimeTestMessage, webChatFallbackSummary } from "../settings/settings-summary.js";

export const settingsRouter = express.Router();

settingsRouter.get("/", (_req, res) => {
  const provider = getJsonSetting("provider", {});
  const sorftime = getJsonSetting("sorftime", {});

  res.json({
    defaults: { providers: PROVIDER_DEFAULTS },
    provider,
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
  const { provider, model, baseUrl, apiKey, enabled } = req.body || {};
  setJsonSetting("provider", { provider: provider || "codex", model, baseUrl, enabled: enabled !== false });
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
