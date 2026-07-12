import fs from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { db } from "../db/client.js";
import { appSettings, secretConfigs } from "../db/schema.js";
import { decryptSecret, normalizeEncryptionKey } from "../security/crypto.js";
import {
  DEFAULT_CODEX_MODEL,
  DEFAULT_CODEX_REASONING_EFFORT,
  PROVIDER_DEFAULT_MAP,
  isCodexModel,
  isCodexReasoningEffort,
  type CodexReasoningEffort,
  type ProviderName,
} from "./defaults.js";

export interface RuntimeConfig {
  provider: ProviderName;
  model: string;
  reasoningEffort?: CodexReasoningEffort;
  baseUrl?: string;
  providerApiKey?: string;
  sorftimeMcpKey?: string;
}

export interface RuntimeSourceInput {
  dbSettings: Partial<RuntimeConfig>;
  env: NodeJS.ProcessEnv;
  localSorftimeMcpKey?: string;
  allowEnvProviderFallback?: boolean;
  allowEnvSorftimeFallback?: boolean;
  allowLocalSorftimeFallback?: boolean;
}

export interface WebChatFallbackOptions {
  allowEnvProviderFallback: boolean;
  allowEnvSorftimeFallback: boolean;
  allowLocalSorftimeFallback: boolean;
}

export function resolveRuntimeConfigFromSources(input: RuntimeSourceInput): RuntimeConfig {
  const allowEnvProviderFallback = input.allowEnvProviderFallback !== false;
  const allowEnvSorftimeFallback = input.allowEnvSorftimeFallback !== false;
  const allowLocalSorftimeFallback = input.allowLocalSorftimeFallback === true;
  const provider =
    input.dbSettings.provider ||
    (allowEnvProviderFallback && input.env.AGENT_PROVIDER === "claude" ? "claude" : "codex");
  const configuredModel =
    input.dbSettings.model ||
    (allowEnvProviderFallback ? (provider === "claude" ? input.env.MODEL : input.env.CODEX_MODEL) : undefined);
  const model = provider === "codex"
    ? (isCodexModel(configuredModel) ? configuredModel : DEFAULT_CODEX_MODEL)
    : (configuredModel || PROVIDER_DEFAULT_MAP.claude.recommendedModels[0]);
  const configuredReasoningEffort =
    input.dbSettings.reasoningEffort ||
    (allowEnvProviderFallback ? input.env.CODEX_REASONING_EFFORT : undefined);
  const reasoningEffort = provider === "codex"
    ? (isCodexReasoningEffort(configuredReasoningEffort) ? configuredReasoningEffort : DEFAULT_CODEX_REASONING_EFFORT)
    : undefined;
  const baseUrl =
    input.dbSettings.baseUrl ||
    (allowEnvProviderFallback ? (provider === "claude" ? input.env.ANTHROPIC_BASE_URL : input.env.OPENAI_BASE_URL) : undefined);
  const providerApiKey =
    input.dbSettings.providerApiKey ||
    (allowEnvProviderFallback
      ? (provider === "claude" ? input.env.ANTHROPIC_API_KEY : (input.env.OPENAI_API_KEY || input.env.CODEX_API_KEY))
      : undefined);
  const sorftimeMcpKey =
    input.dbSettings.sorftimeMcpKey ||
    (allowEnvSorftimeFallback ? input.env.SORFTIME_MCP_KEY : undefined) ||
    (allowLocalSorftimeFallback ? input.localSorftimeMcpKey : undefined);

  return { provider, model, reasoningEffort, baseUrl, providerApiKey, sorftimeMcpKey };
}

function enabled(value: string | undefined): boolean {
  return ["1", "true", "yes", "on"].includes((value || "").trim().toLowerCase());
}

export function resolveWebChatFallbackOptions(env: NodeJS.ProcessEnv): WebChatFallbackOptions {
  const allowAll = enabled(env.WEB_CHAT_ALLOW_SERVER_CONFIG_FALLBACK);
  const allowAi = allowAll || enabled(env.WEB_CHAT_ALLOW_SERVER_AI_FALLBACK);
  const allowMcp = allowAll || enabled(env.WEB_CHAT_ALLOW_SERVER_MCP_FALLBACK);

  return {
    allowEnvProviderFallback: allowAi,
    allowEnvSorftimeFallback: allowMcp,
    allowLocalSorftimeFallback: allowMcp,
  };
}

function normalizeMcpKey(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (trimmed.includes("key=")) {
    return trimmed.split("key=", 2)[1].split("&", 1)[0].trim();
  }
  return trimmed;
}

function extractSorftimeUrlFromJsonConfig(config: unknown): string {
  if (!config || typeof config !== "object") return "";
  const record = config as Record<string, unknown>;

  for (const sectionName of ["mcpServers", "servers"]) {
    const section = record[sectionName];
    if (!section || typeof section !== "object") continue;

    for (const [serverName, serverConfig] of Object.entries(section as Record<string, unknown>)) {
      if (!serverConfig || typeof serverConfig !== "object") continue;
      const url = (serverConfig as Record<string, unknown>).url;
      if (typeof url !== "string") continue;

      if (serverName.toLowerCase().includes("sorftime") || url.toLowerCase().includes("mcp.sorftime.com")) {
        return url;
      }
    }
  }

  return "";
}

export function readSorftimeMcpKeyFromLocalConfig(root = process.cwd()): string | undefined {
  const mcpConfigPath = path.join(root, ".mcp.json");
  if (fs.existsSync(mcpConfigPath)) {
    try {
      const config = JSON.parse(fs.readFileSync(mcpConfigPath, "utf8")) as unknown;
      const key = normalizeMcpKey(extractSorftimeUrlFromJsonConfig(config));
      if (key) return key;
    } catch {
      // Ignore malformed local fallback config. Runtime validation will prompt if no key is available.
    }
  }

  const codexConfigPath = path.join(root, ".codex", "config.toml");
  if (fs.existsSync(codexConfigPath)) {
    try {
      const text = fs.readFileSync(codexConfigPath, "utf8");
      const match = text.match(/url\s*=\s*["']([^"']*mcp\.sorftime\.com[^"']*)["']/i);
      const key = normalizeMcpKey(match?.[1] || "");
      if (key) return key;
    } catch {
      // Ignore malformed local fallback config. Runtime validation will prompt if no key is available.
    }
  }

  return undefined;
}

function getSettingJson<T>(key: string): T | null {
  const row = db.select().from(appSettings).where(eq(appSettings.key, key)).get();
  if (!row) return null;
  return JSON.parse(row.valueJson) as T;
}

function getSecretValue(key: string): string | undefined {
  const row = db.select().from(secretConfigs).where(eq(secretConfigs.key, key)).get();
  if (!row) return undefined;

  const encryptionKey = normalizeEncryptionKey(process.env.APP_ENCRYPTION_KEY || "");
  return decryptSecret(
    {
      encryptedValue: row.encryptedValue,
      iv: row.iv,
      authTag: row.authTag,
    },
    encryptionKey,
  );
}

export function getRuntimeConfig(): RuntimeConfig {
  return getRuntimeConfigForLocalAgent();
}

export function getRuntimeConfigForLocalAgent(): RuntimeConfig {
  const providerSettings = getSettingJson<Partial<RuntimeConfig>>("provider") || {};
  const sorftimeSettings = getSettingJson<Partial<RuntimeConfig>>("sorftime") || {};
  const dbSettings: Partial<RuntimeConfig> = {
    ...providerSettings,
    ...sorftimeSettings,
    providerApiKey: getSecretValue("provider_api_key"),
    sorftimeMcpKey: getSecretValue("sorftime_mcp_key"),
  };

  return resolveRuntimeConfigFromSources({ dbSettings, env: process.env });
}

export function getRuntimeConfigForWebChat(): RuntimeConfig {
  const providerSettings = getSettingJson<Partial<RuntimeConfig>>("provider") || {};
  const sorftimeSettings = getSettingJson<Partial<RuntimeConfig>>("sorftime") || {};
  const fallbackOptions = resolveWebChatFallbackOptions(process.env);
  const dbSettings: Partial<RuntimeConfig> = {
    ...providerSettings,
    ...sorftimeSettings,
    providerApiKey: getSecretValue("provider_api_key"),
    sorftimeMcpKey: getSecretValue("sorftime_mcp_key"),
  };

  return resolveRuntimeConfigFromSources({
    dbSettings,
    env: process.env,
    localSorftimeMcpKey: fallbackOptions.allowLocalSorftimeFallback ? readSorftimeMcpKeyFromLocalConfig() : undefined,
    ...fallbackOptions,
  });
}
