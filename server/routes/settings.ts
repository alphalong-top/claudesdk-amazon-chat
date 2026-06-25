import express from "express";
import { getJsonSetting, getSecretPreview, setJsonSetting, setSecret, deleteSecret } from "../db/repositories/settings.js";
import { PROVIDER_DEFAULTS } from "../settings/defaults.js";
import { getRuntimeConfigForWebChat } from "../settings/runtime-config.js";

export const settingsRouter = express.Router();

settingsRouter.get("/", (_req, res) => {
  const provider = getJsonSetting("provider", {});
  const sorftime = getJsonSetting("sorftime", {});

  res.json({
    defaults: { providers: PROVIDER_DEFAULTS },
    provider,
    sorftime,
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
  res.json({
    ok: !!config.providerApiKey && !!config.model,
    provider: config.provider,
    model: config.model,
    baseUrl: config.baseUrl,
    message: config.providerApiKey
      ? "前端 AI 配置可用。"
      : "前端 AI API Key 未保存。Web 聊天不会使用服务器 .env 或本地 Codex 登录态。",
  });
});

settingsRouter.post("/sorftime/test", (_req, res) => {
  const config = getRuntimeConfigForWebChat();
  res.json({
    ok: !!config.sorftimeMcpKey,
    message: config.sorftimeMcpKey
      ? "前端 Sorftime MCP 配置可用。"
      : "前端 Sorftime MCP Key 未保存。Web 聊天不会使用服务器 .env、.mcp.json 或 .codex/config.toml 兜底。",
  });
});

settingsRouter.delete("/secrets/:key", (req, res) => {
  if (!["provider_api_key", "sorftime_mcp_key"].includes(req.params.key)) {
    return res.status(400).json({ error: "Unsupported secret key" });
  }

  deleteSecret(req.params.key);
  res.json({ ok: true });
});
